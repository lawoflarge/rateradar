import Foundation
import BackgroundTasks
import UserNotifications
import Observation

/// Carries a tapped notification's target meeting into the in-app Router.
/// RootView observes `pendingMeetingId` and navigates, then clears it.
@MainActor
@Observable
final class DeepLinkCenter {
    static let shared = DeepLinkCenter()
    var pendingMeetingId: String?
    var foregroundNoticeID: UUID?
    private init() {}
}

/// Impure scheduling layer for the two alert kinds (pure rules live in
/// AlertEngine):
///  - meeting reminders: local UNCalendarNotificationTriggers the evening before
///    and the morning of each upcoming Fed/ECB decision, refreshed on every app
///    load from the published schedule.
///  - rate-shift alerts: a best-effort BGAppRefresh compares the latest snapshot
///    to the last one the user saw and posts a local notification on a sharp move.
///    No backend, no APNs — fully on-device, honoring the after-session cadence.
enum AlertScheduler {

    static let backgroundTaskId = "com.lawoflarge.rateradar.refresh"
    private static let snapshotsKey = "rr.alerts.snapshots.v2"
    private static let reminderPrefix = "reminder."
    private static let shiftPrefix = "shift."

    // MARK: - Permission

    /// Requests notification authorization (local only). Returns the granted flag.
    @discardableResult
    static func requestAuthorization() async -> Bool {
        guard !Config.offlinePreview else { return false }
        let center = UNUserNotificationCenter.current()
        return (try? await center.requestAuthorization(options: [.alert, .badge, .sound])) ?? false
    }

    static func authorizationStatus() async -> UNAuthorizationStatus {
        guard !Config.offlinePreview else { return .notDetermined }
        return await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
    }

    private static func isAuthorized() async -> Bool {
        switch await authorizationStatus() {
        case .authorized, .provisional, .ephemeral: return true
        default: return false
        }
    }

    // MARK: - Meeting reminders

    /// Cancels existing meeting reminders and reschedules them from the current
    /// upcoming meetings. Safe to call on every foreground load.
    @MainActor
    static func rescheduleMeetingReminders() async {
        guard !Config.offlinePreview else { return }
        let center = UNUserNotificationCenter.current()
        let stale = await center.pendingNotificationRequests()
            .map(\.identifier)
            .filter { $0.hasPrefix(reminderPrefix) }
        center.removePendingNotificationRequests(withIdentifiers: stale)

        guard await isAuthorized(), AlertPreferences.shared.meetingRemindersEnabled else { return }

        let now = Date()
        let upcoming = BankCode.allCases.flatMap { DecisionCalendar.upcoming($0, at: now) }
        for meeting in upcoming {
            for kind in [AlertEngine.ReminderKind.dayBefore, .meetingDay] {
                guard let dc = AlertEngine.reminderComponents(for: meeting, kind: kind, now: now),
                      let copy = AlertEngine.reminderContent(meeting: meeting, kind: kind)
                else { continue }
                schedule(
                    id: "\(reminderPrefix)\(meeting.id).\(kind == .dayBefore ? "eve" : "day")",
                    title: copy.title, body: copy.body, meetingId: meeting.id,
                    trigger: UNCalendarNotificationTrigger(dateMatching: dc, repeats: false)
                )
            }
        }
    }

    // MARK: - Snapshot baseline (foreground)

    /// Records what the user just saw so background shift checks only fire on
    /// moves that happen while the app is closed. No notification posted.
    @MainActor
    static func recordSnapshots(meetings: [MeetingProbabilities]) {
        guard !Config.offlinePreview else { return }
        guard AlertPreferences.shared.rateShiftEnabled else {
            saveSnapshots([:])
            return
        }
        let now = Date()
        guard let expiry = meetings.compactMap(\.expiration).min(), expiry > now else {
            saveSnapshots([:])
            return
        }
        var snapshots: [String: AlertEngine.OutcomeSnapshot] = [:]
        for m in meetings {
            guard let top = m.topOutcome else { continue }
            snapshots[m.id] = .init(
                meetingId: m.id, topLabel: top.label, topProbability: top.probability,
                capturedAt: RateMath.parseTimestamp(m.snapshotAt), expiresAt: expiry
            )
        }
        saveSnapshots(snapshots)
    }

    // MARK: - Background refresh (rate-shift alerts)

    static func registerBackgroundTask() {
        guard !Config.offlinePreview else { return }
        BGTaskScheduler.shared.register(
            forTaskWithIdentifier: backgroundTaskId, using: nil
        ) { task in
            guard let refresh = task as? BGAppRefreshTask else { task.setTaskCompleted(success: false); return }
            handleBackgroundRefresh(refresh)
        }
    }

    @MainActor
    static func scheduleBackgroundRefresh() {
        guard !Config.offlinePreview else { return }
        guard AlertPreferences.shared.rateShiftEnabled else {
            BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: backgroundTaskId)
            return
        }
        let request = BGAppRefreshTaskRequest(identifier: backgroundTaskId)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 6 * 3600)
        try? BGTaskScheduler.shared.submit(request)
    }

    private static func handleBackgroundRefresh(_ task: BGAppRefreshTask) {
        let work = Task {
            await scheduleBackgroundRefresh()
            await runShiftCheck()
            task.setTaskCompleted(success: true)
        }
        task.expirationHandler = { work.cancel() }
    }

    /// Fetches fresh probabilities, compares each upcoming meeting's leading
    /// outcome to the last seen snapshot, and posts a local alert on a sharp move.
    @MainActor
    static func runShiftCheck() async {
        let prefs = AlertPreferences.shared
        guard !Config.offlinePreview, prefs.rateShiftEnabled, await isAuthorized(),
              let result = try? await APIClient.shared.fedForecast(),
              !Task.isCancelled, prefs.rateShiftEnabled else { return }
        let meetings = result.rows
        let now = Date()
        guard let expiry = meetings.compactMap(\.expiration).min(), expiry > now else {
            saveSnapshots([:])
            return
        }
        let snapshots = loadSnapshots()
        for m in meetings {
            guard let top = m.topOutcome, let session = m.sourceDate,
                  let captured = RateMath.parseTimestamp(m.snapshotAt),
                  let previous = snapshots[m.id], previous.isUsable(at: now, before: captured)
            else { continue }
            if let alert = AlertEngine.detectShift(
                bankShort: m.meeting.bankCode.shortName,
                previous: previous,
                currentTopLabel: top.label,
                currentTopProbability: top.probability,
                meetingId: m.id,
                thresholdPP: prefs.thresholdPP
            ) {
                let stamp = RateMath.berlinTimestamp(captured)
                schedule(id: "\(shiftPrefix)\(m.id)", title: alert.title,
                         body: String(localized: "\(RateMath.shortDateYear(m.meeting.meetingDate)) · \(alert.body) Quotes \(RateMath.shortDateYear(session)) · calculated \(stamp)."),
                         meetingId: m.id, trigger: nil)
            }
        }
        recordSnapshots(meetings: meetings)
    }

    // MARK: - Helpers

    private static func schedule(
        id: String, title: String, body: String, meetingId: String,
        trigger: UNNotificationTrigger?
    ) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        content.userInfo = ["meetingId": meetingId]
        let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
        UNUserNotificationCenter.current().add(request)
    }

    // MARK: - Snapshot persistence

    private static func loadSnapshots() -> [String: AlertEngine.OutcomeSnapshot] {
        guard let data = UserDefaults.standard.data(forKey: snapshotsKey),
              let decoded = try? JSONDecoder().decode([String: AlertEngine.OutcomeSnapshot].self, from: data)
        else { return [:] }
        return decoded
    }

    private static func saveSnapshots(_ snaps: [String: AlertEngine.OutcomeSnapshot]) {
        if let data = try? JSONEncoder().encode(snaps) {
            UserDefaults.standard.set(data, forKey: snapshotsKey)
        }
    }
}

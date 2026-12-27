import SwiftUI
import UserNotifications

/// Alerts settings: opt in to meeting reminders and sharp-move alerts, both
/// delivered as on-device local notifications. No backend, no account. Honors
/// the deliberate after-session cadence (copy never promises real-time push).
struct AlertsView: View {
    @Environment(AppDataStore.self) private var store
    @Environment(\.scenePhase) private var scenePhase

    @State private var prefs = AlertPreferences.shared
    @State private var permission: UNAuthorizationStatus?
    @State private var requesting = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text("Alerts")
                    .font(.rrSerif(48, weight: .medium))
                    .tracking(-0.5)
                    .foregroundStyle(RR.ink)
                Text("Get reminders for scheduled Fed and ECB decisions. Fed estimates are checked when iOS allows a background refresh.")
                    .font(.rrSans(18))
                    .lineSpacing(7)
                    .foregroundStyle(RR.inkSoft)
                    .padding(.top, 24)

                if permission == .denied {
                    permissionNote.padding(.top, 22)
                } else if permission == .notDetermined {
                    Button {
                        guard !requesting, !Config.offlinePreview else { return }
                        requesting = true
                        Task {
                            _ = await AlertScheduler.requestAuthorization()
                            await updateDelivery()
                            requesting = false
                        }
                    } label: {
                        Label("Enable notifications", systemImage: "bell")
                            .font(.rrSans(16, weight: .semibold))
                            .frame(minHeight: 44)
                            .padding(.horizontal, 16)
                            .foregroundStyle(RR.cream)
                            .background(RR.hold, in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .padding(.top, 20)
                    .disabled(requesting || (!prefs.meetingRemindersEnabled && !prefs.rateShiftEnabled))
                    .accessibilityIdentifier("rr-notifications-enable")
                }

                RRRule(tone: .soft)
                    .padding(.top, 24)

                toggleRow(
                    title: "Meeting reminders",
                    subtitle: "At 18:00 the evening before and 08:00 on decision day, Berlin time.",
                    isOn: $prefs.meetingRemindersEnabled
                )
                .padding(.top, 32)

                RRRule(tone: .soft)
                    .padding(.top, 32)

                toggleRow(
                    title: "Fed shift alerts",
                    subtitle: "When the most likely outcome changes or its probability moves by at least your threshold.",
                    isOn: $prefs.rateShiftEnabled
                )
                .padding(.top, 32)

                if prefs.rateShiftEnabled {
                    thresholdRow
                        .padding(.top, 24)
                }

                RRRule(tone: .soft)
                    .padding(.top, 32)

                Text("Scheduled reminders use the calendar. Shift alerts require fresh Fed estimates and an iOS background refresh, so they may arrive late or be unavailable. For information only.")
                    .font(.rrSans(14))
                    .lineSpacing(6)
                    .foregroundStyle(RR.inkMute)
                    .padding(.top, 32)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24)
            .padding(.vertical, 32)
        }
        .background(RR.cream)
        .task(id: scenePhase) {
            guard scenePhase == .active else { return }
            let status = await AlertScheduler.authorizationStatus()
            guard !Task.isCancelled else { return }
            permission = status
        }
        .onChange(of: prefs.meetingRemindersEnabled) { _, _ in Task { await updateDelivery() } }
        .onChange(of: prefs.rateShiftEnabled) { _, _ in Task { await updateDelivery() } }
    }

    // MARK: - Rows

    private func toggleRow(title: LocalizedStringKey, subtitle: LocalizedStringKey, isOn: Binding<Bool>) -> some View {
        HStack(alignment: .top, spacing: 16) {
            VStack(alignment: .leading, spacing: 6) {
                Text(title)
                    .font(.rrSans(18, weight: .semibold))
                    .foregroundStyle(RR.ink)
                Text(subtitle)
                    .font(.rrSans(15))
                    .lineSpacing(5)
                    .foregroundStyle(RR.inkSoft)
            }
            Spacer(minLength: 8)
            Toggle("", isOn: isOn)
                .allowsHitTesting(!Config.offlinePreview)
                .labelsHidden()
                .tint(RR.cut)
                // labelsHidden leaves VoiceOver with an unnamed switch.
                .accessibilityLabel(title)
        }
    }

    private var thresholdRow: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("Sharp move threshold")
                    .font(.rrSans(15))
                    .foregroundStyle(RR.inkSoft)
                Spacer()
                Text("\(Int(prefs.thresholdPP)) pts")
                    .font(.rrMono(15, weight: .medium))
                    .foregroundStyle(RR.ink)
            }
            Stepper("", value: $prefs.thresholdPP, in: 5...25, step: 1)
                .allowsHitTesting(!Config.offlinePreview)
                .labelsHidden()
                .accessibilityLabel("Sharp move threshold")
                .accessibilityValue("\(Int(prefs.thresholdPP)) percentage points")
        }
    }

    private var permissionNote: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Notifications are off in iOS Settings")
                .font(.rrSans(15, weight: .semibold))
                .foregroundStyle(RR.ink)
            Button {
                if let url = URL(string: UIApplication.openSettingsURLString) {
                    UIApplication.shared.open(url)
                }
            } label: {
                Text("Open Settings →")
                    .font(.rrSans(15))
                    .foregroundStyle(RR.hold)
            }
            .buttonStyle(.plain)
        }
    }

    // Toggling preferences must never cause an unsolicited permission prompt.
    private func updateDelivery() async {
        guard !Config.offlinePreview else { return }
        permission = await AlertScheduler.authorizationStatus()
        await AlertScheduler.rescheduleMeetingReminders()
        AlertScheduler.recordSnapshots(meetings: store.all)
        AlertScheduler.scheduleBackgroundRefresh()
    }
}

#Preview {
    NavigationStack {
        AlertsView()
    }
    .environment(AppDataStore())
}

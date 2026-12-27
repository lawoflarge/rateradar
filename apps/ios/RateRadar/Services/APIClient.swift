import Foundation

actor APIClient {
    static let shared = APIClient()

    private let session: URLSession
    private let decoder: JSONDecoder

    init(configuration cfg: URLSessionConfiguration = .default) {
        cfg.urlCache = nil
        cfg.timeoutIntervalForRequest = 15
        cfg.timeoutIntervalForResource = 30
        session = URLSession(configuration: cfg)
        decoder = JSONDecoder()
    }

    /// Status supplies the source missing from individual rows. Never elevate a
    /// cached batch when the service cannot verify that same calculation.
    func fedForecast(clock: @Sendable () -> Date = { Date() }) async throws
        -> (rows: [MeetingProbabilities], version: String?) {
        guard !Config.offlinePreview else { return ([], nil) }
        async let response: MeetingProbabilitiesResponse = get("/api/fed/probabilities")
        async let metadata: APIStatus = get("/api/status")
        let (feed, status) = try await (response, metadata)
        let rows = feed.currentFedForecast(status: status, now: clock())
        return (rows, rows.isEmpty ? nil : status.snapshots?.fed?.version)
    }

    func getHistory(
        meeting: Meeting,
        windowDays: Int = 60
    ) async throws -> [ProbabilitySeries] {
        let meetingId = meeting.id
        guard !Config.offlinePreview, meeting.bankCode == .fed,
              DecisionCalendar.meeting(id: meetingId)?.bankCode == .fed ||
                UUID(uuidString: meetingId) != nil else { return [] }
        let path = "/api/meetings/\(meetingId)/history?window=\(windowDays)d"
        let resp: ProbabilitySeriesResponse = try await get(path)
        guard resp.windowDays == windowDays else { return [] }
        return resp.history(for: meeting, now: Date())
    }

    private func get<T: Decodable>(_ path: String) async throws -> T {
        let url = Config.apiURL(path)
        let request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData)
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            throw APIError.badStatus(
                code: (response as? HTTPURLResponse)?.statusCode ?? -1
            )
        }
        return try decoder.decode(T.self, from: data)
    }
}

enum APIError: LocalizedError {
    case badStatus(code: Int)

    var errorDescription: String? {
        switch self {
        case .badStatus(let code): return String(localized: "Network error (\(String(code)))")
        }
    }
}

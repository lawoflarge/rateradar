import Foundation

struct ProbabilityPoint: Codable, Hashable {
    let snapshotAt: String        // ISO timestamp
    let probability: Double

    enum CodingKeys: String, CodingKey {
        case snapshotAt = "snapshot_at"
        case probability
    }

    // Parse once on ingestion, not again for each chart point and sort comparison.
    let date: Date?

    init(snapshotAt: String, probability: Double) {
        self.snapshotAt = snapshotAt
        self.probability = probability
        self.date = RateMath.parseTimestamp(snapshotAt)
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        self.init(
            snapshotAt: try values.decode(String.self, forKey: .snapshotAt),
            probability: try values.decode(Double.self, forKey: .probability)
        )
    }
}

struct ProbabilitySeries: Codable, Hashable, Identifiable {
    let outcomeId: String
    let label: String
    let deltaBps: Int
    let series: [ProbabilityPoint]

    var id: String { outcomeId }

    enum CodingKeys: String, CodingKey {
        case outcomeId = "outcome_id"
        case label
        case deltaBps = "delta_bps"
        case series
    }
}

struct ProbabilitySeriesResponse: Codable {
    let data: [ProbabilitySeries]
    let windowDays: Int

    enum CodingKeys: String, CodingKey {
        case data
        case windowDays = "window_days"
    }
}

extension ProbabilitySeriesResponse {
    /// Keep observations in their original instants. A history chart may span
    /// the decision, but any points at or after the release are invalid.
    func history(for meeting: Meeting, now: Date) -> [ProbabilitySeries] {
        guard meeting.bankCode == .fed, let release = meeting.release,
              (1...365).contains(windowDays), Set(data.map(\.id)).count == data.count else { return [] }
        let cutoff = now.addingTimeInterval(-TimeInterval(windowDays) * 86_400)
        return data.compactMap { outcome in
            let points = outcome.series.filter { point in
                guard let date = point.date, (0...1).contains(point.probability) else { return false }
                return date >= cutoff && date <= now && date < release
            }.sorted { ($0.date ?? .distantPast) < ($1.date ?? .distantPast) }
            guard !points.isEmpty else { return nil }
            return ProbabilitySeries(
                outcomeId: outcome.id, label: outcome.label, deltaBps: outcome.deltaBps, series: points
            )
        }
    }
}

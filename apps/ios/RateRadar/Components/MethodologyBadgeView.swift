import SwiftUI

/// A green indicator requires the same verified run used for the visible table.
struct MethodologyBadgeView: View {
    @Environment(Router.self) private var router
    @Environment(AppDataStore.self) private var store

    var body: some View {
        Button {
            router.navigate(.methodology)
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 8) {
                    if !store.fed.isEmpty {
                        Circle().fill(RR.cut).frame(width: 6, height: 6)
                    }
                    if !store.fed.isEmpty, let version = store.version, !version.isEmpty {
                        Text("Methodology v\(version)")
                    } else {
                        Text("How estimates work →")
                    }
                }
                if let row = store.fed.first, let at = RateMath.parseTimestamp(row.snapshotAt) {
                    Text("Calculated \(RateMath.berlinTimestamp(at))")
                    if let day = row.sourceDate { Text("Quote session · \(RateMath.shortDateYear(day))") }
                }
            }
            .font(.rrMono(11))
            .foregroundStyle(RR.inkSoft)
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(RR.creamSoft)
            .overlay(Rectangle().strokeBorder(RR.ink.opacity(0.15), lineWidth: 1))
        }
        .buttonStyle(.plain)
        .accessibilityHint("View the methodology")
    }
}

#Preview {
    MethodologyBadgeView()
        .environment(Router())
        .environment(AppDataStore())
}

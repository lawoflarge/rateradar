import SwiftUI

// MARK: - Rule (Rule.tsx): full-width hairline, strong ink/80 or soft.

struct RRRule: View {
    enum RuleTone { case ink, soft }
    var tone: RuleTone = .ink

    var body: some View {
        Rectangle()
            .fill(tone == .ink ? RR.ink.opacity(0.8) : RR.ruleSoft)
            .frame(height: 1)
    }
}

// MARK: - SectionLabel (SectionLabel.tsx): small-caps xs medium ink-mute.

struct SectionLabel: View {
    let text: LocalizedStringKey
    init(_ text: LocalizedStringKey) { self.text = text }

    var body: some View {
        Text(text)
            .rrSectionLabelStyle(size: 12)
    }
}

// MARK: - BrandMark (BrandMark.tsx): radar circles + amber needle, 36x36 viewBox.

struct BrandMarkView: View {
    var size: CGFloat = 36

    var body: some View {
        Canvas { context, canvasSize in
            let s = canvasSize.width / 36
            let center = CGPoint(x: 18 * s, y: 18 * s)

            for (r, w) in [(16.0, 1.5), (10.0, 0.75), (4.0, 0.75)] {
                let rect = CGRect(
                    x: center.x - r * s, y: center.y - r * s,
                    width: 2 * r * s, height: 2 * r * s
                )
                context.stroke(
                    Path(ellipseIn: rect),
                    with: .color(RR.ink),
                    lineWidth: w * s
                )
            }

            var needle = Path()
            needle.move(to: center)
            needle.addLine(to: CGPoint(x: 31 * s, y: 12 * s))
            context.stroke(
                needle, with: .color(RR.cut),
                style: StrokeStyle(lineWidth: 2 * s, lineCap: .round)
            )

            let tip = CGRect(
                x: (31 - 1.6) * s, y: (12 - 1.6) * s,
                width: 3.2 * s, height: 3.2 * s
            )
            context.fill(Path(ellipseIn: tip), with: .color(RR.cut))
        }
        .frame(width: size, height: size)
        .accessibilityLabel("RateRadar")
    }
}

// MARK: - Navigation

struct NavBarView: View {
    @Environment(Router.self) private var router

    var body: some View {
        HStack(spacing: 4) {
            if !router.path.isEmpty {
                Button {
                    if !router.path.isEmpty { router.path.removeLast() }
                } label: {
                    Image(systemName: "chevron.backward")
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                }
                .accessibilityLabel("Back")
                .accessibilityIdentifier("rr-back")
            }

            Button {
                router.popToRoot()
            } label: {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 9) {
                        BrandMarkView(size: 27)
                        Text("RateRadar")
                            .font(.rrSans(19, weight: .semibold))
                            .tracking(-0.5)
                            .fixedSize()
                    }
                    BrandMarkView(size: 27)
                }
                .frame(minWidth: 44, minHeight: 44)
                .contentShape(Rectangle())
            }
            .accessibilityLabel("RateRadar home")
            .accessibilityIdentifier("rr-home")

            Spacer(minLength: 4)

            Button {
                if router.path.last != .alerts { router.navigate(.alerts) }
            } label: {
                Image(systemName: "bell")
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel("Alerts")
            .accessibilityIdentifier("rr-alerts")

            Menu {
                Section("Decisions") {
                    destination("Federal Reserve", icon: "building.columns", route: .fed)
                    destination("European Central Bank", icon: "eurosign.circle", route: .ecb)
                    destination("Fed vs ECB", icon: "arrow.left.arrow.right", route: .compare)
                    destination("Scenarios", icon: "point.3.connected.trianglepath.dotted", route: .scenarios)
                }
                Section("Reference") {
                    destination("Glossary", icon: "book", route: .glossary)
                    destination("Methodology", icon: "function", route: .methodology)
                    destination("Brokers", icon: "briefcase", route: .brokers)
                }
                Section {
                    destination("About", icon: "info.circle", route: .about)
                    destination("Privacy", icon: "hand.raised", route: .privacy)
                }
            } label: {
                Image(systemName: "line.3.horizontal")
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel("Menu")
            .accessibilityIdentifier("rr-menu")
            .modifier(CancelReviewOnInteraction())
        }
        .buttonStyle(.plain)
        .font(.system(size: 20, weight: .medium))
        .foregroundStyle(RR.ink)
        .padding(.leading, router.path.isEmpty ? 20 : 6)
        .padding(.trailing, 12)
        .padding(.vertical, 6)
        .background(RR.cream)
        .overlay(alignment: .bottom) {
            Rectangle().fill(RR.ink.opacity(0.15)).frame(height: 1)
        }
    }

    private func destination(_ label: LocalizedStringKey, icon: String, route: Route) -> some View {
        Button {
            if router.path.last != route { router.navigate(route) }
        } label: {
            Label(label, systemImage: icon)
        }
    }
}

/// Keep chart headings and controls together when they fit. In narrow
/// columns, let long translations use the full width instead of truncating.
struct FittingRow<Content: View>: View {
    var alignment: VerticalAlignment = .center
    var spacing: CGFloat = 12
    @ViewBuilder var content: () -> Content

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(alignment: alignment, spacing: spacing, content: content)
            VStack(alignment: .leading, spacing: spacing, content: content)
        }
    }
}

/// Wrapping layout for chart keys and actions.
struct WrappingHStack: Layout {
    var spacing: CGFloat = 8
    var lineSpacing: CGFloat = 4

    private func size(of subview: LayoutSubview, upTo width: CGFloat) -> CGSize {
        let ideal = subview.sizeThatFits(.unspecified)
        guard ideal.width > width else { return ideal }
        return subview.sizeThatFits(ProposedViewSize(width: width, height: nil))
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxWidth = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, lineHeight: CGFloat = 0, width: CGFloat = 0
        for sub in subviews {
            let size = self.size(of: sub, upTo: maxWidth)
            if x > 0, x + size.width > maxWidth {
                x = 0
                y += lineHeight + lineSpacing
                lineHeight = 0
            }
            x += size.width + spacing
            lineHeight = max(lineHeight, size.height)
            width = max(width, x - spacing)
        }
        return CGSize(width: width, height: y + lineHeight)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let maxWidth = bounds.width
        var x: CGFloat = 0, y: CGFloat = 0, lineHeight: CGFloat = 0
        for sub in subviews {
            let size = self.size(of: sub, upTo: maxWidth)
            if x > 0, x + size.width > maxWidth {
                x = 0
                y += lineHeight + lineSpacing
                lineHeight = 0
            }
            sub.place(
                at: CGPoint(x: bounds.minX + x, y: bounds.minY + y),
                proposal: ProposedViewSize(size)
            )
            x += size.width + spacing
            lineHeight = max(lineHeight, size.height)
        }
    }
}

extension AttributedString {
    /// Translate a whole paragraph so each language can move the linked and
    /// emphasized words without splitting the sentence into fragments.
    static func article(_ resource: LocalizedStringResource, linkColor: Color = RR.cut,
                        underlineLinks: Bool = false) -> AttributedString {
        var text = AttributedString(localized: resource)
        for run in text.runs {
            if run.link != nil {
                text[run.range].foregroundColor = linkColor
                if underlineLinks { text[run.range].underlineStyle = .single }
            }
            if let intent = run.inlinePresentationIntent {
                if intent.contains(.stronglyEmphasized) {
                    text[run.range].font = .rrSans(18, weight: .semibold)
                    text[run.range].foregroundColor = RR.ink
                } else if intent.contains(.emphasized) {
                    text[run.range].font = Font.rrSans(18).italic()
                } else if intent.contains(.code) {
                    text[run.range].font = .rrMono(14)
                    text[run.range].foregroundColor = RR.ink
                    text[run.range].backgroundColor = RR.creamSoft
                }
            }
        }
        return text
    }
}

import SwiftUI

/// Full text port of apps/web/src/app/methodology/page.tsx (mobile rendering).
/// Static editorial page: serif H1/H2s, lg body copy, mono formula blocks in
/// cream-soft boxes with ink/15 borders and square corners.
struct MethodologyView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                header
                section1
                section2
                section3
                section4
                section5
                section6
                section7
                section8
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24)
            .padding(.vertical, 64)
        }
        .background(RR.cream)
    }

    // MARK: - Header (mb-10; h1 text-5xl serif medium tracking-tight, p mt-6 lg ink-soft)

    private var header: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Methodology")
                .font(.rrSerif(48, weight: .medium))
                .tracking(-0.5)
                .foregroundStyle(RR.ink)
            Text("How to read the calendar, Fed estimates and historical charts.")
                .font(.rrSans(18))
                .lineSpacing(7)
                .foregroundStyle(RR.inkSoft)
                .padding(.top, 24)
        }
    }

    // MARK: - Sections

    private var section1: some View {
        Group {
            h2("1. What the numbers mean")
            paragraph(plain("When Fed futures data is available, we estimate five possible outcomes for a meeting. The Fed can hold or move by 25 or 50 basis points in either direction. A basis point is 0.01 percentage point. Other decisions are possible."))
        }
    }

    private var section2: some View {
        Group {
            h2("2. Data sources")
            bulletList([
                strong("Fed estimates") + plain(" use 30-Day Fed Funds futures (") + codeSpan("ZQ") + plain("). The policy reference is the midpoint of the Fed target range."),
                strong("The ECB calendar") + plain(" uses published decision dates and the deposit facility rate. This rate alone cannot give meeting probabilities."),
                strong("Meeting calendars:") + plain(" sourced from ") + cutLink("federalreserve.gov", "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm") + plain(" and ") + cutLink("ecb.europa.eu", "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html") + plain(". Validated annually."),
            ])
        }
    }

    private var section3: some View {
        Group {
            h2("3. Futures → implied rate")
            paragraph(plain("The Fed Funds Futures contract settles to the arithmetic average of daily effective Fed Funds rates during its contract month. The price implies a monthly average."))
            formulaBlock("implied_monthly_average_rate = 100 − contract_price")
            paragraph(plain("For a month with a single FOMC meeting on day ") + em("d") + plain(" of ") + em("N") + plain(" days, the average weights rates by days before and after the change."))
            formulaBlock("monthly_avg = (d/N) · r_before + ((N−d)/N) · r_after")
            paragraph(plain("Solving for ") + em("r_after") + plain(" from the observed monthly-average gives the market-implied post-meeting rate."))
        }
    }

    private var section4: some View {
        Group {
            h2("4. Implied rate → outcome probabilities")
            paragraph(plain("An implied rate between two neighboring outcomes can be expressed as a weighted average. For example, if it lies between a cut and a hold, the weight of the cut is the distance from the hold divided by the size of the cut."))
            formulaBlock("p_cut  = (r_hold − E[r]) / (r_hold − r_cut)\np_hold = 1 − p_cut")
            paragraph(plain("A what-if scenario keeps later probability distributions fixed while changing the starting rate. It illustrates the assumption you choose."))
        }
    }

    private var section5: some View {
        Group {
            h2("5. Timing and coverage")
            bulletList([
                plain("All dates and times in the app use Berlin time. Fed announcements follow New York time, so the Berlin hour can change in March and fall."),
                plain("After a Fed decision, estimates for later meetings wait for fresh data. Old or incomplete estimates are hidden."),
                plain("History charts show available observations over the last 60 days. Some dates may be missing."),
            ])
        }
    }

    private var section6: some View {
        Group {
            h2("6. Validation")
            paragraph(plain("The app checks that Fed estimates start at the next scheduled decision, cover consecutive meetings and share a timestamp with the source. It checks each outcome and the total probability before showing a table."))
        }
    }

    private var section7: some View {
        Group {
            h2("7. Limitations")
            paragraph(plain("Near month-end, a small price change can imply a large change in the estimated rate for the few days left. The calculation depends on its assumptions, and actual decisions may differ."))
        }
    }

    private var section8: some View {
        Group {
            h2("8. Not financial advice")
            paragraph(plain("RateRadar shows what the market is pricing. It doesn't predict what central banks will actually decide. Nothing here is a recommendation to trade, invest, or change your financial plans."))
                .padding(.bottom, 16)
        }
    }

    // MARK: - Block helpers (web: h2 mt-12 mb-4 serif 2xl; p/ul/pre my-4 lg leading-relaxed;
    // adjacent vertical margins collapse, so blocks carry only their collapsed TOP gap)

    private func h2(_ text: String) -> some View {
        Text(text)
            .font(.rrSerif(24, weight: .medium))
            .foregroundStyle(RR.ink)
            .padding(.top, 48)
    }

    private func paragraph(_ content: AttributedString) -> some View {
        Text(content)
            .font(.rrSans(18))
            .lineSpacing(7)
            .foregroundStyle(RR.inkSoft)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 16)
    }

    /// list-disc space-y-2 pl-6 → bullet gutter 24pt, 8pt item spacing.
    private func bulletList(_ items: [AttributedString]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                HStack(alignment: .top, spacing: 0) {
                    Text("•")
                        .font(.rrSans(18))
                        .foregroundStyle(RR.inkSoft)
                        .frame(width: 24, alignment: .center)
                    Text(item)
                        .font(.rrSans(18))
                        .lineSpacing(7)
                        .foregroundStyle(RR.inkSoft)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
        .padding(.top, 16)
    }

    /// pre: overflow-x-auto rounded-none border-ink/15 bg-cream-soft p-4 mono sm.
    private func formulaBlock(_ code: String) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            Text(code)
                .font(.rrMono(14))
                .foregroundStyle(RR.ink)
                .padding(16)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RR.creamSoft)
        .overlay(Rectangle().strokeBorder(RR.ink.opacity(0.15), lineWidth: 1))
        .padding(.top, 16)
    }

    // MARK: - Inline-run helpers

    private func plain(_ s: String) -> AttributedString {
        AttributedString(s)
    }

    private func strong(_ s: String) -> AttributedString {
        var a = AttributedString(s)
        a.font = .rrSans(18, weight: .semibold)
        a.foregroundColor = RR.ink
        return a
    }

    private func em(_ s: String) -> AttributedString {
        var a = AttributedString(s)
        a.font = Font.rrSans(18).italic()
        return a
    }

    /// Inline <code>: mono text-sm on bg-cream-soft (inline border not renderable in-run).
    private func codeSpan(_ s: String) -> AttributedString {
        var a = AttributedString(s)
        a.font = .rrMono(14)
        a.foregroundColor = RR.ink
        a.backgroundColor = RR.creamSoft
        return a
    }

    /// Inline external link: text-cut, underline only on hover (none on touch).
    private func cutLink(_ s: String, _ url: String) -> AttributedString {
        var a = AttributedString(s)
        a.foregroundColor = RR.cut
        a.link = URL(string: url)
        return a
    }
}

#Preview {
    MethodologyView()
}

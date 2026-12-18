# RateRadar

Track Fed rate estimates over time and check the Fed and ECB decision calendars.

[![CI](https://github.com/lawoflarge/rateradar/actions/workflows/ci.yml/badge.svg)](https://github.com/lawoflarge/rateradar/actions/workflows/ci.yml)
[![Pipeline cron](https://github.com/lawoflarge/rateradar/actions/workflows/pipeline-cron.yml/badge.svg)](https://github.com/lawoflarge/rateradar/actions/workflows/pipeline-cron.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[Web dashboard](https://rateradar-web.vercel.app/) · [iPhone app](https://apps.apple.com/us/app/rateradar-fed-rate-tracker/id6768628917) · [Methodology](docs/METHODOLOGY.md)

This README describes the source in this checkout. The deployed website and
App Store release can be on different revisions.

## What RateRadar shows

- **Fed decisions.** When enough futures data is available, compare the modeled
  probabilities of a hold or a 25- or 50-basis-point move in either direction.
  Meeting pages include share previews and up to 60 days of saved estimates.
- **Fed rate paths.** The implied curve uses probability-weighted moves.
  The scenario view lets you change a starting outcome and keep later
  estimates fixed. This is a hypothetical exercise.
- **ECB decisions.** The calendar and published deposit facility rate are
  separate from Fed forecasts. An announced change can take effect later.
  RateRadar does not publish ECB cut, hold or hike probabilities.
- **Native iOS.** The SwiftUI project includes meeting reminders and
  adjustable alerts for changes in Fed estimates. Delivery depends on
  notification permissions, background refresh and available data.
- **Learning tools.** The web app includes a glossary, a percentage point
  calculator and a guide to reading the estimates.

A missing forecast gives no evidence for a hold. Check the calendar for the
next decision and the [data checks](docs/METHODOLOGY.md#8-data-checks-and-accuracy)
for reasons an estimate might be unavailable.

## Data sources and permissions

The Fed model uses dated 30-Day Fed Funds futures quotes retrieved through
`yfinance`. It calculates its own estimates without scraping FedWatch. The ECB
path checks a published policy rate. This project uses no paid data feed.

**Market data permissions are unverified.** The [yfinance project](https://github.com/ranaroussi/yfinance)
describes research and educational use and flags personal-use restrictions.
Before using the data, verify the applicable provider and exchange permissions
for the intended use, including storage, commercial display and redistribution
of quotes or derived figures. See the [Yahoo Developer Network guidelines](https://legal.yahoo.com/us/en/yahoo/guidelines/ydn/index.html)
and [Yahoo API terms](https://legal.yahoo.com/us/en/yahoo/terms/product-atos/apiforydn/index.html).
The software licenses do not establish those permissions.

## Repository layout

| Path | Purpose |
| --- | --- |
| [apps/web](apps/web) | Next.js 16 App Router, React 19, Tailwind CSS 4 and Recharts |
| [apps/ios](apps/ios) | SwiftUI, Swift Charts and an XcodeGen project targeting iOS 17 or later |
| [services/data-pipeline](services/data-pipeline) | Python fetchers, probability calculations, JSON snapshots and tests |
| [content](content) | Generated briefs, timelines, SVGs and scoreboard data. Older files can remain after a forecast expires. |
| [packages/api-contract](packages/api-contract) | OpenAPI 3.1 design. See the route handlers below for the implemented endpoints. |
| [supabase/migrations](supabase/migrations) | Postgres schema and row-level security |
| [scripts](scripts) | Migration and seed utilities. Seeded probabilities are synthetic. |
| [docs](docs) | Product, methodology, architecture, deployment and contribution notes |
| [.github/workflows](.github/workflows) | CI and scheduled data checks |
| [CLAUDE.md](CLAUDE.md) | Repository guidance for coding assistants |

The web project includes Vercel Web Analytics instrumentation for App Store
clicks and AdSense placements. The iOS project includes Google Mobile Ads
and consent handling. Source integrations alone do not establish which
services are active on a deployment.

## Quickstart

Run these commands from the repository root. Node 24 supports the web tests
and the root package pins pnpm 9.0.0. The Python pipeline requires 3.11 or later.

### Web

```bash
pnpm install --frozen-lockfile
cd apps/web
pnpm dev
```

The web app can start without Supabase. It checks eligible database rows
when configured, then falls back to validated JSON. Without a usable Fed
forecast, it shows the calendar and an unavailable state. There is no demo
forecast fallback.

### Pipeline fixtures

Start a separate shell at the repository root. These commands exercise the
mock data locally. The midpoint of 4 is a test input only.

```bash
cd services/data-pipeline
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m src.main --bank fed --source mock --year 2026 --current-rate 4
python -m src.main --bank ecb --source mock --year 2026
```

The CLI defaults to mock data. Only mock fixtures accept `--year`, and the CLI
rejects `--write` with mock data. Keep any local fixture output outside
`snapshots/`. The Fed path requires a finite target midpoint in percent via
`--current-rate` or `RR_FED_CURRENT_RATE`. Verify that input against the
published target range before a market run. After each decision, update
`published_midpoint` in the Fed fetcher and the matching repository variable.
The live CLI skips collection when the reference has expired or differs
from the configuration. The ECB `estr` path checks the deposit rate and
exits without publishing a forecast.

### Native app

Open `apps/ios/RateRadar.xcodeproj` in Xcode. Select the `RateRadar` scheme
and an iOS 17 or newer simulator. If the test scheme is missing, run
`xcodegen generate` from `apps/ios` using [project.yml](apps/ios/project.yml).

## Verification

Run the checks for the surface you changed. Test results are specific to the
checkout and environment.

| Directory | Checks |
| --- | --- |
| `apps/web` | `pnpm lint`, `pnpm exec tsc --noEmit`, `node --experimental-strip-types --test tests/*.test.mjs`, `pnpm build` |
| `services/data-pipeline` | With the virtual environment active, run `python -m pytest`. Additional checks include `ruff check src tests`, `black --check src tests` and `mypy src`. |
| `apps/ios` | Run Product → Test in Xcode with the `RateRadar` scheme and a simulator. |

## API availability

The [web handlers](apps/web/src/app/api) define the following reads.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/fed/probabilities` | Consecutive eligible meetings starting with the next decision, or an empty data array |
| `GET /api/ecb/probabilities` | Empty data array. Use the ECB calendar for decision dates. |
| `GET /api/meetings/{id}/history?window=60d` | Eligible Fed observations before the scheduled release |
| `GET /api/status` | HTTP 200 for a usable Fed forecast, HTTP 503 when one is unavailable |

The status endpoint measures forecast availability. The calendar and
historical observations can remain available during a gap.

## Scheduled data checks

[The pipeline workflow](.github/workflows/pipeline-cron.yml) uses two weekday
UTC cron entries. In Berlin the scheduled times are **19:00 and 23:00 CET**
in winter and **20:00 and midnight the following day CEST** in summer.
Runs and quotes can be delayed. There is no separate meeting-day schedule.

- The Fed job uses `yfinance` and the configured target midpoint. A successful
  calculation can update the JSON archive. An empty result preserves the last
  file, which can still expire.
- The ECB job checks the published deposit facility rate. It does not create
  forward probabilities.
- The CLI supports optional database writes. Some connection outages are
  recoverable. Missing configuration and strict database checks can fail a run.
- The workflow can commit changed snapshots and derived content to the
  triggering branch. A successful run does not guarantee new data.
  [The outcomes file](services/data-pipeline/actuals.json) has no recorded
  decisions as of 2026-12-18, so there is no verified accuracy score.

## Deployment and contributions

Use `apps/web` as the Vercel project root. Check the current project
configuration, [CI workflow](.github/workflows/ci.yml) and Xcode scheme
before releasing. [Deployment notes](docs/DEPLOYMENT.md) contain historical
setup options. See [Contributing](docs/CONTRIBUTING.md) for the review workflow.

## License

[MIT](LICENSE) © Levin Schwab. The license covers the software and its
documentation. Check third-party data permissions separately.

## Financial information

The estimates depend on market inputs and modeling assumptions. Actual
decisions can differ. Nothing here recommends a trade, investment or change
to your financial plans.

<div align="center">

# finVerse AI
### Personalized Financial Planning Platform: an AI-powered Financial Operating System

**KL University · Final-year B.Tech project · Team `Y23-HTE-PROJECT-107` · Domain: Data Science**

Next.js · React · Tailwind CSS · Framer Motion · Recharts · FastAPI · PostgreSQL · Redis · Python · Scikit-learn · XGBoost · TensorFlow (LSTM)

</div>

---

## Abstract

finVerse AI is an AI-powered Financial Operating System that transforms traditional personal finance management into an intelligent decision-support platform. It analyzes users' income, expenses, savings, investments, and financial goals to provide personalized financial planning, risk assessment, wealth forecasting, and AI-driven recommendations. Key features include a **Financial Time Machine** for future wealth prediction, a **What-If Simulation Engine** for scenario-based planning, an **explainable Financial Health Score**, **spending anomaly detection**, and an **AI financial assistant**. Built for India: amounts in ₹ with lakh/crore formatting, and native categories such as UPI, rent, groceries, SIP and EMI.

## Team

| Role | Name / ID |
|---|---|
| Students | **2300031900** · **2300031897** |
| Mentor | **Dr. Sadam Kavitha** |
| Team ID | Y23-HTE-PROJECT-107 |
| Institution | KL University |

## Features

| Module | What it does | Tech |
|---|---|---|
| **Audience modes** | Global **View as** switcher: *Simple* (plain English for everyone), *Analyst* (full analytics), *Executive* (one-page board brief). Every page is rewritten per audience, not just filtered. See [Audience modes](#audience-modes) | `src/lib/audience/*` |
| **Dashboard** | Simple: verdict + traffic lights + "What should I do next?". Analyst: 8 KPIs, cash-flow decomposition, MoM/YoY table, category drill-down, factor contributions, model registry, CSV export. Executive: net worth, trajectory, allocation, liquidity, risk exposure, top 3 decisions in ₹, stress test, PDF brief | Recharts, Framer Motion |
| **Transactions** | Search, filters, sort, pagination, add/edit/delete, CSV import (our template **and** raw bank exports with Debit/Credit columns), CSV export, anomaly highlights | FastAPI, SQLAlchemy |
| **Financial Health Score** | 0–100 score from 6 factors with exact SHAP-style contributions, tips, 6-month history | Additive explainable model |
| **Financial Time Machine** | Scrub years 1–30: median projection with P10–P90 band, milestones (₹1 Cr, FIRE, goals), today's-rupees toggle, LSTM 12-month cash-flow forecast | TensorFlow LSTM + Monte Carlo |
| **What-If Simulator** | Salary hike, new EMI, SIP change and step-up, job loss, inflation, market return, one-time expense; live baseline vs scenario | Deterministic monthly simulation |
| **Goals** | Progress rings, success probability, required monthly SIP | Monte Carlo (2,000 paths) |
| **Risk Assessment** | 6-question profile + finances → Conservative / Moderate / Aggressive, Indian asset allocation, drivers | XGBoost classifier |
| **Anomalies** | Flagged spends with severity, reasons, "this is fine" feedback, anomaly map | IsolationForest + robust z-score + rules |
| **AI Assistant** | Chat grounded in your numbers (affordability, tax 80C/80D, SIP, forecasts…) that **answers in the active audience's voice**: plain yes/no + next step, metrics + assumptions, or bottom line + ₹ impact | TF-IDF retrieval + intent engine, `mode` param, optional OpenAI/Gemini |
| **Executive brief** | `/brief`: A4, print-to-PDF board report (always on the light "paper" theme): KPIs, summary, trajectory, balance sheet, decisions, stress test | Print CSS |
| **UX** | Enterprise design system: graphite/ink palette with one champagne accent + calm blue, light & dark themes, Inter + Newsreader type scale with tabular numerals, 8px grid, hairline borders, subtle elevation, breadcrumbs, workspace switcher, notifications, ⌘K palette, guided tour, short eased motion, `prefers-reduced-motion`, focus rings, skip link, WCAG AA contrast, responsive to 390px | Tailwind (CSS-variable tokens), Framer Motion |
| **Demo mode** | If the API is unreachable (or on a static deploy) the full app runs in the browser with a mock data layer and in-browser ML/simulation math | `src/lib/demo/*` |

## Architecture

```mermaid
flowchart LR
  subgraph Client["Browser · Next.js 14 (App Router)"]
    UI["Pages & components<br/>Tailwind · Framer Motion · Recharts"]
    API["lib/api.ts<br/>JWT client"]
    DEMO["lib/demo/*<br/>in-browser engine<br/>(Demo mode)"]
    UI --> API
    API -- "network error / static deploy" --> DEMO
  end

  subgraph Server["FastAPI (Python 3.11)"]
    R["Routers<br/>auth · profile · transactions · dashboard<br/>health-score · forecast · simulate · goals<br/>risk · anomalies · assistant"]
    S["Services<br/>analytics · csv_import · seed · demo"]
    ML["ML layer (app/ml)<br/>Health score · IsolationForest<br/>XGBoost · LSTM + Monte Carlo<br/>What-If · Goals MC · Assistant"]
    R --> S --> ML
  end

  API -- "REST /api/v1 (JWT)" --> R
  S <--> PG[("PostgreSQL<br/>(SQLite in dev)")]
  S <--> RD[("Redis cache<br/>(in-memory fallback)")]
  ML -. loads .-> ART[["artifacts/<br/>risk_xgb.json<br/>lstm_forecast.keras"]]
  ML -. optional .-> LLM["OpenAI / Gemini"]
```

More detail: [`docs/architecture.md`](docs/architecture.md) · ML: [`docs/ml-models.md`](docs/ml-models.md) · API: [`docs/api.md`](docs/api.md)

## Repository layout

```
finverse-ai/
├── frontend/                 Next.js 14 + TypeScript + Tailwind + Framer Motion + Recharts
│   └── src/
│       ├── app/              landing, login, register, onboarding, brief, (app)/{dashboard,transactions,health,
│       │                     time-machine,what-if,goals,risk,anomalies,assistant,settings}
│       ├── components/       ui/ (cards, data table, gauge, sliders, toasts…) · layout/ (shell, ⌘K, notifications) · audience/ · exec/
│       └── lib/              api.ts (live + demo fallback) · audience/ (copy, glossary, narrative) · demo/ (generator, engine, assistant, local backend)
├── backend/                  FastAPI · SQLAlchemy 2 · Alembic · Pydantic v2
│   ├── app/{api/routers, core, models, schemas, services, ml}
│   ├── app/ml/artifacts/     trained XGBoost + LSTM models (+ metrics JSON)
│   ├── app/ml/training/      train_risk.py · train_lstm.py
│   ├── alembic/              migrations
│   ├── scripts/seed.py       24-month Indian demo dataset
│   ├── sample_data/          CSVs to try the importer
│   └── tests/                pytest (ML + API)
├── ml/                       notebook + training entry points
├── docs/                     architecture, ML and API notes
├── docker-compose.yml        frontend · backend · postgres · redis
└── Makefile
```

## Quick start

### Option A: Docker (full stack)

```bash
cp .env.example .env          # optional: add OPENAI_API_KEY / GEMINI_API_KEY
docker compose up --build
```

* App: http://localhost:3000 → **Try demo** (or `demo@finverse.ai` / `demo1234`)
* API docs (Swagger): http://localhost:8000/docs · ReDoc: http://localhost:8000/redoc
* Health: http://localhost:8000/health

Set `INSTALL_ML=false` in `.env` to skip TensorFlow (smaller image; the Time Machine uses the statistical forecaster).

### Option B: Local development

**Backend** (Python 3.11+; uses SQLite automatically when `DATABASE_URL` is not set):

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt            # core API + scikit-learn + XGBoost
pip install -r requirements-ml.txt         # optional: TensorFlow for the LSTM
uvicorn app.main:app --reload --port 8000  # creates tables + seeds the demo user
pytest -q                                  # 20 tests
```

Use PostgreSQL / Redis locally by exporting e.g.
`DATABASE_URL=postgresql+psycopg2://finverse:finverse@localhost:5432/finverse`, `REDIS_URL=redis://localhost:6379/0`, then `alembic upgrade head`.
If Redis is not running the API logs a warning and uses an in-memory cache.

**Frontend** (Node 18+):

```bash
cd frontend
npm install
cp .env.example .env.local      # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                     # http://localhost:3000
```

### Option C: Static demo (no backend, deploy anywhere)

```bash
cd frontend && npm run build:static     # → frontend/out (NEXT_PUBLIC_DEMO_ONLY=1)
npx serve out                           # or drag `out/` to Vercel / Netlify / GitHub Pages

# served from a sub-path (e.g. GitHub Pages project site): every asset and link respects the base path
STATIC_EXPORT=1 NEXT_PUBLIC_DEMO_ONLY=1 NEXT_PUBLIC_BASE_PATH=/finverse-ai npx next build
```

On Vercel you can also deploy `frontend/` normally with env `NEXT_PUBLIC_DEMO_ONLY=1`.

Make shortcuts: `make install`, `make dev-backend`, `make dev-frontend`, `make test`, `make train`, `make seed`, `make static`, `make docker-up`.

## Audience modes

finVerse is built for three kinds of reader. The same models and the same numbers are **told three different ways**. A global **View as** switcher (top bar, onboarding step 1, ⌘K palette, Settings) changes language, density and components on every page. The choice is stored in `localStorage` (`fv_audience`). New users start in **Simple**.

| | **Simple**: for everyone | **Analyst**: for business analysts | **Executive**: for CXOs & wealth owners |
|---|---|---|---|
| Voice | Plain English, zero jargon: *"You're doing well. You save ₹23 of every ₹100 you earn."* | Precise definitions, formulas, benchmarks | Bottom line first, ₹ impact, decisions |
| Numbers | ₹ in words (₹4.3 lakh, ₹1.25 crore), ratios as "₹X of every ₹100" | Full precision, percentiles (P10/P50/P90), confidence, model accuracy | Lakh / crore, base / downside / upside |
| Status | Traffic lights (icon + words, never colour alone) | Deltas vs target, MoM / YoY | Healthy / Watch / Action required |
| Dashboard | Big verdict, 4 traffic-light tiles, **"What should I do next?"** list, simple charts with one-sentence takeaways | 8 KPIs, cash-flow decomposition, period comparison table, sortable category table with drill-down to the ledger, factor contributions, model registry, CSV export | Net worth hero, wealth trajectory (history + 10-yr band), allocation, liquidity / risk / leverage, **top 3 decisions ranked by ₹ impact**, stress-test table, **Download executive brief** |
| Explanations | Every metric has a **"What does this mean?"** popover with simple words + an everyday analogy | Popover shows definition + formula | Popover shows why it matters for decisions |
| Charts | Each chart has a one-sentence caption stating the takeaway (all modes, phrased per audience) | | |
| Extras | Optional guided tour on first visit (replay from Settings / ⌘K) | Tables everywhere are sortable and exportable | `/brief`: A4 print-to-PDF report |
| Assistant | Yes/no + one next step in plain words | Answer + *inputs used* + intent | **Bottom line**, 3 bullets with ₹, the call |

Per page: **Transactions** (plain labels / full ledger + export / largest outflows), **Health** (six habits with traffic lights / factor table with weights, sub-scores, points / two levers), **Time Machine** ("most likely" + likely range / P10–P90 table + LSTM 12-month forecast + assumptions / 5-10-20-30-year horizon summary), **What-If** (situation cards with a plain verdict / full levers + stress indicators / standard stress tests auto-run), **Goals** (chance you'll make it + monthly amount / sortable P(success) table / funding gap), **Risk** (investing style in plain words / class probabilities + feature drivers / mandate + bad-year drawdown), **Anomalies** ("Yes, this was me" with plain reasons / sortable table + detection pipeline / exceptions for sign-off), **Settings**, **Landing** (explains the three audiences with a live product preview).

**How it's built**: a central layer in `frontend/src/lib/audience/`:

| File | Purpose |
|---|---|
| `context.tsx` | `PrefsProvider`: audience + theme (persisted), no-flash theme boot script, forced theme for the printable brief |
| `copy.ts` | Page headers, navigation labels, nav groups and status vocabulary for each audience |
| `glossary.ts` | 27 metric definitions, each with `simple` + `analogy`, `analyst` + `formula`, `executive` |
| `narrative.ts` | Model output → verdicts, traffic lights, "what to do next" actions, chart captions, plain-English factor / anomaly / asset wording, executive decisions with ₹ impact |
| `brief.ts` | Loads everything the executive view and PDF brief need (incl. stress tests against a common default-economy baseline) |

Components: `components/audience/` (`Explain` popover, `AudienceSwitcher`, `ThemeToggle`, `GuidedTour`, traffic lights, captions, action list), `components/exec/` (trajectory, allocation, decisions, stress table), `components/ui/DataTable` (sortable, accessible, CSV export).

**Assistant API**: `POST /api/v1/assistant/chat` accepts an optional `"mode": "simple" | "analyst" | "executive"` (default `analyst`, so existing clients keep working). The rule engine's answer is rewritten for the audience, and when an LLM key is configured the system prompt carries the audience's style. The in-browser demo engine (`lib/demo/assistant.ts`) has hand-written simple and executive answers for every intent.

## Demo mode

`frontend/src/lib/api.ts` routes every call through `call(live, local)`:

1. **Try demo** first calls `POST /api/v1/auth/demo`. If the API is unreachable it signs into a local demo account instead.
2. Any network failure mid-session switches to demo mode (with a toast) and re-runs the request locally.
3. `NEXT_PUBLIC_DEMO_ONLY=1` forces demo mode (static export).

The demo layer (`src/lib/demo/`) is a TypeScript port of the backend: the same seeded transaction generator, health-score formula, robust z-score/duplicate/rare-merchant anomaly rules, a latent risk scorer that mirrors the XGBoost labels, the What-If engine, Monte Carlo forecasting, goal feasibility and the intent-based assistant. State persists in `localStorage`, so registering, onboarding, adding transactions and importing CSVs all work offline.

## ML models (summary)

| Model | Method | Explainability / output |
|---|---|---|
| Health Score | Weighted additive model over savings rate, emergency-fund months, debt-to-income, investment ratio, expense volatility, goal progress | `score = 50 + Σ wᵢ·100·(sᵢ−0.5)`: exact per-factor contributions (SHAP-equivalent for an additive model) |
| Anomalies | Robust z-score (median/MAD) per merchant & category + 200-tree IsolationForest + duplicate/rare-merchant rules | Score 0–1, severity, human-readable reasons |
| Risk | XGBoost multi-class (250 trees, depth 4) on 8,000 synthetic investor profiles, 11 features | Class probabilities, accuracy 0.81 / macro-F1 0.81, feature-importance × deviation drivers, allocation |
| Forecast | 2-layer LSTM (48→24) on 12-month windows of income-normalised net flow + month seasonality; Monte Carlo (500 lognormal paths) for bands | P10/P50/P90 per year, milestones; val MAE 0.070 vs 0.160 naive baseline. Falls back to seasonal-trend + Monte Carlo without TensorFlow |
| What-If | Deterministic month-by-month cash-flow simulation (salary growth, inflation, returns, EMI amortisation, SIP step-up, job loss, liquidity waterfall) | Baseline vs scenario series, runway, insights |
| Goals | Monte Carlo of monthly contributions with horizon-based asset mix | Success probability, required SIP |
| Assistant | TF-IDF retrieval over user facts + Indian finance knowledge base, regex intent engine, optional LLM rewrite | Grounded markdown answers, intent, sources |

Full write-up: [`docs/ml-models.md`](docs/ml-models.md).

## Screenshots

Captured from the static demo build (headless Chromium, 1440×900 unless noted). The demo user is *Aarav Sharma*, a Bengaluru software engineer with 24 months of synthetic data.

**Dashboard, one per audience**

| Simple (everyone) | Analyst | Executive |
|---|---|---|
| ![Simple](docs/screenshots/dashboard-simple.jpg) | ![Analyst](docs/screenshots/dashboard-analyst.jpg) | ![Executive](docs/screenshots/dashboard-executive.jpg) |
| ![Simple light](docs/screenshots/dashboard-simple-light.jpg) | ![Analyst light](docs/screenshots/dashboard-analyst-light.jpg) | ![Executive light](docs/screenshots/dashboard-executive-light.jpg) |

| Landing | Landing: three audiences |
|---|---|
| ![Landing](docs/screenshots/landing.jpg) | ![Audiences](docs/screenshots/landing-audiences.jpg) |
| **"What does this mean?" popover** | **Guided tour** |
| ![Explain](docs/screenshots/explain-popover.jpg) | ![Tour](docs/screenshots/guided-tour.jpg) |
| **Executive brief (print-to-PDF)** | **⌘K: switch view** |
| ![Brief](docs/screenshots/executive-brief.jpg) | ![Palette](docs/screenshots/command-palette.jpg) |
| **Assistant: Simple** | **Assistant: Executive** |
| ![Assistant simple](docs/screenshots/assistant-simple.jpg) | ![Assistant executive](docs/screenshots/assistant-executive.jpg) |
| **Health: Simple** | **Health: Analyst** |
| ![Health simple](docs/screenshots/health-simple.jpg) | ![Health](docs/screenshots/health-score.jpg) |
| **What-If: Simple** | **What-If: Executive stress tests** |
| ![What-If simple](docs/screenshots/what-if-simple.jpg) | ![What-If exec](docs/screenshots/what-if-executive.jpg) |
| **Time Machine (Analyst)** | **Goals (Simple)** |
| ![Time Machine](docs/screenshots/time-machine.jpg) | ![Goals](docs/screenshots/goals-simple.jpg) |
| **Risk (Executive)** | **Anomalies (Simple)** |
| ![Risk](docs/screenshots/risk-executive.jpg) | ![Anomalies](docs/screenshots/anomalies-simple.jpg) |
| **Transactions (Analyst)** | **Onboarding: choose your view** |
| ![Transactions](docs/screenshots/transactions.jpg) | ![Onboarding](docs/screenshots/onboarding.jpg) |

Mobile (390 px): ![Simple](docs/screenshots/mobile-simple.jpg) ![Analyst](docs/screenshots/mobile-analyst.jpg) ![Executive](docs/screenshots/mobile-executive.jpg)

## Testing

```bash
cd backend && pytest -q
```

Covers audience-aware assistant answers (`mode` = simple / analyst / executive, validation, backward-compatible default), INR formatting, monthly aggregation, health-score decomposition, anomaly recall/precision on injected outliers, What-If monotonicity and determinism, XGBoost class sanity, forecast band ordering (statistical + LSTM), goal feasibility, the bank-CSV parser, and API flows (register/login/me, auth guard, onboarding, demo analytics, transactions CRUD + CSV upload, assistant intents).

## Environment variables (backend)

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./finverse.db` | PostgreSQL in Docker, SQLite for dev |
| `REDIS_URL` | `redis://localhost:6379/0` | Cache (falls back to memory) |
| `SECRET_KEY` | dev value | JWT signing key: **change in production** |
| `CORS_ORIGINS` | `*` | Comma-separated origins |
| `AUTO_CREATE_TABLES` | `true` | `create_all` on startup (Docker uses Alembic instead) |
| `SEED_DEMO_ON_STARTUP` | `true` | Create the demo user if missing |
| `FORECAST_USE_LSTM` | `true` | Use the LSTM when TensorFlow is available |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` | empty | Optional LLM for the assistant |

## Disclaimer

Academic project. Projections are probabilistic estimates on synthetic-trained models and are **not SEBI-registered investment advice**.

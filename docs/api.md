# API reference

Base URL: `http://localhost:8000`. All routes below are prefixed with `/api/v1` except `/health` and `/`.
Interactive docs: **`/docs`** (Swagger UI, use *Authorize* with `demo@finverse.ai` / `demo1234`) and **`/redoc`**.

Auth: `Authorization: Bearer <JWT>` from `/auth/login`, `/auth/register` or `/auth/demo`.

| Method | Path | Summary |
|---|---|---|
| `GET` | `/` | Root |
| `GET` | `/health` | Health |
| `POST` | `/api/v1/auth/register` | Register |
| `POST` | `/api/v1/auth/login` | Login |
| `POST` | `/api/v1/auth/token` | OAuth2 password flow (Swagger 'Authorize' button) |
| `POST` | `/api/v1/auth/demo` | Log in as the seeded demo user |
| `GET` | `/api/v1/auth/me` | Me |
| `GET` | `/api/v1/profile` | Get Profile |
| `PUT` | `/api/v1/profile` | Update Profile |
| `POST` | `/api/v1/profile/onboarding` | Complete the onboarding wizard |
| `POST` | `/api/v1/profile/reset-demo` | Regenerate demo data (demo user only) |
| `GET` | `/api/v1/transactions` | List Transactions |
| `POST` | `/api/v1/transactions` | Create Transaction |
| `GET` | `/api/v1/transactions/meta` | Categories and payment methods |
| `PUT` | `/api/v1/transactions/{tx_id}` | Update Transaction |
| `DELETE` | `/api/v1/transactions/{tx_id}` | Delete Transaction |
| `POST` | `/api/v1/transactions/upload` | Import a bank statement CSV |
| `GET` | `/api/v1/transactions/export` | Export all transactions as CSV |
| `GET` | `/api/v1/dashboard` | Dashboard summary (KPIs, cash flow, categories, insights) |
| `GET` | `/api/v1/health-score` | Explainable Financial Health Score |
| `GET` | `/api/v1/forecast` | Financial Time Machine (GET) |
| `POST` | `/api/v1/forecast` | Financial Time Machine |
| `POST` | `/api/v1/simulate` | What-If simulation: baseline vs scenario |
| `GET` | `/api/v1/risk` | Latest risk assessment |
| `POST` | `/api/v1/risk/assess` | Run the XGBoost risk classifier on questionnaire answers |
| `GET` | `/api/v1/anomalies` | Flagged transactions with reasons |
| `POST` | `/api/v1/anomalies/scan` | Re-run anomaly detection |
| `POST` | `/api/v1/anomalies/{tx_id}/dismiss` | Mark a flagged transaction as normal |
| `GET` | `/api/v1/goals` | List Goals |
| `POST` | `/api/v1/goals` | Create Goal |
| `PUT` | `/api/v1/goals/{goal_id}` | Update Goal |
| `DELETE` | `/api/v1/goals/{goal_id}` | Delete Goal |
| `POST` | `/api/v1/assistant/chat` | Ask the AI financial assistant. Body: `{message, history?, mode?}` with `mode` ∈ `simple` \| `analyst` (default) \| `executive`; the response echoes `mode` |
| `POST` | `/api/v1/assistant/stream` | Same as /chat but streamed word-by-word (Server-Sent Events) |
| `GET` | `/api/v1/assistant/suggestions` | Suggestions |
| `GET` | `/api/v1/assistant/history` | History |

## Examples

```bash
TOKEN=$(curl -s -X POST localhost:8000/api/v1/auth/demo | jq -r .access_token)
curl -H "Authorization: Bearer $TOKEN" localhost:8000/api/v1/dashboard
curl -H "Authorization: Bearer $TOKEN" "localhost:8000/api/v1/forecast?years=30"
curl -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"years":10,"new_emi":20000,"new_emi_months":60,"job_loss_months":6}' localhost:8000/api/v1/simulate
curl -X POST -H "Authorization: Bearer $TOKEN" -F file=@sample_data/sample_bank_statement.csv localhost:8000/api/v1/transactions/upload
curl -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"message":"Can I afford a 12 lakh car?","mode":"executive"}' localhost:8000/api/v1/assistant/chat
```

## CSV import format

Template: `date,amount,type,category,merchant,payment_method,description` (`type` ∈ income | expense | investment).
Bank exports are also accepted: date columns such as `Txn Date` / `Value Date` (dd/mm/yyyy etc.), `Narration` / `Particulars`,
and `Debit`/`Credit` or `Withdrawal Amt`/`Deposit Amt`. Missing categories are inferred from merchant keywords
(Swiggy → Food & Dining, BESCOM → Utilities, SIP → SIP, NoBroker → Rent, …). See `backend/sample_data/`.


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_register_login_me(client):
    r = client.post("/api/v1/auth/register", json={"full_name": "Test User", "email": "t@example.com", "password": "secret123"})
    assert r.status_code == 201
    r = client.post("/api/v1/auth/login", json={"email": "t@example.com", "password": "secret123"})
    assert r.status_code == 200
    token = r.json()["access_token"]
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.json()["email"] == "t@example.com" and me.json()["onboarded"] is False
    assert client.post("/api/v1/auth/login", json={"email": "t@example.com", "password": "nope"}).status_code == 401


def test_auth_required(client):
    assert client.get("/api/v1/dashboard").status_code == 401


def test_onboarding_flow(client):
    r = client.post("/api/v1/auth/register", json={"full_name": "New User", "email": "new@example.com", "password": "secret123"})
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    body = {
        "age": 30, "monthly_income": 90000, "monthly_expenses": 30000, "monthly_rent": 20000, "monthly_sip": 10000,
        "cash_savings": 200000, "investments_value": 300000, "goals": [{"name": "Car", "target_amount": 800000, "target_date": "2029-12-31"}],
        "risk_answers": {"horizon": 3, "loss_reaction": 3, "knowledge": 2, "income_stability": 3, "experience": 2, "goal_priority": 3},
    }
    r = client.post("/api/v1/profile/onboarding", json=body, headers=h)
    assert r.status_code == 200 and r.json()["onboarded"]
    d = client.get("/api/v1/dashboard", headers=h).json()
    assert d["kpis"]["monthly_income"] > 0
    assert len(client.get("/api/v1/goals", headers=h).json()) == 1


def test_demo_dashboard_and_analytics(client, demo_headers):
    d = client.get("/api/v1/dashboard", headers=demo_headers).json()
    assert d["kpis"]["net_worth"] > 0 and len(d["cash_flow"]) >= 23
    h = client.get("/api/v1/health-score", headers=demo_headers).json()
    assert 0 <= h["score"] <= 100
    a = client.get("/api/v1/anomalies", headers=demo_headers).json()
    assert a["count"] >= 3
    f = client.get("/api/v1/forecast?years=10", headers=demo_headers).json()
    assert len(f["years"]) == 10
    s = client.post("/api/v1/simulate", headers=demo_headers, json={"years": 5, "job_loss_months": 3}).json()
    assert s["delta"] < 0
    r = client.post("/api/v1/risk/assess", headers=demo_headers, json={"horizon": 4, "loss_reaction": 4, "knowledge": 4, "income_stability": 4, "experience": 4, "goal_priority": 4}).json()
    assert r["profile"] in ("Moderate", "Aggressive")


def test_transactions_crud_and_csv(client, demo_headers):
    r = client.post("/api/v1/transactions", headers=demo_headers, json={"date": "2026-01-15", "amount": 499, "type": "expense", "category": "Entertainment", "merchant": "Test OTT"})
    assert r.status_code == 201
    tx_id = r.json()["id"]
    r = client.put(f"/api/v1/transactions/{tx_id}", headers=demo_headers, json={"amount": 599})
    assert r.json()["amount"] == 599
    page = client.get("/api/v1/transactions?q=test%20ott", headers=demo_headers).json()
    assert page["total"] >= 1
    assert client.delete(f"/api/v1/transactions/{tx_id}", headers=demo_headers).status_code == 204
    csv_bytes = b"date,amount,type,category,merchant\n2026-02-01,1200,expense,Groceries,BigBasket\n"
    r = client.post("/api/v1/transactions/upload", headers=demo_headers, files={"file": ("t.csv", csv_bytes, "text/csv")})
    assert r.status_code == 200 and r.json()["imported"] == 1


def test_assistant(client, demo_headers):
    r = client.post("/api/v1/assistant/chat", headers=demo_headers, json={"message": "Can I afford a 10 lakh car?"})
    body = r.json()
    assert r.status_code == 200 and body["intent"] == "afford" and "₹" in body["answer"]
    r = client.post("/api/v1/assistant/chat", headers=demo_headers, json={"message": "how to save tax under 80C"})
    assert r.json()["intent"] == "tax"


def test_assistant_audience_modes(client, demo_headers):
    q = {"message": "Am I saving enough?"}
    simple = client.post("/api/v1/assistant/chat", headers=demo_headers, json={**q, "mode": "simple"}).json()
    analyst = client.post("/api/v1/assistant/chat", headers=demo_headers, json={**q, "mode": "analyst"}).json()
    execu = client.post("/api/v1/assistant/chat", headers=demo_headers, json={**q, "mode": "executive"}).json()
    assert simple["mode"] == "simple" and "of every ₹100" in simple["answer"] and "SIP" not in simple["answer"]
    assert analyst["mode"] == "analyst" and "Inputs used" in analyst["answer"]
    assert execu["mode"] == "executive" and execu["answer"].startswith("**Bottom line:**")
    assert client.post("/api/v1/assistant/chat", headers=demo_headers, json={**q, "mode": "bogus"}).status_code == 422
    # default (no mode) stays backward compatible
    assert client.post("/api/v1/assistant/chat", headers=demo_headers, json=q).json()["mode"] == "analyst"

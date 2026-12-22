"""Smoke test: analyst view of Time Machine / Risk / Anomalies shows the server model labels."""
import sys, json, re
from playwright.sync_api import sync_playwright
U = sys.argv[1] if len(sys.argv) > 1 else "https://revanth-sai-2006.github.io/finverse-ai/"
SHOT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/work/fv-ml/smoke"
import os; os.makedirs(SHOT, exist_ok=True)
res = {}
with sync_playwright() as p:
    from urllib.parse import urlsplit
    px = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy") or os.environ.get("HTTP_PROXY") or os.environ.get("http_proxy")
    kw = {}
    if px:
        u = urlsplit(px); kw["proxy"] = {"server": f"{u.scheme}://{u.hostname}:{u.port}", **({"username": u.username, "password": u.password or ""} if u.username else {})}
    b = p.chromium.launch(executable_path="/home/sandbox/.cache/ms-playwright/chromium-1134/chrome-linux/chrome", **kw)
    print("proxy" if px else "no-proxy", flush=True)
    q = b.new_page(viewport={"width": 1440, "height": 900}); errs = []; ml = []
    q.on("pageerror", lambda e: errs.append(str(e)[:120]))
    q.on("response", lambda r: "finverse_ml" in r.url and ml.append(f"{r.request.method} {r.url.split('/server/')[-1]} {r.status}"))
    q.on("requestfailed", lambda r: "finverse_ml" in r.url and ml.append(f"FAILED {r.url} {r.failure}"))
    q.goto(U, wait_until="domcontentloaded", timeout=60000); q.wait_for_timeout(4000)
    q.evaluate("localStorage.setItem('fv_tour_done','1'); localStorage.setItem('fv_audience','analyst')")
    q.get_by_role("button", name="Explore the live demo").first.click(); q.wait_for_url("**/dashboard/**"); q.wait_for_timeout(1500)
    for page, pat in [("time-machine", r"LSTM \(TensorFlow\) \+ Monte Carlo|Seasonal trend[^<]*"), ("risk", r"XGBoost classifier[^<]*|browser \(demo\)[^<]*"), ("anomalies", r"Isolation Forest \(200 trees\)[^<]*")]:
        q.goto(U.rstrip("/") + f"/{page}/", wait_until="domcontentloaded", timeout=60000); q.wait_for_timeout(7000)
        html = q.content()
        res[page] = sorted(set(m.group(0) for m in re.finditer(pat, html)))
        q.screenshot(path=f"{SHOT}/{page}.png")
    res["ml_requests"] = ml; res["page_errors"] = errs
    b.close()
print(json.dumps(res, indent=1))

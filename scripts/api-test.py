#!/usr/bin/env python3
"""
ARdesign API Test Suite — запуск: python3 scripts/api-test.py [--base URL]
Тестирует все эндпоинты без зависимости от rate-limiter.
Используется вручную и в CI.
"""
import urllib.request, urllib.error, json, time, sys, argparse
from urllib.parse import quote

parser = argparse.ArgumentParser()
parser.add_argument("--base", default="http://127.0.0.1:3000")
args = parser.parse_args()
BASE = args.base.rstrip("/")

PASS = FAIL = WARN = 0
failures = []
TOKEN = None

def ok(msg):
    global PASS; PASS += 1
    print(f"  ✓ {msg}")

def fail(msg):
    global FAIL; FAIL += 1
    failures.append(msg)
    print(f"  ✗ {msg}")

def warn(msg):
    global WARN; WARN += 1
    print(f"  ⚠ {msg}")

def req(path, method="GET", body=None, token=None):
    url = BASE + path
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        r = urllib.request.urlopen(
            urllib.request.Request(url, data=data, headers=headers, method=method),
            timeout=10
        )
        return r.getcode(), json.loads(r.read()), None
    except urllib.error.HTTPError as e:
        try:    return e.code, json.loads(e.read()), None
        except: return e.code, {}, None
    except Exception as ex:
        return None, None, str(ex)

def check(label, path, method="GET", body=None, token=None, expect=200):
    code, resp, err = req(path, method, body, token)
    if err:
        fail(f"{label} — ERR: {err}")
        return None, None
    if code == expect:
        ok(f"{label} (HTTP {code})")
    elif code == 429:  # rate limit — по коду, а не по тексту сообщения (оно локализовано)
        warn(f"{label} — rate limited (HTTP {code})")
    else:
        fail(f"{label} — expected HTTP {expect}, got {code}: {str(resp)[:100]}")
    return code, resp


# ── Wait for server ─────────────────────────────────
print(f"\n  Connecting to {BASE}...")
for _ in range(10):
    try:
        urllib.request.urlopen(BASE + "/api/products?limit=1", timeout=3)
        break
    except:
        time.sleep(1)
else:
    print("  ✗ Server not reachable — start with: npm run server")
    sys.exit(1)

print("\n══════════════════════════════════════════════════")
print(f"  ARdesign API Test Suite  [{BASE}]")
print("══════════════════════════════════════════════════")


# ── 1. CATALOG ──────────────────────────────────────
print("\n─── 1. Catalog ──────────────────────────────────")

code, resp = check("GET /api/products", "/api/products")
if isinstance(resp, list):
    ok(f"  → {len(resp)} products total")

code, resp = check("GET /api/products?limit=5", "/api/products?limit=5")
if isinstance(resp, list):
    if len(resp) == 5:
        ok(f"  → limit=5 works correctly")
    else:
        fail(f"  → limit=5 returned {len(resp)} (should be 5)")

code, resp = check("GET /api/products?limit=3&offset=0", "/api/products?limit=3&offset=0")
if isinstance(resp, list):
    first_page = [p["id"] for p in resp]
code, resp = check("GET /api/products?limit=3&offset=3", "/api/products?limit=3&offset=3")
if isinstance(resp, list):
    second_page = [p["id"] for p in resp]
    overlap = set(first_page) & set(second_page)
    if overlap:
        fail(f"  → pagination overlaps: {overlap}")
    else:
        ok(f"  → pagination OK (no overlap between pages)")

code, resp = check("GET /api/products?category=entrance", "/api/products?category=entrance")
if isinstance(resp, list):
    wrong_cat = [p for p in resp if p.get("category") != "entrance"]
    ok(f"  → {len(resp)} entrance doors, all correct category") if not wrong_cat \
        else fail(f"  → {len(wrong_cat)} products have wrong category")

code, resp = check("GET /api/products?category=interior", "/api/products?category=interior")
if isinstance(resp, list):
    ok(f"  → {len(resp)} interior doors")

code, resp = check("GET /api/products?sort=price_asc", "/api/products?sort=price_asc")
if isinstance(resp, list) and len(resp) >= 2:
    prices = [p["price"] for p in resp if p.get("price") is not None]
    sorted_ok = all(prices[i] <= prices[i+1] for i in range(len(prices)-1))
    ok(f"  → price_asc sorted correctly: {prices[:4]}...") if sorted_ok \
        else fail(f"  → price_asc NOT sorted: {prices[:4]}")

code, resp = check("GET /api/products?sort=price_desc", "/api/products?sort=price_desc")
if isinstance(resp, list) and len(resp) >= 2:
    prices = [p["price"] for p in resp if p.get("price") is not None]
    sorted_ok = all(prices[i] >= prices[i+1] for i in range(len(prices)-1))
    ok(f"  → price_desc sorted correctly: {prices[:4]}...") if sorted_ok \
        else fail(f"  → price_desc NOT sorted: {prices[:4]}")

code, resp = check("GET /api/product/1", "/api/product/1")
if resp and "product" in resp:
    p = resp["product"]
    ok(f"  → '{p['name']}' cat={p['category']} GLB=...{p['model_url'][-20:]}")
    if resp.get("similar"):
        ok(f"  → {len(resp['similar'])} similar products")

check("GET /api/product/999999 → 404", "/api/product/999999", expect=404)
check("GET /api/product/0 → 400",      "/api/product/0",      expect=400)
check("GET /api/product/-1 → 400",     "/api/product/-1",     expect=400)

code, resp = check("GET /api/search?q=Арм", f"/api/search?q={quote('Арм')}")
if isinstance(resp, list):
    ok(f"  → {len(resp)} search results for 'Арм'")

check("GET /api/search?q= (empty → 400)", "/api/search?q=", expect=400)

code, resp = check("GET /api/categories", "/api/categories")
if isinstance(resp, list):
    ok(f"  → categories: {resp}")

code, resp = check("GET /api/manufacturers", "/api/manufacturers")
if isinstance(resp, list):
    ok(f"  → {len(resp)} manufacturers")


# ── 2. AUTH ──────────────────────────────────────────
print("\n─── 2. Auth ─────────────────────────────────────")
ts = int(time.time())
email = f"qa_{ts}@ardesign.by"

code, resp = check("POST /api/auth/register", "/api/auth/register", "POST",
    {"email": email, "password": "QApass99!", "consent": True})
if resp and "token" in resp:
    TOKEN = resp["token"]
    user = resp.get("user", {})
    ok(f"  → JWT {len(TOKEN)} chars | role={user.get('role')} plan={user.get('plan')}")

    check("POST /api/auth/login (correct)", "/api/auth/login", "POST",
          {"email": email, "password": "QApass99!"})
    check("POST /api/auth/login (wrong pw → 401)", "/api/auth/login", "POST",
          {"email": email, "password": "wrong"}, expect=401)

    code, resp = check("GET /api/auth/me (auth)", "/api/auth/me", token=TOKEN)
    if resp: ok(f"  → email={resp.get('email')} id={resp.get('id')}")

    check("GET /api/auth/me (no token → 401)", "/api/auth/me", expect=401)
    check("GET /api/auth/me (bad token → 401)", "/api/auth/me",
          token="bad.jwt.token", expect=401)
    check("POST /api/auth/register (duplicate → 409)", "/api/auth/register", "POST",
          {"email": email, "password": "QApass99!", "consent": True}, expect=409)
    check("POST /api/auth/register (no consent → 422)", "/api/auth/register", "POST",
          {"email": f"nc_{ts}@test.by", "password": "QApass99!"}, expect=422)
    check("POST /api/auth/login (missing pw → 422)", "/api/auth/login", "POST",
          {"email": email}, expect=422)
else:
    warn("Registration failed — skipping auth-dependent tests")


# ── 3. AI DESIGN ─────────────────────────────────────
print("\n─── 3. AI Design ────────────────────────────────")
code, ai = check("POST /api/ai/design", "/api/ai/design", "POST",
    {"product_name": "Армада Форт", "category": "entrance"})
if ai and "style" in ai:
    ok(f"  → style='{ai['style']}' | fallback OK")
    ok(f"  → colors={ai.get('colors',[])} emoji={ai.get('emoji','?')}")
check("POST /api/ai/design (empty body)", "/api/ai/design", "POST", {})


# ── 4. AR VIEWS ──────────────────────────────────────
print("\n─── 4. AR View Tracking ─────────────────────────")
if TOKEN:
    code, ar = check("POST /api/ar-view (auth)", "/api/ar-view", "POST",
        {"model_id": 1}, token=TOKEN)
    if ar and "allowed" in ar:
        ok(f"  → allowed={ar['allowed']} used={ar.get('used')} remaining={ar.get('remaining')}")

    check("POST /api/ar-view (no model_id → 400)", "/api/ar-view", "POST",
          {}, token=TOKEN, expect=400)
    check("POST /api/ar-view (product 999 → 404)", "/api/ar-view", "POST",
          {"model_id": 999999}, token=TOKEN, expect=404)
    check("POST /api/ar-view (no auth → 401)", "/api/ar-view", "POST",
          {"model_id": 1}, expect=401)


# ── 5. TRY OWN OBJECT ────────────────────────────────
print("\n─── 5. Try Own Object ───────────────────────────")
code, resp = check("POST /api/ar/try-object (no Meshy → 503)", "/api/ar/try-object",
    "POST", {"image_data": "data:image/jpeg;base64,/9j/abc"}, expect=503)
if resp: ok(f"  → '{resp.get('error','?')}'")
check("POST /api/ar/try-object (no data → 400)", "/api/ar/try-object", "POST", {}, expect=400)
check("GET /api/ar/try-object/bad_id → 400",    "/api/ar/try-object/bad_id", expect=400)


# ── 6. SOCIAL ────────────────────────────────────────
print("\n─── 6. Social ───────────────────────────────────")
code, resp = check("GET /api/reviews/1", "/api/reviews/1")
if isinstance(resp, list): ok(f"  → {len(resp)} reviews")

if TOKEN:
    check("POST /api/wishlist", "/api/wishlist", "POST", {"product_id": 2}, token=TOKEN)
    code, wl = check("GET /api/wishlist", "/api/wishlist", token=TOKEN)
    if isinstance(wl, list): ok(f"  → {len(wl)} wishlist items")
    check("DELETE /api/wishlist/2", "/api/wishlist/2", "DELETE", None, token=TOKEN)
    check("GET /api/wishlist (no auth → 401)", "/api/wishlist", expect=401)


# ── 7. PUSH ──────────────────────────────────────────
print("\n─── 7. Push / PWA ───────────────────────────────")
code, resp = check("GET /api/push/vapid-key", "/api/push/vapid-key")
if resp and "publicKey" in resp:
    ok(f"  → VAPID key: {len(resp['publicKey'])} chars")


# ── 8. PROTECTED ROUTES ──────────────────────────────
print("\n─── 8. Route Guards (auth) ──────────────────────")
for method, path in [
    ("GET",  "/api/seller/stats"),
    ("GET",  "/api/seller/products"),
    ("GET",  "/api/admin/stats"),
    ("GET",  "/api/admin/audit"),
    ("POST", "/api/payments/create"),
]:
    check(f"{method} {path} (no auth → 401)", path, method,
          {} if method == "POST" else None, expect=401)

if TOKEN:
    check("GET /api/seller/stats (user → 403)", "/api/seller/stats", token=TOKEN, expect=403)
    check("GET /api/admin/stats (user → 403)",  "/api/admin/stats",  token=TOKEN, expect=403)


# ── 9. SECURITY ──────────────────────────────────────
print("\n─── 9. Security ─────────────────────────────────")
code, resp = check("XSS in search", f"/api/search?q={quote('<script>alert(1)</script>')}")
if isinstance(resp, list):
    reflected = any("<script>" in str(item).lower() for item in resp)
    fail("XSS REFLECTED in results!") if reflected else ok("XSS not reflected in search")

# Large payload
big_body = {"email": "x@y.by", "password": "x" * 10000, "consent": True}
big = json.dumps(big_body)
code, resp, _ = req("/api/auth/register", "POST", json.loads(big))
ok(f"Large payload handled → HTTP {code}") if code in (400, 413, 422) \
    else warn(f"Large payload → HTTP {code}")

# Logout with token
if TOKEN:
    check("POST /api/auth/logout", "/api/auth/logout", "POST", {}, token=TOKEN)


# ── SUMMARY ──────────────────────────────────────────
print()
print("══════════════════════════════════════════════════")
print(f"  RESULTS:  ✓ {PASS} passed  ✗ {FAIL} failed  ⚠ {WARN} rate-limited")
print("══════════════════════════════════════════════════")
if FAIL == 0:
    print("  STATUS: ALL TESTS PASSED ✓")
    sys.exit(0)
else:
    print(f"  STATUS: {FAIL} FAILURE(S):")
    for f in failures:
        print(f"    ✗ {f}")
    sys.exit(1)

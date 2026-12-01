import os, sys, tempfile, time
os.environ["DB_PATH"] = os.path.join(tempfile.mkdtemp(), "t.db")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
import app as A
c = A.app.test_client()
def H(t): return {"Authorization": "Bearer " + t}
def post(url, tok=None, **j):
    r = c.post(url, json=j, headers=H(tok) if tok else {}); return r.status_code, r.get_json()
def test_full_flow():
    s, f = post("/api/auth/farmer", phone="9876543210", otp="000000"); assert s == 400
    s, f = post("/api/auth/farmer", phone="9876543210", otp="123456", name="Test Farmer"); assert s == 200 and f["user"]["points"] == 100
    ft = f["token"]
    s, l = post("/api/listings", ft, crop="tomato", qty=100, reserve=16, harvest="2026-11-29"); assert s == 200 and l["passport"]
    lid = l["id"]
    assert c.get("/api/passport/" + l["passport"]).get_json()["verified"]
    toks = {}
    for i, n in enumerate(["B1", "B2", "B3"]):
        s, b = post("/api/auth/buyer", name=n, phone=f"930000000{i}", password="secret1"); assert s == 200; toks[n] = b["token"]
        assert post("/api/wallet/topup", b["token"], amount=5000)[0] == 200
    assert post(f"/api/listings/{lid}/bids", toks["B1"], price=10)[0] == 400                    # below reserve
    assert post(f"/api/listings/{lid}/bids", toks["B1"], price=17)[0] == 200
    assert post(f"/api/listings/{lid}/bids", toks["B2"], price=17.05)[0] == 400                 # below increment
    assert post(f"/api/listings/{lid}/bids", toks["B2"], price=18)[0] == 200
    s, x = post(f"/api/listings/{lid}/bids", toks["B3"], price=60); assert s == 402            # needs Rs 6000 > wallet
    me = c.get("/api/me", headers=H(toks["B1"])).get_json(); assert me["held"] == 0              # outbid hold released
    top = c.get(f"/api/listings/{lid}").get_json()["bids"][0]; assert top["price"] == 18 and top["meter"]["label"]
    s, a = post(f"/api/bids/{top['id']}/accept", ft); assert s == 200 and a["amount"] == 1800
    assert post(f"/api/bids/{top['id']}/accept", ft)[0] == 400                                 # cannot accept twice
    oid = a["order"]; assert post(f"/api/orders/{oid}/dispatch", ft)[0] == 200
    assert post(f"/api/orders/{oid}/deliver", toks["B2"])[0] == 200
    assert post(f"/api/orders/{oid}/claims", toks["B2"], kind="PARTIAL_REFUND", pct=30, photos=1)[0] == 400   # weak evidence rejected
    s, cl = post(f"/api/orders/{oid}/claims", toks["B2"], kind="PARTIAL_REFUND", pct=30, photos=3, qr_scanned=True); assert s == 200 and cl["evidence_score"] >= 60
    admin = c.post("/api/auth/login", json={"phone": "9999999999", "password": "demo123"}).get_json()["token"]
    s, d = post(f"/api/claims/{cl['claim']}/decision", admin, outcome="APPROVE"); assert s == 200 and d["refunded"] == 540
    b2 = c.get("/api/me", headers=H(toks["B2"])).get_json(); assert b2["balance"] == 5000 - 1800 + 540
    fm = c.get("/api/me", headers=H(ft)).get_json(); assert fm["balance"] == 1260 and fm["points"] > 100
    assert c.get("/api/ledger/verify").get_json()["valid"] is True
    assert "Rs" in post("/api/agent", ft, text="tomato price")[1]["reply"]
def test_replacement_and_rejection():
    admin = c.post("/api/auth/login", json={"phone": "9999999999", "password": "demo123"}).get_json()["token"]
    assert c.get("/api/claims", headers=H(admin)).status_code == 200
    assert c.get("/api/market/ragi").get_json()["trend"] in ("up", "down", "flat")
    cands = A.app.test_request_context(); 
    with A.app.app_context():
        r = A.replacement_candidates("tomato", 500, "B", 4, 99); assert r and r[0]["score"] > 0
if __name__ == "__main__":
    test_full_flow(); test_replacement_and_rejection(); print("ALL TESTS PASSED")

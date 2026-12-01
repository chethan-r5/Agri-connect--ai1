"""Tests for the new/altered backend features: crops, 22 languages, contact form, landing + app routes."""
import os, sys, tempfile
os.environ["DB_PATH"] = os.path.join(tempfile.mkdtemp(), "x.db")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
import app as A
c = A.app.test_client()

def test_crops():
    L = c.get("/api/crops").get_json(); assert len(L) >= 28 and {"season", "soil", "water", "note", "modal"} <= set(L[0])
    assert all(x["category"] == "pulse" for x in c.get("/api/crops?category=pulse").get_json())
    assert c.get("/api/crops?q=ragi").get_json()[0]["slug"] == "ragi"
    d = c.get("/api/crops/rice").get_json(); assert d["inspection_hours"] == 72
    assert c.get("/api/crops/tomato").get_json()["inspection_hours"] == 24
    assert c.get("/api/crops/nope").status_code == 404
    assert "turmeric" in A.MODAL and c.get("/api/market/turmeric").get_json()["trend"]      # every crop works in market + listings

def test_languages():
    L = c.get("/api/languages").get_json(); codes = {x["code"] for x in L}
    assert len(L) == 23 and {"en", "hi", "kn", "ta", "te", "ml", "mr", "bn", "gu", "pa", "or", "as", "ur", "ne", "sa", "sd", "ks", "kok", "mai", "doi", "brx", "mni", "sat"} == codes
    assert next(x for x in L if x["code"] == "ur")["rtl"] is True
    keys = set(A.LANGS["en"]["t"]); assert all(set(v["t"]) == keys for v in A.LANGS.values())

def test_contact():
    ok = {"name": "Asha", "email": "a@b.in", "message": "Hello team", "lang": "hi"}
    assert c.post("/api/contact", json={**ok, "email": "bad"}).status_code == 400
    assert c.post("/api/contact", json={**ok, "message": "hi"}).status_code == 400
    assert c.post("/api/contact", json=ok).status_code == 200
    assert c.post("/api/contact", json={**ok, "website": "spam"}).get_json()["ok"]            # honeypot: silently dropped
    adm = c.post("/api/auth/login", json={"phone": "9999999999", "password": "demo123"}).get_json()["token"]
    rows = c.get("/api/contacts", headers={"Authorization": "Bearer " + adm}).get_json(); assert len(rows) == 1 and rows[0]["name"] == "Asha"
    assert c.get("/api/contacts").status_code == 401
    A.hits.clear()
    for _ in range(5): c.post("/api/contact", json=ok)
    assert c.post("/api/contact", json=ok).status_code == 429                                  # rate limit

def test_pages_and_headers():
    r = c.get("/"); assert r.status_code == 200 and b"AgriConnect" in r.data and r.headers["X-Content-Type-Options"] == "nosniff"
    assert c.get("/app/").status_code == 200 and c.get("/i18n.json").status_code == 200

if __name__ == "__main__":
    test_crops(); test_languages(); test_contact(); test_pages_and_headers(); print("EXTRA TESTS PASSED")

"""AgriConnect AI + AgriShield AI - compact working backend (Flask + SQLite, live bids via Server-Sent Events)."""
import os, json, time, hashlib, math, random, sqlite3, queue, threading
from functools import wraps
from flask import Flask, request, jsonify, g, Response, send_from_directory
from itsdangerous import URLSafeTimedSerializer, BadSignature
from werkzeug.security import generate_password_hash, check_password_hash

BASE = os.path.dirname(os.path.abspath(__file__))
DB = os.environ.get("DB_PATH", os.path.join(BASE, "agri.db"))
SECRET = os.environ.get("SECRET_KEY", "dev-only-change-me")
DEMO_OTP = os.environ.get("DEMO_OTP", "123456")          # sandbox OTP (use a real SMS provider in production)
INSPECTION_HOURS = {"veg": 24, "grain": 72}
app = Flask(__name__, static_folder=os.path.join(BASE, "..", "frontend-vanilla"), static_url_path="")
tok = URLSafeTimedSerializer(SECRET)
lock = threading.RLock()
subs = {}   # listing_id -> [queues]  (live bid stream)

# ---- reference data: shared/crops.json + shared/i18n.json (sample prices; replace with Agmarknet/data.gov.in ingestion) ----
SHARED = os.path.join(BASE, "..", "shared")
def load_shared(name):
    with open(os.path.join(SHARED, name), encoding="utf-8") as f: return json.load(f)
CROPS = {c["slug"]: c for c in load_shared("crops.json")}
LANGS = load_shared("i18n.json")
MODAL = {k: v["modal"] for k, v in CROPS.items()}                       # SAMPLE modal price Rs/kg
GRAIN = {k for k, v in CROPS.items() if v["category"] in ("cereal", "millet", "pulse", "oilseed")}   # 72h inspection window

def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB); g.db.row_factory = sqlite3.Row
    return g.db
@app.teardown_appcontext
def close(_):
    d = g.pop("db", None)
    if d: d.close()
def q(sql, a=(), one=False):
    c = db().execute(sql, a); r = c.fetchall(); db().commit()
    return (r[0] if r else None) if one else r
def ins(sql, a=()):
    c = db().execute(sql, a); db().commit(); return c.lastrowid
def row(r): return dict(r) if r else None

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, role TEXT, name TEXT, phone TEXT UNIQUE, pw TEXT, lang TEXT DEFAULT 'en',
 lat REAL DEFAULT 15.3, lng REAL DEFAULT 75.1, trust REAL DEFAULT 50, points INTEGER DEFAULT 0, balance REAL DEFAULT 0, held REAL DEFAULT 0, verified INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS listings(id INTEGER PRIMARY KEY, farmer_id INT, crop TEXT, qty REAL, unit TEXT, grade TEXT, reserve REAL, harvest TEXT,
 status TEXT DEFAULT 'OPEN', closes REAL, scan TEXT, passport TEXT, created REAL);
CREATE TABLE IF NOT EXISTS bids(id INTEGER PRIMARY KEY, listing_id INT, buyer_id INT, price REAL, status TEXT DEFAULT 'ACTIVE', ts REAL, idem TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, listing_id INT, bid_id INT, farmer_id INT, buyer_id INT, amount REAL, state TEXT, inspect_until REAL, ts REAL);
CREATE TABLE IF NOT EXISTS claims(id INTEGER PRIMARY KEY, order_id INT, buyer_id INT, kind TEXT, pct REAL, reason TEXT, photos INT, evidence REAL, status TEXT, outcome TEXT, ts REAL);
CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY, user_id INT, kind TEXT, amount REAL, ref TEXT, prev TEXT, hash TEXT, ts REAL);
CREATE TABLE IF NOT EXISTS points(id INTEGER PRIMARY KEY, user_id INT, event TEXT, pts INT, ts REAL);
CREATE TABLE IF NOT EXISTS contacts(id INTEGER PRIMARY KEY, name TEXT, email TEXT, message TEXT, lang TEXT, ts REAL);
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, name TEXT, price REAL, sponsor TEXT);
"""
def init():
    with sqlite3.connect(DB) as c:
        c.executescript(SCHEMA)
        if not c.execute("SELECT 1 FROM users").fetchone():
            seed(c)
def seed(c):
    now = time.time()
    U = [("farmer","Ramesh Gowda","9000000001",15.36,75.12,72),("farmer","Lakshmi Devi","9000000002",15.45,75.0,66),
         ("farmer","Basavaraj","9000000003",15.9,74.5,81),("buyer","FreshMart Retail","9100000001",15.35,75.1,60),
         ("buyer","Agro Wholesale","9100000002",15.4,75.2,64),("buyer","Spice Exports","9100000003",15.5,75.3,58),
         ("admin","Admin","9999999999",15.3,75.1,90)]
    for r, n, p, la, ln, t in U:
        c.execute("INSERT INTO users(role,name,phone,pw,lat,lng,trust,balance) VALUES(?,?,?,?,?,?,?,?)",
                  (r, n, p, generate_password_hash("demo123"), la, ln, t, 50000 if r == "buyer" else 0))
    for i, (f, crop, qty, g_, res) in enumerate([(1,"tomato",800,"B",16),(2,"tomato",500,"A",18),(3,"onion",1200,"A",20),(1,"ragi",2000,"A",33),(2,"maize",1500,"B",19)]):
        c.execute("INSERT INTO listings(farmer_id,crop,qty,unit,grade,reserve,harvest,closes,scan,passport,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                  (f, crop, qty, "kg", g_, res, time.strftime("%Y-%m-%d"), now + 86400, json.dumps({"grade": g_, "severity": 10, "confidence": .8, "defects": [], "model": "demo-rules-v1"}), "", now))
    for (lid,) in c.execute("SELECT id FROM listings").fetchall():
        c.execute("UPDATE listings SET passport=? WHERE id=?", (hashlib.sha256(f"seed-{lid}".encode()).hexdigest(), lid))
    for n, p, s in [("Drip irrigation kit",1800,"GreenGrow"),("Hybrid tomato seeds 50g",450,"SeedCo"),("Knapsack sprayer 16L",1250,"AgriTools"),("NPK 19:19:19 (5kg)",620,"FertiCorp")]:
        c.execute("INSERT INTO products(name,price,sponsor) VALUES(?,?,?)", (n, p, s))
    c.commit()

# ---- helpers ----
def push(lid, ev, data):
    for qq in list(subs.get(lid, [])): qq.put((ev, data))
def ledger(uid, kind, amount, ref=""):
    last = q("SELECT hash FROM ledger ORDER BY id DESC LIMIT 1", one=True)
    prev = last["hash"] if last else "GENESIS"; ts = time.time()
    h = hashlib.sha256(f"{prev}|{uid}|{kind}|{amount}|{ref}|{ts}".encode()).hexdigest()
    ins("INSERT INTO ledger(user_id,kind,amount,ref,prev,hash,ts) VALUES(?,?,?,?,?,?,?)", (uid, kind, amount, ref, prev, h, ts))
def award(uid, event, pts):
    ins("INSERT INTO points(user_id,event,pts,ts) VALUES(?,?,?,?)", (uid, event, pts, time.time()))
    q("UPDATE users SET points=MAX(0,points+?) WHERE id=?", (pts, uid))
def auth(*roles):
    def deco(f):
        @wraps(f)
        def w(*a, **k):
            try:
                uid = tok.loads(request.headers.get("Authorization", "").replace("Bearer ", ""), max_age=86400 * 7)
            except BadSignature:
                return jsonify(error="Please log in"), 401
            u = q("SELECT * FROM users WHERE id=?", (uid,), one=True)
            if not u or (roles and u["role"] not in roles): return jsonify(error="Not allowed for your role"), 403
            g.u = u; return f(*a, **k)
        return w
    return deco
def pub(u):
    d = row(u); d.pop("pw", None); d["available"] = round(d["balance"] - d["held"], 2); return d
def km(a, b, c, d):
    return 111 * math.hypot(a - c, (b - d) * math.cos(math.radians(a)))

def scan_photo(crop, seed_text):
    """Assistive defect scan. Deterministic rule-based mock behind an adapter: swap for a YOLO/MobileNet model."""
    r = random.Random(f"{crop}{seed_text}"); sev = r.randint(3, 45); conf = round(r.uniform(.62, .95), 2)
    defects = r.sample(["bruise", "disease spot", "discolouration", "pest hole", "over-ripe"], k=1 if sev < 20 else 2)
    grade = "A" if sev < 15 else "B" if sev < 30 else "C"
    return {"grade": grade, "severity": sev, "confidence": conf, "defects": defects if sev >= 8 else [], "model": "demo-rules-v1",
            "note": "Assistive grade only - not a certification." + ("" if conf >= .7 else " Low confidence: retake a clearer photo.")}

def fair_meter(crop, price):
    m = MODAL.get(crop, price); r = price / m
    return {"modal": m, "label": "Below market" if r < .95 else "Fair" if r < 1.08 else "Excellent", "ratio": round(r, 2)}

def listing_view(l, full=False):
    d = row(l); d["scan"] = json.loads(d["scan"]); f = q("SELECT name,trust FROM users WHERE id=?", (d["farmer_id"],), one=True)
    d["farmer"], d["farmer_trust"] = f["name"], f["trust"]
    top = q("SELECT MAX(price) p FROM bids WHERE listing_id=? AND status='ACTIVE'", (d["id"],), one=True)["p"]
    d["top"] = top; d["modal"] = MODAL.get(d["crop"])
    if full:
        d["bids"] = [dict(b) for b in q("SELECT b.id,b.price,b.status,b.ts,u.name buyer,u.trust,u.lat,u.lng FROM bids b JOIN users u ON u.id=b.buyer_id WHERE listing_id=? ORDER BY price DESC", (d["id"],))]
        fu = q("SELECT lat,lng FROM users WHERE id=?", (d["farmer_id"],), one=True)
        for b in d["bids"]:
            dist = km(fu["lat"], fu["lng"], b.pop("lat"), b.pop("lng")); b["distance_km"] = round(dist)
            b["net_price"] = round(b["price"] - dist * 0.02, 2)    # est. Rs 0.02 per kg per km transport
            b["meter"] = fair_meter(d["crop"], b["price"])
    return d

# ---- auth ----
@app.post("/api/auth/farmer")
def farmer_login():
    j = request.json or {}; phone = str(j.get("phone", "")).strip()
    if len(phone) != 10 or not phone.isdigit(): return jsonify(error="Enter a 10-digit mobile number"), 400
    if str(j.get("otp")) != DEMO_OTP: return jsonify(error="Wrong OTP (demo OTP is %s)" % DEMO_OTP), 400
    u = q("SELECT * FROM users WHERE phone=?", (phone,), one=True)
    if not u:
        uid = ins("INSERT INTO users(role,name,phone,lang,lat,lng) VALUES('farmer',?,?,?,?,?)", (j.get("name") or "Farmer", phone, j.get("lang", "en"), 15.3, 75.1))
        award(uid, "signup (free registration)", 100); u = q("SELECT * FROM users WHERE id=?", (uid,), one=True)
    return jsonify(token=tok.dumps(u["id"]), user=pub(u))
@app.post("/api/auth/login")
def login():
    j = request.json or {}; u = q("SELECT * FROM users WHERE phone=?", (str(j.get("phone")),), one=True)
    if not u or not check_password_hash(u["pw"] or "", j.get("password", "")): return jsonify(error="Wrong phone or password"), 401
    return jsonify(token=tok.dumps(u["id"]), user=pub(u))
@app.post("/api/auth/buyer")
def buyer_register():
    j = request.json or {}
    if not j.get("name") or len(str(j.get("phone", ""))) != 10 or len(j.get("password", "")) < 6: return jsonify(error="Name, 10-digit phone and 6+ char password required"), 400
    if q("SELECT 1 FROM users WHERE phone=?", (j["phone"],), one=True): return jsonify(error="Phone already registered"), 409
    uid = ins("INSERT INTO users(role,name,phone,pw) VALUES('buyer',?,?,?)", (j["name"], j["phone"], generate_password_hash(j["password"])))
    return jsonify(token=tok.dumps(uid), user=pub(q("SELECT * FROM users WHERE id=?", (uid,), one=True)))
@app.get("/api/me")
@auth()
def me(): return jsonify(pub(g.u))

# ---- wallet (buyer prepaid, sandbox top-up) ----
@app.post("/api/wallet/topup")
@auth("buyer")
def topup():
    a = float((request.json or {}).get("amount", 0))
    if not 100 <= a <= 200000: return jsonify(error="Amount must be Rs 100 - 2,00,000"), 400
    q("UPDATE users SET balance=balance+? WHERE id=?", (a, g.u["id"])); ledger(g.u["id"], "TOPUP(sandbox)", a)
    return jsonify(pub(q("SELECT * FROM users WHERE id=?", (g.u["id"],), one=True)))
@app.get("/api/ledger")
@auth()
def my_ledger(): return jsonify([dict(r) for r in q("SELECT kind,amount,ref,ts FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 50", (g.u["id"],))])
@app.get("/api/ledger/verify")
def verify_ledger():
    prev = "GENESIS"
    for r in q("SELECT * FROM ledger ORDER BY id"):
        h = hashlib.sha256(f"{prev}|{r['user_id']}|{r['kind']}|{r['amount']}|{r['ref']}|{r['ts']}".encode()).hexdigest()
        if r["prev"] != prev or r["hash"] != h: return jsonify(valid=False, broken_at=r["id"])
        prev = r["hash"]
    return jsonify(valid=True)

# ---- listings + AgriShield scan + passport ----
@app.post("/api/listings")
@auth("farmer")
def create_listing():
    j = request.json or {}; crop = str(j.get("crop", "")).lower()
    try: qty, res = float(j["qty"]), float(j["reserve"])
    except Exception: return jsonify(error="Quantity and minimum price are required numbers"), 400
    if crop not in MODAL or qty <= 0 or res <= 0: return jsonify(error="Choose a crop from the list and enter positive numbers"), 400
    scan = scan_photo(crop, j.get("photo_name", "photo")); farmer_grade = j.get("grade") or scan["grade"]
    now = time.time()
    lid = ins("INSERT INTO listings(farmer_id,crop,qty,unit,grade,reserve,harvest,closes,scan,created) VALUES(?,?,?,?,?,?,?,?,?,?)",
              (g.u["id"], crop, qty, "kg", farmer_grade, res, j.get("harvest") or time.strftime("%Y-%m-%d"), now + float(j.get("hours", 24)) * 3600, json.dumps(scan), now))
    payload = {"listing": lid, "farmer": g.u["name"], "crop": crop, "qty": qty, "harvest": j.get("harvest"), "ai": scan, "declared_grade": farmer_grade}
    ph = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
    q("UPDATE listings SET passport=? WHERE id=?", (ph, lid))
    if not q("SELECT 1 FROM points WHERE user_id=? AND event='first listing'", (g.u["id"],), one=True): award(g.u["id"], "first listing", 25)
    return jsonify(id=lid, scan=scan, passport=ph, fair=fair_meter(crop, res))
@app.get("/api/listings")
def listings():
    sql, a = "SELECT * FROM listings WHERE status='OPEN'", []
    if request.args.get("crop"): sql += " AND crop=?"; a.append(request.args["crop"].lower())
    if request.args.get("grade"): sql += " AND grade=?"; a.append(request.args["grade"])
    return jsonify([listing_view(l) for l in q(sql + " ORDER BY id DESC", a)])
@app.get("/api/listings/<int:lid>")
def listing(lid):
    l = q("SELECT * FROM listings WHERE id=?", (lid,), one=True)
    return (jsonify(listing_view(l, True)) if l else (jsonify(error="Not found"), 404))
@app.get("/api/passport/<ph>")
def passport(ph):
    l = q("SELECT * FROM listings WHERE passport=?", (ph,), one=True)
    if not l: return jsonify(error="Passport not found"), 404
    v = listing_view(l); return jsonify(passport_id=ph, verified=True, crop=v["crop"], qty=v["qty"], harvest=v["harvest"], farmer=v["farmer"], farmer_trust=v["farmer_trust"], ai_scan=v["scan"], declared_grade=v["grade"])

# ---- live bidding ----
@app.post("/api/listings/<int:lid>/bids")
@auth("buyer")
def place_bid(lid):
    j = request.json or {}
    try: price = float(j["price"])
    except Exception: return jsonify(error="Enter a valid price"), 400
    with lock:
        l = q("SELECT * FROM listings WHERE id=?", (lid,), one=True)
        if not l or l["status"] != "OPEN" or l["closes"] < time.time(): return jsonify(error="Bidding is closed"), 400
        if l["farmer_id"] == g.u["id"]: return jsonify(error="You cannot bid on your own listing"), 400
        top = q("SELECT * FROM bids WHERE listing_id=? AND status='ACTIVE' ORDER BY price DESC LIMIT 1", (lid,), one=True)
        inc = max(0.5, (top["price"] if top else l["reserve"]) * .01)
        if price < l["reserve"]: return jsonify(error="Bid is below the farmer's minimum price (Rs %s/kg)" % l["reserve"]), 400
        if top and price < top["price"] + inc: return jsonify(error="Bid must be at least Rs %.2f/kg higher than the current top bid" % (top["price"] + inc)), 400
        key = j.get("idem") or f"{g.u['id']}-{lid}-{price}"
        if q("SELECT 1 FROM bids WHERE idem=?", (key,), one=True): return jsonify(error="Duplicate bid ignored"), 409
        need = price * l["qty"]; me_ = q("SELECT * FROM users WHERE id=?", (g.u["id"],), one=True)
        mine = q("SELECT price FROM bids WHERE listing_id=? AND buyer_id=? AND status='ACTIVE'", (lid, g.u["id"]), one=True)
        own_hold = mine["price"] * l["qty"] if mine else 0
        if me_["balance"] - me_["held"] + own_hold < need: return jsonify(error="Not enough wallet balance. Needed Rs %.0f - please add funds." % need), 402
        q("UPDATE users SET held=held-? WHERE id=?", (own_hold, g.u["id"]))
        q("UPDATE bids SET status='OUTBID' WHERE listing_id=? AND buyer_id=? AND status='ACTIVE'", (lid, g.u["id"]))
        if top and top["buyer_id"] != g.u["id"]:
            q("UPDATE bids SET status='OUTBID' WHERE id=?", (top["id"],)); q("UPDATE users SET held=held-? WHERE id=?", (top["price"] * l["qty"], top["buyer_id"]))
            push(lid, "outbid", {"buyer_id": top["buyer_id"]})
        q("UPDATE users SET held=held+? WHERE id=?", (need, g.u["id"])); ledger(g.u["id"], "HOLD", -need, f"bid listing {lid}")
        bid = ins("INSERT INTO bids(listing_id,buyer_id,price,ts,idem) VALUES(?,?,?,?,?)", (lid, g.u["id"], price, time.time(), key))
        if l["closes"] - time.time() < 120: q("UPDATE listings SET closes=closes+120 WHERE id=?", (lid,))   # anti-sniping
        push(lid, "bid", {"id": bid, "price": price, "buyer": g.u["name"]})
    return jsonify(ok=True, bid=bid, meter=fair_meter(l["crop"], price))
@app.get("/api/stream/<int:lid>")
def stream(lid):
    qq = queue.Queue(); subs.setdefault(lid, []).append(qq)
    def gen():
        try:
            yield "retry: 2000\n\n"
            while True:
                try: ev, d = qq.get(timeout=20); yield f"event: {ev}\ndata: {json.dumps(d)}\n\n"
                except queue.Empty: yield ": keepalive\n\n"
        finally: subs[lid].remove(qq)
    return Response(gen(), mimetype="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

# ---- accept -> escrow -> delivery -> release ----
@app.post("/api/bids/<int:bid>/accept")
@auth("farmer")
def accept(bid):
    with lock:
        b = q("SELECT * FROM bids WHERE id=?", (bid,), one=True)
        l = q("SELECT * FROM listings WHERE id=?", (b["listing_id"],), one=True) if b else None
        if not b or l["farmer_id"] != g.u["id"]: return jsonify(error="Not your listing"), 403
        if l["status"] != "OPEN" or b["status"] != "ACTIVE": return jsonify(error="Bid is no longer available"), 400
        amt = b["price"] * l["qty"]
        q("UPDATE users SET held=held-?, balance=balance-? WHERE id=?", (amt, amt, b["buyer_id"]))      # capture into escrow
        q("UPDATE listings SET status='SOLD' WHERE id=?", (l["id"],)); q("UPDATE bids SET status='ACCEPTED' WHERE id=?", (bid,))
        q("UPDATE bids SET status='OUTBID' WHERE listing_id=? AND status='ACTIVE'", (l["id"],))
        oid = ins("INSERT INTO orders(listing_id,bid_id,farmer_id,buyer_id,amount,state,ts) VALUES(?,?,?,?,?,?,?)", (l["id"], bid, l["farmer_id"], b["buyer_id"], amt, "FUNDS_HELD", time.time()))
        ledger(b["buyer_id"], "ESCROW_CAPTURE", -amt, f"order {oid}")
        pts = 50 + int(amt // 100); award(g.u["id"], "deal completed", pts); push(l["id"], "sold", {"order": oid})
    return jsonify(order=oid, amount=amt, points_awarded=pts, state="FUNDS_HELD")
@app.get("/api/orders")
@auth()
def orders():
    col = {"farmer": "farmer_id", "buyer": "buyer_id"}.get(g.u["role"])
    rows = q(f"SELECT o.*,l.crop,l.qty FROM orders o JOIN listings l ON l.id=o.listing_id {'WHERE o.'+col+'=?' if col else ''} ORDER BY o.id DESC", (g.u["id"],) if col else ())
    return jsonify([dict(r) for r in rows])
def get_order(oid): return q("SELECT o.*,l.crop FROM orders o JOIN listings l ON l.id=o.listing_id WHERE o.id=?", (oid,), one=True)
@app.post("/api/orders/<int:oid>/dispatch")
@auth("farmer")
def dispatch(oid):
    o = get_order(oid)
    if not o or o["farmer_id"] != g.u["id"] or o["state"] != "FUNDS_HELD": return jsonify(error="Cannot dispatch this order"), 400
    q("UPDATE orders SET state='DISPATCHED' WHERE id=?", (oid,)); return jsonify(state="DISPATCHED")
@app.post("/api/orders/<int:oid>/deliver")
@auth("buyer")
def deliver(oid):
    o = get_order(oid)
    if not o or o["buyer_id"] != g.u["id"] or o["state"] != "DISPATCHED": return jsonify(error="Cannot confirm delivery now"), 400
    hrs = INSPECTION_HOURS["grain" if o["crop"] in GRAIN else "veg"]
    q("UPDATE orders SET state='INSPECTION_WINDOW', inspect_until=? WHERE id=?", (time.time() + hrs * 3600, oid))
    return jsonify(state="INSPECTION_WINDOW", inspection_hours=hrs)
def release(o, amount, event="FUNDS_RELEASED"):
    q("UPDATE users SET balance=balance+? WHERE id=?", (amount, o["farmer_id"])); ledger(o["farmer_id"], event, amount, f"order {o['id']}")
@app.post("/api/orders/<int:oid>/accept")
@auth("buyer")
def accept_delivery(oid):
    o = get_order(oid)
    if not o or o["buyer_id"] != g.u["id"] or o["state"] != "INSPECTION_WINDOW": return jsonify(error="Order is not in inspection"), 400
    release(o, o["amount"]); q("UPDATE orders SET state='FUNDS_RELEASED' WHERE id=?", (oid,))
    q("UPDATE users SET trust=MIN(100,trust+2) WHERE id IN (?,?)", (o["farmer_id"], o["buyer_id"])); award(o["farmer_id"], "clean delivery bonus", 20)
    return jsonify(state="FUNDS_RELEASED")
@app.post("/api/orders/auto-release")
def auto_release():   # call from a scheduler (cron) - releases escrow when the window ended with no claim
    n = 0
    for o in q("SELECT o.*,l.crop FROM orders o JOIN listings l ON l.id=o.listing_id WHERE state='INSPECTION_WINDOW' AND inspect_until<?", (time.time(),)):
        release(o, o["amount"]); q("UPDATE orders SET state='FUNDS_RELEASED' WHERE id=?", (o["id"],)); n += 1
    return jsonify(released=n)

# ---- claims, evidence score, dispute decision, refunds, smart replacement ----
@app.post("/api/orders/<int:oid>/claims")
@auth("buyer")
def claim(oid):
    j = request.json or {}; o = get_order(oid)
    if not o or o["buyer_id"] != g.u["id"] or o["state"] != "INSPECTION_WINDOW" or time.time() > o["inspect_until"]: return jsonify(error="Claims are only allowed during the inspection window"), 400
    kind, photos = j.get("kind"), int(j.get("photos", 0))
    if kind not in ("FULL_REFUND", "PARTIAL_REFUND", "REPLACEMENT"): return jsonify(error="Choose full refund, partial refund or replacement"), 400
    if photos < 2: return jsonify(error="Upload at least 2 photos (wide + close-up) as evidence"), 400
    pct = 100 if kind == "FULL_REFUND" else float(j.get("pct", 30))
    ev = 40 + min(photos, 5) * 6 + (15 if j.get("qr_scanned") else 0) + (10 if j.get("notes") else 0)
    prior = q("SELECT COUNT(*) c FROM claims WHERE buyer_id=? AND status='REJECTED'", (g.u["id"],), one=True)["c"]
    ev = max(0, min(100, ev - prior * 15))
    cid = ins("INSERT INTO claims(order_id,buyer_id,kind,pct,reason,photos,evidence,status,ts) VALUES(?,?,?,?,?,?,?,?,?)", (oid, g.u["id"], kind, pct, j.get("reason", ""), photos, ev, "UNDER_REVIEW", time.time()))
    q("UPDATE orders SET state='UNDER_REVIEW' WHERE id=?", (oid,))
    return jsonify(claim=cid, evidence_score=ev, status="UNDER_REVIEW", flag="Low evidence - reviewer will look closely" if ev < 60 else "Strong evidence")
@app.get("/api/claims")
@auth("admin", "buyer", "farmer")
def claims():
    base = "SELECT c.*,o.amount,o.farmer_id,l.crop FROM claims c JOIN orders o ON o.id=c.order_id JOIN listings l ON l.id=o.listing_id"
    if g.u["role"] == "admin": rows = q(base + " ORDER BY c.id DESC")
    else: rows = q(base + (" WHERE c.buyer_id=?" if g.u["role"] == "buyer" else " WHERE o.farmer_id=?") + " ORDER BY c.id DESC", (g.u["id"],))
    return jsonify([dict(r) for r in rows])
def replacement_candidates(crop, qty, grade, buyer, exclude_farmer):
    b = q("SELECT lat,lng FROM users WHERE id=?", (buyer,), one=True); out = []
    for l in q("SELECT l.*,u.name,u.trust,u.lat,u.lng FROM listings l JOIN users u ON u.id=l.farmer_id WHERE l.status='OPEN' AND l.crop=? AND l.farmer_id!=?", (crop, exclude_farmer)):
        if l["grade"] > grade or l["trust"] < 60 or l["qty"] < qty: continue     # grade letter: 'A' < 'B' so A is better
        d = km(b["lat"], b["lng"], l["lat"], l["lng"])
        if d > 200: continue
        s = .30 * (1 if l["grade"] <= grade else 0) + .25 * max(0, 1 - d / 200) + .20 * l["trust"] / 100 + .15 * 0.8 + .10 * min(1, l["qty"] / qty)
        out.append({"listing_id": l["id"], "farmer": l["name"], "trust": l["trust"], "grade": l["grade"], "reserve": l["reserve"], "distance_km": round(d), "score": round(s, 3)})
    return sorted(out, key=lambda x: -x["score"])[:3]
@app.post("/api/claims/<int:cid>/decision")
@auth("admin")
def decide(cid):
    j = request.json or {}; c = q("SELECT * FROM claims WHERE id=?", (cid,), one=True)
    if not c or c["status"] != "UNDER_REVIEW": return jsonify(error="Claim is not awaiting a decision"), 400
    o = get_order(c["order_id"]); outcome = j.get("outcome")
    if outcome not in ("APPROVE", "REJECT"): return jsonify(error="outcome must be APPROVE or REJECT"), 400
    res = {}
    if outcome == "REJECT":
        release(o, o["amount"]); q("UPDATE claims SET status='REJECTED',outcome='CLAIM_REJECTED' WHERE id=?", (cid,)); q("UPDATE orders SET state='FUNDS_RELEASED' WHERE id=?", (o["id"],))
        q("UPDATE users SET trust=MAX(0,trust-8) WHERE id=?", (c["buyer_id"],)); res = {"outcome": "CLAIM_REJECTED", "payout_to_farmer": o["amount"]}
    elif c["kind"] == "REPLACEMENT":
        l = q("SELECT * FROM listings WHERE id=?", (o["listing_id"],), one=True)
        cand = replacement_candidates(o["crop"], l["qty"], l["grade"], o["buyer_id"], o["farmer_id"])
        q("UPDATE claims SET status='REPLACEMENT_PENDING',outcome='REPLACEMENT' WHERE id=?", (cid,)); res = {"outcome": "REPLACEMENT", "smart_replacement_options": cand}
        q("UPDATE users SET trust=MAX(0,trust-5) WHERE id=?", (o["farmer_id"],))
    else:
        refund = round(o["amount"] * c["pct"] / 100, 2)
        q("UPDATE users SET balance=balance+? WHERE id=?", (refund, o["buyer_id"])); ledger(o["buyer_id"], "REFUND", refund, f"claim {cid}")
        if o["amount"] - refund > 0: release(o, o["amount"] - refund, "PARTIAL_PAYOUT")
        q("UPDATE claims SET status='RESOLVED',outcome=? WHERE id=?", (c["kind"], cid)); q("UPDATE orders SET state='RESOLVED_REFUND' WHERE id=?", (o["id"],))
        q("UPDATE users SET trust=MAX(0,trust-5) WHERE id=?", (o["farmer_id"],)); award(o["farmer_id"], "refund reversal", -int(refund // 200))
        res = {"outcome": c["kind"], "refunded": refund}
    return jsonify(res)
@app.get("/api/claims/<int:cid>/replacements")
@auth()
def replacements(cid):
    c = q("SELECT * FROM claims WHERE id=?", (cid,), one=True)
    if not c: return jsonify(error="Not found"), 404
    o = get_order(c["order_id"]); l = q("SELECT * FROM listings WHERE id=?", (o["listing_id"],), one=True)
    return jsonify(replacement_candidates(o["crop"], l["qty"], l["grade"], o["buyer_id"], o["farmer_id"]))

# ---- market intelligence (sample series; swap with Agmarknet data) ----
@app.get("/api/market/<crop>")
def market(crop):
    if crop not in MODAL: return jsonify(error="Unknown crop"), 404
    r = random.Random(crop); p = MODAL[crop]; hist = []
    for i in range(30): p = max(1, p * (1 + r.uniform(-.03, .035))); hist.append(round(p, 2))
    ma = sum(hist[-7:]) / 7; slope = (hist[-1] - hist[-8]) / 7; f7 = round(hist[-1] + slope * 7, 2)
    return jsonify(crop=crop, history=hist, modal_today=hist[-1], forecast_7d=f7, trend="up" if f7 > hist[-1] * 1.02 else "down" if f7 < hist[-1] * .98 else "flat",
                   confidence="low", source="SAMPLE DATA for demo - load Agmarknet/data.gov.in in production; forecast is not a guarantee")
@app.get("/api/shop")
def shop(): return jsonify([dict(r) for r in q("SELECT * FROM products")])
@app.post("/api/shop/redeem")
@auth("farmer")
def redeem():
    j = request.json or {}; p = q("SELECT * FROM products WHERE id=?", (j.get("product"),), one=True)
    if not p: return jsonify(error="Unknown product"), 404
    use = min(int(j.get("points", 0)), g.u["points"], int(p["price"] * .3 / .5))   # 1 point = Rs 0.50, max 30% off
    award(g.u["id"], f"redeemed on {p['name']}", -use)
    return jsonify(points_used=use, discount=use * .5, pay=p["price"] - use * .5)

# ---- agent (rule-based tool-using stub; plug a real LLM + LangGraph here) ----
@app.post("/api/agent")
@auth()
def agent():
    t = (request.json or {}).get("text", "").lower(); u = g.u
    for c in MODAL:
        if c in t and ("price" in t or "rate" in t or "bhav" in t):
            m = market(c).get_json(); return jsonify(reply=f"{c.title()} modal price today is about Rs {m['modal_today']}/kg (sample data). 7-day outlook: {m['trend']} (confidence {m['confidence']}, not a guarantee).")
    if "point" in t or "reward" in t: return jsonify(reply=f"You have {u['points']} reward points (1 point = Rs 0.50 in the shop).")
    if "wallet" in t or "balance" in t: return jsonify(reply=f"Available balance: Rs {u['balance']-u['held']:.0f}, held in bids: Rs {u['held']:.0f}.")
    if "bid" in t and u["role"] == "farmer":
        rows = q("SELECT l.crop,MAX(b.price) p,COUNT(*) n FROM bids b JOIN listings l ON l.id=b.listing_id WHERE l.farmer_id=? AND b.status='ACTIVE' GROUP BY l.id", (u["id"],))
        return jsonify(reply="; ".join(f"{r['crop']}: best Rs {r['p']}/kg" for r in rows) or "No active bids yet.")
    if "free" in t or "fee" in t: return jsonify(reply="Registration and selling are free for farmers. Only buyers fund a prepaid wallet.")
    return jsonify(reply="I can tell you today's crop price (e.g. 'tomato price'), your points, wallet balance or your best bids. I never accept bids or pay without your confirmation.")

# ---- ALTERED/NEW: security headers, optional CORS (set CORS_ORIGIN when the React dev server runs on another port) ----
@app.after_request
def secure(r):
    r.headers.update({"X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin"})
    o = os.environ.get("CORS_ORIGIN")
    if o: r.headers.update({"Access-Control-Allow-Origin": o, "Access-Control-Allow-Headers": "Content-Type, Authorization"})
    return r

# ---- NEW: crop encyclopedia (filter with ?category=&season=&q=) ----
@app.get("/api/crops")
def crops():
    cat, season, term = request.args.get("category", ""), request.args.get("season", "").lower(), request.args.get("q", "").lower()
    return jsonify([c for c in CROPS.values() if (not cat or c["category"] == cat) and (not season or season in c["season"].lower()) and (not term or term in c["name"].lower())])
@app.get("/api/crops/<slug>")
def crop_detail(slug):
    c = CROPS.get(slug)
    if not c: return jsonify(error="Unknown crop"), 404
    return jsonify(dict(c, inspection_hours=INSPECTION_HOURS["grain" if slug in GRAIN else "veg"], price_note="modal price is SAMPLE data"))

# ---- NEW: 22 languages (+English). Translations are served as JSON so any client can use them ----
@app.get("/api/languages")
def languages(): return jsonify([{"code": k, "label": v["label"], "rtl": v.get("rtl", False), "draft": v.get("draft", False)} for k, v in LANGS.items()])
@app.get("/api/i18n")
def i18n(): return jsonify(LANGS)

# ---- NEW: contact form (validation, honeypot, per-IP rate limit, stored for admin) ----
hits = {}
@app.post("/api/contact")
def contact():
    j = request.json or {}; ip = request.remote_addr or "?"; now = time.time()
    recent = [t for t in hits.get(ip, []) if now - t < 600]
    if len(recent) >= 5: return jsonify(error="Too many messages. Please try again in a few minutes."), 429
    name, email, msg = (str(j.get(k, "")).strip() for k in ("name", "email", "message"))
    if j.get("website"): return jsonify(ok=True)                       # honeypot field: bots fill it, people never see it
    if not name or "@" not in email or "." not in email.split("@")[-1] or len(msg) < 5:
        return jsonify(error="Please enter your name, a valid email and a message (5+ characters)."), 400
    hits[ip] = recent + [now]
    ins("INSERT INTO contacts(name,email,message,lang,ts) VALUES(?,?,?,?,?)", (name[:80], email[:120], msg[:2000], str(j.get("lang", "en"))[:5], now))
    return jsonify(ok=True)
@app.get("/api/contacts")
@auth("admin")
def contacts(): return jsonify([dict(r) for r in q("SELECT * FROM contacts ORDER BY id DESC LIMIT 200")])

@app.get("/app/")
def spa(): return send_from_directory(os.path.join(BASE, "..", "frontend-app"), "index.html")
@app.get("/")
def index(): return send_from_directory(app.static_folder, "index.html")
init()
if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), threaded=True)

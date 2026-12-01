# MASTER PROMPT: Build "AgriConnect AI + AgriShield AI" (Full-Stack, Working Website)

Copy everything below this line into your AI coding tool (Claude, Cursor, Lovable, Bolt, v0, etc.). If the tool has a length limit, paste it in the order of the numbered parts and say "continue with Part N" after each.

---

## PART 0. YOUR ROLE AND THE RULES YOU MUST FOLLOW

You are a senior full-stack engineer, AI/ML engineer and product designer. Build a **fully working, demo-ready, national-hackathon-level website** called **AgriConnect AI**, with a built-in trust and quality module called **AgriShield AI**.

Rules:
1. Everything must **actually work end to end** (real database, real API calls, real live updates). No placeholder buttons, no "coming soon", no fake static screens. Where an external service needs a paid key (payments, SMS, translation, speech), use a **sandbox/mock adapter with the same interface** and clearly label it, so the real service can be plugged in with only an environment variable.
2. Do **not ask me questions**. If something is unclear, choose the most sensible option, write it down in `docs/ASSUMPTIONS.md`, and continue.
3. Build in the phases listed in Part 12 and **run/test each phase** before moving on. Show me the commands to run it.
4. Never commit secrets. Use `.env.example`. Never invent statistics; if you show an "impact" number, label it "simulated/assumption-based".
5. AI features must be **honest**: the crop-defect model gives an *assistive* grade, forecasts show a confidence level, and the AI agent never performs an irreversible action (accept bid, pay, refund) without explicit user confirmation.
6. The app must be mobile-first, fast on cheap Android phones and slow networks, and accessible to first-time digital users.

---

## PART 1. GLOSSARY: THE MEANING OF EVERY KEY WORD (use these exact meanings in code, UI help text and docs)

**People and places**
- **Farmer**: the seller who grows the crop. Registers free, with mobile number and OTP.
- **Buyer**: a verified purchaser: retailer, wholesaler, food-processing or agricultural company, institution, or individual consumer.
- **Intermediary**: any middle party between farmer and final buyer who adds cost.
- **Commission agent (arhtiya)**: a trader in the mandi who sells the farmer's produce and keeps a cut.
- **Mandi / APMC market**: the regulated wholesale market where crops are sold.
- **FPO (Farmer Producer Organisation)**: a group of farmers who sell together.
- **Admin**: platform operator who manages users, listings, bids, transactions and disputes.
- **Sponsor**: a company that offers discounts to farmers in the equipment marketplace.

**Prices and trading**
- **Listing**: a farmer's offer to sell a lot of produce (crop, quantity, quality, harvest date, price).
- **Reserve price (minimum acceptable price)**: the lowest price the farmer will accept. No bid below it can win.
- **Bid**: a buyer's price offer for a listing.
- **Increment**: the minimum amount a new bid must exceed the current highest bid.
- **Auto-bid (proxy bid)**: buyer sets a maximum; the system bids for them in small steps up to it.
- **Anti-sniping**: if a bid arrives in the last 2 minutes, closing time extends by 2 minutes, so nobody wins by a last-second bid.
- **Order book / price ladder**: live list of bids, highest on top.
- **Price discovery**: the real price emerges from competition among buyers.
- **Modal price**: the most common trading price in a mandi on a day.
- **MSP (Minimum Support Price)**: government-declared minimum price for certain crops.
- **Agmarknet / data.gov.in / eNAM**: government sources of market price data and the national e-market.
- **Net price**: bid price minus estimated transport and handling cost, to compare far and near buyers fairly.
- **Fair Price Meter**: a gauge that rates a bid as Below Market, Fair or Excellent compared with the mandi modal price and 30-day average.
- **Shill bidding**: fake bids placed to push the price up; must be detected.

**Money and trust**
- **Wallet**: buyer's prepaid balance. Only buyers have wallets. Funding is optional until a purchase or bid needs money.
- **Hold**: part of the wallet balance locked for a bid or order; the buyer cannot spend it elsewhere.
- **Escrow**: money held safely by the platform and released to the farmer only after delivery and quality verification.
- **Capture**: moving held money into escrow for the farmer's payout.
- **Release**: paying the farmer from escrow.
- **Refund (full / partial)**: returning all or part of the money to the buyer.
- **Replacement**: sending equivalent produce instead of money back.
- **Ledger**: a never-edited list of every money or points movement.
- **Hash chain**: each ledger row stores a hash of the previous row, so any tampering is detectable.
- **Idempotency key**: a unique token so the same request (bid, payment, webhook) is never processed twice.
- **Webhook**: a message the payment gateway sends to confirm a payment.
- **Sandbox**: a test mode of a payment or other service with no real money.
- **KYC / verification**: checking that a buyer or farmer is genuine.
- **Trust score**: 0-100 reputation for a farmer or buyer built from behaviour.
- **Dispute**: a formal complaint about a delivered order (for example defective produce).
- **Evidence**: photos, video, notes and timestamps attached to a claim.

**AgriShield AI terms**
- **AgriShield AI**: the quality assurance and buyer-protection system inside AgriConnect AI.
- **Crop disease / defect detection**: AI that looks at a produce photo and flags visible disease, damage, rot, pests or poor ripeness.
- **Digital Quality Passport**: a record of a lot's quality, AI result, harvest details and farmer identity, shown as a **QR code** that anyone can scan to verify.
- **Inspection window**: the time (default 24 hours for perishables, 72 hours for grains; configurable) after delivery in which the buyer may accept or raise a claim.
- **Claim**: the buyer's request for full refund, partial refund or replacement.
- **Smart Replacement Mechanism**: if the original farmer cannot replace defective produce, the system finds nearby verified farmers with equivalent quality stock and offers the buyer a replacement.
- **Equivalent quality**: same crop, same or better grade, similar variety and freshness.
- **Fraudulent claim**: a false or exaggerated complaint; the system detects and limits these.

**Technology**
- **OTP**: one-time password sent to the phone.
- **JWT**: signed login token.
- **WebSocket / Socket.IO**: a permanent connection that lets the server push live updates (bids, alerts) instantly.
- **PWA**: a website that installs like a mobile app and works with weak networks.
- **i18n**: internationalisation: supporting many languages.
- **22 scheduled languages**: Assamese, Bengali, Bodo, Dogri, Gujarati, Hindi, Kannada, Kashmiri, Konkani, Maithili, Malayalam, Manipuri (Meitei), Marathi, Nepali, Odia, Punjabi, Sanskrit, Santali, Sindhi, Tamil, Telugu, Urdu (plus English).
- **ASR (speech-to-text) / TTS (text-to-speech)**: turn voice into text and text into voice.
- **Bhashini / AI4Bharat**: Indian-language AI platforms for translation, speech and models.
- **LLM**: large language model that powers the assistant.
- **Agent / LangGraph**: an AI that can call tools (look up prices, draft listings, compare bids) in a controlled step-by-step graph.
- **RAG**: the agent retrieves facts from a knowledge base before answering.
- **XGBoost / MAPE**: a forecasting algorithm / the average percentage error of a forecast.
- **Computer vision / CNN / YOLO**: image-analysis AI used for defect detection.
- **EXIF**: hidden photo data (time, device, sometimes location) used to check evidence authenticity.
- **Perceptual hash**: a fingerprint of an image used to detect reused or duplicated photos.

---

## PART 2. THE PROBLEMS TO SOLVE

**Problem A (market access and price):** Indian farmers depend on intermediaries and local traders. They struggle to find buyers and better prices, understand real-time demand, negotiate fairly, buy equipment affordably, use digital platforms in their own language, and identify profitable markets.

**Problem B (trust and quality):** Farmers and buyers hesitate to trade directly. Buyers fear diseased, damaged or poor-quality produce. Farmers fear non-payment or order cancellation. There is also a lack of verified profiles, transparent quality information, secure transactions and a fair dispute process.

## PART 3. THE SOLUTION IN ONE PARAGRAPH

**AgriConnect AI** is a free-for-farmers, voice-first, 22-language marketplace where farmers list produce, verified buyers compete in a live stock-market-style bidding room, an AI agent guides every step, a buyer prepaid wallet and escrow secure payment, and farmers earn reward points redeemable in a sponsor-backed equipment marketplace. **AgriShield AI** adds AI crop-defect detection before selling, a QR-based Digital Quality Passport, escrow released only after delivery and quality verification, photo-evidence claims (full refund, partial refund or replacement), a Smart Replacement Mechanism, farmer and buyer trust scores, and a dispute-resolution system that prevents fraud on both sides.

---

## PART 4. TECH STACK (use this unless something fails, then document the swap)

- **Frontend:** React + Vite + TypeScript, Tailwind CSS, React Router, i18next, Chart.js (or Recharts), Leaflet + OpenStreetMap, PWA (service worker, manifest), Socket.IO client, Web Audio for recording.
- **Backend:** Python FastAPI, python-socketio, SQLAlchemy + Alembic, Pydantic, APScheduler (or Celery) for timers.
- **Database:** PostgreSQL (PostGIS optional, pgvector optional), Redis for cache, locks and Socket.IO adapter.
- **AI:** LangGraph agent with tool calling; LLM via API with an adapter; translation, ASR, TTS adapters (Bhashini primary, Whisper/browser speech as fallback); XGBoost for price forecast; MobileNet/YOLOv8-nano for defect detection with an adapter and a fallback rule-based mock if the model file is missing.
- **Payments:** Razorpay or Stripe **test mode** adapter with signed webhooks.
- **DevOps:** Docker Compose for everything, `.env.example`, seed script, README.

---

## PART 5. USERS AND ROLES

1. **Farmer:** free registration with phone + OTP (demo OTP `123456` only when `DEMO_MODE=true`).
2. **Buyer:** email/phone + password, verification step, prepaid wallet.
3. **Admin:** full control and dispute decisions.
4. **Sponsor:** creates offers for the equipment marketplace (simple portal).
5. **Dispute reviewer:** admin sub-role who handles claims.

---

## PART 6. MODULES: BUILD EVERY ONE (frontend + backend + data)

### Module 1: Farmer registration and profile
- Language picker first (22 languages shown in their own script), then phone, OTP, 4-step profile wizard (location with map pin, crops, farm details, preferred language).
- "Free forever for farmers" badge. No payment step anywhere in the farmer flow.
- Dashboard cards: Active Listings, Live Bids, Completed Deals, Reward Points, plus Trust Score and today's price for the main crop.
- Profile-completion meter; points awarded when complete.

### Module 2: Direct marketplace
- Listing form: 1-5 photos (camera first), crop, quantity + unit, quality grade, harvest date, **reserve price**, expected price, pickup location, delivery options.
- Buyer search with filters: crop, distance radius, quantity range, grade, freshness, price, sort.
- Listing detail: gallery, map, seller trust badge, **Quality Passport QR**, bid panel, price history chart.
- Verified-buyer-only chat with **auto-translation** (farmer's language to buyer's language and back) and masked phone numbers until a deal is accepted.
- Extras: reverse listings (buyer posts a need, farmers respond) and FPO group lots with automatic payout split.

### Module 3: Live bidding (stock-market style)
- Socket.IO room per listing; events `listing:join`, `bid:place`, `bid:new`, `bid:outbid`, `listing:closing`, `listing:sold`.
- Bid validation: listing open, buyer verified, price at least the reserve and at least current highest plus increment, buyer is not the seller, wallet available funds (hold placed on bid).
- Concurrency safety: database row lock or Redis lock plus idempotency key; two simultaneous bids can never both become highest.
- Auto-bid, anti-sniping (maximum 5 extensions), price ladder, countdown, outbid toast, sound or voice alert for farmers.
- Farmer bid inbox with comparison table: buyer name, trust score, price, quantity, delivery terms, distance, **net price**, **Fair Price Meter**, badges (Best price, Best net price, Most reliable, Verified funds).
- Accept or reject (with reason). Accept is one atomic transaction: listing SOLD, winning bid ACCEPTED, others released, money captured into **escrow**, transaction + receipt created, reward points credited, notifications sent. Never delete bids; keep full history.

### Module 4: AI agent ("Kisan Mitra")
- Floating chat on every page, large mic button, replies shown and spoken in the user's language.
- Tools: `get_market_price`, `get_price_forecast`, `recommend_market`, `get_my_listings`, `get_bids`, `compare_bids`, `create_listing_draft`, `explain_platform` (RAG over FAQ), `get_reward_balance`, `check_order_status`, `explain_dispute_status`, `scan_crop_photo`.
- Slot-filling listing creation by voice; proactive alerts ("Your onion listing has 3 new bids, best is 8 percent above market").
- Guardrails: prices only from the database with date and source; confirmation required for accept, pay, refund, redeem; says "I am not sure" when unsure.

### Module 5: Multilingual interface and voice
- i18next with a JSON file per language and every string translated (pre-generate by machine translation; mark languages as "machine translated" until reviewed; fully verify Kannada, Hindi, English). Noto fonts, right-to-left for Urdu, Kashmiri, Sindhi.
- `POST /voice/stt`, `POST /voice/tts`, translation service with cache. Mic and "play audio" icon on important screens.

### Module 6: Rewards and loyalty points
- Double-entry points ledger, configurable rules table, tiers **Beej, Ankur, Phal, Vriksha**, streaks, badges, seasonal missions.
- Starter rules: signup 100, profile complete 50, first listing 25, verified phone 20, 7-day streak 30, completed deal 50 plus 1 per Rs 100, referral 100, **bonus for passing AgriShield with no claim**. Points reverse on refunds. Points never go negative.

### Module 7: Equipment marketplace and sponsor deals
- Categories (seeds, fertilizer, tools, irrigation, equipment), product pages, cart, checkout with points slider (1 point = Rs 0.50, max 30 percent discount, configurable), sponsor offers with eligibility rules, vouchers with QR, order tracking timeline, invoices, purchase history, smart input recommender.

### Module 8: AI market intelligence dashboard
- Daily ingestion of Agmarknet/data.gov.in data (with a cached CSV fallback and a visible "data as of" date), price table + map, history (30/90/365 days, year-over-year), demand trend from arrivals, 7 and 14 day XGBoost forecast with error range and confidence label, "Best market for you" card (forecast price minus transport and fees), and a "platform premium over mandi" chart.

### Module 9: Buyer prepaid wallet
- Wallet at signup with zero balance; funding optional until needed. Tiles: Total, Held, Available. Sandbox top-up with signed idempotent webhook. Ledger with hash chain and an admin "verify ledger" button. PDF receipts with verification QR. Refund workflow. Low-balance and payment notifications.

### Module 10: AGRISHIELD AI (the trust and quality system). Build this completely.

**10.1 Verified profiles**
- Farmers: verified phone badge, optional private land-record photo reviewed by admin, trust score. Buyers: business details, admin verification, trust score, "Verified funds" tag when money is held. Unverified buyers cannot bid or contact farmers.

**10.2 AI crop-defect detection (before selling)**
- During listing creation, the farmer uploads photos. The vision service returns per photo: crop type check, defect labels (disease spots, rot, bruise, pest damage, discolouration, immaturity), severity 0-100, confidence, grade suggestion A/B/C, and bounding boxes drawn on the image.
- Rules: if confidence is low, say so and ask for a clearer photo; the farmer can edit the grade but the edit is recorded; if severe defects are detected, show a warning and suggest "list as Grade C" or "sort and relist".
- Store the original photos, annotated photos, model version and result JSON (needed later as evidence). Keep an adapter so a rule-based mock works without GPU.

**10.3 Digital Quality Passport (QR)**
- Generated automatically at publish. Contains: passport ID, listing ID, farmer name (masked phone), farm location (village/district), crop and variety, quantity, harvest date, packing date, AI result and grade, farmer-declared grade, photo thumbnails, model version, trust score, and a tamper-evident hash.
- Public page `/passport/{id}` (no login) shows the same data and "verified by AgriShield" status; QR printed on a downloadable label (PDF) that the farmer sticks on the packaging. Buyer scans at delivery to confirm the lot matches.

**10.4 Escrow-based payment**
- States: `ORDER_CREATED` -> `FUNDS_HELD` -> `DISPATCHED` -> `DELIVERED` -> `INSPECTION_WINDOW` -> (`ACCEPTED` -> `FUNDS_RELEASED`) or (`CLAIM_RAISED` -> `UNDER_REVIEW` -> `RESOLVED_*`).
- Money is captured when a bid is accepted, held until delivery, and released only after the buyer accepts or the inspection window ends with no claim (auto-release). The farmer sees "Payment secured in escrow" immediately, which removes non-payment fear.
- Cancellation rules: buyer cancels after acceptance without a valid reason: small penalty from the hold and trust-score drop; farmer cancels: full refund and trust-score drop.

**10.5 Delivery verification**
- Farmer marks dispatched with a photo of the packed lot (and QR label). On arrival the buyer scans the QR and uploads a delivery photo. Both are timestamped and stored. For the demo include a mock courier status updater.

**10.6 Buyer claims with photographic evidence**
- Within the inspection window the buyer can: Accept, or raise a claim choosing **Full refund**, **Partial refund** (with percentage or amount) or **Replacement**.
- Required evidence: at least 2 photos (wide shot and close-up), the QR scan proof, an optional short video, and a reason from a list plus notes.
- Automatic evidence checks: EXIF time within the window, duplicate/perceptual-hash check against previous claims, AI defect detection on the claim photos compared with the passport result, passport-to-photo consistency (same crop, similar packaging), and claim history of the buyer. Output an **evidence score** and a recommendation for the reviewer.

**10.7 Smart Replacement Mechanism**
- If the claim is approved for replacement, first ask the original farmer to replace within a deadline (default 24 hours). If they decline, cannot, or time out, automatically run the matching algorithm:
  1. Candidates: verified farmers with an OPEN listing or declared stock of the same crop and variety within a configurable radius (default 100 km of the buyer; expand to 200 km if none).
  2. Filters: grade equal or better, AgriShield passport present and passed, trust score at least 60, quantity at least the needed amount (allow pooling of two farmers if one is not enough), no unresolved disputes.
  3. Rank by score = 0.30 quality match + 0.25 delivery distance/time + 0.20 trust score + 0.15 price closeness to the original deal + 0.10 stock availability.
  4. Show the buyer the top 3 options with price difference, ETA and trust score; the buyer picks one (or chooses a refund instead). The price difference is paid or refunded through escrow; the original farmer's payout is reduced by the defective share.
  5. The replacement order goes through the same escrow and inspection flow.
- Notify all parties, write everything in the ledger, and give the replacement farmer an extra trust and reward bonus.

**10.8 Refund execution**
- Full or partial refund returns money from escrow to the buyer's wallet via ledger rows; the farmer's payout is adjusted; points are reversed proportionally; receipts and credit notes are generated as PDFs.

**10.9 Trust scores (0-100)**
- Farmer: starts at 50. Increases for completed deals without claims, passport quality passing, on-time dispatch, verification, positive ratings. Decreases for valid claims, cancellations, late dispatch, detected photo manipulation, fraud flags.
- Buyer: starts at 50. Increases for timely acceptance, fair claims, completed deals, funded wallet. Decreases for rejected (false) claims, late cancellations, shill-bid flags, payment failures.
- Show score with level labels (New, Trusted, Highly Trusted, At Risk), a breakdown, and recent events. Low-trust users face limits (lower bid ceiling, escrow always required, manual review).

**10.10 Dispute resolution system**
- Flow: claim raised -> farmer response window (24 hours, with their own photos and notes) -> AI evidence summary -> reviewer decision (admin) -> outcome applied -> appeal once (second reviewer) -> closed.
- Outcomes: `FULL_REFUND`, `PARTIAL_REFUND`, `REPLACEMENT`, `CLAIM_REJECTED`, `SPLIT_DECISION`.
- Messages thread between buyer, farmer and reviewer (with auto-translation), full timeline, evidence gallery side by side (passport photos versus claim photos), SLA timers, and email/in-app notifications.
- **Fraud prevention for both sides:** claim-rate limits per buyer, repeated-claim pattern alerts, duplicate-photo detection, farmer pattern alerts (many valid claims), mismatch detection, and an admin "risk" tab with flagged users. False claims lower buyer trust score and can suspend claiming rights; valid claims lower farmer score and, if repeated, restrict listing.

**10.11 AgriShield dashboards**
- Farmer: quality results per listing, passports, claims against me, trust score, tips to improve grade.
- Buyer: orders, escrow status, scan QR, raise claim, replacement options, trust score.
- Admin: claims queue, evidence viewer with AI summary, fraud alerts, outcomes, metrics (claim rate, refund value, average resolution time, replacement success rate, quality pass rate).

**10.12 Goal metrics to display (simulated in demo and labelled)**
- Financial loss avoided, percentage of lots with passports, average resolution time, repeat-trade rate, average trust score.

### Module 11: Admin dashboard
Users, buyer verification, listings, bids, transactions, escrow overview, wallets and ledger verification, disputes, fraud alerts, translations review, rewards rules, sponsor offers, platform fee setting (default 0), live metrics.

---

## PART 7. DATABASE (create migrations and seed data)

Core: `users, farmer_profiles, buyer_profiles, crops_master, listings, listing_images, bids, auto_bids, transactions, wallets, wallet_holds, wallet_ledger, payments, refunds, receipts, payouts, reward_rules, reward_ledger, reward_tiers, badges, products, product_categories, sponsors, offers, redemptions, carts, cart_items, orders, order_items, order_status_history, market_prices, price_forecasts, chat_sessions, chat_messages, agent_tool_calls, conversations, messages, notifications, ratings, audit_logs, ui_translations`.

AgriShield additions: `quality_scans` (listing_image_id, model_version, defects JSON, severity, confidence, grade, annotated_url), `quality_passports` (id, listing_id, payload JSON, hash, qr_url, label_pdf_url), `escrows` (transaction_id, amount, state, released_at), `escrow_events`, `deliveries` (dispatch_photo, delivery_photo, qr_scanned_at, timestamps), `claims` (order_id, buyer_id, type, percent, reason, notes, status, evidence_score), `claim_evidence` (claim_id, url, exif JSON, phash, ai_result JSON), `claim_responses` (farmer reply), `disputes` (claim_id, reviewer_id, decision, appeal_status, sla_due), `dispute_messages`, `replacement_requests`, `replacement_candidates` (score breakdown), `trust_scores`, `trust_events`, `fraud_flags`.

Seed: 40+ listings across 8 crops (include Karnataka crops like tomato, onion, ragi, maize, arecanut, coffee), 12 farmers, 10 buyers, 1 admin, 1 reviewer, 30 products, 6 sponsor offers (fictional brands), 2 years of sample market prices, 6 demo orders in different escrow states, 2 sample claims (one valid, one suspicious), and demo QR passports.

## PART 8. API AND EVENTS (document in OpenAPI `/docs` and `docs/API.md`)

Auth, profiles, listings (+search, +images), bids (+accept, +reject, +autobid), transactions, wallet (+topup, +ledger, +webhook), refunds, rewards, shop (products, cart, checkout, orders, offers), market (prices, history, forecast, recommend), agent chat, voice stt/tts, admin.
AgriShield: `POST /quality/scan`, `GET /passports/{id}` (public), `GET /passports/{id}/label.pdf`, `POST /orders/{id}/dispatch`, `POST /orders/{id}/delivery-scan`, `POST /orders/{id}/accept`, `POST /orders/{id}/claims`, `POST /claims/{id}/respond`, `GET /claims/{id}`, `POST /claims/{id}/decision` (reviewer), `POST /claims/{id}/appeal`, `GET /claims/{id}/replacements`, `POST /replacements/{id}/select`, `GET /trust/{userId}`, `GET /admin/fraud`.
Socket events add: `order:state`, `claim:new`, `claim:update`, `replacement:offer`, `trust:update`, `notification`.

## PART 9. BUSINESS RULES (enforce on the server, not only in the UI)

- Farmers pay nothing. Platform fee, if any, is buyer-side, visible on receipts, default 0.
- Available balance = balance minus holds. Funds are never created or destroyed: every change is a ledger row; ledger hash chain must verify.
- Escrow release only through: buyer accept, inspection window expiry with no claim, or reviewer decision.
- One open claim per order; claims only inside the inspection window; evidence minimums enforced.
- Webhooks and bids are idempotent. Accept, refund and release run in atomic transactions.
- All roles are checked on every endpoint. Mask phone numbers until a deal is accepted. Hash passwords and OTPs, validate uploads (type, size), rate-limit OTP and claims.

## PART 10. FRONTEND PAGES AND UX

Landing page (clear story: problem, solution, live market ticker, impact counters labelled simulated); language picker; login/OTP; farmer dashboard; create listing with live AI scan results and Fair Price hint; marketplace; listing detail with live bidding room; bid inbox and comparison; orders with escrow timeline; scan-and-deliver page; claim wizard with camera upload; dispute room; replacement picker; trust score page; passport public page; wallet; rewards; shop; market dashboard; admin console; sponsor portal; agent chat panel everywhere.
Design: green and warm earth palette, large touch targets (minimum 48 px), icons plus words, high contrast, skeleton loaders, offline banner, toasts, animations for bid arrival and points earned, dark mode optional.

## PART 11. DEMO FLOW THE APP MUST SUPPORT (build a "Demo Mode" with seeded accounts and a reset button)

1. Farmer registers free by voice in Kannada, lists tomatoes; AI scan flags minor damage and suggests Grade B; passport QR created.
2. Three buyers bid live from three windows; auto-bid and anti-sniping fire; Fair Price Meter and net price shown.
3. Farmer accepts one bid; money moves into escrow; receipt and points appear.
4. Farmer dispatches with photo; buyer scans QR on delivery.
5. Buyer raises a claim with photos (partial refund); evidence score computed; farmer responds; reviewer decides; refund executes through the ledger; trust scores update.
6. Second scenario: replacement claim; original farmer declines; Smart Replacement finds three nearby verified farmers; buyer selects one; new escrow order starts.
7. Buyer wallet top-up (sandbox), ledger verify; rewards redeemed in the shop; market forecast; admin dashboard with a flagged fraud alert.

## PART 12. BUILD ORDER (run and test after each phase)

1. Repo, Docker Compose, schema, seed data, auth, i18n skeleton, design system.
2. Listings, search, live bidding, accept, transactions (core loop working).
3. Wallet, sandbox payments, holds, escrow states, receipts, ledger hash chain.
4. AgriShield: AI scan, passport QR, delivery scan, claims, evidence checks, refunds.
5. Smart Replacement, trust scores, dispute room, fraud flags, admin claims queue.
6. AI agent, voice, translation, rewards.
7. Market dashboard, forecast, shop, sponsor offers.
8. Polish, security checks, automated tests (bid concurrency, ledger integrity, escrow transitions, idempotent webhooks, claim rules), screenshots, README.

## PART 13. DELIVERABLES

- Complete, runnable source: `/frontend`, `/backend`, `/ai`, `/ml`, `/database` (schema, migrations, seed), `docker-compose.yml`.
- `README.md` (problem, solution, architecture diagram, features, setup, demo credentials), `DATASETS.md` (sources and attribution), `docs/API.md`, `docs/ASSUMPTIONS.md`, `.env.example`, `requirements.txt`, `package.json`.
- Automated tests and a one-command demo script (`make demo` or `npm run demo`).
- At the end, print: how to run, demo logins, the exact click path for the demo, and a list of anything mocked.

## PART 14. DEFINITION OF DONE (acceptance tests)

- Three browser windows bid on one listing and see each other's bids within about 1 second; simultaneous bids never corrupt the highest bid.
- A farmer registers free in under 60 seconds, lists a crop, gets an AI scan and a scannable passport.
- Accepting a bid creates one transaction, one escrow, correct ledger rows, receipt, points, notifications, all or nothing.
- Money is released only by accept, window expiry or reviewer decision; replaying a webhook never double-credits.
- A claim with weak or duplicated photos gets a low evidence score and is flagged; a claim with strong evidence gets a high one.
- Smart Replacement returns ranked, filtered nearby farmers and completes a replacement order.
- Trust scores change correctly after each outcome, and low-trust restrictions apply.
- The UI works in at least Kannada, Hindi and English with voice; Urdu renders right-to-left.
- No secrets in the repo and the project runs from a fresh clone using the README.

Start with Phase 1 now, and keep going phase by phase until everything above works.

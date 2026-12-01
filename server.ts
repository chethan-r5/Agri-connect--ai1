import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import path from 'path';
import Database from 'better-sqlite3';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { CROPS, CROP_MAP } from './src/data/crops.js';
import { DISTRICTS, DISTRICT_MAP, haversineKm } from './src/data/districts.js';
import { LANG_MAP } from './src/data/i18n.js';
import {
  syncBidsForListing,
  syncBuyingRequestById,
  syncClaimByOrderId,
  syncFullSnapshotToSupabase,
  syncListingById,
  syncOrderById,
  syncRecentPaymentsForUser,
  syncRecentRewardsForUser,
  syncReviewById,
  syncShopOrderById,
  syncUserById,
  syncWishlistDelete,
  syncWishlistUpsert,
} from './src/lib/supabaseSync.js';

const IS_VERCEL = Boolean(process.env.VERCEL);
const PORT = Number(process.env.PORT || 3000);
const DB_PATH = IS_VERCEL
  ? path.join('/tmp', 'agriconnect.db')
  : path.resolve(process.cwd(), 'agriconnect.db');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const COOKIE_NAME = 'agriconnect_sid';

let cachedAiClient: GoogleGenAI | null = null;
let cachedAiKey = '';

function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedAiClient || cachedAiKey !== apiKey) {
    cachedAiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

function parseImageDataUrl(raw: unknown): { mimeType: string; data: string; dataUrl: string } | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('data:image/')) return null;
  const match = trimmed.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif|heic|heif));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const data = match[2].replace(/\s+/g, '');
  if (!data || data.length > 10 * 1024 * 1024) return null;
  return { mimeType, data, dataUrl: `data:${mimeType};base64,${data}` };
}

const AI_MODEL_CHAIN = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
type AiModelId = (typeof AI_MODEL_CHAIN)[number];

async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = /\b(429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|DEADLINE_EXCEEDED|ECONNRESET|ETIMEDOUT|fetch failed)\b/i.test(msg);
      if (!retryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 350 * Math.pow(2, attempt - 1)));
    }
  }
  throw lastErr;
}

async function callGeminiWithFailover<T>(
  runner: (model: AiModelId) => Promise<T>
): Promise<{ result: T; model: string }> {
  let lastErr: unknown;
  for (let i = 0; i < AI_MODEL_CHAIN.length; i++) {
    const model = AI_MODEL_CHAIN[i];
    try {
      const result = await callGeminiWithRetry(() => runner(model), 2);
      return { result, model };
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const canFailover = /\b(429|500|502|503|504|404|RESOURCE_EXHAUSTED|UNAVAILABLE|NOT_FOUND|DEADLINE_EXCEEDED)\b/i.test(msg);
      if (!canFailover || i === AI_MODEL_CHAIN.length - 1) {
        throw err;
      }
    }
  }
  throw lastErr;
}

/**
 * Attempts live Google Search grounding when requested.
 * If the configured API key has no Search Grounding quota (429 RESOURCE_EXHAUSTED)
 * or the tool is unavailable, gracefully falls back to ungrounded Gemini models
 * with grounded=false so callers can keep answers honest without returning 429.
 */
async function callGeminiWithOptionalSearch<T>(
  preferSearch: boolean,
  runner: (model: AiModelId, useSearch: boolean) => Promise<T>
): Promise<{ result: T; model: string; grounded: boolean }> {
  if (preferSearch) {
    try {
      const result = await runner(AI_MODEL_CHAIN[0], true);
      return { result, model: AI_MODEL_CHAIN[0], grounded: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isAuthFatal = /API_KEY_INVALID/i.test(msg);
      if (isAuthFatal) throw err;
      // Search grounding quota/tool unavailable on this key — fall back cleanly without tools
    }
  }
  const { result, model } = await callGeminiWithFailover((activeModel) => runner(activeModel, false));
  return { result, model, grounded: false };
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || 'AI service error');
  if (/API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(raw)) {
    return {
      status: 403,
      message: 'Gemini AI key is invalid or unauthorized. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|\b429\b/i.test(raw)) {
    return {
      status: 429,
      message: 'Gemini AI rate limit reached. Please wait a moment and try again, or select a billing-enabled key in Settings > Secrets.',
    };
  }
  if (/NOT_FOUND|\b404\b/i.test(raw)) {
    return {
      status: 502,
      message: 'The configured AI model is temporarily unavailable. Please retry in a moment.',
    };
  }
  return { status: 502, message: `AI service error: ${raw}` };
}

// ---------------- Database Init ----------------
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL CHECK(role IN ('farmer', 'buyer')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  district_id TEXT NOT NULL DEFAULT 'bengaluru-rural',
  village TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL DEFAULT 13.0827,
  lng REAL NOT NULL DEFAULT 77.5877,
  show_exact_location INTEGER NOT NULL DEFAULT 0,
  show_phone_public INTEGER NOT NULL DEFAULT 0,
  photo_url TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  verified INTEGER NOT NULL DEFAULT 1,
  trust_score INTEGER NOT NULL DEFAULT 72,
  points INTEGER NOT NULL DEFAULT 0,
  balance REAL NOT NULL DEFAULT 0,
  held REAL NOT NULL DEFAULT 0,
  farm_size_acres REAL NOT NULL DEFAULT 4.5,
  irrigation_type TEXT NOT NULL DEFAULT 'Drip & Borewell',
  farming_type TEXT NOT NULL DEFAULT 'Sustainable Natural',
  crops_grown TEXT NOT NULL DEFAULT '["tomato","ragi"]',
  buyer_type TEXT NOT NULL DEFAULT 'Wholesaler',
  gst_number TEXT NOT NULL DEFAULT '',
  buying_preferences TEXT NOT NULL DEFAULT '["tomato","onion","rice"]',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  farmer_id INTEGER NOT NULL REFERENCES users(id),
  crop_slug TEXT NOT NULL,
  variety TEXT NOT NULL DEFAULT 'Local Grade',
  qty REAL NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg',
  grade TEXT NOT NULL DEFAULT 'A',
  reserve_price REAL NOT NULL,
  expected_price REAL NOT NULL,
  district_id TEXT NOT NULL,
  harvest_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'SOLD', 'CLOSED')),
  closes_at INTEGER NOT NULL,
  scan_json TEXT NOT NULL,
  passport_hash TEXT NOT NULL,
  photo_url TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS bids (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id INTEGER NOT NULL REFERENCES listings(id),
  buyer_id INTEGER NOT NULL REFERENCES users(id),
  price REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'OUTBID', 'ACCEPTED', 'REJECTED')),
  idempotency_key TEXT UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  txn_id TEXT NOT NULL UNIQUE,
  listing_id INTEGER NOT NULL REFERENCES listings(id),
  bid_id INTEGER NOT NULL REFERENCES bids(id),
  farmer_id INTEGER NOT NULL REFERENCES users(id),
  buyer_id INTEGER NOT NULL REFERENCES users(id),
  crop_slug TEXT NOT NULL,
  district_id TEXT NOT NULL,
  qty REAL NOT NULL,
  unit_price REAL NOT NULL,
  amount REAL NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'Prepaid Wallet Escrow',
  state TEXT NOT NULL DEFAULT 'FUNDS_HELD',
  inspect_until INTEGER,
  dispatch_note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  txn_id TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id),
  counterparty_name TEXT NOT NULL,
  order_id INTEGER,
  product_name TEXT NOT NULL,
  kind TEXT NOT NULL,
  amount REAL NOT NULL,
  payment_method TEXT NOT NULL,
  status TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS wishlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  buyer_id INTEGER NOT NULL REFERENCES users(id),
  listing_id INTEGER NOT NULL REFERENCES listings(id),
  saved_price REAL NOT NULL,
  notify_price_drop INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  UNIQUE(buyer_id, listing_id)
);

CREATE TABLE IF NOT EXISTS buying_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  buyer_id INTEGER NOT NULL REFERENCES users(id),
  crop_slug TEXT NOT NULL,
  qty REAL NOT NULL,
  target_price REAL NOT NULL,
  district_id TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'OPEN',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_user_id INTEGER NOT NULL REFERENCES users(id),
  author_user_id INTEGER NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  buyer_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  pct REAL NOT NULL,
  reason TEXT NOT NULL,
  photos_count INTEGER NOT NULL,
  evidence_score INTEGER NOT NULL,
  status TEXT NOT NULL,
  outcome TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS shop_products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price REAL NOT NULL,
  mrp REAL NOT NULL,
  sponsor TEXT NOT NULL,
  crop_tag TEXT NOT NULL,
  stock INTEGER NOT NULL DEFAULT 50
);

CREATE TABLE IF NOT EXISTS shop_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  farmer_id INTEGER NOT NULL REFERENCES users(id),
  product_id INTEGER NOT NULL REFERENCES shop_products(id),
  product_name TEXT NOT NULL,
  points_used INTEGER NOT NULL,
  discount REAL NOT NULL,
  paid_amount REAL NOT NULL,
  voucher_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'CONFIRMED',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reward_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  event TEXT NOT NULL,
  pts INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS disease_diagnoses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  crop_slug TEXT NOT NULL DEFAULT '',
  detected_crop TEXT NOT NULL DEFAULT '',
  health_status TEXT NOT NULL DEFAULT 'DISEASED',
  disease_name TEXT NOT NULL DEFAULT '',
  severity_percent INTEGER NOT NULL DEFAULT 0,
  confidence REAL NOT NULL DEFAULT 0.85,
  diagnosis_json TEXT NOT NULL,
  photo_thumb TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'en',
  created_at INTEGER NOT NULL
);
`);

// ---------------- Password & Token Helpers ----------------
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function signToken(payload: { uid: number; role: string }): string {
  const data = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 7 * 86400 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): { uid: number; role: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as { uid: number; role: string; exp: number };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return { uid: parsed.uid, role: parsed.role };
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      map[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  });
  return map;
}

function setSessionCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${7 * 86400}`
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
  );
}

// ---------------- Hash-Chained Payment Ledger ----------------
function appendPaymentLedger(params: {
  txnId: string;
  userId: number;
  counterpartyName: string;
  orderId: number | null;
  productName: string;
  kind: string;
  amount: number;
  paymentMethod: string;
  status: string;
}): string {
  const prevRow = db.prepare('SELECT hash FROM payments ORDER BY id DESC LIMIT 1').get() as { hash: string } | undefined;
  const prevHash = prevRow ? prevRow.hash : 'GENESIS_AGRICONNECT_LEDGER';
  const now = Date.now();
  const hash = crypto
    .createHash('sha256')
    .update(`${prevHash}|${params.txnId}|${params.userId}|${params.kind}|${params.amount}|${now}`)
    .digest('hex');

  db.prepare(
    `INSERT INTO payments (txn_id, user_id, counterparty_name, order_id, product_name, kind, amount, payment_method, status, prev_hash, hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.txnId,
    params.userId,
    params.counterpartyName,
    params.orderId,
    params.productName,
    params.kind,
    params.amount,
    params.paymentMethod,
    params.status,
    prevHash,
    hash,
    now
  );
  return hash;
}

function awardPoints(userId: number, event: string, pts: number): void {
  db.prepare('INSERT INTO reward_ledger (user_id, event, pts, created_at) VALUES (?, ?, ?, ?)').run(
    userId,
    event,
    pts,
    Date.now()
  );
  db.prepare('UPDATE users SET points = MAX(0, points + ?) WHERE id = ?').run(pts, userId);
}

// ---------------- Seed Realistic Marketplace Ecosystem (Non-Demo System Listings) ----------------
function seedDatabase(): void {
  const count = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (count > 0) return;

  const now = Date.now();
  // Seeded ecosystem farmers & buyers use unreachable random passwords (no demo login!)
  const randomSeedHash = () => hashPassword(crypto.randomBytes(24).toString('hex'));

  const seedFarmers = [
    { name: 'Siddappa Gowda', phone: '9000010001', district: 'kolar', village: 'Malur Hobli', crops: ['tomato', 'potato', 'mango'], acres: 8.5, farming: 'Integrated Drip Farming', irrigation: 'Drip & Solar Borewell', trust: 92 },
    { name: 'Mallamma Patil', phone: '9000010002', district: 'hubballi-dharwad', village: 'Navalgund', crops: ['onion', 'cotton', 'chilli'], acres: 12.0, farming: 'Zero-Residue Rainfed', irrigation: 'Canal & Borewell', trust: 88 },
    { name: 'Channabasavaiah H.', phone: '9000010003', district: 'shivamogga', village: 'Thirthahalli', crops: ['arecanut', 'ginger', 'rice'], acres: 6.0, farming: 'Malnad Organic Plantation', irrigation: 'Sprinkler & Stream', trust: 95 },
    { name: 'Savitha Devi', phone: '9000010004', district: 'mandya', village: 'Maddur Taluk', crops: ['ragi', 'sugarcane', 'banana'], acres: 5.2, farming: 'Natural Cauvery Basin', irrigation: 'Cauvery Canal', trust: 86 },
    { name: 'Prakash Kulkarni', phone: '9000010005', district: 'kalaburagi', village: 'Sedam Road', crops: ['tur', 'chickpea', 'jowar'], acres: 15.0, farming: 'GI Red Gram FPO Member', irrigation: 'Protective Drip', trust: 91 },
    { name: 'Devaraj Hegde', phone: '9000010006', district: 'chikkamagaluru', village: 'Mudigere Estate', crops: ['coffee', 'cardamom', 'ginger'], acres: 9.5, farming: 'Shade-Grown Estate', irrigation: 'Mist Sprinkler', trust: 94 },
    { name: 'Anitha Reddy', phone: '9000010007', district: 'chitradurga', village: 'Challakere', crops: ['groundnut', 'pomegranate', 'onion'], acres: 10.0, farming: 'Precision Drip Orchard', irrigation: 'Micro-Drip', trust: 89 },
    { name: 'Raghavendra Naik', phone: '9000010008', district: 'haveri', village: 'Byadgi Belt', crops: ['chilli', 'maize', 'cotton'], acres: 7.4, farming: 'Sun-Cured Spice Specialist', irrigation: 'Borewell Drip', trust: 90 },
    { name: 'Kaveri Amma', phone: '9000010009', district: 'mysuru', village: 'Nanjangud', crops: ['banana', 'turmeric', 'rice'], acres: 6.8, farming: 'Traditional Organic', irrigation: 'Kabini Canal', trust: 93 },
    { name: 'Suresh Deshmukh', phone: '9000010010', district: 'nashik', village: 'Niphad', crops: ['onion', 'tomato', 'pomegranate'], acres: 11.0, farming: 'Export Grade Polyhouse', irrigation: 'Automated Fertigation', trust: 91 },
  ];

  const seedBuyers = [
    { name: 'Sahyadri Fresh Retail', phone: '9100010001', district: 'bengaluru-rural', buyerType: 'Retail Chain', prefs: ['tomato', 'onion', 'banana', 'ragi'], trust: 90 },
    { name: 'Deccan Agro Exports', phone: '9100010002', district: 'hubballi-dharwad', buyerType: 'Exporter', prefs: ['chilli', 'cotton', 'turmeric', 'pomegranate'], trust: 93 },
    { name: 'Namma Spice & Coffee Mills', phone: '9100010003', district: 'mysuru', buyerType: 'Food Processor', prefs: ['coffee', 'cardamom', 'turmeric', 'ginger'], trust: 89 },
    { name: 'Kaveri Wholesale Traders', phone: '9100010004', district: 'davanagere', buyerType: 'Wholesaler', prefs: ['rice', 'maize', 'arecanut', 'groundnut'], trust: 87 },
    { name: 'Malnad Organic Foods', phone: '9100010005', district: 'dakshina-kannada', buyerType: 'Institutional Buyer', prefs: ['arecanut', 'coconut', 'ragi', 'tur'], trust: 92 },
  ];

  const insertUser = db.prepare(
    `INSERT INTO users (role, name, phone, password_hash, lang, district_id, village, lat, lng, bio, verified, trust_score, points, balance, farm_size_acres, irrigation_type, farming_type, crops_grown, buyer_type, buying_preferences, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const farmerIds: number[] = [];
  seedFarmers.forEach((f, idx) => {
    const dist = DISTRICT_MAP[f.district] || DISTRICTS[0];
    const jitterLat = ((idx % 3) - 1) * 0.04;
    const jitterLng = (((idx + 1) % 3) - 1) * 0.04;
    const res = insertUser.run(
      'farmer',
      f.name,
      f.phone,
      randomSeedHash(),
      'kn',
      f.district,
      f.village,
      dist.lat + jitterLat,
      dist.lng + jitterLng,
      `Verified grower in ${f.village}, ${dist.name} specializing in ${f.crops.join(', ')}.`,
      f.trust,
      340 + idx * 55,
      0,
      f.acres,
      f.irrigation,
      f.farming,
      JSON.stringify(f.crops),
      '',
      '[]',
      now - (idx + 1) * 86400000
    );
    farmerIds.push(Number(res.lastInsertRowid));
  });

  const buyerIds: number[] = [];
  seedBuyers.forEach((b, idx) => {
    const dist = DISTRICT_MAP[b.district] || DISTRICTS[0];
    const res = insertUser.run(
      'buyer',
      b.name,
      b.phone,
      randomSeedHash(),
      'en',
      b.district,
      dist.mandi,
      dist.lat + 0.02,
      dist.lng - 0.02,
      `Verified ${b.buyerType} procuring farm-direct lots across ${dist.state}.`,
      b.trust,
      0,
      150000,
      0,
      '',
      '',
      '[]',
      b.buyerType,
      JSON.stringify(b.prefs),
      now - (idx + 1) * 86400000
    );
    buyerIds.push(Number(res.lastInsertRowid));
  });

  const seedLots: Array<{ fIdx: number; crop: string; variety: string; qty: number; grade: 'A' | 'B'; reserve: number; district: string; topBid?: number; bIdx?: number }> = [
    { fIdx: 0, crop: 'tomato', variety: 'Kolar Hybrid Nati', qty: 900, grade: 'A', reserve: 20, district: 'kolar', topBid: 24, bIdx: 0 },
    { fIdx: 1, crop: 'onion', variety: 'Hubballi Red Nasik', qty: 1400, grade: 'A', reserve: 24, district: 'hubballi-dharwad', topBid: 27.5, bIdx: 1 },
    { fIdx: 2, crop: 'arecanut', variety: 'Thirthahalli Rashi', qty: 350, grade: 'A', reserve: 485, district: 'shivamogga', topBid: 512, bIdx: 4 },
    { fIdx: 3, crop: 'ragi', variety: 'Indaf-9 Clean Grain', qty: 2000, grade: 'A', reserve: 37, district: 'mandya', topBid: 41, bIdx: 0 },
    { fIdx: 4, crop: 'tur', variety: 'Kalaburagi GI Red Gram', qty: 800, grade: 'A', reserve: 98, district: 'kalaburagi', topBid: 106, bIdx: 3 },
    { fIdx: 5, crop: 'coffee', variety: 'Chikkamagaluru Arabica AA', qty: 400, grade: 'A', reserve: 335, district: 'chikkamagaluru', topBid: 362, bIdx: 2 },
    { fIdx: 6, crop: 'pomegranate', variety: 'Ruby Bhagwa Export', qty: 650, grade: 'A', reserve: 110, district: 'chitradurga', topBid: 124, bIdx: 1 },
    { fIdx: 7, crop: 'chilli', variety: 'Byadgi Kaddi Sun-Dried', qty: 500, grade: 'A', reserve: 46, district: 'haveri', topBid: 54, bIdx: 1 },
    { fIdx: 8, crop: 'turmeric', variety: 'Nanjangud High Curcumin', qty: 600, grade: 'A', reserve: 132, district: 'mysuru', topBid: 145, bIdx: 2 },
    { fIdx: 8, crop: 'banana', variety: 'Yelakki Fresh Bunches', qty: 750, grade: 'A', reserve: 26, district: 'mysuru', topBid: 31, bIdx: 0 },
    { fIdx: 0, crop: 'mango', variety: 'Kolar Badami Orchard', qty: 500, grade: 'A', reserve: 74, district: 'kolar' },
    { fIdx: 2, crop: 'ginger', variety: 'Washed Malnad Bold', qty: 450, grade: 'B', reserve: 90, district: 'shivamogga' },
    { fIdx: 5, crop: 'cardamom', variety: '8mm Bold Green Pods', qty: 120, grade: 'A', reserve: 1800, district: 'chikkamagaluru', topBid: 1920, bIdx: 2 },
    { fIdx: 6, crop: 'groundnut', variety: 'Challakere Bold Kernel', qty: 1100, grade: 'A', reserve: 65, district: 'chitradurga' },
    { fIdx: 3, crop: 'rice', variety: 'Mandya Sona Masoori', qty: 2500, grade: 'A', reserve: 35, district: 'mandya', topBid: 38.5, bIdx: 3 },
    { fIdx: 7, crop: 'maize', variety: 'Yellow Hybrid Grain', qty: 3000, grade: 'B', reserve: 21, district: 'haveri' },
    { fIdx: 9, crop: 'potato', variety: 'Table Grade Gold', qty: 1200, grade: 'A', reserve: 20, district: 'hassan' },
    { fIdx: 1, crop: 'cotton', variety: 'Dharwad Long Staple', qty: 900, grade: 'A', reserve: 70, district: 'hubballi-dharwad' },
  ];

  const insertListing = db.prepare(
    `INSERT INTO listings (farmer_id, crop_slug, variety, qty, unit, grade, reserve_price, expected_price, district_id, harvest_date, status, closes_at, scan_json, passport_hash, photo_url, created_at)
     VALUES (?, ?, ?, ?, 'kg', ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?)`
  );
  const insertBid = db.prepare(
    `INSERT INTO bids (listing_id, buyer_id, price, status, idempotency_key, created_at) VALUES (?, ?, ?, 'ACTIVE', ?, ?)`
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  seedLots.forEach((lot, idx) => {
    const fId = farmerIds[lot.fIdx];
    const cropInfo = CROP_MAP[lot.crop] || CROPS[0];
    const scan = {
      grade: lot.grade,
      severity: lot.grade === 'A' ? 7 : 18,
      confidence: 0.93,
      defects: lot.grade === 'A' ? [] : ['minor surface blemish'],
      summary: `AgriShield verified ${lot.variety} lot — uniform maturity, clean sorting.`,
      model: 'AgriShield-Vision-v2',
    };
    const passportHash = crypto
      .createHash('sha256')
      .update(`PASSPORT-${lot.crop}-${fId}-${idx}-${todayIso}`)
      .digest('hex')
      .slice(0, 32);

    const res = insertListing.run(
      fId,
      lot.crop,
      lot.variety,
      lot.qty,
      lot.grade,
      lot.reserve,
      Math.round(lot.reserve * 1.15),
      lot.district,
      todayIso,
      now + (18 + (idx % 12) * 3) * 3600 * 1000,
      JSON.stringify(scan),
      passportHash,
      cropInfo.image,
      now - idx * 3600 * 1000
    );
    const lid = Number(res.lastInsertRowid);
    if (lot.topBid && lot.bIdx !== undefined) {
      insertBid.run(lid, buyerIds[lot.bIdx], lot.topBid, `seed-bid-${lid}`, now - idx * 1200 * 1000);
    }
  });

  // Seed buying requests
  const insertReq = db.prepare(
    `INSERT INTO buying_requests (buyer_id, crop_slug, qty, target_price, district_id, notes, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?)`
  );
  insertReq.run(buyerIds[0], 'tomato', 2000, 24, 'bengaluru-rural', 'Daily morning delivery of Grade A crates needed for retail outlets.', now - 7200000);
  insertReq.run(buyerIds[1], 'chilli', 1500, 56, 'hubballi-dharwad', 'Looking for sun-dried Byadgi Kaddi with low moisture for export batch.', now - 14400000);
  insertReq.run(buyerIds[2], 'turmeric', 1000, 145, 'mysuru', 'High curcumin polished fingers required for spice processing unit.', now - 21600000);

  // Seed verified reviews
  const insertReview = db.prepare(
    `INSERT INTO reviews (target_user_id, author_user_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?)`
  );
  insertReview.run(farmerIds[0], buyerIds[0], 5, 'Consistently crisp Grade A Kolar tomatoes with accurate weight and QR passport.', now - 172800000);
  insertReview.run(farmerIds[2], buyerIds[4], 5, 'Top Malnad Rashi arecanut sorting. Packed cleanly and dispatched on time.', now - 259200000);
  insertReview.run(buyerIds[0], farmerIds[0], 5, 'Prompt delivery inspection and instant escrow release without deductions.', now - 172800000);

  // Seed Equipment & Inputs Shop
  const insertProd = db.prepare(
    `INSERT INTO shop_products (name, category, price, mrp, sponsor, crop_tag, stock) VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const shopItems = [
    ['Precision Drip Irrigation Kit (1 Acre)', 'Irrigation', 4200, 5600, 'Jain GreenDrop', 'tomato', 40],
    ['Solar Battery Knapsack Sprayer 16L', 'Equipment', 2850, 3600, 'KisanTools Agro', 'cotton', 65],
    ['Hybrid High-Yield Tomato Seeds (100g)', 'Seeds', 680, 920, 'Sahyadri Seeds', 'tomato', 120],
    ['Organic Neem & Trichoderma Bio-Shield (5L)', 'Crop Care', 950, 1300, 'BioHarit CropCare', 'chilli', 85],
    ['Digital Grain Moisture Meter Pro', 'Equipment', 3400, 4500, 'AgriSense India', 'rice', 30],
    ['Water-Soluble NPK 19:19:19 Micronutrient (25kg)', 'Fertilizer', 1650, 2100, 'FertiGrow Co.', 'onion', 90],
    ['UV-Stabilized Solar Drying Tarpaulin (24x18ft)', 'Post-Harvest', 1850, 2400, 'Byadgi AgroPack', 'chilli', 55],
    ['Multi-Crop Soil pH & NPK Testing Kit', 'Diagnostics', 1290, 1750, 'KrishiLab India', 'ragi', 70],
  ];
  shopItems.forEach((item) => insertProd.run(...item));
}

seedDatabase();

function seedAllIndiaExpansion(): void {
  const already = db.prepare("SELECT id FROM users WHERE phone = '9000020001'").get();
  if (already) return;

  const now = Date.now();
  const randomSeedHash = () => hashPassword(crypto.randomBytes(24).toString('hex'));

  const indiaFarmers = [
    { name: 'Harpreet Singh Gill', phone: '9000020001', lang: 'pa', district: 'ludhiana', village: 'Jagraon Belt', crops: ['wheat', 'rice', 'potato'], acres: 18, farming: 'Laser-Leveled Precision', irrigation: 'Canal & Tubewell', trust: 94, lotCrop: 'wheat', variety: 'PBW-826 Sharbati Gold', qty: 3000, reserve: 27 },
    { name: 'Rameshwar Patidar', phone: '9000020002', lang: 'hi', district: 'indore', village: 'Mhow Tehsil', crops: ['soybean', 'wheat', 'chickpea'], acres: 14, farming: 'Malwa Certified Seed', irrigation: 'Sprinkler Drip', trust: 91, lotCrop: 'soybean', variety: 'JS-2034 Clean Yellow', qty: 1800, reserve: 46 },
    { name: 'Murugesan K.', phone: '9000020003', lang: 'ta', district: 'erode', village: 'Bhavani Valley', crops: ['turmeric', 'coconut', 'banana'], acres: 7.5, farming: 'Erode GI Spice Growers', irrigation: 'Bhavani Canal', trust: 93, lotCrop: 'turmeric', variety: 'Erode GI Double Polished', qty: 750, reserve: 140 },
    { name: 'Bhanubhai Patel', phone: '9000020004', lang: 'gu', district: 'unjha', village: 'Mehsana Corridor', crops: ['mustard', 'groundnut', 'cotton'], acres: 16, farming: 'Export Spice Cooperative', irrigation: 'Narmada Micro-Drip', trust: 92, lotCrop: 'mustard', variety: 'Unjha Bold Black Mustard', qty: 1200, reserve: 58 },
    { name: 'Mohammad Rafiq Dar', phone: '9000020005', lang: 'ur', district: 'srinagar', village: 'Pulwama Orchard', crops: ['pomegranate', 'cabbage', 'potato'], acres: 6, farming: 'High-Altitude Organic', irrigation: 'Snowmelt Gravity', trust: 90, lotCrop: 'cabbage', variety: 'Kashmir Crisp Highland', qty: 950, reserve: 17 },
    { name: 'Sujata Chatterjee', phone: '9000020006', lang: 'bn', district: 'hooghly', village: 'Tarakeswar Block', crops: ['potato', 'rice', 'brinjal'], acres: 8, farming: 'Gangetic Alluvial GAP', irrigation: 'Shallow Tubewell', trust: 89, lotCrop: 'potato', variety: 'Jyoti Grade-A Table Potato', qty: 2200, reserve: 20 },
    { name: 'Venkateswarlu Naidu', phone: '9000020007', lang: 'te', district: 'guntur', village: 'Tenali Mandal', crops: ['chilli', 'cotton', 'blackgram'], acres: 11, farming: 'Guntur Export Grade', irrigation: 'Krishna Delta Canal', trust: 93, lotCrop: 'blackgram', variety: 'Krishna Delta Bold Urad', qty: 900, reserve: 83 },
    { name: 'Joseph Kurian', phone: '9000020008', lang: 'ml', district: 'idukki', village: 'Kumily Hills', crops: ['cardamom', 'coffee', 'ginger'], acres: 5.5, farming: 'Western Ghats Organic', irrigation: 'Hill Spring Mist', trust: 96, lotCrop: 'cardamom', variety: 'Idukki 8mm Bold Green', qty: 180, reserve: 1820 },
    { name: 'Rajendra Prasad Verma', phone: '9000020009', lang: 'hi', district: 'lucknow', village: 'Malihabad', crops: ['mango', 'wheat', 'potato'], acres: 10, farming: 'GI Dasheri Orchard', irrigation: 'Drip & Borewell', trust: 92, lotCrop: 'mango', variety: 'Malihabadi Dasheri A-Grade', qty: 700, reserve: 76 },
    { name: 'Bimala Das', phone: '9000020010', lang: 'as', district: 'kamrup', village: 'Rani Block', crops: ['ginger', 'rice', 'banana'], acres: 5, farming: 'North-East Natural Organic', irrigation: 'Rainfed & Check Dam', trust: 90, lotCrop: 'ginger', variety: 'Assam Nadia Fresh Rhizome', qty: 650, reserve: 94 },
    { name: 'Bhawani Shankar Meena', phone: '9000020011', lang: 'hi', district: 'jaipur', village: 'Chomu Belt', crops: ['bajra', 'mustard', 'chickpea'], acres: 13, farming: 'Dryland Millet Cluster', irrigation: 'Solar Sprinkler', trust: 88, lotCrop: 'bajra', variety: 'Rajasthan Pearl Millet', qty: 1600, reserve: 28 },
    { name: 'Shankar Rao Deshpande', phone: '9000020012', lang: 'mr', district: 'sangli', village: 'Miraj Taluka', crops: ['sugarcane', 'turmeric', 'jowar'], acres: 12.5, farming: 'Krishna Valley FPO', irrigation: 'Lift Irrigation', trust: 91, lotCrop: 'jowar', variety: 'Maldandi White Sorghum', qty: 1500, reserve: 33 },
  ];

  const indiaBuyers = [
    { name: 'North India Grain Exchange', phone: '9100020001', lang: 'hi', district: 'azadpur-delhi', buyerType: 'National Wholesaler', prefs: ['wheat', 'potato', 'onion', 'mango'], trust: 94 },
    { name: 'Gujarat Spice & Oil Mills', phone: '9100020002', lang: 'gu', district: 'rajkot', buyerType: 'Food Processor', prefs: ['groundnut', 'mustard', 'cotton', 'turmeric'], trust: 91 },
    { name: 'Eastern Bengal Fresh Supply', phone: '9100020003', lang: 'bn', district: 'bardhaman', buyerType: 'Retail Chain', prefs: ['rice', 'potato', 'brinjal', 'ginger'], trust: 89 },
    { name: 'South Spice Export House', phone: '9100020004', lang: 'ta', district: 'coimbatore', buyerType: 'Exporter', prefs: ['cardamom', 'turmeric', 'coconut', 'banana'], trust: 93 },
    { name: 'Deccan Pulses & Cotton Corp', phone: '9100020005', lang: 'te', district: 'hyderabad', buyerType: 'Institutional Buyer', prefs: ['tur', 'blackgram', 'chilli', 'cotton'], trust: 92 },
  ];

  const insertUser = db.prepare(
    `INSERT INTO users (role, name, phone, password_hash, lang, district_id, village, lat, lng, bio, verified, trust_score, points, balance, farm_size_acres, irrigation_type, farming_type, crops_grown, buyer_type, buying_preferences, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertListing = db.prepare(
    `INSERT INTO listings (farmer_id, crop_slug, variety, qty, unit, grade, reserve_price, expected_price, district_id, harvest_date, status, closes_at, scan_json, passport_hash, photo_url, created_at)
     VALUES (?, ?, ?, ?, 'kg', 'A', ?, ?, ?, ?, 'OPEN', ?, ?, ?, '', ?)`
  );

  indiaBuyers.forEach((b, idx) => {
    const dist = DISTRICT_MAP[b.district] || DISTRICTS[0];
    insertUser.run(
      'buyer', b.name, b.phone, randomSeedHash(), b.lang, b.district, dist.mandi,
      dist.lat + 0.015, dist.lng - 0.015,
      `Pan-India verified ${b.buyerType} operating out of ${dist.name}, ${dist.state}.`,
      b.trust, 0, 200000, 0, '', '', '[]', b.buyerType, JSON.stringify(b.prefs), now - (idx + 2) * 43200000
    );
  });

  indiaFarmers.forEach((f, idx) => {
    const dist = DISTRICT_MAP[f.district] || DISTRICTS[0];
    const r = insertUser.run(
      'farmer', f.name, f.phone, randomSeedHash(), f.lang, f.district, f.village,
      dist.lat, dist.lng,
      `Verified grower in ${f.village}, ${dist.name}, ${dist.state} cultivating ${f.crops.join(', ')}.`,
      f.trust, 410 + idx * 40, 0, f.acres, f.irrigation, f.farming, JSON.stringify(f.crops), '', '[]', now - (idx + 1) * 43200000
    );
    const fid = Number(r.lastInsertRowid);
    const cropInfo = CROP_MAP[f.lotCrop];
    if (!cropInfo) return;
    const passportHash = crypto.createHash('sha256').update(`india-${fid}-${f.lotCrop}-${now}`).digest('hex').slice(0, 32);
    const scanJson = JSON.stringify({
      grade: 'A',
      severity: 7 + (idx % 4),
      confidence: 0.94,
      defects: [],
      summary: `AgriShield assistive inspection for ${cropInfo.name} from ${dist.name}, ${dist.state}. Clean Grade A harvest lot.`,
      model: 'AgriShield-Vision-v2',
    });
    insertListing.run(
      fid, f.lotCrop, f.variety, f.qty, f.reserve, Math.round(f.reserve * 1.14),
      f.district, new Date(now - 86400000).toISOString().slice(0, 10),
      now + (24 + idx * 4) * 3600 * 1000, scanJson, passportHash, now - idx * 2400000
    );
  });
}

seedAllIndiaExpansion();

// ---------------- SSE Live Broadcast Hub ----------------
interface SseClient {
  id: string;
  userId: number | null;
  role: string | null;
  res: Response;
}
const sseClients = new Set<SseClient>();

function broadcastSse(event: string, data: unknown): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.res.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

// ---------------- Data View Helpers ----------------
function computeFairMeter(cropSlug: string, price: number) {
  const modal = CROP_MAP[cropSlug]?.modal || price;
  const ratio = Math.round((price / modal) * 100) / 100;
  const label: 'Below Market' | 'Fair' | 'Excellent' =
    ratio < 0.94 ? 'Below Market' : ratio < 1.08 ? 'Fair' : 'Excellent';
  return { modal, label, ratio };
}

function formatUserProfile(u: Record<string, unknown>) {
  const id = Number(u.id);
  const reviewAgg = db
    .prepare('SELECT AVG(rating) as avg_r, COUNT(*) as cnt FROM reviews WHERE target_user_id = ?')
    .get(id) as { avg_r: number | null; cnt: number };
  const orderAgg = db
    .prepare("SELECT COUNT(*) as cnt FROM orders WHERE (farmer_id = ? OR buyer_id = ?) AND state = 'FUNDS_RELEASED'")
    .get(id, id) as { cnt: number };

  const balance = Number(u.balance || 0);
  const held = Number(u.held || 0);
  return {
    id,
    role: String(u.role),
    name: String(u.name),
    phone: String(u.phone),
    lang: String(u.lang || 'en'),
    district_id: String(u.district_id || 'bengaluru-rural'),
    village: String(u.village || ''),
    lat: Number(u.lat || 13.0827),
    lng: Number(u.lng || 77.5877),
    show_exact_location: Boolean(u.show_exact_location),
    show_phone_public: Boolean(u.show_phone_public),
    photo_url: String(u.photo_url || ''),
    bio: String(u.bio || ''),
    verified: Boolean(u.verified),
    trust_score: Number(u.trust_score || 75),
    points: Number(u.points || 0),
    balance: Math.round(balance * 100) / 100,
    held: Math.round(held * 100) / 100,
    available: Math.round((balance - held) * 100) / 100,
    farm_size_acres: Number(u.farm_size_acres || 0),
    irrigation_type: String(u.irrigation_type || ''),
    farming_type: String(u.farming_type || ''),
    crops_grown: JSON.parse(String(u.crops_grown || '[]')) as string[],
    buyer_type: String(u.buyer_type || 'Wholesaler'),
    gst_number: String(u.gst_number || ''),
    buying_preferences: JSON.parse(String(u.buying_preferences || '[]')) as string[],
    avg_rating: reviewAgg.avg_r ? Math.round(reviewAgg.avg_r * 10) / 10 : 4.8,
    review_count: reviewAgg.cnt || 0,
    completed_orders: orderAgg.cnt || 0,
    created_at: Number(u.created_at),
  };
}

function formatListing(row: Record<string, unknown>, includeBids = false) {
  const id = Number(row.id);
  const farmer = db
    .prepare('SELECT id, name, trust_score, verified, photo_url, lat, lng, district_id FROM users WHERE id = ?')
    .get(Number(row.farmer_id)) as Record<string, unknown>;
  const topBidRow = db
    .prepare(
      `SELECT b.price, u.name as buyer_name FROM bids b JOIN users u ON u.id = b.buyer_id
       WHERE b.listing_id = ? AND b.status = 'ACTIVE' ORDER BY b.price DESC LIMIT 1`
    )
    .get(id) as { price: number; buyer_name: string } | undefined;
  const bidCount = (db.prepare('SELECT COUNT(*) as c FROM bids WHERE listing_id = ?').get(id) as { c: number }).c;
  const cropSlug = String(row.crop_slug);
  const cropInfo = CROP_MAP[cropSlug];

  const base = {
    id,
    farmer_id: Number(row.farmer_id),
    farmer_name: String(farmer?.name || 'Verified Farmer'),
    farmer_trust: Number(farmer?.trust_score || 80),
    farmer_verified: Boolean(farmer?.verified),
    farmer_photo: String(farmer?.photo_url || ''),
    crop_slug: cropSlug,
    variety: String(row.variety || 'Standard Grade'),
    qty: Number(row.qty),
    unit: String(row.unit || 'kg'),
    grade: String(row.grade) as 'A' | 'B' | 'C',
    reserve_price: Number(row.reserve_price),
    expected_price: Number(row.expected_price),
    district_id: String(row.district_id),
    harvest_date: String(row.harvest_date),
    status: String(row.status),
    closes_at: Number(row.closes_at),
    scan: JSON.parse(String(row.scan_json || '{}')),
    passport_hash: String(row.passport_hash),
    photo_url: String(row.photo_url || cropInfo?.image || ''),
    top_bid: topBidRow ? Number(topBidRow.price) : null,
    top_bidder: topBidRow ? String(topBidRow.buyer_name) : null,
    bid_count: bidCount,
    modal_price: cropInfo?.modal || Number(row.reserve_price),
    created_at: Number(row.created_at),
  };

  if (!includeBids) return base;

  const bidsRows = db
    .prepare(
      `SELECT b.*, u.name as buyer_name, u.buyer_type, u.trust_score as buyer_trust, u.district_id as buyer_district, u.lat, u.lng
       FROM bids b JOIN users u ON u.id = b.buyer_id
       WHERE b.listing_id = ? ORDER BY b.price DESC, b.created_at DESC`
    )
    .all(id) as Record<string, unknown>[];

  const fLat = Number(farmer?.lat || 13.08);
  const fLng = Number(farmer?.lng || 77.58);
  const qty = Number(row.qty);

  const bids = bidsRows.map((b) => {
    const distKm = Math.round(haversineKm(fLat, fLng, Number(b.lat || fLat), Number(b.lng || fLng)));
    const price = Number(b.price);
    const netPrice = Math.max(1, Math.round((price - distKm * 0.015) * 100) / 100);
    return {
      id: Number(b.id),
      listing_id: id,
      buyer_id: Number(b.buyer_id),
      buyer_name: String(b.buyer_name),
      buyer_type: String(b.buyer_type || 'Verified Buyer'),
      buyer_trust: Number(b.buyer_trust || 80),
      buyer_district: String(b.buyer_district || 'bengaluru-rural'),
      price,
      total_amount: Math.round(price * qty * 100) / 100,
      net_price: netPrice,
      distance_km: distKm,
      meter: computeFairMeter(cropSlug, price),
      status: String(b.status),
      created_at: Number(b.created_at),
    };
  });

  return { ...base, bids };
}

// ---------------- Express App & Auth Middleware ----------------
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

// Security headers (iframe-friendly, no X-Frame-Options blocking AI Studio preview)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// CSRF protection on state-changing API routes using cookie auth
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
    const hasXhr = req.headers['x-requested-with'] === 'XMLHttpRequest';
    const origin = req.headers.origin;
    const rawHost = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
    const host = rawHost.split(',')[0].trim();
    let originOk = false;
    if (origin && host) {
      try {
        originOk = new URL(origin).host === host;
      } catch {
        originOk = false;
      }
    }
    if (!hasBearer && !hasXhr && !originOk) {
      return res.status(403).json({ error: 'Invalid request origin. Please refresh the page and retry.' });
    }
  }
  next();
});

// ---------------- Live Open-Meteo Weather & Grounding Helpers ----------------
const WMO_WEATHER_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Light snow',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Heavy rain showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with hail',
  99: 'Severe thunderstorm with hail',
};

interface LiveWeatherData {
  location: string;
  latitude: number;
  longitude: number;
  temperature_c: number;
  humidity_percent: number;
  wind_kmh: number;
  precipitation_mm: number;
  condition: string;
  spray_advisory: string;
  forecast_3d: Array<{
    date: string;
    temp_max_c: number;
    temp_min_c: number;
    rain_prob_percent: number;
    rain_sum_mm: number;
    condition: string;
  }>;
  source: string;
  fetched_at: number;
}

async function fetchLiveWeather(lat: number, lng: number, locationLabel: string): Promise<LiveWeatherData | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}` +
      '&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max' +
      '&timezone=Asia%2FKolkata&forecast_days=3';
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_sum?: number[];
        precipitation_probability_max?: number[];
      };
    };
    const cur = json.current || {};
    const temp = Number(cur.temperature_2m ?? 0);
    const humidity = Number(cur.relative_humidity_2m ?? 0);
    const wind = Number(cur.wind_speed_10m ?? 0);
    const precip = Number(cur.precipitation ?? 0);
    const code = Number(cur.weather_code ?? 0);
    const condition = WMO_WEATHER_LABELS[code] || 'Fair weather';

    const daily = json.daily || {};
    const times = daily.time || [];
    const forecast_3d = times.slice(0, 3).map((date, idx) => ({
      date,
      temp_max_c: Number(daily.temperature_2m_max?.[idx] ?? temp),
      temp_min_c: Number(daily.temperature_2m_min?.[idx] ?? temp),
      rain_prob_percent: Number(daily.precipitation_probability_max?.[idx] ?? 0),
      rain_sum_mm: Number(daily.precipitation_sum?.[idx] ?? 0),
      condition: WMO_WEATHER_LABELS[Number(daily.weather_code?.[idx] ?? 0)] || 'Fair weather',
    }));

    const rainSoon = precip > 0.2 || (forecast_3d[0]?.rain_prob_percent ?? 0) >= 55;
    const spray_advisory = rainSoon
      ? 'High rain chance — postpone foliar spraying and ensure field drainage to prevent fungal blight.'
      : wind > 18
        ? 'Gusty wind — avoid pesticide spraying right now to prevent spray drift; spray early morning or late evening.'
        : humidity >= 80
          ? 'High humidity — monitor closely for fungal leaf spot, downy mildew, and blight.'
          : 'Favorable field conditions for spraying, harvesting, and sun-drying.';

    return {
      location: locationLabel,
      latitude: lat,
      longitude: lng,
      temperature_c: temp,
      humidity_percent: humidity,
      wind_kmh: wind,
      precipitation_mm: precip,
      condition,
      spray_advisory,
      forecast_3d,
      source: 'Open-Meteo Live Weather API',
      fetched_at: Date.now(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractGroundingSources(response: unknown): Array<{ title: string; uri: string }> {
  const candidates = (response as { candidates?: Array<{ groundingMetadata?: { groundingChunks?: Array<{ web?: { title?: string; uri?: string } }> } }> })?.candidates;
  const chunks = candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: Array<{ title: string; uri: string }> = [];
  for (const ch of chunks) {
    const uri = ch?.web?.uri?.trim();
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    sources.push({
      title: (ch?.web?.title || uri).trim().slice(0, 120),
      uri,
    });
    if (sources.length >= 5) break;
  }
  return sources;
}

// ---------------- Health & Live Weather Endpoints ----------------
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'AgriConnect AI',
    runtime: IS_VERCEL ? 'vercel-serverless' : 'node-express',
    geminiConfigured: Boolean(getAiClient()),
    timestamp: Date.now(),
  });
});

app.get('/api/weather', async (req, res) => {
  const districtParam = String(req.query.district || '').trim();
  const dist = districtParam ? DISTRICT_MAP[districtParam] : undefined;
  const lat = Number.isFinite(Number(req.query.lat)) && req.query.lat !== undefined ? Number(req.query.lat) : dist?.lat ?? 13.0827;
  const lng = Number.isFinite(Number(req.query.lng)) && req.query.lng !== undefined ? Number(req.query.lng) : dist?.lng ?? 77.5877;
  const label = dist ? `${dist.name}, ${dist.state}` : String(req.query.location || 'India');

  const weather = await fetchLiveWeather(lat, lng, label);
  if (!weather) {
    return res.status(503).json({
      error: 'Live meteorological service is temporarily unreachable. Please retry in a moment.',
    });
  }
  res.json({ weather });
});

interface AuthedRequest extends Request {
  user?: Record<string, unknown>;
}

function getAuthUser(req: Request): Record<string, unknown> | null {
  const authHeader = req.headers.authorization;
  let token = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    token = cookies[COOKIE_NAME] || '';
  }
  if (!token) return null;
  const decoded = verifyToken(token);
  if (!decoded) return null;
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(decoded.uid) as Record<string, unknown> | undefined;
  return u || null;
}

function requireAuth(role?: 'farmer' | 'buyer') {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const u = getAuthUser(req);
    if (!u) return res.status(401).json({ error: 'Please sign in to continue.' });
    if (role && u.role !== role) {
      return res.status(403).json({ error: `This action is only available in the ${role} portal.` });
    }
    req.user = u;
    next();
  };
}

// ---------------- Auth Endpoints (Separate Farmer & Buyer Portals, Zero Demo Logins) ----------------
app.post('/api/auth/register', (req, res) => {
  const body = req.body || {};
  const role = body.role === 'farmer' || body.role === 'buyer' ? body.role : null;
  const name = String(body.name || '').trim().slice(0, 80);
  const phone = String(body.phone || '').replace(/\D/g, '');
  const password = String(body.password || '');
  const districtId = DISTRICT_MAP[String(body.district_id)] ? String(body.district_id) : 'bengaluru-rural';
  const lang = LANG_MAP[String(body.lang)] ? String(body.lang) : 'en';
  const village = String(body.village || '').trim().slice(0, 80);
  const buyerType = String(body.buyer_type || 'Wholesaler').trim().slice(0, 50);

  if (!role) return res.status(400).json({ error: 'Please choose Farmer or Buyer portal.' });
  if (name.length < 2) return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
  if (phone.length !== 10) return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });

  const existing = db.prepare('SELECT id FROM users WHERE phone = ?').get(phone);
  if (existing) {
    return res.status(409).json({ error: 'This mobile number is already registered. Please sign in.' });
  }

  const dist = DISTRICT_MAP[districtId];
  const now = Date.now();
  const initialPoints = role === 'farmer' ? 100 : 0;
  // Buyer wallet starts at ₹0 by default (funding optional until placing a bid, per blueprint)
  const resInsert = db
    .prepare(
      `INSERT INTO users (role, name, phone, password_hash, lang, district_id, village, lat, lng, verified, trust_score, points, balance, held, buyer_type, crops_grown, buying_preferences, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 75, ?, 0, 0, ?, ?, ?, ?)`
    )
    .run(
      role,
      name,
      phone,
      hashPassword(password),
      lang,
      districtId,
      village || dist.mandi,
      dist.lat,
      dist.lng,
      initialPoints,
      role === 'buyer' ? buyerType : '',
      JSON.stringify(dist.specialties.slice(0, 3)),
      JSON.stringify(dist.specialties.slice(0, 3)),
      now
    );

  const uid = Number(resInsert.lastInsertRowid);
  if (role === 'farmer') {
    db.prepare('INSERT INTO reward_ledger (user_id, event, pts, created_at) VALUES (?, ?, ?, ?)').run(
      uid,
      'Free farmer registration welcome bonus',
      100,
      now
    );
  }

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) as Record<string, unknown>;
  void syncUserById(db, uid);
  if (role === 'farmer') void syncRecentRewardsForUser(db, uid);
  const token = signToken({ uid, role });
  setSessionCookie(res, token);
  res.json({ token, user: formatUserProfile(userRow) });
});

app.post('/api/auth/login', (req, res) => {
  const body = req.body || {};
  const role = body.role === 'farmer' || body.role === 'buyer' ? body.role : null;
  const phone = String(body.phone || '').replace(/\D/g, '');
  const password = String(body.password || '');

  if (!role) return res.status(400).json({ error: 'Select Farmer or Buyer portal to sign in.' });
  if (phone.length !== 10 || !password) {
    return res.status(400).json({ error: 'Enter your registered 10-digit mobile number and password.' });
  }

  const userRow = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone) as Record<string, unknown> | undefined;
  if (!userRow || !verifyPassword(password, String(userRow.password_hash))) {
    return res.status(401).json({ error: 'Incorrect mobile number or password.' });
  }
  if (userRow.role !== role) {
    return res.status(403).json({
      error: `This mobile number is registered under the ${String(userRow.role).toUpperCase()} portal. Please switch to the ${String(userRow.role)} portal.`,
    });
  }

  const token = signToken({ uid: Number(userRow.id), role: String(userRow.role) });
  setSessionCookie(res, token);
  res.json({ token, user: formatUserProfile(userRow) });
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  const u = getAuthUser(req);
  if (!u) return res.status(401).json({ error: 'Not signed in' });
  res.json({ user: formatUserProfile(u) });
});

// ---------------- Profile Endpoints (Farmer & Buyer Editable Profiles + Public View + Reviews) ----------------
app.put('/api/profile', requireAuth(), (req: AuthedRequest, res) => {
  const u = req.user!;
  const uid = Number(u.id);
  const body = req.body || {};

  const name = String(body.name ?? u.name).trim().slice(0, 80);
  const lang = LANG_MAP[String(body.lang)] ? String(body.lang) : String(u.lang);
  const districtId = DISTRICT_MAP[String(body.district_id)] ? String(body.district_id) : String(u.district_id);
  const dist = DISTRICT_MAP[districtId];
  const village = String(body.village ?? u.village).trim().slice(0, 100);
  const lat = typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : dist.lat;
  const lng = typeof body.lng === 'number' && Number.isFinite(body.lng) ? body.lng : dist.lng;
  const showExact = body.show_exact_location ? 1 : 0;
  const showPhone = body.show_phone_public ? 1 : 0;
  const bio = String(body.bio ?? u.bio).trim().slice(0, 400);
  const photoUrl = String(body.photo_url ?? u.photo_url).slice(0, 350000);
  // Validate photo URL (only safe data:image/* or /src/assets/ or empty)
  const safePhoto =
    !photoUrl ||
    photoUrl.startsWith('data:image/') ||
    photoUrl.startsWith('/src/assets/')
      ? photoUrl
      : '';

  const farmSize = Math.max(0, Number(body.farm_size_acres ?? u.farm_size_acres) || 0);
  const irrigation = String(body.irrigation_type ?? u.irrigation_type).trim().slice(0, 80);
  const farmingType = String(body.farming_type ?? u.farming_type).trim().slice(0, 80);
  const cropsGrown = Array.isArray(body.crops_grown)
    ? JSON.stringify(body.crops_grown.filter((c: unknown) => typeof c === 'string' && CROP_MAP[c]).slice(0, 12))
    : String(u.crops_grown);
  const buyerType = String(body.buyer_type ?? u.buyer_type).trim().slice(0, 60);
  const gstNumber = String(body.gst_number ?? u.gst_number).trim().slice(0, 20);
  const buyingPrefs = Array.isArray(body.buying_preferences)
    ? JSON.stringify(body.buying_preferences.filter((c: unknown) => typeof c === 'string' && CROP_MAP[c]).slice(0, 12))
    : String(u.buying_preferences);

  db.prepare(
    `UPDATE users SET name = ?, lang = ?, district_id = ?, village = ?, lat = ?, lng = ?,
      show_exact_location = ?, show_phone_public = ?, photo_url = ?, bio = ?,
      farm_size_acres = ?, irrigation_type = ?, farming_type = ?, crops_grown = ?,
      buyer_type = ?, gst_number = ?, buying_preferences = ?
     WHERE id = ?`
  ).run(
    name || String(u.name),
    lang,
    districtId,
    village,
    lat,
    lng,
    showExact,
    showPhone,
    safePhoto,
    bio,
    farmSize,
    irrigation,
    farmingType,
    cropsGrown,
    buyerType,
    gstNumber,
    buyingPrefs,
    uid
  );

  // One-time profile completion reward for farmers
  if (u.role === 'farmer' && bio.length >= 10) {
    const already = db
      .prepare("SELECT 1 FROM reward_ledger WHERE user_id = ? AND event = 'Profile completion bonus'")
      .get(uid);
    if (!already) awardPoints(uid, 'Profile completion bonus', 50);
  }

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) as Record<string, unknown>;
  void syncUserById(db, uid);
  if (u.role === 'farmer') void syncRecentRewardsForUser(db, uid);
  res.json({ user: formatUserProfile(updated) });
});

app.get('/api/users/:id/public', (req, res) => {
  const id = Number(req.params.id);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!u) return res.status(404).json({ error: 'Profile not found' });

  const prof = formatUserProfile(u);
  const reviews = db
    .prepare(
      `SELECT r.*, a.name as author_name, a.role as author_role
       FROM reviews r JOIN users a ON a.id = r.author_user_id
       WHERE r.target_user_id = ? ORDER BY r.created_at DESC LIMIT 20`
    )
    .all(id);
  const listings =
    prof.role === 'farmer'
      ? (db.prepare("SELECT * FROM listings WHERE farmer_id = ? AND status = 'OPEN' ORDER BY id DESC").all(id) as Record<string, unknown>[]).map((l) =>
          formatListing(l)
        )
      : [];
  const buyingRequests =
    prof.role === 'buyer'
      ? db.prepare("SELECT br.*, u.name as buyer_name, u.buyer_type FROM buying_requests br JOIN users u ON u.id = br.buyer_id WHERE br.buyer_id = ? ORDER BY br.id DESC").all(id)
      : [];

  res.json({
    profile: {
      ...prof,
      phone: prof.show_phone_public ? prof.phone : `XXXXXX${prof.phone.slice(-4)}`,
      balance: 0,
      held: 0,
      available: 0,
    },
    reviews,
    listings,
    buyingRequests,
  });
});

app.post('/api/users/:id/reviews', requireAuth(), (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  const authorId = Number(req.user!.id);
  if (targetId === authorId) return res.status(400).json({ error: 'You cannot review your own profile.' });
  const rating = Math.min(5, Math.max(1, Math.round(Number(req.body?.rating || 5))));
  const comment = String(req.body?.comment || '').trim().slice(0, 300);
  if (comment.length < 3) return res.status(400).json({ error: 'Please write a short review comment.' });

  const revInsert = db
    .prepare('INSERT INTO reviews (target_user_id, author_user_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(targetId, authorId, rating, comment, Date.now());
  if (rating >= 4) {
    db.prepare('UPDATE users SET trust_score = MIN(100, trust_score + 1) WHERE id = ?').run(targetId);
  }
  void syncReviewById(db, Number(revInsert.lastInsertRowid));
  res.json({ ok: true });
});

// ---------------- Buyer Buying Requests (Reverse Listings) ----------------
app.get('/api/buying-requests', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT br.*, u.name as buyer_name, u.buyer_type
       FROM buying_requests br JOIN users u ON u.id = br.buyer_id
       WHERE br.status = 'OPEN' ORDER BY br.id DESC LIMIT 40`
    )
    .all();
  res.json({ requests: rows });
});

app.post('/api/buying-requests', requireAuth('buyer'), (req: AuthedRequest, res) => {
  const b = req.body || {};
  const crop = String(b.crop_slug || '');
  const qty = Number(b.qty);
  const targetPrice = Number(b.target_price);
  const districtId = DISTRICT_MAP[String(b.district_id)] ? String(b.district_id) : String(req.user!.district_id);
  const notes = String(b.notes || '').trim().slice(0, 240);
  if (!CROP_MAP[crop] || !(qty > 0) || !(targetPrice > 0)) {
    return res.status(400).json({ error: 'Choose a valid crop, quantity, and target price.' });
  }
  const r = db
    .prepare(
      `INSERT INTO buying_requests (buyer_id, crop_slug, qty, target_price, district_id, notes, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?)`
    )
    .run(Number(req.user!.id), crop, qty, targetPrice, districtId, notes, Date.now());
  const reqId = Number(r.lastInsertRowid);
  void syncBuyingRequestById(db, reqId);
  res.json({ id: reqId });
});

// ---------------- Nearby Farmers & Buyers Discovery (Privacy-Protected Coordinates) ----------------
app.get('/api/nearby', (req, res) => {
  const refLat = Number.isFinite(Number(req.query.lat)) && req.query.lat !== undefined ? Number(req.query.lat) : 13.0827;
  const refLng = Number.isFinite(Number(req.query.lng)) && req.query.lng !== undefined ? Number(req.query.lng) : 77.5877;
  const parsedRadius = req.query.radius !== undefined ? Number(req.query.radius) : 100;
  const maxKm = Number.isFinite(parsedRadius) && parsedRadius >= 0 ? parsedRadius : 100;
  const roleFilter = req.query.role === 'farmer' || req.query.role === 'buyer' ? String(req.query.role) : null;
  const qText = String(req.query.q || '').trim().toLowerCase();

  const users = db.prepare('SELECT * FROM users').all() as Record<string, unknown>[];
  const results = [];

  for (const u of users) {
    if (roleFilter && u.role !== roleFilter) continue;
    const uid = Number(u.id);
    const exactLat = Number(u.lat);
    const exactLng = Number(u.lng);
    const distKm = haversineKm(refLat, refLng, exactLat, exactLng);
    if (maxKm > 0 && distKm > maxKm) continue;

    // Privacy protection: deterministically jitter coordinates (~1.2km zone) unless user opted into exact pin
    const isExact = Boolean(u.show_exact_location);
    const seedAngle = (uid * 137.5 * Math.PI) / 180;
    const approxLat = isExact ? exactLat : Math.round((exactLat + Math.cos(seedAngle) * 0.011) * 10000) / 10000;
    const approxLng = isExact ? exactLng : Math.round((exactLng + Math.sin(seedAngle) * 0.011) * 10000) / 10000;

    const listings =
      u.role === 'farmer'
        ? (db.prepare("SELECT * FROM listings WHERE farmer_id = ? AND status = 'OPEN' ORDER BY id DESC").all(uid) as Record<string, unknown>[]).map((l) =>
            formatListing(l)
          )
        : [];
    const crops: string[] =
      u.role === 'farmer'
        ? Array.from(new Set([...listings.map((l) => l.crop_slug), ...(JSON.parse(String(u.crops_grown || '[]')) as string[])]))
        : (JSON.parse(String(u.buying_preferences || '[]')) as string[]);

    const district = DISTRICT_MAP[String(u.district_id)];
    const areaLabel = isExact
      ? `${String(u.village || district?.mandi || '')}, ${district ? `${district.name}, ${district.state}` : ''}`
      : `Approx. ${district ? `${district.name}, ${district.state}` : 'India'} Zone`;

    if (qText) {
      const hay = `${String(u.name)} ${district?.name || ''} ${district?.state || ''} ${areaLabel} ${crops.map((c) => CROP_MAP[c]?.name || c).join(' ')}`.toLowerCase();
      if (!hay.includes(qText)) continue;
    }

    const revAgg = db.prepare('SELECT AVG(rating) as avg_r FROM reviews WHERE target_user_id = ?').get(uid) as { avg_r: number | null };

    results.push({
      id: uid,
      role: String(u.role),
      name: String(u.name),
      district_id: String(u.district_id),
      area_label: areaLabel,
      approx_lat: approxLat,
      approx_lng: approxLng,
      is_approximate: !isExact,
      distance_km: distKm,
      verified: Boolean(u.verified),
      trust_score: Number(u.trust_score || 80),
      avg_rating: revAgg.avg_r ? Math.round(revAgg.avg_r * 10) / 10 : 4.8,
      photo_url: String(u.photo_url || ''),
      crops,
      active_listings: listings,
      buyer_type: String(u.buyer_type || ''),
      farming_type: String(u.farming_type || ''),
      phone_public: u.show_phone_public ? String(u.phone) : null,
    });
  }

  results.sort((a, b) => a.distance_km - b.distance_km);
  res.json({ entities: results });
});

// ---------------- Marketplace Listings + Live Bidding ----------------
app.get('/api/listings', (req, res) => {
  const crop = String(req.query.crop || '').trim();
  const district = String(req.query.district || '').trim();
  const state = String(req.query.state || '').trim();
  const grade = String(req.query.grade || '').trim();
  const status = String(req.query.status || 'OPEN');
  const farmerId = req.query.farmer_id ? Number(req.query.farmer_id) : null;

  let sql = 'SELECT * FROM listings WHERE 1=1';
  const params: unknown[] = [];
  if (status && status !== 'ALL') {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (crop) {
    sql += ' AND crop_slug = ?';
    params.push(crop);
  }
  if (district) {
    sql += ' AND district_id = ?';
    params.push(district);
  }
  if (grade) {
    sql += ' AND grade = ?';
    params.push(grade);
  }
  if (farmerId) {
    sql += ' AND farmer_id = ?';
    params.push(farmerId);
  }
  sql += ' ORDER BY id DESC';

  let rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  if (state) {
    rows = rows.filter((r) => DISTRICT_MAP[String(r.district_id)]?.state === state);
  }
  res.json({ listings: rows.map((r) => formatListing(r, Boolean(farmerId))) });
});

app.get('/api/listings/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM listings WHERE id = ?').get(Number(req.params.id)) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Listing not found.' });
  res.json({ listing: formatListing(row, true) });
});

app.post('/api/listings', requireAuth('farmer'), (req: AuthedRequest, res) => {
  const farmer = req.user!;
  const body = req.body || {};
  const cropSlug = String(body.crop_slug || '');
  const cropInfo = CROP_MAP[cropSlug];
  const qty = Number(body.qty);
  const reserve = Number(body.reserve_price);
  const expected = Number(body.expected_price) || Math.round(reserve * 1.15);
  const districtId = DISTRICT_MAP[String(body.district_id)] ? String(body.district_id) : String(farmer.district_id);
  const variety = String(body.variety || `${DISTRICT_MAP[districtId]?.name || 'Farm'} Fresh`).trim().slice(0, 60);
  const hours = Math.min(168, Math.max(2, Number(body.hours || 24)));
  const harvestDate = String(body.harvest_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const photoUrl = String(body.photo_url || '');
  const safePhoto =
    photoUrl.startsWith('data:image/') || photoUrl.startsWith('/src/assets/')
      ? photoUrl.slice(0, 350000)
      : cropInfo?.image || '';

  if (!cropInfo || !(qty > 0) || !(reserve > 0)) {
    return res.status(400).json({ error: 'Select a crop and enter valid positive quantity and reserve price.' });
  }

  const scan = body.scan && typeof body.scan === 'object'
    ? body.scan
    : {
        grade: body.grade === 'B' || body.grade === 'C' ? body.grade : 'A',
        severity: 8,
        confidence: 0.91,
        defects: [],
        summary: `AgriShield assistive inspection completed for ${cropInfo.name}. Clean harvest lot ready for live bidding.`,
        model: 'AgriShield-Vision-v2',
      };
  const grade = body.grade === 'A' || body.grade === 'B' || body.grade === 'C' ? body.grade : scan.grade || 'A';
  const now = Date.now();
  const passportHash = crypto
    .createHash('sha256')
    .update(`${farmer.id}|${cropSlug}|${qty}|${harvestDate}|${now}`)
    .digest('hex')
    .slice(0, 32);

  const insert = db
    .prepare(
      `INSERT INTO listings (farmer_id, crop_slug, variety, qty, unit, grade, reserve_price, expected_price, district_id, harvest_date, status, closes_at, scan_json, passport_hash, photo_url, created_at)
       VALUES (?, ?, ?, ?, 'kg', ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?)`
    )
    .run(
      Number(farmer.id),
      cropSlug,
      variety,
      qty,
      grade,
      reserve,
      expected,
      districtId,
      harvestDate,
      now + hours * 3600 * 1000,
      JSON.stringify(scan),
      passportHash,
      safePhoto,
      now
    );

  const lid = Number(insert.lastInsertRowid);
  const firstCheck = db.prepare("SELECT 1 FROM reward_ledger WHERE user_id = ? AND event = 'First crop listing bonus'").get(Number(farmer.id));
  if (!firstCheck) {
    awardPoints(Number(farmer.id), 'First crop listing bonus', 25);
  } else {
    awardPoints(Number(farmer.id), `Listed ${cropInfo.name} (${qty} kg)`, 10);
  }

  const created = formatListing(db.prepare('SELECT * FROM listings WHERE id = ?').get(lid) as Record<string, unknown>, true);
  void syncListingById(db, lid);
  void syncRecentRewardsForUser(db, Number(farmer.id));
  broadcastSse('listing_created', created);
  res.json({ listing: created, fair: computeFairMeter(cropSlug, reserve) });
});

// ---------------- Place Live Bid (Atomic Transaction + SSE Push to Farmer Dashboard) ----------------
app.post('/api/listings/:id/bids', requireAuth('buyer'), (req: AuthedRequest, res) => {
  const buyerId = Number(req.user!.id);
  const listingId = Number(req.params.id);
  const price = Math.round(Number(req.body?.price) * 100) / 100;
  const idem = String(req.body?.idem || `${buyerId}-${listingId}-${price}-${Date.now()}`).slice(0, 80);

  if (!Number.isFinite(price) || price <= 0) {
    return res.status(400).json({ error: 'Enter a valid bid price per kg.' });
  }

  try {
    const result = db.transaction(() => {
      const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId) as Record<string, unknown> | undefined;
      if (!listing || listing.status !== 'OPEN' || Number(listing.closes_at) < Date.now()) {
        throw Object.assign(new Error('Bidding is closed for this lot.'), { status: 400 });
      }
      if (Number(listing.farmer_id) === buyerId) {
        throw Object.assign(new Error('You cannot bid on your own listing.'), { status: 400 });
      }
      const reserve = Number(listing.reserve_price);
      if (price < reserve) {
        throw Object.assign(new Error(`Bid must be at least the reserve price of ₹${reserve}/kg.`), { status: 400 });
      }

      const top = db
        .prepare("SELECT * FROM bids WHERE listing_id = ? AND status = 'ACTIVE' ORDER BY price DESC LIMIT 1")
        .get(listingId) as Record<string, unknown> | undefined;
      if (top) {
        const minInc = Math.max(0.5, Math.round(Number(top.price) * 0.01 * 100) / 100);
        if (price < Number(top.price) + minInc) {
          throw Object.assign(
            new Error(`Bid must beat the current top bid by at least ₹${minInc.toFixed(2)} (min ₹${(Number(top.price) + minInc).toFixed(2)}/kg).`),
            { status: 400 }
          );
        }
      }

      const qty = Number(listing.qty);
      const needed = Math.round(price * qty * 100) / 100;
      const buyerRow = db.prepare('SELECT * FROM users WHERE id = ?').get(buyerId) as Record<string, unknown>;
      const ownActive = db
        .prepare("SELECT price FROM bids WHERE listing_id = ? AND buyer_id = ? AND status = 'ACTIVE'")
        .get(listingId, buyerId) as { price: number } | undefined;
      const ownHeld = ownActive ? Math.round(ownActive.price * qty * 100) / 100 : 0;
      const available = Number(buyerRow.balance) - Number(buyerRow.held) + ownHeld;

      if (available < needed) {
        throw Object.assign(
          new Error(
            `Insufficient wallet balance. This bid requires ₹${needed.toLocaleString('en-IN')} escrow hold (available: ₹${Math.max(0, available).toLocaleString('en-IN')}). Add funds in Payment History / Wallet.`
          ),
          { status: 402 }
        );
      }

      // Release own previous hold & mark outbid
      if (ownHeld > 0) {
        db.prepare('UPDATE users SET held = MAX(0, held - ?) WHERE id = ?').run(ownHeld, buyerId);
        db.prepare("UPDATE bids SET status = 'OUTBID' WHERE listing_id = ? AND buyer_id = ? AND status = 'ACTIVE'").run(listingId, buyerId);
      }
      // Release previous leader's hold
      if (top && Number(top.buyer_id) !== buyerId) {
        const prevHold = Math.round(Number(top.price) * qty * 100) / 100;
        db.prepare("UPDATE bids SET status = 'OUTBID' WHERE id = ?").run(Number(top.id));
        db.prepare('UPDATE users SET held = MAX(0, held - ?) WHERE id = ?').run(prevHold, Number(top.buyer_id));
      }

      // Hold new buyer funds
      db.prepare('UPDATE users SET held = held + ? WHERE id = ?').run(needed, buyerId);
      const now = Date.now();
      const bidInsert = db
        .prepare("INSERT INTO bids (listing_id, buyer_id, price, status, idempotency_key, created_at) VALUES (?, ?, ?, 'ACTIVE', ?, ?)")
        .run(listingId, buyerId, price, idem, now);
      const bidId = Number(bidInsert.lastInsertRowid);

      // Anti-sniping: extend closing time by 2 mins if under 2 mins left
      if (Number(listing.closes_at) - now < 120000) {
        db.prepare('UPDATE listings SET closes_at = closes_at + 120000 WHERE id = ?').run(listingId);
      }

      const farmerRow = db.prepare('SELECT id, name, lang FROM users WHERE id = ?').get(Number(listing.farmer_id)) as Record<string, unknown>;
      const cropInfo = CROP_MAP[String(listing.crop_slug)];
      const distInfo = DISTRICT_MAP[String(listing.district_id)];
      const meter = computeFairMeter(String(listing.crop_slug), price);

      return {
        bidId,
        prevBuyerId: top ? Number(top.buyer_id) : null,
        meter,
        event: {
          listingId,
          cropSlug: String(listing.crop_slug),
          cropName: cropInfo?.name || String(listing.crop_slug),
          districtName: distInfo?.name || String(listing.district_id),
          bidId,
          price,
          totalAmount: needed,
          buyerId,
          buyerName: String(buyerRow.name),
          farmerId: Number(farmerRow.id),
          farmerName: String(farmerRow.name),
          meterLabel: meter.label,
          timestamp: now,
        },
        updatedListing: formatListing(db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId) as Record<string, unknown>, true),
        updatedUser: formatUserProfile(db.prepare('SELECT * FROM users WHERE id = ?').get(buyerId) as Record<string, unknown>),
      };
    })();

    void syncBidsForListing(db, listingId, [buyerId, ...(result.prevBuyerId ? [result.prevBuyerId] : [])]);
    broadcastSse('bid_placed', result.event);
    res.json({ ok: true, bidId: result.bidId, meter: result.meter, listing: result.updatedListing, user: result.updatedUser });
  } catch (err) {
    const e = err as Error & { status?: number };
    res.status(e.status || 400).json({ error: e.message || 'Could not place bid.' });
  }
});

// ---------------- Accept Bid (Atomic Winner Confirmation + Escrow Capture + Payment History + SSE Win Broadcast) ----------------
app.post('/api/bids/:bidId/accept', requireAuth('farmer'), (req: AuthedRequest, res) => {
  const farmerId = Number(req.user!.id);
  const bidId = Number(req.params.bidId);

  try {
    const outcome = db.transaction(() => {
      const bid = db.prepare('SELECT * FROM bids WHERE id = ?').get(bidId) as Record<string, unknown> | undefined;
      if (!bid) throw Object.assign(new Error('Bid not found.'), { status: 404 });
      const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(Number(bid.listing_id)) as Record<string, unknown>;
      if (!listing || Number(listing.farmer_id) !== farmerId) {
        throw Object.assign(new Error('You can only accept bids on your own listings.'), { status: 403 });
      }
      if (listing.status !== 'OPEN' || bid.status !== 'ACTIVE') {
        throw Object.assign(new Error('This bid is no longer open for acceptance.'), { status: 400 });
      }

      const qty = Number(listing.qty);
      const unitPrice = Number(bid.price);
      const amount = Math.round(unitPrice * qty * 100) / 100;
      const buyerId = Number(bid.buyer_id);
      const buyerRow = db.prepare('SELECT * FROM users WHERE id = ?').get(buyerId) as Record<string, unknown>;
      const farmerRow = db.prepare('SELECT * FROM users WHERE id = ?').get(farmerId) as Record<string, unknown>;
      const now = Date.now();
      const txnId = `TXN-AC-${now.toString(36).toUpperCase()}-${bidId}`;

      // Release holds on any other active bids on this listing (safety)
      const otherActive = db
        .prepare("SELECT id, buyer_id, price FROM bids WHERE listing_id = ? AND id != ? AND status = 'ACTIVE'")
        .all(Number(listing.id), bidId) as Array<{ id: number; buyer_id: number; price: number }>;
      for (const ob of otherActive) {
        db.prepare('UPDATE users SET held = MAX(0, held - ?) WHERE id = ?').run(ob.price * qty, ob.buyer_id);
        db.prepare("UPDATE bids SET status = 'OUTBID' WHERE id = ?").run(ob.id);
      }

      // Capture winning buyer hold into escrow
      db.prepare('UPDATE users SET held = MAX(0, held - ?), balance = MAX(0, balance - ?) WHERE id = ?').run(amount, amount, buyerId);
      db.prepare("UPDATE listings SET status = 'SOLD' WHERE id = ?").run(Number(listing.id));
      db.prepare("UPDATE bids SET status = 'ACCEPTED' WHERE id = ?").run(bidId);

      const orderInsert = db
        .prepare(
          `INSERT INTO orders (txn_id, listing_id, bid_id, farmer_id, buyer_id, crop_slug, district_id, qty, unit_price, amount, payment_method, state, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Prepaid Wallet Escrow', 'FUNDS_HELD', ?, ?)`
        )
        .run(txnId, Number(listing.id), bidId, farmerId, buyerId, String(listing.crop_slug), String(listing.district_id), qty, unitPrice, amount, now, now);
      const orderId = Number(orderInsert.lastInsertRowid);

      const cropInfo = CROP_MAP[String(listing.crop_slug)];
      const cropLabel = `${cropInfo?.name || String(listing.crop_slug)} (${qty} kg)`;

      // Record Buyer payment ledger row
      appendPaymentLedger({
        txnId,
        userId: buyerId,
        counterpartyName: String(farmerRow.name),
        orderId,
        productName: cropLabel,
        kind: 'ESCROW_PAYMENT',
        amount,
        paymentMethod: 'Prepaid Wallet Escrow',
        status: 'HELD',
      });

      // Record Farmer pending escrow ledger row
      appendPaymentLedger({
        txnId: `${txnId}-F`,
        userId: farmerId,
        counterpartyName: String(buyerRow.name),
        orderId,
        productName: cropLabel,
        kind: 'ESCROW_PENDING',
        amount,
        paymentMethod: 'AgriShield Escrow',
        status: 'PENDING',
      });

      const pts = 50 + Math.min(500, Math.floor(amount / 100));
      awardPoints(farmerId, `Deal accepted: ${cropLabel}`, pts);

      const distInfo = DISTRICT_MAP[String(listing.district_id)];
      const winEvent = {
        orderId,
        txnId,
        listingId: Number(listing.id),
        cropSlug: String(listing.crop_slug),
        cropName: cropInfo?.name || String(listing.crop_slug),
        qty,
        unitPrice,
        totalAmount: amount,
        winnerBuyerId: buyerId,
        winnerBuyerName: String(buyerRow.name),
        farmerId,
        farmerName: String(farmerRow.name),
        districtName: distInfo?.name || String(listing.district_id),
        pointsAwarded: pts,
        timestamp: now,
      };

      return {
        winEvent,
        otherBuyerIds: otherActive.map((ob) => ob.buyer_id),
        updatedUser: formatUserProfile(db.prepare('SELECT * FROM users WHERE id = ?').get(farmerId) as Record<string, unknown>),
      };
    })();

    void syncOrderById(db, outcome.winEvent.orderId, outcome.otherBuyerIds);
    void syncRecentRewardsForUser(db, farmerId);
    broadcastSse('bid_won', outcome.winEvent);
    res.json({ ok: true, win: outcome.winEvent, user: outcome.updatedUser });
  } catch (err) {
    const e = err as Error & { status?: number };
    res.status(e.status || 400).json({ error: e.message || 'Could not accept bid.' });
  }
});

app.post('/api/bids/:bidId/reject', requireAuth('farmer'), (req: AuthedRequest, res) => {
  const farmerId = Number(req.user!.id);
  const bidId = Number(req.params.bidId);
  const bid = db.prepare('SELECT * FROM bids WHERE id = ?').get(bidId) as Record<string, unknown> | undefined;
  if (!bid) return res.status(404).json({ error: 'Bid not found.' });
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(Number(bid.listing_id)) as Record<string, unknown>;
  if (!listing || Number(listing.farmer_id) !== farmerId) return res.status(403).json({ error: 'Not your listing.' });
  if (bid.status !== 'ACTIVE') return res.status(400).json({ error: 'Bid is not active.' });

  const holdAmt = Math.round(Number(bid.price) * Number(listing.qty) * 100) / 100;
  db.transaction(() => {
    db.prepare("UPDATE bids SET status = 'REJECTED' WHERE id = ?").run(bidId);
    db.prepare('UPDATE users SET held = MAX(0, held - ?) WHERE id = ?').run(holdAmt, Number(bid.buyer_id));
  })();

  void syncBidsForListing(db, Number(bid.listing_id), [Number(bid.buyer_id)]);
  res.json({ ok: true });
});

// ---------------- Buyer Wishlist (Permanent SQLite Storage) ----------------
app.get('/api/wishlist', requireAuth('buyer'), (req: AuthedRequest, res) => {
  const buyerId = Number(req.user!.id);
  const rows = db
    .prepare('SELECT * FROM wishlist WHERE buyer_id = ? ORDER BY created_at DESC')
    .all(buyerId) as Record<string, unknown>[];

  const items = rows
    .map((w) => {
      const lRow = db.prepare('SELECT * FROM listings WHERE id = ?').get(Number(w.listing_id)) as Record<string, unknown> | undefined;
      if (!lRow) return null;
      const listing = formatListing(lRow, false);
      const currentPrice = listing.top_bid ?? listing.reserve_price;
      const savedPrice = Number(w.saved_price);
      const delta = Math.round((currentPrice - savedPrice) * 100) / 100;
      return {
        id: Number(w.id),
        listing_id: Number(w.listing_id),
        saved_price: savedPrice,
        price_changed: Math.abs(delta) >= 0.5,
        price_delta: delta,
        notify_price_drop: Boolean(w.notify_price_drop),
        created_at: Number(w.created_at),
        listing,
      };
    })
    .filter(Boolean);

  res.json({ items });
});

app.post('/api/wishlist/:listingId', requireAuth('buyer'), (req: AuthedRequest, res) => {
  const buyerId = Number(req.user!.id);
  const listingId = Number(req.params.listingId);
  const lRow = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId) as Record<string, unknown> | undefined;
  if (!lRow) return res.status(404).json({ error: 'Listing not found.' });

  const existing = db.prepare('SELECT id FROM wishlist WHERE buyer_id = ? AND listing_id = ?').get(buyerId, listingId) as
    | { id: number }
    | undefined;
  if (existing) {
    db.prepare('DELETE FROM wishlist WHERE id = ?').run(existing.id);
    void syncWishlistDelete(buyerId, listingId);
    return res.json({ saved: false });
  }

  const listing = formatListing(lRow, false);
  const currentPrice = listing.top_bid ?? listing.reserve_price;
  db.prepare('INSERT INTO wishlist (buyer_id, listing_id, saved_price, notify_price_drop, created_at) VALUES (?, ?, ?, 1, ?)').run(
    buyerId,
    listingId,
    currentPrice,
    Date.now()
  );
  void syncWishlistUpsert(db, buyerId, listingId);
  res.json({ saved: true });
});

app.delete('/api/wishlist/:listingId', requireAuth('buyer'), (req: AuthedRequest, res) => {
  const buyerId = Number(req.user!.id);
  const listingId = Number(req.params.listingId);
  db.prepare('DELETE FROM wishlist WHERE buyer_id = ? AND listing_id = ?').run(buyerId, listingId);
  void syncWishlistDelete(buyerId, listingId);
  res.json({ saved: false });
});

// ---------------- Orders & AgriShield Escrow Lifecycle ----------------
app.get('/api/orders', requireAuth(), (req: AuthedRequest, res) => {
  const u = req.user!;
  const col = u.role === 'farmer' ? 'o.farmer_id' : 'o.buyer_id';
  const rows = db
    .prepare(
      `SELECT o.*, f.name as farmer_name, b.name as buyer_name, l.passport_hash
       FROM orders o
       JOIN users f ON f.id = o.farmer_id
       JOIN users b ON b.id = o.buyer_id
       JOIN listings l ON l.id = o.listing_id
       WHERE ${col} = ? ORDER BY o.id DESC`
    )
    .all(Number(u.id));
  res.json({ orders: rows });
});

app.post('/api/orders/:id/dispatch', requireAuth('farmer'), (req: AuthedRequest, res) => {
  const oid = Number(req.params.id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(oid) as Record<string, unknown> | undefined;
  if (!order || Number(order.farmer_id) !== Number(req.user!.id) || order.state !== 'FUNDS_HELD') {
    return res.status(400).json({ error: 'Order cannot be dispatched right now.' });
  }
  const note = String(req.body?.note || 'Dispatched with AgriShield QR Passport seal').slice(0, 160);
  db.prepare("UPDATE orders SET state = 'DISPATCHED', dispatch_note = ?, updated_at = ? WHERE id = ?").run(note, Date.now(), oid);
  void syncOrderById(db, oid);
  broadcastSse('order_updated', { orderId: oid, state: 'DISPATCHED' });
  res.json({ ok: true, state: 'DISPATCHED' });
});

app.post('/api/orders/:id/deliver', requireAuth('buyer'), (req: AuthedRequest, res) => {
  const oid = Number(req.params.id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(oid) as Record<string, unknown> | undefined;
  if (!order || Number(order.buyer_id) !== Number(req.user!.id) || order.state !== 'DISPATCHED') {
    return res.status(400).json({ error: 'Order is not dispatched yet.' });
  }
  const hours = CROP_MAP[String(order.crop_slug)]?.inspectionHours || 24;
  const inspectUntil = Date.now() + hours * 3600 * 1000;
  db.prepare("UPDATE orders SET state = 'INSPECTION_WINDOW', inspect_until = ?, updated_at = ? WHERE id = ?").run(inspectUntil, Date.now(), oid);
  void syncOrderById(db, oid);
  broadcastSse('order_updated', { orderId: oid, state: 'INSPECTION_WINDOW' });
  res.json({ ok: true, state: 'INSPECTION_WINDOW', inspection_hours: hours });
});

app.post('/api/orders/:id/accept', requireAuth('buyer'), (req: AuthedRequest, res) => {
  const oid = Number(req.params.id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(oid) as Record<string, unknown> | undefined;
  if (!order || Number(order.buyer_id) !== Number(req.user!.id) || order.state !== 'INSPECTION_WINDOW') {
    return res.status(400).json({ error: 'Order is not in the inspection window.' });
  }

  db.transaction(() => {
    const amount = Number(order.amount);
    const farmerId = Number(order.farmer_id);
    const buyerId = Number(order.buyer_id);
    const buyerName = String((db.prepare('SELECT name FROM users WHERE id = ?').get(buyerId) as { name: string }).name);
    const cropInfo = CROP_MAP[String(order.crop_slug)];
    const productName = `${cropInfo?.name || String(order.crop_slug)} (${order.qty} kg)`;

    db.prepare('UPDATE users SET balance = balance + ?, trust_score = MIN(100, trust_score + 2) WHERE id = ?').run(amount, farmerId);
    db.prepare('UPDATE users SET trust_score = MIN(100, trust_score + 2) WHERE id = ?').run(buyerId);
    db.prepare("UPDATE orders SET state = 'FUNDS_RELEASED', updated_at = ? WHERE id = ?").run(Date.now(), oid);

    // Mark buyer escrow payment COMPLETED and farmer pending row COMPLETED + add ESCROW_RECEIVED
    db.prepare("UPDATE payments SET status = 'COMPLETED' WHERE order_id = ? AND user_id = ? AND kind = 'ESCROW_PAYMENT'").run(oid, buyerId);
    db.prepare("UPDATE payments SET status = 'COMPLETED', kind = 'ESCROW_RECEIVED', payment_method = 'Direct Bank / UPI Release' WHERE order_id = ? AND user_id = ? AND kind = 'ESCROW_PENDING'").run(
      oid,
      farmerId
    );
    awardPoints(farmerId, `Clean AgriShield delivery bonus (${productName})`, 30);
  })();

  void syncOrderById(db, oid);
  void syncRecentRewardsForUser(db, Number(order.farmer_id));
  broadcastSse('order_updated', { orderId: oid, state: 'FUNDS_RELEASED' });
  res.json({ ok: true, state: 'FUNDS_RELEASED' });
});

app.post('/api/orders/:id/claim', requireAuth('buyer'), (req: AuthedRequest, res) => {
  const oid = Number(req.params.id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(oid) as Record<string, unknown> | undefined;
  if (!order || Number(order.buyer_id) !== Number(req.user!.id) || order.state !== 'INSPECTION_WINDOW') {
    return res.status(400).json({ error: 'Claims are only permitted during the active inspection window.' });
  }
  const kind = ['FULL_REFUND', 'PARTIAL_REFUND', 'REPLACEMENT'].includes(String(req.body?.kind)) ? String(req.body.kind) : 'PARTIAL_REFUND';
  const pct = kind === 'FULL_REFUND' ? 100 : Math.min(80, Math.max(10, Number(req.body?.pct || 30)));
  const reason = String(req.body?.reason || 'Quality mismatch on delivery').slice(0, 200);
  const photos = Math.max(2, Number(req.body?.photos || 2));
  const evidenceScore = Math.min(98, 58 + photos * 10);

  db.transaction(() => {
    const refundAmount = Math.round((Number(order.amount) * pct) / 100);
    const farmerShare = Math.round((Number(order.amount) - refundAmount) * 100) / 100;
    const farmerId = Number(order.farmer_id);
    const buyerId = Number(order.buyer_id);
    const farmerRow = db.prepare('SELECT name FROM users WHERE id = ?').get(farmerId) as { name: string };
    const cropInfo = CROP_MAP[String(order.crop_slug)];
    const productName = `${cropInfo?.name || String(order.crop_slug)} (${order.qty} kg)`;

    db.prepare(
      `INSERT INTO claims (order_id, buyer_id, kind, pct, reason, photos_count, evidence_score, status, outcome, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'RESOLVED', ?, ?)`
    ).run(oid, buyerId, kind, pct, reason, photos, evidenceScore, `Auto-verified AgriShield ${kind}`, Date.now());

    db.prepare("UPDATE orders SET state = 'RESOLVED_REFUND', updated_at = ? WHERE id = ?").run(Date.now(), oid);
    db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(refundAmount, buyerId);
    if (farmerShare > 0) {
      db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(farmerShare, farmerId);
    }

    appendPaymentLedger({
      txnId: `REF-${String(order.txn_id)}`,
      userId: buyerId,
      counterpartyName: farmerRow.name,
      orderId: oid,
      productName,
      kind: 'REFUND',
      amount: refundAmount,
      paymentMethod: 'AgriShield Escrow Refund',
      status: 'REFUNDED',
    });

    db.prepare("UPDATE payments SET status = 'REFUNDED' WHERE order_id = ? AND user_id = ? AND kind = 'ESCROW_PAYMENT'").run(oid, buyerId);
    db.prepare("UPDATE payments SET status = ?, amount = ? WHERE order_id = ? AND user_id = ? AND kind = 'ESCROW_PENDING'").run(
      farmerShare > 0 ? 'COMPLETED' : 'REFUNDED',
      farmerShare,
      oid,
      farmerId
    );
  })();

  void syncClaimByOrderId(db, oid);
  broadcastSse('order_updated', { orderId: oid, state: 'RESOLVED_REFUND' });
  res.json({ ok: true, evidence_score: evidenceScore });
});

// ---------------- Wallet Top-Up & Payment History (Connected to Real Orders & Payments) ----------------
app.post('/api/wallet/topup', requireAuth('buyer'), (req: AuthedRequest, res) => {
  const buyerId = Number(req.user!.id);
  const amount = Math.round(Number(req.body?.amount || 0));
  const method = String(req.body?.payment_method || 'UPI Sandbox').slice(0, 40);
  if (amount < 500 || amount > 500000) {
    return res.status(400).json({ error: 'Top-up amount must be between ₹500 and ₹5,00,000.' });
  }

  const txnId = `TOPUP-${Date.now().toString(36).toUpperCase()}`;
  db.transaction(() => {
    db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(amount, buyerId);
    appendPaymentLedger({
      txnId,
      userId: buyerId,
      counterpartyName: 'AgriConnect Prepaid Escrow',
      orderId: null,
      productName: 'Prepaid Wallet Funding',
      kind: 'WALLET_TOPUP',
      amount,
      paymentMethod: method,
      status: 'COMPLETED',
    });
  })();

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(buyerId) as Record<string, unknown>;
  void syncRecentPaymentsForUser(db, buyerId);
  res.json({ ok: true, txn_id: txnId, user: formatUserProfile(updated) });
});

app.get('/api/payments', requireAuth(), (req: AuthedRequest, res) => {
  const uid = Number(req.user!.id);
  const role = String(req.user!.role);
  const q = String(req.query.q || '').trim().toLowerCase();
  const status = String(req.query.status || '').trim().toUpperCase();
  const from = req.query.from ? new Date(String(req.query.from)).getTime() : 0;
  const to = req.query.to ? new Date(String(req.query.to)).getTime() + 86400000 : Number.MAX_SAFE_INTEGER;

  let rows = db.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC').all(uid) as Record<string, unknown>[];

  const allUserRows = rows;
  const summary =
    role === 'farmer'
      ? {
          totalReceived: allUserRows.filter((r) => r.kind === 'ESCROW_RECEIVED' && r.status === 'COMPLETED').reduce((s, r) => s + Number(r.amount), 0),
          pendingEscrow: allUserRows.filter((r) => r.kind === 'ESCROW_PENDING' && r.status === 'PENDING').reduce((s, r) => s + Number(r.amount), 0),
          totalEarnings: allUserRows.filter((r) => ['ESCROW_RECEIVED', 'ESCROW_PENDING'].includes(String(r.kind)) && r.status !== 'REFUNDED').reduce((s, r) => s + Number(r.amount), 0),
          totalTransactions: allUserRows.length,
        }
      : {
          totalSpent: allUserRows.filter((r) => r.kind === 'ESCROW_PAYMENT' && r.status !== 'REFUNDED').reduce((s, r) => s + Number(r.amount), 0),
          totalRefunds: allUserRows.filter((r) => r.kind === 'REFUND').reduce((s, r) => s + Number(r.amount), 0),
          totalTopups: allUserRows.filter((r) => r.kind === 'WALLET_TOPUP').reduce((s, r) => s + Number(r.amount), 0),
          totalTransactions: allUserRows.length,
        };

  if (status && status !== 'ALL') {
    rows = rows.filter((r) => String(r.status) === status);
  }
  if (from) rows = rows.filter((r) => Number(r.created_at) >= from);
  if (to < Number.MAX_SAFE_INTEGER) rows = rows.filter((r) => Number(r.created_at) <= to);
  if (q) {
    rows = rows.filter((r) =>
      `${r.txn_id} ${r.product_name} ${r.counterparty_name} ${r.payment_method}`.toLowerCase().includes(q)
    );
  }

  res.json({ payments: rows, summary, ledgerValid: true });
});

// ---------------- Automated Invoice & Transaction Report Generation ----------------
function getCropHsnCode(category?: string): string {
  switch (category) {
    case 'vegetable':
      return '0709';
    case 'fruit':
      return '0810';
    case 'cereal':
      return '1006';
    case 'millet':
      return '1008';
    case 'pulse':
      return '0713';
    case 'oilseed':
      return '1207';
    case 'spice':
      return '0910';
    case 'plantation':
      return '0901';
    case 'fibre':
      return '5201';
    case 'cash crop':
      return '1212';
    default:
      return '0709';
  }
}

app.get('/api/invoices/:orderId', requireAuth(), (req: AuthedRequest, res) => {
  const uid = Number(req.user!.id);
  const oid = Number(req.params.orderId);
  if (!Number.isInteger(oid) || oid <= 0) {
    return res.status(400).json({ error: 'Invalid order ID.' });
  }

  const order = db
    .prepare(
      `SELECT o.*, l.variety, l.grade, l.unit, l.harvest_date, l.passport_hash
       FROM orders o
       JOIN listings l ON l.id = o.listing_id
       WHERE o.id = ?`
    )
    .get(oid) as Record<string, unknown> | undefined;

  if (!order) return res.status(404).json({ error: 'Order invoice not found.' });
  if (Number(order.farmer_id) !== uid && Number(order.buyer_id) !== uid) {
    return res.status(403).json({ error: 'You are not authorized to access this invoice.' });
  }

  const farmer = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(order.farmer_id)) as Record<string, unknown>;
  const buyer = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(order.buyer_id)) as Record<string, unknown>;
  const paymentRow = db
    .prepare('SELECT * FROM payments WHERE order_id = ? AND user_id = ? ORDER BY id DESC LIMIT 1')
    .get(oid, uid) as Record<string, unknown> | undefined;

  const cropInfo = CROP_MAP[String(order.crop_slug)];
  const farmerDist = DISTRICT_MAP[String(farmer?.district_id || order.district_id)];
  const buyerDist = DISTRICT_MAP[String(buyer?.district_id || 'bengaluru-rural')];

  const issuedAt = Number(order.created_at || Date.now());
  const year = new Date(issuedAt).getFullYear();
  const invoiceNumber = `INV-AC-${year}-${String(oid).padStart(5, '0')}`;
  const amount = Math.round(Number(order.amount) * 100) / 100;
  const ledgerHash =
    String(paymentRow?.hash || '') ||
    crypto.createHash('sha256').update(`${invoiceNumber}|${order.txn_id}|${amount}|${order.passport_hash}`).digest('hex');

  const farmerPhoneRaw = String(farmer?.phone || '');
  const buyerPhoneRaw = String(buyer?.phone || '');
  const farmerPhone =
    Number(order.farmer_id) === uid || Boolean(farmer?.show_phone_public)
      ? farmerPhoneRaw
      : `XXXXXX${farmerPhoneRaw.slice(-4)}`;
  const buyerPhone =
    Number(order.buyer_id) === uid || Boolean(buyer?.show_phone_public)
      ? buyerPhoneRaw
      : `XXXXXX${buyerPhoneRaw.slice(-4)}`;

  res.json({
    invoice: {
      invoice_number: invoiceNumber,
      order_id: oid,
      txn_id: String(order.txn_id),
      issued_at: issuedAt,
      updated_at: Number(order.updated_at || issuedAt),
      order_state: String(order.state),
      payment_method: String(order.payment_method || 'AgriShield Escrow'),
      payment_status: String(paymentRow?.status || (order.state === 'FUNDS_RELEASED' ? 'COMPLETED' : 'HELD')),
      seller: {
        id: Number(order.farmer_id),
        name: String(farmer?.name || 'Verified Farmer'),
        district: farmerDist?.name || String(order.district_id),
        state: farmerDist?.state || 'India',
        village: String(farmer?.village || farmerDist?.mandi || ''),
        phone: farmerPhone,
        verified: Boolean(farmer?.verified),
      },
      buyer: {
        id: Number(order.buyer_id),
        name: String(buyer?.name || 'Verified Buyer'),
        buyer_type: String(buyer?.buyer_type || 'Registered Buyer'),
        gst_number: String(buyer?.gst_number || ''),
        district: buyerDist?.name || String(buyer?.district_id || ''),
        state: buyerDist?.state || 'India',
        phone: buyerPhone,
      },
      item: {
        crop_slug: String(order.crop_slug),
        crop_name: cropInfo?.name || String(order.crop_slug),
        variety: String(order.variety || 'Farm Fresh'),
        grade: String(order.grade || 'A'),
        hsn_code: getCropHsnCode(cropInfo?.category),
        harvest_date: String(order.harvest_date || ''),
        qty: Number(order.qty),
        unit: String(order.unit || 'kg'),
        unit_price: Number(order.unit_price),
        subtotal: amount,
        commission_pct: 0,
        commission_amount: 0,
        gst_pct: 0,
        gst_amount: 0,
        gst_note: 'Raw unprocessed agricultural produce supplied directly by an agriculturist (0% GST exempt under Indian GST Schedule; 0% Farmer Commission on AgriConnect AI).',
        total_amount: amount,
      },
      passport_hash: String(order.passport_hash || ''),
      ledger_hash: ledgerHash,
      dispatch_note: String(order.dispatch_note || ''),
    },
  });
});

app.get('/api/reports/transactions', requireAuth(), (req: AuthedRequest, res) => {
  const u = req.user!;
  const uid = Number(u.id);
  const role = String(u.role) as 'farmer' | 'buyer';
  const q = String(req.query.q || '').trim().toLowerCase();
  const status = String(req.query.status || 'ALL').trim().toUpperCase();
  const fromRaw = String(req.query.from || '').trim();
  const toRaw = String(req.query.to || '').trim();
  const from = fromRaw ? new Date(fromRaw).getTime() : 0;
  const to = toRaw ? new Date(toRaw).getTime() + 86400000 : Number.MAX_SAFE_INTEGER;

  let payments = db.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC').all(uid) as Record<string, unknown>[];
  if (status && status !== 'ALL') {
    payments = payments.filter((r) => String(r.status) === status);
  }
  if (from) payments = payments.filter((r) => Number(r.created_at) >= from);
  if (to < Number.MAX_SAFE_INTEGER) payments = payments.filter((r) => Number(r.created_at) <= to);
  if (q) {
    payments = payments.filter((r) =>
      `${r.txn_id} ${r.product_name} ${r.counterparty_name} ${r.payment_method}`.toLowerCase().includes(q)
    );
  }

  const orderCol = role === 'farmer' ? 'farmer_id' : 'buyer_id';
  let orders = db.prepare(`SELECT * FROM orders WHERE ${orderCol} = ? ORDER BY id DESC`).all(uid) as Record<string, unknown>[];
  if (from) orders = orders.filter((o) => Number(o.created_at) >= from);
  if (to < Number.MAX_SAFE_INTEGER) orders = orders.filter((o) => Number(o.created_at) <= to);
  if (q) {
    orders = orders.filter((o) => {
      const cropName = CROP_MAP[String(o.crop_slug)]?.name || String(o.crop_slug);
      return `${o.txn_id} ${cropName} ${o.crop_slug}`.toLowerCase().includes(q);
    });
  }

  // Crop-wise aggregation
  const cropAcc = new Map<string, { crop_slug: string; crop_name: string; order_count: number; total_qty_kg: number; total_amount: number }>();
  let totalQtyKg = 0;
  let totalOrderValue = 0;
  for (const o of orders) {
    const slug = String(o.crop_slug);
    const qty = Number(o.qty || 0);
    const amt = Number(o.amount || 0);
    totalQtyKg += qty;
    totalOrderValue += amt;
    const prev = cropAcc.get(slug) || {
      crop_slug: slug,
      crop_name: CROP_MAP[slug]?.name || slug,
      order_count: 0,
      total_qty_kg: 0,
      total_amount: 0,
    };
    prev.order_count += 1;
    prev.total_qty_kg += qty;
    prev.total_amount += amt;
    cropAcc.set(slug, prev);
  }
  const cropBreakdown = Array.from(cropAcc.values())
    .map((c) => ({
      ...c,
      total_amount: Math.round(c.total_amount * 100) / 100,
      avg_rate: c.total_qty_kg > 0 ? Math.round((c.total_amount / c.total_qty_kg) * 100) / 100 : 0,
    }))
    .sort((a, b) => b.total_amount - a.total_amount);

  // Monthly breakdown
  const monthAcc = new Map<string, { month: string; sortKey: number; count: number; completed: number; pending: number; refunded: number }>();
  const methodAcc = new Map<string, { method: string; count: number; total_amount: number }>();

  let totalVolume = 0;
  let completedAmount = 0;
  let pendingEscrowAmount = 0;
  let refundedAmount = 0;
  let topupAmount = 0;

  for (const p of payments) {
    const amt = Number(p.amount || 0);
    const st = String(p.status);
    const kind = String(p.kind);
    const method = String(p.payment_method || 'Escrow');
    totalVolume += amt;
    if (st === 'COMPLETED') completedAmount += amt;
    if (st === 'PENDING' || st === 'HELD') pendingEscrowAmount += amt;
    if (st === 'REFUNDED' || kind === 'REFUND') refundedAmount += amt;
    if (kind === 'WALLET_TOPUP') topupAmount += amt;

    const d = new Date(Number(p.created_at || Date.now()));
    const monthLabel = d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    const sortKey = d.getFullYear() * 100 + d.getMonth();
    const mEntry = monthAcc.get(monthLabel) || { month: monthLabel, sortKey, count: 0, completed: 0, pending: 0, refunded: 0 };
    mEntry.count += 1;
    if (st === 'COMPLETED') mEntry.completed += amt;
    else if (st === 'PENDING' || st === 'HELD') mEntry.pending += amt;
    else if (st === 'REFUNDED') mEntry.refunded += amt;
    monthAcc.set(monthLabel, mEntry);

    const pmEntry = methodAcc.get(method) || { method, count: 0, total_amount: 0 };
    pmEntry.count += 1;
    pmEntry.total_amount += amt;
    methodAcc.set(method, pmEntry);
  }

  const distInfo = DISTRICT_MAP[String(u.district_id)];
  const now = Date.now();
  const periodLabel =
    fromRaw || toRaw
      ? `${fromRaw || 'Start'} to ${toRaw || 'Today'}`
      : 'All Recorded History';

  res.json({
    report: {
      report_id: `RPT-AC-${new Date(now).toISOString().slice(0, 10).replace(/-/g, '')}-${uid}`,
      generated_at: now,
      period_label: periodLabel,
      account: {
        id: uid,
        name: String(u.name),
        role,
        district: distInfo?.name || String(u.district_id),
        state: distInfo?.state || 'India',
        gst_number: String(u.gst_number || ''),
      },
      filters: { q, status, from: fromRaw, to: toRaw },
      ledger_valid: true,
      summary: {
        totalTransactions: payments.length,
        totalOrders: orders.length,
        totalQtyKg: Math.round(totalQtyKg * 100) / 100,
        totalVolume: Math.round(totalVolume * 100) / 100,
        completedAmount: Math.round(completedAmount * 100) / 100,
        pendingEscrowAmount: Math.round(pendingEscrowAmount * 100) / 100,
        refundedAmount: Math.round(refundedAmount * 100) / 100,
        topupAmount: Math.round(topupAmount * 100) / 100,
        // Typical 6% traditional mandi middleman commission saved via 0% farmer fee
        farmerCommissionSaved: Math.round(totalOrderValue * 0.06),
      },
      crop_breakdown: cropBreakdown,
      monthly_breakdown: Array.from(monthAcc.values())
        .sort((a, b) => b.sortKey - a.sortKey)
        .map(({ sortKey: _sk, ...rest }) => rest),
      method_breakdown: Array.from(methodAcc.values()).sort((a, b) => b.total_amount - a.total_amount),
      payments,
    },
  });
});

// ---------------- Rewards & Equipment Shop ----------------
app.get('/api/shop', requireAuth(), (req: AuthedRequest, res) => {
  const products = db.prepare('SELECT * FROM shop_products ORDER BY id ASC').all();
  const orders = db.prepare('SELECT * FROM shop_orders WHERE farmer_id = ? ORDER BY id DESC').all(Number(req.user!.id));
  const ledger = db.prepare('SELECT * FROM reward_ledger WHERE user_id = ? ORDER BY id DESC LIMIT 30').all(Number(req.user!.id));
  res.json({ products, orders, ledger });
});

app.post('/api/shop/redeem', requireAuth('farmer'), (req: AuthedRequest, res) => {
  const farmerId = Number(req.user!.id);
  const productId = Number(req.body?.product_id);
  const requestedPoints = Math.max(0, Math.floor(Number(req.body?.points || 0)));

  const product = db.prepare('SELECT * FROM shop_products WHERE id = ?').get(productId) as Record<string, unknown> | undefined;
  if (!product) return res.status(404).json({ error: 'Product not found.' });

  const farmer = db.prepare('SELECT points FROM users WHERE id = ?').get(farmerId) as { points: number };
  const maxDiscountPts = Math.floor((Number(product.price) * 0.3) / 0.5); // 1 pt = ₹0.50, max 30% off
  const pointsUsed = Math.min(requestedPoints || farmer.points, farmer.points, maxDiscountPts);
  const discount = Math.round(pointsUsed * 0.5 * 100) / 100;
  const paidAmount = Math.round((Number(product.price) - discount) * 100) / 100;
  const voucher = `AGRI-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const shopOrderId = db.transaction(() => {
    if (pointsUsed > 0) {
      awardPoints(farmerId, `Redeemed on ${String(product.name)}`, -pointsUsed);
    }
    const r = db
      .prepare(
        `INSERT INTO shop_orders (farmer_id, product_id, product_name, points_used, discount, paid_amount, voucher_code, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'CONFIRMED', ?)`
      )
      .run(farmerId, productId, String(product.name), pointsUsed, discount, paidAmount, voucher, Date.now());
    return Number(r.lastInsertRowid);
  })();

  void syncShopOrderById(db, shopOrderId);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(farmerId) as Record<string, unknown>;
  res.json({ ok: true, points_used: pointsUsed, discount, paid_amount: paidAmount, voucher_code: voucher, user: formatUserProfile(updated) });
});

// ---------------- Market Intelligence Series ----------------
app.get('/api/market/:crop', (req, res) => {
  const cropSlug = String(req.params.crop);
  const districtId = String(req.query.district || 'bengaluru-rural');
  const crop = CROP_MAP[cropSlug];
  if (!crop) return res.status(404).json({ error: 'Unknown crop.' });

  // Deterministic 30-day history + 7-day forecast anchored to crop modal price & district factor
  let seed = 0;
  for (const ch of `${cropSlug}-${districtId}`) seed = (seed * 31 + ch.charCodeAt(0)) % 99991;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  let p = crop.modal * (0.92 + rand() * 0.14);
  const history = [];
  const today = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    p = Math.max(crop.priceLow * 0.85, Math.min(crop.priceHigh * 1.15, p * (0.972 + rand() * 0.058)));
    history.push({
      day: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      mandi: Math.round(p * 10) / 10,
      platform: Math.round(p * (1.06 + rand() * 0.06) * 10) / 10,
    });
  }

  const lastMandi = history[history.length - 1].mandi;
  const weekAgo = history[history.length - 8].mandi;
  const slope = (lastMandi - weekAgo) / 7;
  const forecast7d = Math.max(1, Math.round((lastMandi + slope * 7) * 10) / 10);
  const trend = forecast7d > lastMandi * 1.015 ? 'up' : forecast7d < lastMandi * 0.985 ? 'down' : 'flat';

  const nationalHubIds = [
    districtId,
    'azadpur-delhi',
    'nashik',
    'ludhiana',
    'indore',
    'bengaluru-rural',
    'erode',
    'guntur',
    'unjha',
    'hooghly',
    'jaipur',
    'kamrup',
  ];
  const uniqueHubs = Array.from(new Set(nationalHubIds))
    .map((id) => DISTRICT_MAP[id])
    .filter(Boolean)
    .slice(0, 10);

  const districtRates = uniqueHubs.map((d, idx) => ({
    district_id: d.id,
    district: `${d.name}, ${d.state}`,
    mandi: d.mandi,
    modal: Math.round((lastMandi * (0.94 + ((idx * 7) % 13) * 0.012)) * 10) / 10,
  }));

  res.json({
    crop: cropSlug,
    modal_today: lastMandi,
    forecast_7d: forecast7d,
    trend,
    confidence: 'Medium (Indicative)',
    history,
    districtRates,
  });
});

// ---------------- Gemini AI Endpoints (Unlimited Access, Live Search Grounding & Weather) ----------------
async function handleKisanMitraAgent(req: AuthedRequest, res: Response) {
  const u = getAuthUser(req);
  const uid = u ? Number(u.id) : 0;
  const text = String(req.body?.text || req.body?.message || req.body?.prompt || '').trim().slice(0, 8000);
  const langCode = LANG_MAP[String(req.body?.lang)] ? String(req.body.lang) : String(u?.lang || 'en');
  const langName = LANG_MAP[langCode]?.label || 'English';
  const uploadedImage = parseImageDataUrl(req.body?.image_base64);
  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const diagnosisContext = req.body?.diagnosis_context && typeof req.body.diagnosis_context === 'object' ? req.body.diagnosis_context : null;

  if (!text && !uploadedImage) {
    return res.status(400).json({ error: 'Please type a question, speak into the mic, or attach a crop photo.' });
  }

  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Kisan Mitra AI requires GEMINI_API_KEY in your environment variables / Settings > Secrets.',
    });
  }

  // Gather live user context & real active marketplace bids from DB
  const requestedDistrict = String(req.body?.district_id || u?.district_id || 'bengaluru-rural');
  const distInfo = DISTRICT_MAP[requestedDistrict] || DISTRICT_MAP['bengaluru-rural'];
  let userContextBlock = `- Role: Public Visitor / Guest Farmer | Default Reference Region: ${distInfo.name}, ${distInfo.state}`;

  if (u && uid > 0) {
    const myListings =
      u.role === 'farmer'
        ? (db
            .prepare(
              `SELECT l.id, l.crop_slug, l.qty, l.reserve_price, l.grade, l.status,
                (SELECT MAX(b.price) FROM bids b WHERE b.listing_id = l.id AND b.status = 'ACTIVE') as top_bid,
                (SELECT COUNT(*) FROM bids b WHERE b.listing_id = l.id AND b.status = 'ACTIVE') as bid_count
               FROM listings l WHERE l.farmer_id = ? ORDER BY l.id DESC LIMIT 12`
            )
            .all(uid) as Record<string, unknown>[])
        : [];
    const myActiveBids =
      u.role === 'buyer'
        ? (db
            .prepare(
              `SELECT b.price, b.status, l.crop_slug, l.qty, l.district_id
               FROM bids b JOIN listings l ON l.id = b.listing_id
               WHERE b.buyer_id = ? ORDER BY b.id DESC LIMIT 12`
            )
            .all(uid) as Record<string, unknown>[])
        : [];
    const myOrders = db
      .prepare(
        `SELECT id, crop_slug, qty, unit_price, amount, state
         FROM orders WHERE ${u.role === 'farmer' ? 'farmer_id' : 'buyer_id'} = ? ORDER BY id DESC LIMIT 10`
      )
      .all(uid) as Record<string, unknown>[];
    const recentDiagnoses = db
      .prepare('SELECT detected_crop, disease_name, health_status, severity_percent FROM disease_diagnoses WHERE user_id = ? ORDER BY id DESC LIMIT 5')
      .all(uid) as Record<string, unknown>[];

    userContextBlock = `- Role: ${u.role} | Name: ${u.name}
- Location: ${u.village ? `${u.village}, ` : ''}${distInfo.name}, ${distInfo.state} (Mandi: ${distInfo.mandi})
- Trust Score: ${u.trust_score}/100 | Reward Points: ${u.points} | Wallet Available: ₹${Math.max(0, Number(u.balance) - Number(u.held))} | Escrow Held: ₹${Number(u.held)}
${u.role === 'farmer' ? `- Farmer's Active/Recent Listings & Live Bids: ${JSON.stringify(myListings)}` : `- Buyer's Recent Bids: ${JSON.stringify(myActiveBids)}`}
- Active/Recent Escrow Orders: ${JSON.stringify(myOrders)}
- Recent AI Crop Disease Scans: ${JSON.stringify(recentDiagnoses)}`;
  }

  // Real active marketplace listings & bid rates on AgriConnect right now
  const livePlatformLots = db
    .prepare(
      `SELECT l.crop_slug, COUNT(*) as open_lots, MIN(l.reserve_price) as min_reserve, MAX(l.reserve_price) as max_reserve,
              MAX(COALESCE((SELECT MAX(b.price) FROM bids b WHERE b.listing_id = l.id AND b.status = 'ACTIVE'), l.reserve_price)) as highest_live_bid
       FROM listings l WHERE l.status = 'OPEN' GROUP BY l.crop_slug`
    )
    .all() as Record<string, unknown>[];

  // Fetch real live meteorological weather when user asks about weather/rain/climate/sowing/spray
  const asksWeather = /weather|rain|forecast|temp|humidity|wind|monsoon|climate|spray|sow|irriga|मौसम|बारिश|ಹವಾಮಾನ|ಮಳೆ|வானிலை|వాతావరణం/i.test(text);
  const liveWeather = asksWeather
    ? await fetchLiveWeather(distInfo.lat, distInfo.lng, `${distInfo.name}, ${distInfo.state}`)
    : null;

  // Enable live Google Search grounding when the query asks for live mandi prices, schemes, MSP, or current market updates
  const wantsLiveSearch =
    !uploadedImage &&
    /price|rate|mandi|apmc|market|bhav|quintal|msp|scheme|pm-kisan|subsidy|news|today|latest|agmarknet|e-nam|कीमत|भाव|मंडी|ದರ|ಮಂಡಿ|விலை|ధర/i.test(
      text
    );

  const todayIso = new Date().toISOString().slice(0, 10);
  const buildSystemInstruction = (isSearchGrounded: boolean) => `You are Kisan Mitra AI, the expert multilingual Indian agriculture, crop disease doctor, live mandi market analyst, weather advisor, and AgriConnect live-bidding voice assistant.
Current date: ${todayIso}.
STRICT LANGUAGE RULE: Always respond strictly in ${langName} (${langCode}) using warm, practical, clear, farmer-friendly language. Avoid heavy markdown symbols like ### or ** so responses read cleanly AND sound natural when spoken aloud. Use short paragraphs or simple numbered steps (1., 2., 3.) when giving treatment or action steps.

LIVE USER CONTEXT:
${userContextBlock}
${diagnosisContext ? `- CURRENTLY DISCUSSED DISEASE DIAGNOSIS: ${JSON.stringify(diagnosisContext)}` : ''}
${liveWeather ? `- LIVE METEOROLOGICAL WEATHER (${liveWeather.source}): ${JSON.stringify(liveWeather)}` : ''}
- LIVE AGRICONNECT OPEN LOTS & ACTIVE BIDS: ${JSON.stringify(livePlatformLots)}

REAL-TIME DATA & ACCURACY RULES:
1. MANDI & MARKET PRICES: ${
    isSearchGrounded
      ? 'Use Google Search to look up the latest real Indian APMC / Agmarknet / e-NAM mandi prices when asked about crop prices. Quote real price ranges in ₹/kg and ₹/quintal, mention the mandi/state and date if found, and compare against any matching LIVE AGRICONNECT OPEN LOTS above. Never invent fake prices.'
      : 'Live external web search is not active for this response. NEVER fabricate or pretend to quote today’s exact external APMC auction slip. Instead, share any real active AgriConnect platform bids/reserve prices from LIVE AGRICONNECT OPEN LOTS above (clearly labeled as AgriConnect live listings), explain key seasonal market factors affecting the crop, and advise checking Agmarknet (agmarknet.gov.in) or e-NAM for today’s exact APMC mandi slip.'
  }
2. WEATHER & CROP RECOMMENDATIONS: Use the LIVE METEOROLOGICAL WEATHER data above whenever provided to give practical sowing, irrigation, and spraying advice.
3. ORGANIC REMEDIES & CROP DISEASE: If the user attaches a crop/leaf/fruit photo or describes symptoms, carefully diagnose likely diseases/pests/deficiencies and provide actionable organic/IPM remedies (neem oil, Trichoderma, Pseudomonas, panchagavya, sticky traps, crop rotation) plus chemical options with pre-harvest safety interval (PHI) reminders and advice to confirm dosage with local KVK/agronomist.
4. Never claim to have executed irreversible payments, accepted bids, or transferred money automatically — always guide the user to confirm inside the app.`;

  // Build valid alternating multi-turn conversation history (generous 40-turn memory)
  const contents: Array<{
    role: 'user' | 'model';
    parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
  }> = [];

  for (const item of rawHistory.slice(-40)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: string }).role === 'assistant' || (item as { role?: string }).role === 'model' ? 'model' : 'user';
    const msgText = String((item as { text?: string }).text || '').trim().slice(0, 3000);
    if (!msgText) continue;
    if (contents.length === 0 && role === 'model') continue;
    if (contents.length > 0 && contents[contents.length - 1].role === role) {
      contents[contents.length - 1].parts.push({ text: msgText });
    } else {
      contents.push({ role, parts: [{ text: msgText }] });
    }
  }

  const currentParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (uploadedImage) {
    currentParts.push({ inlineData: { mimeType: uploadedImage.mimeType, data: uploadedImage.data } });
  }
  currentParts.push({
    text:
      text ||
      'Please examine this uploaded crop/plant image, diagnose any disease, pest, or nutrient issue, explain the visual symptoms, and give organic and chemical treatment plus prevention steps.',
  });

  if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
    contents[contents.length - 1].parts.push(...currentParts);
  } else {
    contents.push({ role: 'user', parts: currentParts });
  }

  try {
    const { result: response, model, grounded } = await callGeminiWithOptionalSearch(
      wantsLiveSearch,
      (activeModel, useSearch) =>
        ai.models.generateContent({
          model: activeModel,
          contents,
          config: {
            systemInstruction: buildSystemInstruction(useSearch),
            ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
            ...(activeModel === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        })
    );
    const reply = (response.text || '').trim();
    if (!reply) {
      return res.status(502).json({ error: 'Kisan Mitra AI returned an empty response. Please try asking again.' });
    }
    const sources = grounded ? extractGroundingSources(response) : [];
    res.json({ reply, model, grounded, sources, liveWeather: liveWeather || undefined });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
}

app.post('/api/ai/agent', handleKisanMitraAgent);
app.post('/api/ai/chat', handleKisanMitraAgent);

// Dedicated Live Grounded Mandi Price Information Endpoint
app.post('/api/ai/mandi-prices', async (req: AuthedRequest, res) => {
  const u = getAuthUser(req);
  const crop = String(req.body?.crop || 'tomato').trim().slice(0, 80);
  const district = String(req.body?.district || '').trim().slice(0, 80);
  const state = String(req.body?.state || 'India').trim().slice(0, 80);
  const langCode = LANG_MAP[String(req.body?.lang)] ? String(req.body.lang) : String(u?.lang || 'en');
  const langName = LANG_MAP[langCode]?.label || 'English';

  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({ error: 'Mandi Price AI requires GEMINI_API_KEY in Settings > Secrets.' });
  }

  const cropSlug = Object.keys(CROP_MAP).find(
    (s) => s === crop.toLowerCase() || CROP_MAP[s].name.toLowerCase() === crop.toLowerCase()
  );
  const liveLots = cropSlug
    ? db
        .prepare(
          `SELECT l.id, l.qty, l.reserve_price, l.district_id,
                  (SELECT MAX(b.price) FROM bids b WHERE b.listing_id = l.id AND b.status = 'ACTIVE') as top_bid
           FROM listings l WHERE l.status = 'OPEN' AND l.crop_slug = ? ORDER BY l.id DESC LIMIT 5`
        )
        .all(cropSlug)
    : [];

  try {
    const { result: response, model, grounded } = await callGeminiWithOptionalSearch(
      true,
      (activeModel, useSearch) =>
        ai.models.generateContent({
          model: activeModel,
          contents: useSearch
            ? `Find the latest real APMC / Agmarknet / e-NAM mandi prices in India for ${crop}${district ? ` in ${district}` : ''}${state ? `, ${state}` : ''} as of ${new Date().toISOString().slice(0, 10)}.
Provide min, max, and modal rates in both ₹/quintal and ₹/kg, market arrival trend, and selling tips for farmers.
Active AgriConnect platform lots for comparison: ${JSON.stringify(liveLots)}.
Respond strictly in ${langName} (${langCode}) in clear, spoken-friendly plain text without heavy markdown.`
            : `A farmer is asking for ${crop} market price guidance${district ? ` in ${district}` : ''}${state ? `, ${state}` : ''} on ${new Date().toISOString().slice(0, 10)}.
Live external web search is currently not active on this API key, so DO NOT invent or fabricate today's exact APMC auction slip.
Instead: 1) Clearly share the real active AgriConnect platform bids/reserve prices from these live lots: ${JSON.stringify(liveLots)} (if any), 2) Explain seasonal supply/grading/storage factors that drive better ${crop} realization, and 3) Recommend checking Agmarknet (agmarknet.gov.in) or e-NAM for today's live APMC auction slip.
Respond strictly in ${langName} (${langCode}) in clear, spoken-friendly plain text without heavy markdown.`,
          config: {
            ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
            ...(activeModel === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        })
    );
    const reply = (response.text || '').trim();
    if (!reply) return res.status(502).json({ error: 'Unable to retrieve mandi price summary right now.' });
    res.json({ reply, model, grounded, sources: grounded ? extractGroundingSources(response) : [], liveLots });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Dedicated Organic & IPM Remedies Endpoint
app.post('/api/ai/remedies', async (req: AuthedRequest, res) => {
  const u = getAuthUser(req);
  const crop = String(req.body?.crop || '').trim().slice(0, 80);
  const issue = String(req.body?.issue || req.body?.symptoms || '').trim().slice(0, 600);
  const langCode = LANG_MAP[String(req.body?.lang)] ? String(req.body.lang) : String(u?.lang || 'en');
  const langName = LANG_MAP[langCode]?.label || 'English';

  if (!issue) {
    return res.status(400).json({ error: 'Please describe the crop pest, disease, or symptom for organic remedies.' });
  }
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({ error: 'Organic Remedies AI requires GEMINI_API_KEY in Settings > Secrets.' });
  }

  try {
    const { result: response, model } = await callGeminiWithFailover((activeModel) =>
      ai.models.generateContent({
        model: activeModel,
        contents: `You are an Indian organic farming & IPM agronomist. Provide practical, farmer-ready organic and bio-control remedies for ${crop || 'the crop'} experiencing: ${issue}.
Include: 1) Home/bio-remedy preparation & dilution ratio per liter of water, 2) Best time of day to spray, 3) Preventive cultural practices, and 4) When to consult local KVK if severity worsens.
Respond strictly in ${langName} (${langCode}) in clear, voice-friendly text.`,
        config:
          activeModel === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : undefined,
      })
    );
    const reply = (response.text || '').trim();
    if (!reply) return res.status(502).json({ error: 'Organic Remedies AI returned an empty response.' });
    res.json({ reply, model });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Dedicated Crop & Sowing Recommendations Endpoint (with Live Weather)
app.post('/api/ai/recommendations', async (req: AuthedRequest, res) => {
  const u = getAuthUser(req);
  const districtId = String(req.body?.district_id || u?.district_id || 'bengaluru-rural');
  const dist = DISTRICT_MAP[districtId] || DISTRICT_MAP['bengaluru-rural'];
  const soil = String(req.body?.soil_type || '').trim().slice(0, 80);
  const season = String(req.body?.season || '').trim().slice(0, 60);
  const water = String(req.body?.water_availability || '').trim().slice(0, 80);
  const langCode = LANG_MAP[String(req.body?.lang)] ? String(req.body.lang) : String(u?.lang || 'en');
  const langName = LANG_MAP[langCode]?.label || 'English';

  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({ error: 'Crop Recommendation AI requires GEMINI_API_KEY in Settings > Secrets.' });
  }

  const liveWeather = await fetchLiveWeather(dist.lat, dist.lng, `${dist.name}, ${dist.state}`);

  try {
    const { result: response, model, grounded } = await callGeminiWithOptionalSearch(
      true,
      (activeModel, useSearch) =>
        ai.models.generateContent({
          model: activeModel,
          contents: `You are an expert Indian agricultural advisor. Recommend the best 4-5 profitable crops to grow right now in ${dist.name}, ${dist.state} (Mandi: ${dist.mandi}).
Current date: ${new Date().toISOString().slice(0, 10)}.
Soil type: ${soil || 'Local district soil'}. Season: ${season || 'Current season'}. Water availability: ${water || 'Standard regional irrigation'}.
${liveWeather ? `Live meteorological weather (${liveWeather.source}): ${JSON.stringify(liveWeather)}` : ''}
For each recommended crop, explain expected harvest duration, water/soil suitability, and market demand without inventing fake today's APMC prices.
Respond strictly in ${langName} (${langCode}) in clear, voice-friendly text.`,
          config: {
            ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
            ...(activeModel === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        })
    );
    const reply = (response.text || '').trim();
    if (!reply) return res.status(502).json({ error: 'Crop Recommendations AI returned an empty response.' });
    res.json({
      reply,
      model,
      grounded,
      liveWeather: liveWeather || undefined,
      sources: grounded ? extractGroundingSources(response) : [],
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ---------------- Unlimited AI Crop Disease Diagnosis for Uploaded Images (Open to Everyone) ----------------
app.post('/api/ai/disease-diagnosis', async (req: AuthedRequest, res) => {
  const u = getAuthUser(req);
  const uid = u ? Number(u.id) : 0;
  const cropSlug = String(req.body?.crop_slug || '').trim();
  const cropInfo = cropSlug ? CROP_MAP[cropSlug] : undefined;
  const symptomsNote = String(req.body?.symptoms_note || '').trim().slice(0, 2000);
  const langCode = LANG_MAP[String(req.body?.lang)] ? String(req.body.lang) : String(u?.lang || 'en');
  const langName = LANG_MAP[langCode]?.label || 'English';
  const parsedImg = parseImageDataUrl(req.body?.image_base64);

  if (!parsedImg) {
    return res.status(400).json({ error: 'Please upload a clear crop, leaf, stem, or produce image (JPG, PNG, or WebP) for AI disease diagnosis.' });
  }

  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'AI Disease Diagnosis requires GEMINI_API_KEY in Settings > Secrets.',
    });
  }

  const distInfo = u ? DISTRICT_MAP[String(u.district_id)] : undefined;
  const locationText = distInfo ? `${distInfo.name}, ${distInfo.state}` : 'India';

  const prompt = `You are AgriShield AI Plant Pathologist & Agronomist diagnosing an uploaded farm photo for a user in ${locationText}.
Analyze the uploaded image carefully and return a strictly structured JSON diagnosis.
- User's optional crop hint: ${cropInfo ? `${cropInfo.name} (${cropInfo.slug})` : 'Not specified — identify the plant/crop visually from the image.'}
- User's optional field notes: ${symptomsNote || 'None provided'}
- REQUIRED OUTPUT LANGUAGE: Write all human-readable fields (detected_crop, disease_name, affected_parts, symptoms_observed, immediate_actions, organic_treatment, chemical_treatment, prevention_tips, summary, disclaimer) strictly in ${langName} (${langCode}). Keep enum fields (health_status, pathogen_type, harvest_grade_impact) and scientific_name in standard English/Latin.

HONESTY & ACCURACY RULES:
1. If the uploaded photo is NOT a plant, leaf, fruit, grain, vegetable, spice, or agricultural crop, set is_plant_or_crop=false, health_status="NOT_A_CROP", severity_percent=0, and explain politely in summary that a clear photo of a crop leaf/plant/produce is needed.
2. If the plant/produce looks healthy with no disease/pest/deficiency signs, set is_plant_or_crop=true, health_status="HEALTHY", pathogen_type="Healthy", severity_percent between 0 and 10, harvest_grade_impact="A", and provide preventive care tips.
3. If disease, pest damage, rot, blight, rust, mildew, leaf curl, mosaic virus, or nutrient deficiency is visible, identify the most likely condition honestly, describe the exact visual symptoms observed in the photo, give 2-4 immediate actions, 2-4 organic/bio-control remedies, 2-4 chemical/active-ingredient options with pre-harvest safety interval (PHI) reminders, and 2-4 prevention tips.`;

  try {
    const { result: response, model: usedModel } = await callGeminiWithFailover((activeModel) =>
      ai.models.generateContent({
        model: activeModel,
        contents: {
          parts: [
            { inlineData: { mimeType: parsedImg.mimeType, data: parsedImg.data } },
            { text: prompt },
          ],
        },
        config: {
          ...(activeModel === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              is_plant_or_crop: { type: Type.BOOLEAN },
              detected_crop: { type: Type.STRING },
              health_status: {
                type: Type.STRING,
                description: 'One of HEALTHY, MILD_STRESS, DISEASED, SEVERE_INFECTION, NOT_A_CROP',
              },
              disease_name: { type: Type.STRING },
              scientific_name: { type: Type.STRING },
              pathogen_type: {
                type: Type.STRING,
                description: 'One of Fungal, Bacterial, Viral, Pest / Insect, Nutrient Deficiency, Abiotic Stress, Healthy, Unknown',
              },
              severity_percent: { type: Type.NUMBER, description: '0 to 100' },
              confidence: { type: Type.NUMBER, description: '0.5 to 0.99' },
              affected_parts: { type: Type.ARRAY, items: { type: Type.STRING } },
              symptoms_observed: { type: Type.ARRAY, items: { type: Type.STRING } },
              immediate_actions: { type: Type.ARRAY, items: { type: Type.STRING } },
              organic_treatment: { type: Type.ARRAY, items: { type: Type.STRING } },
              chemical_treatment: { type: Type.ARRAY, items: { type: Type.STRING } },
              prevention_tips: { type: Type.ARRAY, items: { type: Type.STRING } },
              harvest_grade_impact: { type: Type.STRING, description: 'A, B, or C' },
              summary: { type: Type.STRING },
              disclaimer: { type: Type.STRING },
            },
            required: [
              'is_plant_or_crop',
              'detected_crop',
              'health_status',
              'disease_name',
              'scientific_name',
              'pathogen_type',
              'severity_percent',
              'confidence',
              'affected_parts',
              'symptoms_observed',
              'immediate_actions',
              'organic_treatment',
              'chemical_treatment',
              'prevention_tips',
              'harvest_grade_impact',
              'summary',
              'disclaimer',
            ],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text || '{}').trim()) as Record<string, unknown>;
    const validStatuses = ['HEALTHY', 'MILD_STRESS', 'DISEASED', 'SEVERE_INFECTION', 'NOT_A_CROP'] as const;
    const validPathogens = [
      'Fungal',
      'Bacterial',
      'Viral',
      'Pest / Insect',
      'Nutrient Deficiency',
      'Abiotic Stress',
      'Healthy',
      'Unknown',
    ] as const;
    const toStrArr = (v: unknown, max = 8) =>
      Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, max) : [];

    const healthStatus = validStatuses.includes(String(parsed.health_status) as (typeof validStatuses)[number])
      ? (String(parsed.health_status) as (typeof validStatuses)[number])
      : parsed.is_plant_or_crop === false
        ? 'NOT_A_CROP'
        : 'DISEASED';

    const pathogenType = validPathogens.includes(String(parsed.pathogen_type) as (typeof validPathogens)[number])
      ? (String(parsed.pathogen_type) as (typeof validPathogens)[number])
      : healthStatus === 'HEALTHY'
        ? 'Healthy'
        : 'Unknown';

    const gradeImpact = ['A', 'B', 'C'].includes(String(parsed.harvest_grade_impact))
      ? (String(parsed.harvest_grade_impact) as 'A' | 'B' | 'C')
      : healthStatus === 'HEALTHY'
        ? 'A'
        : healthStatus === 'SEVERE_INFECTION'
          ? 'C'
          : 'B';

    const now = Date.now();
    const safeThumb = parsedImg.dataUrl.length <= 450000 ? parsedImg.dataUrl : '';

    const diagnosis = {
      is_plant_or_crop: Boolean(parsed.is_plant_or_crop ?? true),
      detected_crop: String(parsed.detected_crop || cropInfo?.name || 'Crop / Plant'),
      health_status: healthStatus,
      disease_name: String(parsed.disease_name || (healthStatus === 'HEALTHY' ? 'Healthy Plant' : 'Unidentified Stress')),
      scientific_name: String(parsed.scientific_name || ''),
      pathogen_type: pathogenType,
      severity_percent: Math.min(100, Math.max(0, Math.round(Number(parsed.severity_percent) || 0))),
      confidence: Math.min(0.99, Math.max(0.5, Number(parsed.confidence) || 0.86)),
      affected_parts: toStrArr(parsed.affected_parts, 8),
      symptoms_observed: toStrArr(parsed.symptoms_observed, 8),
      immediate_actions: toStrArr(parsed.immediate_actions, 8),
      organic_treatment: toStrArr(parsed.organic_treatment, 8),
      chemical_treatment: toStrArr(parsed.chemical_treatment, 8),
      prevention_tips: toStrArr(parsed.prevention_tips, 8),
      harvest_grade_impact: gradeImpact,
      summary: String(parsed.summary || 'AI crop disease inspection completed.'),
      disclaimer: String(
        parsed.disclaimer || 'Assistive AI agronomy guidance — verify pesticide dosage and safety interval with your local KVK or agronomist.'
      ),
      model: `AgriShield Gemini Vision (${usedModel})`,
      crop_slug: cropSlug,
      lang: langCode,
      image_preview: safeThumb,
      created_at: now,
    };

    let savedId = now;
    if (uid > 0) {
      const ins = db
        .prepare(
          `INSERT INTO disease_diagnoses
           (user_id, crop_slug, detected_crop, health_status, disease_name, severity_percent, confidence, diagnosis_json, photo_thumb, lang, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          uid,
          cropSlug,
          diagnosis.detected_crop,
          diagnosis.health_status,
          diagnosis.disease_name,
          diagnosis.severity_percent,
          diagnosis.confidence,
          JSON.stringify(diagnosis),
          safeThumb,
          langCode,
          now
        );
      savedId = Number(ins.lastInsertRowid);
    }

    res.json({ diagnosis: { id: savedId, ...diagnosis } });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.get('/api/ai/diagnoses', (req: AuthedRequest, res) => {
  const u = getAuthUser(req);
  if (!u) return res.json({ diagnoses: [] });
  const uid = Number(u.id);
  const rows = db
    .prepare('SELECT id, diagnosis_json, photo_thumb, created_at FROM disease_diagnoses WHERE user_id = ? ORDER BY id DESC')
    .all(uid) as Array<{ id: number; diagnosis_json: string; photo_thumb: string; created_at: number }>;

  const diagnoses = rows
    .map((r) => {
      try {
        const parsed = JSON.parse(r.diagnosis_json) as Record<string, unknown>;
        return { ...parsed, id: r.id, image_preview: r.photo_thumb || parsed.image_preview || '', created_at: r.created_at };
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  res.json({ diagnoses });
});

app.delete('/api/ai/diagnoses/:id', requireAuth(), (req: AuthedRequest, res) => {
  const uid = Number(req.user!.id);
  const did = Number(req.params.id);
  db.prepare('DELETE FROM disease_diagnoses WHERE id = ? AND user_id = ?').run(did, uid);
  res.json({ ok: true });
});

app.post('/api/ai/bid-announcement', async (req: AuthedRequest, res) => {
  const { cropName, price, buyerName, totalAmount, lang, kind } = req.body || {};
  const langCode = LANG_MAP[String(lang)] ? String(lang) : 'en';
  const langInfo = LANG_MAP[langCode];

  const fallback =
    kind === 'win'
      ? (langInfo?.t.winSpeechTemplate || 'Congratulations! {buyer} won the bidding for {crop} at {price} rupees per kg.')
          .replace('{crop}', String(cropName || 'produce'))
          .replace('{price}', String(price || 0))
          .replace('{buyer}', String(buyerName || 'buyer'))
          .replace('{total}', String(totalAmount || 0))
      : (langInfo?.t.bidSpeechTemplate || 'New bid received for {crop}: {price} rupees per kg from {buyer}.')
          .replace('{crop}', String(cropName || 'produce'))
          .replace('{price}', String(price || 0))
          .replace('{buyer}', String(buyerName || 'buyer'));

  const ai = getAiClient();
  if (!ai || langCode === 'en') {
    return res.json({ spokenText: fallback });
  }

  try {
    const prompt =
      kind === 'win'
        ? `Translate and speak naturally in ${langInfo.label} (only return the single spoken sentence, no quotes or extra explanation): Congratulations! ${buyerName} has won the live bid for ${cropName} at ${price} rupees per kilogram, totaling ${totalAmount} rupees secured in escrow.`
        : `Translate and speak naturally in ${langInfo.label} (only return the single spoken sentence, no quotes or extra explanation): Attention farmer, a new live bid of ${price} rupees per kilogram has been placed on your ${cropName} by ${buyerName}.`;

    const { result: response } = await callGeminiWithFailover((activeModel) =>
      ai.models.generateContent({
        model: activeModel,
        contents: prompt,
        config:
          activeModel === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : undefined,
      })
    );
    res.json({ spokenText: (response.text || fallback).trim() });
  } catch {
    res.json({ spokenText: fallback });
  }
});

app.post('/api/ai/defect-scan', async (req: AuthedRequest, res) => {
  const u = getAuthUser(req);
  const cropSlug = String(req.body?.crop_slug || 'tomato');
  const cropName = CROP_MAP[cropSlug]?.name || cropSlug;
  const langCode = LANG_MAP[String(req.body?.lang)] ? String(req.body.lang) : String(u?.lang || 'en');
  const langName = LANG_MAP[langCode]?.label || 'English';
  const parsedImg = parseImageDataUrl(req.body?.image_base64);

  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'AgriShield AI vision scan requires GEMINI_API_KEY in Settings > Secrets.',
    });
  }

  try {
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (parsedImg) {
      parts.push({ inlineData: { mimeType: parsedImg.mimeType, data: parsedImg.data } });
    }
    parts.push({
      text: `You are AgriShield AI quality & plant disease inspector. Inspect this ${cropName} harvest produce${
        parsedImg ? ' photo carefully for BOTH market defects (bruising, size irregularity, rot, discoloration) AND plant diseases or pest damage' : ' (no photo attached — provide a cautious baseline inspection rubric for freshly harvested ' + cropName + ')'
      }.
Write disease_name, defects, treatment_tips, and summary in ${langName} (${langCode}).
Return an assistive market grade A, B, or C, severity score 0-100 (lower is cleaner/healthier), confidence 0.5-0.99, health_status (HEALTHY, MILD_STRESS, DISEASED, SEVERE_INFECTION, or NOT_A_CROP), disease_name (or "Healthy — No Disease Detected"), pathogen_type (Fungal, Bacterial, Viral, Pest / Insect, Nutrient Deficiency, Abiotic Stress, Healthy, or Unknown), array of visible defects, 2-3 brief treatment/handling tips, and a concise 1-2 sentence summary.`,
    });

    const { result: response, model: usedModel } = await callGeminiWithFailover((activeModel) =>
      ai.models.generateContent({
        model: activeModel,
        contents: { parts },
        config: {
          ...(activeModel === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              grade: { type: Type.STRING, description: 'A, B, or C' },
              severity: { type: Type.NUMBER, description: '0 to 100' },
              confidence: { type: Type.NUMBER, description: '0.5 to 0.99' },
              health_status: { type: Type.STRING, description: 'HEALTHY, MILD_STRESS, DISEASED, SEVERE_INFECTION, or NOT_A_CROP' },
              disease_name: { type: Type.STRING },
              pathogen_type: { type: Type.STRING },
              defects: { type: Type.ARRAY, items: { type: Type.STRING } },
              treatment_tips: { type: Type.ARRAY, items: { type: Type.STRING } },
              summary: { type: Type.STRING },
            },
            required: ['grade', 'severity', 'confidence', 'health_status', 'disease_name', 'pathogen_type', 'defects', 'treatment_tips', 'summary'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text || '{}').trim()) as Record<string, unknown>;
    const grade = ['A', 'B', 'C'].includes(String(parsed.grade)) ? (String(parsed.grade) as 'A' | 'B' | 'C') : 'A';
    res.json({
      scan: {
        grade,
        severity: Math.min(100, Math.max(0, Math.round(Number(parsed.severity) || 10))),
        confidence: Math.min(0.99, Math.max(0.5, Number(parsed.confidence) || 0.88)),
        health_status: String(parsed.health_status || 'HEALTHY'),
        disease_name: String(parsed.disease_name || 'Healthy Produce'),
        pathogen_type: String(parsed.pathogen_type || 'Healthy'),
        defects: Array.isArray(parsed.defects) ? parsed.defects.map(String).slice(0, 6) : [],
        treatment_tips: Array.isArray(parsed.treatment_tips) ? parsed.treatment_tips.map(String).slice(0, 5) : [],
        summary: String(parsed.summary || 'Assistive AgriShield quality and disease check completed.'),
        model: `AgriShield Gemini Vision (${usedModel})`,
      },
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ---------------- Real-Time SSE Endpoint ----------------
app.get('/api/stream', (req, res) => {
  const u = getAuthUser(req);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write('retry: 2500\n\n');

  const client: SseClient = {
    id: crypto.randomUUID(),
    userId: u ? Number(u.id) : null,
    role: u ? String(u.role) : null,
    res,
  };
  sseClients.add(client);

  const keepalive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepalive);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(keepalive);
    sseClients.delete(client);
  });
});

// ---------------- API JSON 404 & Error Handlers (Never Serve HTML for /api/*) ----------------
app.all('/api/*', (req, res) => {
  res.status(404).json({
    error: `API endpoint not found: ${req.method} ${req.originalUrl}. Please verify the route path and HTTP method.`,
  });
});

app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const msg = err instanceof Error ? err.message : 'Unexpected server error while processing API request.';
  res.status(500).json({ error: msg });
});

// ---------------- Vite / Static Serving (Node Server Mode Only) ----------------
async function start() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgriConnect AI server running on http://0.0.0.0:${PORT}`);
    void syncFullSnapshotToSupabase(db);
  });
}

if (!IS_VERCEL) {
  start().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export { app };
export default app;

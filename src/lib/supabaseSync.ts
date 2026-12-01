import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type Database from 'better-sqlite3';

let cachedClient: SupabaseClient | null = null;
let warnedMissing = false;

function stripWrappingQuotes(value: string): string {
  return value.trim().replace(/^["'`]+|["'`]+$/g, '').trim();
}

export function normalizeSupabaseUrl(rawInput: string): string | null {
  const cleaned = stripWrappingQuotes(rawInput);
  if (
    !cleaned ||
    cleaned.includes('YOUR_PROJECT_ID') ||
    cleaned.startsWith('MY_SUPABASE_') ||
    cleaned.startsWith('eyJ') ||
    cleaned.startsWith('sb_secret_') ||
    cleaned.startsWith('sb_publishable_')
  ) {
    return null;
  }

  // 1. Supabase Dashboard / Management API URLs:
  //    https://supabase.com/dashboard/project/<ref>/...
  //    https://app.supabase.com/project/<ref>/...
  //    https://api.supabase.com/v1/projects/<ref>/...
  const dashboardMatch = cleaned.match(/supabase\.com\/(?:dashboard\/)?(?:v1\/)?projects?\/([a-z0-9]{10,40})/i);
  if (dashboardMatch) {
    return `https://${dashboardMatch[1].toLowerCase()}.supabase.co`;
  }

  // 2. Direct Postgres / Pooler connection strings:
  //    postgresql://postgres.<ref>:pass@aws-0-...pooler.supabase.com:6543/postgres
  //    postgresql://postgres:pass@db.<ref>.supabase.co:5432/postgres
  const poolerMatch = cleaned.match(/postgres\.([a-z0-9]{10,40})(?:[:@])/i);
  if (poolerMatch) {
    return `https://${poolerMatch[1].toLowerCase()}.supabase.co`;
  }
  const dbHostMatch = cleaned.match(/(?:^|\/\/|@)db\.([a-z0-9]{10,40})\.supabase\.(co|in)\b/i);
  if (dbHostMatch) {
    return `https://${dbHostMatch[1].toLowerCase()}.supabase.${dbHostMatch[2].toLowerCase()}`;
  }

  // 3. Bare Supabase project reference ID (e.g. "abcdefghijklmnopqrst")
  if (/^[a-z0-9]{10,40}$/i.test(cleaned)) {
    return `https://${cleaned.toLowerCase()}.supabase.co`;
  }

  // 4. Full or scheme-less URL (e.g. https://<ref>.supabase.co/rest/v1 -> https://<ref>.supabase.co)
  const candidate = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();

    // Standard Supabase hosted domain (strip any accidental /rest/v1, /auth/v1, /v1, etc.)
    const hostedMatch = host.match(/^(?:db\.)?([a-z0-9-]+)\.supabase\.(co|in)$/);
    if (hostedMatch) {
      return `https://${hostedMatch[1]}.supabase.${hostedMatch[2]}`;
    }

    // Ignore non-API supabase.com pages that didn't include a project ref
    if (host === 'supabase.com' || host.endsWith('.supabase.com')) {
      return null;
    }

    // Custom / self-hosted Supabase URL: strip trailing /rest/v1, /auth/v1, /storage/v1, /realtime/v1, or trailing slashes
    const cleanPath = parsed.pathname
      .replace(/\/(rest|auth|storage|realtime|graphql|functions)\/v\d+\/?.*$/i, '')
      .replace(/\/+$/, '');
    return `${parsed.protocol}//${parsed.host}${cleanPath}`;
  } catch {
    return null;
  }
}

function resolveSupabaseConfig(): { url: string; key: string } | null {
  const rawUrl = stripWrappingQuotes(process.env.SUPABASE_URL || '');
  const rawProjectId = stripWrappingQuotes(process.env.SUPABASE_PROJECT_ID || '');
  const url = normalizeSupabaseUrl(rawUrl) || normalizeSupabaseUrl(rawProjectId);

  const key = stripWrappingQuotes(
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.SUPABASE_KEY ||
      ''
  );

  if (!url || !key || key.startsWith('MY_SUPABASE_')) {
    return null;
  }
  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  return resolveSupabaseConfig() !== null;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient) return cachedClient;
  const cfg = resolveSupabaseConfig();
  if (!cfg) {
    if (!warnedMissing) {
      warnedMissing = true;
      console.info(
        '[Supabase] Valid SUPABASE_URL (https://<project-ref>.supabase.co) and SUPABASE_SERVICE_ROLE_KEY not configured yet; running with local SQLite until secrets are set.'
      );
    }
    return null;
  }
  cachedClient = createClient(cfg.url, cfg.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedClient;
}

function parseJsonSafe(raw: unknown, fallback: unknown): unknown {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function mapUserRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    role: String(row.role),
    name: String(row.name),
    phone: String(row.phone),
    password_hash: String(row.password_hash),
    lang: String(row.lang || 'en'),
    district_id: String(row.district_id || 'bengaluru-rural'),
    village: String(row.village || ''),
    lat: Number(row.lat || 13.0827),
    lng: Number(row.lng || 77.5877),
    show_exact_location: Boolean(row.show_exact_location),
    show_phone_public: Boolean(row.show_phone_public),
    photo_url: String(row.photo_url || ''),
    bio: String(row.bio || ''),
    verified: Boolean(row.verified),
    trust_score: Number(row.trust_score || 72),
    points: Number(row.points || 0),
    balance: Number(row.balance || 0),
    held: Number(row.held || 0),
    farm_size_acres: Number(row.farm_size_acres || 0),
    irrigation_type: String(row.irrigation_type || ''),
    farming_type: String(row.farming_type || ''),
    crops_grown: parseJsonSafe(row.crops_grown, []),
    buyer_type: String(row.buyer_type || ''),
    gst_number: String(row.gst_number || ''),
    buying_preferences: parseJsonSafe(row.buying_preferences, []),
    created_at: Number(row.created_at || Date.now()),
  };
}

function mapListingRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    farmer_id: Number(row.farmer_id),
    crop_slug: String(row.crop_slug),
    variety: String(row.variety || ''),
    qty: Number(row.qty),
    unit: String(row.unit || 'kg'),
    grade: String(row.grade || 'A'),
    reserve_price: Number(row.reserve_price),
    expected_price: Number(row.expected_price),
    district_id: String(row.district_id),
    harvest_date: String(row.harvest_date),
    status: String(row.status),
    closes_at: Number(row.closes_at),
    scan_json: parseJsonSafe(row.scan_json, {}),
    passport_hash: String(row.passport_hash),
    photo_url: String(row.photo_url || ''),
    created_at: Number(row.created_at || Date.now()),
  };
}

function mapWishlistRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    buyer_id: Number(row.buyer_id),
    listing_id: Number(row.listing_id),
    saved_price: Number(row.saved_price),
    notify_price_drop: Boolean(row.notify_price_drop),
    created_at: Number(row.created_at || Date.now()),
  };
}

// Maps local SQLite auto-increment IDs -> remote Supabase PostgreSQL IDs
// so re-seeded or reset local databases never collide on unique keys like users_phone_key.
const userIdMap = new Map<number, number>();
const orderIdMap = new Map<number, number>();
const bidIdMap = new Map<number, number>();

function mapUid(localId: unknown): number {
  const num = Number(localId);
  return userIdMap.get(num) ?? num;
}

function mapOid(localId: unknown): number | null {
  if (localId === null || localId === undefined) return null;
  const num = Number(localId);
  if (!Number.isFinite(num) || num <= 0) return null;
  return orderIdMap.get(num) ?? num;
}

function mapBidId(localId: unknown): number {
  const num = Number(localId);
  return bidIdMap.get(num) ?? num;
}

async function getMaxRemoteId(sb: SupabaseClient, table: string): Promise<number> {
  const { data } = await sb.from(table).select('id').order('id', { ascending: false }).limit(1);
  if (data && data.length > 0 && Number.isFinite(Number(data[0].id))) {
    return Number(data[0].id);
  }
  return 0;
}

async function upsertRows(table: string, rows: Record<string, unknown>[], onConflict = 'id'): Promise<boolean> {
  if (!rows.length) return true;
  const sb = getSupabaseClient();
  if (!sb) return false;
  try {
    const { error } = await sb.from(table).upsert(rows, { onConflict });
    if (error) {
      console.error(`[Supabase] Upsert to ${table} failed:`, error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[Supabase] Network error syncing ${table}:`, err instanceof Error ? err.message : err);
    return false;
  }
}

async function upsertUsersSafe(rawRows: Record<string, unknown>[]): Promise<boolean> {
  if (!rawRows.length) return true;
  const sb = getSupabaseClient();
  if (!sb) return false;

  // Deduplicate input batch by phone (keep last occurrence)
  const byPhoneInput = new Map<string, ReturnType<typeof mapUserRow>>();
  for (const r of rawRows) {
    const mapped = mapUserRow(r);
    if (mapped.phone) byPhoneInput.set(mapped.phone, mapped);
  }
  const users = Array.from(byPhoneInput.values());
  if (!users.length) return true;

  try {
    const phones = users.map((u) => u.phone);
    const localIds = users.map((u) => u.id);

    const [{ data: existingByPhone, error: phoneErr }, { data: existingById, error: idErr }] = await Promise.all([
      sb.from('users').select('id, phone').in('phone', phones),
      sb.from('users').select('id, phone').in('id', localIds),
    ]);

    if (phoneErr) {
      console.error('[Supabase] Failed querying users by phone:', phoneErr.message);
      return false;
    }
    if (idErr) {
      console.error('[Supabase] Failed querying users by id:', idErr.message);
      return false;
    }

    const phoneToRemoteId = new Map<string, number>();
    const occupiedRemoteIds = new Set<number>();

    for (const row of existingByPhone || []) {
      const rid = Number(row.id);
      const phone = String(row.phone);
      phoneToRemoteId.set(phone, rid);
      occupiedRemoteIds.add(rid);
    }
    for (const row of existingById || []) {
      occupiedRemoteIds.add(Number(row.id));
    }

    // Determine if we need fresh IDs for any new-phone users whose local ID is already taken in Supabase
    const needsFreshIds = users.some((u) => !phoneToRemoteId.has(u.phone) && occupiedRemoteIds.has(u.id));
    let nextFreeId = 0;
    if (needsFreshIds) {
      const maxRemote = await getMaxRemoteId(sb, 'users');
      const maxLocal = Math.max(0, ...localIds, ...Array.from(occupiedRemoteIds));
      nextFreeId = Math.max(maxRemote, maxLocal) + 1;
    }

    const prepared: ReturnType<typeof mapUserRow>[] = [];
    for (const u of users) {
      const existingRemoteId = phoneToRemoteId.get(u.phone);
      if (existingRemoteId !== undefined) {
        userIdMap.set(u.id, existingRemoteId);
        prepared.push({ ...u, id: existingRemoteId });
      } else {
        let assignedId = u.id;
        if (occupiedRemoteIds.has(assignedId)) {
          if (nextFreeId <= 0) {
            const maxRemote = await getMaxRemoteId(sb, 'users');
            nextFreeId = Math.max(maxRemote, ...Array.from(occupiedRemoteIds)) + 1;
          }
          assignedId = nextFreeId++;
        }
        occupiedRemoteIds.add(assignedId);
        userIdMap.set(u.id, assignedId);
        prepared.push({ ...u, id: assignedId });
      }
    }

    const { error } = await sb.from('users').upsert(prepared, { onConflict: 'id' });
    if (!error) return true;

    // Self-healing per-row fallback in case of a race condition on phone or id
    let allOk = true;
    for (const u of users) {
      const { data: match } = await sb.from('users').select('id').eq('phone', u.phone).maybeSingle();
      if (match && Number.isFinite(Number(match.id))) {
        const rid = Number(match.id);
        userIdMap.set(u.id, rid);
        const { id: _ignore, ...updateFields } = u;
        const { error: updErr } = await sb.from('users').update(updateFields).eq('id', rid);
        if (updErr) {
          console.error(`[Supabase] Update user phone=${u.phone} failed:`, updErr.message);
          allOk = false;
        }
      } else {
        const freshId = (await getMaxRemoteId(sb, 'users')) + 1;
        const targetId = Math.max(u.id, freshId);
        userIdMap.set(u.id, targetId);
        const { error: insErr } = await sb.from('users').upsert([{ ...u, id: targetId }], { onConflict: 'id' });
        if (insErr) {
          console.error(`[Supabase] Insert user phone=${u.phone} failed:`, insErr.message);
          allOk = false;
        }
      }
    }
    return allOk;
  } catch (err) {
    console.error('[Supabase] Network error syncing users:', err instanceof Error ? err.message : err);
    return false;
  }
}

async function upsertBidsSafe(rawRows: Record<string, unknown>[]): Promise<boolean> {
  if (!rawRows.length) return true;
  const sb = getSupabaseClient();
  if (!sb) return false;

  try {
    const remapped = rawRows.map((row) => ({
      ...row,
      id: Number(row.id),
      listing_id: Number(row.listing_id),
      buyer_id: mapUid(row.buyer_id),
    }));

    const keys = remapped
      .map((r) => (typeof (r as Record<string, unknown>).idempotency_key === 'string' ? String((r as Record<string, unknown>).idempotency_key) : ''))
      .filter(Boolean);

    const keyToRemoteId = new Map<string, number>();
    const occupiedIds = new Set<number>();

    if (keys.length > 0) {
      const { data: existingByKey } = await sb
        .from('bids')
        .select('id, idempotency_key')
        .in('idempotency_key', keys);
      for (const row of existingByKey || []) {
        if (row.idempotency_key) {
          const rid = Number(row.id);
          keyToRemoteId.set(String(row.idempotency_key), rid);
          occupiedIds.add(rid);
        }
      }
    }

    const prepared = remapped.map((r) => {
      const key = typeof (r as Record<string, unknown>).idempotency_key === 'string' ? String((r as Record<string, unknown>).idempotency_key) : '';
      const existingRemoteId = key ? keyToRemoteId.get(key) : undefined;
      if (existingRemoteId !== undefined) {
        bidIdMap.set(r.id, existingRemoteId);
        return { ...r, id: existingRemoteId };
      }
      bidIdMap.set(r.id, r.id);
      return r;
    });

    return await upsertRows('bids', prepared);
  } catch (err) {
    console.error('[Supabase] Network error syncing bids:', err instanceof Error ? err.message : err);
    return false;
  }
}

async function upsertOrdersSafe(rawRows: Record<string, unknown>[]): Promise<boolean> {
  if (!rawRows.length) return true;
  const sb = getSupabaseClient();
  if (!sb) return false;

  try {
    const remapped = rawRows.map((row) => ({
      ...row,
      id: Number(row.id),
      txn_id: String(row.txn_id),
      listing_id: Number(row.listing_id),
      bid_id: mapBidId(row.bid_id),
      farmer_id: mapUid(row.farmer_id),
      buyer_id: mapUid(row.buyer_id),
    }));

    const txnIds = remapped.map((r) => r.txn_id).filter(Boolean);
    const localIds = remapped.map((r) => r.id);

    const [{ data: existingByTxn }, { data: existingById }] = await Promise.all([
      sb.from('orders').select('id, txn_id').in('txn_id', txnIds),
      sb.from('orders').select('id, txn_id').in('id', localIds),
    ]);

    const txnToRemoteId = new Map<string, number>();
    const occupiedIds = new Set<number>();

    for (const row of existingByTxn || []) {
      const rid = Number(row.id);
      txnToRemoteId.set(String(row.txn_id), rid);
      occupiedIds.add(rid);
    }
    for (const row of existingById || []) {
      occupiedIds.add(Number(row.id));
    }

    let nextFreeId = 0;
    const prepared = [];
    for (const r of remapped) {
      const existingRemoteId = txnToRemoteId.get(r.txn_id);
      if (existingRemoteId !== undefined) {
        orderIdMap.set(r.id, existingRemoteId);
        prepared.push({ ...r, id: existingRemoteId });
      } else {
        let assignedId = r.id;
        if (occupiedIds.has(assignedId)) {
          if (nextFreeId <= 0) {
            const maxRemote = await getMaxRemoteId(sb, 'orders');
            nextFreeId = Math.max(maxRemote, ...Array.from(occupiedIds), ...localIds) + 1;
          }
          assignedId = nextFreeId++;
        }
        occupiedIds.add(assignedId);
        orderIdMap.set(r.id, assignedId);
        prepared.push({ ...r, id: assignedId });
      }
    }

    return await upsertRows('orders', prepared);
  } catch (err) {
    console.error('[Supabase] Network error syncing orders:', err instanceof Error ? err.message : err);
    return false;
  }
}

async function upsertWishlistSafe(rawRows: Record<string, unknown>[]): Promise<boolean> {
  if (!rawRows.length) return true;
  const sb = getSupabaseClient();
  if (!sb) return false;

  try {
    const remapped = rawRows.map((row) => {
      const mapped = mapWishlistRow(row);
      return { ...mapped, buyer_id: mapUid(mapped.buyer_id) };
    });

    const buyerIds = Array.from(new Set(remapped.map((r) => r.buyer_id)));
    const localIds = remapped.map((r) => r.id);

    const [{ data: existingByBuyer }, { data: existingById }] = await Promise.all([
      sb.from('wishlist').select('id, buyer_id, listing_id').in('buyer_id', buyerIds),
      sb.from('wishlist').select('id').in('id', localIds),
    ]);

    const pairToRemoteId = new Map<string, number>();
    const occupiedIds = new Set<number>();

    for (const row of existingByBuyer || []) {
      const rid = Number(row.id);
      pairToRemoteId.set(`${Number(row.buyer_id)}:${Number(row.listing_id)}`, rid);
      occupiedIds.add(rid);
    }
    for (const row of existingById || []) {
      occupiedIds.add(Number(row.id));
    }

    let nextFreeId = 0;
    const prepared = [];
    for (const r of remapped) {
      const pairKey = `${r.buyer_id}:${r.listing_id}`;
      const existingRemoteId = pairToRemoteId.get(pairKey);
      if (existingRemoteId !== undefined) {
        prepared.push({ ...r, id: existingRemoteId });
      } else {
        let assignedId = r.id;
        if (occupiedIds.has(assignedId)) {
          if (nextFreeId <= 0) {
            const maxRemote = await getMaxRemoteId(sb, 'wishlist');
            nextFreeId = Math.max(maxRemote, ...Array.from(occupiedIds), ...localIds) + 1;
          }
          assignedId = nextFreeId++;
        }
        occupiedIds.add(assignedId);
        prepared.push({ ...r, id: assignedId });
      }
    }

    return await upsertRows('wishlist', prepared);
  } catch (err) {
    console.error('[Supabase] Network error syncing wishlist:', err instanceof Error ? err.message : err);
    return false;
  }
}

function mapListingWithRemoteIds(row: Record<string, unknown>) {
  const mapped = mapListingRow(row);
  return { ...mapped, farmer_id: mapUid(mapped.farmer_id) };
}

function mapPaymentWithRemoteIds(row: Record<string, unknown>) {
  return {
    ...row,
    user_id: mapUid(row.user_id),
    order_id: mapOid(row.order_id),
  };
}

function mapBuyingRequestWithRemoteIds(row: Record<string, unknown>) {
  return { ...row, buyer_id: mapUid(row.buyer_id) };
}

function mapReviewWithRemoteIds(row: Record<string, unknown>) {
  return {
    ...row,
    target_user_id: mapUid(row.target_user_id),
    author_user_id: mapUid(row.author_user_id),
  };
}

function mapClaimWithRemoteIds(row: Record<string, unknown>) {
  return {
    ...row,
    order_id: mapOid(row.order_id),
    buyer_id: mapUid(row.buyer_id),
  };
}

function mapShopOrderWithRemoteIds(row: Record<string, unknown>) {
  return { ...row, farmer_id: mapUid(row.farmer_id) };
}

function mapRewardWithRemoteIds(row: Record<string, unknown>) {
  return { ...row, user_id: mapUid(row.user_id) };
}

export async function syncUserById(db: Database.Database, userId: number): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
  if (row) await upsertUsersSafe([row]);
}

export async function syncListingById(db: Database.Database, listingId: number): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const row = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId) as Record<string, unknown> | undefined;
  if (!row) return;
  await syncUserById(db, Number(row.farmer_id));
  await upsertRows('listings', [mapListingWithRemoteIds(row)]);
}

export async function syncBidsForListing(db: Database.Database, listingId: number, userIds: number[] = []): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const bids = db.prepare('SELECT * FROM bids WHERE listing_id = ?').all(listingId) as Record<string, unknown>[];
  const allUserIds = Array.from(
    new Set([
      ...userIds,
      ...bids.map((b) => Number(b.buyer_id)),
    ].filter((id) => Number.isFinite(id) && id > 0))
  );
  if (allUserIds.length) {
    const placeholders = allUserIds.map(() => '?').join(',');
    const userRows = db.prepare(`SELECT * FROM users WHERE id IN (${placeholders})`).all(...allUserIds) as Record<string, unknown>[];
    if (userRows.length) await upsertUsersSafe(userRows);
  }
  await syncListingById(db, listingId);
  if (bids.length) await upsertBidsSafe(bids);
}

export async function syncOrderById(db: Database.Database, orderId: number, extraUserIds: number[] = []): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
  if (!order) return;
  await syncBidsForListing(db, Number(order.listing_id), [
    Number(order.farmer_id),
    Number(order.buyer_id),
    ...extraUserIds,
  ]);
  await upsertOrdersSafe([order]);
  const payments = db.prepare('SELECT * FROM payments WHERE order_id = ?').all(orderId) as Record<string, unknown>[];
  if (payments.length) await upsertRows('payments', payments.map(mapPaymentWithRemoteIds));
}

export async function syncRecentPaymentsForUser(db: Database.Database, userId: number): Promise<void> {
  if (!isSupabaseConfigured()) return;
  await syncUserById(db, userId);
  const payments = db
    .prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC LIMIT 5')
    .all(userId) as Record<string, unknown>[];
  if (payments.length) await upsertRows('payments', payments.map(mapPaymentWithRemoteIds));
}

export async function syncRecentRewardsForUser(db: Database.Database, userId: number): Promise<void> {
  if (!isSupabaseConfigured()) return;
  await syncUserById(db, userId);
  const rows = db
    .prepare('SELECT * FROM reward_ledger WHERE user_id = ? ORDER BY id DESC LIMIT 5')
    .all(userId) as Record<string, unknown>[];
  if (rows.length) await upsertRows('reward_ledger', rows.map(mapRewardWithRemoteIds));
}

export async function syncWishlistUpsert(db: Database.Database, buyerId: number, listingId: number): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const row = db
    .prepare('SELECT * FROM wishlist WHERE buyer_id = ? AND listing_id = ?')
    .get(buyerId, listingId) as Record<string, unknown> | undefined;
  if (!row) return;
  await syncUserById(db, buyerId);
  await syncListingById(db, listingId);
  await upsertWishlistSafe([row]);
}

export async function syncWishlistDelete(buyerId: number, listingId: number): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    const remoteBuyerId = mapUid(buyerId);
    const { error } = await sb.from('wishlist').delete().eq('buyer_id', remoteBuyerId).eq('listing_id', listingId);
    if (error) console.error('[Supabase] Delete wishlist failed:', error.message);
  } catch (err) {
    console.error('[Supabase] Network error deleting wishlist:', err instanceof Error ? err.message : err);
  }
}

export async function syncBuyingRequestById(db: Database.Database, requestId: number): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const row = db
    .prepare('SELECT * FROM buying_requests WHERE id = ?')
    .get(requestId) as Record<string, unknown> | undefined;
  if (!row) return;
  await syncUserById(db, Number(row.buyer_id));
  await upsertRows('buying_requests', [mapBuyingRequestWithRemoteIds(row)]);
}

export async function syncReviewById(db: Database.Database, reviewId: number): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const row = db.prepare('SELECT * FROM reviews WHERE id = ?').get(reviewId) as Record<string, unknown> | undefined;
  if (!row) return;
  await syncUserById(db, Number(row.target_user_id));
  await syncUserById(db, Number(row.author_user_id));
  await upsertRows('reviews', [mapReviewWithRemoteIds(row)]);
}

export async function syncClaimByOrderId(db: Database.Database, orderId: number): Promise<void> {
  if (!isSupabaseConfigured()) return;
  await syncOrderById(db, orderId);
  const claims = db.prepare('SELECT * FROM claims WHERE order_id = ?').all(orderId) as Record<string, unknown>[];
  if (claims.length) await upsertRows('claims', claims.map(mapClaimWithRemoteIds));
}

export async function syncShopOrderById(db: Database.Database, shopOrderId: number): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const row = db
    .prepare('SELECT * FROM shop_orders WHERE id = ?')
    .get(shopOrderId) as Record<string, unknown> | undefined;
  if (!row) return;
  await syncUserById(db, Number(row.farmer_id));
  const product = db.prepare('SELECT * FROM shop_products WHERE id = ?').get(Number(row.product_id)) as
    | Record<string, unknown>
    | undefined;
  if (product) await upsertRows('shop_products', [product]);
  await upsertRows('shop_orders', [mapShopOrderWithRemoteIds(row)]);
  await syncRecentRewardsForUser(db, Number(row.farmer_id));
}

export async function syncFullSnapshotToSupabase(db: Database.Database): Promise<void> {
  if (!isSupabaseConfigured()) return;
  console.info('[Supabase] Syncing AgriConnect tables to Supabase PostgreSQL...');
  const users = db.prepare('SELECT * FROM users').all() as Record<string, unknown>[];
  const usersOk = await upsertUsersSafe(users);
  if (!usersOk) {
    console.warn('[Supabase] Stopping initial snapshot sync until Supabase URL, key, and schema tables are ready.');
    return;
  }

  const shopProducts = db.prepare('SELECT * FROM shop_products').all() as Record<string, unknown>[];
  await upsertRows('shop_products', shopProducts);

  const listings = (db.prepare('SELECT * FROM listings').all() as Record<string, unknown>[]).map(mapListingWithRemoteIds);
  await upsertRows('listings', listings);

  const bids = db.prepare('SELECT * FROM bids').all() as Record<string, unknown>[];
  await upsertBidsSafe(bids);

  const orders = db.prepare('SELECT * FROM orders').all() as Record<string, unknown>[];
  await upsertOrdersSafe(orders);

  const payments = (db.prepare('SELECT * FROM payments').all() as Record<string, unknown>[]).map(mapPaymentWithRemoteIds);
  await upsertRows('payments', payments);

  const wishlist = db.prepare('SELECT * FROM wishlist').all() as Record<string, unknown>[];
  await upsertWishlistSafe(wishlist);

  const buyingRequests = (db.prepare('SELECT * FROM buying_requests').all() as Record<string, unknown>[]).map(
    mapBuyingRequestWithRemoteIds
  );
  await upsertRows('buying_requests', buyingRequests);

  const reviews = (db.prepare('SELECT * FROM reviews').all() as Record<string, unknown>[]).map(mapReviewWithRemoteIds);
  await upsertRows('reviews', reviews);

  const claims = (db.prepare('SELECT * FROM claims').all() as Record<string, unknown>[]).map(mapClaimWithRemoteIds);
  await upsertRows('claims', claims);

  const shopOrders = (db.prepare('SELECT * FROM shop_orders').all() as Record<string, unknown>[]).map(
    mapShopOrderWithRemoteIds
  );
  await upsertRows('shop_orders', shopOrders);

  const rewards = (db.prepare('SELECT * FROM reward_ledger').all() as Record<string, unknown>[]).map(
    mapRewardWithRemoteIds
  );
  await upsertRows('reward_ledger', rewards);

  console.info('[Supabase] Initial snapshot sync complete.');
}

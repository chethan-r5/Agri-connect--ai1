export type UserRole = 'farmer' | 'buyer';

export interface UserProfile {
  id: number;
  role: UserRole;
  name: string;
  phone: string;
  lang: string;
  district_id: string;
  village: string;
  lat: number;
  lng: number;
  show_exact_location: boolean;
  show_phone_public: boolean;
  photo_url: string;
  bio: string;
  verified: boolean;
  trust_score: number;
  points: number;
  balance: number;
  held: number;
  available: number;
  farm_size_acres: number;
  irrigation_type: string;
  farming_type: string;
  crops_grown: string[];
  buyer_type: string;
  gst_number: string;
  buying_preferences: string[];
  avg_rating: number;
  review_count: number;
  completed_orders: number;
  created_at: number;
}

export interface ScanResult {
  grade: 'A' | 'B' | 'C';
  severity: number;
  confidence: number;
  defects: string[];
  summary: string;
  model: string;
  health_status?: 'HEALTHY' | 'MILD_STRESS' | 'DISEASED' | 'SEVERE_INFECTION' | 'NOT_A_CROP';
  disease_name?: string;
  pathogen_type?: string;
  treatment_tips?: string[];
}

export interface DiseaseDiagnosis {
  id?: number;
  is_plant_or_crop: boolean;
  detected_crop: string;
  health_status: 'HEALTHY' | 'MILD_STRESS' | 'DISEASED' | 'SEVERE_INFECTION' | 'NOT_A_CROP';
  disease_name: string;
  scientific_name: string;
  pathogen_type:
    | 'Fungal'
    | 'Bacterial'
    | 'Viral'
    | 'Pest / Insect'
    | 'Nutrient Deficiency'
    | 'Abiotic Stress'
    | 'Healthy'
    | 'Unknown';
  severity_percent: number;
  confidence: number;
  affected_parts: string[];
  symptoms_observed: string[];
  immediate_actions: string[];
  organic_treatment: string[];
  chemical_treatment: string[];
  prevention_tips: string[];
  harvest_grade_impact: 'A' | 'B' | 'C';
  summary: string;
  disclaimer: string;
  model: string;
  crop_slug?: string;
  lang?: string;
  image_preview?: string;
  created_at?: number;
}

export interface BidItem {
  id: number;
  listing_id: number;
  buyer_id: number;
  buyer_name: string;
  buyer_type: string;
  buyer_trust: number;
  buyer_district: string;
  price: number;
  total_amount: number;
  net_price: number;
  distance_km: number;
  meter: {
    modal: number;
    label: 'Below Market' | 'Fair' | 'Excellent';
    ratio: number;
  };
  status: 'ACTIVE' | 'OUTBID' | 'ACCEPTED' | 'REJECTED';
  created_at: number;
}

export interface ListingItem {
  id: number;
  farmer_id: number;
  farmer_name: string;
  farmer_trust: number;
  farmer_verified: boolean;
  farmer_photo: string;
  crop_slug: string;
  variety: string;
  qty: number;
  unit: string;
  grade: 'A' | 'B' | 'C';
  reserve_price: number;
  expected_price: number;
  district_id: string;
  harvest_date: string;
  status: 'OPEN' | 'SOLD' | 'CLOSED';
  closes_at: number;
  scan: ScanResult;
  passport_hash: string;
  photo_url: string;
  top_bid: number | null;
  top_bidder: string | null;
  bid_count: number;
  modal_price: number;
  bids?: BidItem[];
  created_at: number;
}

export interface OrderItem {
  id: number;
  txn_id: string;
  listing_id: number;
  bid_id: number;
  farmer_id: number;
  farmer_name: string;
  buyer_id: number;
  buyer_name: string;
  crop_slug: string;
  district_id: string;
  qty: number;
  unit_price: number;
  amount: number;
  payment_method: string;
  state:
    | 'FUNDS_HELD'
    | 'DISPATCHED'
    | 'INSPECTION_WINDOW'
    | 'FUNDS_RELEASED'
    | 'UNDER_REVIEW'
    | 'RESOLVED_REFUND';
  inspect_until: number | null;
  dispatch_note: string;
  passport_hash: string;
  created_at: number;
  updated_at: number;
}

export interface PaymentRecord {
  id: number;
  txn_id: string;
  user_id: number;
  counterparty_name: string;
  order_id: number | null;
  product_name: string;
  kind:
    | 'WALLET_TOPUP'
    | 'ESCROW_PAYMENT'
    | 'ESCROW_RECEIVED'
    | 'ESCROW_PENDING'
    | 'REFUND'
    | 'SHOP_REDEMPTION';
  amount: number;
  payment_method: string;
  status: 'COMPLETED' | 'PENDING' | 'REFUNDED' | 'HELD';
  hash: string;
  created_at: number;
}

export interface WishlistItem {
  id: number;
  listing_id: number;
  saved_price: number;
  price_changed: boolean;
  price_delta: number;
  notify_price_drop: boolean;
  created_at: number;
  listing: ListingItem;
}

export interface NearbyEntity {
  id: number;
  role: UserRole;
  name: string;
  district_id: string;
  area_label: string;
  approx_lat: number;
  approx_lng: number;
  is_approximate: boolean;
  distance_km: number;
  verified: boolean;
  trust_score: number;
  avg_rating: number;
  photo_url: string;
  crops: string[];
  active_listings: ListingItem[];
  buyer_type: string;
  farming_type: string;
  phone_public: string | null;
}

export interface BuyingRequest {
  id: number;
  buyer_id: number;
  buyer_name: string;
  buyer_type: string;
  crop_slug: string;
  qty: number;
  target_price: number;
  district_id: string;
  notes: string;
  status: 'OPEN' | 'FULFILLED';
  created_at: number;
}

export interface ReviewItem {
  id: number;
  target_user_id: number;
  author_user_id: number;
  author_name: string;
  author_role: UserRole;
  rating: number;
  comment: string;
  created_at: number;
}

export interface ShopProduct {
  id: number;
  name: string;
  category: string;
  price: number;
  mrp: number;
  sponsor: string;
  crop_tag: string;
  stock: number;
}

export interface ShopOrder {
  id: number;
  product_name: string;
  points_used: number;
  discount: number;
  paid_amount: number;
  voucher_code: string;
  status: string;
  created_at: number;
}

export interface BidWinEvent {
  orderId: number;
  txnId: string;
  listingId: number;
  cropSlug: string;
  cropName: string;
  qty: number;
  unitPrice: number;
  totalAmount: number;
  winnerBuyerId: number;
  winnerBuyerName: string;
  farmerId: number;
  farmerName: string;
  districtName: string;
  pointsAwarded: number;
  timestamp: number;
}

export interface LiveBidEvent {
  listingId: number;
  cropSlug: string;
  cropName: string;
  districtName: string;
  bidId: number;
  price: number;
  totalAmount: number;
  buyerId: number;
  buyerName: string;
  farmerId: number;
  farmerName: string;
  meterLabel: string;
  timestamp: number;
}

export interface InvoiceDocument {
  invoice_number: string;
  order_id: number;
  txn_id: string;
  issued_at: number;
  updated_at: number;
  order_state: OrderItem['state'];
  payment_method: string;
  payment_status: string;
  seller: {
    id: number;
    name: string;
    district: string;
    state: string;
    village: string;
    phone: string;
    verified: boolean;
  };
  buyer: {
    id: number;
    name: string;
    buyer_type: string;
    gst_number: string;
    district: string;
    state: string;
    phone: string;
  };
  item: {
    crop_slug: string;
    crop_name: string;
    variety: string;
    grade: string;
    hsn_code: string;
    harvest_date: string;
    qty: number;
    unit: string;
    unit_price: number;
    subtotal: number;
    commission_pct: number;
    commission_amount: number;
    gst_pct: number;
    gst_amount: number;
    gst_note: string;
    total_amount: number;
  };
  passport_hash: string;
  ledger_hash: string;
  dispatch_note: string;
}

export interface TransactionReport {
  report_id: string;
  generated_at: number;
  period_label: string;
  account: {
    id: number;
    name: string;
    role: UserRole;
    district: string;
    state: string;
    gst_number: string;
  };
  filters: {
    q: string;
    status: string;
    from: string;
    to: string;
  };
  ledger_valid: boolean;
  summary: {
    totalTransactions: number;
    totalOrders: number;
    totalQtyKg: number;
    totalVolume: number;
    completedAmount: number;
    pendingEscrowAmount: number;
    refundedAmount: number;
    topupAmount: number;
    farmerCommissionSaved: number;
  };
  crop_breakdown: Array<{
    crop_slug: string;
    crop_name: string;
    order_count: number;
    total_qty_kg: number;
    total_amount: number;
    avg_rate: number;
  }>;
  monthly_breakdown: Array<{
    month: string;
    count: number;
    completed: number;
    pending: number;
    refunded: number;
  }>;
  method_breakdown: Array<{
    method: string;
    count: number;
    total_amount: number;
  }>;
  payments: PaymentRecord[];
}

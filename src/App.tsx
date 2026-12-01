import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe, LogOut, Menu, Volume2, VolumeX, X } from 'lucide-react';
import { apiRequest, buildApiUrl, setMemoryToken } from './api';
import { AuthPortals } from './components/AuthPortals';
import { BidWinnerModal } from './components/BidWinnerModal';
import { CropDoctorView } from './components/CropDoctorView';
import { KisanMitraWidget } from './components/KisanMitraWidget';
import { MarketIntelView } from './components/MarketIntelView';
import { MarketplaceView } from './components/MarketplaceView';
import { NearbyDiscoveryView } from './components/NearbyDiscoveryView';
import { OrdersEscrowView } from './components/OrdersEscrowView';
import { PaymentHistoryView } from './components/PaymentHistoryView';
import { ProfileView, PublicProfileModal } from './components/ProfileView';
import { RewardsShopView } from './components/RewardsShopView';
import { SeasonalCropsView } from './components/SeasonalCropsView';
import { SellProduceView } from './components/SellProduceView';
import { UserGuideView } from './components/UserGuideView';
import { WishlistView } from './components/WishlistView';
import { BRAND_ASSETS } from './data/crops';
import { getCropName, LANG_MAP, LANGUAGES, translate } from './data/i18n';
import type {
  BidWinEvent,
  ListingItem,
  LiveBidEvent,
  OrderItem,
  UserProfile,
  WishlistItem,
} from './types';
import { playBidWinFanfare, playNewBidChime, speakInLanguage } from './utils/sound';

type NavTab =
  | 'market'
  | 'sell'
  | 'doctor'
  | 'nearby'
  | 'seasonal'
  | 'wishlist'
  | 'orders'
  | 'payments'
  | 'intel'
  | 'rewards'
  | 'profile'
  | 'guide';

interface ToastMessage {
  id: number;
  text: string;
  isError?: boolean;
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [lang, setLang] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('agriconnect_lang');
      if (saved && LANG_MAP[saved]) return saved;
    } catch {
      // Ignore storage access errors
    }
    return 'en';
  });
  const [activeTab, setActiveTab] = useState<NavTab>('market');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [voiceAlertsEnabled, setVoiceAlertsEnabled] = useState(true);

  const [listings, setListings] = useState<ListingItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [recentBids, setRecentBids] = useState<LiveBidEvent[]>([]);
  const [focusListingId, setFocusListingId] = useState<number | null>(null);

  const [winEvent, setWinEvent] = useState<BidWinEvent | null>(null);
  const [winSpokenText, setWinSpokenText] = useState('');
  const [inspectedProfileId, setInspectedProfileId] = useState<number | null>(null);
  const [guestDoctorTab, setGuestDoctorTab] = useState<'diagnosis' | 'mitra' | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const langRef = useRef(lang);
  langRef.current = lang;
  const userRef = useRef(user);
  userRef.current = user;
  const voiceRef = useRef(voiceAlertsEnabled);
  voiceRef.current = voiceAlertsEnabled;
  const seenWinIdsRef = useRef<Set<number>>(new Set());

  const notify = useCallback((text: string, isError = false) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, text, isError }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4800);
  }, []);

  // Sync HTML lang + RTL direction for Urdu, Kashmiri, Sindhi + persist selection
  useEffect(() => {
    const pack = LANG_MAP[lang] || LANG_MAP.en;
    document.documentElement.lang = pack.code;
    document.documentElement.dir = pack.rtl ? 'rtl' : 'ltr';
    try {
      window.localStorage.setItem('agriconnect_lang', pack.code);
    } catch {
      // Ignore storage access errors
    }
  }, [lang]);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/me');
      setUser(res.user);
    } catch {
      // Session expired or not logged in
    }
  }, []);

  const refreshListings = useCallback(async () => {
    try {
      const res = await apiRequest<{ listings: ListingItem[] }>('/listings?status=OPEN');
      setListings(res.listings || []);
    } catch {
      // Ignore transient network hiccup
    }
  }, []);

  const refreshOrders = useCallback(async () => {
    try {
      const res = await apiRequest<{ orders: OrderItem[] }>('/orders');
      setOrders(res.orders || []);
    } catch {
      // Ignore if unauthenticated
    }
  }, []);

  const refreshWishlist = useCallback(async (role?: string) => {
    if (role !== 'buyer') {
      setWishlist([]);
      return;
    }
    try {
      const res = await apiRequest<{ items: WishlistItem[] }>('/wishlist');
      setWishlist(res.items || []);
    } catch {
      // Ignore
    }
  }, []);

  const refreshAll = useCallback(() => {
    refreshListings();
    refreshOrders();
    refreshProfile();
    if (userRef.current?.role === 'buyer') {
      refreshWishlist('buyer');
    }
  }, [refreshListings, refreshOrders, refreshProfile, refreshWishlist]);

  // Initial session check on mount
  useEffect(() => {
    let active = true;
    apiRequest<{ user: UserProfile }>('/me')
      .then((res) => {
        if (!active) return;
        setUser(res.user);
        try {
          const saved = window.localStorage.getItem('agriconnect_lang');
          if (!saved && res.user.lang && LANG_MAP[res.user.lang]) {
            setLang(res.user.lang);
          }
        } catch {
          if (res.user.lang && LANG_MAP[res.user.lang]) setLang(res.user.lang);
        }
      })
      .catch(() => {
        // Not signed in
      })
      .finally(() => {
        if (active) setBooting(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load workspace data when user signs in
  useEffect(() => {
    if (!user) return;
    refreshListings();
    refreshOrders();
    refreshWishlist(user.role);
  }, [user?.id, user?.role, refreshListings, refreshOrders, refreshWishlist]);

  const announceWin = useCallback(async (ev: BidWinEvent) => {
    if (seenWinIdsRef.current.has(ev.orderId)) return;
    seenWinIdsRef.current.add(ev.orderId);

    const activeLang = langRef.current;
    const localizedCrop = getCropName(ev.cropSlug, activeLang);
    playBidWinFanfare();
    let spoken = (LANG_MAP[activeLang]?.t.winSpeechTemplate || LANG_MAP.en.t.winSpeechTemplate)
      .replace('{crop}', localizedCrop)
      .replace('{price}', String(ev.unitPrice))
      .replace('{buyer}', ev.winnerBuyerName)
      .replace('{total}', String(ev.totalAmount));

    setWinSpokenText(spoken);
    setWinEvent(ev);

    try {
      const aiRes = await apiRequest<{ spokenText: string }>('/ai/bid-announcement', {
        method: 'POST',
        body: {
          kind: 'win',
          cropName: localizedCrop,
          price: ev.unitPrice,
          buyerName: ev.winnerBuyerName,
          totalAmount: ev.totalAmount,
          lang: activeLang,
        },
      });
      if (aiRes.spokenText) {
        spoken = aiRes.spokenText;
        setWinSpokenText(spoken);
      }
    } catch {
      // Fallback already prepared
    }
    if (voiceRef.current) {
      speakInLanguage(spoken, activeLang);
    }
  }, []);

  // Real-time SSE stream for live bidding, AI voice bid announcements, and winner popups
  useEffect(() => {
    if (!user) return;
    const es = new EventSource(buildApiUrl('/stream'));

    es.addEventListener('bid_placed', async (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as LiveBidEvent;
        setRecentBids((prev) => [data, ...prev.slice(0, 14)]);
        refreshListings();

        const current = userRef.current;
        const activeLang = langRef.current;
        const localizedCrop = getCropName(data.cropSlug, activeLang);
        const isTargetFarmer = current?.role === 'farmer' && current.id === data.farmerId;

        if (isTargetFarmer || current?.role === 'farmer') {
          notify(
            `${translate(activeLang, 'newBidAlert')}: ₹${data.price}/kg · ${localizedCrop} · ${data.buyerName}`
          );
        }

        if (voiceRef.current && (isTargetFarmer || current?.id !== data.buyerId)) {
          playNewBidChime();
          let spoken = (LANG_MAP[activeLang]?.t.bidSpeechTemplate || LANG_MAP.en.t.bidSpeechTemplate)
            .replace('{crop}', localizedCrop)
            .replace('{price}', String(data.price))
            .replace('{buyer}', data.buyerName);
          try {
            const aiRes = await apiRequest<{ spokenText: string }>('/ai/bid-announcement', {
              method: 'POST',
              body: {
                kind: 'bid',
                cropName: localizedCrop,
                price: data.price,
                buyerName: data.buyerName,
                lang: activeLang,
              },
            });
            if (aiRes.spokenText) spoken = aiRes.spokenText;
          } catch {
            // Use localized template fallback
          }
          speakInLanguage(spoken, activeLang);
        }
      } catch {
        // Ignore malformed event
      }
    });

    es.addEventListener('bid_won', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as BidWinEvent;
        refreshAll();
        const current = userRef.current;
        if (current && (current.id === data.winnerBuyerId || current.id === data.farmerId)) {
          announceWin(data);
        } else {
          const localizedCrop = getCropName(data.cropSlug, langRef.current);
          notify(`${data.winnerBuyerName} won ${localizedCrop} at ₹${data.unitPrice}/kg!`);
        }
      } catch {
        // Ignore malformed event
      }
    });

    es.addEventListener('listing_created', () => {
      refreshListings();
    });

    es.addEventListener('order_updated', () => {
      refreshOrders();
      refreshProfile();
    });

    return () => {
      es.close();
    };
  }, [user?.id, refreshListings, refreshOrders, refreshProfile, refreshAll, announceWin, notify]);

  const wishlistIds = useMemo(() => new Set(wishlist.map((w) => w.listing_id)), [wishlist]);

  async function handleToggleWishlist(listingId: number) {
    if (!user || user.role !== 'buyer') return;
    try {
      const res = await apiRequest<{ saved: boolean }>(`/wishlist/${listingId}`, {
        method: 'POST',
      });
      notify(res.saved ? 'Saved to your permanent Wishlist.' : 'Removed from Wishlist.');
      refreshWishlist('buyer');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update wishlist.', true);
    }
  }

  async function handleRemoveWishlist(listingId: number) {
    try {
      await apiRequest(`/wishlist/${listingId}`, { method: 'DELETE' });
      notify('Removed from Wishlist.');
      refreshWishlist('buyer');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not remove item.', true);
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore
    }
    setMemoryToken(null);
    setUser(null);
    setActiveTab('market');
    setFocusListingId(null);
    setRecentBids([]);
  }

  function openListingInMarket(listingId: number) {
    setFocusListingId(listingId);
    setActiveTab('market');
    setMobileMenuOpen(false);
  }

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAF8]">
        <div className="flex flex-col items-center gap-3">
          <img
            src={BRAND_ASSETS.logo}
            alt="AgriConnect AI Logo"
            className="h-20 w-20 rounded-2xl border border-emerald-200 object-cover shadow-sm"
          />
          <p className="text-sm font-semibold text-slate-700">Loading AgriConnect AI…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthPortals
          lang={lang}
          setLang={setLang}
          onOpenAiDoctor={(tab = 'diagnosis') => setGuestDoctorTab(tab)}
          onAuthenticated={(u) => {
            setUser(u);
            setGuestDoctorTab(null);
            if (lang === 'en' && u.lang && LANG_MAP[u.lang]) {
              setLang(u.lang);
            }
            setActiveTab('market');
          }}
        />

        {/* Unlimited Public AI Crop Disease Detector & Voice Assistant Modal */}
        {guestDoctorTab && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Unlimited AI Crop Disease Detector and Voice Assistant"
          >
            <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAF8] shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 bg-[#14532D] px-5 py-3.5 text-white">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="text-lg">🩺</span>
                  <div>
                    <h2 className="text-sm font-bold leading-tight">
                      Unlimited AI Crop Disease Detector &amp; Kisan Mitra Voice Assistant
                    </h2>
                    <p className="text-[11px] text-emerald-200">
                      Open access — upload unlimited crop photos or talk continuously in 23 languages
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGuestDoctorTab(null)}
                  aria-label="Close AI Crop Doctor"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-white/85 hover:bg-white/15 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <CropDoctorView
                  user={null}
                  lang={lang}
                  initialTab={guestDoctorTab}
                  notify={notify}
                />
              </div>
            </div>
          </div>
        )}

        {/* Unlimited Floating 23-Language Voice Assistant available everywhere */}
        <KisanMitraWidget
          lang={lang}
          userName="Friend"
          userRole="guest"
          onOpenDoctor={() => setGuestDoctorTab('diagnosis')}
        />

        {/* Toast Notifications */}
        <div
          aria-live="polite"
          className="pointer-events-none fixed left-4 top-4 z-[60] flex flex-col gap-2 sm:left-auto sm:right-5 sm:top-16"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto max-w-sm rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
                t.isError
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : 'border-emerald-200 bg-white text-slate-900'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      </>
    );
  }

  const navItems: Array<{ id: NavTab; symbol: string; label: string; badge?: number }> = [
    { id: 'market', symbol: '🛒', label: translate(lang, 'navMarket') },
    ...(user.role === 'farmer'
      ? [{ id: 'sell' as NavTab, symbol: '🌾', label: translate(lang, 'navSell') }]
      : []),
    { id: 'doctor', symbol: '🩺', label: translate(lang, 'navDoctor') },
    { id: 'nearby', symbol: '📍', label: translate(lang, 'navNearby') },
    { id: 'seasonal', symbol: '🌿', label: translate(lang, 'navSeasonal') },
    ...(user.role === 'buyer'
      ? [{ id: 'wishlist' as NavTab, symbol: '❤️', label: translate(lang, 'navWishlist'), badge: wishlist.length }]
      : []),
    { id: 'orders', symbol: '📦', label: translate(lang, 'navOrders'), badge: orders.length },
    { id: 'payments', symbol: '💳', label: translate(lang, 'navPayments') },
    { id: 'intel', symbol: '📈', label: translate(lang, 'navIntel') },
    ...(user.role === 'farmer'
      ? [{ id: 'rewards' as NavTab, symbol: '🏆', label: translate(lang, 'navRewards') }]
      : []),
    { id: 'profile', symbol: '👤', label: translate(lang, 'navProfile') },
    { id: 'guide', symbol: '📖', label: translate(lang, 'navGuide') },
  ];

  const activeNav = navItems.find((i) => i.id === activeTab) || navItems[0];
  const myFarmerListings = listings.filter((l) => l.farmer_id === user.id);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Large Iconic Brand Emblem */}
      <div className="border-b border-slate-200 px-4 py-4">
        <div className="flex items-center gap-3">
          <img
            src={BRAND_ASSETS.logo}
            alt="AgriConnect Buyer & Farmer Emblem"
            className="h-16 w-16 shrink-0 rounded-2xl border border-emerald-200 object-cover shadow-xs"
          />
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold tracking-tight text-[#14532D]">
              {translate(lang, 'brand')}
            </h1>
            <p className="text-xs font-semibold text-amber-700">
              {user.role === 'farmer' ? translate(lang, 'farmerPortal') : translate(lang, 'buyerPortal')}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-500">{user.name}</p>
          </div>
        </div>
      </div>

      {/* Left Sidebar Navigation Links with Symbols */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Main workspace navigation">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
                if (item.id !== 'market') setFocusListingId(null);
              }}
              className={`flex min-h-[42px] w-full items-center justify-between rounded-lg px-3 text-left text-sm font-medium transition ${
                active
                  ? 'bg-[#14532D] text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <span aria-hidden="true" className="text-base leading-none">
                  {item.symbol}
                </span>
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    active ? 'text-amber-300' : 'text-slate-500'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Account Footer */}
      <div className="border-t border-slate-200 p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{translate(lang, 'logout')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAF8] text-slate-900">
      {/* Desktop Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/45" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Shell (no duplicate top navigation links) */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-slate-900 sm:text-lg">
                  <span aria-hidden="true" className="mr-1.5">
                    {activeNav.symbol}
                  </span>
                  {activeNav.label}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Role Quick Stat */}
              <button
                type="button"
                onClick={() => setActiveTab(user.role === 'buyer' ? 'payments' : 'rewards')}
                className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:inline-flex"
              >
                {user.role === 'buyer' ? (
                  <>
                    <span className="text-slate-500">{translate(lang, 'walletLabel')}</span>
                    <span className="font-mono font-bold text-[#14532D] tabular-nums">
                      ₹{user.available.toLocaleString('en-IN')}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-slate-500">{translate(lang, 'pointsLabel')}</span>
                    <span className="font-mono font-bold text-amber-700 tabular-nums">
                      {user.points.toLocaleString('en-IN')} pts
                    </span>
                  </>
                )}
              </button>

              {/* AI Voice Alert Sound Toggle */}
              <button
                type="button"
                onClick={() => setVoiceAlertsEnabled((v) => !v)}
                aria-label={voiceAlertsEnabled ? 'Mute AI bid voice announcements' : 'Enable AI bid voice announcements'}
                title={voiceAlertsEnabled ? 'AI Voice & Bid Chimes On' : 'AI Voice & Bid Chimes Muted'}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                  voiceAlertsEnabled
                    ? 'border-emerald-200 bg-emerald-50 text-[#14532D]'
                    : 'border-slate-200 bg-slate-50 text-slate-400'
                }`}
              >
                {voiceAlertsEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>

              {/* 23-Language Selector */}
              <div className="relative flex items-center">
                <Globe className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-500" />
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value)}
                  aria-label="Select application language"
                  className="min-h-[36px] max-w-[155px] rounded-lg border border-slate-200 bg-white pl-8 pr-2 text-xs font-medium text-slate-800"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </header>

        {/* Active View Canvas */}
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          {activeTab === 'market' && (
            <MarketplaceView
              user={user}
              lang={lang}
              listings={listings}
              wishlistIds={wishlistIds}
              recentBids={recentBids}
              initialListingId={focusListingId}
              onToggleWishlist={handleToggleWishlist}
              onRefreshAll={refreshAll}
              onUserUpdated={setUser}
              onBidWon={announceWin}
              onInspectProfile={setInspectedProfileId}
              onOpenPayments={() => setActiveTab('payments')}
              notify={notify}
            />
          )}

          {activeTab === 'sell' && user.role === 'farmer' && (
            <SellProduceView
              user={user}
              lang={lang}
              myListings={myFarmerListings}
              onListingCreated={() => {
                refreshListings();
                refreshProfile();
              }}
              onOpenListing={openListingInMarket}
              notify={notify}
            />
          )}

          {activeTab === 'doctor' && (
            <CropDoctorView user={user} lang={lang} notify={notify} />
          )}

          {activeTab === 'nearby' && (
            <NearbyDiscoveryView
              user={user}
              lang={lang}
              onOpenListing={openListingInMarket}
              onInspectProfile={setInspectedProfileId}
              notify={notify}
            />
          )}

          {activeTab === 'seasonal' && (
            <SeasonalCropsView
              user={user}
              lang={lang}
              listings={listings}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              onBidNow={openListingInMarket}
              onSellCrop={() => setActiveTab('sell')}
            />
          )}

          {activeTab === 'wishlist' && user.role === 'buyer' && (
            <WishlistView
              lang={lang}
              items={wishlist}
              onRemove={handleRemoveWishlist}
              onBidNow={openListingInMarket}
              onInspectFarmer={setInspectedProfileId}
              onExploreMarket={() => setActiveTab('market')}
            />
          )}

          {activeTab === 'orders' && (
            <OrdersEscrowView
              user={user}
              lang={lang}
              orders={orders}
              onRefresh={() => {
                refreshOrders();
                refreshProfile();
              }}
              notify={notify}
            />
          )}

          {activeTab === 'payments' && (
            <PaymentHistoryView
              user={user}
              lang={lang}
              onUserUpdated={setUser}
              notify={notify}
            />
          )}

          {activeTab === 'intel' && (
            <MarketIntelView lang={lang} initialDistrictId={user.district_id} />
          )}

          {activeTab === 'rewards' && user.role === 'farmer' && (
            <RewardsShopView
              user={user}
              lang={lang}
              onUserUpdated={setUser}
              notify={notify}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              user={user}
              uiLang={lang}
              onUserUpdated={setUser}
              onLangChange={setLang}
              onOpenListing={openListingInMarket}
              notify={notify}
            />
          )}

          {activeTab === 'guide' && <UserGuideView lang={lang} />}
        </main>
      </div>

      {/* Celebratory Bid Winner Notification Modal with Sound & Voice */}
      <BidWinnerModal
        event={winEvent}
        lang={lang}
        currentUserId={user.id}
        spokenMessage={winSpokenText}
        onClose={() => setWinEvent(null)}
        onViewOrders={() => setActiveTab('orders')}
      />

      {/* Public Farmer / Buyer Profile Inspector Modal */}
      <PublicProfileModal
        userId={inspectedProfileId}
        currentUserId={user.id}
        lang={lang}
        onClose={() => setInspectedProfileId(null)}
        onOpenListing={openListingInMarket}
        notify={notify}
      />

      {/* Floating 23-Language Voice & Multimodal AI Assistant */}
      <KisanMitraWidget
        lang={lang}
        userName={user.name}
        userRole={user.role}
        onOpenDoctor={() => setActiveTab('doctor')}
      />

      {/* Toast Notifications */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed left-4 top-4 z-50 flex flex-col gap-2 sm:left-auto sm:right-5 sm:top-16"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto max-w-sm rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
              t.isError
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-emerald-200 bg-white text-slate-900'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

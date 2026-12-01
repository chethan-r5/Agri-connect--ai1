import { BookOpen, Calendar, Heart, MapPin, Mic, Receipt, ShieldCheck, Sprout, Store } from 'lucide-react';
import { translate } from '../data/i18n';

interface UserGuideViewProps {
  lang: string;
}

export function UserGuideView({ lang }: UserGuideViewProps) {
  const sections = [
    {
      icon: Sprout,
      title: `1. ${translate(lang, 'farmerPortal')} (${translate(lang, 'freeForFarmers')})`,
      body: 'Register directly with your mobile number and district from any Indian state or UT. Open Sell Produce to photograph your harvest, run the assistive AgriShield AI defect scan, receive a tamper-evident QR Quality Passport, and publish your lot to the Live Bidding Floor. When buyers bid, their offers stream live into your dashboard with AI voice announcements in your chosen language.',
    },
    {
      icon: Store,
      title: `2. ${translate(lang, 'buyerPortal')} & ${translate(lang, 'voiceBid')}`,
      body: 'Fund your prepaid escrow wallet in Payment History before bidding. Browse 32 crops with dedicated produce images across all Indian states and 65+ APMC mandi hubs, tap the microphone for Voice Bidding (say a rate such as "28 rupees"), or submit bids manually. If outbid, your escrow hold is released instantly. When a farmer accepts your bid, a Bid Winner confirmation with sound and receipt is generated immediately.',
    },
    {
      icon: ShieldCheck,
      title: `3. ${translate(lang, 'ordersTitle')}`,
      body: 'Winning bid funds stay protected in escrow through dispatch and delivery. Perishables carry a 24-hour inspection window; dry grains, pulses, and spices carry a 72-hour window. Accepting delivery releases funds directly to the farmer and awards loyalty points; genuine mismatches can be resolved via AgriShield Claims.',
    },
    {
      icon: MapPin,
      title: `4. ${translate(lang, 'nearbyTitle')}`,
      body: 'Use GPS or pick any of the 65+ agricultural hubs across all Indian states and Union Territories to explore nearby farmers, buyers, and live produce lots within 5, 10, 25, 50, 100 km, or All India. Private addresses are protected by default—only approximate ~1.2 km public zones are displayed unless a user explicitly enables exact pin sharing in My Profile.',
    },
    {
      icon: Heart,
      title: `5. ${translate(lang, 'navWishlist')}`,
      body: 'Tap the heart icon on any Marketplace or Seasonal Crops lot to save it permanently to your account. Your Wishlist monitors price changes and availability updates and lets you jump straight into live bidding.',
    },
    {
      icon: Calendar,
      title: `6. ${translate(lang, 'seasonalTitle')}`,
      body: 'Use the 12-month interactive calendar to filter Kharif, Rabi, Zaid, Summer, and Perennial crops across Indian states and districts, compare estimated mandi prices, track upcoming harvests, and list or bid directly.',
    },
    {
      icon: Receipt,
      title: `7. Automated Invoices & Transaction Reports (${translate(lang, 'paymentsTitle')})`,
      body: 'Every accepted bid automatically generates an HSN-coded, 0%-commission agricultural direct-sale invoice containing seller/buyer details, GSTIN, Indian Rupee amount in words, AgriShield QR Quality Passport hash, and SHA-256 verification. Open any order in Orders & Escrow, Payment History, or the Bid Winner alert to preview, Print/Save PDF, or download HTML invoices. In Payment History, generate automated Transaction Reports by period (Last 7/30/90 Days, Current FY, or custom dates) with crop-wise summaries, monthly cashflow breakdowns, printable PDF/HTML statements, and Excel/Tally-ready CSV exports.',
    },
    {
      icon: Mic,
      title: `8. 23-Language Interface, AI Crop Doctor & ${translate(lang, 'askMitra')}`,
      body: 'Switch between English and 22 scheduled Indian languages at any time (with automatic RTL layout for Urdu, Kashmiri, and Sindhi). Use AI Crop Doctor to upload leaf or harvest photos for instant Gemini AI disease diagnosis and treatment advice, or tap Kisan Mitra AI at the bottom-right to ask voice or text questions about mandi prices, bidding strategy, and escrow protection.',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-5">
        <div className="flex items-center gap-2.5">
          <BookOpen className="h-5 w-5 text-[#14532D]" />
          <h2 className="text-base font-bold text-slate-900">{translate(lang, 'guideTitle')}</h2>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
          {translate(lang, 'heroSub')}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {sections.map((s) => {
          const Icon = s.icon;
          return (
            <article key={s.title} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#14532D]">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">{s.title}</h3>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{s.body}</p>
            </article>
          );
        })}
      </div>
    </div>
  );
}

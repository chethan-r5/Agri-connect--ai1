import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowRight, ArrowUpRight, MapPin } from 'lucide-react';
import { apiRequest } from '../api';
import { CROPS, CROP_MAP } from '../data/crops';
import { DISTRICTS, DISTRICT_MAP } from '../data/districts';
import { getCropName, translate } from '../data/i18n';
import { CropPhoto } from './CropPhoto';
import { DistrictSelect } from './DistrictSelect';

interface MarketSeriesResponse {
  crop: string;
  modal_today: number;
  forecast_7d: number;
  trend: 'up' | 'down' | 'flat';
  confidence: string;
  history: Array<{ day: string; mandi: number; platform: number }>;
  districtRates: Array<{ district_id: string; district: string; mandi: string; modal: number }>;
}

interface MarketIntelViewProps {
  lang: string;
  initialDistrictId: string;
}

export function MarketIntelView({ lang, initialDistrictId }: MarketIntelViewProps) {
  const [cropSlug, setCropSlug] = useState('tomato');
  const [districtId, setDistrictId] = useState(
    DISTRICT_MAP[initialDistrictId] ? initialDistrictId : 'kolar'
  );
  const [data, setData] = useState<MarketSeriesResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const crop = CROP_MAP[cropSlug] || CROPS[0];
  const district = DISTRICT_MAP[districtId] || DISTRICTS[0];

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<MarketSeriesResponse>(`/market/${cropSlug}?district=${encodeURIComponent(districtId)}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cropSlug, districtId]);

  const diff = data ? Math.round((data.forecast_7d - data.modal_today) * 10) / 10 : 0;

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid gap-4 md:grid-cols-12 md:items-center">
          <div className="flex items-center gap-3 md:col-span-5">
            <CropPhoto cropSlug={crop.slug} lang={lang} showLabel={false} className="h-14 w-16 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1">
              <label htmlFor="intel-crop" className="block text-[11px] font-medium text-slate-500">
                {translate(lang, 'intelTitle')} (32)
              </label>
              <select
                id="intel-crop"
                value={cropSlug}
                onChange={(e) => setCropSlug(e.target.value)}
                className="mt-0.5 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-900"
              >
                {CROPS.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {getCropName(c.slug, lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-4">
            <label htmlFor="intel-dist" className="block text-[11px] font-medium text-slate-500">
              {translate(lang, 'districtLabel')}
            </label>
            <DistrictSelect
              id="intel-dist"
              value={districtId}
              onChange={setDistrictId}
              showMandi
              className="mt-0.5 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-800"
            />
          </div>

          <div className="md:col-span-3 md:text-right">
            <p className="text-[11px] text-slate-500">Season & Inspection Rule</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-800">
              {crop.season} · {crop.inspectionHours}h window
            </p>
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">
            {translate(lang, 'mandiRate')} · {district.name}, {district.state}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            ₹{data ? data.modal_today.toFixed(1) : crop.modal}/kg
          </p>
          <p className="mt-0.5 text-xs text-slate-500">{district.mandi}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">7-Day Indicative Forecast</p>
          <div className="mt-1 flex items-center gap-2">
            <p className="font-mono text-2xl font-bold text-[#14532D] tabular-nums">
              ₹{data ? data.forecast_7d.toFixed(1) : crop.modal}/kg
            </p>
            {data && (
              <span
                className={`inline-flex items-center text-xs font-semibold ${
                  data.trend === 'up'
                    ? 'text-emerald-700'
                    : data.trend === 'down'
                      ? 'text-amber-700'
                      : 'text-slate-500'
                }`}
              >
                {data.trend === 'up' ? (
                  <ArrowUpRight className="h-4 w-4" />
                ) : data.trend === 'down' ? (
                  <ArrowDownRight className="h-4 w-4" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
                {diff >= 0 ? `+₹${diff}` : `-₹${Math.abs(diff)}`}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{data?.confidence || 'Indicative guidance only'}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Typical Seasonal Band</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            ₹{crop.priceLow} – ₹{crop.priceHigh}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Direct AgriConnect bids average +6–12% over mandi</p>
        </div>
      </div>

      {/* 30-Day Price Chart */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {translate(lang, 'intelTitle')} · {getCropName(crop.slug, lang)}
            </h2>
            <p className="text-xs text-slate-500">
              Indicative daily ₹/kg series across {district.mandi}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#14532D]" /> AgriConnect Platform
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#D97706]" /> APMC Mandi Modal
            </span>
          </div>
        </div>

        <div className="h-72 w-full">
          {loading || !data ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              Loading market series…
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.history} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} minTickGap={22} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `₹${v}`} width={54} />
                <Tooltip
                  formatter={(value) => [`₹${value ?? ''}/kg`, '']}
                  contentStyle={{ borderRadius: 10, borderColor: '#E2E8F0', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="platform"
                  name="AgriConnect Auction"
                  stroke="#14532D"
                  strokeWidth={2}
                  fill="#DCFCE7"
                  fillOpacity={0.55}
                />
                <Area
                  type="monotone"
                  dataKey="mandi"
                  name="APMC Mandi Modal"
                  stroke="#D97706"
                  strokeWidth={2}
                  fill="#FEF3C7"
                  fillOpacity={0.45}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* District Mandi Comparison */}
      {data && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-bold text-slate-900">
              All-India APMC Mandi Comparison · {getCropName(crop.slug, lang)}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-2.5">District</th>
                  <th className="px-4 py-2.5">Primary Mandi Hub</th>
                  <th className="px-4 py-2.5 text-right">Indicative Modal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.districtRates.map((r) => (
                  <tr
                    key={r.district_id}
                    onClick={() => setDistrictId(r.district_id)}
                    className={`cursor-pointer hover:bg-slate-50 ${
                      r.district_id === districtId ? 'bg-emerald-50/50' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      <MapPin className="mr-1.5 inline h-3.5 w-3.5 text-[#14532D]" />
                      {r.district}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{r.mandi}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#14532D] tabular-nums">
                      ₹{r.modal.toFixed(1)}/kg
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

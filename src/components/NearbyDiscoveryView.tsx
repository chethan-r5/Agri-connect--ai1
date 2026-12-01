import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Compass, LocateFixed, MapPin, Navigation, Search, Shield, Star } from 'lucide-react';
import { apiRequest } from '../api';
import { DISTRICTS, DISTRICT_MAP } from '../data/districts';
import { getCropName, translate } from '../data/i18n';
import type { NearbyEntity, UserProfile } from '../types';
import { DistrictSelect } from './DistrictSelect';

interface NearbyDiscoveryViewProps {
  user: UserProfile;
  lang: string;
  onOpenListing: (listingId: number) => void;
  onInspectProfile: (userId: number) => void;
  notify: (msg: string, isError?: boolean) => void;
}

const DISTANCES = [5, 10, 25, 50, 100, 0];

export function NearbyDiscoveryView({
  user,
  lang,
  onOpenListing,
  onInspectProfile,
  notify,
}: NearbyDiscoveryViewProps) {
  const initialDist = DISTRICT_MAP[user.district_id] || DISTRICTS[0];
  const [refLat, setRefLat] = useState(user.lat || initialDist.lat);
  const [refLng, setRefLng] = useState(user.lng || initialDist.lng);
  const [selectedDistrict, setSelectedDistrict] = useState(user.district_id || initialDist.id);
  const [radiusKm, setRadiusKm] = useState<number>(0);
  const [roleFilter, setRoleFilter] = useState<'all' | 'farmer' | 'buyer'>('all');
  const [query, setQuery] = useState('');
  const [entities, setEntities] = useState<NearbyEntity[]>([]);
  const [loading, setLoading] = useState(false);
  const [routeTarget, setRouteTarget] = useState<NearbyEntity | null>(null);
  const [locating, setLocating] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  async function fetchNearby(lat: number, lng: number, radius: number, role: string, q: string) {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        lat: String(lat),
        lng: String(lng),
        radius: String(radius),
      });
      if (role !== 'all') params.set('role', role);
      if (q.trim()) params.set('q', q.trim());
      const res = await apiRequest<{ entities: NearbyEntity[] }>(`/nearby?${params.toString()}`);
      setEntities(res.entities);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load nearby directory', true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchNearby(refLat, refLng, radiusKm, roleFilter, query);
  }, [refLat, refLng, radiusKm, roleFilter, query]);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, { zoomControl: true }).setView([refLat, refLng], 8);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Update markers, privacy radius circles, and active route line
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();

    // User reference marker + search radius ring
    L.circleMarker([refLat, refLng], {
      radius: 8,
      color: '#0F172A',
      weight: 2,
      fillColor: '#F59E0B',
      fillOpacity: 1,
    })
      .bindPopup('<strong>Your Selected Reference Location</strong>')
      .addTo(group);

    if (radiusKm > 0) {
      L.circle([refLat, refLng], {
        radius: radiusKm * 1000,
        color: '#14532D',
        weight: 1.2,
        dashArray: '6 6',
        fillColor: '#14532D',
        fillOpacity: 0.05,
      }).addTo(group);
    }

    entities.forEach((ent) => {
      const color = ent.role === 'farmer' ? '#14532D' : '#1D4ED8';
      // Privacy approximate zone circle (~1.5 km) when exact address is hidden
      if (ent.is_approximate) {
        L.circle([ent.approx_lat, ent.approx_lng], {
          radius: 1500,
          color,
          weight: 1,
          fillColor: color,
          fillOpacity: 0.12,
        }).addTo(group);
      }

      const marker = L.circleMarker([ent.approx_lat, ent.approx_lng], {
        radius: 7,
        color: '#FFFFFF',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      }).addTo(group);

      marker.bindPopup(
        `<div style="font-size:12px;line-height:1.45">
          <strong>${ent.name}</strong> (${ent.role === 'farmer' ? 'Farmer' : ent.buyer_type || 'Buyer'})<br/>
          ${ent.area_label} · <strong>${ent.distance_km} km</strong><br/>
          ${ent.crops.slice(0, 3).map((c) => getCropName(c, lang)).join(', ')}
        </div>`
      );
      marker.on('click', () => setRouteTarget(ent));
    });

    if (routeTarget) {
      L.polyline(
        [
          [refLat, refLng],
          [routeTarget.approx_lat, routeTarget.approx_lng],
        ],
        { color: '#D97706', weight: 3, dashArray: '8 6' }
      ).addTo(group);
      map.fitBounds(
        [
          [refLat, refLng],
          [routeTarget.approx_lat, routeTarget.approx_lng],
        ],
        { padding: [45, 45], maxZoom: 12 }
      );
    } else if (radiusKm === 0) {
      map.setView([22.2, 79.0], 5);
    } else {
      const zoom = radiusKm === 5 ? 12 : radiusKm === 10 ? 11 : radiusKm === 25 ? 10 : radiusKm === 50 ? 9 : 8;
      map.setView([refLat, refLng], zoom);
    }
  }, [entities, refLat, refLng, radiusKm, routeTarget, lang]);

  function useGpsLocation() {
    if (!navigator.geolocation) {
      notify('GPS geolocation is not supported in this browser. Select a district manually.', true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setRefLat(Math.round(pos.coords.latitude * 10000) / 10000);
        setRefLng(Math.round(pos.coords.longitude * 10000) / 10000);
        setSelectedDistrict('');
        setRouteTarget(null);
        setLocating(false);
        notify('GPS location detected — showing nearest verified farmers & buyers.');
      },
      () => {
        setLocating(false);
        notify('Location access denied or unavailable. Choose any Indian district instead.', true);
      },
      { timeout: 8000 }
    );
  }

  function handleDistrictSelect(dId: string) {
    setSelectedDistrict(dId);
    const d = DISTRICT_MAP[dId];
    if (d) {
      setRefLat(d.lat);
      setRefLng(d.lng);
      setRouteTarget(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Controls & Privacy Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={useGpsLocation}
              disabled={locating}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#14532D] px-4 text-xs font-semibold text-white transition hover:bg-[#0F3F22] disabled:opacity-60"
            >
              <LocateFixed className="h-4 w-4 text-amber-300" />
              {locating ? 'Detecting GPS…' : 'Use My GPS Location'}
            </button>
            <DistrictSelect
              ariaLabel="Manual district location"
              value={selectedDistrict}
              onChange={handleDistrictSelect}
              includeAllOption
              allLabel={`GPS (${refLat.toFixed(2)}, ${refLng.toFixed(2)})`}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-sm"
            />
          </div>

          <p className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <Shield className="h-4 w-4 text-[#14532D]" />
            Privacy Protected: private farms show approximate ~1.5 km zones publicly.
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {DISTANCES.map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => setRadiusKm(km)}
                className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition ${
                  radiusKm === km ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {km === 0 ? 'All India' : `${km} km`}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-slate-100 p-1">
              {(['all', 'farmer', 'buyer'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-semibold capitalize transition ${
                    roleFilter === r ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {r === 'all' ? 'Farmers & Buyers' : `${r}s`}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={translate(lang, 'searchCrops')}
                className="min-h-[38px] w-52 rounded-lg border border-slate-200 pl-9 pr-3 text-sm"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Map + Route Panel */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <div ref={mapContainerRef} className="h-[460px] w-full" />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-2.5 text-xs text-slate-600">
            <span>
              Legend: <strong className="text-[#14532D]">Green = Farmer</strong> ·{' '}
              <strong className="text-blue-700">Blue = Buyer</strong> ·{' '}
              <strong className="text-amber-600">Amber = Your Location</strong>
            </span>
            <span className="font-mono tabular-nums">
              {loading ? 'Updating…' : `${entities.length} matches`}
            </span>
          </div>
        </div>

        <div className="flex max-h-[505px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-5">
          {routeTarget && (
            <div className="border-b border-amber-200 bg-amber-50 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <Navigation className="h-3.5 w-3.5" />
                    Directions to {routeTarget.name}
                  </p>
                  <p className="mt-1 text-xs text-amber-900/90">
                    {routeTarget.area_label} · <strong className="font-mono">{routeTarget.distance_km} km</strong> (~
                    {Math.max(12, Math.round((routeTarget.distance_km / 42) * 60))} mins by road)
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-amber-800">
                    Zone Coords: {routeTarget.approx_lat.toFixed(4)}, {routeTarget.approx_lng.toFixed(4)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRouteTarget(null)}
                  className="text-xs font-semibold text-amber-900 underline"
                >
                  Clear Route
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {entities.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No farmers or buyers found within {radiusKm} km. Try expanding to 100 km or All India.
              </div>
            ) : (
              entities.map((ent) => (
                <div key={ent.id} className="p-4 hover:bg-slate-50/70">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <button
                        type="button"
                        onClick={() => onInspectProfile(ent.id)}
                        className="text-sm font-bold text-slate-900 hover:text-[#14532D] hover:underline"
                      >
                        {ent.name}
                      </button>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {ent.role === 'farmer' ? 'Verified Farmer' : ent.buyer_type || 'Verified Buyer'} ·{' '}
                        <MapPin className="inline h-3 w-3" /> {ent.area_label}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm font-bold text-[#14532D] tabular-nums">{ent.distance_km} km</p>
                      <p className="inline-flex items-center gap-0.5 text-[11px] text-amber-700">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                        {ent.avg_rating}
                      </p>
                    </div>
                  </div>

                  <p className="mt-2 text-xs text-slate-600">
                    {ent.role === 'farmer' ? 'Available / Grown: ' : 'Sourcing: '}
                    <span className="font-medium text-slate-800">
                      {ent.crops
                        .slice(0, 4)
                        .map((c) => getCropName(c, lang))
                        .join(' · ') || 'Multi-crop'}
                    </span>
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRouteTarget(ent)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Compass className="h-3.5 w-3.5 text-[#14532D]" />
                      Directions
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectProfile(ent.id)}
                      className="min-h-[34px] rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {translate(lang, 'navProfile')}
                    </button>
                    {ent.active_listings.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onOpenListing(ent.active_listings[0].id)}
                        className="min-h-[34px] rounded-md bg-[#14532D] px-3 text-xs font-semibold text-white hover:bg-[#0F3F22]"
                      >
                        {translate(lang, 'bidNow')} ({ent.active_listings.length})
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

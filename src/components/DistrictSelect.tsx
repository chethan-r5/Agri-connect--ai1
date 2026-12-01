import { DISTRICTS_BY_STATE, INDIAN_STATES } from '../data/districts';

interface DistrictSelectProps {
  id?: string;
  value: string;
  onChange: (districtId: string) => void;
  includeAllOption?: boolean;
  allLabel?: string;
  stateFilter?: string;
  showMandi?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function DistrictSelect({
  id,
  value,
  onChange,
  includeAllOption = false,
  allLabel = 'All India Districts',
  stateFilter = '',
  showMandi = false,
  className = 'min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800',
  ariaLabel,
}: DistrictSelectProps) {
  const states = stateFilter ? INDIAN_STATES.filter((s) => s === stateFilter) : INDIAN_STATES;

  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={ariaLabel}
      className={className}
    >
      {includeAllOption && <option value="">{allLabel}</option>}
      {states.map((state) => (
        <optgroup key={state} label={state}>
          {(DISTRICTS_BY_STATE[state] || []).map((d) => (
            <option key={d.id} value={d.id}>
              {showMandi ? `${d.name} · ${d.mandi}` : `${d.name} (${d.state})`}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

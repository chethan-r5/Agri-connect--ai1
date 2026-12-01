import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CROP_MAP } from '../data/crops';
import { getCropName } from '../data/i18n';
import { CropArtwork } from './CropArt';

interface CropPhotoProps {
  cropSlug: string;
  customUrl?: string;
  lang?: string;
  className?: string;
  alt?: string;
  showLabel?: boolean;
}

export function CropPhoto({
  cropSlug,
  customUrl,
  lang = 'en',
  className = 'h-44 w-full',
  alt,
  showLabel = true,
}: CropPhotoProps) {
  const crop = CROP_MAP[cropSlug];
  const [failed, setFailed] = useState(false);
  const label = getCropName(cropSlug, lang) || crop?.name || cropSlug;

  // Use farmer's own uploaded lot photo (data:image/*) when provided;
  // otherwise use this crop's dedicated individual realistic photograph (ignoring legacy shared collage URLs).
  const isUserUpload = Boolean(customUrl && customUrl.startsWith('data:image/'));
  const imgSrc = isUserUpload ? customUrl! : crop?.image || `/src/assets/images/crop_${cropSlug}.jpg`;

  useEffect(() => {
    setFailed(false);
  }, [cropSlug, customUrl]);

  return (
    <div
      className={`relative overflow-hidden border-b border-slate-100 ${className}`}
      style={{ backgroundColor: crop?.accentBg || '#F0F7F2' }}
    >
      {!failed ? (
        <img
          src={imgSrc}
          alt={alt || label}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]">
          <CropArtwork slug={cropSlug} />
        </div>
      )}

      {showLabel && (
        <>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-950/75 via-slate-950/30 to-transparent" />
          <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-1 text-xs font-semibold text-white drop-shadow-xs">
            <span className="truncate">{label}</span>
          </div>
        </>
      )}
    </div>
  );
}

export function QrPassportImage({ value, size = 112 }: { value: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, { width: size, margin: 1, color: { dark: '#14532D', light: '#FFFFFF' } })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-400"
        style={{ width: size, height: size }}
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt="AgriShield Digital Quality Passport QR"
      width={size}
      height={size}
      className="rounded-lg border border-slate-200 bg-white p-1"
    />
  );
}

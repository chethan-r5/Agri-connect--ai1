/**
 * Dedicated individual botanical illustrations for each of the 32 Indian crops.
 * Every crop displays ONLY that particular produce item — zero mixed collages.
 */
export function CropArtwork({ slug }: { slug: string }) {
  switch (slug) {
    case 'tomato':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <defs>
            <radialGradient id="tomBg" cx="50%" cy="45%" r="65%">
              <stop offset="0%" stopColor="#FFF5F5" />
              <stop offset="100%" stopColor="#FEE2E2" />
            </radialGradient>
            <radialGradient id="tomBody" cx="35%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#F87171" />
              <stop offset="55%" stopColor="#DC2626" />
              <stop offset="100%" stopColor="#991B1B" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="url(#tomBg)" />
          <ellipse cx="160" cy="164" rx="88" ry="14" fill="#991B1B" opacity="0.14" />
          {/* Back tomato */}
          <circle cx="115" cy="112" r="40" fill="url(#tomBody)" />
          <path d="M115 74 l-14 -8 l10 12 l-16 6 l18 2 l-2 12 l8 -10 l14 8 l-6 -12 l14 -6 l-16 -2 z" fill="#15803D" />
          {/* Front ripe tomato */}
          <ellipse cx="182" cy="116" rx="50" ry="45" fill="url(#tomBody)" />
          <ellipse cx="164" cy="96" rx="14" ry="8" fill="#FFFFFF" opacity="0.28" transform="rotate(-24 164 96)" />
          <path d="M182 72 l-18 -10 l12 14 l-20 7 l22 2 l-4 15 l11 -12 l16 10 l-8 -15 l17 -7 l-18 -2 z" fill="#166534" />
          <path d="M182 72 Q184 56 196 50" stroke="#166534" strokeWidth="4" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'onion':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <defs>
            <radialGradient id="oniBg" cx="50%" cy="45%" r="65%">
              <stop offset="0%" stopColor="#FDF2F8" />
              <stop offset="100%" stopColor="#FCE7F3" />
            </radialGradient>
            <radialGradient id="oniBody" cx="38%" cy="38%" r="65%">
              <stop offset="0%" stopColor="#D946EF" />
              <stop offset="52%" stopColor="#9D174D" />
              <stop offset="100%" stopColor="#581C87" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="url(#oniBg)" />
          <ellipse cx="160" cy="166" rx="85" ry="13" fill="#581C87" opacity="0.14" />
          {/* Whole bulb */}
          <path d="M124 62 Q132 76 154 96 C172 118 168 158 124 158 C80 158 76 118 94 96 Q116 76 124 62 Z" fill="url(#oniBody)" />
          <path d="M124 66 C112 96 108 134 124 156 M124 66 C136 96 140 134 124 156" stroke="#F5D0FE" strokeWidth="1.8" fill="none" opacity="0.45" />
          <path d="M118 60 L124 38 L130 60" stroke="#854D0E" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          {/* Halved onion showing concentric rings */}
          <circle cx="204" cy="122" r="36" fill="#9D174D" />
          <circle cx="204" cy="122" r="30" fill="#FDF2F8" />
          <circle cx="204" cy="122" r="24" fill="none" stroke="#C026D3" strokeWidth="2.5" opacity="0.7" />
          <circle cx="204" cy="122" r="16" fill="none" stroke="#A21CAF" strokeWidth="2.2" opacity="0.65" />
          <circle cx="204" cy="122" r="8" fill="#F5D0FE" />
        </svg>
      );

    case 'potato':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <defs>
            <radialGradient id="potBg" cx="50%" cy="45%" r="65%">
              <stop offset="0%" stopColor="#FEFCE8" />
              <stop offset="100%" stopColor="#FEF08A" />
            </radialGradient>
            <radialGradient id="potSkin" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#E5C07B" />
              <stop offset="60%" stopColor="#B88746" />
              <stop offset="100%" stopColor="#7C5324" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="url(#potBg)" />
          <ellipse cx="160" cy="162" rx="96" ry="14" fill="#7C5324" opacity="0.16" />
          <ellipse cx="118" cy="112" rx="54" ry="38" fill="url(#potSkin)" transform="rotate(-14 118 112)" />
          <ellipse cx="200" cy="120" rx="50" ry="35" fill="url(#potSkin)" transform="rotate(12 200 120)" />
          <circle cx="100" cy="106" r="2.6" fill="#5C3A16" opacity="0.55" />
          <circle cx="132" cy="124" r="2.2" fill="#5C3A16" opacity="0.55" />
          <circle cx="188" cy="108" r="2.5" fill="#5C3A16" opacity="0.55" />
          <circle cx="218" cy="126" r="2.2" fill="#5C3A16" opacity="0.55" />
          <circle cx="202" cy="136" r="2" fill="#5C3A16" opacity="0.45" />
        </svg>
      );

    case 'chilli':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="redChilli" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#EF4444" />
              <stop offset="60%" stopColor="#B91C1C" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </linearGradient>
            <linearGradient id="grnChilli" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4ADE80" />
              <stop offset="100%" stopColor="#15803D" />
            </linearGradient>
          </defs>
          <rect width="320" height="200" fill="#FEF2F2" />
          <ellipse cx="160" cy="166" rx="92" ry="12" fill="#7F1D1D" opacity="0.12" />
          {/* Crimson Byadgi Chilli */}
          <path d="M98 76 C120 74 162 96 226 146 C178 148 122 132 88 94 C84 86 90 77 98 76 Z" fill="url(#redChilli)" />
          <path d="M92 84 C78 72 68 58 64 50" stroke="#15803D" strokeWidth="5" fill="none" strokeLinecap="round" />
          {/* Second Red Chilli */}
          <path d="M126 56 C152 60 194 86 248 134 C202 128 148 106 116 74 C112 64 118 55 126 56 Z" fill="url(#redChilli)" opacity="0.92" />
          <path d="M120 64 C110 52 104 42 100 36" stroke="#166534" strokeWidth="4.5" fill="none" strokeLinecap="round" />
          {/* Fresh Green Chilli */}
          <path d="M104 128 C134 126 176 138 228 164 C180 166 130 156 96 140 C92 134 98 128 104 128 Z" fill="url(#grnChilli)" />
          <path d="M98 134 C86 132 76 128 70 124" stroke="#14532D" strokeWidth="4" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'brinjal':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <defs>
            <radialGradient id="brinGrad" cx="35%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#9333EA" />
              <stop offset="55%" stopColor="#581C87" />
              <stop offset="100%" stopColor="#2E1065" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="#F5F3FF" />
          <ellipse cx="160" cy="166" rx="84" ry="12" fill="#2E1065" opacity="0.14" />
          <path d="M126 68 C156 68 182 102 174 138 C166 164 122 164 106 138 C92 114 104 68 126 68 Z" fill="url(#brinGrad)" />
          <path d="M110 76 L126 58 L144 78 L134 86 L126 74 L118 86 Z" fill="#15803D" />
          <path d="M126 60 Q128 46 138 40" stroke="#166534" strokeWidth="4.5" fill="none" strokeLinecap="round" />
          <path d="M198 76 C224 78 242 108 232 140 C222 162 184 160 174 136 C164 114 176 74 198 76 Z" fill="url(#brinGrad)" />
          <ellipse cx="188" cy="112" rx="8" ry="20" fill="#FFFFFF" opacity="0.22" transform="rotate(-14 188 112)" />
          <path d="M184 82 L198 66 L216 84 L206 90 L198 79 L190 90 Z" fill="#166534" />
          <path d="M198 68 Q202 52 212 46" stroke="#166534" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'okra':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#F0FDF4" />
          <ellipse cx="160" cy="165" rx="90" ry="12" fill="#14532D" opacity="0.12" />
          {[-22, -6, 12, 28].map((deg, idx) => (
            <g key={deg} transform={`translate(${126 + idx * 24}, 108) rotate(${deg})`}>
              <path d="M0 -56 C10 -44 13 -10 9 36 C7 52 2 62 0 66 C-2 62 -7 52 -9 36 C-13 -10 -10 -44 0 -56 Z" fill="#16A34A" stroke="#14532D" strokeWidth="1.5" />
              <line x1="0" y1="-48" x2="0" y2="56" stroke="#86EFAC" strokeWidth="1.6" opacity="0.7" />
              <rect x="-7" y="-62" width="14" height="9" rx="3" fill="#15803D" />
            </g>
          ))}
        </svg>
      );

    case 'cabbage':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <defs>
            <radialGradient id="cabGrad" cx="40%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#BBF7D0" />
              <stop offset="55%" stopColor="#4ADE80" />
              <stop offset="100%" stopColor="#15803D" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="#ECFDF5" />
          <ellipse cx="160" cy="166" rx="76" ry="12" fill="#14532D" opacity="0.14" />
          {/* Outer leaves */}
          <ellipse cx="116" cy="112" rx="44" ry="50" fill="#16A34A" transform="rotate(-18 116 112)" />
          <ellipse cx="204" cy="112" rx="44" ry="50" fill="#16A34A" transform="rotate(18 204 112)" />
          {/* Compact head */}
          <circle cx="160" cy="108" r="54" fill="url(#cabGrad)" />
          <path d="M126 92 C142 74 176 72 198 92 M118 118 C142 96 178 96 204 118 M136 144 C154 128 174 128 190 144" stroke="#DCFCE7" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.85" />
        </svg>
      );

    case 'rice':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FFFBEB" />
          {/* Golden paddy stalks */}
          <path d="M88 164 Q102 92 152 44" stroke="#B45309" strokeWidth="3" fill="none" />
          <path d="M232 164 Q218 92 168 44" stroke="#B45309" strokeWidth="3" fill="none" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <g key={i}>
              <ellipse cx={104 + i * 9} cy={104 - i * 10} rx="7" ry="3.5" fill="#D97706" transform={`rotate(-35 ${104 + i * 9} ${104 - i * 10})`} />
              <ellipse cx={216 - i * 9} cy={104 - i * 10} rx="7" ry="3.5" fill="#D97706" transform={`rotate(35 ${216 - i * 9} ${104 - i * 10})`} />
            </g>
          ))}
          {/* Bowl of white rice grains */}
          <ellipse cx="160" cy="126" rx="64" ry="26" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="2" />
          <path d="M96 126 C98 160 124 174 160 174 C196 174 222 160 224 126 Z" fill="#92400E" />
          {[132, 146, 160, 174, 188, 140, 154, 168, 182].map((x, idx) => (
            <ellipse key={idx} cx={x} cy={idx < 5 ? 120 : 129} rx="5" ry="2.2" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="0.8" />
          ))}
        </svg>
      );

    case 'wheat':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FEFCE8" />
          {[-20, 0, 20].map((rot, idx) => (
            <g key={rot} transform={`translate(${130 + idx * 30}, 172) rotate(${rot})`}>
              <line x1="0" y1="0" x2="0" y2="-130" stroke="#A16207" strokeWidth="3.5" />
              {[0, 1, 2, 3, 4, 5, 6].map((k) => (
                <g key={k} transform={`translate(0, ${-42 - k * 14})`}>
                  <ellipse cx="-8" cy="0" rx="8" ry="4.5" fill="#EAB308" stroke="#A16207" strokeWidth="1" transform="rotate(-32 -8 0)" />
                  <ellipse cx="8" cy="-4" rx="8" ry="4.5" fill="#FACC15" stroke="#A16207" strokeWidth="1" transform="rotate(32 8 -4)" />
                  <line x1="-12" y1="-4" x2="-18" y2="-18" stroke="#CA8A04" strokeWidth="1" />
                  <line x1="12" y1="-8" x2="18" y2="-22" stroke="#CA8A04" strokeWidth="1" />
                </g>
              ))}
            </g>
          ))}
        </svg>
      );

    case 'maize':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FEFCE8" />
          <ellipse cx="160" cy="168" rx="76" ry="12" fill="#854D0E" opacity="0.14" />
          {/* Golden cob */}
          <ellipse cx="160" cy="96" rx="28" ry="62" fill="#FACC15" stroke="#CA8A04" strokeWidth="2" />
          {[-14, -4, 6, 16].map((dx) =>
            [-36, -22, -8, 6, 20, 34].map((dy) => (
              <rect key={`${dx}-${dy}`} x={156 + dx} y={92 + dy} width="8" height="10" rx="3" fill="#EAB308" stroke="#FEF08A" strokeWidth="0.9" />
            ))
          )}
          {/* Green husks */}
          <path d="M160 164 C112 152 94 114 108 68 C120 100 132 126 160 148 Z" fill="#16A34A" />
          <path d="M160 164 C208 152 226 114 212 68 C200 100 188 126 160 148 Z" fill="#15803D" />
        </svg>
      );

    case 'ragi':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FEF2F2" />
          {/* Bowl of deep reddish-brown ragi millet */}
          <ellipse cx="160" cy="118" rx="68" ry="28" fill="#7F1D1D" />
          <path d="M92 118 C96 156 124 172 160 172 C196 172 224 156 228 118 Z" fill="#92400E" />
          {Array.from({ length: 34 }).map((_, i) => {
            const angle = i * 2.4;
            const r = 8 + (i % 5) * 10;
            return (
              <circle
                key={i}
                cx={160 + Math.cos(angle) * r * 1.15}
                cy={116 + Math.sin(angle) * r * 0.42}
                r="3.2"
                fill={i % 2 === 0 ? '#991B1B' : '#B91C1C'}
              />
            );
          })}
          {/* Finger millet curved ears above */}
          {[-35, -12, 12, 35].map((a) => (
            <path key={a} d="M160 94 Q158 58 172 42" stroke="#7F1D1D" strokeWidth="7" strokeLinecap="round" fill="none" transform={`rotate(${a} 160 94)`} />
          ))}
        </svg>
      );

    case 'jowar':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FFF7ED" />
          <line x1="160" y1="176" x2="160" y2="112" stroke="#65A30D" strokeWidth="5" />
          {/* Sorghum panicle cluster */}
          {Array.from({ length: 28 }).map((_, i) => {
            const row = Math.floor(i / 4);
            const col = (i % 4) - 1.5;
            const spread = 1 - Math.abs(row - 3) * 0.16;
            return (
              <circle
                key={i}
                cx={160 + col * 14 * spread}
                cy={48 + row * 12}
                r="7.5"
                fill={i % 2 === 0 ? '#FDE68A' : '#F59E0B'}
                stroke="#B45309"
                strokeWidth="1.2"
              />
            );
          })}
        </svg>
      );

    case 'bajra':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#F8FAFC" />
          {[-18, 0, 18].map((deg, idx) => (
            <g key={deg} transform={`translate(${126 + idx * 34}, 170) rotate(${deg})`}>
              <line x1="0" y1="0" x2="0" y2="-48" stroke="#65A30D" strokeWidth="4" />
              <rect x="-11" y="-134" width="22" height="90" rx="11" fill="#A8A29E" stroke="#57534E" strokeWidth="1.5" />
              {[-120, -106, -92, -78, -64].map((y) => (
                <g key={y}>
                  <circle cx="-4" cy={y} r="3" fill="#D6D3D1" />
                  <circle cx="4" cy={y + 6} r="3" fill="#78716C" />
                </g>
              ))}
            </g>
          ))}
        </svg>
      );

    case 'tur':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FEF3C7" />
          <ellipse cx="160" cy="126" rx="72" ry="30" fill="#F59E0B" />
          <path d="M88 126 C92 162 122 176 160 176 C198 176 228 162 232 126 Z" fill="#78350F" />
          {Array.from({ length: 28 }).map((_, i) => {
            const x = 112 + (i % 7) * 16;
            const y = 108 + Math.floor(i / 7) * 9;
            return <ellipse key={i} cx={x} cy={y} rx="6.5" ry="4.5" fill={i % 2 ? '#FBBF24' : '#D97706'} stroke="#92400E" strokeWidth="0.8" />;
          })}
          {/* Green pigeon pea pod */}
          <path d="M104 68 C134 52 186 52 216 68 C190 86 130 86 104 68 Z" fill="#16A34A" stroke="#14532D" strokeWidth="1.5" />
          {[132, 152, 172, 190].map((cx) => (
            <circle key={cx} cx={cx} cy="68" r="6" fill="#86EFAC" />
          ))}
        </svg>
      );

    case 'chickpea':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FFFBEB" />
          <ellipse cx="160" cy="162" rx="88" ry="13" fill="#92400E" opacity="0.14" />
          {[
            [118, 96], [156, 86], [198, 96], [134, 128], [176, 128], [156, 108], [108, 126], [210, 126],
          ].map(([cx, cy], idx) => (
            <g key={idx} transform={`translate(${cx}, ${cy})`}>
              <path d="M-16 0 C-16 -14 0 -18 14 -10 C20 -4 18 14 2 16 C-12 16 -16 10 -16 0 Z" fill="#EAB308" stroke="#A16207" strokeWidth="1.8" />
              <path d="M-4 -10 Q2 0 -4 10" stroke="#FEF9C3" strokeWidth="1.8" fill="none" />
            </g>
          ))}
        </svg>
      );

    case 'greengram':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#ECFDF5" />
          <ellipse cx="160" cy="126" rx="70" ry="28" fill="#15803D" />
          <path d="M90 126 C96 160 124 174 160 174 C196 174 224 160 230 126 Z" fill="#14532D" />
          {Array.from({ length: 30 }).map((_, i) => (
            <ellipse
              key={i}
              cx={112 + (i % 6) * 19}
              cy={106 + Math.floor(i / 6) * 8}
              rx="6.5"
              ry="4.2"
              fill={i % 2 ? '#22C55E' : '#16A34A'}
              stroke="#14532D"
              strokeWidth="0.9"
            />
          ))}
        </svg>
      );

    case 'blackgram':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#F1F5F9" />
          <ellipse cx="160" cy="124" rx="72" ry="28" fill="#334155" />
          <path d="M88 124 C94 160 122 174 160 174 C198 174 226 160 232 124 Z" fill="#0F172A" />
          {Array.from({ length: 28 }).map((_, i) => (
            <g key={i} transform={`translate(${110 + (i % 7) * 16}, ${106 + Math.floor(i / 7) * 9})`}>
              <ellipse rx="6" ry="4" fill="#1E293B" stroke="#475569" strokeWidth="0.8" />
              <line x1="-2" y1="0" x2="2" y2="0" stroke="#F8FAFC" strokeWidth="1.2" />
            </g>
          ))}
        </svg>
      );

    case 'groundnut':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FFF7ED" />
          <ellipse cx="160" cy="166" rx="88" ry="12" fill="#9A3412" opacity="0.14" />
          {[
            [112, 108, -24],
            [188, 104, 18],
            [154, 134, -4],
          ].map(([x, y, rot], idx) => (
            <g key={idx} transform={`translate(${x}, ${y}) rotate(${rot})`}>
              <path d="M-38 0 C-38 -18 -14 -20 0 -10 C14 -20 38 -18 38 0 C38 18 14 20 0 10 C-14 20 -38 18 -38 0 Z" fill="#D9A05B" stroke="#92400E" strokeWidth="2" />
              <line x1="-24" y1="-6" x2="24" y2="-6" stroke="#B45309" strokeWidth="1" opacity="0.5" />
              <line x1="-24" y1="6" x2="24" y2="6" stroke="#B45309" strokeWidth="1" opacity="0.5" />
            </g>
          ))}
        </svg>
      );

    case 'soybean':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FEFCE8" />
          <ellipse cx="160" cy="126" rx="70" ry="26" fill="#FDE047" />
          <path d="M90 126 C96 160 124 174 160 174 C196 174 224 160 230 126 Z" fill="#854D0E" />
          {Array.from({ length: 24 }).map((_, i) => (
            <circle key={i} cx={114 + (i % 6) * 18} cy={106 + Math.floor(i / 6) * 10} r="6.5" fill="#FEF08A" stroke="#CA8A04" strokeWidth="1.2" />
          ))}
          <path d="M108 66 C138 48 184 48 212 66 C188 84 132 84 108 66 Z" fill="#65A30D" />
        </svg>
      );

    case 'sunflower':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FFFBEB" />
          <g transform="translate(160, 102)">
            {Array.from({ length: 16 }).map((_, i) => (
              <ellipse
                key={i}
                cx="0"
                cy="-52"
                rx="11"
                ry="26"
                fill={i % 2 === 0 ? '#FACC15' : '#EAB308'}
                transform={`rotate(${i * 22.5})`}
              />
            ))}
            <circle cx="0" cy="0" r="34" fill="#451A03" />
            <circle cx="0" cy="0" r="26" fill="none" stroke="#92400E" strokeWidth="3" strokeDasharray="4 4" />
          </g>
        </svg>
      );

    case 'mustard':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FEFCE8" />
          {/* Mustard blossoms + dark seed bowl */}
          <path d="M110 148 Q120 90 148 48" stroke="#15803D" strokeWidth="3" fill="none" />
          {[
            [148, 48], [134, 66], [160, 62], [126, 86],
          ].map(([cx, cy], idx) => (
            <g key={idx} transform={`translate(${cx}, ${cy})`}>
              <circle cx="0" cy="-6" r="5" fill="#FACC15" />
              <circle cx="6" cy="0" r="5" fill="#FACC15" />
              <circle cx="0" cy="6" r="5" fill="#FACC15" />
              <circle cx="-6" cy="0" r="5" fill="#FACC15" />
              <circle cx="0" cy="0" r="3" fill="#CA8A04" />
            </g>
          ))}
          <ellipse cx="196" cy="130" rx="50" ry="20" fill="#78350F" />
          <path d="M146 130 C150 158 170 168 196 168 C222 168 242 158 246 130 Z" fill="#451A03" />
          {Array.from({ length: 24 }).map((_, i) => (
            <circle key={i} cx={162 + (i % 6) * 13} cy={120 + Math.floor(i / 6) * 6} r="3" fill={i % 2 ? '#CA8A04' : '#451A03'} />
          ))}
        </svg>
      );

    case 'cotton':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#F8FAFC" />
          <line x1="160" y1="176" x2="160" y2="124" stroke="#78350F" strokeWidth="5" />
          {/* Brown open boll calyx */}
          <path d="M160 132 L106 112 L124 146 L160 156 L196 146 L214 112 Z" fill="#78350F" />
          {/* Fluffy white cotton puffs */}
          <circle cx="132" cy="96" r="30" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
          <circle cx="188" cy="96" r="30" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
          <circle cx="160" cy="72" r="32" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
          <circle cx="160" cy="108" r="28" fill="#FFFFFF" />
        </svg>
      );

    case 'sugarcane':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#F0FDF4" />
          {[-14, 0, 14].map((rot, idx) => (
            <g key={rot} transform={`translate(${126 + idx * 34}, 105) rotate(${rot})`}>
              <rect x="-12" y="-76" width="24" height="152" rx="6" fill="#65A30D" stroke="#365314" strokeWidth="2" />
              {[-42, -10, 22, 54].map((y) => (
                <line key={y} x1="-12" y1={y} x2="12" y2={y} stroke="#ECFCCB" strokeWidth="4" />
              ))}
            </g>
          ))}
        </svg>
      );

    case 'turmeric':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FFFBEB" />
          <ellipse cx="160" cy="166" rx="92" ry="12" fill="#B45309" opacity="0.16" />
          {/* Turmeric rhizome fingers */}
          <rect x="86" y="88" width="112" height="32" rx="16" fill="#D97706" stroke="#92400E" strokeWidth="2" transform="rotate(-12 142 104)" />
          <rect x="116" y="114" width="98" height="28" rx="14" fill="#EA580C" stroke="#9A3412" strokeWidth="2" transform="rotate(8 165 128)" />
          {/* Sliced bright curcumin cross-section */}
          <circle cx="222" cy="126" r="20" fill="#F59E0B" stroke="#B45309" strokeWidth="3" />
          <circle cx="222" cy="126" r="11" fill="#FDE047" />
        </svg>
      );

    case 'ginger':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FEF3C7" />
          <ellipse cx="160" cy="164" rx="88" ry="12" fill="#92400E" opacity="0.14" />
          {/* Knobby ginger root */}
          <path d="M98 124 C86 102 104 82 126 92 C136 62 168 58 174 88 C194 74 222 86 214 114 C230 126 218 152 194 146 C174 158 136 156 122 144 C104 148 92 138 98 124 Z" fill="#D4A359" stroke="#92400E" strokeWidth="2.2" />
          <path d="M126 96 Q138 112 124 136 M170 92 Q180 112 168 138" stroke="#A16207" strokeWidth="1.6" fill="none" opacity="0.5" />
        </svg>
      );

    case 'cardamom':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#ECFDF5" />
          {[
            [116, 98, -28],
            [168, 86, 12],
            [208, 122, -14],
            [134, 134, 24],
          ].map(([x, y, rot], idx) => (
            <g key={idx} transform={`translate(${x}, ${y}) rotate(${rot})`}>
              <path d="M-32 0 C-22 -16 22 -16 32 0 C22 16 -22 16 -32 0 Z" fill="#84CC16" stroke="#3F6212" strokeWidth="2" />
              <line x1="-26" y1="0" x2="26" y2="0" stroke="#4D7C0F" strokeWidth="1.5" />
              <path d="M-22 -6 Q0 -10 22 -6 M-22 6 Q0 10 22 6" stroke="#D9F99D" strokeWidth="1.2" fill="none" />
            </g>
          ))}
        </svg>
      );

    case 'coffee':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FEF3C7" />
          {/* Roasted Arabica coffee beans */}
          {[
            [112, 92, -25],
            [164, 78, 18],
            [212, 96, -15],
            [134, 134, 28],
            [188, 134, -22],
          ].map(([x, y, rot], idx) => (
            <g key={idx} transform={`translate(${x}, ${y}) rotate(${rot})`}>
              <ellipse rx="24" ry="17" fill="#451A03" stroke="#78350F" strokeWidth="2" />
              <path d="M-18 0 C-6 -8 6 8 18 0" stroke="#D97706" strokeWidth="2.4" fill="none" />
            </g>
          ))}
        </svg>
      );

    case 'arecanut':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FFF7ED" />
          {/* Whole + cut Rashi arecanuts */}
          <ellipse cx="122" cy="108" rx="34" ry="42" fill="#9A3412" stroke="#7C2D12" strokeWidth="2" />
          <ellipse cx="198" cy="112" rx="36" ry="38" fill="#B45309" stroke="#78350F" strokeWidth="2" />
          <ellipse cx="198" cy="112" rx="26" ry="28" fill="#FEF3C7" />
          <path d="M180 102 Q198 118 216 102 M182 124 Q198 108 214 124" stroke="#92400E" strokeWidth="3" fill="none" />
        </svg>
      );

    case 'coconut':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#F0FDF4" />
          <ellipse cx="160" cy="168" rx="88" ry="12" fill="#14532D" opacity="0.14" />
          {/* Green tender coconut */}
          <ellipse cx="122" cy="108" rx="44" ry="50" fill="#16A34A" stroke="#15803D" strokeWidth="2" />
          <path d="M104 66 L122 54 L140 66" fill="#14532D" />
          {/* Split white copra coconut half */}
          <circle cx="200" cy="118" r="42" fill="#78350F" />
          <circle cx="200" cy="118" r="34" fill="#FFFFFF" />
          <circle cx="200" cy="118" r="22" fill="#F1F5F9" />
        </svg>
      );

    case 'banana':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#FEFCE8" />
          <ellipse cx="160" cy="168" rx="86" ry="12" fill="#A16207" opacity="0.14" />
          {/* Bunch of golden ripe bananas */}
          <path d="M114 58 C100 112 132 152 214 146 C188 164 114 166 94 118 C86 94 98 68 114 58 Z" fill="#EAB308" stroke="#A16207" strokeWidth="1.8" />
          <path d="M134 56 C122 104 152 140 228 134 C202 154 134 152 114 110 C106 88 118 66 134 56 Z" fill="#FACC15" stroke="#A16207" strokeWidth="1.8" />
          <path d="M154 56 C144 98 172 130 238 122 C216 140 156 140 136 102 C128 84 140 66 154 56 Z" fill="#FDE047" stroke="#CA8A04" strokeWidth="1.8" />
          <rect x="114" y="42" width="42" height="16" rx="6" fill="#65A30D" />
        </svg>
      );

    case 'mango':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="mangoSkin" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#EF4444" />
              <stop offset="45%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#FACC15" />
            </linearGradient>
          </defs>
          <rect width="320" height="200" fill="#FFFBEB" />
          <ellipse cx="160" cy="168" rx="86" ry="12" fill="#B45309" opacity="0.15" />
          {/* Leaf */}
          <path d="M168 54 C196 34 226 42 232 62 C206 72 182 68 168 54 Z" fill="#15803D" />
          {/* Ripe Alphonso Mango */}
          <path d="M154 54 C198 54 222 92 204 136 C190 166 144 170 116 146 C94 126 108 54 154 54 Z" fill="url(#mangoSkin)" />
          <ellipse cx="142" cy="96" rx="12" ry="24" fill="#FFFFFF" opacity="0.24" transform="rotate(-16 142 96)" />
          <line x1="164" y1="54" x2="170" y2="38" stroke="#78350F" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );

    case 'pomegranate':
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <defs>
            <radialGradient id="pomGrad" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="55%" stopColor="#BE123C" />
              <stop offset="100%" stopColor="#881337" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="#FFF1F2" />
          <ellipse cx="160" cy="168" rx="84" ry="12" fill="#881337" opacity="0.15" />
          {/* Whole Bhagwa pomegranate with crown */}
          <path d="M114 66 L122 48 L130 62 L138 48 L146 66 Z" fill="#9F1239" />
          <circle cx="130" cy="112" r="46" fill="url(#pomGrad)" />
          <ellipse cx="114" cy="94" rx="10" ry="16" fill="#FFFFFF" opacity="0.22" transform="rotate(-20 114 94)" />
          {/* Open ruby half showing arils */}
          <circle cx="204" cy="124" r="36" fill="#9F1239" />
          <circle cx="204" cy="124" r="30" fill="#FFE4E6" />
          {[
            [192, 114], [204, 110], [216, 114], [190, 128], [204, 124], [218, 128], [196, 138], [212, 138],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="5" fill="#E11D48" />
          ))}
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#F0FDF4" />
          <circle cx="160" cy="100" r="44" fill="#16A34A" opacity="0.2" />
          <path d="M160 144 V72 M160 100 C134 96 126 76 142 64 C156 72 160 88 160 100 Z M160 88 C184 82 194 64 178 52 C164 60 160 76 160 88 Z" stroke="#14532D" strokeWidth="4" fill="#16A34A" strokeLinecap="round" />
        </svg>
      );
  }
}

import { useId } from 'react';

interface CloverProgressSvgProps {
  /** Status terisinya 3 daun semanggi [kanji, kaiwa, dokkai] */
  leaves: [boolean, boolean, boolean];
  /** Daun ke-4 langka terbuka jika streak >= 7 */
  rareFourthLeaf?: boolean;
  className?: string;
}

/**
 * Ilustrasi semanggi mitsuba cat air interaktif:
 * tiap langkah hari ini yang selesai mengisi satu daun dengan animasi,
 * dan streak >= 7 hari menumbuhkan daun ke-4 emas-zamrud langka.
 */
export function CloverProgressSvg({
  leaves,
  rareFourthLeaf = false,
  className = 'w-20 h-20',
}: CloverProgressSvgProps) {
  const uid = useId().replace(/:/g, '');
  const glowId = `clover-glow-${uid}`;
  const leafFillId = `clover-leaf-${uid}`;
  const rareFillId = `clover-rare-${uid}`;

  const [leaf1, leaf2, leaf3] = leaves;
  const filledCount = leaves.filter(Boolean).length;

  return (
    <svg
      viewBox="0 0 112 112"
      className={className}
      role="img"
      aria-label={`Semanggi harian: ${filledCount} dari 3 daun terisi${
        rareFourthLeaf ? ', plus daun ke-4 langka' : ''
      }`}
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="48%" r="48%">
          <stop
            offset="0%"
            stopColor={rareFourthLeaf ? '#E8C872' : '#8FB996'}
            stopOpacity={filledCount === 3 || rareFourthLeaf ? '0.42' : '0.2'}
          />
          <stop offset="100%" stopColor="#8FB996" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={leafFillId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#A9D2AF" />
          <stop offset="100%" stopColor="#4F7F5A" />
        </linearGradient>
        <linearGradient id={rareFillId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F4DC8B" />
          <stop offset="55%" stopColor="#D7B14A" />
          <stop offset="100%" stopColor="#6D9B76" />
        </linearGradient>
      </defs>

      <circle cx="56" cy="54" r="46" fill={`url(#${glowId})`} />

      {/* Tangkai semanggi */}
      <path
        d="M56 54 C56 72, 53 86, 48 99"
        fill="none"
        stroke="#43684B"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M56 54 Q42 46 34 40 M56 54 Q56 38 56 29 M56 54 Q70 46 78 40"
        fill="none"
        stroke="#5E8C67"
        strokeWidth="2.1"
        strokeLinecap="round"
      />

      {/* Daun 1 (kiri - Kanji) */}
      <g
        style={{ transformOrigin: '56px 54px' }}
        className={leaf1 ? 'animate-clover-bloom' : ''}
      >
        <path
          d="M54 53 C38 55, 22 47, 22 34 C22 25, 32 21, 41 27 C49 32, 53 43, 54 53 Z"
          fill={leaf1 ? `url(#${leafFillId})` : '#F6EFE0'}
          fillOpacity={leaf1 ? 1 : 0.72}
          stroke={leaf1 ? '#2E3A40' : '#9DB4C0'}
          strokeWidth={leaf1 ? '1.6' : '1.4'}
          strokeDasharray={leaf1 ? undefined : '3 2.5'}
          strokeLinejoin="round"
        />
        {leaf1 ? (
          <path
            d="M49 48 Q38 40 31 33"
            fill="none"
            stroke="#FBF7EE"
            strokeOpacity="0.65"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        ) : null}
      </g>

      {/* Daun 2 (atas - Pertemuan di Jalan) */}
      <g
        style={{ transformOrigin: '56px 50px' }}
        className={leaf2 ? 'animate-clover-bloom' : ''}
      >
        <path
          d="M56 51 C47 38, 44 22, 52 15 C58 10, 65 14, 67 22 C69 32, 63 43, 56 51 Z"
          fill={leaf2 ? `url(#${leafFillId})` : '#F6EFE0'}
          fillOpacity={leaf2 ? 1 : 0.72}
          stroke={leaf2 ? '#2E3A40' : '#9DB4C0'}
          strokeWidth={leaf2 ? '1.6' : '1.4'}
          strokeDasharray={leaf2 ? undefined : '3 2.5'}
          strokeLinejoin="round"
        />
        {leaf2 ? (
          <path
            d="M56 45 Q57 31 58 22"
            fill="none"
            stroke="#FBF7EE"
            strokeOpacity="0.65"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        ) : null}
      </g>

      {/* Daun 3 (kanan - Naskah Kuno) */}
      <g
        style={{ transformOrigin: '58px 54px' }}
        className={leaf3 ? 'animate-clover-bloom' : ''}
      >
        <path
          d="M58 53 C74 55, 90 47, 90 34 C90 25, 80 21, 71 27 C63 32, 59 43, 58 53 Z"
          fill={leaf3 ? `url(#${leafFillId})` : '#F6EFE0'}
          fillOpacity={leaf3 ? 1 : 0.72}
          stroke={leaf3 ? '#2E3A40' : '#9DB4C0'}
          strokeWidth={leaf3 ? '1.6' : '1.4'}
          strokeDasharray={leaf3 ? undefined : '3 2.5'}
          strokeLinejoin="round"
        />
        {leaf3 ? (
          <path
            d="M63 48 Q74 40 81 33"
            fill="none"
            stroke="#FBF7EE"
            strokeOpacity="0.65"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        ) : null}
      </g>

      {/* Daun ke-4 langka (hadiah streak >= 7 hari) */}
      {rareFourthLeaf ? (
        <g
          style={{ transformOrigin: '56px 56px' }}
          className="animate-clover-bloom"
        >
          <path
            d="M57 56 C67 61, 78 68, 76 78 C74 85, 65 86, 60 79 C55 72, 55 63, 57 56 Z"
            fill={`url(#${rareFillId})`}
            stroke="#2E3A40"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="84" cy="64" r="2.2" fill="#E8C872" />
          <circle cx="28" cy="64" r="1.8" fill="#E8C872" opacity="0.85" />
          <path
            d="M84 20 L85.5 23.5 L89 25 L85.5 26.5 L84 30 L82.5 26.5 L79 25 L82.5 23.5 Z"
            fill="#E8C872"
          />
        </g>
      ) : null}

      {/* Simpul pusat lembut */}
      <circle
        cx="56"
        cy="54"
        r="3.5"
        fill={rareFourthLeaf ? '#E8C872' : '#43684B'}
        stroke="#2E3A40"
        strokeWidth="1.2"
      />
    </svg>
  );
}

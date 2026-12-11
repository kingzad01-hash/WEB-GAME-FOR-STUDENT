import { useId } from 'react';

interface DokkaiInvestigatorSvgProps {
  character: 'sora' | 'dedi';
  mood?: 'idle' | 'berpikir' | 'terungkap';
  className?: string;
}

/**
 * Ilustrasi SVG original bergaya cat air lembut untuk dua tokoh tetap Naskah Kuno:
 * Sora Minato (penyelidik muda) dan Pak Dedi (asisten & penjaga perpustakaan persinggahan).
 */
export function DokkaiInvestigatorSvg({
  character,
  mood = 'idle',
  className = 'w-20 h-20',
}: DokkaiInvestigatorSvgProps) {
  const uid = useId().replace(/:/g, '');
  const glowId = `dokkai-glow-${character}-${uid}`;

  if (character === 'sora') {
    return (
      <svg
        viewBox="0 0 112 112"
        className={className}
        role="img"
        aria-label="Sora Minato, penyelidik muda Naskah Kuno"
      >
        <defs>
          <radialGradient id={glowId} cx="50%" cy="48%" r="48%">
            <stop
              offset="0%"
              stopColor={mood === 'terungkap' ? '#E8C872' : '#8FB996'}
              stopOpacity="0.38"
            />
            <stop offset="100%" stopColor="#FBF7EE" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="56" cy="56" r="48" fill={`url(#${glowId})`} />

        {/* Mantel penyelidik muda */}
        <path
          d="M24 100 C27 78, 39 70, 56 70 C73 70, 85 78, 88 100 Z"
          fill="#6C8E75"
          stroke="#2E3A40"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M36 72 L56 86 L76 72 C73 82, 66 88, 56 88 C46 88, 39 82, 36 72 Z"
          fill="#E8C872"
          stroke="#2E3A40"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />

        {/* Leher */}
        <rect
          x="50"
          y="63"
          width="12"
          height="10"
          rx="4"
          fill="#F9DFC9"
          stroke="#2E3A40"
          strokeWidth="1.3"
        />

        {/* Wajah */}
        <path
          d="M35 47 C35 31, 77 31, 77 47 C77 61, 67 68, 56 68 C45 68, 35 61, 35 47 Z"
          fill="#FBE4D0"
          stroke="#2E3A40"
          strokeWidth="1.5"
        />

        {/* Rambut */}
        <path
          d="M33 47 C33 27, 79 27, 79 47 C73 39, 64 36, 56 40 C48 36, 39 39, 33 47 Z"
          fill="#403632"
          stroke="#2E3A40"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* Topi penyelidik berdaun semanggi kecil */}
        <path
          d="M33 35 Q56 19 79 35 Q56 31 33 35 Z"
          fill="#55755E"
          stroke="#2E3A40"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <ellipse
          cx="56"
          cy="35"
          rx="25"
          ry="4"
          fill="#45614E"
          stroke="#2E3A40"
          strokeWidth="1.3"
        />

        {/* Pipi & Ekspresi */}
        <ellipse
          cx="43"
          cy="54"
          rx="3.6"
          ry="2"
          fill="#E9B7B7"
          opacity="0.72"
        />
        <ellipse
          cx="69"
          cy="54"
          rx="3.6"
          ry="2"
          fill="#E9B7B7"
          opacity="0.72"
        />

        {mood === 'terungkap' ? (
          <>
            <path
              d="M44 49 Q47 45 50 49"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M62 49 Q65 45 68 49"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M51 58 Q56 63 61 58 Z"
              fill="#E9B7B7"
              stroke="#2E3A40"
              strokeWidth="1.3"
            />
            <circle cx="22" cy="30" r="2.2" fill="#E8C872" />
            <circle cx="91" cy="28" r="2" fill="#E8C872" />
          </>
        ) : (
          <>
            <circle cx="47" cy="49" r="2.5" fill="#2E3A40" />
            <circle cx="65" cy="49" r="2.5" fill="#2E3A40" />
            <circle cx="46.2" cy="48.2" r="0.8" fill="#FBF7EE" />
            <circle cx="64.2" cy="48.2" r="0.8" fill="#FBF7EE" />
            <path
              d={
                mood === 'berpikir'
                  ? 'M52 59 Q56 58 60 59.5'
                  : 'M51 58.5 Q56 61.5 61 58.5'
              }
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </>
        )}

        {/* Lensa pembesar kecil di tangan kanan */}
        <g transform="translate(76 68) rotate(-18)">
          <line
            x1="8"
            y1="14"
            x2="8"
            y2="25"
            stroke="#6D5A47"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle
            cx="8"
            cy="8"
            r="7.5"
            fill="#DCE9EE"
            fillOpacity="0.8"
            stroke="#2E3A40"
            strokeWidth="1.5"
          />
          <path
            d="M5 5.5 Q8 3.5 11 5.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </g>
      </svg>
    );
  }

  // Pak Dedi — Asisten & penjaga perpustakaan persinggahan
  return (
    <svg
      viewBox="0 0 112 112"
      className={className}
      role="img"
      aria-label="Pak Dedi, asisten dan penjaga perpustakaan persinggahan"
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="48%" r="48%">
          <stop
            offset="0%"
            stopColor={mood === 'terungkap' ? '#E8C872' : '#9DB4C0'}
            stopOpacity="0.38"
          />
          <stop offset="100%" stopColor="#FBF7EE" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="56" cy="56" r="48" fill={`url(#${glowId})`} />

      {/* Rompi penjaga perpustakaan */}
      <path
        d="M24 100 C27 78, 39 70, 56 70 C73 70, 85 78, 88 100 Z"
        fill="#7E97A6"
        stroke="#2E3A40"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M44 71 L56 89 L68 71"
        fill="#FBF7EE"
        stroke="#2E3A40"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />

      {/* Leher */}
      <rect
        x="50"
        y="63"
        width="12"
        height="10"
        rx="4"
        fill="#F5D7BE"
        stroke="#2E3A40"
        strokeWidth="1.3"
      />

      {/* Wajah */}
      <path
        d="M35 47 C35 30, 77 30, 77 47 C77 61, 67 68, 56 68 C45 68, 35 61, 35 47 Z"
        fill="#F7DEC7"
        stroke="#2E3A40"
        strokeWidth="1.5"
      />

      {/* Rambut perak rapi */}
      <path
        d="M34 45 C35 28, 77 28, 78 45 C72 37, 63 34, 56 36 C49 34, 40 37, 34 45 Z"
        fill="#7B848C"
        stroke="#2E3A40"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />

      {/* Kacamata bundar penjaga perpustakaan */}
      <circle
        cx="46"
        cy="49"
        r="5.5"
        fill="#FBF7EE"
        fillOpacity="0.45"
        stroke="#2E3A40"
        strokeWidth="1.35"
      />
      <circle
        cx="66"
        cy="49"
        r="5.5"
        fill="#FBF7EE"
        fillOpacity="0.45"
        stroke="#2E3A40"
        strokeWidth="1.35"
      />
      <line
        x1="51.5"
        y1="49"
        x2="60.5"
        y2="49"
        stroke="#2E3A40"
        strokeWidth="1.3"
      />

      {/* Mata & kumis ramah */}
      {mood === 'terungkap' ? (
        <>
          <path
            d="M43.5 49 Q46 46.5 48.5 49"
            fill="none"
            stroke="#2E3A40"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M63.5 49 Q66 46.5 68.5 49"
            fill="none"
            stroke="#2E3A40"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <circle cx="46" cy="49" r="2.1" fill="#2E3A40" />
          <circle cx="66" cy="49" r="2.1" fill="#2E3A40" />
        </>
      )}

      <path
        d="M49 57 Q52.5 54.5 56 57 Q59.5 54.5 63 57"
        fill="none"
        stroke="#6B747C"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M52 61.5 Q56 64 60 61.5"
        fill="none"
        stroke="#2E3A40"
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Buku catatan kecil di tangan */}
      <rect
        x="75"
        y="74"
        width="16"
        height="20"
        rx="2.5"
        fill="#FBF7EE"
        stroke="#2E3A40"
        strokeWidth="1.4"
      />
      <line
        x1="79"
        y1="80"
        x2="87"
        y2="80"
        stroke="#9DB4C0"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <line
        x1="79"
        y1="85"
        x2="86"
        y2="85"
        stroke="#9DB4C0"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

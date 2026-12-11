interface ShadowSpiritSvgProps {
  isGuardian?: boolean;
  calmed?: boolean;
  agitated?: boolean;
  className?: string;
}

/**
 * Tampilan lawan SEMENTARA untuk Menenangkan Bayangan (P7).
 * Lingkaran bermata sederhana: satu tipe untuk Bayangan biasa, satu untuk Penjaga.
 * Tokoh final diilustrasikan pada tahap berikutnya (P8).
 */
export function ShadowSpiritSvg({
  isGuardian = false,
  calmed = false,
  agitated = false,
  className = 'w-28 h-28',
}: ShadowSpiritSvgProps) {
  const bodyFill = calmed
    ? '#A7CBB0'
    : isGuardian
      ? '#3B4859'
      : '#516070';
  const auraFill = calmed
    ? '#E8F3EA'
    : isGuardian
      ? '#C7D3DF'
      : '#D8E1E8';
  const strokeColor = calmed
    ? '#43684B'
    : isGuardian
      ? '#24303C'
      : '#34424E';

  return (
    <svg
      viewBox="0 0 120 120"
      className={`${className} ${agitated ? 'animate-shadow-agitate' : ''}`}
      role="img"
      aria-label={
        isGuardian
          ? calmed
            ? 'Penjaga Persinggahan yang sudah tenang'
            : 'Penjaga Persinggahan yang sedang gelisah'
          : calmed
            ? 'Bayangan kata yang sudah tenang'
            : 'Bayangan kata yang sedang gelisah'
      }
    >
      {/* Kabut latar lembut */}
      <circle cx="60" cy="64" r="44" fill={auraFill} opacity="0.65" />
      <circle
        cx="30"
        cy="42"
        r="10"
        fill={auraFill}
        opacity={calmed ? 0.45 : 0.75}
      />
      <circle
        cx="91"
        cy="46"
        r="8"
        fill={auraFill}
        opacity={calmed ? 0.45 : 0.75}
      />

      {/* Penanda Penjaga Persinggahan: cincin lentera sederhana di atas kepala */}
      {isGuardian ? (
        <g>
          <path
            d="M36 30 Q60 15 84 30"
            fill="none"
            stroke={calmed ? '#D4942A' : '#E7B65A'}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle
            cx="60"
            cy="20"
            r="5"
            fill={calmed ? '#E7B65A' : '#B85D43'}
            stroke={strokeColor}
            strokeWidth="1.5"
          />
        </g>
      ) : null}

      {/* Tubuh lingkaran sederhana */}
      <circle
        cx="60"
        cy="66"
        r={isGuardian ? 34 : 30}
        fill={bodyFill}
        stroke={strokeColor}
        strokeWidth="2.5"
      />

      {/* Ekspresi mata sederhana */}
      {calmed ? (
        <g
          fill="none"
          stroke="#2E3A40"
          strokeWidth="2.8"
          strokeLinecap="round"
        >
          <path d="M43 64 Q48 58 53 64" />
          <path d="M67 64 Q72 58 77 64" />
          <path d="M54 75 Q60 80 66 75" strokeWidth="2.4" />
        </g>
      ) : agitated ? (
        <g>
          <circle cx="48" cy="64" r="4.8" fill="#FBF7EE" />
          <circle cx="72" cy="64" r="4.8" fill="#FBF7EE" />
          <circle cx="48" cy="64" r="2.1" fill="#2E3A40" />
          <circle cx="72" cy="64" r="2.1" fill="#2E3A40" />
          <path
            d="M42 54 L53 58 M78 54 L67 58"
            stroke="#FBF7EE"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>
      ) : (
        <g>
          <ellipse cx="48" cy="64" rx="4.2" ry="5.2" fill="#FBF7EE" />
          <ellipse cx="72" cy="64" rx="4.2" ry="5.2" fill="#FBF7EE" />
          <circle cx="48" cy="65" r="2" fill="#2E3A40" />
          <circle cx="72" cy="65" r="2" fill="#2E3A40" />
          {isGuardian ? (
            <path
              d="M41 54 L54 57 M79 54 L66 57"
              stroke="#E7B65A"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          ) : null}
        </g>
      )}
    </svg>
  );
}

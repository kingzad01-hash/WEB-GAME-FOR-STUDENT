import { useId } from 'react';
import type { KaiwaCharacter, KaiwaCharacterExpression } from '../types/app';

interface KaiwaCharacterSvgProps {
  character?: Partial<KaiwaCharacter>;
  expression?: KaiwaCharacterExpression;
  className?: string;
}

const EXPRESSION_LABEL: Record<KaiwaCharacterExpression, string> = {
  netral: 'tampak ramah dan tenang',
  senang: 'tersenyum senang',
  bingung: 'tampak terkejut dan bingung',
};

/**
 * Karakter NPC original bergaya cat air lembut untuk visual novel Pertemuan di Jalan.
 * Mendukung 3 ekspresi wajah: netral, senang, dan bingung.
 */
export function KaiwaCharacterSvg({
  character,
  expression = 'netral',
  className = 'w-28 h-28',
}: KaiwaCharacterSvgProps) {
  const uid = useId().replace(/:/g, '');
  const bgGlowId = `kaiwa-glow-${uid}`;
  const cloakGradId = `kaiwa-cloak-${uid}`;

  const look = character?.look ?? 'traveler';
  const cloakColor = character?.cloakColor ?? '#8FB996';
  const hairColor = character?.hairColor ?? '#4D3B32';
  const accentColor = character?.accentColor ?? '#E8C872';
  const name = character?.name ?? 'Penduduk Desa';

  const bodyTilt =
    expression === 'bingung'
      ? 'rotate(-2 64 68)'
      : expression === 'senang'
        ? 'translate(0 -1.5)'
        : undefined;

  return (
    <svg
      viewBox="0 0 128 128"
      className={className}
      role="img"
      aria-label={`${name} ${EXPRESSION_LABEL[expression]}`}
    >
      <defs>
        <radialGradient id={bgGlowId} cx="50%" cy="48%" r="48%">
          <stop
            offset="0%"
            stopColor={
              expression === 'senang'
                ? '#E8C872'
                : expression === 'bingung'
                  ? '#9DB4C0'
                  : accentColor
            }
            stopOpacity="0.34"
          />
          <stop offset="100%" stopColor="#FBF7EE" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={cloakGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={cloakColor} />
          <stop offset="100%" stopColor={cloakColor} stopOpacity="0.82" />
        </linearGradient>
      </defs>

      {/* Halo cat air lembut */}
      <circle cx="64" cy="64" r="54" fill={`url(#${bgGlowId})`} />

      <g transform={bodyTilt}>
        {/* Rambut belakang untuk penduduk wanita / villager */}
        {look === 'villager' && (
          <path
            d="M36 48 C31 64, 34 80, 42 84 L86 84 C94 80, 97 64, 92 48 Z"
            fill={hairColor}
            stroke="#2E3A40"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        )}

        {/* Bahu & mantel/kimono */}
        <path
          d="M30 112 C32 88, 44 79, 64 79 C84 79, 96 88, 98 112 Z"
          fill={`url(#${cloakGradId})`}
          stroke="#2E3A40"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* Detail kerah / syal sesuai peran */}
        <path
          d="M49 80 L64 95 L79 80"
          fill="#FBF7EE"
          stroke="#2E3A40"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {look === 'traveler' && (
          <>
            {/* Syal pengelana & tali tas */}
            <path
              d="M42 78 C52 87, 76 87, 86 78 C83 88, 75 93, 64 93 C53 93, 45 88, 42 78 Z"
              fill={accentColor}
              stroke="#2E3A40"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <path
              d="M74 88 L88 112"
              stroke="#6D5A47"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </>
        )}

        {look === 'villager' && (
          <>
            {/* Celemek lembut */}
            <path
              d="M44 91 L84 91 L87 112 L41 112 Z"
              fill="#FBF7EE"
              opacity="0.92"
              stroke="#2E3A40"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            {/* Kuncir samping & hiasan daun/bunga */}
            <circle
              cx="88"
              cy="34"
              r="7.5"
              fill={hairColor}
              stroke="#2E3A40"
              strokeWidth="1.4"
            />
            <circle
              cx="84"
              cy="38"
              r="4"
              fill={accentColor}
              stroke="#2E3A40"
              strokeWidth="1.2"
            />
          </>
        )}

        {look === 'elder' && (
          <>
            {/* Rompi haori & lencana lentera */}
            <path
              d="M47 82 L47 112 M81 82 L81 112"
              stroke="#2E3A40"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <circle
              cx="74"
              cy="97"
              r="3.4"
              fill={accentColor}
              stroke="#2E3A40"
              strokeWidth="1.2"
            />
          </>
        )}

        {look === 'merchant' && (
          <path
            d="M47 83 Q64 92 81 83 L78 96 Q64 101 50 96 Z"
            fill={accentColor}
            stroke="#2E3A40"
            strokeWidth="1.3"
          />
        )}

        {/* Leher */}
        <rect
          x="57"
          y="71"
          width="14"
          height="12"
          rx="5"
          fill="#F9DFC9"
          stroke="#2E3A40"
          strokeWidth="1.35"
        />

        {/* Telinga */}
        <circle
          cx="39"
          cy="56"
          r="5"
          fill="#F7D5BA"
          stroke="#2E3A40"
          strokeWidth="1.35"
        />
        <circle
          cx="89"
          cy="56"
          r="5"
          fill="#F7D5BA"
          stroke="#2E3A40"
          strokeWidth="1.35"
        />

        {/* Wajah */}
        <path
          d="M40 52 C40 34, 88 34, 88 52 C88 68, 77 77, 64 77 C51 77, 40 68, 40 52 Z"
          fill="#FBE4D0"
          stroke="#2E3A40"
          strokeWidth="1.55"
        />

        {/* Rambut depan */}
        <path
          d="M38 52 C38 30, 90 30, 90 52 C85 43, 76 38, 66 42 C58 38, 46 41, 38 52 Z"
          fill={hairColor}
          stroke="#2E3A40"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Topi kecil opsional untuk traveler */}
        {look === 'traveler' && (
          <path
            d="M41 37 Q64 21 87 37 Q64 33 41 37 Z"
            fill={cloakColor}
            stroke="#2E3A40"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        )}

        {/* Pipi lembut */}
        <ellipse
          cx="49"
          cy="60"
          rx="4.2"
          ry="2.3"
          fill={expression === 'bingung' ? '#9DB4C0' : '#E9B7B7'}
          opacity={expression === 'senang' ? '0.92' : '0.68'}
        />
        <ellipse
          cx="79"
          cy="60"
          rx="4.2"
          ry="2.3"
          fill={expression === 'bingung' ? '#9DB4C0' : '#E9B7B7'}
          opacity={expression === 'senang' ? '0.92' : '0.68'}
        />

        {/* Kumis hangat untuk elder */}
        {look === 'elder' && (
          <path
            d="M54 64 Q59 61 64 64 Q69 61 74 64"
            fill="none"
            stroke={hairColor}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        )}

        {/* Ekspresi mata, alis, dan mulut */}
        {expression === 'netral' && (
          <>
            <path
              d="M49 48 Q53 46.5 57 48"
              fill="none"
              stroke={look === 'elder' ? hairColor : '#2E3A40'}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              d="M71 48 Q75 46.5 79 48"
              fill="none"
              stroke={look === 'elder' ? hairColor : '#2E3A40'}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <circle cx="53" cy="54" r="2.7" fill="#2E3A40" />
            <circle cx="75" cy="54" r="2.7" fill="#2E3A40" />
            <circle cx="52.1" cy="53" r="0.9" fill="#FBF7EE" />
            <circle cx="74.1" cy="53" r="0.9" fill="#FBF7EE" />
            <path
              d="M59 66.5 Q64 69.5 69 66.5"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </>
        )}

        {expression === 'senang' && (
          <>
            <path
              d="M49 46.5 Q53 44.5 57 46.5"
              fill="none"
              stroke={look === 'elder' ? hairColor : '#2E3A40'}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              d="M71 46.5 Q75 44.5 79 46.5"
              fill="none"
              stroke={look === 'elder' ? hairColor : '#2E3A40'}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              d="M49 55 Q53 50 57 55"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M71 55 Q75 50 79 55"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M58 65.5 Q64 72 70 65.5 Z"
              fill="#E9B7B7"
              stroke="#2E3A40"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </>
        )}

        {expression === 'bingung' && (
          <>
            <path
              d="M48 48.5 Q53 45.5 57 47.5"
              fill="none"
              stroke={look === 'elder' ? hairColor : '#2E3A40'}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              d="M71 45.5 Q75 43.5 80 46.5"
              fill="none"
              stroke={look === 'elder' ? hairColor : '#2E3A40'}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <circle
              cx="53"
              cy="54.5"
              r="3.4"
              fill="#FBF7EE"
              stroke="#2E3A40"
              strokeWidth="1.4"
            />
            <circle cx="53" cy="54.5" r="1.4" fill="#2E3A40" />
            <circle
              cx="75"
              cy="54.5"
              r="3.4"
              fill="#FBF7EE"
              stroke="#2E3A40"
              strokeWidth="1.4"
            />
            <circle cx="75" cy="54.5" r="1.4" fill="#2E3A40" />
            <path
              d="M58.5 67.5 Q61.5 65.5 64 67.5 Q66.5 69.5 69.5 67"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </>
        )}
      </g>

      {/* Aksen ekspresi ringan di luar kepala */}
      {expression === 'senang' && (
        <>
          <circle cx="24" cy="40" r="2.3" fill="#E8C872" opacity="0.95" />
          <circle cx="104" cy="34" r="2" fill="#E8C872" opacity="0.9" />
          <path
            d="M101 50 L103 54 L107 56 L103 58 L101 62 L99 58 L95 56 L99 54 Z"
            fill="#E8C872"
            opacity="0.88"
          />
        </>
      )}

      {expression === 'bingung' && (
        <text
          x="97"
          y="36"
          fontSize="16"
          fontWeight="700"
          fill="#5A6A72"
          opacity="0.9"
        >
          ?
        </text>
      )}
    </svg>
  );
}

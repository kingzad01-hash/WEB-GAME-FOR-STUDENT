import { useId } from 'react';
import type { YuraMood } from '../types/app';

export type YuraRankStage = 1 | 2 | 3 | 4 | 5;

interface YuraProps {
  mood?: YuraMood;
  className?: string;
  showBook?: boolean;
  rankStage?: YuraRankStage;
  justRankedUp?: boolean;
}

const MOOD_ARIA: Record<YuraMood, string> = {
  tenang: 'Yura sang roh semanggi tampak tenang di dekat Buku Perjalanan',
  senang: 'Yura sang roh semanggi tampak gembira di dekat Buku Perjalanan',
  penasaran: 'Yura sang roh semanggi tampak penasaran di dekat Buku Perjalanan',
  sedih: 'Yura sang roh semanggi tampak murung menemanimu dengan lembut',
};

const STAGE_LABEL: Record<YuraRankStage, string> = {
  1: 'Tahap Pemula',
  2: 'Tahap Penjelajah dengan syal daun',
  3: 'Tahap Penjaga Kata dengan topi pengelana',
  4: 'Tahap Penuntun dengan lentera hangat',
  5: 'Tahap Penulis Peta dengan mahkota semanggi emas',
};

/**
 * Yura: roh semanggi kecil (mitsuba) original yang mengambang di dekat Buku Perjalanan.
 * Tumbuh bertahap sesuai Pangkat Pengelana (rankStage 1..5) di Api Unggun.
 */
export function Yura({
  mood = 'tenang',
  className = 'w-16 h-16',
  showBook = true,
  rankStage = 1,
  justRankedUp = false,
}: YuraProps) {
  const uid = useId().replace(/:/g, '');
  const glowId = `yura-glow-${uid}`;
  const bodyId = `yura-body-${uid}`;
  const cloakId = `yura-cloak-${uid}`;
  const lanternGlowId = `yura-lantern-${uid}`;

  const bodyTilt =
    mood === 'penasaran'
      ? 'rotate(-4 48 44)'
      : mood === 'sedih'
        ? 'translate(0 2)'
        : undefined;

  const sproutTransform =
    mood === 'sedih'
      ? 'translate(0 2.5) rotate(8 48 20)'
      : mood === 'penasaran'
        ? 'rotate(-7 48 20)'
        : undefined;

  const combinedClass = [
    className,
    justRankedUp ? 'animate-yura-rankup' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <svg
      viewBox="0 0 96 96"
      className={combinedClass}
      role="img"
      aria-label={`${MOOD_ARIA[mood]} (${STAGE_LABEL[rankStage]})`}
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="46%" r="48%">
          <stop
            offset="0%"
            stopColor={mood === 'sedih' ? '#9DB4C0' : '#E8C872'}
            stopOpacity={
              justRankedUp
                ? '0.72'
                : rankStage >= 5
                  ? '0.62'
                  : mood === 'senang'
                    ? '0.52'
                    : '0.38'
            }
          />
          <stop offset="100%" stopColor="#E8C872" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={lanternGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F5DE93" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#E8C872" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={bodyId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#AED4B2" />
          <stop offset="100%" stopColor="#72A47D" />
        </linearGradient>
        <linearGradient id={cloakId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop
            offset="0%"
            stopColor={rankStage >= 3 ? '#5E8E67' : '#6D9B76'}
          />
          <stop
            offset="100%"
            stopColor={rankStage >= 5 ? '#3E6547' : '#4F7958'}
          />
        </linearGradient>
      </defs>

      {/* Pendar cahaya lembut (menguat di tahap Penulis Peta atau saat naik pangkat) */}
      <circle
        cx="48"
        cy="44"
        r={rankStage >= 5 || justRankedUp ? 43 : 38}
        fill={`url(#${glowId})`}
      />

      {/* Aura lingkaran tipis untuk tahap 5 */}
      {rankStage >= 5 && (
        <circle
          cx="48"
          cy="44"
          r="33"
          fill="none"
          stroke="#D4B15C"
          strokeWidth="1"
          strokeDasharray="3 4"
          opacity="0.7"
        />
      )}

      {/* Buku Perjalanan terbuka di bawah Yura */}
      {showBook && (
        <g transform="translate(0 1)">
          {/* Sampul kulit buku */}
          <path
            d="M17 72 C27 68, 39 68, 48 73 C57 68, 69 68, 79 72 L77 83 C68 79, 57 79, 48 84 C39 79, 28 79, 19 83 Z"
            fill="#6A5A47"
            stroke="#2E3A40"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Halaman kiri & kanan */}
          <path
            d="M20 70 C29 66, 39 67, 48 72 L48 81 C39 76, 29 75, 21 79 Z"
            fill="#FBF7EE"
            stroke="#2E3A40"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M76 70 C67 66, 57 67, 48 72 L48 81 C57 76, 67 75, 75 79 Z"
            fill="#F6EFE0"
            stroke="#2E3A40"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Baris tinta samar di buku */}
          <path
            d="M26 72.5 Q35 70.5 43 73.5 M26 75.5 Q35 73.5 42 76.2 M53 73.5 Q61 70.5 70 72.5 M54 76.2 Q61 73.5 69 75.5"
            fill="none"
            stroke="#9DB4C0"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
          {/* Pita pembatas buku */}
          <path
            d="M48 73 L46 86 L48.5 84.3 L51 86 Z"
            fill="#D4B15C"
            stroke="#2E3A40"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Sosok roh semanggi mengambang */}
      <g className="animate-yura-float" transform={bodyTilt}>
        {/* Tunas tiga daun semanggi (Mitsuba) */}
        <g transform={sproutTransform}>
          <path
            d="M48 23 C48 16, 44 12, 39 13 M48 23 C48 14, 48 10, 48 8 M48 23 C49 16, 53 12, 57 13"
            fill="none"
            stroke="#4E7B57"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <ellipse
            cx="38"
            cy="12.5"
            rx="4.3"
            ry="2.9"
            transform="rotate(-24 38 12.5)"
            fill="#8FB996"
            stroke="#2E3A40"
            strokeWidth="1.2"
          />
          <ellipse
            cx="48"
            cy="7.5"
            rx="3.2"
            ry="4.2"
            fill="#A5CCA9"
            stroke="#2E3A40"
            strokeWidth="1.2"
          />
          <ellipse
            cx="58"
            cy="12.5"
            rx="4.3"
            ry="2.9"
            transform="rotate(24 58 12.5)"
            fill="#8FB996"
            stroke="#2E3A40"
            strokeWidth="1.2"
          />

          {/* Tahap 2+: daun ke-4 kecil yang mulai bersemi di samping tunas */}
          {rankStage >= 2 && (
            <ellipse
              cx="42.5"
              cy="17"
              rx="2.6"
              ry="1.8"
              transform="rotate(-38 42.5 17)"
              fill="#B9DBBA"
              stroke="#2E3A40"
              strokeWidth="1"
            />
          )}

          {/* Tahap 5: mahkota daun semanggi keemasan */}
          {rankStage >= 5 && (
            <g>
              <path
                d="M42 19 L44.5 14 L48 17.5 L51.5 14 L54 19 Z"
                fill="#E8C872"
                stroke="#2E3A40"
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
              <circle cx="48" cy="17.2" r="1.1" fill="#FBF7EE" />
            </g>
          )}
        </g>

        {/* Tahap 3+: topi pengelana kecil miring di kepala */}
        {rankStage >= 3 && (
          <g transform="rotate(-12 60 23)">
            <ellipse
              cx="60"
              cy="25.5"
              rx="8.5"
              ry="2.5"
              fill="#D4B15C"
              stroke="#2E3A40"
              strokeWidth="1.1"
            />
            <path
              d="M54.5 25 C55 20.5, 57.5 18.5, 60 18.5 C62.5 18.5, 65 20.5, 65.5 25 Z"
              fill="#E8C872"
              stroke="#2E3A40"
              strokeWidth="1.1"
            />
            <path
              d="M55 23.6 Q60 24.8 65 23.6"
              fill="none"
              stroke="#43684B"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Mantel daun */}
        <path
          d="M32 45 C25 53, 27 63, 37 62 L59 62 C69 63, 71 53, 64 45 Z"
          fill={`url(#${cloakId})`}
          stroke="#2E3A40"
          strokeWidth="1.45"
          strokeLinejoin="round"
        />

        {/* Tahap 3+: lis emas tipis pada mantel */}
        {rankStage >= 3 && (
          <path
            d="M35 60.5 Q48 62.5 61 60.5"
            fill="none"
            stroke="#E8C872"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        )}

        {/* Kepala & tubuh lembut */}
        <path
          d="M48 22 C35 22, 30 33, 32 44 C34 54, 41 59, 48 59 C55 59, 62 54, 64 44 C66 33, 61 22, 48 22 Z"
          fill={`url(#${bodyId})`}
          stroke="#2E3A40"
          strokeWidth="1.5"
        />

        {/* Tahap 2+: syal daun lembut melingkari kerah */}
        {rankStage >= 2 && (
          <g>
            <path
              d="M36 47.5 Q48 53 60 47.5 Q56 54.5 48 54.5 Q40 54.5 36 47.5 Z"
              fill="#E8C872"
              stroke="#2E3A40"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            <path
              d="M53 51 L57 59 L52.5 58 Z"
              fill="#D4B15C"
              stroke="#2E3A40"
              strokeWidth="1"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Rona pipi */}
        <ellipse
          cx="37.5"
          cy="43"
          rx="3"
          ry="1.8"
          fill={mood === 'sedih' ? '#9DB4C0' : '#E9B7B7'}
          opacity={mood === 'senang' ? '0.95' : '0.78'}
        />
        <ellipse
          cx="58.5"
          cy="43"
          rx="3"
          ry="1.8"
          fill={mood === 'sedih' ? '#9DB4C0' : '#E9B7B7'}
          opacity={mood === 'senang' ? '0.95' : '0.78'}
        />

        {/* Ekspresi wajah sesuai mood */}
        {mood === 'tenang' && (
          <>
            <path
              d="M39.5 38 Q42 35.5 44.5 38"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <path
              d="M51.5 38 Q54 35.5 56.5 38"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <path
              d="M45.5 43.5 Q48 46 50.5 43.5"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </>
        )}

        {mood === 'senang' && (
          <>
            <path
              d="M39 39 Q42 34.5 45 39"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <path
              d="M51 39 Q54 34.5 57 39"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <path
              d="M44.5 43 Q48 48 51.5 43 Z"
              fill="#E9B7B7"
              stroke="#2E3A40"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </>
        )}

        {mood === 'penasaran' && (
          <>
            <circle cx="42" cy="38" r="2.6" fill="#2E3A40" />
            <circle cx="54" cy="38" r="2.6" fill="#2E3A40" />
            <circle cx="41.2" cy="37.2" r="0.9" fill="#FBF7EE" />
            <circle cx="53.2" cy="37.2" r="0.9" fill="#FBF7EE" />
            <path
              d="M51.5 33.5 Q54.5 32 57 33.5"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
            <circle
              cx="48"
              cy="44.2"
              r="1.7"
              fill="#F6EFE0"
              stroke="#2E3A40"
              strokeWidth="1.4"
            />
          </>
        )}

        {mood === 'sedih' && (
          <>
            <path
              d="M39 35.2 Q42 33.8 44.5 36.2"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <path
              d="M57 35.2 Q54 33.8 51.5 36.2"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <path
              d="M39.5 39.2 Q42 41 44.5 39.2"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
            <path
              d="M51.5 39.2 Q54 41 56.5 39.2"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
            <circle cx="57.8" cy="41.2" r="1.3" fill="#9DB4C0" />
            <path
              d="M45.5 45.2 Q48 43.2 50.5 45.2"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </>
        )}

        {/* Kancing emas mantel */}
        <circle
          cx="48"
          cy="52.5"
          r="2.2"
          fill="#E8C872"
          stroke="#2E3A40"
          strokeWidth="1.1"
        />

        {/* Tahap 4+: lentera hangat mini melayang di samping kanan Yura */}
        {rankStage >= 4 && (
          <g>
            <circle cx="77" cy="49" r="9" fill={`url(#${lanternGlowId})`} />
            <path
              d="M77 38 C77 35.5, 79 34.5, 81 36"
              fill="none"
              stroke="#2E3A40"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            <rect
              x="72.5"
              y="42"
              width="9"
              height="11"
              rx="2.6"
              fill="#FBF7EE"
              stroke="#2E3A40"
              strokeWidth="1.2"
            />
            <ellipse cx="77" cy="48" rx="2.4" ry="3.2" fill="#E8C872" />
            <path
              d="M72 42 L82 42 M73 53 L81 53"
              stroke="#6A5A47"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Tahap 5: pena bulu kecil / gulungan peta di sisi kiri */}
        {rankStage >= 5 && (
          <g transform="rotate(-18 20 49)">
            <path
              d="M17 55 L22 41 C24.5 43, 24.5 48, 20 53 Z"
              fill="#FBF7EE"
              stroke="#2E3A40"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            <line
              x1="17"
              y1="56"
              x2="21.5"
              y2="43"
              stroke="#B88C28"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          </g>
        )}
      </g>

      {/* Partikel cahaya sesuai suasana & kenaikan pangkat */}
      {(mood === 'senang' || justRankedUp) && (
        <>
          <circle cx="21" cy="28" r="2.2" fill="#E8C872" opacity="0.95" />
          <circle cx="74" cy="25" r="2" fill="#E8C872" opacity="0.9" />
          <path
            d="M74 37 L75.5 40.5 L79 42 L75.5 43.5 L74 47 L72.5 43.5 L69 42 L72.5 40.5 Z"
            fill="#E8C872"
            opacity="0.9"
          />
          {justRankedUp && (
            <path
              d="M21 40 L22.3 43 L25.3 44.3 L22.3 45.6 L21 48.6 L19.7 45.6 L16.7 44.3 L19.7 43 Z"
              fill="#E8C872"
              opacity="0.95"
            />
          )}
        </>
      )}
      {mood === 'penasaran' && !justRankedUp && (
        <text
          x="71"
          y="29"
          fontSize="12"
          fontWeight="700"
          fill="#43684B"
          opacity="0.85"
        >
          ?
        </text>
      )}
      {mood === 'tenang' && !justRankedUp && (
        <>
          <circle cx="22" cy="32" r="1.8" fill="#E8C872" opacity="0.85" />
          <circle cx="72" cy="30" r="1.5" fill="#E8C872" opacity="0.8" />
        </>
      )}
    </svg>
  );
}

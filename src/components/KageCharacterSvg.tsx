import { useId } from 'react';
import type { KageCharacterId, KageExpression } from '../types/app';

interface KageCharacterSvgProps {
  characterId: KageCharacterId;
  expression?: KageExpression;
  cloakColor?: string;
  locked?: boolean;
  className?: string;
}

const CHARACTER_LABELS: Record<KageCharacterId, string> = {
  bonyari: 'Bonyari',
  gucha: 'Gucha',
  sassa: 'Sassa',
  kachikochi: 'Kachikochi',
  kuragariou: 'Kuragari-ō',
};

const EXPRESSION_LABELS: Record<KageExpression, string> = {
  idle: 'menunggu',
  serang: 'menyerang',
  terkena: 'terkejut',
  tenang: 'tenang',
};

/**
 * Ilustrasi SVG original bergaya cat air lembut untuk 4 Bayangan & Kuragari-ō.
 * Setiap tokoh memiliki 4 ekspresi: idle, serang, terkena, tenang.
 */
export function KageCharacterSvg({
  characterId,
  expression = 'idle',
  cloakColor = '#6E5A8A',
  locked = false,
  className = 'w-28 h-28',
}: KageCharacterSvgProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `kage-grad-${uid}`;
  const isAgitated = expression === 'serang';

  if (locked) {
    return (
      <svg
        viewBox="0 0 120 120"
        className={className}
        role="img"
        aria-label={`${CHARACTER_LABELS[characterId]} belum terbuka`}
      >
        <circle cx="60" cy="62" r="42" fill="#9DB4C0" opacity="0.22" />
        <path
          d={
            characterId === 'kuragariou'
              ? 'M36 96 L42 46 Q46 28 60 28 Q74 28 78 46 L84 96 L72 90 L60 98 L48 90 Z'
              : characterId === 'kachikochi'
                ? 'M32 42 Q32 32 44 32 L76 32 Q88 32 88 42 L86 84 Q86 92 74 92 L46 92 Q34 92 34 84 Z'
                : 'M30 64 Q30 34 60 34 Q90 34 90 64 Q90 92 60 92 Q30 92 30 64 Z'
          }
          fill="#5A6A72"
          opacity="0.32"
        />
        <text
          x="60"
          y="69"
          textAnchor="middle"
          fontSize="24"
          fontWeight="700"
          fill="#5A6A72"
          opacity="0.65"
        >
          ?
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 120 120"
      className={`${className} ${isAgitated ? 'animate-shadow-agitate' : ''}`}
      role="img"
      aria-label={`${CHARACTER_LABELS[characterId]} dalam ekspresi ${EXPRESSION_LABELS[expression]}`}
    >
      {/* 1. BONYARI: awan abu-ungu bulat, mata sayu, topi tidur kecil */}
      {characterId === 'bonyari' && (
        <g>
          <defs>
            <radialGradient id={gradId} cx="42%" cy="38%" r="60%">
              <stop offset="0%" stopColor="#D6CBE5" />
              <stop offset="100%" stopColor="#B8A9C9" />
            </radialGradient>
          </defs>
          <circle cx="60" cy="66" r="44" fill="#6E5A8A" opacity="0.12" />
          {/* Tubuh awan bulat lembut */}
          <path
            d="M27 72 C21 63, 25 50, 35 48 C37 36, 51 31, 63 36 C74 31, 88 39, 88 51 C97 55, 97 70, 88 76 C84 88, 69 91, 59 88 C47 93, 30 86, 27 72 Z"
            fill={`url(#${gradId})`}
            stroke="#2E3A40"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Topi tidur kecil miring */}
          <path
            d="M44 37 C46 21, 59 16, 71 21 L63 36 Z"
            fill="#6E5A8A"
            stroke="#2E3A40"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle
            cx="73"
            cy="21"
            r="4.5"
            fill="#FBF7EE"
            stroke="#2E3A40"
            strokeWidth="1.5"
          />

          {/* Ekspresi Bonyari */}
          {expression === 'idle' && (
            <g>
              <path
                d="M42 58 L52 58 M68 58 L78 58"
                stroke="#2E3A40"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M43 58 Q47 64 51 58 M69 58 Q73 64 77 58"
                fill="#FBF7EE"
                stroke="#2E3A40"
                strokeWidth="1.6"
              />
              <ellipse
                cx="60"
                cy="71"
                rx="3.2"
                ry="4"
                fill="#6E5A8A"
                stroke="#2E3A40"
                strokeWidth="1.5"
              />
            </g>
          )}
          {expression === 'serang' && (
            <g>
              <path
                d="M41 56 Q47 61 52 56 M68 56 Q73 61 79 56"
                fill="none"
                stroke="#2E3A40"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <path
                d="M50 71 Q55 67 60 71 Q65 75 70 71"
                fill="none"
                stroke="#2E3A40"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="24" cy="44" r="4" fill="#B8A9C9" opacity="0.8" />
              <circle cx="96" cy="42" r="3.5" fill="#6E5A8A" opacity="0.6" />
            </g>
          )}
          {expression === 'terkena' && (
            <g>
              <circle
                cx="47"
                cy="58"
                r="4.8"
                fill="#FBF7EE"
                stroke="#2E3A40"
                strokeWidth="1.8"
              />
              <circle
                cx="73"
                cy="58"
                r="4.8"
                fill="#FBF7EE"
                stroke="#2E3A40"
                strokeWidth="1.8"
              />
              <circle cx="47" cy="58" r="2" fill="#2E3A40" />
              <circle cx="73" cy="58" r="2" fill="#2E3A40" />
              <path
                d="M55 72 Q60 67 65 72"
                fill="none"
                stroke="#2E3A40"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <text x="90" y="36" fontSize="14" fontWeight="700" fill="#6E5A8A">
                ?
              </text>
            </g>
          )}
          {expression === 'tenang' && (
            <g>
              <path
                d="M42 60 Q47 64 52 60 M68 60 Q73 64 78 60"
                fill="none"
                stroke="#2E3A40"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M56 71 Q60 74 64 71"
                fill="none"
                stroke="#2E3A40"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <text x="86" y="38" fontSize="11" fontWeight="700" fill="#6E5A8A">
                z
              </text>
              <text x="94" y="30" fontSize="13" fontWeight="700" fill="#6E5A8A">
                Z
              </text>
            </g>
          )}
        </g>
      )}

      {/* 2. GUCHA: gumpalan coretan hitam dengan satu mata besar */}
      {characterId === 'gucha' && (
        <g>
          <defs>
            <radialGradient id={gradId} cx="45%" cy="40%" r="58%">
              <stop offset="0%" stopColor="#525266" />
              <stop offset="100%" stopColor="#3C3C4A" />
            </radialGradient>
          </defs>
          <circle cx="60" cy="64" r="44" fill="#E9B7B7" opacity="0.22" />
          {/* Coretan luar bergerigi lembut */}
          <path
            d="M32 54 C24 44, 34 30, 48 34 C54 22, 70 24, 74 36 C89 32, 96 47, 87 57 C95 69, 86 84, 74 82 C68 94, 52 94, 46 82 C31 85, 23 70, 32 54 Z"
            fill={`url(#${gradId})`}
            stroke="#2E3A40"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M27 42 Q35 32 42 38 M79 34 Q90 36 91 46 M28 76 Q32 88 43 85"
            fill="none"
            stroke="#2E3A40"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Satu mata besar + ekspresi */}
          {expression === 'idle' && (
            <g>
              <circle
                cx="60"
                cy="55"
                r="14"
                fill="#FBF7EE"
                stroke="#2E3A40"
                strokeWidth="2"
              />
              <circle cx="60" cy="55" r="7.5" fill="#E9B7B7" />
              <circle cx="60" cy="55" r="3.6" fill="#2E3A40" />
              <circle cx="57.5" cy="52.5" r="1.8" fill="#FBF7EE" />
              <path
                d="M48 74 L54 78 L60 74 L66 78 L72 74"
                fill="none"
                stroke="#E9B7B7"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}
          {expression === 'serang' && (
            <g>
              <circle
                cx="60"
                cy="54"
                r="15"
                fill="#FBF7EE"
                stroke="#2E3A40"
                strokeWidth="2.2"
              />
              <circle cx="60" cy="54" r="8.5" fill="#B45D5D" />
              <circle cx="60" cy="54" r="3" fill="#2E3A40" />
              <path
                d="M45 43 L56 48 M75 43 L64 48"
                stroke="#E9B7B7"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M45 73 Q60 85 75 73"
                fill="#E9B7B7"
                stroke="#2E3A40"
                strokeWidth="1.8"
              />
            </g>
          )}
          {expression === 'terkena' && (
            <g>
              <ellipse
                cx="60"
                cy="55"
                rx="13"
                ry="10"
                fill="#FBF7EE"
                stroke="#2E3A40"
                strokeWidth="2"
              />
              <path
                d="M54 51 L60 55 L54 59 M66 51 L60 55 L66 59"
                fill="none"
                stroke="#2E3A40"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="60" cy="75" r="3.5" fill="#E9B7B7" />
            </g>
          )}
          {expression === 'tenang' && (
            <g>
              <circle
                cx="60"
                cy="55"
                r="13"
                fill="#FBF7EE"
                stroke="#2E3A40"
                strokeWidth="1.8"
              />
              <path
                d="M52 56 Q60 49 68 56"
                fill="none"
                stroke="#2E3A40"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M52 74 Q60 79 68 74"
                fill="none"
                stroke="#E9B7B7"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          )}
        </g>
      )}

      {/* 3. SASSA: bola berduri kecil, stopwatch di perut, kaki panjang */}
      {characterId === 'sassa' && (
        <g>
          <defs>
            <radialGradient id={gradId} cx="42%" cy="35%" r="60%">
              <stop offset="0%" stopColor="#F5DDA0" />
              <stop offset="100%" stopColor="#E8C872" />
            </radialGradient>
          </defs>
          {/* Kaki panjang */}
          {expression === 'tenang' ? (
            <g
              fill="none"
              stroke="#2E3A40"
              strokeWidth="2.8"
              strokeLinecap="round"
            >
              <path d="M49 82 L44 96 L36 96" />
              <path d="M71 82 L76 96 L84 96" />
            </g>
          ) : (
            <g
              fill="none"
              stroke="#2E3A40"
              strokeWidth="2.8"
              strokeLinecap="round"
            >
              <path d="M50 82 L46 105 L40 105" />
              <path d="M70 82 L75 104 L82 104" />
            </g>
          )}

          {/* Tubuh bola berduri lembut */}
          <path
            d="M60 22 L66 31 L77 25 L77 36 L89 36 L83 47 L93 55 L83 62 L88 73 L77 73 L74 84 L64 79 L60 88 L56 79 L46 84 L43 73 L32 73 L37 62 L27 55 L37 47 L31 36 L43 36 L43 25 L54 31 Z"
            fill={`url(#${gradId})`}
            stroke="#2E3A40"
            strokeWidth="2"
            strokeLinejoin="round"
          />

          {/* Stopwatch di perut */}
          <rect
            x="57"
            y="53"
            width="6"
            height="4"
            rx="1"
            fill="#2E3A40"
          />
          <circle
            cx="60"
            cy="67"
            r="10.5"
            fill="#FBF7EE"
            stroke="#2E3A40"
            strokeWidth="1.9"
          />
          <path
            d="M60 67 L60 60.5 M60 67 L65 69"
            stroke="#B45D5D"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Ekspresi mata Sassa */}
          {expression === 'idle' && (
            <g>
              <circle cx="51" cy="45" r="2.8" fill="#2E3A40" />
              <circle cx="69" cy="45" r="2.8" fill="#2E3A40" />
              <circle cx="50.3" cy="44.2" r="1" fill="#FBF7EE" />
              <circle cx="68.3" cy="44.2" r="1" fill="#FBF7EE" />
            </g>
          )}
          {expression === 'serang' && (
            <g>
              <path
                d="M46 40 L54 43 M74 40 L66 43"
                stroke="#2E3A40"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="51" cy="46" r="2.8" fill="#2E3A40" />
              <circle cx="69" cy="46" r="2.8" fill="#2E3A40" />
              <path
                d="M19 46 L25 46 M17 53 L24 53"
                stroke="#2E3A40"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          )}
          {expression === 'terkena' && (
            <g>
              <circle
                cx="51"
                cy="45"
                r="3.8"
                fill="#FBF7EE"
                stroke="#2E3A40"
                strokeWidth="1.8"
              />
              <circle
                cx="69"
                cy="45"
                r="3.8"
                fill="#FBF7EE"
                stroke="#2E3A40"
                strokeWidth="1.8"
              />
              <circle cx="51" cy="45" r="1.5" fill="#2E3A40" />
              <circle cx="69" cy="45" r="1.5" fill="#2E3A40" />
            </g>
          )}
          {expression === 'tenang' && (
            <g>
              <path
                d="M47 46 Q51 42 55 46 M65 46 Q69 42 73 46"
                fill="none"
                stroke="#2E3A40"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </g>
          )}
        </g>
      )}

      {/* 4. KACHIKOCHI: balok batu berlumut, mata kecil di celah */}
      {characterId === 'kachikochi' && (
        <g>
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#9FA3A8" />
              <stop offset="100%" stopColor="#7C8086" />
            </linearGradient>
          </defs>
          {/* Balok batu berlumut */}
          <path
            d="M32 36 L44 28 L78 28 L88 38 L86 84 L74 92 L42 92 L32 82 Z"
            fill={`url(#${gradId})`}
            stroke="#2E3A40"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Bercak lumut lembut */}
          <path
            d="M35 37 Q44 30 56 34 Q51 41 38 42 Z"
            fill="#8FB996"
            stroke="#2E3A40"
            strokeWidth="1.4"
          />
          <path
            d="M68 85 Q78 81 84 85 L75 91 Z"
            fill="#8FB996"
            stroke="#2E3A40"
            strokeWidth="1.3"
          />

          {/* Celah gelap di wajah batu */}
          <path
            d="M38 56 L48 53 L72 53 L82 57 L78 65 L42 65 Z"
            fill="#2E3A40"
          />

          {/* Retakan saat terkena */}
          {expression === 'terkena' && (
            <path
              d="M62 29 L58 41 L64 47 L60 53"
              fill="none"
              stroke="#E8C872"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Ekspresi mata kecil di celah */}
          {expression === 'idle' && (
            <g>
              <circle cx="51" cy="59" r="2.8" fill="#E8C872" />
              <circle cx="69" cy="59" r="2.8" fill="#E8C872" />
            </g>
          )}
          {expression === 'serang' && (
            <g>
              <path
                d="M47 57 L54 60 L48 62 Z"
                fill="#E8C872"
              />
              <path
                d="M73 57 L66 60 L72 62 Z"
                fill="#E8C872"
              />
              <circle cx="24" cy="70" r="3" fill="#8A8D91" />
              <circle cx="96" cy="66" r="2.6" fill="#8A8D91" />
            </g>
          )}
          {expression === 'terkena' && (
            <g>
              <circle cx="51" cy="59" r="3.6" fill="#FBF7EE" />
              <circle cx="69" cy="59" r="3.6" fill="#FBF7EE" />
              <circle cx="51" cy="59" r="1.5" fill="#2E3A40" />
              <circle cx="69" cy="59" r="1.5" fill="#2E3A40" />
            </g>
          )}
          {expression === 'tenang' && (
            <g>
              <path
                d="M47 60 Q51 56 55 60 M65 60 Q69 56 73 60"
                fill="none"
                stroke="#8FB996"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              {/* Tunas daun kecil tumbuh di atas batu */}
              <path
                d="M60 28 L60 19"
                stroke="#43684B"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <ellipse
                cx="55"
                cy="18"
                rx="4.2"
                ry="2.6"
                transform="rotate(-24 55 18)"
                fill="#8FB996"
                stroke="#2E3A40"
                strokeWidth="1.2"
              />
              <ellipse
                cx="65"
                cy="18"
                rx="4.2"
                ry="2.6"
                transform="rotate(24 65 18)"
                fill="#8FB996"
                stroke="#2E3A40"
                strokeWidth="1.2"
              />
            </g>
          )}
        </g>
      )}

      {/* 5. KURAGARI-O: sosok tinggi berjubah compang-camping, mahkota serpihan kanji, mata kuning */}
      {characterId === 'kuragariou' && (
        <g>
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={cloakColor} />
              <stop offset="100%" stopColor="#2B2F3A" />
            </linearGradient>
          </defs>
          <ellipse cx="60" cy="64" rx="44" ry="48" fill={cloakColor} opacity="0.16" />

          {/* Mahkota serpihan kanji melayang */}
          <g
            fill="#E8C872"
            stroke="#2E3A40"
            strokeWidth="1.3"
            strokeLinejoin="round"
          >
            <path d="M40 27 L44 16 L49 25 Z" />
            <path d="M55 22 L60 10 L65 22 Z" />
            <path d="M71 25 L76 16 L80 27 Z" />
            <path
              d="M49 18 L53 18 M67 18 L71 18"
              stroke="#E8C872"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>

          {/* Jubah tinggi compang-camping */}
          <path
            d="M36 99 L41 48 C42 32, 50 26, 60 26 C70 26, 78 32, 79 48 L84 99 L76 92 L69 101 L60 93 L51 101 L44 92 Z"
            fill={`url(#${gradId})`}
            stroke="#2E3A40"
            strokeWidth="2"
            strokeLinejoin="round"
          />

          {/* Tudung gelap */}
          <path
            d="M46 47 C46 34, 52 30, 60 30 C68 30, 74 34, 74 47 C71 54, 65 56, 60 56 C55 56, 49 54, 46 47 Z"
            fill="#21252E"
            stroke="#2E3A40"
            strokeWidth="1.5"
          />

          {/* Kerah compang */}
          <path
            d="M41 56 L51 62 L60 58 L69 62 L79 56"
            fill="none"
            stroke={cloakColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Ekspresi mata kuning Kuragari-ō */}
          {expression === 'idle' && (
            <g>
              <ellipse cx="53" cy="45" rx="3.3" ry="2.6" fill="#F2C94C" />
              <ellipse cx="67" cy="45" rx="3.3" ry="2.6" fill="#F2C94C" />
            </g>
          )}
          {expression === 'serang' && (
            <g>
              <path d="M48 42 L56 45 L49 48 Z" fill="#F2C94C" />
              <path d="M72 42 L64 45 L71 48 Z" fill="#F2C94C" />
              <circle cx="29" cy="40" r="2.8" fill="#E8C872" opacity="0.85" />
              <circle cx="91" cy="40" r="2.8" fill="#E8C872" opacity="0.85" />
            </g>
          )}
          {expression === 'terkena' && (
            <g>
              <path
                d="M49 43 L56 46 L49 49 M71 43 L64 46 L71 49"
                fill="none"
                stroke="#F2C94C"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}
          {expression === 'tenang' && (
            <g>
              <path
                d="M49 46 Q53 41 57 46 M63 46 Q67 41 71 46"
                fill="none"
                stroke="#F2C94C"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <path
                d="M55 51 Q60 54 65 51"
                fill="none"
                stroke="#E8C872"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </g>
          )}
        </g>
      )}
    </svg>
  );
}

import { useId } from 'react';
import type { RegionId, TimeOfDay } from '../types/app';

export function getTimeOfDayByDeviceClock(date = new Date()): TimeOfDay {
  const hour = date.getHours();
  if (hour >= 5 && hour < 16) return 'pagi';
  if (hour >= 16 && hour < 19) return 'senja';
  return 'malam';
}

export function getTimeOfDayLabel(timeOfDay: TimeOfDay): string {
  if (timeOfDay === 'pagi') return 'Pagi';
  if (timeOfDay === 'senja') return 'Senja';
  return 'Malam';
}

interface RegionPanoramaSvgProps {
  regionId: RegionId;
  timeOfDay?: TimeOfDay;
  className?: string;
}

const SKY_PALETTE: Record<
  TimeOfDay,
  { top: string; mid: string; bottom: string; celestial: string; haze: string }
> = {
  pagi: {
    top: '#DCE9EE',
    mid: '#F4EFE0',
    bottom: '#FBF7EE',
    celestial: '#F7E3A1',
    haze: '#FFFFFF',
  },
  senja: {
    top: '#D4A59A',
    mid: '#F0CFA0',
    bottom: '#F6E8CC',
    celestial: '#F2B866',
    haze: '#F9DFC2',
  },
  malam: {
    top: '#2D3E4E',
    mid: '#4C6478',
    bottom: '#7E95A6',
    celestial: '#FBF3D5',
    haze: '#B4C7D4',
  },
};

/**
 * 6 Latar Wilayah original bergaya cat air lembut dengan 3 variasi waktu (pagi, senja, malam)
 * serta animasi pelan (kabut, salju, daun, bintang).
 */
export function RegionPanoramaSvg({
  regionId,
  timeOfDay = getTimeOfDayByDeviceClock(),
  className = 'w-full h-full',
}: RegionPanoramaSvgProps) {
  const uid = useId().replace(/:/g, '');
  const skyGrad = `sky-${regionId}-${uid}`;
  const washGrad = `wash-${regionId}-${uid}`;
  const auraGrad = `aura-${regionId}-${uid}`;
  const sky = SKY_PALETTE[timeOfDay];
  const isNight = timeOfDay === 'malam';

  return (
    <svg
      viewBox="0 0 800 300"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={skyGrad} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={sky.top} />
          <stop offset="55%" stopColor={sky.mid} />
          <stop offset="100%" stopColor={sky.bottom} />
        </linearGradient>
        <linearGradient id={washGrad} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={sky.haze} stopOpacity="0.45" />
          <stop offset="100%" stopColor={sky.bottom} stopOpacity="0.08" />
        </linearGradient>
        <radialGradient id={auraGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={sky.celestial} stopOpacity="0.7" />
          <stop offset="100%" stopColor={sky.celestial} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Kanvas langit cat air */}
      <rect width="800" height="300" fill={`url(#${skyGrad})`} />

      {/* Matahari atau bulan lembut */}
      {regionId !== 'menara_langit' && (
        <g>
          <circle cx="660" cy="68" r="58" fill={`url(#${auraGrad})`} />
          <circle
            cx="660"
            cy="68"
            r={isNight ? '18' : '24'}
            fill={sky.celestial}
            opacity={isNight ? 0.92 : 0.88}
          />
          {isNight && (
            <circle cx="668" cy="62" r="15" fill={sky.top} opacity="0.88" />
          )}
        </g>
      )}

      {/* Bintang malam umum (selain Menara Langit yang punya bintang khusus) */}
      {isNight && regionId !== 'menara_langit' && (
        <g fill="#FBF7EE">
          <circle cx="110" cy="48" r="1.8" className="animate-twinkle" />
          <circle cx="240" cy="36" r="1.5" className="animate-twinkle" />
          <circle cx="380" cy="58" r="1.9" className="animate-twinkle" />
          <circle cx="515" cy="42" r="1.4" className="animate-twinkle" />
        </g>
      )}

      {/* 1. DESA AWAL: musim semi, sawah berundak, atap desa, lentera, daun/kelopak jatuh */}
      {regionId === 'desa_awal' && (
        <g>
          <path
            d="M0 175 Q220 135 440 165 T800 155 L800 300 L0 300 Z"
            fill={isNight ? '#4F6B57' : '#A7CCA9'}
            opacity="0.7"
          />
          <path
            d="M0 205 Q190 185 380 205 T800 198 L800 300 L0 300 Z"
            fill={isNight ? '#425E4A' : '#8FB996'}
          />
          {/* Petak sawah berundak */}
          <path
            d="M0 242 Q210 220 430 245 T800 238 L800 300 L0 300 Z"
            fill={isNight ? '#354F3D' : '#73A27B'}
          />
          <path
            d="M40 246 Q210 228 380 250 M120 272 Q300 255 510 276"
            fill="none"
            stroke="#F6EFE0"
            strokeWidth="2"
            opacity="0.45"
          />
          {/* Rumah desa & lentera kayu */}
          <g transform="translate(150 152)">
            <rect
              x="16"
              y="26"
              width="66"
              height="34"
              rx="3"
              fill="#F6EFE0"
              opacity="0.92"
            />
            <path
              d="M6 28 L49 6 L92 28 Z"
              fill={isNight ? '#4E4B45' : '#8B7355'}
            />
            <rect
              x="42"
              y="39"
              width="14"
              height="21"
              fill="#E8C872"
              opacity={isNight ? 0.95 : 0.72}
            />
          </g>
          {/* Lentera desa di tepi jalan */}
          <g transform="translate(310 172)">
            <line
              x1="10"
              y1="8"
              x2="10"
              y2="54"
              stroke="#5A4630"
              strokeWidth="3"
            />
            <circle cx="10" cy="14" r="14" fill="#E8C872" opacity="0.35" />
            <rect
              x="5"
              y="7"
              width="10"
              height="14"
              rx="4"
              fill="#F7DF8D"
              stroke="#8B6420"
              strokeWidth="1.2"
            />
          </g>
          {/* Kelopak musim semi jatuh pelan */}
          <g className="animate-leaf">
            <ellipse
              cx="230"
              cy="75"
              rx="5"
              ry="3"
              transform="rotate(-20 230 75)"
              fill="#E9B7B7"
            />
            <ellipse
              cx="490"
              cy="95"
              rx="4.5"
              ry="2.8"
              transform="rotate(24 490 95)"
              fill="#E9B7B7"
            />
            <ellipse
              cx="610"
              cy="60"
              rx="4"
              ry="2.5"
              transform="rotate(-15 610 60)"
              fill="#A5CCA9"
            />
          </g>
        </g>
      )}

      {/* 2. HUTAN EMBUN: kabut pagi, pepohonan tinggi, jalan setapak */}
      {regionId === 'hutan_embun' && (
        <g>
          <path
            d="M0 190 Q240 165 500 185 T800 175 L800 300 L0 300 Z"
            fill={isNight ? '#354F47' : '#7CA692'}
          />
          {/* Deretan pohon pinus lembut */}
          {[90, 175, 290, 440, 565, 690].map((x, idx) => {
            const h = 72 + (idx % 3) * 18;
            return (
              <g key={x} transform={`translate(${x} ${205 - h})`}>
                <path
                  d={`M0 ${h} L22 0 L44 ${h} Z`}
                  fill={isNight ? '#283F37' : '#58856F'}
                  opacity="0.88"
                />
                <path
                  d={`M5 ${h - 18} L22 14 L39 ${h - 18} Z`}
                  fill={isNight ? '#355147' : '#6F9C84'}
                  opacity="0.7"
                />
              </g>
            );
          })}
          {/* Jalan setapak berliku */}
          <path
            d="M0 245 Q240 220 430 248 T800 240 L800 300 L0 300 Z"
            fill={isNight ? '#2D413A' : '#648F78'}
          />
          <path
            d="M120 300 Q310 250 470 248 T720 224"
            fill="none"
            stroke="#EAE2CE"
            strokeWidth="22"
            strokeLinecap="round"
            opacity="0.58"
          />
          {/* Pita kabut bergerak pelan */}
          <g className="animate-mist" opacity="0.52">
            <ellipse cx="220" cy="195" rx="220" ry="22" fill={sky.haze} />
            <ellipse cx="580" cy="210" rx="210" ry="20" fill={sky.haze} />
          </g>
        </g>
      )}

      {/* 3. KOTA SUNGAI: jembatan, atap pasar, perahu */}
      {regionId === 'kota_sungai' && (
        <g>
          {/* Atap pasar tepi sungai */}
          <g opacity={isNight ? 0.85 : 0.94}>
            <rect x="68" y="132" width="120" height="58" fill="#F6EFE0" />
            <path d="M56 135 L128 106 L200 135 Z" fill="#B47260" />
            <rect x="206" y="144" width="96" height="46" fill="#EFE4CE" />
            <path d="M196 146 L254 122 L312 146 Z" fill="#6F8F9C" />
            <rect x="570" y="136" width="136" height="54" fill="#F6EFE0" />
            <path d="M558 139 L638 110 L718 139 Z" fill="#9A6D4C" />
          </g>
          {/* Air sungai lembut */}
          <rect
            x="0"
            y="188"
            width="800"
            height="112"
            fill={isNight ? '#425E70' : '#96B8C8'}
          />
          <path
            d="M60 225 Q160 218 260 225 M480 248 Q585 241 690 248"
            fill="none"
            stroke="#FBF7EE"
            strokeWidth="2.2"
            opacity="0.45"
          />
          {/* Jembatan lengkung */}
          <path
            d="M270 198 Q405 142 540 198 L540 212 Q405 158 270 212 Z"
            fill="#8D6E53"
          />
          <path
            d="M274 186 Q405 130 536 186"
            fill="none"
            stroke="#6A513B"
            strokeWidth="3"
          />
          {/* Perahu kecil */}
          <g className="animate-mist" transform="translate(180 232)">
            <path d="M0 12 Q45 28 96 12 L84 26 L12 26 Z" fill="#7D5E43" />
            <circle cx="48" cy="9" r="5" fill="#E8C872" opacity="0.9" />
          </g>
        </g>
      )}

      {/* 4. PEGUNUNGAN SALJU: gunung bersalju, penginapan air panas, salju turun */}
      {regionId === 'pegunungan_salju' && (
        <g>
          <path
            d="M0 215 L145 92 L290 205 L455 78 L630 200 L800 115 L800 300 L0 300 Z"
            fill={isNight ? '#5C7487' : '#A9BECA'}
          />
          {/* Puncak salju */}
          <path
            d="M145 92 L185 128 L156 126 L138 138 L108 126 Z M455 78 L508 124 L472 119 L452 135 L414 120 Z"
            fill="#FBF7EE"
            opacity="0.92"
          />
          {/* Lereng putih lembut */}
          <path
            d="M0 212 Q240 185 480 210 T800 195 L800 300 L0 300 Z"
            fill={isNight ? '#D4DFE6' : '#F4F7F8'}
          />
          {/* Penginapan air panas & uap */}
          <g transform="translate(530 165)">
            <rect x="12" y="24" width="110" height="44" fill="#EFE4CE" />
            <path d="M0 26 L67 4 L134 26 Z" fill="#5D6B73" />
            <rect x="52" y="42" width="24" height="26" fill="#E8C872" />
            <path
              d="M150 48 Q144 30 156 18 M172 52 Q165 32 178 16"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.65"
              className="animate-mist"
            />
          </g>
          {/* Salju turun pelan */}
          <g className="animate-snow" fill="#FFFFFF">
            <circle cx="120" cy="40" r="3" />
            <circle cx="240" cy="70" r="2.2" />
            <circle cx="380" cy="30" r="2.8" />
            <circle cx="520" cy="60" r="2.4" />
            <circle cx="670" cy="45" r="3" />
          </g>
        </g>
      )}

      {/* 5. DATARAN RERUNTUHAN: pilar kuno, langit senja, kunang-kunang */}
      {regionId === 'dataran_reruntuhan' && (
        <g>
          <path
            d="M0 205 Q260 175 520 202 T800 192 L800 300 L0 300 Z"
            fill={isNight ? '#4C4E46' : '#B9A67D'}
            opacity="0.7"
          />
          <path
            d="M0 232 Q310 214 580 235 T800 225 L800 300 L0 300 Z"
            fill={isNight ? '#3D423A' : '#8D8E6B'}
          />
          {/* Bangunan / gerbang batu kuno */}
          <g transform="translate(175 112)">
            <rect x="0" y="18" width="24" height="106" rx="3" fill="#B5AB99" />
            <rect x="86" y="18" width="24" height="106" rx="3" fill="#A99F8D" />
            <rect x="-10" y="6" width="130" height="18" rx="4" fill="#C4BA9F" />
            <path
              d="M4 34 Q18 28 24 44 M86 58 Q96 48 110 62"
              fill="none"
              stroke="#6F946E"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>
          <g transform="translate(495 142)">
            <rect x="0" y="14" width="20" height="82" rx="3" fill="#B5AB99" />
            <rect x="44" y="34" width="20" height="62" rx="3" fill="#A99F8D" />
          </g>
          {/* Kunang-kunang hangat */}
          <g fill="#E8C872" className="animate-twinkle">
            <circle cx="290" cy="160" r="2.6" />
            <circle cx="425" cy="182" r="2.2" />
            <circle cx="590" cy="150" r="2.5" />
          </g>
        </g>
      )}

      {/* 6. MENARA LANGIT: malam berbintang, aurora, menara putih di atas awan */}
      {regionId === 'menara_langit' && (
        <g>
          {/* Lapis langit biru-malam lembut agar aurora & bintang selalu tampak */}
          <rect
            width="800"
            height="300"
            fill={timeOfDay === 'pagi' ? '#516B82' : '#2C3D4F'}
            opacity="0.72"
          />
          {/* Pita aurora */}
          <path
            d="M0 95 Q190 40 390 88 T800 58 L800 135 Q580 155 370 112 T0 142 Z"
            fill="#8FB996"
            opacity="0.34"
            className="animate-mist"
          />
          <path
            d="M80 65 Q280 28 490 74 T800 44 L800 92 Q560 110 350 82 T80 105 Z"
            fill="#E9B7B7"
            opacity="0.22"
            className="animate-mist"
          />
          {/* Bintang berkelip */}
          <g fill="#FBF7EE" className="animate-twinkle">
            <circle cx="115" cy="48" r="2" />
            <circle cx="235" cy="72" r="1.6" />
            <circle cx="350" cy="36" r="2.2" />
            <circle cx="510" cy="52" r="1.7" />
            <circle cx="645" cy="40" r="2.4" />
            <circle cx="725" cy="85" r="1.8" />
          </g>
          {/* Menara putih */}
          <g transform="translate(352 68)">
            <path d="M22 180 L30 34 L66 34 L74 180 Z" fill="#F6EFE0" />
            <path d="M24 36 L48 2 L72 36 Z" fill="#D4B15C" />
            <circle cx="48" cy="54" r="6" fill="#E8C872" />
          </g>
          {/* Lautan awan di dasar */}
          <g fill="#FBF7EE" opacity="0.9">
            <ellipse cx="140" cy="272" rx="180" ry="44" />
            <ellipse cx="395" cy="280" rx="220" ry="48" />
            <ellipse cx="660" cy="270" rx="190" ry="44" />
          </g>
        </g>
      )}

      {/* Lapis wash cat air halus di atas kanvas */}
      <rect width="800" height="300" fill={`url(#${washGrad})`} />
    </svg>
  );
}

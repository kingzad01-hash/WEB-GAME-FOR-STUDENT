import { getAvatarMeta, type TravelerAvatarId } from '../data/avatars';

interface TravelerAvatarSvgProps {
  avatarId?: TravelerAvatarId | number | null;
  className?: string;
}

/**
 * 8 avatar SVG original bertema pengelana kecil dengan gaya cat air lembut.
 */
export function TravelerAvatarSvg({
  avatarId = 1,
  className = 'w-12 h-12',
}: TravelerAvatarSvgProps) {
  const meta = getAvatarMeta(avatarId);
  const id = meta.id;

  return (
    <svg
      viewBox="0 0 80 80"
      className={className}
      role="img"
      aria-label={`Avatar Pengelana: ${meta.name}`}
    >
      <defs>
        <radialGradient id={`avGlow-${id}`} cx="42%" cy="34%" r="65%">
          <stop offset="0%" stopColor="#FBF7EE" stopOpacity="0.9" />
          <stop offset="100%" stopColor={meta.bgTint} stopOpacity="1" />
        </radialGradient>
      </defs>

      {/* Latar kertas cat air lembut */}
      <rect
        x="2"
        y="2"
        width="76"
        height="76"
        rx="20"
        fill={`url(#avGlow-${id})`}
        stroke="#2E3A40"
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />

      {/* Aksen latar belakang khusus avatar */}
      {id === 6 && (
        <>
          <path
            d="M12 36 Q40 12 68 36 Z"
            fill="#E9B7B7"
            stroke="#2E3A40"
            strokeWidth="1.4"
          />
          <line x1="40" y1="22" x2="40" y2="54" stroke="#7A5A46" strokeWidth="1.6" />
        </>
      )}

      {/* Bahu & pakaian dasar */}
      <path
        d="M18 76 C20 57, 29 52, 40 52 C51 52, 60 57, 62 76 Z"
        fill={
          id === 2
            ? '#8FB996'
            : id === 5
              ? '#9DB4C0'
              : id === 4
                ? '#D8BA77'
                : id === 6
                  ? '#DFA8A8'
                  : '#84A98C'
        }
        stroke="#2E3A40"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Hud jubah (avatar 2) */}
      {id === 2 && (
        <path
          d="M21 52 C19 30, 26 18, 40 18 C54 18, 61 30, 59 52 C53 47, 47 45, 40 45 C33 45, 27 47, 21 52 Z"
          fill="#7CA984"
          stroke="#2E3A40"
          strokeWidth="1.5"
        />
      )}

      {/* Tali tas kulit (avatar 3) */}
      {id === 3 && (
        <>
          <path
            d="M27 54 L49 76"
            stroke="#7A5A46"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <rect
            x="45"
            y="60"
            width="14"
            height="12"
            rx="3"
            fill="#B5895E"
            stroke="#2E3A40"
            strokeWidth="1.3"
          />
        </>
      )}

      {/* Wajah pengelana kecil */}
      <circle
        cx="40"
        cy="39"
        r="14.5"
        fill="#FBEAD8"
        stroke="#2E3A40"
        strokeWidth="1.5"
      />

      {/* Rambut lembut */}
      <path
        d="M25.5 38 C25 26, 33 22, 40 22 C48 22, 55 27, 54.5 38 C51 33, 46 31, 40 31 C34 31, 29 33, 25.5 38 Z"
        fill={id === 4 || id === 7 ? '#54463F' : id === 5 ? '#3C4A54' : '#6A5344'}
        stroke="#2E3A40"
        strokeWidth="1.3"
      />

      {/* Mata & rona pipi */}
      <circle cx="34.5" cy="40" r="1.7" fill="#2E3A40" />
      <circle cx="45.5" cy="40" r="1.7" fill="#2E3A40" />
      <ellipse cx="31.5" cy="43.5" rx="2.4" ry="1.3" fill="#E9B7B7" opacity="0.85" />
      <ellipse cx="48.5" cy="43.5" rx="2.4" ry="1.3" fill="#E9B7B7" opacity="0.85" />
      <path
        d="M37.5 45.5 Q40 47.5 42.5 45.5"
        fill="none"
        stroke="#2E3A40"
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Kacamata & syal kabut (avatar 5) */}
      {id === 5 && (
        <>
          <circle cx="34.5" cy="40" r="4.2" fill="none" stroke="#2E3A40" strokeWidth="1.2" />
          <circle cx="45.5" cy="40" r="4.2" fill="none" stroke="#2E3A40" strokeWidth="1.2" />
          <line x1="38.7" y1="40" x2="41.3" y2="40" stroke="#2E3A40" strokeWidth="1.2" />
          <path
            d="M27 52 Q40 59 53 52 L51 61 Q40 65 29 61 Z"
            fill="#9DB4C0"
            stroke="#2E3A40"
            strokeWidth="1.4"
          />
        </>
      )}

      {/* Topi jerami & daun semanggi (avatar 1) */}
      {id === 1 && (
        <>
          <ellipse cx="40" cy="27" rx="23" ry="5.5" fill="#E8C872" stroke="#2E3A40" strokeWidth="1.4" />
          <path
            d="M28 26 C29 17, 51 17, 52 26 Z"
            fill="#E3BE62"
            stroke="#2E3A40"
            strokeWidth="1.4"
          />
          <path d="M29 24.5 Q40 26.5 51 24.5" fill="none" stroke="#8FB996" strokeWidth="2.5" />
          <circle cx="50" cy="21" r="2.8" fill="#8FB996" stroke="#2E3A40" strokeWidth="1.1" />
        </>
      )}

      {/* Baret pengelana (avatar 3) */}
      {id === 3 && (
        <path
          d="M24 29 C23 19, 49 16, 55 26 C48 28, 32 29, 24 29 Z"
          fill="#8FB996"
          stroke="#2E3A40"
          strokeWidth="1.4"
        />
      )}

      {/* Lentera senja (avatar 4) */}
      {id === 4 && (
        <g transform="translate(51, 47)">
          <circle cx="7" cy="11" r="9" fill="#E8C872" opacity="0.45" />
          <rect x="2" y="5" width="10" height="13" rx="2.5" fill="#FBF7EE" stroke="#2E3A40" strokeWidth="1.3" />
          <circle cx="7" cy="11.5" r="2.6" fill="#E8C872" />
          <path d="M4 5 Q7 1 10 5" fill="none" stroke="#2E3A40" strokeWidth="1.3" />
        </g>
      )}

      {/* Pena & buku kecil (avatar 7) */}
      {id === 7 && (
        <>
          <path
            d="M52 23 C58 17, 62 19, 57 27 L52 33 Z"
            fill="#E9B7B7"
            stroke="#2E3A40"
            strokeWidth="1.2"
          />
          <rect
            x="23"
            y="57"
            width="18"
            height="13"
            rx="2"
            fill="#F6EFE0"
            stroke="#2E3A40"
            strokeWidth="1.3"
          />
          <line x1="32" y1="57" x2="32" y2="70" stroke="#2E3A40" strokeWidth="1.1" />
        </>
      )}

      {/* Bando pita & daun semanggi kembar (avatar 8) */}
      {id === 8 && (
        <>
          <path
            d="M26 30 Q40 21 54 30"
            fill="none"
            stroke="#E8C872"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <ellipse cx="40" cy="19" rx="4" ry="2.6" transform="rotate(-25 40 19)" fill="#8FB996" stroke="#2E3A40" strokeWidth="1.1" />
          <ellipse cx="46" cy="19.5" rx="4" ry="2.6" transform="rotate(25 46 19.5)" fill="#8FB996" stroke="#2E3A40" strokeWidth="1.1" />
        </>
      )}
    </svg>
  );
}

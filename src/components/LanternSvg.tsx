export function LanternSvg({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 2.5V5M8.5 5.2H15.5"
        stroke="#5A4630"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <rect
        x="7"
        y="5.5"
        width="10"
        height="13.5"
        rx="4.8"
        fill="#F4D37D"
        stroke="#A4741D"
        strokeWidth="1.4"
      />
      <ellipse cx="12" cy="12.2" rx="2.6" ry="3.6" fill="#FFF7DA" />
      <path
        d="M7.6 9.5H16.4M7.6 14.8H16.4M9 19.2H15"
        stroke="#A4741D"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

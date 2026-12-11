export function WatercolorAtmosphere() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0"
    >
      {/* Kabut lembut bergerak pelan */}
      <div
        className="animate-mist absolute -top-24 -left-16 w-[130%] h-72 opacity-40"
        style={{
          background:
            'radial-gradient(ellipse at 30% 50%, rgba(157, 180, 192, 0.28), transparent 65%), radial-gradient(ellipse at 75% 40%, rgba(232, 200, 114, 0.16), transparent 60%)',
        }}
      />

      {/* Tiga helai daun semanggi jatuh pelan */}
      <svg
        viewBox="0 0 24 24"
        className="animate-leaf absolute top-12 left-[12%] w-5 h-5 text-[#8FB996] opacity-40"
        fill="currentColor"
      >
        <path d="M12 11c-1.8-2.4-5-2-5.4.6-.4 2.4 2 4 4.4 2.8-.8 2.4.8 4.8 3.2 4.4 2.6-.4 3-3.6.6-5.4 2.4-1.8 2-5-.6-5.4-2.4-.4-4 2-2.2 3z" />
      </svg>
      <svg
        viewBox="0 0 24 24"
        className="animate-leaf absolute top-24 right-[16%] w-4 h-4 text-[#8FB996] opacity-35"
        style={{ animationDelay: '4.5s', animationDuration: '17s' }}
        fill="currentColor"
      >
        <path d="M12 11c-1.8-2.4-5-2-5.4.6-.4 2.4 2 4 4.4 2.8-.8 2.4.8 4.8 3.2 4.4 2.6-.4 3-3.6.6-5.4 2.4-1.8 2-5-.6-5.4-2.4-.4-4 2-2.2 3z" />
      </svg>
      <svg
        viewBox="0 0 24 24"
        className="animate-leaf absolute top-40 left-[64%] w-3.5 h-3.5 text-[#E8C872] opacity-40"
        style={{ animationDelay: '8.2s', animationDuration: '19s' }}
        fill="currentColor"
      >
        <circle cx="12" cy="12" r="5" />
      </svg>
    </div>
  );
}

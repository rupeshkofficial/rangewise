// RangeWise mark: a price line moving through a range band.
export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="rw-bg" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4aa3ff" />
          <stop offset="1" stopColor="#1f5fd6" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#rw-bg)" />
      <rect x="5" y="11" width="22" height="10" rx="2.5" fill="#fff" opacity="0.18" />
      <path d="M5 11h22M5 21h22" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.2" strokeDasharray="2 2" />
      <path d="M4 24 L10 17 L14 19.5 L19 13 L23 15 L28 8" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="28" cy="8" r="2.2" fill="#fff" />
    </svg>
  );
}

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="text-[17px] font-semibold tracking-[-0.02em]">
        Range<span className="text-accent">Wise</span>
      </span>
    </span>
  );
}

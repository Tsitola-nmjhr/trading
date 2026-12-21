export function LogoMark({ size = 38 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="logo-bars" x1="0" y1="40" x2="40" y2="0">
          <stop offset="0%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#93c5fd" />
        </linearGradient>
      </defs>
      <rect x="4" y="24" width="6" height="12" rx="2" fill="url(#logo-bars)" />
      <rect x="13" y="17" width="6" height="19" rx="2" fill="url(#logo-bars)" />
      <rect x="22" y="10" width="6" height="26" rx="2" fill="url(#logo-bars)" />
      <path
        d="M6 20 L15 13 L22 16 L35 4"
        stroke="#bfdbfe"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M29 3.5 H35.5 V10" stroke="#bfdbfe" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

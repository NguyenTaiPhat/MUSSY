export function MussyLogo({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="mussy-l-bg" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1A1A1E" />
          <stop offset="100%" stopColor="#101012" />
        </linearGradient>
        <radialGradient id="mussy-l-glow" cx="42%" cy="34%" r="48%">
          <stop offset="0%" stopColor="#FF6B3D" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#FF6B3D" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="mussy-l-accent" x1="0" y1="14" x2="0" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF8A5B" />
          <stop offset="100%" stopColor="#FF5C2B" />
        </linearGradient>
        <linearGradient id="mussy-l-bar" x1="0" y1="18" x2="0" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5F5F7" />
          <stop offset="100%" stopColor="#DADAE0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#mussy-l-bg)" />
      <rect width="64" height="64" rx="15" fill="url(#mussy-l-glow)" />
      <rect
        x="0.75"
        y="0.75"
        width="62.5"
        height="62.5"
        rx="14.25"
        stroke="#EDEDED"
        strokeOpacity="0.14"
        strokeWidth="1.5"
      />
      <rect x="13" y="21" width="6.5" height="23" rx="3.25" fill="url(#mussy-l-bar)" />
      <rect x="23" y="14" width="7" height="36" rx="3.5" fill="url(#mussy-l-accent)" />
      <rect x="34" y="22.5" width="6.5" height="23.5" rx="3.25" fill="url(#mussy-l-bar)" />
      <rect x="44.5" y="18.5" width="6" height="24.5" rx="3" fill="#9E9EA6" />
    </svg>
  );
}

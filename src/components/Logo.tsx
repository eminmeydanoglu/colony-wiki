export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="colony-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b7cf6" />
          <stop offset="1" stopColor="#5b49d6" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#colony-g)" />
      <g stroke="#fff" strokeOpacity=".7" strokeWidth="2.4" strokeLinecap="round">
        <path d="M22 24 42 20M22 24l18 18M42 20l-2 22M22 24l-2 20M20 44l20-2" />
      </g>
      <g fill="#fff">
        <circle cx="22" cy="24" r="5" />
        <circle cx="42" cy="20" r="4" />
        <circle cx="40" cy="42" r="6" />
        <circle cx="20" cy="44" r="3.5" />
      </g>
    </svg>
  );
}

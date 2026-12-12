/** Logo provisoire (version définitive en Phase 0 / identité). */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Tablée">
      <rect width="64" height="64" rx="16" fill="#5E8C6A" />
      <circle cx="32" cy="34" r="17" fill="none" stroke="#F6F2EA" strokeWidth="4" />
      <path d="M32 17 A17 17 0 0 1 49 34" fill="none" stroke="#D9825B" strokeWidth="6" strokeLinecap="round" />
      <path d="M44 12c-7 0-11 4-11 9 6 0 11-3 11-9z" fill="#F6F2EA" />
    </svg>
  );
}

/** ExitLens mark: a whole coin with the slice you lose getting out. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <circle cx="16" cy="16" r="14" fill="var(--ink)" />
      <path d="M16 16 L16 2 A14 14 0 0 1 29.3 11.7 Z" fill="var(--loss)" />
      <circle cx="16" cy="16" r="4" fill="var(--paper)" />
    </svg>
  );
}

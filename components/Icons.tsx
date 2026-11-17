// Small stroke icons. All decorative unless a label is passed.
type P = { size?: number; className?: string; label?: string };
const a11y = (label?: string) => (label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const });

export const SearchIcon = ({ size = 20, className, label }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className={className} {...a11y(label)}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </svg>
);
export const HeartIcon = ({ size = 22, className, label, filled }: P & { filled?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinejoin="round" className={className} {...a11y(label)}>
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
  </svg>
);
export const UserIcon = ({ size = 22, className, label }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className={className} {...a11y(label)}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
  </svg>
);
export const BackIcon = ({ size = 22, className, label }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} {...a11y(label)}>
    <path d="M15 18l-6-6 6-6" />
  </svg>
);
export const ChevronIcon = ({ size = 16, className, label }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className} {...a11y(label)}>
    <path d="M9 6l6 6-6 6" />
  </svg>
);
export const CheckIcon = ({ size = 18, className, label }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" className={className} {...a11y(label)}>
    <path d="M5 12l5 5 9-10" />
  </svg>
);
export const AlertIcon = ({ size = 18, className, label }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" className={className} {...a11y(label)}>
    <path d="M12 6v8" />
    <path d="M12 18h.01" />
  </svg>
);
export const PlayIcon = ({ size = 22, className }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
    <path d="M8 5v14l11-7z" />
  </svg>
);
export const ShieldIcon = ({ size = 28, className }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" />
    <path d="M8.5 12l2.5 2.5 4.5-5" />
  </svg>
);
export const CloseIcon = ({ size = 20, className, label }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" className={className} {...a11y(label)}>
    <path d="M6 6l12 12" />
    <path d="M18 6L6 18" />
  </svg>
);
export const ShelfIcon = ({ size = 22, className, label }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} {...a11y(label)}>
    <path d="M3 20h18" />
    <rect x="5" y="9" width="4" height="11" rx="1" />
    <path d="M6.5 9V6.5h1V9" />
    <rect x="11" y="13" width="7" height="7" rx="1.5" />
    <path d="M10.5 13h8" />
  </svg>
);
export const SunMoonIcon = ({ size = 22, className, label }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} {...a11y(label)}>
    <path d="M12 4a8 8 0 1 0 8 8 6 6 0 0 1-8-8z" />
    <path d="M17 3v2M21 7h-2M19.8 4.2l-1.4 1.4" />
  </svg>
);

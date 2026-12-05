type LogoProps = {
  size?: number;
  wordmarkSize?: 'nav' | 'footer';
};

export function Logo({ size = 30, wordmarkSize = 'nav' }: LogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="10" fill="#5B3FD9" />
        <path
          d="M9 11.5a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-5l-4 3v-3.2A3 3 0 0 1 9 17.5z"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="m13 14.6 2 2 4-4"
          fill="none"
          stroke="#D4F47A"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={
          wordmarkSize === 'footer'
            ? 'font-bold text-[17px] tracking-[-0.03em] text-ink'
            : 'font-bold text-[19px] tracking-[-0.03em] text-ink'
        }
      >
        MeetPilot
      </span>
    </span>
  );
}

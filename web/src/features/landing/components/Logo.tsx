type LogoProps = {
  size?: number;
  wordmarkSize?: 'nav' | 'footer';
};

export function Logo({ size = 30, wordmarkSize = 'nav' }: LogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <img
        src="/logo.png"
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        className={`${size <= 26 ? 'rounded-md' : 'rounded-lg'} object-cover shadow-sm shrink-0`}
      />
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

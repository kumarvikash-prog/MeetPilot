interface BrandLogoProps {
  size?: 'sm' | 'md';
  className?: string;
}

export function BrandLogo({ size = 'sm', className = '' }: BrandLogoProps) {
  const iconSize = size === 'md' ? 'w-8 h-8 rounded-lg' : 'w-7 h-7 rounded-md';
  const textSize = size === 'md' ? 'text-xl' : 'text-base';

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <img
        src="/logo.png"
        alt="MeetPilot logo"
        className={`${iconSize} object-cover shadow-sm shrink-0`}
      />
      <span className={`${textSize} font-bold tracking-tight text-slate-900`}>
        MeetPilot
      </span>
    </div>
  );
}

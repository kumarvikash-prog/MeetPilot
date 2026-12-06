import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../../features/landing/components/Logo.tsx';
import { SerifEm } from '../../features/landing/components/SerifEm.tsx';
import { CitationPill } from '../../features/landing/components/CitationPill.tsx';
import { StatusChip } from '../../features/landing/components/StatusChip.tsx';
import { AvatarStack } from '../../features/landing/components/Avatar.tsx';
import { PEOPLE } from '../../features/landing/content.ts';
import '../../styles/landing.css';

export type AuthShowcaseVariant = 'signin' | 'register' | 'invite';

interface AuthShellProps {
  children: ReactNode;
  variant?: AuthShowcaseVariant;
  topAction?: ReactNode;
  hideShowcase?: boolean;
}

const ALL_PEOPLE = [
  PEOPLE.vikash,
  PEOPLE.kumud,
  PEOPLE.supriya,
  PEOPLE.anitya,
  PEOPLE.laxmi,
] as const;

function AuthShowcase({ variant }: { variant: AuthShowcaseVariant }) {
  return (
    <aside
      aria-label="MeetPilot team collaboration visual"
      className="hidden lg:block lg:col-span-6"
    >
      <div className="relative flex w-full max-h-[620px] aspect-[4/4.4] flex-col justify-end overflow-hidden rounded-[32px] bg-night text-white shadow-panel">
        <img
          src="/auth-meeting-team.jpg"
          alt="Team collaborating in a meeting and approving action items"
          className="absolute inset-0 h-full w-full object-cover object-top"
        />

        {/* Soft bottom gradient fade blending dark canvas edge for legible caption */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-night via-night/80 to-transparent"
        />

        {/* Minimal Grounded Visual Caption */}
        <div className="relative z-10 space-y-3.5 p-7 xl:p-8">
          <h2 className="text-[24px] xl:text-[28px] font-medium leading-[1.12] tracking-[-0.03em] text-white">
            {variant === 'signin' ? (
              <>
                Decisions locked,{' '}
                <SerifEm className="text-lime">every line cited.</SerifEm>
              </>
            ) : variant === 'invite' ? (
              <>
                Shared clarity for{' '}
                <SerifEm className="text-lime">your whole team.</SerifEm>
              </>
            ) : (
              <>
                From meeting notes to{' '}
                <SerifEm className="text-lime">approved action.</SerifEm>
              </>
            )}
          </h2>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
            <div className="flex items-center gap-2.5">
              <AvatarStack people={ALL_PEOPLE} size={26} />
              <CitationPill tone="lime">Sprint review · L14</CitationPill>
            </div>
            <StatusChip status="approved" />
          </div>
        </div>
      </div>
    </aside>
  );
}

export function AuthShell({
  children,
  variant = 'signin',
  topAction,
  hideShowcase = false,
}: AuthShellProps) {
  return (
    <div className="mp-root mp-hero-glow min-h-screen bg-ground font-sans text-ink antialiased flex flex-col">
      {/* Top Minimal Header Matching Landing Nav */}
      <header className="w-full px-5 sm:px-6 pt-5 pb-2">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4">
          <Link
            to="/"
            aria-label="MeetPilot home"
            className="rounded-full py-1 px-1.5 -ml-1.5 inline-flex items-center no-underline"
          >
            <Logo size={30} />
          </Link>

          {topAction && <div className="flex items-center gap-3">{topAction}</div>}
        </div>
      </header>

      {/* Main Responsive Container */}
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 items-center px-5 sm:px-6 py-6 sm:py-10">
        {hideShowcase ? (
          <div className="mx-auto w-full max-w-[460px]">{children}</div>
        ) : (
          <div className="grid w-full grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-12">
            <div className="lg:col-span-6 w-full max-w-[480px] mx-auto lg:max-w-none">
              {children}
            </div>
            <AuthShowcase variant={variant} />
          </div>
        )}
      </main>
    </div>
  );
}

import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { PillButton } from '../components/PillButton';
import { HERO, NAV_LINKS, ROUTES } from '../content';

export function NavBar() {
  return (
    <header className="sticky top-0 z-30 px-4 pt-4">
      <nav
        aria-label="Main"
        className="max-w-[1200px] mx-auto flex items-center justify-between gap-2 min-[380px]:gap-4 rounded-full border border-line/90 bg-white/[0.82] backdrop-blur-[14px] pl-4 min-[380px]:pl-[22px] pr-2 py-2 shadow-[0_10px_30px_-20px_rgb(11_11_15/0.35)]"
      >
        <a href="#top" className="flex items-center gap-2.5 no-underline text-ink shrink-0">
          <Logo size={30} />
        </a>

        <div className="hidden min-[861px]:flex gap-[30px] text-[15px] font-medium">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-ink-2 hover:text-ink transition-colors duration-[180ms] ease-out-soft no-underline"
            >
              {link.label}
            </a>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Link
            to={ROUTES.login}
            className="hidden min-[861px]:inline-block px-4 py-3 text-[15px] font-medium text-ink-2 hover:text-ink transition-colors duration-[180ms] ease-out-soft no-underline"
          >
            Sign in
          </Link>
          <PillButton href={ROUTES.signup} variant="black" size="md">
            {HERO.primaryCta}
          </PillButton>
        </div>
      </nav>
    </header>
  );
}

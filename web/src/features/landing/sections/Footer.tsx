import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { FOOTER, ROUTES } from '../content';

const FOOTER_PILL_CLASS =
  'rounded-full border border-pill-line px-3.5 py-[9px] text-ink-2 hover:text-ink transition-colors duration-[180ms] ease-out-soft no-underline';

export function Footer() {
  return (
    <footer className="max-w-[1200px] mx-auto px-6 pt-16 pb-12 flex flex-wrap gap-6 justify-between items-center">
      <div className="flex items-center gap-2.5">
        <Logo size={26} wordmarkSize="footer" />
        <span className="text-sm text-muted ml-2">{FOOTER.copyright}</span>
      </div>

      <nav aria-label="Footer" className="flex flex-wrap gap-2 text-sm">
        <a href="#how" className={FOOTER_PILL_CLASS}>
          How it works
        </a>
        <a href="#features" className={FOOTER_PILL_CLASS}>
          Features
        </a>
        <Link to={ROUTES.login} className={FOOTER_PILL_CLASS}>
          Sign in
        </Link>
        <a href={ROUTES.github} className={FOOTER_PILL_CLASS}>
          GitHub
        </a>
      </nav>

      <p className="text-sm text-muted">{FOOTER.credit}</p>
    </footer>
  );
}

import { PillButton } from '../components/PillButton';
import { SerifEm } from '../components/SerifEm';
import { HERO, ROUTES } from '../content';
import { Sparkle } from '../icons';
import { Scene } from '../motion/Scene';
import { d, sd } from '../motion/delay';
import { HeroCollage } from './HeroCollage';

export function Hero() {
  return (
    <Scene id="top" aria-labelledby="hero-h" className="mp-hero-glow px-6 pt-[72px] pb-24">
      <div className="max-w-[1200px] mx-auto flex flex-wrap items-center gap-14">
        <div className="flex-[1_1_460px] min-w-0">
          <p className="mp-rv inline-flex items-center gap-2.5 m-0 rounded-full border border-line bg-white py-1.5 pl-1.5 pr-3.5 text-sm font-medium text-ink-2">
            <span className="rounded-full bg-violet-soft text-violet-ink text-xs font-bold px-2.5 py-1 leading-none shrink-0">
              {HERO.badge}
            </span>
            <span>{HERO.announcement}</span>
          </p>

          <h1
            id="hero-h"
            className="mp-rv mt-[26px] text-[clamp(44px,6vw,82px)] leading-none font-medium tracking-[-0.045em] text-ink"
            style={d(90)}
          >
            {HERO.titleStart}
            <SerifEm className="mp-rv text-violet" style={d(380)}>
              {HERO.titleEm}
            </SerifEm>
            <Sparkle
              size={56}
              strokeWidth={1.6}
              className="mp-sparkle inline-block align-[-6px] ml-1.5"
              style={d(650)}
            />
          </h1>

          <p
            className="mp-rv mt-[26px] max-w-[540px] text-[clamp(17px,1.5vw,19px)] leading-[1.65] text-ink-2"
            style={d(180)}
          >
            {HERO.lead}
          </p>

          <div className="mp-rv mt-9 flex flex-wrap gap-3" style={d(280)}>
            <PillButton href={ROUTES.signup} variant="violet" size="lg" arrow>
              {HERO.primaryCta}
            </PillButton>
            <PillButton href={ROUTES.invite} variant="outline-dark" size="lg">
              {HERO.secondaryCta}
            </PillButton>
          </div>

          <div
            className="mp-rv mt-12 pt-6 border-t border-pill-line flex flex-wrap gap-x-7 gap-y-4 items-start"
            style={d(360)}
          >
            <p className="m-0 w-[110px] text-[13px] font-semibold uppercase tracking-[0.06em] leading-[1.4] text-ink">
              {HERO.outputsLabel[0]}
              <br />
              {HERO.outputsLabel[1]}
            </p>
            <ul
              className="mp-stagger-pop list-none m-0 p-0 flex flex-wrap gap-2 flex-[1_1_280px] min-w-0"
              style={sd(520, 60)}
            >
              {HERO.outputs.map((item) => (
                <li
                  key={item}
                  className="rounded-full border border-ink px-4 py-[9px] text-sm font-medium text-ink"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <HeroCollage />
      </div>
    </Scene>
  );
}

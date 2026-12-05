import { PillButton } from '../components/PillButton';
import { SerifEm } from '../components/SerifEm';
import { CTA, HERO, ROUTES } from '../content';
import { Sparkle } from '../icons';

const BARS = [
  { height: 'h-[40%]', tone: 'bg-white/[.18]' },
  { height: 'h-[70%]', tone: 'bg-white/[.28]' },
  { height: 'h-[55%]', tone: 'bg-white/[.18]' },
  { height: 'h-full', tone: 'bg-lime' },
  { height: 'h-[80%]', tone: 'bg-white/[.28]' },
] as const;

export function FinalCta() {
  return (
    <section id="start" aria-labelledby="cta-h" className="scroll-mt-24 px-6 pt-[140px]">
      <div className="max-w-[1200px] mx-auto mp-cta-panel text-white rounded-[40px] px-[clamp(24px,6vw,80px)] py-[clamp(40px,7vw,96px)] relative overflow-hidden">
        <Sparkle
          size={120}
          strokeWidth={0.9}
          className="hidden min-[861px]:block absolute right-16 top-14 text-white"
        />

        <div
          aria-hidden="true"
          className="hidden min-[861px]:flex absolute right-16 bottom-0 h-[200px] items-end gap-2.5"
        >
          {BARS.map((bar, index) => (
            <span
              key={index}
              className={`w-[26px] rounded-t-full ${bar.height} ${bar.tone}`}
            />
          ))}
        </div>

        <div className="relative max-w-[720px]">
          <h2
            id="cta-h"
            className="text-[clamp(38px,5.6vw,76px)] leading-none font-medium tracking-[-0.045em] text-white"
          >
            {CTA.titleStart}
            <SerifEm>{CTA.titleEm}</SerifEm>
          </h2>

          <p className="mt-6 max-w-[520px] text-[19px] leading-[1.6] text-violet-mist">
            {CTA.lead}
          </p>

          <div className="mt-9 flex flex-wrap gap-3">
            <PillButton href={ROUTES.signup} variant="white" size="lg" arrow>
              {HERO.primaryCta}
            </PillButton>
            <PillButton href={ROUTES.invite} variant="outline-light" size="lg">
              {HERO.secondaryCta}
            </PillButton>
          </div>

          <p className="mt-[22px] text-sm text-violet-mist">{CTA.note}</p>
        </div>
      </div>
    </section>
  );
}

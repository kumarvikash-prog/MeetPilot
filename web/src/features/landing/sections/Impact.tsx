import { Avatar, AvatarStack } from '../components/Avatar';
import { CitationPill } from '../components/CitationPill';
import { SectionHeader } from '../components/SectionHeader';
import { SerifEm } from '../components/SerifEm';
import { StatusChip } from '../components/StatusChip';
import { IMPACT, PEOPLE } from '../content';
import { ArrowRight, ArrowUp, Search } from '../icons';
import { Scene } from '../motion/Scene';
import { d, mark, sd, strike } from '../motion/delay';

const BEFORE_PILL_CLASSES =
  'self-start inline-flex items-center gap-2.5 rounded-full border border-dashed border-white/25 px-3.5 py-[7px] text-[13px] text-night-muted max-w-full';
const BEFORE_LABEL_CLASSES =
  'text-[10px] font-bold uppercase tracking-[0.06em] text-night-label shrink-0';
const CARD_SHELL_CLASSES =
  'mp-glowcard rounded-[30px] bg-white/[.04] border border-white/10 p-[clamp(22px,3vw,32px)] flex flex-col gap-[22px] min-w-0 overflow-hidden';
const CARD_TITLE_CLASSES =
  'text-[clamp(24px,2.4vw,30px)] font-medium leading-[1.15] tracking-[-0.035em] text-white';

export function Impact() {
  return (
    <Scene
      id="impact"
      aria-labelledby="impact-h"
      className="scroll-mt-24 max-w-[1200px] mx-auto px-6 pt-[140px]"
    >
      <SectionHeader
        headingId="impact-h"
        tags={[
          { label: IMPACT.tags[0], tone: 'peach' },
          { label: IMPACT.tags[1], tone: 'violet' },
        ]}
        title={
          <>
            {IMPACT.titleStart}
            <SerifEm>{IMPACT.titleEm}</SerifEm>
          </>
        }
        lead={IMPACT.lead}
        titleClassName="max-w-[720px]"
        leadClassName="max-w-[400px]"
      />

      <div
        className="mp-rv mt-12 mp-impact-panel text-white rounded-[40px] p-[clamp(12px,2vw,20px)]"
        style={d(200)}
      >
        <div className="mp-stagger grid grid-cols-1 md:grid-cols-2 gap-3" style={sd(350, 140)}>
          {/* Card 1: Shared summary */}
          <article className={CARD_SHELL_CLASSES}>
            <span className={BEFORE_PILL_CLASSES}>
              <span className={BEFORE_LABEL_CLASSES}>Before</span>
              <span className="mp-strike" style={strike(undefined, 850)}>
                {IMPACT.cards[0].before}
              </span>
            </span>

            <h3 className={CARD_TITLE_CLASSES}>
              {IMPACT.cards[0].title}{' '}
              <span className="text-night-label">{IMPACT.cards[0].titleGrey}</span>
            </h3>

            <div
              aria-hidden="true"
              className="mp-rv mt-auto rounded-[22px] bg-white text-ink p-[18px]"
              style={d(950)}
            >
              <div className="flex justify-between items-center gap-2">
                <span className="text-sm font-semibold">Summary · Sprint review</span>
                <StatusChip status="ready" />
              </div>

              <ul
                className="mp-stagger mt-3 pl-[18px] list-disc text-[13px] leading-[1.7] text-ink-2"
                style={sd(1200, 120)}
              >
                <li>Release v2.4 ships Friday 18 Dec.</li>
                <li>Supriya handles QA; Anitya verifies billing.</li>
                <li>Client reports move to January.</li>
              </ul>

              <div className="mt-3.5 pt-3 border-t border-line-3 flex items-center gap-2.5">
                <AvatarStack
                  people={[
                    PEOPLE.vikash,
                    PEOPLE.kumud,
                    PEOPLE.supriya,
                    PEOPLE.anitya,
                    PEOPLE.laxmi,
                  ]}
                  size={24}
                  overlapClassName="-ml-[7px]"
                  className="mp-stagger-pop"
                  style={sd(1550)}
                />
                <span className="text-xs text-muted">Shared with your whole team</span>
              </div>
            </div>
          </article>

          {/* Card 2: Every action gets an owner and a date */}
          <article className={CARD_SHELL_CLASSES}>
            <span className={BEFORE_PILL_CLASSES}>
              <span className={BEFORE_LABEL_CLASSES}>Before</span>
              <span className="mp-strike" style={strike(undefined, 990)}>
                {IMPACT.cards[1].before}
              </span>
            </span>

            <h3 className={CARD_TITLE_CLASSES}>
              {IMPACT.cards[1].title}{' '}
              <span className="text-night-label">{IMPACT.cards[1].titleGrey}</span>
            </h3>

            <div aria-hidden="true" className="mt-auto flex flex-wrap items-center gap-2.5">
              <div
                className="mp-slide flex-[1_1_180px] min-w-0 rounded-[22px_22px_22px_6px] bg-white/[.08] border border-white/[.16] px-4 py-3.5"
                style={d(1150)}
              >
                <span className="block font-serif italic text-[19px] leading-[1.3] text-white">
                  “I’ll verify billing by Wednesday.”
                </span>
                <span className="block mt-2 font-mono text-[11px] text-night-muted">
                  Anitya · L16
                </span>
              </div>

              <span
                className="mp-pop w-10 h-10 rounded-full bg-lime inline-flex items-center justify-center shrink-0 text-ink"
                style={d(1450)}
              >
                <ArrowRight size={18} strokeWidth={2.4} className="mp-nudge" style={d(1900)} />
              </span>

              <div
                className="mp-slide-r flex-[1_1_180px] min-w-0 rounded-[22px] bg-white text-ink px-4 py-3.5"
                style={d(1650)}
              >
                <span className="block text-sm font-semibold">Verify the billing flow</span>
                <span className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                  <Avatar person={PEOPLE.anitya} size={22} />
                  <span className="text-xs font-semibold">Anitya</span>
                  <span className="text-[10px] font-bold leading-none rounded-full px-[7px] py-[3px] bg-peach text-peach-ink">
                    Due Wed 16
                  </span>
                </span>
              </div>
            </div>
          </article>

          {/* Card 3: One question answered from every meeting */}
          <article className={CARD_SHELL_CLASSES}>
            <span className={BEFORE_PILL_CLASSES}>
              <span className={BEFORE_LABEL_CLASSES}>Before</span>
              <span className="mp-strike" style={strike(undefined, 1130)}>
                {IMPACT.cards[2].before}
              </span>
            </span>

            <h3 className={CARD_TITLE_CLASSES}>
              {IMPACT.cards[2].title}{' '}
              <span className="text-night-label">{IMPACT.cards[2].titleGrey}</span>
            </h3>

            <div aria-hidden="true" className="mt-auto flex flex-col gap-2.5">
              <div
                className="mp-rv flex items-center gap-2.5 rounded-full bg-white text-ink py-1.5 pr-1.5 pl-[18px]"
                style={d(1200)}
              >
                <Search size={16} strokeWidth={2.2} className="text-muted shrink-0" />
                <span className="mp-type flex-1 min-w-0 text-sm truncate" style={d(1500)}>
                  When does the v2.4 release ship?
                </span>
                <span
                  className="mp-pop w-[38px] h-[38px] rounded-full bg-violet inline-flex items-center justify-center shrink-0 text-white"
                  style={d(2400)}
                >
                  <ArrowUp size={16} strokeWidth={2.4} />
                </span>
              </div>

              <div
                className="mp-rv rounded-[22px] bg-white/[.08] border border-white/[.16] px-4 py-3.5"
                style={d(2650)}
              >
                <span className="block text-[22px] font-medium tracking-[-0.03em] text-white">
                  Friday 18 December.
                </span>
                <span className="block mt-1 text-[13px] text-night-text">
                  Agreed by Vikash and Kumud S in Sprint review.
                </span>
                <CitationPill tone="lime" className="mp-pop mt-2.5 py-1" style={d(3000)}>
                  Sprint review · L14
                </CitationPill>
              </div>
            </div>
          </article>

          {/* Card 4: Exact line where it was decided */}
          <article className={CARD_SHELL_CLASSES}>
            <span className={BEFORE_PILL_CLASSES}>
              <span className={BEFORE_LABEL_CLASSES}>Before</span>
              <span className="mp-strike" style={strike(undefined, 1270)}>
                {IMPACT.cards[3].before}
              </span>
            </span>

            <h3 className={CARD_TITLE_CLASSES}>
              {IMPACT.cards[3].title}{' '}
              <span className="text-night-label">{IMPACT.cards[3].titleGrey}</span>
            </h3>

            <div
              aria-hidden="true"
              className="mp-rv mt-auto relative rounded-[22px] bg-white text-ink overflow-hidden"
              style={d(1400)}
            >
              <div className="flex gap-3 px-4 py-3 pr-28 text-[13px] text-muted">
                <span className="font-mono text-[11px] shrink-0">L13</span>
                <span>Backend fixes are done. QA sign-off is the only blocker.</span>
              </div>

              <div
                className="mp-mark flex items-start gap-3 bg-white px-4 py-3.5 text-sm"
                style={mark('#D4F47A', 1700)}
              >
                <span className="font-mono text-[11px] text-lime-ink pt-0.5 shrink-0">L14</span>
                <span className="flex-1 min-w-0">
                  <strong className="font-semibold">Vikash:</strong> Then let’s lock it: the
                  v2.4 release ships Friday the 18th.
                </span>
              </div>

              <div className="flex gap-3 px-4 py-3 text-[13px] text-muted">
                <span className="font-mono text-[11px] shrink-0">L15</span>
                <span>I can finish the QA checklist by Tuesday…</span>
              </div>

              <span
                className="mp-pop absolute right-3 top-2 rounded-full bg-ink text-white text-[11px] font-bold leading-none px-2.5 py-[5px]"
                style={d(2150)}
              >
                Decision · 11 Dec
              </span>
            </div>
          </article>
        </div>
      </div>
    </Scene>
  );
}

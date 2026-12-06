import { Avatar } from '../components/Avatar';
import { CitationPill } from '../components/CitationPill';
import { PillButton } from '../components/PillButton';
import { SectionHeader } from '../components/SectionHeader';
import { SerifEm } from '../components/SerifEm';
import { StatusChip } from '../components/StatusChip';
import { FEATURES, HERO, PEOPLE, ROUTES } from '../content';
import { Check } from '../icons';
import { Scene } from '../motion/Scene';
import { d, sd, strike } from '../motion/delay';

export function FeaturesBento() {
  return (
    <Scene
      id="features"
      aria-labelledby="features-h"
      className="scroll-mt-24 max-w-[1200px] mx-auto px-6 pt-[140px]"
    >
      <SectionHeader
        align="center"
        headingId="features-h"
        title={
          <>
            {FEATURES.titleStart}
            <SerifEm>{FEATURES.titleEm}</SerifEm>
          </>
        }
        lead={FEATURES.lead}
        titleClassName="max-w-[860px]"
        leadClassName="max-w-[620px]"
      />

      <div className="mp-stagger mt-14 grid grid-cols-1 lg:grid-cols-3 gap-4" style={sd(200, 110)}>
        {/* A: Review (white) */}
        <article className="mp-lift min-w-0 rounded-[30px] bg-white p-[30px] flex flex-col gap-6 shadow-tile">
          <div>
            <h3 className="text-[28px] font-medium leading-[1.12] tracking-[-0.035em] text-ink">
              {FEATURES.review.title}
            </h3>
            <p className="mt-2.5 text-base leading-[1.6] text-ink-2">{FEATURES.review.body}</p>
          </div>

          <div
            className="mp-stagger-slide mt-auto rounded-[20px] bg-surface-2 p-2.5 flex flex-col gap-2"
            style={sd(550, 120)}
          >
            <div className="rounded-[14px] bg-white px-3.5 py-3 flex items-center gap-2.5 min-w-0">
              <span
                className="w-[22px] h-[22px] rounded-[7px] bg-violet inline-flex items-center justify-center shrink-0 text-white"
                aria-hidden="true"
              >
                <Check size={13} strokeWidth={3.2} className="mp-draw" style={d(900)} />
              </span>
              <span className="flex-1 min-w-0 text-sm font-semibold text-ink truncate">
                Finish the release QA checklist
              </span>
              <StatusChip status="approved" />
            </div>

            <div className="rounded-[14px] bg-white px-3.5 py-3 flex items-center gap-2.5 min-w-0">
              <span
                className="w-[22px] h-[22px] rounded-[7px] border-2 border-dash shrink-0"
                aria-hidden="true"
              />
              <span className="flex-1 min-w-0 text-sm font-semibold text-ink truncate">
                Verify the billing flow
              </span>
              <StatusChip status="proposed" />
            </div>

            <div className="rounded-[14px] bg-white px-3.5 py-3 flex items-center gap-2.5 min-w-0">
              <span
                className="w-[22px] h-[22px] rounded-[7px] bg-ground shrink-0"
                aria-hidden="true"
              />
              <span className="flex-1 min-w-0 text-sm font-semibold text-muted truncate">
                <span className="mp-strike" style={strike(undefined, 1150)}>
                  Legacy export script
                </span>
              </span>
              <StatusChip status="dismissed" />
            </div>
          </div>
        </article>

        {/* B: Ask (night) */}
        <article className="mp-lift mp-ask min-w-0 rounded-[30px] bg-night text-white p-[30px] flex flex-col gap-5 overflow-hidden">
          <div>
            <h3 className="text-[28px] font-medium leading-[1.12] tracking-[-0.035em] text-white">
              {FEATURES.ask.title}
            </h3>
            <p className="mt-2.5 text-base leading-[1.6] text-night-text">{FEATURES.ask.body}</p>
          </div>

          <div aria-hidden="true" className="relative h-[230px] mt-auto">
            <div
              className="mp-orbit mp-glow w-[260px] h-[260px]"
              style={{
                background:
                  'radial-gradient(circle, rgb(91 63 217 / 0.7) 0%, rgb(91 63 217 / 0.15) 50%, transparent 70%)',
              }}
            />
            <div
              className="mp-orbit mp-ring w-[230px] h-[230px] border border-white/[.14]"
              style={d(300)}
            />
            <div
              className="mp-orbit mp-ring w-[160px] h-[160px] border border-white/[.14]"
              style={d(400)}
            />
            <div
              className="mp-orbit mp-ring mp-spin w-[230px] h-[90px] border border-white/[.12]"
              style={d(500)}
            />
            <div
              className="mp-orbit mp-ring mp-spin mp-spin-rev w-[90px] h-[230px] border border-white/[.12]"
              style={d(600)}
            />

            <span
              className="mp-pop absolute left-0 top-3.5 rounded-full bg-white/10 border border-white/[.22] backdrop-blur-[8px] whitespace-nowrap px-[13px] py-[7px] text-[13px] leading-none text-white"
              style={d(800)}
            >
              When does the release ship?
            </span>
            <span
              className="mp-pop absolute right-0 top-24 rounded-full bg-white/10 border border-white/[.22] backdrop-blur-[8px] whitespace-nowrap px-3 py-1.5 font-mono text-xs leading-none text-lime"
              style={d(1000)}
            >
              Sprint review · L14
            </span>
            <span
              className="mp-pop absolute left-[8%] bottom-1.5 rounded-full bg-white/10 border border-white/[.22] backdrop-blur-[8px] whitespace-nowrap px-3 py-1.5 font-mono text-xs leading-none text-lavender"
              style={d(1200)}
            >
              Weekly sync · L52
            </span>
          </div>
        </article>

        {/* C: Honest progress (violet, tall) */}
        <article className="mp-lift min-w-0 lg:row-span-2 rounded-[30px] bg-violet text-white p-[30px] flex flex-col gap-[26px] relative overflow-hidden">
          <span className="self-start rounded-full bg-white/[.16] border border-white/30 px-3.5 py-2 text-xs font-bold uppercase tracking-[0.04em] leading-none">
            {FEATURES.progress.tag}
          </span>

          <div>
            <h3 className="text-[30px] font-medium leading-[1.1] tracking-[-0.035em] text-white">
              Ready means <SerifEm>really</SerifEm> ready
            </h3>
            <p className="mt-3 text-base leading-[1.6] text-violet-mist">
              {FEATURES.progress.body}
            </p>
          </div>

          <ol className="list-none m-0 p-0 flex flex-col">
            {FEATURES.progress.steps.map((label, index) => {
              const stepDelay = 650 + index * 300;
              return (
                <li key={label} className="flex gap-3.5 items-start">
                  <span className="flex flex-col items-center shrink-0">
                    <span
                      className="mp-pop w-[30px] h-[30px] rounded-full bg-white inline-flex items-center justify-center text-violet-ink"
                      style={d(stepDelay)}
                      aria-hidden="true"
                    >
                      <Check size={14} strokeWidth={3} />
                    </span>
                    <span
                      className="mp-grow w-0.5 h-[26px] bg-white/40"
                      style={d(stepDelay + 150)}
                      aria-hidden="true"
                    />
                  </span>
                  <span
                    className="mp-rv pt-1 text-base font-medium text-white"
                    style={d(stepDelay + 50)}
                  >
                    {label}
                  </span>
                </li>
              );
            })}
            <li className="flex gap-3.5 items-center">
              <span
                className="mp-pop w-[30px] h-[30px] rounded-full bg-lime inline-flex items-center justify-center shrink-0"
                style={d(1550)}
                aria-hidden="true"
              >
                <span className="mp-pulse w-2.5 h-2.5 rounded-full bg-ink" style={d(1900)} />
              </span>
              <span
                className="mp-pop rounded-full bg-ink px-4 py-2 text-sm font-bold leading-none text-white"
                style={d(1700)}
              >
                Ready
              </span>
            </li>
          </ol>

          <div
            className="mp-rv mt-auto rounded-[20px] bg-white/[.12] border border-white/[.28] p-4"
            style={d(2050)}
          >
            <p className="text-[13px] font-bold text-white">{FEATURES.progress.failTitle}</p>
            <p className="mt-1.5 text-[13px] leading-[1.55] text-violet-mist">
              {FEATURES.progress.failBody}
            </p>
            <span className="mt-3 inline-block rounded-full bg-white text-ink text-xs font-bold leading-none px-3.5 py-2">
              {FEATURES.progress.failAction}
            </span>
          </div>
        </article>

        {/* D: Tasks (mesh-warm, wide) */}
        <article className="mp-lift mp-tasks min-w-0 lg:col-span-2 mp-mesh-warm rounded-[30px] p-[34px] flex flex-wrap items-center gap-8 overflow-hidden">
          <div className="flex-[1_1_280px] min-w-0">
            <h3 className="text-[clamp(28px,3vw,38px)] font-medium leading-[1.08] tracking-[-0.04em] text-ink">
              {FEATURES.tasks.titleStart}
              <SerifEm>{FEATURES.tasks.titleEm}</SerifEm>
            </h3>
            <p className="mt-3.5 text-base leading-[1.6] text-ink-2 max-w-[380px]">
              {FEATURES.tasks.body}
            </p>
            <PillButton
              href={ROUTES.signup}
              variant="black"
              size="md"
              className="mt-[26px] min-h-[48px] px-[22px]"
            >
              {HERO.primaryCta}
            </PillButton>
          </div>

          <div aria-hidden="true" className="flex-[1.2_1_320px] min-w-0 flex flex-col gap-2.5">
            <div
              className="mp-rv rounded-[20px] bg-white/70 backdrop-blur-[12px] border border-white/90 px-[18px] py-4"
              style={d(650)}
            >
              <div className="flex justify-between items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted">
                  In the meeting
                </span>
                <span className="font-mono text-[11px] text-ink-2">Sprint review · L15</span>
              </div>
              <p className="mt-2.5 flex gap-2.5 items-start">
                <Avatar person={PEOPLE.supriya} size={28} />
                <span className="font-serif italic text-[21px] leading-[1.25] text-ink">
                  {FEATURES.tasks.quote}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2.5 pl-[22px]">
              <span className="mp-grow w-0.5 h-[18px] bg-ink/25" style={d(950)} />
              <span
                className="mp-pop inline-flex items-center gap-2 rounded-full bg-ink text-white py-[7px] pl-2 pr-3.5 text-[13px] font-semibold leading-none"
                style={d(1100)}
              >
                <span className="w-5 h-5 rounded-full bg-lime inline-flex items-center justify-center text-ink">
                  <Check size={11} strokeWidth={3.2} className="mp-draw" style={d(1300)} />
                </span>
                <span>{FEATURES.tasks.approveLabel}</span>
              </span>
            </div>

            <div
              className="mp-tilt mp-tilt-card rounded-[20px] bg-white p-[18px] shadow-[0_30px_50px_-28px_rgb(107_51_0/0.4)]"
              style={d(1400)}
            >
              <div className="flex justify-between items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted">
                  Team tasks
                </span>
                <StatusChip status="todo" />
              </div>
              <p className="mt-2.5 text-[18px] font-semibold tracking-[-0.02em] text-ink">
                {FEATURES.tasks.taskTitle}
              </p>
              <div className="mt-3.5 pt-3.5 border-t border-line-3 grid grid-cols-3 gap-2.5">
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-[0.05em] text-muted">
                    Owner
                  </span>
                  <span className="mt-[5px] flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                    <Avatar person={PEOPLE.supriya} size={20} />
                    <span>{PEOPLE.supriya.name}</span>
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-[0.05em] text-muted">
                    Due
                  </span>
                  <span className="block mt-[5px] text-[13px] font-semibold text-ink">
                    Tue 15 Dec
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-[0.05em] text-muted">
                    Source
                  </span>
                  <CitationPill tone="lime" className="mt-[5px] px-[7px] py-0.5">
                    L15
                  </CitationPill>
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>
    </Scene>
  );
}

import { Avatar } from '../components/Avatar';
import { CitationPill } from '../components/CitationPill';
import { PillButton } from '../components/PillButton';
import { SectionHeader } from '../components/SectionHeader';
import { SerifEm } from '../components/SerifEm';
import { StatusChip } from '../components/StatusChip';
import { FEATURES, HERO, PEOPLE, ROUTES } from '../content';
import { Check } from '../icons';

export function FeaturesBento() {
  return (
    <section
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

      <div className="mt-14 grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* A: Review (white) */}
        <article className="min-w-0 rounded-[30px] bg-white p-[30px] flex flex-col gap-6 shadow-tile">
          <div>
            <h3 className="text-[28px] font-medium leading-[1.12] tracking-[-0.035em] text-ink">
              {FEATURES.review.title}
            </h3>
            <p className="mt-2.5 text-base leading-[1.6] text-ink-2">{FEATURES.review.body}</p>
          </div>

          <div className="mt-auto rounded-[20px] bg-surface-2 p-2.5 flex flex-col gap-2">
            <div className="rounded-[14px] bg-white px-3.5 py-3 flex items-center gap-2.5 min-w-0">
              <span
                className="w-[22px] h-[22px] rounded-[7px] bg-violet inline-flex items-center justify-center shrink-0 text-white"
                aria-hidden="true"
              >
                <Check size={13} strokeWidth={3.2} />
              </span>
              <span className="flex-1 min-w-0 text-sm font-semibold text-ink truncate">
                Write the pricing copy
              </span>
              <StatusChip status="approved" />
            </div>

            <div className="rounded-[14px] bg-white px-3.5 py-3 flex items-center gap-2.5 min-w-0">
              <span
                className="w-[22px] h-[22px] rounded-[7px] border-2 border-dash shrink-0"
                aria-hidden="true"
              />
              <span className="flex-1 min-w-0 text-sm font-semibold text-ink truncate">
                Review the pricing copy
              </span>
              <StatusChip status="proposed" />
            </div>

            <div className="rounded-[14px] bg-white px-3.5 py-3 flex items-center gap-2.5 min-w-0">
              <span
                className="w-[22px] h-[22px] rounded-[7px] bg-ground shrink-0"
                aria-hidden="true"
              />
              <span className="flex-1 min-w-0 text-sm font-semibold text-muted line-through truncate">
                Annual-plan discount
              </span>
              <StatusChip status="dismissed" />
            </div>
          </div>
        </article>

        {/* B: Ask (night) */}
        <article className="min-w-0 rounded-[30px] bg-night text-white p-[30px] flex flex-col gap-5 overflow-hidden">
          <div>
            <h3 className="text-[28px] font-medium leading-[1.12] tracking-[-0.035em] text-white">
              {FEATURES.ask.title}
            </h3>
            <p className="mt-2.5 text-base leading-[1.6] text-night-text">{FEATURES.ask.body}</p>
          </div>

          <div aria-hidden="true" className="relative h-[230px] mt-auto">
            <div
              className="mp-orbit w-[260px] h-[260px]"
              style={{
                background:
                  'radial-gradient(circle, rgb(91 63 217 / 0.7) 0%, rgb(91 63 217 / 0.15) 50%, transparent 70%)',
              }}
            />
            <div className="mp-orbit w-[230px] h-[230px] border border-white/[.14]" />
            <div className="mp-orbit w-[160px] h-[160px] border border-white/[.14]" />
            <div className="mp-orbit w-[230px] h-[90px] border border-white/[.12]" />
            <div className="mp-orbit w-[90px] h-[230px] border border-white/[.12]" />

            <span className="absolute left-0 top-3.5 rounded-full bg-white/10 border border-white/[.22] backdrop-blur-[8px] whitespace-nowrap px-[13px] py-[7px] text-[13px] leading-none text-white">
              When does pricing ship?
            </span>
            <span className="absolute right-0 top-24 rounded-full bg-white/10 border border-white/[.22] backdrop-blur-[8px] whitespace-nowrap px-3 py-1.5 font-mono text-xs leading-none text-lime">
              Launch sync · L14
            </span>
            <span className="absolute left-[8%] bottom-1.5 rounded-full bg-white/10 border border-white/[.22] backdrop-blur-[8px] whitespace-nowrap px-3 py-1.5 font-mono text-xs leading-none text-lavender">
              Planning · L52
            </span>
          </div>
        </article>

        {/* C: Honest progress (violet, tall) */}
        <article className="min-w-0 lg:row-span-2 rounded-[30px] bg-violet text-white p-[30px] flex flex-col gap-[26px] relative overflow-hidden">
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
            {FEATURES.progress.steps.map((label) => (
              <li key={label} className="flex gap-3.5 items-start">
                <span className="flex flex-col items-center shrink-0">
                  <span
                    className="w-[30px] h-[30px] rounded-full bg-white inline-flex items-center justify-center text-violet-ink"
                    aria-hidden="true"
                  >
                    <Check size={14} strokeWidth={3} />
                  </span>
                  <span className="w-0.5 h-[26px] bg-white/40" aria-hidden="true" />
                </span>
                <span className="pt-1 text-base font-medium text-white">{label}</span>
              </li>
            ))}
            <li className="flex gap-3.5 items-center">
              <span
                className="w-[30px] h-[30px] rounded-full bg-lime inline-flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-ink" />
              </span>
              <span className="rounded-full bg-ink px-4 py-2 text-sm font-bold leading-none text-white">
                Ready
              </span>
            </li>
          </ol>

          <div className="mt-auto rounded-[20px] bg-white/[.12] border border-white/[.28] p-4">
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
        <article className="min-w-0 lg:col-span-2 mp-mesh-warm rounded-[30px] p-[34px] flex flex-wrap items-center gap-8 overflow-hidden">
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
            <div className="rounded-[20px] bg-white/70 backdrop-blur-[12px] border border-white/90 px-[18px] py-4">
              <div className="flex justify-between items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-muted">
                  In the meeting
                </span>
                <span className="font-mono text-[11px] text-ink-2">Launch sync · L15</span>
              </div>
              <p className="mt-2.5 flex gap-2.5 items-start">
                <Avatar person={PEOPLE.mei} size={28} />
                <span className="font-serif italic text-[21px] leading-[1.25] text-ink">
                  {FEATURES.tasks.quote}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2.5 pl-[22px]">
              <span className="w-0.5 h-[18px] bg-ink/25" />
              <span className="inline-flex items-center gap-2 rounded-full bg-ink text-white py-[7px] pl-2 pr-3.5 text-[13px] font-semibold leading-none">
                <span className="w-5 h-5 rounded-full bg-lime inline-flex items-center justify-center text-ink">
                  <Check size={11} strokeWidth={3.2} />
                </span>
                <span>{FEATURES.tasks.approveLabel}</span>
              </span>
            </div>

            <div className="rounded-[20px] bg-white p-[18px] -rotate-[1.5deg] shadow-[0_30px_50px_-28px_rgb(107_51_0/0.4)]">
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
                    <Avatar person={PEOPLE.mei} size={20} />
                    <span>{PEOPLE.mei.name}</span>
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
    </section>
  );
}

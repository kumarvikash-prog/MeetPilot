import { Avatar } from '../components/Avatar';
import { CitationPill } from '../components/CitationPill';
import { SectionHeader } from '../components/SectionHeader';
import { SerifEm } from '../components/SerifEm';
import { StatusChip } from '../components/StatusChip';
import { PEOPLE, TRUST } from '../content';
import { Check, Lock } from '../icons';
import { Scene } from '../motion/Scene';
import { d, sd, strike } from '../motion/delay';

const CELL_BASE = 'mp-cell bg-white px-8 pt-8 flex flex-col min-w-0 overflow-hidden';
const CELL_TITLE = 'text-[22px] font-medium leading-[1.2] tracking-[-0.03em] text-ink';

export function Trust() {
  return (
    <Scene
      id="trust"
      aria-labelledby="trust-h"
      className="scroll-mt-24 max-w-[1200px] mx-auto px-6 pt-[140px]"
    >
      <SectionHeader
        headingId="trust-h"
        title={
          <>
            {TRUST.titleStart}
            <SerifEm>{TRUST.titleEm}</SerifEm>
          </>
        }
        lead={TRUST.lead}
        titleClassName="max-w-[640px]"
        leadClassName="max-w-[420px]"
      />

      <div
        className="mp-stagger mt-12 grid grid-cols-1 lg:grid-cols-3 gap-px bg-line border border-line rounded-[32px] overflow-hidden"
        style={sd(200, 100)}
      >
        {/* 1: Verified before you see it */}
        <article className={`${CELL_BASE} lg:col-span-2 min-h-[420px]`}>
          <h3 className={CELL_TITLE}>
            {TRUST.cells[0].title}{' '}
            <span className="text-subtle">{TRUST.cells[0].titleGrey}</span>
          </h3>
          <p className="mt-2.5 text-[15px] leading-[1.6] text-muted max-w-[520px]">
            {TRUST.cells[0].body}
          </p>

          <div
            aria-hidden="true"
            className="mp-fade mp-peek mt-auto pt-8 flex flex-wrap gap-4 items-start"
          >
            <div
              className="mp-rv flex-[1.2_1_260px] min-w-0 bg-surface-2 border border-line-2 rounded-t-[20px] px-[18px] pt-4 pb-10"
              style={d(500)}
            >
              <span className="flex gap-1.5">
                <span className="w-2 h-2 rounded-full bg-pill-line" />
                <span className="w-2 h-2 rounded-full bg-pill-line" />
                <span className="w-2 h-2 rounded-full bg-pill-line" />
              </span>

              <p className="mt-3.5 text-sm font-semibold text-ink">Draft summary · Sprint review</p>
              <p className="mt-2.5 text-[13px] leading-[1.8] text-ink-2">
                The team agreed the v2.4 release ships on{' '}
                <span
                  className="mp-strike bg-peach px-[3px] py-px rounded"
                  style={strike('#6B3300', 1000)}
                >
                  the 22nd
                </span>{' '}
                <span
                  className="mp-pop inline-block bg-violet text-white text-xs font-semibold leading-normal rounded-full px-[9px] py-[3px] whitespace-nowrap"
                  style={d(1350)}
                >
                  Fixed: Fri 18 Dec
                </span>
                . Supriya will finish QA and Anitya will verify it.
              </p>

              <span className="block h-2 w-[90%] rounded-full bg-line mt-3.5" />
              <span className="block h-2 w-[70%] rounded-full bg-line mt-2" />
            </div>

            <div
              className="mp-slide-r flex-1 basis-[240px] min-w-0 bg-white border border-line-2 rounded-t-[20px] px-[18px] pt-4 pb-10 shadow-tile"
              style={d(700)}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-bold leading-none px-2.5 py-[5px] rounded-full bg-peach text-peach-ink">
                ! Mismatch found
              </span>
              <p className="mt-3 text-[15px] font-semibold leading-[1.4] text-ink">
                Draft said the v2.4 release ships on the 22nd
              </p>

              <div className="mp-rv mt-3 rounded-[14px] bg-surface-2 px-3.5 py-3" style={d(1150)}>
                <p className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <Check
                    size={13}
                    strokeWidth={3}
                    className="mp-draw text-violet-ink"
                    style={d(1300)}
                  />
                  <span>Check</span>
                </p>
                <p className="mt-1.5 text-xs leading-[1.55] text-ink-2">
                  Transcript <span className="font-mono font-semibold text-ink">L14</span> says
                  “the v2.4 release ships Friday the 18th.” Corrected before review.
                </p>
              </div>
            </div>
          </div>
        </article>

        {/* 2: Cited by default */}
        <article className={`${CELL_BASE} min-h-[420px]`}>
          <h3 className={CELL_TITLE}>
            {TRUST.cells[1].title}{' '}
            <span className="text-subtle">{TRUST.cells[1].titleGrey}</span>
          </h3>
          <p className="mt-2.5 text-[15px] leading-[1.6] text-muted">{TRUST.cells[1].body}</p>

          <div aria-hidden="true" className="mp-fade mp-peek mt-auto pt-7">
            <div className="bg-surface-2 border border-line-2 rounded-t-[20px] p-4 pb-12">
              <p className="text-xs text-muted">When do client reports go out?</p>
              <p className="mt-2 text-[15px] font-semibold leading-[1.45] text-ink">
                In January. Laxmi moved them in the Sprint review.
              </p>

              <div className="mp-stagger-slide mt-3 flex flex-col gap-1.5" style={sd(800, 120)}>
                <span className="flex items-center gap-2 rounded-xl bg-white px-2.5 py-2 text-xs text-ink">
                  <CitationPill tone="lime" className="px-[7px] py-0.5">
                    L17
                  </CitationPill>
                  <span>Sprint review · 11 Dec</span>
                </span>
                <span className="flex items-center gap-2 rounded-xl bg-white px-2.5 py-2 text-xs text-ink">
                  <CitationPill tone="violet" className="px-[7px] py-0.5">
                    L52
                  </CitationPill>
                  <span>Weekly sync · 3 Dec</span>
                </span>
              </div>
            </div>
          </div>
        </article>

        {/* 3: Every task traces back */}
        <article className={`${CELL_BASE} min-h-[380px]`}>
          <h3 className={CELL_TITLE}>
            {TRUST.cells[2].title}{' '}
            <span className="text-subtle">{TRUST.cells[2].titleGrey}</span>
          </h3>
          <p className="mt-2.5 text-[15px] leading-[1.6] text-muted">{TRUST.cells[2].body}</p>

          <div aria-hidden="true" className="mp-fade mp-peek mt-auto pt-7">
            <div className="bg-white border border-line-2 rounded-t-[20px] px-4 pt-3.5 pb-11 shadow-tile">
              <div className="flex items-center gap-2.5">
                <Avatar person={PEOPLE.anitya} size={26} />
                <span className="flex-1 min-w-0 text-sm font-semibold text-ink truncate">
                  Verify the billing flow
                </span>
                <span className="text-[11px] font-semibold text-violet whitespace-nowrap">
                  Source ↗
                </span>
              </div>

              <div
                className="mp-rv mt-3 rounded-xl bg-lavender px-3 py-2.5 text-[13px] leading-[1.5] text-ink"
                style={d(850)}
              >
                <span className="font-mono text-[11px] font-semibold text-lavender-ink">
                  L16 · Anitya
                </span>
                <br />
                “I’ll test billing. I can turn it around by Wednesday.”
              </div>
            </div>
          </div>
        </article>

        {/* 4: Private to your team */}
        <article className={`${CELL_BASE} min-h-[380px]`}>
          <h3 className={CELL_TITLE}>
            {TRUST.cells[3].title}{' '}
            <span className="text-subtle">{TRUST.cells[3].titleGrey}</span>
          </h3>
          <p className="mt-2.5 text-[15px] leading-[1.6] text-muted">{TRUST.cells[3].body}</p>

          <div aria-hidden="true" className="mp-fade mp-peek mt-auto pt-7">
            <div
              className="mp-stagger-slide bg-surface-2 border border-line-2 rounded-t-[20px] p-2 pb-11 flex flex-col gap-1.5"
              style={sd(700, 100)}
            >
              <span className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-[9px] text-[13px] font-semibold text-ink">
                <Avatar person={PEOPLE.vikash} size={24} />
                <span>Vikash</span>
                <span className="ml-auto rounded-full bg-ink text-white text-[11px] font-bold leading-none px-2 py-[3px]">
                  Owner
                </span>
              </span>

              <span className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-[9px] text-[13px] font-semibold text-ink">
                <Avatar person={PEOPLE.kumud} size={24} />
                <span>Kumud Sundari</span>
                <span className="ml-auto rounded-full bg-ground text-ink-2 text-[11px] font-bold leading-none px-2 py-[3px]">
                  Member
                </span>
              </span>

              <span className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-[9px] text-[13px] font-semibold text-ink">
                <Avatar person={PEOPLE.supriya} size={24} />
                <span>Supriya</span>
                <span className="ml-auto rounded-full bg-ground text-ink-2 text-[11px] font-bold leading-none px-2 py-[3px]">
                  Member
                </span>
              </span>

              <span className="flex items-center gap-2.5 rounded-xl border border-dashed border-dash px-3 py-[9px] text-[13px] font-normal text-muted">
                <Lock size={16} />
                <span>Other teams · no access</span>
              </span>
            </div>
          </div>
        </article>

        {/* 5: Any transcript, TXT or PDF */}
        <article className={`${CELL_BASE} min-h-[380px]`}>
          <h3 className={CELL_TITLE}>
            {TRUST.cells[4].title}{' '}
            <span className="text-subtle">{TRUST.cells[4].titleGrey}</span>
          </h3>
          <p className="mt-2.5 text-[15px] leading-[1.6] text-muted">{TRUST.cells[4].body}</p>

          <div aria-hidden="true" className="mp-fade mp-peek mt-auto pt-7">
            <div
              className="mp-stagger-slide bg-surface-2 border border-line-2 rounded-t-[20px] p-2 pb-11 flex flex-col gap-1.5"
              style={sd(900, 100)}
            >
              <span className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-[9px] text-[13px] font-semibold text-ink min-w-0">
                <span className="font-mono text-[10px] font-semibold leading-none rounded-md px-1.5 py-[3px] bg-violet-soft text-violet-ink shrink-0">
                  TXT
                </span>
                <span className="truncate min-w-0">sprint-review.txt</span>
                <StatusChip status="ready" className="ml-auto" />
              </span>

              <span className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-[9px] text-[13px] font-semibold text-ink min-w-0">
                <span className="font-mono text-[10px] font-semibold leading-none rounded-md px-1.5 py-[3px] bg-peach text-peach-ink shrink-0">
                  PDF
                </span>
                <span className="truncate min-w-0">client-handoff.pdf</span>
                <StatusChip status="ready" className="ml-auto" />
              </span>

              <span className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-[9px] text-[13px] font-semibold text-ink min-w-0">
                <span className="font-mono text-[10px] font-semibold leading-none rounded-md px-1.5 py-[3px] bg-violet-soft text-violet-ink shrink-0">
                  TXT
                </span>
                <span className="truncate min-w-0">weekly-sync.txt</span>
                <StatusChip status="analysing" className="ml-auto mp-shimmer" style={d(1500)} />
              </span>

              <span className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-dash px-3 py-[9px] text-[13px] text-muted">
                + Upload a transcript
              </span>
            </div>
          </div>
        </article>
      </div>
    </Scene>
  );
}

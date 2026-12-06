import { Avatar } from '../components/Avatar';
import { CitationPill } from '../components/CitationPill';
import { StatusChip } from '../components/StatusChip';
import { HOW, PEOPLE } from '../content';
import { Upload } from '../icons';
import { d, mark, sd } from '../motion/delay';

type StepNumber = 1 | 2 | 3 | 4;

type Props = {
  step: StepNumber;
  approved: boolean;
  onApprove: () => void;
};

export function StepPreview({ step, approved, onApprove }: Props) {
  if (step === 1) {
    return (
      <div>
        <div className="flex justify-between items-center gap-3">
          <span className="text-[17px] font-semibold text-ink">New meeting</span>
          <span
            aria-hidden="true"
            className="w-[34px] h-[34px] rounded-full bg-white inline-flex items-center justify-center text-base text-ink-2 shrink-0"
          >
            ···
          </span>
        </div>

        <div className="mt-[18px] rounded-[18px] border-[1.5px] border-dashed border-[#B9B2E8] bg-white/50 px-4 py-7 text-center">
          <span className="w-12 h-12 rounded-full bg-violet inline-flex items-center justify-center text-white mx-auto">
            <Upload size={22} />
          </span>
          <p className="mt-3 text-[15px] font-semibold text-ink">Drop a TXT or PDF transcript</p>
          <p className="mt-1 text-[13px] text-muted">or browse your files</p>
        </div>

        <div className="mt-3.5 rounded-2xl bg-white px-4 py-3.5">
          <div className="flex justify-between items-center gap-2 text-sm">
            <span className="font-semibold text-ink truncate">sprint-review.txt</span>
            <span className="text-muted shrink-0">64 lines</span>
          </div>
          <div className="mt-2.5 h-2 rounded-full bg-violet-soft overflow-hidden">
            <div className="mp-fillbar w-full h-full rounded-full bg-violet" />
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-1.5 text-xs font-semibold">
          <span className="rounded-full bg-ink text-white px-3 py-[7px] leading-none">
            Uploaded
          </span>
          <span className="rounded-full bg-white text-ink-2 px-3 py-[7px] leading-none">
            Analysing next
          </span>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div>
        <div className="flex justify-between items-center gap-3">
          <span className="text-[17px] font-semibold text-ink">Sprint review</span>
          <span className="rounded-full bg-lime-soft text-lime-ink text-xs font-semibold px-[11px] py-1.5 leading-none shrink-0">
            Checked ✓
          </span>
        </div>

        <div className="mt-4 rounded-2xl overflow-hidden bg-white">
          <div className="flex gap-3 px-3.5 py-[11px]">
            <span className="font-mono text-[11px] text-muted pt-0.5 shrink-0">L13</span>
            <span className="text-sm leading-[1.5] text-ink-2">
              Backend fixes are done. QA sign-off is the only blocker.
            </span>
          </div>
          <div
            className="mp-mark mp-mark-now flex gap-3 px-3.5 py-[11px] bg-white"
            style={mark('#D4F47A', 250)}
          >
            <span className="font-mono text-[11px] text-lime-ink pt-0.5 shrink-0">L14</span>
            <span className="text-sm leading-[1.5] text-ink">
              Then let’s lock it: the v2.4 release ships Friday the 18th.
            </span>
          </div>
          <div
            className="mp-mark mp-mark-now flex gap-3 px-3.5 py-[11px] bg-white"
            style={mark('#DDD7FB', 450)}
          >
            <span className="font-mono text-[11px] text-lavender-ink pt-0.5 shrink-0">L15</span>
            <span className="text-sm leading-[1.5] text-ink">
              I can finish the QA checklist by Tuesday if someone verifies billing.
            </span>
          </div>
        </div>

        <div
          className="mp-now-stagger mt-3.5 flex flex-wrap gap-2 text-[13px] font-semibold"
          style={sd(600, 80)}
        >
          <span className="rounded-full bg-ink text-white px-3 py-2 leading-none">
            2 decisions
          </span>
          <span className="rounded-full bg-violet text-white px-3 py-2 leading-none">
            2 actions
          </span>
          <span className="rounded-full bg-white text-ink-2 px-3 py-2 leading-none">
            Summary ready
          </span>
        </div>
      </div>
    );
  }

  if (step === 3) {
    return (
      <div>
        <div className="flex justify-between items-center gap-3">
          <span className="text-[17px] font-semibold text-ink">Review</span>
          <span className="rounded-full bg-white text-ink-2 text-xs font-semibold px-[11px] py-1.5 leading-none shrink-0">
            {approved ? 'All reviewed' : '1 waiting'}
          </span>
        </div>

        <div className="mt-4 rounded-2xl bg-white px-4 py-3.5 flex items-center gap-3">
          <Avatar person={PEOPLE.supriya} size={36} />
          <span className="flex-1 min-w-0">
            <span className="block font-semibold text-sm text-ink">
              Finish the release QA checklist
            </span>
            <span className="block text-xs text-muted mt-0.5">Supriya · Tue 15 Dec · L15</span>
          </span>
          <StatusChip status="approved" />
        </div>

        <div className="mt-2.5 rounded-2xl bg-white px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Avatar person={PEOPLE.anitya} size={36} />
            <span className="flex-1 min-w-0">
              <span className="block font-semibold text-sm text-ink">
                Verify the billing flow
              </span>
              <span className="block text-xs text-muted mt-0.5">Anitya · Wed 16 Dec · L16</span>
            </span>
            <StatusChip
              status={approved ? 'approved' : 'proposed'}
              className={approved ? 'mp-now-pop' : ''}
            />
          </div>

          {!approved ? (
            <div className="mt-3 min-[390px]:pl-12 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onApprove}
                className="mp-btn bg-violet text-white text-[13px] font-semibold rounded-full px-4 py-2.5 min-h-10 leading-none cursor-pointer"
              >
                Approve as task
              </button>
              <button
                type="button"
                className="bg-ground text-ink text-[13px] font-semibold rounded-full px-4 py-2.5 min-h-10 leading-none cursor-pointer hover:bg-line/70 transition-colors duration-[180ms] ease-out-soft"
              >
                Edit
              </button>
            </div>
          ) : (
            <p
              role="status"
              className="mp-now-rise mt-3 min-[390px]:ml-12 text-[13px] font-semibold text-violet-ink"
            >
              {HOW.approvedNote}
            </p>
          )}
        </div>

        <p className="mt-3.5 text-[13px] text-ink-2">{HOW.reviewNote}</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center gap-3">
        <span className="text-[17px] font-semibold text-ink">Ask Meetings</span>
        <span className="rounded-full bg-white text-ink-2 text-xs font-semibold px-[11px] py-1.5 leading-none shrink-0">
          Private to you
        </span>
      </div>

      <div className="mt-4 ml-auto max-w-[85%] bg-ink text-white px-4 py-3 rounded-[20px_20px_6px_20px] text-sm leading-[1.5]">
        When did we decide to move the client reports?
      </div>

      <div
        className="mp-now-rise mt-2.5 max-w-[94%] bg-white px-4 py-3.5 rounded-[20px_20px_20px_6px] text-sm leading-[1.6] text-ink"
        style={d(350)}
      >
        In the <strong className="font-semibold">Sprint review on 11 Dec</strong>, Vikash and Laxmi
        moved the client reports to January so the team could finish the v2.4 release first.
        <div className="mp-now-stagger mt-2.5 flex flex-wrap gap-1.5" style={sd(700, 80)}>
          <CitationPill tone="lime">Sprint review · L17</CitationPill>
          <CitationPill tone="violet">Weekly sync · L52</CitationPill>
        </div>
      </div>
    </div>
  );
}

import { useRef, useState, type KeyboardEvent } from 'react';
import { SectionHeader } from '../components/SectionHeader';
import { SerifEm } from '../components/SerifEm';
import { HOW, STEPS } from '../content';
import { StepPreview } from './StepPreview';

type StepNumber = 1 | 2 | 3 | 4;

export function HowItWorks() {
  const [step, setStep] = useState<StepNumber>(2);
  const [approved, setApproved] = useState(false);
  const stepRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleStepKeyDown = (index: number, e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const nextIndex =
      e.key === 'ArrowDown' ? (index + 1) % STEPS.length : (index - 1 + STEPS.length) % STEPS.length;
    setStep(STEPS[nextIndex].n);
    stepRefs.current[nextIndex]?.focus();
  };

  return (
    <section
      id="how"
      aria-labelledby="how-h"
      className="scroll-mt-24 max-w-[1200px] mx-auto px-6 pt-[140px]"
    >
      <SectionHeader
        headingId="how-h"
        tags={[
          { label: HOW.tags[0], tone: 'lime' },
          { label: HOW.tags[1], tone: 'violet' },
        ]}
        title={
          <>
            {HOW.titleStart}
            <SerifEm>{HOW.titleEm}</SerifEm>
          </>
        }
        lead={HOW.lead}
        titleClassName="max-w-[640px]"
        leadClassName="max-w-[440px]"
      />

      <div className="mt-12 rounded-[36px] bg-white p-3.5 flex flex-wrap gap-3.5 shadow-panel">
        {/* Step list */}
        <div className="flex-[1_1_380px] min-w-0 flex flex-col gap-1.5 p-2.5">
          {STEPS.map((s, index) => {
            const active = step === s.n;
            return (
              <button
                key={s.n}
                ref={(el) => {
                  stepRefs.current[index] = el;
                }}
                type="button"
                aria-pressed={active}
                onClick={() => setStep(s.n)}
                onKeyDown={(e) => handleStepKeyDown(index, e)}
                className={
                  active
                    ? 'w-full text-left rounded-[22px] mp-step-active text-white p-6 cursor-pointer'
                    : 'group w-full text-left rounded-[22px] px-6 py-5 hover:bg-ground/60 transition-colors duration-[180ms] ease-out-soft cursor-pointer'
                }
              >
                {active ? (
                  <>
                    <span className="flex items-center gap-3.5">
                      <span className="mp-step-num w-11 h-11 rounded-[13px] inline-flex items-center justify-center font-mono text-sm font-semibold shrink-0">
                        {s.num}
                      </span>
                      <span className="text-[26px] font-medium tracking-[-0.03em] leading-none">
                        {s.title}
                      </span>
                    </span>
                    <span className="block mt-3.5 text-[15px] leading-[1.6] text-night-text">
                      {s.body}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="flex items-baseline gap-3.5">
                      <span className="text-lg font-medium text-muted shrink-0">{s.num}</span>
                      <span className="text-[21px] font-medium tracking-[-0.02em] text-ink transition-colors duration-[180ms] ease-out-soft group-hover:text-violet">
                        {s.title}
                      </span>
                    </span>
                    <span className="block mt-2 pl-9 text-[15px] leading-[1.6] text-muted">
                      {s.body}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>

        {/* Interactive preview */}
        <div className="flex-[1.15_1_440px] min-w-0 mp-mesh-cool rounded-[26px] p-[clamp(20px,4vw,48px)] flex items-center justify-center min-h-[520px]">
          <div
            aria-live="polite"
            className="mp-glass w-full max-w-[440px] rounded-[26px] p-[22px] shadow-[0_30px_60px_-30px_rgb(58_34_166/0.35)]"
          >
            <StepPreview step={step} approved={approved} onApprove={() => setApproved(true)} />
          </div>
        </div>
      </div>
    </section>
  );
}


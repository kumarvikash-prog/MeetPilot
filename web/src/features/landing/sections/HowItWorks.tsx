import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { SectionHeader } from '../components/SectionHeader';
import { SerifEm } from '../components/SerifEm';
import { HOW, STEPS } from '../content';
import { Scene } from '../motion/Scene';
import { d } from '../motion/delay';
import { prefersReducedMotion } from '../motion/useInView';
import { StepPreview } from './StepPreview';

type StepNumber = 1 | 2 | 3 | 4;

export function HowItWorks() {
  const [step, setStep] = useState<StepNumber>(2);
  const [approved, setApproved] = useState(false);
  const [touring, setTouring] = useState(false);
  const started = useRef(false);
  const timer = useRef<number | null>(null);
  const stepRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const keyboardFocusStep = useRef<StepNumber | null>(null);

  const clear = () => {
    if (timer.current !== null) {
      window.clearInterval(timer.current);
      timer.current = null;
    }
  };

  const start = (fromCurrent: boolean) => {
    clear();
    started.current = true;
    if (!fromCurrent) setStep(1);
    setTouring(true);
    timer.current = window.setInterval(
      () => setStep((s) => ((s % 4) + 1) as StepNumber),
      5000,
    );
  };

  const stop = () => {
    clear();
    started.current = true;
    setTouring(false);
  };

  useEffect(() => clear, []);

  useEffect(() => {
    if (keyboardFocusStep.current !== null) {
      stepRefs.current[keyboardFocusStep.current - 1]?.focus();
      keyboardFocusStep.current = null;
    }
  }, [step]);

  const onEnter = () => {
    if (!started.current && !prefersReducedMotion()) {
      start(false);
    }
  };

  const pick = (n: StepNumber) => {
    stop();
    setStep(n);
  };

  const approve = () => {
    stop();
    setApproved(true);
  };

  const handleStepKeyDown = (index: number, e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const nextIndex =
      e.key === 'ArrowDown' ? (index + 1) % STEPS.length : (index - 1 + STEPS.length) % STEPS.length;
    const nextStep = STEPS[nextIndex].n;
    keyboardFocusStep.current = nextStep;
    pick(nextStep);
  };

  return (
    <Scene
      id="how"
      aria-labelledby="how-h"
      onEnter={onEnter}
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

      <div
        className="mp-rv mt-12 rounded-[36px] bg-white p-3.5 flex flex-wrap gap-3.5 shadow-panel"
        style={d(250)}
      >
        {/* Step list */}
        <div className="flex-[1_1_380px] min-w-0 flex flex-col gap-1.5 p-2.5">
          {STEPS.map((s, index) => {
            const active = step === s.n;
            return (
              <button
                key={active ? `active-${s.n}` : s.n}
                ref={(el) => {
                  stepRefs.current[index] = el;
                }}
                type="button"
                aria-pressed={active}
                onClick={() => pick(s.n)}
                onKeyDown={(e) => handleStepKeyDown(index, e)}
                className={
                  active
                    ? 'mp-now-in w-full text-left rounded-[22px] mp-step-active text-white p-6 cursor-pointer'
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
                    {touring && (
                      <span
                        aria-hidden="true"
                        className="block h-[3px] rounded-full bg-white/[.16] mt-[18px] overflow-hidden"
                      >
                        <span
                          key={step}
                          className="mp-tourbar block w-full h-full rounded-full bg-lime"
                        />
                      </span>
                    )}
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

          <button
            type="button"
            onClick={() => (touring ? stop() : start(true))}
            className="self-start ml-3.5 mt-2 inline-flex items-center gap-2 min-h-10 py-2 pr-4 pl-3 rounded-full bg-ground text-[13px] font-semibold text-ink-2 hover:text-ink transition-colors duration-[180ms] ease-out-soft cursor-pointer"
          >
            {touring ? (
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.8"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M9 6v12M15 6v12" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
              </svg>
            )}
            <span>{touring ? 'Pause walkthrough' : 'Play walkthrough'}</span>
          </button>
        </div>

        {/* Interactive preview */}
        <div className="flex-[1.15_1_440px] min-w-0 mp-mesh-cool rounded-[26px] p-[clamp(20px,4vw,48px)] flex items-center justify-center min-h-[520px]">
          <div
            aria-live={touring ? 'off' : 'polite'}
            className="mp-glass w-full max-w-[440px] rounded-[26px] p-[22px] shadow-[0_30px_60px_-30px_rgb(58_34_166/0.35)]"
          >
            <div key={step} className="mp-swap">
              <StepPreview step={step} approved={approved} onApprove={approve} />
            </div>
          </div>
        </div>
      </div>
    </Scene>
  );
}

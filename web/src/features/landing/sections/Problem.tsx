import { Avatar } from '../components/Avatar';
import { SectionHeader } from '../components/SectionHeader';
import { SerifEm } from '../components/SerifEm';
import { PEOPLE, PROBLEM } from '../content';

export function Problem() {
  return (
    <section aria-labelledby="problem-h" className="max-w-[1200px] mx-auto px-6 pt-[72px] text-center">
      <SectionHeader
        align="center"
        headingId="problem-h"
        title={
          <>
            {PROBLEM.titleStart}
            <SerifEm>{PROBLEM.titleEm}</SerifEm>
          </>
        }
        lead={PROBLEM.lead}
        titleClassName="max-w-[900px]"
        leadClassName="max-w-[620px]"
      />

      <div className="mt-14 grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(290px,1fr))] text-left">
        {/* Card 1: conflicting notes */}
        <article className="rounded-[28px] bg-white p-[30px] min-h-[320px] flex flex-col justify-between gap-8 shadow-tile min-w-0">
          <div className="flex flex-col gap-2.5 items-start">
            <span className="inline-flex items-center gap-2 rounded-full bg-ground text-ink-2 py-[5px] pl-[5px] pr-3.5 text-sm max-w-full">
              <Avatar person={PEOPLE.priya} size={26} />
              <span className="line-through decoration-[#A1A1AC]">
                “We agreed on the 18th, right?”
              </span>
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-ground text-ink-2 py-[5px] pl-[5px] pr-3.5 text-sm ml-8 max-w-[calc(100%-2rem)]">
              <Avatar person={PEOPLE.daniel} size={26} />
              <span>“I thought it was the 22nd.”</span>
            </span>
          </div>

          <div>
            <h3 className="text-[24px] font-semibold leading-[1.2] tracking-[-0.03em] mb-2.5 text-ink">
              {PROBLEM.cards[0].title}
            </h3>
            <p className="text-base leading-[1.6] text-ink-2">{PROBLEM.cards[0].body}</p>
          </div>
        </article>

        {/* Card 2: action item with no owner */}
        <article className="mp-night-glow rounded-[28px] text-white p-[30px] min-h-[320px] flex flex-col justify-between gap-8 min-w-0">
          <div className="flex flex-col gap-2.5 items-start">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/[.08] border border-white/[.16] text-[#E6E6EE] py-[5px] pl-[5px] pr-3.5 text-sm ml-10 max-w-[calc(100%-2.5rem)]">
              <Avatar person={PEOPLE.arjun} size={26} className="border border-white/20" />
              <span>“Someone should look into that.”</span>
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/[.08] border border-white/[.16] text-night-text px-3.5 py-1.5 text-sm">
              Owner: <strong className="text-white font-semibold">nobody</strong>
            </span>
          </div>

          <div>
            <h3 className="text-[24px] font-semibold leading-[1.2] tracking-[-0.03em] mb-2.5 text-white">
              {PROBLEM.cards[1].title}
            </h3>
            <p className="text-base leading-[1.6] text-night-text">{PROBLEM.cards[1].body}</p>
          </div>
        </article>

        {/* Card 3: settled questions re-argued */}
        <article className="rounded-[28px] bg-white p-[30px] min-h-[320px] flex flex-col justify-between gap-8 shadow-tile min-w-0">
          <div className="flex flex-col gap-2.5 items-start">
            <span className="inline-flex items-center gap-2 rounded-full bg-ground text-ink-2 py-[5px] pl-[5px] pr-3.5 text-sm max-w-full">
              <Avatar person={{ ...PEOPLE.mei, tone: 'ink' }} size={26} />
              <span>“Didn’t we already decide this?”</span>
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-ground text-ink-2 px-3.5 py-1.5 text-sm ml-6 max-w-[calc(100%-1.5rem)]">
              2 weeks later · same debate
            </span>
          </div>

          <div>
            <h3 className="text-[24px] font-semibold leading-[1.2] tracking-[-0.03em] mb-2.5 text-ink">
              {PROBLEM.cards[2].title}
            </h3>
            <p className="text-base leading-[1.6] text-ink-2">{PROBLEM.cards[2].body}</p>
          </div>
        </article>
      </div>
    </section>
  );
}

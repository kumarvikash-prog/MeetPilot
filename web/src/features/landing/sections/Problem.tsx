import { Avatar } from '../components/Avatar';
import { SectionHeader } from '../components/SectionHeader';
import { SerifEm } from '../components/SerifEm';
import { PEOPLE, PROBLEM } from '../content';
import { Scene } from '../motion/Scene';
import { d, sd, strike } from '../motion/delay';

export function Problem() {
  return (
    <Scene
      aria-labelledby="problem-h"
      className="max-w-[1200px] mx-auto px-6 pt-[72px] text-center"
    >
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

      <div
        className="mp-stagger mt-14 grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(290px,1fr))] text-left"
        style={sd(200, 120)}
      >
        {/* Card 1: conflicting notes */}
        <article className="mp-lift rounded-[28px] bg-white p-[30px] min-h-[320px] flex flex-col justify-between gap-8 shadow-tile min-w-0">
          <div className="flex flex-col gap-2.5 items-start">
            <span className="inline-flex items-center gap-2 rounded-full bg-ground text-ink-2 py-[5px] pl-[5px] pr-3.5 text-sm max-w-full">
              <Avatar person={PEOPLE.vikash} size={26} />
              <span className="mp-strike" style={strike('#A1A1AC', 900)}>
                “We agreed on the 18th, right?”
              </span>
            </span>
            <span
              className="mp-slide-r inline-flex items-center gap-2 rounded-full bg-ground text-ink-2 py-[5px] pl-[5px] pr-3.5 text-sm ml-8 max-w-[calc(100%-2rem)]"
              style={d(1150)}
            >
              <Avatar person={PEOPLE.kumud} size={26} />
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
        <article className="mp-lift mp-night-glow rounded-[28px] text-white p-[30px] min-h-[320px] flex flex-col justify-between gap-8 min-w-0">
          <div className="flex flex-col gap-2.5 items-start">
            <span
              className="mp-slide inline-flex items-center gap-2 rounded-full bg-white/[.08] border border-white/[.16] text-[#E6E6EE] py-[5px] pl-[5px] pr-3.5 text-sm ml-10 max-w-[calc(100%-2.5rem)]"
              style={d(700)}
            >
              <Avatar person={PEOPLE.anitya} size={26} className="border border-white/20" />
              <span>“Someone should look into that.”</span>
            </span>
            <span
              className="mp-pop inline-flex items-center gap-2 rounded-full bg-white/[.08] border border-white/[.16] text-night-text px-3.5 py-1.5 text-sm"
              style={d(1050)}
            >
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
        <article className="mp-lift rounded-[28px] bg-white p-[30px] min-h-[320px] flex flex-col justify-between gap-8 shadow-tile min-w-0">
          <div className="flex flex-col gap-2.5 items-start">
            <span
              className="mp-slide inline-flex items-center gap-2 rounded-full bg-ground text-ink-2 py-[5px] pl-[5px] pr-3.5 text-sm max-w-full"
              style={d(800)}
            >
              <Avatar person={{ ...PEOPLE.laxmi, tone: 'ink' }} size={26} />
              <span>“Didn’t we already decide this?”</span>
            </span>
            <span
              className="mp-slide-r inline-flex items-center gap-2 rounded-full bg-ground text-ink-2 px-3.5 py-1.5 text-sm ml-6 max-w-[calc(100%-1.5rem)]"
              style={d(1150)}
            >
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
    </Scene>
  );
}

import '../styles/landing.css';
import { Avatar, AvatarStack } from '../features/landing/components/Avatar';
import { CitationPill } from '../features/landing/components/CitationPill';
import { Logo } from '../features/landing/components/Logo';
import { PillButton } from '../features/landing/components/PillButton';
import { SectionHeader } from '../features/landing/components/SectionHeader';
import { SerifEm } from '../features/landing/components/SerifEm';
import { StatusChip } from '../features/landing/components/StatusChip';
import { Tag } from '../features/landing/components/Tag';
import { HERO, HOW, PEOPLE, PROBLEM, ROUTES } from '../features/landing/content';

export default function LandingPage() {
  return (
    <div className="mp-root min-h-screen bg-ground font-sans text-ink antialiased overflow-x-clip">
      <main className="max-w-[1200px] mx-auto px-6 py-12 space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-full border border-line/90 bg-white/80 backdrop-blur-[14px] pl-[22px] pr-2 py-2 shadow-[0_10px_30px_-20px_rgb(11_11_15/0.35)]">
          <Logo />
          <div className="flex items-center gap-3">
            <PillButton href={ROUTES.signup} variant="black" size="md">
              {HERO.primaryCta}
            </PillButton>
          </div>
        </div>

        <section className="rounded-[28px] bg-white p-8 shadow-tile space-y-6">
          <h1 className="text-[clamp(44px,6vw,82px)] leading-none font-medium tracking-[-0.045em]">
            {HERO.titleStart}
            <SerifEm className="text-violet">{HERO.titleEm}</SerifEm>
          </h1>

          <div className="flex flex-wrap items-center gap-3">
            <PillButton href={ROUTES.signup} variant="violet" size="lg" arrow>
              {HERO.primaryCta}
            </PillButton>
            <PillButton href={ROUTES.invite} variant="outline-dark" size="lg">
              {HERO.secondaryCta}
            </PillButton>
            <PillButton href={ROUTES.signup} variant="black" size="md">
              {HERO.primaryCta}
            </PillButton>
          </div>

          <div className="rounded-[22px] bg-violet p-6 flex flex-wrap items-center gap-3">
            <PillButton href={ROUTES.signup} variant="white" size="lg" arrow>
              {HERO.primaryCta}
            </PillButton>
            <PillButton href={ROUTES.invite} variant="outline-light" size="lg">
              {HERO.secondaryCta}
            </PillButton>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Tag tone="lime">How it works</Tag>
            <Tag tone="violet">4 steps</Tag>
            <Tag tone="peach">Impact</Tag>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusChip status="proposed" />
            <StatusChip status="approved" />
            <StatusChip status="dismissed" />
            <StatusChip status="ready" />
            <StatusChip status="analysing" />
            <StatusChip status="todo" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CitationPill tone="lime">Launch sync · L17</CitationPill>
            <CitationPill tone="violet">Weekly planning · L52</CitationPill>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Avatar person={PEOPLE.priya} size={24} />
            <Avatar person={PEOPLE.daniel} size={26} />
            <Avatar person={PEOPLE.mei} size={28} />
            <Avatar person={PEOPLE.arjun} size={36} />
            <AvatarStack people={[PEOPLE.priya, PEOPLE.daniel, PEOPLE.mei, PEOPLE.arjun]} size={30} />
          </div>
        </section>

        <section aria-labelledby="preview-split" className="rounded-[28px] bg-white p-8 shadow-tile">
          <SectionHeader
            headingId="preview-split"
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
        </section>

        <section aria-labelledby="preview-center" className="rounded-[28px] bg-white p-8 shadow-tile">
          <SectionHeader
            align="center"
            headingId="preview-center"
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
        </section>
      </main>
    </div>
  );
}

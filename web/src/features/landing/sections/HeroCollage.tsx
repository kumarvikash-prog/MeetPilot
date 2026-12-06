import { Avatar, AvatarStack } from '../components/Avatar';
import { COLLAGE, PEOPLE } from '../content';
import { Check, File } from '../icons';
import { d, mark, sd } from '../motion/delay';

const STEP_PILL_BASE =
  'self-start font-mono text-[11px] font-semibold leading-none rounded-full px-[11px] py-1.5';

const LINE_CONFIG = {
  plain: { row: 'bg-surface-2 text-ink-2', num: 'text-muted', markHex: null, delay: 0 },
  lime: { row: 'bg-surface-2 font-medium text-ink mp-mark', num: 'text-lime-ink', markHex: '#D4F47A', delay: 1250 },
  lavender15: { row: 'bg-surface-2 font-medium text-ink mp-mark', num: 'text-lavender-ink', markHex: '#DDD7FB', delay: 1500 },
  lavender16: { row: 'bg-surface-2 font-medium text-ink mp-mark', num: 'text-lavender-ink', markHex: '#DDD7FB', delay: 1700 },
} as const;

export function HeroCollage() {
  return (
    <div
      role="img"
      aria-label="How one meeting becomes work. Step 1, upload the Sprint review transcript. Step 2, MeetPilot reads it line by line. Step 3, it finds two decisions and two actions, each tied to its line. Step 4, you approve an action and it becomes a task for Vikash, due Tuesday 15 December."
      className="flex-[1.05_1_480px] min-w-0 grid grid-cols-2 gap-3.5"
    >
      {/* 01 · Upload */}
      <div
        className="mp-rv mp-lift min-w-0 rounded-[28px] bg-white p-[18px] flex flex-col gap-3.5 shadow-tile"
        style={d(300)}
      >
        <span className={`${STEP_PILL_BASE} bg-ground text-ink-2`}>01 · Upload</span>

        <div className="flex items-center gap-2.5 rounded-2xl bg-surface-2 px-3 py-2.5 min-w-0">
          <span
            className="w-[34px] h-[34px] rounded-[10px] bg-violet-soft inline-flex items-center justify-center shrink-0 text-violet-ink"
            aria-hidden="true"
          >
            <File size={17} strokeWidth={2} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[13px] font-semibold text-ink truncate">
              {COLLAGE.file.name}
            </span>
            <span className="block text-[11px] text-muted truncate">{COLLAGE.file.meta}</span>
          </span>
          <span
            className="mp-pop w-[22px] h-[22px] rounded-full bg-lime inline-flex items-center justify-center shrink-0 text-ink"
            style={d(900)}
            aria-hidden="true"
          >
            <Check size={12} strokeWidth={3.2} />
          </span>
        </div>

        <span className="text-[22px] font-semibold tracking-[-0.03em] leading-[1.1] text-ink">
          {COLLAGE.meeting}
        </span>

        <span className="flex flex-wrap items-center gap-2.5 mt-auto">
          <AvatarStack
            people={[PEOPLE.vikash, PEOPLE.kumud, PEOPLE.supriya, PEOPLE.anitya]}
            size={30}
          />
          <span className="text-xs text-muted">{COLLAGE.date}</span>
        </span>
      </div>

      {/* 02 · Read */}
      <div
        className="mp-rv mp-lift min-w-0 rounded-[28px] bg-white p-[18px] flex flex-col gap-2.5 shadow-tile"
        style={d(400)}
      >
        <span className={`${STEP_PILL_BASE} bg-ground text-ink-2`}>02 · Read</span>
        <span className="text-[13px] text-muted">{COLLAGE.readCaption}</span>

        <div className="relative flex flex-col gap-1.5">
          <span
            className="mp-scanline absolute -left-1 -right-1 top-0 h-0.5 rounded bg-violet opacity-0 z-[2] shadow-[0_0_12px_rgb(91_63_217/0.6)]"
            aria-hidden="true"
          />
          {COLLAGE.lines.map((line) => {
            const cfg =
              line.n === 'L14'
                ? LINE_CONFIG.lime
                : line.n === 'L15'
                  ? LINE_CONFIG.lavender15
                  : line.n === 'L16'
                    ? LINE_CONFIG.lavender16
                    : LINE_CONFIG.plain;
            return (
              <div
                key={line.n}
                className={`flex gap-2 rounded-xl px-2.5 py-2 text-xs leading-[1.4] ${cfg.row}`}
                style={cfg.markHex ? mark(cfg.markHex, cfg.delay) : undefined}
              >
                <span className={`font-mono text-[10px] pt-px shrink-0 ${cfg.num}`}>
                  {line.n}
                </span>
                <span className="min-w-0">{line.text}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 03 · Find */}
      <div
        className="mp-rv mp-lift min-w-0 rounded-[28px] bg-violet text-white p-[18px] flex flex-col gap-3 shadow-violet"
        style={d(500)}
      >
        <span className={`${STEP_PILL_BASE} bg-white/[0.16] border border-white/30 text-white`}>
          03 · Find
        </span>

        <span
          className="mp-pop text-[30px] font-medium tracking-[-0.04em] leading-none"
          style={d(1850)}
        >
          {COLLAGE.foundTitle}
        </span>

        <div className="mp-stagger-slide flex flex-col gap-1.5" style={sd(1950, 80)}>
          {COLLAGE.found.map((item) => (
            <div
              key={`${item.type}-${item.line}`}
              className="flex items-center gap-2 rounded-xl bg-white/10 px-2.5 py-2 text-xs min-w-0"
            >
              <span
                className={`text-[9px] font-bold uppercase tracking-[0.04em] leading-none rounded-md px-1.5 py-[3px] shrink-0 ${
                  item.type === 'Decision' ? 'bg-white text-ink' : 'bg-lime text-lime-ink'
                }`}
              >
                {item.type}
              </span>
              <span className="flex-1 min-w-0 truncate">{item.text}</span>
              <span className="font-mono text-[10px] text-violet-mist shrink-0">{item.line}</span>
            </div>
          ))}
        </div>

        <span className="mp-rv text-xs text-violet-mist" style={d(2350)}>
          {COLLAGE.foundFooter}
        </span>
      </div>

      {/* 04 · Approve */}
      <div
        className="mp-rv mp-lift min-w-0 rounded-[28px] bg-lime-soft p-[18px] flex flex-col gap-3"
        style={d(600)}
      >
        <span className={`${STEP_PILL_BASE} bg-white text-lime-ink`}>04 · Approve</span>

        <div
          className="mp-rv rounded-[18px] bg-white p-3.5 flex flex-col gap-2.5 shadow-[0_16px_30px_-20px_rgb(47_66_0/0.4)]"
          style={d(2550)}
        >
          <span className="flex items-center gap-2">
            <span
              className="mp-pop w-5 h-5 rounded-md bg-violet inline-flex items-center justify-center shrink-0 text-white"
              style={d(2850)}
              aria-hidden="true"
            >
              <Check size={12} strokeWidth={3.2} className="mp-draw" style={d(3000)} />
            </span>
            <span className="text-[13px] font-semibold leading-[1.3] text-ink min-w-0">
              {COLLAGE.task.title}
            </span>
          </span>

          <span className="flex items-center gap-1.5 flex-wrap">
            <Avatar person={PEOPLE.vikash} size={22} />
            <span className="text-xs font-medium text-ink">{COLLAGE.task.owner}</span>
            <span className="text-[10px] font-bold leading-none bg-peach text-peach-ink rounded-full px-[7px] py-[3px]">
              {COLLAGE.task.due}
            </span>
          </span>

          <span className="font-mono text-[10px] text-muted">{COLLAGE.task.source}</span>
        </div>

        <span
          className="mp-rv text-[13px] font-semibold text-lime-ink flex items-center gap-1.5"
          style={d(3150)}
        >
          <Check size={14} strokeWidth={2.8} />
          <span>{COLLAGE.taskStatus}</span>
        </span>

        <span
          className="mp-pop mt-auto self-start bg-ink text-white text-xs font-semibold leading-none rounded-full px-4 py-[9px] max-w-full"
          style={d(3350)}
        >
          {COLLAGE.moreToReview}
        </span>
      </div>
    </div>
  );
}

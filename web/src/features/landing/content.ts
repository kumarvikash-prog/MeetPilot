export const ROUTES = {
  signup: '/register',
  invite: '/register?mode=invite',
  login: '/login',
  github: '#', // TODO: replace with repo URL
} as const;

export const NAV_LINKS = [
  { label: 'How it works', href: '#how' },
  { label: 'Features', href: '#features' },
  { label: 'Impact', href: '#impact' },
  { label: 'Why trust it', href: '#trust' },
] as const;

export const HERO = {
  badge: 'New',
  announcement: 'Ask Meetings, with a source for every answer',
  titleStart: 'From what was said to what ',
  titleEm: 'gets done.',
  lead: 'MeetPilot reads your meeting transcript, pulls out the decisions and action items, and lets you approve them into tasks for your team. Weeks later, ask what was agreed and get the exact line it came from.',
  primaryCta: 'Create your team',
  secondaryCta: 'I have an invite link',
  outputsLabel: ['From every', 'meeting'],
  outputs: ['Summary', 'Decisions', 'Action items', 'Team tasks', 'Cited answers'],
} as const;

export type Person = {
  initials: string;
  name: string;
  fullName?: string;
  tone: 'peach' | 'lavender' | 'lime' | 'ink';
};
export const PEOPLE = {
  vikash: { initials: 'VK', name: 'Vikash', tone: 'peach' },
  kumud: { initials: 'KS', name: 'Kumud S', fullName: 'Kumud Sundari', tone: 'lavender' },
  supriya: { initials: 'SU', name: 'Supriya', tone: 'lime' },
  anitya: { initials: 'AN', name: 'Anitya', tone: 'ink' },
  laxmi: { initials: 'LA', name: 'Laxmi', tone: 'peach' },
} satisfies Record<string, Person>;

export const COLLAGE = {
  file: { name: 'sprint-review.txt', meta: '64 lines · 4 speakers' },
  meeting: 'Sprint review',
  date: 'Fri 11 Dec',
  readCaption: 'Every line keeps its number',
  lines: [
    { n: 'L13', text: 'API work is the only blocker.', tone: 'plain' },
    { n: 'L14', text: 'Release ships Friday the 18th.', tone: 'lime' },
    { n: 'L15', text: 'I’ll finish the checklist by Tue.', tone: 'lavender' },
    { n: 'L16', text: 'I’ll verify billing by Wed.', tone: 'lavender' },
  ],
  foundTitle: '4 items found',
  found: [
    { type: 'Decision', text: 'Ships 18 Dec', line: 'L14' },
    { type: 'Action', text: 'Vikash · checklist', line: 'L15' },
    { type: 'Action', text: 'Kumud · verify', line: 'L16' },
    { type: 'Decision', text: 'Reports → Jan', line: 'L17' },
  ],
  foundFooter: 'Each one checked against its line',
  task: {
    title: 'Finish release checklist',
    owner: 'Vikash',
    due: 'Due Tue 15',
    source: 'From Sprint review · L15',
  },
  taskStatus: 'Now a team task',
  moreToReview: '1 more to review',
} as const;

export const PROBLEM = {
  titleStart: 'Meetings rarely fail in the room. They fail in ',
  titleEm: 'the week after.',
  lead: 'The conversation goes fine. What gets lost is everything that was supposed to happen next.',
  cards: [
    {
      title: 'The decision lives in one person’s notes',
      body: 'Everyone leaves with a slightly different version of what was agreed.',
    },
    {
      title: 'The action item has no owner',
      body: 'It was said out loud, everyone nodded, and nobody wrote it down.',
    },
    {
      title: 'Settled questions get argued again',
      body: 'Nobody can find where it was settled, so the team starts over.',
    },
  ],
} as const;

export const STEPS = [
  { n: 1, num: '01', title: 'Upload', body: 'Drop in a TXT or PDF transcript from any meeting tool.' },
  {
    n: 2,
    num: '02',
    title: 'Analyse',
    body: 'MeetPilot drafts a summary, the decisions and the proposed action items, then checks them against the transcript before you see them.',
  },
  {
    n: 3,
    num: '03',
    title: 'Review',
    body: 'Approve, edit or dismiss each item. Approved actions become tasks with an owner and a due date.',
  },
  {
    n: 4,
    num: '04',
    title: 'Ask',
    body: 'Ask about any past meeting in plain language. Every answer links to the lines it came from.',
  },
] as const;

export const HOW = {
  tags: ['How it works', '4 steps'],
  titleStart: 'From transcript to ',
  titleEm: 'what’s next.',
  lead: 'Four steps, and a person signs off on the one that matters. Pick a step to see what it looks like.',
  reviewNote: 'Nothing becomes a task until a person approves it.',
  approvedNote: 'Task created · assigned to Anitya',
} as const;

export const FEATURES = {
  titleStart: 'Review, tasks and answers, ',
  titleEm: 'in one place.',
  lead: 'Everything MeetPilot finds stays linked to the meeting it came from, so your team can always check the source.',
  review: {
    title: 'You decide what becomes work',
    body: 'MeetPilot proposes. People approve. Nothing lands on anyone’s list until someone says yes.',
  },
  ask: {
    title: 'Ask what was decided',
    body: 'Plain-language questions across every meeting. Each answer cites the lines it came from.',
  },
  progress: {
    tag: 'Honest progress',
    body: 'A meeting only says Ready once it’s analysed and searchable. If a step fails, you see which one.',
    steps: ['Uploaded', 'Analysed & checked', 'Searchable'],
    failTitle: 'Search setup failed',
    failBody: 'Summary and action items are ready, but this meeting won’t appear in Ask Meetings yet.',
    failAction: 'Retry search setup',
  },
  tasks: {
    titleStart: 'Said in the meeting. ',
    titleEm: 'Tracked after it.',
    body: 'When you approve an action item, it becomes a task on your team’s shared list, with an owner, a due date and a link back to the exact line someone said it.',
    quote: '“I can finish the QA checklist by Tuesday if someone verifies billing.”',
    approveLabel: 'You approve it',
    taskTitle: 'Finish the release QA checklist',
  },
} as const;

export const IMPACT = {
  tags: ['Impact', 'Before → after'],
  titleStart: 'What changes when every meeting ',
  titleEm: 'leaves a trail.',
  lead: 'Four things that used to slip through the cracks after a meeting, and what your team gets instead.',
  cards: [
    { before: 'Notes sit in one person’s doc', title: 'A summary', titleGrey: 'the whole team can read' },
    { before: 'Said out loud, then forgotten', title: 'Every action', titleGrey: 'gets an owner and a date' },
    { before: 'Scrolling old transcripts', title: 'One question', titleGrey: 'answered from every meeting' },
    { before: '“I thought we agreed…”', title: 'The exact line', titleGrey: 'where it was decided' },
  ],
} as const;

export const TRUST = {
  titleStart: 'Built to be checked, ',
  titleEm: 'not just trusted.',
  lead: 'AI that summarises your meetings should show its working. MeetPilot does, every time.',
  cells: [
    {
      key: 'verified',
      title: 'Verified',
      titleGrey: 'before you see it',
      body: 'Every item is checked against the transcript. If a draft gets a detail wrong, it’s fixed before it reaches your review queue.',
    },
    {
      key: 'cited',
      title: 'Cited',
      titleGrey: 'by default',
      body: 'Every answer points to the meeting and the line it came from.',
    },
    {
      key: 'traces',
      title: 'Every task',
      titleGrey: 'traces back',
      body: 'Open any task to see who said it and when.',
    },
    {
      key: 'private',
      title: 'Private',
      titleGrey: 'to your team',
      body: 'Each team’s meetings, tasks and answers are fully separate.',
    },
    {
      key: 'files',
      title: 'Any transcript,',
      titleGrey: 'TXT or PDF',
      body: 'Export from the meeting tool you already use and drop it in.',
    },
  ],
} as const;

export const CTA = {
  titleStart: 'Your next meeting is already ',
  titleEm: 'on the calendar.',
  lead: 'Make it the first one where nothing gets lost afterwards.',
  note: 'Sign up with email · Invite teammates with a link',
} as const;

export const FOOTER = {
  copyright: '© 2026',
} as const;

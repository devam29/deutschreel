import type { MissionStep, MissionSummary } from './types';

/*
 * Friday's one-liners under each card. Static text chosen by simple rules
 * (no AI until step 5). Friendly, short, a little teasing.
 */

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

const DIE_SUFFIXES = ['ung', 'heit', 'keit', 'schaft', 'ion', 'tät', 'ik', 'ei'];
const DAS_SUFFIXES = ['chen', 'lein', 'ment', 'um'];

function suffixTip(word: string, article: string | null): string | null {
  const w = word.toLowerCase();
  if (article === 'die') {
    const s = DIE_SUFFIXES.find((x) => w.endsWith(x) && w.length > x.length + 2);
    if (s) return `Every -${s} word is die. Free point, take it.`;
  }
  if (article === 'das') {
    const s = DAS_SUFFIXES.find((x) => w.endsWith(x) && w.length > x.length + 2);
    if (s) return s === 'chen' || s === 'lein'
      ? `-${s} makes everything das. Even das Mädchen. Don't ask me why.`
      : `Words ending in -${s} are das. One rule, many points.`;
  }
  if (article === 'der' && /(ismus|ling|ig|or)$/.test(w)) {
    return 'Endings like -ismus, -ling, -or are der. Masculine and proud.';
  }
  return null;
}

const CATEGORY_TIPS: Record<string, string> = {
  'Cases & Articles': 'Dativ loves -m (dem). Akkusativ only touches der → den. That\'s it.',
  'Sentence Structure': 'Verb in seat #2. Always. Even on a Monday.',
  'Verbs & Tenses': 'Verbs are the engine. Get these right and the rest follows.',
  Prepositions: 'Prepositions boss the case around. Learn who the boss is.',
  'Adjectives & Style': 'Adjective endings look scary. They are mostly -e and -en.',
};

const REVIEW_LINES = [
  'You met this one before. Don\'t let it ghost you.',
  'Quick one. Your brain already has a folder for it.',
  'Old friend. Say it out loud, it helps.',
];

const NEW_LINES = [
  'New word. Say it once out loud, then decide.',
  'Picture where you\'d use this in Zürich. It sticks better.',
];

const REPEAT_LINES: Record<'new' | 'lapse' | 'extra', [string, string]> = {
  new: [
    'Same word, a few cards later. This is how it moves into long-term memory.',
    'Last check for this one today. Nail it and it graduates.',
  ],
  extra: [
    'This one likes to escape. One more quick look.',
    'This one likes to escape. One more quick look.',
  ],
  lapse: [
    'This one slipped. Second chance, right now.',
    'Again, to make it stick. Then I leave it alone for a while.',
  ],
};

const FAST_TRACK_LINE = 'Rusty, not a beginner. If you know it, tap "I know this".';

/** `mistakeCount` = how often this word/topic was already wrong (from the mistakes table). */
export function fridayLineForStep(step: MissionStep, index: number, mistakeCount = 0): string {
  switch (step.kind) {
    case 'review':
    case 'new': {
      const w = step.word;
      if (step.kind === 'review' && step.learn) return REPEAT_LINES[step.learn.origin][step.learn.stage - 1];
      // Typed and morning cards: never a line that names the word.
      if (step.kind === 'review' && step.mode === 'produce') return 'Your turn to produce it. Nouns come with their article.';
      if (step.kind === 'review' && step.sleep) return 'From last time. Did it survive the night?';
      if (mistakeCount >= 2) {
        return `${ordinal(mistakeCount + 1)} round with ${w.article ? `${w.article} ` : ''}${w.german}. I'm keeping score, Dev.`;
      }
      const tip = suffixTip(w.german, w.article);
      if (tip) return tip;
      if (step.kind === 'new' && step.canFastTrack && index % 3 === 0) return FAST_TRACK_LINE;
      const pool = step.kind === 'review' ? REVIEW_LINES : NEW_LINES;
      return pool[index % pool.length];
    }
    case 'sentence':
      return 'Your own sentence sticks better than any of mine. Keep it short.';
    case 'lesson':
      return mistakeCount >= 2
        ? 'This one has been tripping you up. Today we sort it out.'
        : 'New grammar. Two minutes of reading, then you try it. No skimming.';
    case 'exercise':
      if (mistakeCount >= 2) return `${ordinal(mistakeCount + 1)} time with ${step.topicTitle.split(/[(:]/)[0].trim()}. I believe in you. Mostly.`;
      if (step.drill.type === 'translate') return 'Your own words now. I read every letter, including the capitals.';
      if (step.drill.type === 'order') return 'Find the verb first. Everything else queues up around it.';
      return 'Read the whole sentence first. The answer hides at the end.';
    case 'grammar-intro':
      return mistakeCount >= 2
        ? `${ordinal(mistakeCount + 1)} time with this rule. Today we break the curse.`
        : (CATEGORY_TIPS[step.category] ?? 'One small rule. Two minutes. Let\'s go.');
    case 'grammar-drill':
      return mistakeCount >= 2
        ? `${ordinal(mistakeCount + 1)} time with ${step.topicTitle.split(/[(:]/)[0].trim()}. I believe in you. Mostly.`
        : 'Read the whole sentence first. The answer hides at the end.';
    case 'listen':
      return 'Listen twice if you need. The tram announcer won\'t wait, but I will.';
  }
}

export function fridayLineForFinish(
  s: Pick<MissionSummary, 'streakAfter' | 'wordsLearned' | 'streakChange'> & { relearned?: number }
): string {
  if (s.streakChange === 'reset' || s.streakChange === 'first') {
    return `Day 1 of a new streak. ${s.wordsLearned} new words in the bag. Same time tomorrow?`;
  }
  if (s.streakChange === 'shield-saved') return 'A shield saved your streak. Don\'t make me use another one.';
  if (s.relearned && s.relearned >= 3) return `${s.relearned} old words slipped and we caught them all. That's the real work.`;
  if (s.streakAfter >= 7) return `${s.streakAfter} days in a row. Okay, I'm actually impressed.`;
  return `${s.wordsLearned} new words today. Your landlord will never see it coming.`;
}

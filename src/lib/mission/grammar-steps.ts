import { pickDrill, reviewPlan, type DrillHistory, type TopicState } from '@/lib/grammar/srs';
import { lessonOf, type Drill, type Topic } from '@/lib/grammar/types';
import type { MissionSize } from './size';
import type { MissionStep } from './types';

/*
 * The grammar part of a mission (pure, tested):
 *   lesson card + its first drills   early, while Dev is fresh
 *   review drills                    spread between the word cards
 */

/** Drills of a new topic when there is nothing to review yet. */
const EXTRA_INTRO = 4;
/** The lesson comes after this share of the word cards. */
const LESSON_AT = 0.25;

export interface GrammarInput {
  topics: Topic[];
  states: Map<string, TopicState>;
  lesson: Topic | null;
  size: MissionSize;
  today: string;
  history: DrillHistory;
  words: Set<string>;
}

export function grammarSteps(g: GrammarInput): { lesson: MissionStep[]; review: MissionStep[] } {
  const taken: Drill[] = [];
  const exercise = (topic: Topic, purpose: 'intro' | 'review', mastery: number): MissionStep[] => {
    const drill = pickDrill(topic, {
      mastery,
      history: g.history,
      words: g.words,
      taken,
      seed: g.today,
      // One translation a day is enough (each may need Friday), and none right after a lesson.
      maxTranslate: purpose === 'intro' ? 0 : 1,
    });
    if (!drill) return [];
    taken.push(drill);
    return [{ kind: 'exercise', topicId: topic.id, topicTitle: topic.title, drill, purpose }];
  };

  const plan = reviewPlan(g.topics, g.states, g.size.reviewDrills, g.today, g.lesson ? [g.lesson.id] : []);
  const lesson: MissionStep[] = [];
  if (g.lesson) {
    const t = g.lesson;
    lesson.push({ kind: 'lesson', topicId: t.id, title: t.title, level: t.level, lesson: lessonOf(t) });
    const intro = g.size.introDrills + (plan.length === 0 ? EXTRA_INTRO : 0);
    // New topic: start with the easy drills.
    for (let i = 0; i < intro; i++) lesson.push(...exercise(t, 'intro', 0));
  }
  const review = plan.flatMap((t) => exercise(t, 'review', g.states.get(t.id)?.mastery ?? 0));
  return { lesson, review };
}

/** Puts the lesson early and spreads the review drills evenly through the word cards. */
export function weaveGrammar(words: MissionStep[], lesson: MissionStep[], review: MissionStep[]): MissionStep[] {
  const lessonAt = Math.floor(words.length * LESSON_AT);
  const drillAt = review.map((_, k) => Math.floor(((k + 1) * words.length) / (review.length + 1)));
  const out: MissionStep[] = [];
  for (let i = 0; i <= words.length; i++) {
    if (i === lessonAt) out.push(...lesson);
    review.forEach((step, k) => {
      if (drillAt[k] === i) out.push(step);
    });
    if (i < words.length) out.push(words[i]);
  }
  return out;
}

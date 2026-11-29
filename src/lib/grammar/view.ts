import type { DbClient } from '@/db/client';
import type { Transport } from '@/lib/ai/gateway';
import { addXp } from '@/lib/review';
import { learningDate } from '@/lib/zurich-date';
import { grammar } from './content';
import { done, emptyState, introduced, nextLessonTopic, pickDrill, statusOf, type TopicState } from './srs';
import { drillHistory, gradeDrill, loadStates, studiedWords, userLevel } from './store';
import { clientDrill, lessonOf, type ClientDrill, type DrillResponse, type Topic } from './types';
import type { GrammarOverview, PracticeResult, TopicPage, TopicRow } from './view-types';

/* What the Grammar screens (Practice and Path) show and do. */

export const PRACTICE_XP = 5;

function row(t: Topic, s: TopicState | undefined, today: string): TopicRow {
  const state = s ?? emptyState(t.id);
  return {
    id: t.id,
    order: t.order,
    level: t.level,
    title: t.title,
    mastery: Math.round(state.mastery),
    status: statusOf(state),
    introduced: introduced(state),
    // "rusty" stays visible only until it is solid again
    rusty: state.rusty && state.mastery < 60,
    due: state.dueOn !== null && state.dueOn <= today,
    answers: state.answers,
  };
}

export async function grammarOverview(db: DbClient, now: Date = new Date()): Promise<GrammarOverview> {
  const today = learningDate(now);
  const topics = grammar().topics;
  const states = await loadStates(db);
  const level = await userLevel(db);
  const taughtToday = topics.find((t) => states.get(t.id)?.taughtOn === today);
  return {
    level,
    topics: topics.map((t) => row(t, states.get(t.id), today)),
    hereId: (taughtToday ?? nextLessonTopic(topics, states, level))?.id ?? null,
  };
}

export async function topicPage(db: DbClient, id: string, now: Date = new Date()): Promise<TopicPage | null> {
  const { byId } = grammar();
  const t = byId.get(id);
  if (!t) return null;
  const states = await loadStates(db);
  return {
    topic: {
      ...row(t, states.get(id), learningDate(now)),
      lesson: lessonOf(t),
      drillCount: t.drills.length,
      requires: t.requires.map((r) => ({ id: r, title: byId.get(r)?.title ?? r, done: Boolean(done(states.get(r))) })),
    },
  };
}

/** The next drill for endless practice. `seen` = drills already shown in this run, oldest first. */
export async function practiceDrill(db: DbClient, topicId: string, seen: string[], now: Date = new Date()): Promise<ClientDrill | null> {
  const topic = grammar().byId.get(topicId);
  if (!topic) return null;
  // Nothing repeats until all have been shown; a new round only avoids the one just seen.
  const inRound = seen.length % topic.drills.length;
  const skip = new Set(inRound ? seen.slice(-inRound) : seen.slice(-1));
  const drill = pickDrill(topic, {
    mastery: (await loadStates(db)).get(topicId)?.mastery ?? 0,
    history: await drillHistory(db, now),
    words: await studiedWords(db),
    taken: topic.drills.filter((d) => skip.has(d.id)),
    seed: `${now.getTime()}`,
  });
  return drill ? clientDrill(drill) : null;
}

export async function practiceAnswer(
  db: DbClient,
  drillId: string,
  response: DrillResponse,
  now: Date = new Date(),
  transport?: Transport
): Promise<PracticeResult | null> {
  const { drills, byId } = grammar();
  const drill = drills.get(drillId);
  const topic = drill && byId.get(drill.topicId);
  if (!drill || !topic) return null;
  const { feedback, mastery } = await gradeDrill(db, drill, topic, response, 'practice', now, transport);
  const xp = feedback.correct ? PRACTICE_XP : 0;
  if (xp) await addXp(db, xp);
  return { feedback, mastery: Math.round(mastery), xp };
}

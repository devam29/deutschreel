import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAnswer, expectedText, words } from '../src/lib/grammar/check';
import { DRILLS_PER_TOPIC, parseDrill, readTopics, validateTopic } from '../src/lib/grammar/content';

const drill = (line: string) => parseDrill('t', line);
const typed = (line: string, text: string) => checkAnswer(drill(line), { text });

const GAP = 'gap | 1 | Ich nehme ___ Zug. (der) | I take the train. | den | Object: den.';
const SENTENCE = 'transform | 2 | Er kommt. → Past | He came. | Er kam zu spät.; Er kam spät. | kam.';
const TRANSLATE = 'translate | 2 | I take the train. | - | Ich nehme den Zug.; Ich fahre mit dem Zug. | den Zug.';

test('umlauts: ae, oe, ue and ss are accepted, with a gentle note', () => {
  const r = typed('gap | 1 | ___ Sie mir helfen? | Could you help me? | Könnten | könnten.', 'Koennten');
  assert.equal(r.correct, true);
  assert.match(r.note, /Könnten/);
  const ss = typed('transform | 1 | x → y | He is called Tom. | Er heißt Tom. | heißt.', 'Er heisst Tom');
  assert.equal(ss.correct, true);
  assert.match(ss.note, /heißt/);
  assert.equal(typed(SENTENCE, 'Er kam zu spät').note, '', 'real German letters get no note');
  assert.equal(typed(SENTENCE, 'Er kam zu spat').correct, false, 'dropping the dots is not the same as ae');
});

test('noun capitals must be right', () => {
  const r = typed(SENTENCE.replace('Er kam zu spät.; Er kam spät.', 'Ich nehme den Zug.'), 'Ich nehme den zug');
  assert.equal(r.correct, false);
  assert.match(r.note, /capital letters: Zug/);
  const t = typed(TRANSLATE, 'Ich nehme den zug.');
  assert.equal(t.correct, false);
  assert.equal(t.needsJudge, undefined, 'a capital mistake is certain: no judge needed');
});

test('a missing capital at the start of a sentence is forgiven with a note', () => {
  const r = typed(TRANSLATE, 'ich nehme den Zug');
  assert.equal(r.correct, true);
  assert.match(r.note, /capital letter/);
});

test('spaces and punctuation are forgiven', () => {
  for (const text of ['  Ich   nehme den Zug  ', 'Ich nehme den Zug!', '„Ich nehme den Zug.“']) {
    assert.deepEqual([typed(TRANSLATE, text).correct, typed(TRANSLATE, text).note], [true, ''], text);
  }
});

test('case endings and word order are never forgiven', () => {
  assert.equal(typed(GAP, 'der').correct, false);
  assert.equal(typed(GAP, 'dem').correct, false);
  assert.equal(typed(TRANSLATE, 'Ich nehme der Zug').correct, false);
  assert.match(typed(TRANSLATE, 'Ich den Zug nehme').note, /order/);
  assert.equal(typed(GAP, '   ').correct, false);
});

test('every listed answer is accepted and the matching one is shown', () => {
  assert.equal(typed(SENTENCE, 'Er kam spät.').correct, true);
  const r = typed(TRANSLATE, 'Ich fahre mit dem Zug');
  assert.deepEqual([r.correct, r.expected], [true, 'Ich fahre mit dem Zug.']);
});

test('a gap accepts the missing word or the whole sentence', () => {
  assert.equal(typed(GAP, 'den').correct, true);
  assert.equal(typed(GAP, 'Ich nehme den Zug.').correct, true);
  assert.equal(typed(GAP, 'ich nehme den Zug').correct, true);
  assert.equal(typed(GAP, 'Ich nehme der Zug.').correct, false);
  assert.equal(expectedText(drill(GAP)), 'Ich nehme den Zug.');
});

test('a sentence to complete accepts the whole sentence or just the missing part', () => {
  const there = 'transform | 2 | Die Studenten sind neu. → "Es gibt … Studenten." | There are new students. | Es gibt neue Studenten. | -e.';
  assert.equal(typed(there, 'neue').correct, true);
  assert.equal(typed(there, 'Neue').correct, true, 'the phone capitalised it');
  assert.equal(typed(there, 'Es gibt neue Studenten').correct, true);
  assert.equal(typed(there, 'neuen').correct, false);
  assert.equal(typed(there, 'neuen').expected, 'Es gibt neue Studenten.');
  const plan = 'transform | 2 | Ich lerne. → "Ich plane, …" | I plan to learn German. | Ich plane, Deutsch zu lernen. | zu.';
  assert.equal(typed(plan, 'Deutsch zu lernen').correct, true);
  assert.equal(typed(plan, 'zu lernen Deutsch').correct, false);
  const noFrame = 'transform | 2 | Er kommt. → Past | He came. | Er kam. | kam.';
  assert.equal(typed(noFrame, 'kam').correct, false);
});

test('writing two sentences instead of one with a comma is fine', () => {
  const d = 'transform | 2 | x → deshalb | So I sleep. | Ich bin müde, deshalb schlafe ich. | deshalb.';
  assert.equal(typed(d, 'Ich bin müde. Deshalb schlafe ich.').correct, true);
  assert.equal(typed(d, 'ich bin müde. deshalb schlafe ich').correct, true);
  assert.equal(typed(d, 'Ich bin Müde. Deshalb schlafe ich.').correct, false);
  assert.equal(typed(d, 'Ich bin müde. Deshalb ich schlafe.').correct, false);
});

test('only an unmatched translation goes to the judge', () => {
  assert.equal(typed(TRANSLATE, 'Ich nehme die Bahn').needsJudge, true);
  assert.equal(typed(SENTENCE, 'Er ist gekommen').needsJudge, undefined);
  assert.equal(typed(TRANSLATE, '').needsJudge, undefined);
});

test('word order tiles: only the order counts', () => {
  const o = drill('order | 1 | du / Kommst / heute / ? | Are you coming today? | Kommst du heute? | Verb first.');
  assert.equal(checkAnswer(o, { text: 'kommst du heute ?' }).correct, true);
  assert.equal(checkAnswer(o, { text: 'du Kommst heute' }).correct, false);
});

test('multiple choice is judged by the chosen option', () => {
  const m = drill('mc | 1 | ___ du Hunger? | Are you hungry? | Bist; *Hast; Was | haben.');
  assert.equal(checkAnswer(m, { choice: 1 }).correct, true);
  assert.deepEqual(checkAnswer(m, { choice: 0 }), { correct: false, note: '', expected: 'Hast' });
  assert.equal(checkAnswer(m, {}).correct, false);
});

/** The 28 Grammar Lab topics the old progress and mistakes refer to. */
const OLD_IDS = [
  'g-a11-articles-gender', 'g-a11-irregular-verbs', 'g-a11-negation', 'g-a11-pronouns-sein-haben', 'g-a11-regular-verbs',
  'g-a11-separable-verbs', 'g-a11-v2-wfragen', 'g-a12-akkusativ', 'g-a12-dativ', 'g-a12-imperativ', 'g-a12-modal-verbs',
  'g-a12-perfekt', 'g-a12-possessive', 'g-a12-prepositions', 'g-a21-comparative', 'g-a21-nebensaetze', 'g-a21-praeteritum',
  'g-a21-reflexive', 'g-a21-wechselpraepositionen', 'g-a22-adjective-endings', 'g-a22-als-wenn', 'g-a22-connectors',
  'g-a22-konjunktiv2', 'g-b1-genitiv', 'g-b1-passiv', 'g-b1-relativsaetze', 'g-b1-twopart', 'g-b1-zu-infinitiv',
];

test('the curriculum is complete and valid', () => {
  const topics = readTopics();
  assert.ok(topics.length >= 40, `${topics.length} topics`);
  const earlier = new Set<string>();
  for (const [i, t] of topics.entries()) {
    assert.equal(t.order, i + 1, `${t.id}: file numbers run without gaps`);
    assert.deepEqual(validateTopic(t, earlier), [], t.id);
    assert.equal(t.drills.length, DRILLS_PER_TOPIC);
    earlier.add(t.id);
  }
  assert.equal(earlier.size, topics.length, 'topic ids are unique');
  const ids = topics.flatMap((t) => t.drills.map((d) => d.id));
  assert.equal(new Set(ids).size, ids.length, 'drill ids are unique');
});

test('every old Grammar Lab topic maps to exactly one new topic', () => {
  const mapped = readTopics().flatMap((t) => t.oldIds);
  assert.deepEqual([...mapped].sort(), [...OLD_IDS].sort());
});

test('every accepted answer of every drill passes the checker', () => {
  for (const t of readTopics()) {
    for (const d of t.drills) {
      if (d.type === 'mc') {
        assert.equal(checkAnswer(d, { choice: d.correct }).correct, true, d.id);
        continue;
      }
      for (const a of d.answers) {
        assert.equal(checkAnswer(d, { text: a }).correct, true, `${t.id}: "${a}"`);
        assert.ok(words(a).length > 0);
      }
    }
  }
});

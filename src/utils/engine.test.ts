import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkSentenceLego,
  computeStoryCoverage,
  computeSyllabusStats,
  countJournalSentences,
  evaluateMemoryCheck,
  filterFeedCards,
  normalizeGermanToken,
} from './engine';
import type { ReelCard, TopicNode } from '../types';

const sampleCards: ReelCard[] = [
  {
    id: 'c1',
    kind: 'sentence-lego',
    level: 'A1.1',
    topicId: 't-a11',
    topicTitle: 'Greetings',
    title: 'Intro Lego',
    source: 'starter',
    durationSec: 20,
    vocabulary: [{ de: 'Name', hindi: 'नाम', hinglish: 'naam', en: 'name' }],
    audioText: 'Mein Name ist Priya.',
    lowBatteryTakeaway: 'Name = नाम',
    promptEnglish: 'My name is Priya.',
    promptHindi: 'मेरा नाम प्रिया है।',
    targetTiles: ['Mein', 'Name', 'ist', 'Priya.'],
    scrambledTiles: ['ist', 'Mein', 'Priya.', 'Name'],
    grammarNudge: 'Verb stays in position 2.',
  },
  {
    id: 'c2',
    kind: 'listen-feel',
    level: 'A1.1',
    topicId: 't-a11',
    topicTitle: 'Greetings',
    title: 'Café Hello',
    source: 'starter',
    durationSec: 20,
    vocabulary: [{ de: 'Kaffee', hindi: 'कॉफ़ी', hinglish: 'coffee', en: 'coffee' }],
    audioText: 'Einen Kaffee, bitte.',
    lowBatteryTakeaway: 'Kaffee bitte = एक कॉफ़ी प्लीज़',
    sceneLabel: 'Café',
    lines: [
      { speaker: 'A', de: 'Einen Kaffee, bitte.', en: 'One coffee, please.', hindi: 'एक कॉफ़ी, कृपया।' },
    ],
    culturalTip: 'Always add bitte.',
  },
  {
    id: 'c3',
    kind: 'hindi-bridge',
    level: 'A1.1',
    topicId: 't-a11',
    topicTitle: 'Greetings',
    title: 'Bruder Bridge',
    source: 'starter',
    durationSec: 15,
    vocabulary: [{ de: 'Bruder', hindi: 'भ्राता', hinglish: 'bhraata', en: 'brother' }],
    audioText: 'Das ist mein Bruder.',
    lowBatteryTakeaway: 'Bruder = भ्राता',
    germanTerm: 'der Bruder',
    hindiAnchor: 'भ्राता',
    hinglishAnchor: 'Bhraata / Bhai',
    englishMeaning: 'brother',
    bridgeExplanation: 'Indo-European sibling root.',
    exampleGerman: 'Das ist mein Bruder.',
    exampleHindi: 'यह मेरा भाई है।',
    exampleEnglish: 'This is my brother.',
    bridgeType: 'cognate',
  },
  {
    id: 'c4',
    kind: 'ear-check',
    level: 'A1.2',
    topicId: 't-a12',
    topicTitle: 'Commute',
    title: 'Train Check',
    source: 'pdf',
    pdfTitle: 'Goethe A1.2.pdf',
    durationSec: 20,
    vocabulary: [{ de: 'Zug', hindi: 'ट्रेन', hinglish: 'train', en: 'train' }],
    audioText: 'Der Zug kommt um acht.',
    lowBatteryTakeaway: 'Der Zug = ट्रेन',
    spokenGerman: 'Der Zug kommt um acht.',
    transcriptHint: 'Zug + acht',
    options: [
      { id: 'o1', en: 'The train arrives at eight.', hindi: 'ट्रेन आठ बजे आती है।', isCorrect: true },
      { id: 'o2', en: 'The bus leaves at nine.', hindi: 'बस नौ बजे जाती है।', isCorrect: false },
    ],
    hindiEcho: 'ट्रेन आठ बजे आती है।',
  },
];

const sampleTopics: TopicNode[] = [
  {
    id: 't-a11',
    level: 'A1.1',
    title: 'Greetings',
    hindiSubtitle: 'अभिवादन',
    summary: 'Basics',
    targetWords: 30,
    targetSentences: 10,
    starterExamples: [],
    memoryCheck: [],
  },
  {
    id: 't-a12',
    level: 'A1.2',
    title: 'Commute',
    hindiSubtitle: 'सफ़र',
    summary: 'Trains',
    targetWords: 40,
    targetSentences: 12,
    starterExamples: [],
    memoryCheck: [],
  },
];

test('evaluateMemoryCheck fast-tracks only on 3/3 perfect answers', () => {
  const pass = evaluateMemoryCheck([true, true, true]);
  assert.equal(pass.passed, true);
  assert.equal(pass.score, 3);
  assert.equal(pass.action, 'fast-track');

  const fail = evaluateMemoryCheck([true, false, true]);
  assert.equal(fail.passed, false);
  assert.equal(fail.score, 2);
  assert.equal(fail.action, 'teach-from-scratch');
});

test('normalizeGermanToken strips punctuation but keeps umlauts and ß', () => {
  assert.equal(normalizeGermanToken('„Straße!“'), 'Straße');
  assert.equal(normalizeGermanToken('möchte,'), 'möchte');
  assert.equal(normalizeGermanToken('(Übung?)'), 'Übung');
});

test('checkSentenceLego verifies exact German word tile order', () => {
  assert.equal(
    checkSentenceLego(['Mein', 'Name', 'ist', 'Priya.'], ['Mein', 'Name', 'ist', 'Priya.']),
    true
  );
  assert.equal(
    checkSentenceLego(['Name', 'Mein', 'ist', 'Priya.'], ['Mein', 'Name', 'ist', 'Priya.']),
    false
  );
  assert.equal(
    checkSentenceLego(['Mein', 'Name'], ['Mein', 'Name', 'ist', 'Priya.']),
    false
  );
});

test('filterFeedCards filters by PDF source and reorders gently in Low-Battery mode', () => {
  const pdfOnly = filterFeedCards(sampleCards, {
    levelFilter: 'PDF',
    lowBatteryMode: false,
  });
  assert.equal(pdfOnly.length, 1);
  assert.equal(pdfOnly[0].id, 'c4');

  const lowBattery = filterFeedCards(sampleCards, {
    levelFilter: 'A1.1',
    lowBatteryMode: true,
  });
  assert.equal(lowBattery[0].kind, 'listen-feel');
  assert.equal(lowBattery[1].kind, 'hindi-bridge');
  assert.equal(lowBattery[2].kind, 'sentence-lego');
});

test('computeSyllabusStats unlocks A1.2 once 3 A1.1 cards are mastered or topic fast-tracked', () => {
  const initial = computeSyllabusStats(sampleCards, sampleTopics, {
    masteredCardIds: ['c1'],
    unlockedWords: ['Name'],
    fastTrackedTopicIds: [],
  });
  assert.deepEqual(initial.unlockedLevels, ['A1.1']);

  const cleared = computeSyllabusStats(sampleCards, sampleTopics, {
    masteredCardIds: ['c1', 'c2', 'c3'],
    unlockedWords: ['Name', 'Kaffee', 'Bruder'],
    fastTrackedTopicIds: [],
  });
  assert.equal(cleared.unlockedLevels.includes('A1.2'), true);
  assert.equal(cleared.byLevel['A1.1'].completionPct, 100);
});

test('computeStoryCoverage computes exact unlocked word coverage', () => {
  const cov = computeStoryCoverage(
    { requiredWords: ['Hallo', 'Kaffee', 'Bitte', 'Tschüss'] },
    ['hallo', 'kaffee!', 'bitte']
  );
  assert.equal(cov.unlockedCount, 3);
  assert.equal(cov.totalRequired, 4);
  assert.equal(cov.coveragePct, 75);
  assert.equal(cov.isReady, false);
  assert.deepEqual(cov.missingWords, ['Tschüss']);
});

test('countJournalSentences counts valid German sentences', () => {
  assert.equal(countJournalSentences(''), 0);
  assert.equal(countJournalSentences('Heute trinke ich Kaffee.'), 1);
  assert.equal(
    countJournalSentences('Heute trinke ich Kaffee. Danach arbeite ich im Büro!'),
    2
  );
});

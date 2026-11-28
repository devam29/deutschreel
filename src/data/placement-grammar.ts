/*
 * Grammar questions for the placement check: one quick multiple-choice per
 * topic, from A1 to B1. `topicId` links to the Grammar Lab topic, so a wrong
 * answer becomes a "weak topic" that grammar bites prefer later.
 */

export interface PlacementQuestion {
  id: string;
  level: 'A1.1' | 'A1.2' | 'A2.1' | 'A2.2' | 'B1';
  topicId: string;
  /** Short name for the result screen: "Dativ is rusty". */
  label: string;
  promptDe: string;
  promptEn: string;
  options: string[];
  correctIndex: number;
  explanationEn: string;
}

export const PLACEMENT_GRAMMAR: PlacementQuestion[] = [
  {
    id: 'pg-articles',
    level: 'A1.1',
    topicId: 'g-a11-articles-gender',
    label: 'articles',
    promptDe: '___ Zeitung liegt auf dem Tisch.',
    promptEn: 'The newspaper is lying on the table.',
    options: ['Der', 'Die', 'Das'],
    correctIndex: 1,
    explanationEn: 'Zeitung ends in -ung, and every -ung word is die.',
  },
  {
    id: 'pg-modal',
    level: 'A1.2',
    topicId: 'g-a12-modal-verbs',
    label: 'modal verbs',
    promptDe: 'Du ___ hier nicht rauchen.',
    promptEn: 'You are not allowed to smoke here.',
    options: ['darf', 'darfst', 'dürfen'],
    correctIndex: 1,
    explanationEn: 'du → darfst. Modal verbs still take the -st ending for du.',
  },
  {
    id: 'pg-akkusativ',
    level: 'A1.2',
    topicId: 'g-a12-akkusativ',
    label: 'Akkusativ',
    promptDe: 'Ich sehe ___ Zug am Gleis 7.',
    promptEn: 'I see the train on platform 7.',
    options: ['der', 'den', 'dem'],
    correctIndex: 1,
    explanationEn: 'sehen takes Akkusativ: der Zug → den Zug.',
  },
  {
    id: 'pg-dativ',
    level: 'A1.2',
    topicId: 'g-a12-dativ',
    label: 'Dativ',
    promptDe: 'Kannst du ___ Mann helfen?',
    promptEn: 'Can you help the man?',
    options: ['der', 'den', 'dem'],
    correctIndex: 2,
    explanationEn: 'helfen always takes Dativ: der Mann → dem Mann.',
  },
  {
    id: 'pg-perfekt',
    level: 'A1.2',
    topicId: 'g-a12-perfekt',
    label: 'Perfekt',
    promptDe: 'Gestern ___ ich mit dem Zug nach Bern gefahren.',
    promptEn: 'Yesterday I went to Bern by train.',
    options: ['habe', 'bin', 'war'],
    correctIndex: 1,
    explanationEn: 'Movement from A to B (fahren) uses sein: ich bin gefahren.',
  },
  {
    id: 'pg-weil',
    level: 'A2.1',
    topicId: 'g-a21-nebensaetze',
    label: 'weil/dass word order',
    promptDe: 'Ich bleibe heute zu Hause, weil ich ___.',
    promptEn: 'I am staying at home today because I am ill.',
    options: ['bin krank', 'krank bin', 'krank ich bin'],
    correctIndex: 1,
    explanationEn: 'weil sends the verb to the very end: … weil ich krank bin.',
  },
  {
    id: 'pg-adjective',
    level: 'A2.2',
    topicId: 'g-a22-adjective-endings',
    label: 'adjective endings',
    promptDe: 'Ich trinke jeden Morgen einen ___ Kaffee.',
    promptEn: 'I drink a hot coffee every morning.',
    options: ['heiß', 'heißer', 'heißen'],
    correctIndex: 2,
    explanationEn: 'Akkusativ masculine after einen: -en. einen heißen Kaffee.',
  },
  {
    id: 'pg-relative',
    level: 'B1',
    topicId: 'g-b1-relativsaetze',
    label: 'relative clauses',
    promptDe: 'Das ist die Kollegin, ___ ich gestern geholfen habe.',
    promptEn: 'That is the colleague I helped yesterday.',
    options: ['die', 'der', 'denen'],
    correctIndex: 1,
    explanationEn: 'helfen takes Dativ, and feminine Dativ is der: die Kollegin, der ich geholfen habe.',
  },
];

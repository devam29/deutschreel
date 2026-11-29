import { GRAMMAR_TOPICS_A1, type GrammarTopicFull } from './grammar-a1';
import { GRAMMAR_TOPICS_A2B1 } from './grammar-a2b1';

export type {
  GrammarCheatTable,
  GrammarDrillQuestion,
  GrammarExample,
  GrammarTopicFull,
} from './grammar-a1';

export const ALL_GRAMMAR_TOPICS: GrammarTopicFull[] = [
  ...GRAMMAR_TOPICS_A1,
  ...GRAMMAR_TOPICS_A2B1,
];

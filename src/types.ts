export type CefrLevel = 'A1.1' | 'A1.2' | 'A2.1' | 'A2.2' | 'B1' | 'A2.2/B1';

export type CardKind =
  | 'listen-feel'
  | 'hindi-bridge'
  | 'sentence-lego'
  | 'workplace-survival'
  | 'ear-check';

export type NavTab =
  | 'feed'
  | 'arcade'
  | 'grammar'
  | 'vault'
  | 'speak'
  | 'read'
  | 'write'
  | 'map';

export type AppTheme = 'editorial' | 'midnight' | 'alpine';

export type FeedBucket = 'active' | 'memory-unlock' | 'srs-review';

export type MemoryStatus = 'unseen' | 'learning' | 'fast_tracked' | 'mastered';

export interface WordGloss {
  de: string;
  hindi: string;
  hinglish: string;
  en: string;
  article?: 'der' | 'die' | 'das' | string;
}

export interface DialogueLine {
  speaker: string;
  de: string;
  en: string;
  hindi: string;
}

interface BaseReelCard {
  id: string;
  itemId?: number;
  unitId?: number;
  feedBucket?: FeedBucket;
  memoryStatus?: MemoryStatus;
  intervalDays?: number;
  mistakeCount?: number;
  kind: CardKind;
  level: CefrLevel;
  topicId: string;
  topicTitle: string;
  title: string;
  source: 'starter' | 'pdf';
  pdfTitle?: string;
  durationSec: number;
  vocabulary: WordGloss[];
  audioText: string;
  lowBatteryTakeaway: string;
}

export interface ListenFeelCard extends BaseReelCard {
  kind: 'listen-feel';
  sceneLabel: string;
  lines: DialogueLine[];
  culturalTip: string;
}

export interface HindiBridgeCard extends BaseReelCard {
  kind: 'hindi-bridge';
  germanTerm: string;
  hindiAnchor: string;
  hinglishAnchor: string;
  englishMeaning: string;
  bridgeExplanation: string;
  exampleGerman: string;
  exampleHindi: string;
  exampleEnglish: string;
  bridgeType: 'cognate' | 'word-order' | 'sound-twin';
}

export interface SentenceLegoCard extends BaseReelCard {
  kind: 'sentence-lego';
  promptEnglish: string;
  promptHindi: string;
  targetTiles: string[];
  scrambledTiles: string[];
  grammarNudge: string;
}

export interface WorkplaceSurvivalCard extends BaseReelCard {
  kind: 'workplace-survival';
  situation: string;
  formalSie: {
    de: string;
    hindi: string;
    hinglish: string;
    en: string;
    contextNote: string;
  };
  casualDu: {
    de: string;
    hindi: string;
    hinglish: string;
    en: string;
    contextNote: string;
  };
}

export interface EarCheckCard extends BaseReelCard {
  kind: 'ear-check';
  spokenGerman: string;
  transcriptHint: string;
  options: {
    id: string;
    en: string;
    hindi: string;
    isCorrect: boolean;
  }[];
  hindiEcho: string;
}

export type ReelCard =
  | ListenFeelCard
  | HindiBridgeCard
  | SentenceLegoCard
  | WorkplaceSurvivalCard
  | EarCheckCard;

export interface MemoryCheckQuestion {
  id: string;
  promptAudio: string;
  visualPrompt: string;
  hindiClue: string;
  options: {
    id: string;
    label: string;
    isCorrect: boolean;
  }[];
}

export interface TopicNode {
  id: string;
  dbUnitId?: number;
  level: CefrLevel;
  title: string;
  hindiSubtitle: string;
  summary: string;
  targetWords: number;
  targetSentences: number;
  starterExamples: {
    de: string;
    en: string;
    hindi: string;
  }[];
  memoryCheck: MemoryCheckQuestion[];
}

export interface DbUnitSummary {
  id: number;
  cefrLevel: 'A1.1' | 'A1.2' | 'A2.1' | 'A2.2' | 'B1';
  unitOrder: number;
  title: string;
  hindiSubtitle: string;
  summary: string;
  sourcePdf: string | null;
  unlocked: boolean;
  totalItems: number;
  masteredItems: number;
  fastTrackedItems: number;
  learningItems: number;
}

export interface DbGrammarPattern {
  id: number;
  unitId: number;
  patternName: string;
  simpleHindiRule: string;
  examples: {
    de: string;
    en: string;
    hindi: string;
    audio_script: string;
  }[];
}

export interface GradedStorySentence {
  de: string;
  en: string;
  hindi: string;
}

export interface GradedStory {
  id: string;
  title: string;
  germanTitle: string;
  level: CefrLevel;
  coverImage?: string;
  hindiIntro: string;
  readTimeLabel: string;
  sentences: GradedStorySentence[];
  glossary: WordGloss[];
  requiredWords: string[];
  newContextWords?: string[];
  isCustomAi?: boolean;
}

export interface RoleplayScenario {
  id: string;
  level: CefrLevel;
  title: string;
  setting: string;
  partnerName: string;
  partnerRole: string;
  register: 'Sie' | 'du';
  coverImage?: string;
  starterGerman: string;
  starterEnglish: string;
  starterHindi: string;
  rescuePrompts: string[];
}

export interface RoleplayMessage {
  id: string;
  role: 'partner' | 'user';
  text: string;
  englishMeaning?: string;
  hindiMeaning?: string;
  hinglishRescueTip?: string;
  gentleCorrection?: string;
  grammarRuleHindi?: string;
}

export interface SpeakingMistakeLog {
  id: number;
  scenario_title: string;
  cefr_level: string;
  user_utterance: string;
  natural_german: string;
  grammar_note_hindi: string;
  created_at: string;
}

export interface JournalPrompt {
  id: string;
  level: CefrLevel;
  title: string;
  promptEnglish: string;
  promptHindi: string;
  starterChips: string[];
}

export interface JournalEntry {
  id: string;
  createdAt: string;
  promptTitle: string;
  level: CefrLevel;
  myGerman: string;
  naturalGerman: string;
  workplaceB1German?: string;
  hindiExplanation: string;
  upgradedPhrases: {
    before: string;
    after: string;
    whyHindi: string;
  }[];
}

export interface ImportedPdfPack {
  id: string;
  fileName: string;
  level: CefrLevel;
  importedAt: string;
  cardCount: number;
  grammarCount?: number;
  pageCount?: number;
  summary: string;
}

export interface PersistentStatsPayload {
  dbMode: 'neon' | 'pglite';
  hasGeminiKey: boolean;
  /** Step 4: progress against the official Goethe lists (A2 = A1+A2 words, B1 = A1+A2+B1). */
  goal?: { a2: { total: number; learned: number }; b1: { total: number; learned: number } };
  stats: {
    xp: number;
    streakDays: number;
    streakShields: number;
    currentActiveLevel: string;
    currentUnitId: number | null;
    lowBatteryMode: boolean;
    dailyXpSeconds: number;
    /** null = level check not offered yet, 'skipped', 'done'. */
    placementState?: string | null;
  };
  memorySummary: {
    totalItems: number;
    unseenCount: number;
    learningCount: number;
    fastTrackedCount: number;
    masteredCount: number;
    dueReviewsCount: number;
  };
  units: DbUnitSummary[];
  grammarPatterns: DbGrammarPattern[];
  unlockedWords: string[];
  savedItemIds: string[];
  importedPacks: ImportedPdfPack[];
  journalEntries: JournalEntry[];
  customStories: GradedStory[];
  speakingMistakes: SpeakingMistakeLog[];
}

export interface UserProgress {
  masteredCardIds: string[];
  savedCardIds: string[];
  unlockedWords: string[];
  fastTrackedTopicIds: string[];
  scratchTopicIds: string[];
  streakDays: number;
  streakShields: number;
  lowBatteryMode: boolean;
  customCards: ReelCard[];
  importedPacks: ImportedPdfPack[];
  journalEntries: JournalEntry[];
  customStories: GradedStory[];
  dailyXpSeconds: number;
}

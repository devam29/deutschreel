import type { UserProgress } from '../types';
import { INITIAL_UNLOCKED_WORDS } from '../data/curriculum';

const STORAGE_KEY = 'deutschreel_progress_v1';

export function createDefaultProgress(): UserProgress {
  return {
    masteredCardIds: [],
    savedCardIds: [],
    unlockedWords: [...INITIAL_UNLOCKED_WORDS],
    fastTrackedTopicIds: [],
    scratchTopicIds: [],
    streakDays: 3,
    streakShields: 2,
    lowBatteryMode: false,
    customCards: [],
    importedPacks: [],
    journalEntries: [],
    customStories: [],
    dailyXpSeconds: 45,
  };
}

export function loadProgress(): UserProgress {
  if (typeof window === 'undefined') {
    return createDefaultProgress();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    const defaults = createDefaultProgress();
    return {
      ...defaults,
      ...parsed,
      unlockedWords:
        Array.isArray(parsed.unlockedWords) && parsed.unlockedWords.length > 0
          ? parsed.unlockedWords
          : defaults.unlockedWords,
      masteredCardIds: Array.isArray(parsed.masteredCardIds)
        ? parsed.masteredCardIds
        : [],
      savedCardIds: Array.isArray(parsed.savedCardIds) ? parsed.savedCardIds : [],
      fastTrackedTopicIds: Array.isArray(parsed.fastTrackedTopicIds)
        ? parsed.fastTrackedTopicIds
        : [],
      scratchTopicIds: Array.isArray(parsed.scratchTopicIds)
        ? parsed.scratchTopicIds
        : [],
      customCards: Array.isArray(parsed.customCards) ? parsed.customCards : [],
      importedPacks: Array.isArray(parsed.importedPacks)
        ? parsed.importedPacks
        : [],
      journalEntries: Array.isArray(parsed.journalEntries)
        ? parsed.journalEntries
        : [],
      customStories: Array.isArray(parsed.customStories)
        ? parsed.customStories
        : [],
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(progress: UserProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota errors cleanly
  }
}

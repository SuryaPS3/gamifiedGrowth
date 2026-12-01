/**
 * CATEGORIZER LEXICON — Routine RPG v0.7
 *
 * Maps to system_key values (not display names) so renaming "Strength" → "Power"
 * never breaks auto-categorization (fix K1 from v0.7 review).
 *
 * WEIGHT RULES:
 * - Multi-word phrases: weight 3 (highest priority)
 * - Single keywords:    weight 1
 *
 * DEBUFF TRIGGERS: is_debuff: true — these flag a negative XP task
 * NEGATION HANDLING (K4): "no junk food" = positive Discipline, not a debuff
 *
 * To add new keywords: edit this file only. No DB changes.
 * To add Hinglish/regional terms (K8): add entries to the respective attribute block.
 */

export interface LexiconEntry {
  systemAttrKey: string;
  systemSpecKey?: string;
  weight: number; // 3 for phrases, 1 for single keywords
  isDebuff?: boolean;
}

export const LEXICON: Record<string, LexiconEntry> = {
  // ── MIND ─────────────────────────────────────────────────────────────────
  chess: { systemAttrKey: "mind", systemSpecKey: "chess", weight: 3 },
  "chess tactics": { systemAttrKey: "mind", systemSpecKey: "chess", weight: 3 },
  "chess openings": { systemAttrKey: "mind", systemSpecKey: "chess", weight: 3 },
  puzzle: { systemAttrKey: "mind", systemSpecKey: "chess", weight: 1 },
  meditate: { systemAttrKey: "mind", weight: 1 },
  meditation: { systemAttrKey: "mind", weight: 1 },
  breathwork: { systemAttrKey: "mind", weight: 1 },
  focus: { systemAttrKey: "mind", weight: 1 },
  mindfulness: { systemAttrKey: "mind", weight: 1 },
  journaling: { systemAttrKey: "mind", weight: 1 },
  journal: { systemAttrKey: "mind", weight: 1 },
  visualize: { systemAttrKey: "mind", weight: 1 },
  "cold shower": { systemAttrKey: "mind", weight: 3 },
  "brain dump": { systemAttrKey: "mind", weight: 3 },
  "5 minutes meditation": { systemAttrKey: "mind", weight: 3 },
  dhyan: { systemAttrKey: "mind", weight: 1 }, // Hindi
  ekagrata: { systemAttrKey: "mind", weight: 1 }, // Hindi — concentration

  // ── KNOWLEDGE ────────────────────────────────────────────────────────────
  reading: { systemAttrKey: "knowledge", systemSpecKey: "reading", weight: 1 },
  read: { systemAttrKey: "knowledge", systemSpecKey: "reading", weight: 1 },
  book: { systemAttrKey: "knowledge", systemSpecKey: "reading", weight: 1 },
  "book summary": { systemAttrKey: "knowledge", systemSpecKey: "reading", weight: 3 },
  language: { systemAttrKey: "knowledge", systemSpecKey: "languages", weight: 1 },
  spanish: { systemAttrKey: "knowledge", systemSpecKey: "languages", weight: 1 },
  french: { systemAttrKey: "knowledge", systemSpecKey: "languages", weight: 1 },
  japanese: { systemAttrKey: "knowledge", systemSpecKey: "languages", weight: 1 },
  anki: { systemAttrKey: "knowledge", systemSpecKey: "languages", weight: 1 },
  flashcard: { systemAttrKey: "knowledge", systemSpecKey: "languages", weight: 1 },
  flashcards: { systemAttrKey: "knowledge", systemSpecKey: "languages", weight: 1 },
  "duolingo": { systemAttrKey: "knowledge", systemSpecKey: "languages", weight: 3 },
  study: { systemAttrKey: "knowledge", weight: 1 },
  revision: { systemAttrKey: "knowledge", weight: 1 },
  revise: { systemAttrKey: "knowledge", weight: 1 },
  notes: { systemAttrKey: "knowledge", weight: 1 },
  "make notes": { systemAttrKey: "knowledge", weight: 3 },
  lecture: { systemAttrKey: "knowledge", weight: 1 },
  course: { systemAttrKey: "knowledge", weight: 1 },
  padhai: { systemAttrKey: "knowledge", weight: 1 }, // Hindi — studying
  parhai: { systemAttrKey: "knowledge", weight: 1 }, // alternate spelling

  // ── STRENGTH ─────────────────────────────────────────────────────────────
  gym: { systemAttrKey: "strength", systemSpecKey: "gym", weight: 3 },
  "push day": { systemAttrKey: "strength", systemSpecKey: "gym", weight: 3 },
  "pull day": { systemAttrKey: "strength", systemSpecKey: "gym", weight: 3 },
  "leg day": { systemAttrKey: "strength", systemSpecKey: "gym", weight: 3 },
  "bench press": { systemAttrKey: "strength", systemSpecKey: "gym", weight: 3 },
  "pull ups": { systemAttrKey: "strength", systemSpecKey: "gym", weight: 3 },
  "pull-ups": { systemAttrKey: "strength", systemSpecKey: "gym", weight: 3 },
  "push ups": { systemAttrKey: "strength", systemSpecKey: "gym", weight: 3 },
  "push-ups": { systemAttrKey: "strength", systemSpecKey: "gym", weight: 3 },
  deadlift: { systemAttrKey: "strength", systemSpecKey: "gym", weight: 3 },
  squat: { systemAttrKey: "strength", systemSpecKey: "gym", weight: 1 },
  squats: { systemAttrKey: "strength", systemSpecKey: "gym", weight: 1 },
  workout: { systemAttrKey: "strength", systemSpecKey: "gym", weight: 1 },
  "weight training": { systemAttrKey: "strength", systemSpecKey: "gym", weight: 3 },
  calisthenics: { systemAttrKey: "strength", systemSpecKey: "gym", weight: 1 },
  chest: { systemAttrKey: "strength", systemSpecKey: "gym", weight: 1 },
  back: { systemAttrKey: "strength", systemSpecKey: "gym", weight: 1 },
  shoulders: { systemAttrKey: "strength", systemSpecKey: "gym", weight: 1 },
  biceps: { systemAttrKey: "strength", systemSpecKey: "gym", weight: 1 },
  triceps: { systemAttrKey: "strength", systemSpecKey: "gym", weight: 1 },
  kasrat: { systemAttrKey: "strength", systemSpecKey: "gym", weight: 1 }, // Hindi — exercise

  // ── ENDURANCE ────────────────────────────────────────────────────────────
  run: { systemAttrKey: "endurance", systemSpecKey: "running", weight: 1 },
  running: { systemAttrKey: "endurance", systemSpecKey: "running", weight: 1 },
  jog: { systemAttrKey: "endurance", systemSpecKey: "running", weight: 1 },
  jogging: { systemAttrKey: "endurance", systemSpecKey: "running", weight: 1 },
  sprint: { systemAttrKey: "endurance", systemSpecKey: "running", weight: 1 },
  "5k": { systemAttrKey: "endurance", systemSpecKey: "running", weight: 1 },
  "10k": { systemAttrKey: "endurance", systemSpecKey: "running", weight: 1 },
  cardio: { systemAttrKey: "endurance", weight: 1 },
  cycling: { systemAttrKey: "endurance", weight: 1 },
  swim: { systemAttrKey: "endurance", weight: 1 },
  swimming: { systemAttrKey: "endurance", weight: 1 },
  walk: { systemAttrKey: "endurance", weight: 1 },
  walking: { systemAttrKey: "endurance", weight: 1 },
  "long walk": { systemAttrKey: "endurance", weight: 3 },
  treadmill: { systemAttrKey: "endurance", weight: 1 },
  daud: { systemAttrKey: "endurance", systemSpecKey: "running", weight: 1 }, // Hindi — running

  // ── CREATIVITY ───────────────────────────────────────────────────────────
  guitar: { systemAttrKey: "creativity", systemSpecKey: "guitar", weight: 3 },
  "guitar practice": { systemAttrKey: "creativity", systemSpecKey: "guitar", weight: 3 },
  "guitar scales": { systemAttrKey: "creativity", systemSpecKey: "guitar", weight: 3 },
  "chord transition": { systemAttrKey: "creativity", systemSpecKey: "guitar", weight: 3 },
  "chord transitions": { systemAttrKey: "creativity", systemSpecKey: "guitar", weight: 3 },
  fingerstyle: { systemAttrKey: "creativity", systemSpecKey: "guitar", weight: 3 },
  strumming: { systemAttrKey: "creativity", systemSpecKey: "guitar", weight: 1 },
  singing: { systemAttrKey: "creativity", systemSpecKey: "singing", weight: 3 },
  sing: { systemAttrKey: "creativity", systemSpecKey: "singing", weight: 1 },
  "vocal practice": { systemAttrKey: "creativity", systemSpecKey: "singing", weight: 3 },
  "music practice": { systemAttrKey: "creativity", weight: 3 },
  drawing: { systemAttrKey: "creativity", weight: 1 },
  sketching: { systemAttrKey: "creativity", weight: 1 },
  writing: { systemAttrKey: "creativity", weight: 1 },
  "creative writing": { systemAttrKey: "creativity", weight: 3 },
  poetry: { systemAttrKey: "creativity", weight: 1 },
  painting: { systemAttrKey: "creativity", weight: 1 },

  // ── SOCIAL ───────────────────────────────────────────────────────────────
  networking: { systemAttrKey: "social", systemSpecKey: "communication", weight: 1 },
  "public speaking": { systemAttrKey: "social", systemSpecKey: "communication", weight: 3 },
  presentation: { systemAttrKey: "social", systemSpecKey: "communication", weight: 1 },
  conversation: { systemAttrKey: "social", systemSpecKey: "communication", weight: 1 },
  social: { systemAttrKey: "social", weight: 1 },
  "meet friends": { systemAttrKey: "social", weight: 3 },
  "call family": { systemAttrKey: "social", weight: 3 },
  "linkedin post": { systemAttrKey: "social", systemSpecKey: "communication", weight: 3 },

  // ── CAREER ───────────────────────────────────────────────────────────────
  dsa: { systemAttrKey: "career", systemSpecKey: "programming", weight: 3 },
  "data structures": { systemAttrKey: "career", systemSpecKey: "programming", weight: 3 },
  algorithms: { systemAttrKey: "career", systemSpecKey: "programming", weight: 1 },
  leetcode: { systemAttrKey: "career", systemSpecKey: "programming", weight: 3 },
  "system design": { systemAttrKey: "career", systemSpecKey: "programming", weight: 3 },
  coding: { systemAttrKey: "career", systemSpecKey: "programming", weight: 1 },
  code: { systemAttrKey: "career", systemSpecKey: "programming", weight: 1 },
  programming: { systemAttrKey: "career", systemSpecKey: "programming", weight: 1 },
  debug: { systemAttrKey: "career", systemSpecKey: "programming", weight: 1 },
  debugging: { systemAttrKey: "career", systemSpecKey: "programming", weight: 1 },
  sql: { systemAttrKey: "career", systemSpecKey: "programming", weight: 1 },
  "build project": { systemAttrKey: "career", systemSpecKey: "programming", weight: 3 },
  "open source": { systemAttrKey: "career", systemSpecKey: "programming", weight: 3 },
  finance: { systemAttrKey: "career", systemSpecKey: "finance", weight: 1 },
  investing: { systemAttrKey: "career", systemSpecKey: "finance", weight: 1 },
  budget: { systemAttrKey: "career", systemSpecKey: "finance", weight: 1 },
  "track expenses": { systemAttrKey: "career", systemSpecKey: "finance", weight: 3 },
  interview: { systemAttrKey: "career", weight: 1 },
  "mock interview": { systemAttrKey: "career", weight: 3 },
  resume: { systemAttrKey: "career", weight: 1 },
  "job application": { systemAttrKey: "career", weight: 3 },

  // ── DISCIPLINE ───────────────────────────────────────────────────────────
  "wake up early": { systemAttrKey: "discipline", weight: 3 },
  "5am": { systemAttrKey: "discipline", weight: 1 },
  "6am": { systemAttrKey: "discipline", weight: 1 },
  "no phone": { systemAttrKey: "discipline", weight: 3 },
  "screen time": { systemAttrKey: "discipline", weight: 1 },
  "sleep on time": { systemAttrKey: "discipline", weight: 3 },
  "early to bed": { systemAttrKey: "discipline", weight: 3 },
  "no junk": { systemAttrKey: "discipline", weight: 3 },
  "eat clean": { systemAttrKey: "discipline", weight: 3 },
  "drink water": { systemAttrKey: "discipline", weight: 3 },
  "water intake": { systemAttrKey: "discipline", weight: 3 },
  "daily goal": { systemAttrKey: "discipline", weight: 3 },
  discipline: { systemAttrKey: "discipline", weight: 1 },
  anushasan: { systemAttrKey: "discipline", weight: 1 }, // Hindi

  // ── DEBUFF TRIGGERS ───────────────────────────────────────────────────────
  // These set is_debuff: true. The negation handler in the categorizer
  // will flip these to positive Discipline if prefixed with no/zero/avoid/stop.
  doomscrolling: { systemAttrKey: "discipline", weight: 3, isDebuff: true },
  doomscroll: { systemAttrKey: "discipline", weight: 3, isDebuff: true },
  "junk food": { systemAttrKey: "discipline", weight: 3, isDebuff: true },
  "junkfood": { systemAttrKey: "discipline", weight: 3, isDebuff: true },
  overslept: { systemAttrKey: "discipline", weight: 3, isDebuff: true },
  "skipped gym": { systemAttrKey: "strength", weight: 3, isDebuff: true },
  "skipped workout": { systemAttrKey: "strength", weight: 3, isDebuff: true },
  "skipped run": { systemAttrKey: "endurance", weight: 3, isDebuff: true },
  binge: { systemAttrKey: "discipline", weight: 3, isDebuff: true },
  "binge watched": { systemAttrKey: "discipline", weight: 3, isDebuff: true },
  "wasted time": { systemAttrKey: "discipline", weight: 3, isDebuff: true },
  procrastinated: { systemAttrKey: "discipline", weight: 3, isDebuff: true },
  procrastination: { systemAttrKey: "discipline", weight: 3, isDebuff: true },
  "skipped sleep": { systemAttrKey: "discipline", weight: 3, isDebuff: true },
  "late night": { systemAttrKey: "discipline", weight: 1, isDebuff: true },
};

/** Negation prefixes — when a debuff trigger is negated, it becomes positive Discipline */
export const NEGATION_PREFIXES = [
  "no ",
  "zero ",
  "avoid ",
  "stop ",
  "without ",
  "quit ",
  "stopped ",
  "skipped no ",
];

/** Stopwords to strip before n-gram matching */
export const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "for", "in", "on", "at", "to",
  "of", "my", "i", "did", "do", "done", "today", "minutes", "mins",
  "hours", "hrs", "session", "practice",
]);

/** Duration patterns to strip before matching */
export const DURATION_REGEX = /\b\d+\s*(m|min|mins|minutes?|h|hr|hrs|hours?)\b/gi;

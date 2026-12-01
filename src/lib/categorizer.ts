/**
 * 4-LAYER DETERMINISTIC CATEGORIZER — Routine RPG v0.7
 *
 * Input: task title typed by the user
 * Output: { systemAttrKey, systemSpecKey, isDebuff, confidence, candidates }
 *
 * LAYER ORDER (strict priority):
 * 1. Personal Rules (user_categorization_rules) — infinite priority
 * 2. Weighted Phrase/Keyword Lexicon — longest-match-wins
 * 3. Fuse.js Typo-Tolerant Fuzzy Match — only if L1+L2 fail
 * 4. Ambiguity Guard (UX) — surfaces top 2-3 chips if confidence is low
 *
 * Design decisions from v0.7 review:
 * - K1: maps to system_key, not display name
 * - K2: normalize, strip durations, n-gram longest match
 * - K3: keyword defaults to title minus durations + stopwords
 * - K4: negation detection flips debuff triggers to positive Discipline
 * - K7: Fuse.js for fuzzy, but can be replaced with Levenshtein later
 * - K8: Hinglish terms in the lexicon
 *
 * This module is used on the CLIENT (live as-you-type) and can also
 * run on the server for server-side validation.
 */

import Fuse from "fuse.js";
import {
  LEXICON,
  NEGATION_PREFIXES,
  STOPWORDS,
  DURATION_REGEX,
  type LexiconEntry,
} from "./categorizer.lexicon";
import type { UserCategorizationRule } from "@/db/schema";

export interface ClassificationResult {
  confidence: "exact" | "high" | "ambiguous" | "none";
  systemAttrKey: string | null;
  systemSpecKey: string | null;
  isDebuff: boolean;
  score: number;
  candidates: ClassificationCandidate[];
  suggestedKeyword: string; // what to save as the learned keyword
}

export interface ClassificationCandidate {
  systemAttrKey: string;
  systemSpecKey: string | null;
  isDebuff: boolean;
  score: number;
  matchedOn: string; // which keyword/rule triggered this
}

// ─── NORMALIZATION ────────────────────────────────────────────────────────────

/** Normalize text: lowercase, strip duration tokens, strip punctuation */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(DURATION_REGEX, " ")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Remove stopwords and return cleaned keyword for saving */
export function extractKeyword(title: string): string {
  const normalized = normalizeText(title);
  const tokens = normalized.split(" ").filter((t) => !STOPWORDS.has(t) && t.length > 1);
  return tokens.join(" ");
}

/** Check for negation prefix — returns true if the input negates a debuff trigger */
function isNegated(normalized: string): boolean {
  return NEGATION_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

// ─── LAYER 2: LEXICON MATCHING ────────────────────────────────────────────────

interface LexiconScore {
  key: string;
  entry: LexiconEntry;
  score: number;
}

function scoreAgainstLexicon(normalized: string): LexiconScore[] {
  const tokens = normalized.split(" ");
  const scores: Map<string, LexiconScore> = new Map();

  // Try n-grams: 3, 2, 1 tokens — longest match wins
  for (let n = Math.min(3, tokens.length); n >= 1; n--) {
    for (let i = 0; i <= tokens.length - n; i++) {
      const ngram = tokens.slice(i, i + n).join(" ");
      const entry = LEXICON[ngram];
      if (!entry) continue;
      const key = `${entry.systemAttrKey}:${entry.systemSpecKey ?? ""}`;
      const existing = scores.get(key);
      if (!existing || entry.weight > existing.score) {
        scores.set(key, { key: ngram, entry, score: entry.weight });
      }
    }
  }

  return Array.from(scores.values()).sort((a, b) => b.score - a.score);
}

// ─── LAYER 3: FUZZY MATCH (FUSE.JS) ──────────────────────────────────────────

const lexiconKeys = Object.keys(LEXICON);
const fuse = new Fuse(lexiconKeys, {
  threshold: 0.3, // tight — only clear typos (K7)
  includeScore: true,
  minMatchCharLength: 3,
});

function fuzzyMatch(normalized: string): LexiconScore[] {
  const tokens = normalized.split(" ");
  const results: LexiconScore[] = [];
  for (const token of tokens) {
    if (token.length < 3) continue;
    const matches = fuse.search(token);
    for (const match of matches.slice(0, 3)) {
      const entry = LEXICON[match.item];
      if (entry) {
        results.push({
          key: match.item,
          entry,
          score: entry.weight * (1 - (match.score ?? 0.5)),
        });
      }
    }
  }
  return results.sort((a, b) => b.score - a.score);
}

// ─── MAIN CLASSIFIER ─────────────────────────────────────────────────────────

/**
 * Classify a task title through all 4 layers.
 * @param title - Raw text typed by user
 * @param userRules - Personal rules fetched from DB (cached on client)
 */
export function classifyTask(
  title: string,
  userRules: UserCategorizationRule[] = []
): ClassificationResult {
  const normalized = normalizeText(title);
  const negated = isNegated(normalized);
  const suggestedKeyword = extractKeyword(title);

  // ── LAYER 1: Personal Rules ───────────────────────────────────────────────
  // Try longest n-gram match against user's saved keywords
  const tokens = normalized.split(" ");
  for (let n = Math.min(4, tokens.length); n >= 1; n--) {
    for (let i = 0; i <= tokens.length - n; i++) {
      const ngram = tokens.slice(i, i + n).join(" ");
      const rule = userRules.find((r) => r.keyword === ngram);
      if (rule) {
        return {
          confidence: "exact",
          systemAttrKey: rule.attributeId, // Note: on server use attributeId, resolve system_key elsewhere
          systemSpecKey: rule.specializationId ?? null,
          isDebuff: negated ? false : rule.isDebuff,
          score: Infinity,
          candidates: [],
          suggestedKeyword,
        };
      }
    }
  }

  // ── LAYER 2: Lexicon ──────────────────────────────────────────────────────
  const lexiconHits = scoreAgainstLexicon(normalized);
  let scores = lexiconHits;

  // ── LAYER 3: Fuzzy (only if Layer 2 found nothing) ────────────────────────
  if (scores.length === 0) {
    scores = fuzzyMatch(normalized);
  }

  if (scores.length === 0) {
    return {
      confidence: "none",
      systemAttrKey: null,
      systemSpecKey: null,
      isDebuff: false,
      score: 0,
      candidates: [],
      suggestedKeyword,
    };
  }

  const top = scores[0];
  const second = scores[1];

  // Build candidates for ambiguity chip UI
  const candidates: ClassificationCandidate[] = scores.slice(0, 3).map((s) => ({
    systemAttrKey: s.entry.systemAttrKey,
    systemSpecKey: s.entry.systemSpecKey ?? null,
    isDebuff: negated ? false : (s.entry.isDebuff ?? false),
    score: s.score,
    matchedOn: s.key,
  }));

  // ── LAYER 4: Ambiguity Guard ──────────────────────────────────────────────
  const margin = second ? top.score - second.score : top.score;
  const isHighConfidence = top.score >= 1 && margin >= 1;

  const isDebuff = negated ? false : (top.entry.isDebuff ?? false);

  return {
    confidence: isHighConfidence ? "high" : "ambiguous",
    systemAttrKey: top.entry.systemAttrKey,
    systemSpecKey: top.entry.systemSpecKey ?? null,
    isDebuff,
    score: top.score,
    candidates,
    suggestedKeyword,
  };
}

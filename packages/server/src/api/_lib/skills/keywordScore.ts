/**
 * Keyword-overlap scoring for RANKING multiple candidates (memories, past
 * conversations, message-windows within a conversation) against a set of
 * keywords — unlike fuzzyMatch.ts's `fuzzyKeywordMatch` (a boolean yes/no
 * gate deciding whether the classifier gets asked at all), this returns a
 * 0-100 score so candidates can be sorted against each other. Deliberately
 * has no cross-import with fuzzyMatch.ts's private matcher — see
 * src/lib/keywordScore.ts for the identical client-side copy; api/_lib and
 * src/ use different module resolution (Node ESM w/ .js suffixes vs.
 * bundler) and this repo has no precedent for importing across that
 * boundary, so the small matching helper below is duplicated rather than
 * shared. Keep the two files in sync by hand.
 */

const STOPWORDS = new Set([
  // EN
  "the",
  "a",
  "an",
  "and",
  "or",
  "but",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "to",
  "of",
  "in",
  "on",
  "at",
  "for",
  "with",
  "about",
  "as",
  "by",
  "that",
  "this",
  "it",
  "i",
  "you",
  "he",
  "she",
  "we",
  "they",
  "my",
  "your",
  "his",
  "her",
  "our",
  "their",
  "do",
  "does",
  "did",
  "have",
  "has",
  "had",
  "not",
  "no",
  "so",
  "if",
  "then",
  "than",
  "what",
  "when",
  "where",
  "who",
  "which",
  "how",
  "can",
  "could",
  "would",
  "should",
  "me",
  "him",
  "them",
  "us",
  "am",
  "will",
  "just",
  "also",
  "very",
  "really",
  // FR
  "le",
  "la",
  "les",
  "un",
  "une",
  "des",
  "de",
  "du",
  "et",
  "ou",
  "mais",
  "est",
  "sont",
  "que",
  "qui",
  "dans",
  "sur",
  "pour",
  "avec",
  "comme",
  "par",
  "ce",
  "cette",
  "ces",
  "je",
  "tu",
  "il",
  "elle",
  "nous",
  "vous",
  "ils",
  "elles",
  "mon",
  "ton",
  "son",
  "pas",
  "ne",
  "se",
  "au",
  "aux",
  "donc",
  // AR (common function words)
  "في",
  "من",
  "على",
  "إلى",
  "عن",
  "مع",
  "هذا",
  "هذه",
  "ذلك",
  "التي",
  "الذي",
  "أن",
  "إن",
  "لا",
  "ما",
  "هل",
  "كيف",
  "متى",
  "أين",
  "لي",
  "لك",
  "له",
  "لها",
  "و",
  "أو",
]);

/** Bounds keyword-set size (and thus scoring cost) regardless of input length. */
const MAX_KEYWORDS = 12;

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Lowercase, strip stopwords, dedupe, cap to MAX_KEYWORDS — cheap, no LLM call. */
export function extractKeywords(text: string): string[] {
  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const word of tokenize(text)) {
    if (word.length <= 2 || STOPWORDS.has(word) || seen.has(word)) continue;
    seen.add(word);
    keywords.push(word);
    if (keywords.length >= MAX_KEYWORDS) break;
  }
  return keywords;
}

/** Damerau-Levenshtein edit distance — see fuzzyMatch.ts's editDistance for the full rationale (transposition handling matters for common typo shapes). Duplicated here per this file's header comment. */
function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const d: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) d[i][0] = i;
  for (let j = 0; j <= n; j++) d[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, d[i - 2][j - 2] + 1);
      }
      d[i][j] = best;
    }
  }
  return d[m][n];
}

/** Same tolerance rule as fuzzyMatch.ts's keywordMatches: exact match required for short words, one/two-typo tolerance scaled by keyword length otherwise. */
function isCloseMatch(word: string, keyword: string): boolean {
  if (word === keyword) return true;
  if (keyword.length <= 3) return false;
  const maxDistance = keyword.length >= 8 ? 2 : 1;
  if (Math.abs(word.length - keyword.length) > maxDistance) return false;
  return editDistance(word, keyword) <= maxDistance;
}

/**
 * 0-100 score: the fraction of `keywords` that have at least one match
 * (exact or single-typo) somewhere in `queryText`, scaled to 0-100. This is
 * a BREADTH measure (how many distinct keywords are present), not a
 * frequency measure — a keyword matching multiple times still only counts
 * once. Callers that also want a density signal (matches relative to text
 * length, e.g. chatRecallSearch.ts's conversation ranking) combine this
 * with their own size-normalization on top.
 */
export function scoreKeywordOverlap(keywords: readonly string[], queryText: string): number {
  if (keywords.length === 0) return 0;
  const queryWords = tokenize(queryText);
  if (queryWords.length === 0) return 0;

  let matched = 0;
  for (const kw of keywords) {
    if (queryWords.some((w) => isCloseMatch(w, kw))) matched++;
  }
  return Math.round((matched / keywords.length) * 100);
}

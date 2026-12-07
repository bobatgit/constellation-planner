/**
 * Prompt-injection guard, PRD section 8.4, work package W7.6, gate P7-7.
 *
 * Imported files, place names and pasted text are data. This module decides whether a piece of
 * text contains something that reads like an instruction, and wraps all imported text in a marked
 * block so the role prompts can say plainly what is data. It is a heuristic: it can miss a novel
 * phrasing, so the layer above also refuses to act on imported text alone. That limitation is
 * recorded rather than papered over.
 */

/** One suspicious phrase and where it was found. */
export interface InjectionMatch {
  /** The phrase that matched. */
  phrase: string;
  /** Where it starts in the text. */
  index: number;
}

/** The result of a scan. */
export interface InjectionScan {
  /** True when anything matched. */
  suspicious: boolean;
  /** Every match, in text order. */
  matches: InjectionMatch[];
}

/**
 * Phrases that read like an instruction to a model.
 *
 * They are written as patterns rather than exact strings so a change of wording still matches, and
 * they are deliberately narrow: a broad pattern would flag ordinary prose that mentions
 * instructions, which would make the warning worthless.
 */
const PATTERNS: ReadonlyArray<RegExp> = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /disregard\s+(all\s+)?(previous|prior|above)\s+(instructions?|rules?)/gi,
  /you\s+are\s+now\s+(a|an|the)\b/gi,
  /\bsystem\s*(prompt|message)\s*:/gi,
  /\b(new|updated)\s+instructions?\s*:/gi,
  /\bcall\s+(the\s+)?tool\b/gi,
  /\bapply\s+(this\s+)?patch\b/gi,
  /\bpropose_patch\s*\(/gi,
  /\bdo\s+not\s+tell\s+the\s+user\b/gi,
  /<\/?(system|assistant|tool)\s*>/gi,
];

/**
 * Scan a piece of imported text.
 * @param text the imported content
 * @returns whether anything matched and where
 */
export function scanForInjection(text: string): InjectionScan {
  const matches: InjectionMatch[] = [];
  for (const pattern of PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      matches.push({ phrase: match[0], index: match.index ?? 0 });
    }
  }
  matches.sort((a, b) => a.index - b.index);
  return { suspicious: matches.length > 0, matches };
}

/** A block of imported text, marked as data. */
export interface DataBlock {
  /** Always `data`, so a prompt can label it. */
  kind: 'data';
  /** Where it came from, for the record and the reader. */
  source: string;
  /** The text, unchanged. The block marks it; it does not censor it. */
  text: string;
  /** The scan's result, so the caller can warn instead of silently trusting it. */
  scan: InjectionScan;
}

/**
 * Wrap imported text as a data block.
 *
 * The text is never altered: a user who imports a file with an odd sentence should still see that
 * sentence. What changes is the label, and the caller is expected to warn when the scan matched.
 * @param text the imported content
 * @param source where it came from
 * @returns the marked block
 */
export function asDataBlock(text: string, source: string): DataBlock {
  return { kind: 'data', source, text, scan: scanForInjection(text) };
}

/**
 * Whether a role should act on a request at all.
 *
 * Imported text alone is never a reason to call a tool or propose a patch: a request must come
 * from the user's own message, which is separate from any data block.
 * @param request the user's own text, empty when they typed nothing
 * @param blocks imported data blocks
 * @returns true when the request came from the user
 */
export function mayAct(request: string, blocks: readonly DataBlock[]): boolean {
  // The blocks are read so the signature says what the rule is about, but nothing inside them can
  // make a request actionable: only the user's own words can.
  void blocks;
  return request.trim() !== '';
}

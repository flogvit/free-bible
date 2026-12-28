export function sliceVersePart(
  text: string,
  part: number,
  totalParts: number,
  refTexts?: string[],
): string {
  if (part === 0) return text;
  if (part > totalParts) return '';

  if (refTexts && refTexts.length === totalParts) {
    return splitByReference(text, part, refTexts);
  }

  const heading = leadingHeading(text);
  if (heading && totalParts > 1) {
    // The bracketed title is every part but the last; the verse itself is the last.
    if (part === totalParts) return text.slice(heading.length).trim();
    return splitBySentences(heading.trim(), part, totalParts - 1);
  }

  return splitBySentences(text, part, totalParts);
}

/**
 * The text of a verse that stands in `count` verses, one piece for each, with
 * `sliceVersePart`. Text that cannot be divided is kept whole, in the verse with
 * number `own` of them: Revelation 13:1 is one sentence in the KJV, and stays in
 * 13:1 with 12:18 empty. `joined` is a verse that holds several osmain verses: it
 * is divided only when it has one sentence for each. With more or fewer, which
 * sentence belongs to which verse is a guess, and some land on the verse beside.
 */
export function divideVerse(text: string, count: number, own = 0, joined = false): string[] {
  const pieces = Array.from({ length: count }, (_, i) => (count > 1 ? sliceVersePart(text, i + 1, count) : text));
  const sentences = breaksOf(text, SENTENCE_BREAK).length - 1;
  if (count > 1 && (pieces.filter(Boolean).length < 2 || (joined && sentences !== count))) return pieces.map((_, i) => (i === own ? text : ''));
  return pieces;
}

function splitByReference(text: string, part: number, refTexts: string[]): string {
  const boundaries = [0];

  for (let i = 1; i < refTexts.length; i++) {
    const searchStart = boundaries[boundaries.length - 1]! + 1;
    const needle = refTexts[i]!.slice(0, 20).trim();
    const pos = text.indexOf(needle, searchStart);
    if (pos >= 0) {
      boundaries.push(pos);
    } else {
      boundaries.push(Math.round((text.length * i) / refTexts.length));
    }
  }
  boundaries.push(text.length);

  const start = boundaries[part - 1];
  const end = boundaries[part];
  return text.slice(start, end).trim();
}

/**
 * A psalm title some translations print in brackets at the start of verse 1
 * (the Chinese Union Version: «（大卫逃避他儿子押沙龙的时候作的诗。）耶和华啊…»).
 * Darby prints it in braces, «{A Psalm of David, when he fled from Absalom his
 * son.} Jehovah, how…» (bible.flogvit.com#220).
 * Returns the bracketed block with its trailing space, or null. Only a block
 * followed by more text counts: a verse that is all brackets has no title.
 */
function leadingHeading(text: string): string | null {
  const m = /^\s*(?:[（(][^（()）]*[）)]|\{[^{}]*\})\s*/.exec(text);
  if (!m || m[0].length >= text.trimEnd().length) return null;
  return m[0];
}

/**
 * Where a sentence ends:
 * - «.», «!», «?» or «»» and a space before a capital in any script with case
 *   (Ð in Vietnamese, É in French, Ä in German), or before «. Not before ¿ or
 *   ¡: in the Reina-Valera a psalm title would then take the first question
 *   with it (Ps 22:1);
 * - the full-width stops «。», «！», «？» (Chinese, Japanese), after any closing
 *   brackets and spaces, before more text — those scripts have no capitals;
 * - «.», «!», «?», «؟» or «۔» and a space before an Arabic, Hebrew or Syriac
 *   letter, also no capitals; directional marks (U+200E/F) around the stop are
 *   allowed, as in the Smith–Van Dyke Arabic «ابنه‎. ‎يا رب» (#223).
 */
const SENTENCE_BREAK =
  /(?<=[.!?»])\s+(?=[\p{Lu}«])|(?<=[。！？][\s」』）)]*)(?=[^\s」』）)])|(?<=[.!?؟۔][\u200e\u200f]?)\s+(?=[\u200e\u200f]*[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}])/gu;

/** Where every piece of the text starts, and where the last one ends. */
function breaksOf(text: string, at: RegExp): number[] {
  const breaks: number[] = [0];
  for (const m of text.matchAll(at)) {
    const start = m.index + m[0].length;
    if (start > breaks[breaks.length - 1]!) breaks.push(start);
  }
  if (breaks[breaks.length - 1]! < text.length) breaks.push(text.length);
  return breaks;
}

/**
 * Where a verse of ONE sentence may be divided: at a colon before a new sentence,
 * or else at a semicolon, as in the 1930 Norwegian Bible. A colon before a small
 * letter is no sign: the KJV has one in the middle of most verses.
 */
const CLAUSE_BREAKS = [/(?<=:)\s+(?=[\p{Lu}«“‘"¿¡])|(?<=：)\s*/gu, /(?<=[;؛])\s+|(?<=；)\s*/gu];

/**
 * A part of a verse as a lectionary names it: Mic 5:4a is «Og dette skal være
 * fred:» (#185). As `sliceVersePart`, but a verse of one sentence is also divided
 * at its colon or semicolon, when that gives exactly the parts asked for: with
 * more, which is which is a guess. Not for the import, where the parts of verse 1
 * in a psalm are the title and the text, and a semicolon says nothing about that.
 */
export function sliceReadingPart(text: string, part: number, totalParts: number): string {
  if (part > 0 && part <= totalParts && breaksOf(text, SENTENCE_BREAK).length === 2) {
    const breaks = CLAUSE_BREAKS.map((at) => breaksOf(text, at)).find((b) => b.length === totalParts + 1);
    if (breaks) return text.slice(breaks[part - 1], breaks[part]).trim();
  }
  return sliceVersePart(text, part, totalParts);
}

function splitBySentences(text: string, part: number, totalParts: number): string {
  const breaks = breaksOf(text, SENTENCE_BREAK);
  const segments = breaks.length - 1;
  if (segments <= 1 && totalParts > 1) {
    return part === 1 ? text : '';
  }

  const segsPerPart = segments / totalParts;
  const startSeg = Math.round((part - 1) * segsPerPart);
  const endSeg = Math.round(part * segsPerPart);

  const startPos = breaks[startSeg] ?? 0;
  const endPos = breaks[endSeg] ?? text.length;
  return text.slice(startPos, endPos).trim();
}

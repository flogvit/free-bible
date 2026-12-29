import { describe, it, expect } from 'bun:test';
import { getChapterCount, getMaxVerse } from '../src/load-bible.js';
import { CrossMapper } from '../src/ukvn-cross-mapper.js';
import { loadUkvnMapping } from '../src/ukvn-loader.js';
import { UkvnMapper } from '../src/ukvn-mapper.js';
import { MAPPING_META, UKVN_PART_SIZE, ukvnEncode, ukvnFormat } from '../src/ukvn-types.js';

/**
 * The right part of a verse, however the two translations divide it. Everything
 * goes through osmain: osnb -> osmain -> the translation, and back again to the
 * verse one came from, or to a verse divided so that it is one of the parts.
 */

const osnb = new UkvnMapper(loadUkvnMapping('osnb'));
const CHAPTER = ukvnEncode(1, 2, 0) - ukvnEncode(1, 1, 0);
const PSALMS = ukvnEncode(19, 1, 0);
const PROVERBS = ukvnEncode(20, 1, 0);
const verses: number[] = [];
for (let book = 1; book <= 66; book++) for (let chapter = 1; chapter <= getChapterCount(book); chapter++)
  for (let verse = 1; verse <= getMaxVerse(book, chapter); verse++) verses.push(ukvnEncode(book, chapter, verse));

describe('every osnb verse is found again through osmain', () => {
  for (const id of Object.keys(MAPPING_META)) {
    it(id, () => {
      const own = new UkvnMapper(loadUkvnMapping(id));
      const there = new CrossMapper(osnb, own);
      const back = new CrossMapper(own, osnb);
      const wrong: string[] = [];
      for (const verse of verses) {
        for (const at of there.places(verse)) {
          const places = back.places(at);
          // The KJV text has no psalm titles: its verse 1 is what comes after ours.
          if (id === 'english_kj' && at % CHAPTER === UKVN_PART_SIZE && verse < places[0]! && verse >= PSALMS && verse < PROVERBS) continue;
          if (!places.includes(verse)) wrong.push(`${ukvnFormat(verse)} -> ${ukvnFormat(at)} -> ${places.map((p) => ukvnFormat(p)).join('+')}`);
        }
      }
      expect(wrong).toEqual([]);
    });
  }
});

/** Read against the texts in bibles_raw: where a verse of the translation stands in osnb. */
const READ: Array<[id: string, book: number, own: string, osnb: string]> = [
  // The title is two verses in both, and one verse in osmain with the text after it.
  ['dnb2011_nb', 19, '54:1', '54:1'], ['dnb2011_nb', 19, '54:2', '54:2'], ['dnb2011_nb', 19, '54:3', '54:3'],
  ['nb88_nb', 19, '51:2', '51:2'], ['nb88_nb', 19, '51:3', '51:3'], ['nb88_nb', 19, '51:21', '51:21'],
  ['nb88_nb', 19, '13:1', '13:1'], ['nb88_nb', 19, '13:2', '13:2'], ['nb88_nb', 19, '13:6', '13:6'],
  // «Whole verse: 20,2» beside «20,1 is its first part»: 20,2 is the second part, not the whole.
  ['dnb2011_nb', 19, '20:1', '20:1'], ['dnb2011_nb', 19, '20:2', '20:2'], ['norwegian_bgo', 19, '60:3', '60:3'],
  ['dnb2011_nb', 1, '42:39', '43:1'], ['dnb2011_nb', 9, '20:43', '21:1'], ['dnb2011_nb', 9, '21:1', '21:2'],
  ['dnb2024_nb', 4, '25:19', '25:19'], ['dnb2024_nb', 45, '9:27', '9:27'], ['norwegian_bgo', 9, '9:9', '9:9'],
  ['dnb2011_nb', 16, '7:69', '7:68'], ['dnb2011_nb', 16, '7:73', '7:72'], ['dnb2011_nb', 2, '21:36', '21:36'],
  // One verse there, two in osnb.
  ['dnb2011_nb', 13, '12:4', '12:4+12:5'], ['dnb2011_nb', 27, '10:18', '10:18+10:19'], ['dnb30', 19, '3:8', '3:8+3:9'],
  ['dnb2011_nb', 23, '64:1', '63:19+64:1'],
  // Two there, one in osnb.
  ['english_kj', 47, '13:12', '13:12'], ['english_kj', 47, '13:13', '13:12'], ['english_kj', 47, '13:14', '13:13'],
  ['nb88_nb', 44, '19:40', '19:40'], ['nb88_nb', 44, '19:41', '19:40'],
  ['english_kj', 19, '51:1', '51:3'], ['english_kj', 19, '20:1', '20:2'], ['english_kj', 39, '4:1', '3:19'],
  ['hebrew', 16, '10:1', '10:1'], ['hebrew', 16, '10:2', '10:2'], ['hebrew', 16, '10:40', '10:40'],
  // Read against elberfelder_1905, the same text with its own verse marks (free-bible#18).
  ['elberfelder_1871', 18, '40:1', '40:6'], ['elberfelder_1871', 18, '40:20', '40:25'], ['elberfelder_1871', 18, '41:16', '41:17'],
  ['elberfelder_1871', 18, '41:25', '41:26'], ['elberfelder_1871', 18, '41:1', '41:1+41:2'], ['elberfelder_1871', 21, '6:11', '6:11+6:12'],
  ['elberfelder_1871', 5, '29:1', '29:1'], ['elberfelder_1871', 11, '22:45', '22:45'], ['dnb30', 11, '22:53', '22:53+22:54'],
  // Read against the text of osnb and kjv.
  ['martin', 45, '8:20', '8:20+8:21'], ['martin', 45, '8:33', '8:34'], ['martin', 45, '8:38', '8:39'],
  ['martin', 11, '22:45', '22:45'], ['martin', 11, '22:54', '22:54'], ['martin', 9, '20:43', '21:1'], ['martin', 4, '13:1', '12:16'],
  ['martin', 41, '9:51', '9:50'], ['martin', 41, '10:53', '10:52'],
  ['he_modern', 50, '3:19', '3:18'], ['he_modern', 50, '3:21', '3:20+3:21'],
  ...['hebrew', 'wlc', 'tanach'].flatMap((id): typeof READ => [[id, 19, '51:3', '51:3'], [id, 19, '51:21', '51:21'], [id, 19, '60:4', '60:4'], [id, 19, '60:14', '60:14']]),
  // Psalms whose title is joined in another way, with as many verses as kjv: read against kjv (free-bible#18).
  ['bungo', 19, '60:2', '60:4'], ['bungo', 19, '60:12', '60:14'], ['cpdv', 19, '13:3', '13:3'], ['cpdv', 19, '13:5', '13:5'],
  ['cpdv', 19, '44:10', '44:10'], ['cpdv', 19, '56:7', '56:7'], ['drb', 19, '13:4', '13:4'], ['finn', 19, '13:4', '13:4'],
  ['slt', 19, '13:4', '13:4'], ['slt', 19, '38:10', '38:10'], ['slt', 19, '38:22', '38:23'], ['synodal', 19, '90:4', '90:3'],
  ['cadman', 19, '118:17', '118:18'], ['ta_irv', 19, '127:4', '127:3'], ['coverdale', 19, '31:15', '31:14'], ['coverdale', 19, '69:20', '69:20'],
  ['coverdale', 19, '71:12', '71:14'], ['coverdale', 19, '78:60', '78:59'], ['coverdale', 19, '89:20', '89:20'], ['coverdale', 19, '109:10', '109:11'],
  ['coverdale', 19, '139:8', '139:9'], ['coverdale', 19, '146:4', '146:5'], ['coverdale', 19, '72:18', '72:17'],
  // Coverdale prints no titles: the title's verse in osnb stays empty.
  ['coverdale', 19, '18:1', '18:2+18:3'], ['coverdale', 19, '31:1', '31:2'], ['coverdale', 19, '63:2', '63:2'],
  ['coverdale', 19, '45:1', '45:2'], ['coverdale', 19, '45:2', '45:2'], ['coverdale', 19, '81:1', '81:2'], ['coverdale', 19, '142:1', '142:2+142:3'],
  ['norwegian1921', 19, '3:2', '3:2'], ['norwegian1921', 18, '40:1', '40:6'],
];

describe('verses read against the text', () => {
  for (const [id, book, own, there] of READ) {
    it(`${id} ${book} ${own} = osnb ${there}`, () => {
      const at = (ref: string) => { const [c, v] = ref.split(':').map(Number); return ukvnEncode(book, c!, v!); };
      const mapper = new UkvnMapper(loadUkvnMapping(id));
      const refs = there.split('+').map(at);
      expect(new CrossMapper(mapper, osnb).places(at(own))).toEqual(refs);
      for (const ref of refs) expect(new CrossMapper(osnb, mapper).places(ref)).toContain(at(own));
    });
  }
});

describe('the text of a verse at every verse it stands in', () => {
  const divide = (id: string, own: [number, number, number], text: string) =>
    new CrossMapper(new UkvnMapper(loadUkvnMapping(id)), osnb).divide(ukvnEncode(...own), text).map((p) => [ukvnFormat(p.tkvn), p.text]);

  it('is divided at its sentences', () => {
    expect(divide('dnb30', [19, 4, 8], 'Du har gitt mig glede i mitt hjerte. I fred vil jeg både legge mig ned og sove inn.').map(([, text]) => text))
      .toEqual(['Du har gitt mig glede i mitt hjerte.', 'I fred vil jeg både legge mig ned og sove inn.']);
  });

  it('one sentence stays in the verse with its own number', () => {
    const beast = 'And I stood upon the sand of the sea, and saw a beast rise up out of the sea.';
    const at = divide('kjv', [66, 13, 1], beast);
    expect(at.map(([, text]) => text)).toEqual(['', beast]);
    expect(at[1]![0]).toBe(ukvnFormat(ukvnEncode(66, 13, 1)));
  });

  it('several verses printed as one stay together unless there is one sentence for each', () => {
    const micah = 'Mache dich auf! Denn ich werde dein Horn zu Eisen machen. Nun dränge dich zusammen.';
    expect(divide('elberfelder_1871', [33, 4, 13], micah).map(([, t]) => t)).toEqual([micah, '']);
    const text = 'Es ist ein Schuldopfer. Und Jehova redete zu Mose und sprach: Wenn jemand sündigt';
    expect(divide('elberfelder_1871', [3, 5, 19], text).filter(([, t]) => t)).toEqual([[ukvnFormat(ukvnEncode(3, 5, 19)), text]]);
  });
});

/** bun test — what check-text.ts may and may not write into the Bible text (#205). */
import {test, expect} from 'bun:test';
import {applyRulings} from './check-text.js';
import type {Ruling, TextVerse} from './check-text.js';

const ruling = (verseId: number, verse: string, type: Ruling['type'] = 'grammar'): Ruling => ({text: 'nn', verseId, confirmed: [1], verse, type, reason: 'grunn', oldDefensible: false});
const verses = (...t: string[]): TextVerse[] => t.map((text, i) => ({verseId: i + 1, text}));

test('a correction replaces the verse and keeps the old reading with its reason', () => {
    const vs = verses('Han ble overvunnet.');
    expect(applyRulings(vs, [ruling(1, 'Han vant.', 'error')]).held.length).toBe(1); // too short: held
    const ok = verses('Han kjempet med engelen og ble overvunnet.');
    expect(applyRulings(ok, [ruling(1, 'Han kjempet med engelen og vant.', 'error')])).toEqual({applied: 1, held: []});
    expect(ok[0].text).toBe('Han kjempet med engelen og vant.');
    expect(ok[0].versions).toEqual([{text: 'Han kjempet med engelen og ble overvunnet.', type: 'error', severity: 'major', explanation: 'grunn', alternative: false}]);
});

test('a speech that closed one verse too early is mended over both verses', () => {
    const vs = verses('Ho sa: «Eg kjem.»', 'Vent på meg der.');
    expect(applyRulings(vs, [ruling(1, 'Ho sa: «Eg kjem.'), ruling(2, 'Vent på meg der.»')]).applied).toBe(2);
    expect(vs.map(v => v.text)).toEqual(['Ho sa: «Eg kjem.', 'Vent på meg der.»']);
});

test('half of such a repair is not written, but the other corrections in the chapter are', () => {
    const vs = verses('Ho sa: «Eg kjem.»', 'Vent på meg der ute.');
    const {applied, held} = applyRulings(vs, [ruling(1, 'Ho sa: «Eg kjem.'), ruling(2, 'Vent på meg der inne.')]);
    expect(applied).toBe(1); expect(held[0]).toStartWith('1:');
    expect(vs.map(v => v.text)).toEqual(['Ho sa: «Eg kjem.»', 'Vent på meg der inne.']);
});

test('a footnote mark is never lost', () => {
    const vs = verses('Lyset[^1] skein.');
    expect(applyRulings(vs, [ruling(1, 'Lyset skein klart.')]).applied).toBe(0);
    expect(vs[0].text).toBe('Lyset[^1] skein.');
});

test('straight quotation marks: a speech left open is not written', () => {
    const vs = verses('She said, "I will come."', 'Wait for me there.');
    expect(applyRulings(vs, [{...ruling(1, 'She said, "I will come.'), text: 'en'}]).applied).toBe(0);
    expect(applyRulings(vs, [{...ruling(1, 'She said, "I will come.'), text: 'en'}, {...ruling(2, 'Wait for me there."'), text: 'en'}]).applied).toBe(2);
});

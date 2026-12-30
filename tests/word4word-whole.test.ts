/**
 * bun test tests/word4word-whole.test.ts
 *
 * «Word for word» in the Hebrew and the Greek has the words of the verse (#179): none empty,
 * none lost, and none from another book. What is listed: `bun generate/word4word-fill.ts --list`;
 * the same command without the flag explains them.
 */
import {test, expect} from 'bun:test';
import {incomplete, wordsOf} from '../generate/word4word-fill.js';

test('a verse is divided into its words, without the punctuation', () =>
    expect(wordsOf('ἀλλʼ ἐρεῖ τις· Πῶς [ἐν] λόγῳ;')).toEqual(['ἀλλʼ', 'ἐρεῖ', 'τις', 'Πῶς', 'ἐν', 'λόγῳ']));

test('in Hebrew the reading that is read, and a maqqef keeps two words together', () =>
    expect(wordsOf('אֶל־הוֹשֵׁעַ ׀ *עליך **עָלָךְ׃ פ \u202c')).toEqual(['אֶל־הוֹשֵׁעַ', 'עָלָךְ']));

test('every verse has the words of the verse', () =>
    expect(incomplete().map((v) => `${v.bookId}:${v.chapterId}:${v.verseId}`)).toEqual([]), 60_000); // Reads 31,000 files: 5 seconds are too few on a busy machine.

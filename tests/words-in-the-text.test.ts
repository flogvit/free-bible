// A reader opens the list of important words for a word met in the chapter. In the first Spanish
// list 1,052 of 11,438 stood nowhere in it; generate/words-in-the-text.ts puts that right.
import {expect, test} from 'bun:test';
import {chaptersOf, standsIn, wordsOfChapter} from '../generate/words-in-the-text.js';
import {bible} from '../generate/nynorsk.js';

for (const [language, id] of [['nb', 'osnb'], ['nn', 'osnn'], ['en', 'osen'], ['es', 'oses']] as const)
    test(`the important words in ${language} stand in their chapter in ${id}`, () => {
        const lost: string[] = [];
        for (const [key, text] of chaptersOf(bible(id))) for (const {word} of wordsOfChapter(language, key)) if (!standsIn(word, text)) lost.push(`${key} ${word}`);
        // A few are another form of the word («Hellige dere» for «helliget»), which the letters do not show.
        expect(lost.length, lost.slice(0, 20).join('; ')).toBeLessThan(80);
    });

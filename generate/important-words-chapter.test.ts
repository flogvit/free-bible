import {describe, expect, test} from 'bun:test';
import {batches, faults, type Word} from './important-words-chapter.js';

const texts = {nb: '1: Mennene hadde sverget en ed i Mispa.', nn: '1: Mennene hadde svore ein eid i Mispa.', en: '1: The men had sworn an oath at Mizpah.'};
const long = 'Et høytidelig løfte for Guds ansikt, som ingen kunne ta tilbake.';
const word = (nb: string, nn: string, en: string, explanation = long): Word => ({nb: {word: nb, explanation}, nn: {word: nn, explanation: long}, en: {word: en, explanation: long}});
const good = [word('Ed', 'Eid', 'Oath'), word('Mispa', 'Mispa', 'Mizpah'), word('Sverge', 'Svore', 'Sworn')];

describe('the important words of a chapter', () => {
    test('good words have no faults', () => expect(faults(good, texts)).toEqual([]));
    test('a word that is not in the chapter is seen', () => expect(faults([...good, word('Debora', 'Mispa by', 'Men')], texts).join()).toContain('4 nb: «Debora» does not stand'));
    test('so are a word given twice, wrong marks and a text cut short', () => {
        const said = faults([...good, word('Ed', 'Mennene', 'Men', 'Et "løfte" som ikke er ferdig skrevet fordi teksten')], texts).join();
        for (const what of ['twice', 'quotation marks', 'no full stop']) expect(said).toContain(what);
    });
    test('a call has chapters of one book, and not too much to read', () => {
        expect(batches(['1-1', '1-2', '1-3', '2-1'], () => 4000)).toEqual([['1-1', '1-2'], ['1-3'], ['2-1']]);
        expect(batches(['1-1', '1-2'], () => 20000)).toEqual([['1-1'], ['1-2']]);
    });
});

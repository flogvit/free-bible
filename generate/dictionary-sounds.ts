/**
 * One way of writing how a word sounds. The articles are written one by one, so the same Hebrew or Greek word
 * came out as «rúakh» in one and «ruach» in another. Run it after new articles: bun generate/dictionary-sounds.ts
 */
import * as fs from 'fs';
import * as path from 'path';

const DIR = path.join(import.meta.dirname, 'dictionary', 'nb');
const ACUTE: Record<string, string> = {a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', y: 'ý', æ: 'ǽ', ø: 'ǿ', å: 'ǻ'};

/** «ke-a-RA» is «keará»: the syllable in capitals has the stress. «ch», «z» and «th» are «kh», «s» and «t». */
export function plainSound(sound: string): string {
    let s = sound.replace(/\s*\([^)]*\)/g, '').trim();
    if (/\p{Lu}/u.test(s.slice(1))) {
        s = s.split(' ').map((word) => word.split('-').map((syllable) =>
            /\p{Lu}/u.test(syllable) && syllable === syllable.toUpperCase()
                ? syllable.toLowerCase().replace(/[aeiouyæøå]/, (v) => ACUTE[v]!) : syllable).join('')).join(' ');
    }
    return s.toLowerCase().replace(/ch/g, 'kh').replace(/z/g, 's').replace(/th/g, 't');
}

const stressed = (s: string) => /[\u0301]/.test(s.normalize('NFD'));

/** The way most articles write it; the one that shows the stress when two are as common. */
export function bestSound(sounds: string[]): string {
    const count = new Map<string, number>();
    for (const s of sounds) count.set(s, (count.get(s) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1] || Number(stressed(b[0])) - Number(stressed(a[0])) || a[0].localeCompare(b[0]))[0]![0];
}

if (import.meta.main) {
    type Article = {original: {word: string; sound: string; strongs: string}[]};
    const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => path.join(DIR, f));
    const articles = files.map((f) => [f, fs.readFileSync(f, 'utf-8')] as const).map(([f, text]) => ({f, text, a: JSON.parse(text) as Article}));
    const key = (o: Article['original'][number]) => `${o.strongs} ${o.word}`;
    const all = new Map<string, string[]>();
    for (const {a} of articles) for (const o of a.original) all.set(key(o), [...(all.get(key(o)) ?? []), plainSound(o.sound)]);
    let changed = 0;
    for (const {f, text, a} of articles) {
        for (const o of a.original) o.sound = bestSound(all.get(key(o))!);
        const now = JSON.stringify(a, null, 2) + (text.endsWith('\n') ? '\n' : '');
        if (now !== text) { fs.writeFileSync(f, now); changed++; }
    }
    console.log(`${changed} of ${files.length} articles changed`);
}

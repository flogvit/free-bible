/**
 * The Kingdom Holding translation (bibelen.ai) from the publisher's own spreadsheet:
 * the sheet «Verses», one verse per row, written to `bibles_raw/bibel2026/` as it stands.
 * The translator's comments are in English and become the footnotes of the verse.
 * The licence (CC BY-NC-ND 4.0) allows no changes, so nothing is corrected here: an error
 * in the text goes to the publisher, and the next spreadsheet is read the same way.
 *
 *   bun generate/bibel2026.ts --file ~/Downloads/<the spreadsheet>.xlsx
 */
import {$} from 'bun';
import * as fs from 'fs';
import path from 'path';
import {formatHelp, parseArgs, COMMON_FLAGS, type FlagSpec} from './cli.js';
import {books} from './constants.js';

const OUT = path.join(import.meta.dirname, 'bibles_raw', 'bibel2026');
const SPEC: Record<string, FlagSpec> = {file: {kind: 'string', help: 'the spreadsheet (.xlsx)'}, help: COMMON_FLAGS.help};

const plain = (xml: string) => xml.replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** The cells of each row of a sheet, by the letter of their column. */
export const rows = (sheet: string): Record<string, string>[] => [...sheet.matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map(([, row]) =>
    Object.fromEntries([...row!.matchAll(/<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>(.*?)<\/c>)/gs)].map(([, column, cell]) => [column!, plain(cell ?? '')])));

async function main(): Promise<void> {
    const {flags} = parseArgs(process.argv.slice(2), SPEC);
    if (flags.help || !flags.file) {
        console.log(formatHelp('generate/bibel2026.ts', "reads the publisher's spreadsheet of the Kingdom Holding translation into bibles_raw/bibel2026", SPEC));
        return;
    }
    const [head, ...verses] = rows(await $`unzip -p ${flags.file} xl/worksheets/sheet1.xml`.text());
    if (head?.D !== 'Text' || head.E !== "Translator's comment") throw new Error(`not the sheet «Verses»: ${JSON.stringify(head)}`);
    const names = [...new Set(verses.map(v => v.A!))]; // the books stand in the order of the Bible
    if (names.length !== books.length) throw new Error(`${names.length} books`);
    const chapters = new Map<string, object[]>();
    for (const {A, B, C, D, E} of verses) {
        const bookId = names.indexOf(A!) + 1, chapterId = Number(B), key = `${bookId}/${chapterId}`;
        if (!D?.trim()) throw new Error(`no text in ${A} ${B}:${C}`);
        if (!chapters.has(key)) chapters.set(key, []);
        chapters.get(key)!.push({bookId, chapterId, verseId: Number(C), text: D, ...(E ? {footnotes: [{text: E, source: 'oversettelse', lang: 'en'}]} : {})});
    }
    for (const [key, chapter] of chapters) {
        fs.mkdirSync(path.join(OUT, path.dirname(key)), {recursive: true});
        fs.writeFileSync(path.join(OUT, `${key}.json`), JSON.stringify(chapter, null, 2) + '\n');
    }
    console.log(`${chapters.size} chapters, ${verses.length} verses`);
}

if (import.meta.main) await main();

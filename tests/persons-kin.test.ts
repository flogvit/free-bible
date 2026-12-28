/**
 * bun test tests/persons-kin.test.ts
 *
 * Father and child tell the same (#221): each person's page shows its own side
 * of the family, and a link that only one side has went as a rule to a namesake.
 */
import {test, expect} from 'bun:test';
import * as fs from 'fs';
import path from 'path';

const DIR = path.join(import.meta.dir, '..', 'generate', 'persons');
/** Where the Bible itself gives two readings: the child's page has the other parent. */
const TWO_READINGS = [
    'neri > sjealtiel', // Luke 3:27, and 1 Chronicles 3:17
    'pedaja > serubabel', // 1 Chronicles 3:19, and Ezra 3:2
    'admin > amminadab', // Luke 3:33, and Ruth 4:19
    'ner-kisjs-far-farfar-til-kong-saul > kisj', // 1 Chronicles 8:33, and 1 Samuel 9:1
    'mahol > etan', // 1 Kings 5:11, and 1 Chronicles 2:6
    'mikaja-uriels-datter > abia', // 2 Chronicles 13:2, and 11:20
];

for (const lang of ['nb', 'en']) {
    test(`parents and children tell the same (${lang})`, () => {
        const all = new Map(fs.readdirSync(path.join(DIR, lang)).map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(DIR, lang, f), 'utf-8')).family]));
        const down = [...all].flatMap(([id, f]) => f.children.filter((c: string) => all.get(c).father !== id && all.get(c).mother !== id).map((c: string) => `${id} > ${c}`));
        const up = [...all].flatMap(([id, f]) => [f.father, f.mother].filter(p => p && !all.get(p).children.includes(id)).map(p => `${p} > ${id}`));
        expect([...down, ...up].sort()).toEqual([...TWO_READINGS].sort());
    });
}

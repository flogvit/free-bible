// The address in `[ref:Jes 5:26|Isaías 5:26]` is the site's, and only what is after the bar is
// translated. 120 of the 209 in the Spanish stories were translated too, and led nowhere.
import {expect, test} from 'bun:test';
import * as fs from 'fs';
import * as path from 'path';

const STORIES = path.join(import.meta.dir, '../generate/stories');
const addresses = (file: string) => [...fs.readFileSync(file, 'utf8').matchAll(/\[ref:([^|\]]*)/g)].map((m) => m[1]!);

test('the references in the translated stories lead where the bokmål ones do', () => {
    const wrong: string[] = [];
    for (const language of fs.readdirSync(STORIES).filter((name) => !['nb', 'nn', 'en'].includes(name) && /^[a-z]{2}$/.test(name)))
        for (const file of fs.readdirSync(path.join(STORIES, language)).filter((name) => name.endsWith('.json')))
            if (String(addresses(path.join(STORIES, language, file))) !== String(addresses(path.join(STORIES, 'nb', file)))) wrong.push(`${language}/${file}`);
    expect(wrong).toEqual([]);
});

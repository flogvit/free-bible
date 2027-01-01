/**
 * The words beside the chapters that are a person with a page of their own (#302) lead to that page:
 * the entry gets `"person": "<id>"` in every language. Which words they are is in `dictionary/people.json`.
 * The same name is another person in another chapter, so Claude sees each entry with its chapter.
 */
import './env.js';
import * as fs from 'fs';
import path from 'path';
import {askClaude, week} from './check-prompts.js';
import {getBookName} from './constants.js';
import {int, list, obj, str} from './dictionary.js';

const HERE = import.meta.dirname, LANGUAGES = ['nb', 'nn', 'en'];
interface Entry {word: string; explanation: string; article?: string; person?: string}
const read = <T>(...at: string[]): T => JSON.parse(fs.readFileSync(path.join(HERE, ...at), 'utf8')) as T;
const files = (...at: string[]) => fs.readdirSync(path.join(HERE, ...at)).filter(f => f.endsWith('.json'));

const words = read<Record<string, string>>('dictionary', 'people.json');
const people = files('persons', 'nb').map(f => read<{id: string; name: string; title: string; references?: string[]}>('persons', 'nb', f));
const ids = new Set(people.map(p => p.id));
const entries = files('important_words', 'nb').flatMap(f => read<Entry[]>('important_words', 'nb', f)
    .map((e, n) => ({f, n, e})).filter(({e}) => words[e.word] && !e.person && !e.article));

const size = 200, parts = Array.from({length: Math.ceil(entries.length / size)}, (_, i) => entries.slice(i * size, (i + 1) * size));
await Promise.all(parts.map(async (part, i) => {
    const {links} = await askClaude(`A Bible site has a page for each of these people (id: name, what they are):
${people.map(p => `${p.id}: ${p.name}, ${p.title}`).join('\n')}

Below are words from lists beside the chapters, each with the chapter and its explanation. Give for each number the id of the page for that very person. Look at the chapter: many have the same name. A name or title of God leads to «gud», of Christ to the page for Jesus. Leave "id" empty when the person has no page, when two or more people are meant, or when it is a place, a tribe or a people.

${part.map(({f, e}, n) => `${n + 1}. ${e.word} (${getBookName(Number(f.split('-')[0]), 'nb')} ${f.split('-')[1]!.slice(0, -5)}): ${e.explanation}`).join('\n')}`, obj({links: list(obj({n: int, id: str}))}), 'claude-opus-5-6', 'medium') as {links: {n: number; id: string}[]};
    let linked = 0;
    for (const {n, id} of links) {
        const at = part[n - 1];
        if (!at || !ids.has(id)) { if (at) console.log(`no page: ${at.e.word} (${at.f.slice(0, -5)})${id && `, «${id}» is not one`}`); continue; }
        for (const language of LANGUAGES) {
            const all = read<Entry[]>('important_words', language, at.f);
            all[at.n] = {...all[at.n]!, person: id};
            fs.writeFileSync(path.join(HERE, 'important_words', language, at.f), JSON.stringify(all, null, 2) + '\n');
        }
        linked++;
    }
    console.log(`part ${i + 1}: ${linked} of ${part.length} lead to a person, ${Math.round(week.used * 100)} % of the week`);
}));

/**
 * Gemini through the `agy` command line program: the subscription it is signed in to, no API
 * key and no bill. Used by nynorsk.ts, word4word-fill.ts and important-words-chapter.ts.
 * Waits when the quota is used up; `agy -p "/usage"` says when it opens.
 */
import * as fs from 'fs';
import * as os from 'os';
import path from 'path';

const EMPTY = path.join(os.homedir(), '.cache', 'flogvit-nynorsk', 'empty');
const schema = (item: string[]) => JSON.stringify({type: 'object', required: ['items'], properties: {items: {type: 'array', items: {type: 'object', required: item, properties: Object.fromEntries(item.map((k) => [k, {type: 'string'}]))}}}});

/** A list of items with the given fields, all of them text. */
export async function ask(model: string, prompt: string, item: string[]): Promise<Record<string, string>[]> {
    fs.mkdirSync(EMPTY, {recursive: true});
    for (let turn = 1; ; turn++) {
        const proc = Bun.spawn(['agy', '-p', prompt, '--model', model, '--mode', 'plan', '--sandbox', '--print-timeout', '280s', '--output-format', 'json', '--json-schema', schema(item)], {cwd: EMPTY, stdout: 'pipe', stderr: 'pipe'});
        const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
        try {
            const d = JSON.parse(out), r = d.structured_output ?? d.response, items = (typeof r === 'string' ? JSON.parse(r) : r).items;
            if (Array.isArray(items)) return items;
        } catch { /* told below */ }
        const quota = /quota|exhausted|limit reached|429/i.test(out + err);
        console.log(`${new Date().toTimeString().slice(0, 5)} ${model} ${quota ? 'quota is used up, waits 15 min' : `no answer (${turn})`}: ${(err || out).slice(0, 160).replaceAll('\n', ' ')}`);
        if (!quota && turn >= 4) throw new Error('no answer');
        await Bun.sleep(quota ? 15 * 60_000 : 20_000 * turn);
        if (quota) turn = 0;
    }
}

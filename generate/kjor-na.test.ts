import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {hasKjorNa, releaseKjorNa, requireKjorNa, KJOR_NA_MAX_AGE_MS} from './kjor-na.js';

let dir: string, file: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kjorna-')); file = path.join(dir, '.kjor-na'); });
afterEach(() => fs.rmSync(dir, {recursive: true, force: true}));

describe('the owner\'s word', () => {
    test('no file: exits 75 and says it waits', () => {
        expect(hasKjorNa(file)).toBe(false);
        expect(requireKjorNa(file)).toBe(75);
    });
    test('a fresh file lets the run go on; release removes it', () => {
        fs.writeFileSync(file, '2026-12-01 «kjør nå»\n');
        expect(requireKjorNa(file)).toBeNull();
        releaseKjorNa(file);
        expect(fs.existsSync(file)).toBe(false);
        expect(requireKjorNa(file)).toBe(75);
    });
    test('after 24 hours the word is spent', () => {
        fs.writeFileSync(file, 'x');
        const written = fs.statSync(file).mtimeMs;
        expect(hasKjorNa(file, written + KJOR_NA_MAX_AGE_MS - 1000)).toBe(true);
        expect(hasKjorNa(file, written + KJOR_NA_MAX_AGE_MS + 1000)).toBe(false);
    });
});

// The real entry point with a stub key: it must stop before any API call, whatever the month or stopped.json says.
describe('generate/commentary.ts without the word', () => {
    const run = (extra: Record<string, string> = {}) => Bun.spawnSync(['bun', path.join(__dirname, 'commentary.ts'), '--work', 'mhc', '--language', 'nb'], {
        env: {...process.env, DUX_ANTHROPIC_API_KEY: 'stub-never-called', ANTHROPIC_BASE_URL: 'http://127.0.0.1:9', KJOR_NA_FIL: file, ...extra},
        stdout: 'pipe', stderr: 'pipe',
    });
    test('exits 75 without calling the API, again after a restart', () => {
        for (let i = 0; i < 2; i++) {
            const r = run();
            expect(r.exitCode).toBe(75);
            expect(r.stderr.toString()).toContain('Venter på eierens ord');
        }
    });
    test('with the file it goes past the gate, and the run spends the word', () => {
        fs.writeFileSync(file, '2026-12-01 «kjør nå»');
        const r = run({DUX_ANTHROPIC_API_KEY: '', DUX_ANTHROPIC_API_KEYS: ''});
        expect(r.stderr.toString()).not.toContain('Venter på eierens ord');
        expect(r.stderr.toString()).toContain('mangler');   // stopped at the missing key, still before any call
        expect(fs.existsSync(file)).toBe(false);
    });
});

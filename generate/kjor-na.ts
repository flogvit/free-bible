/**
 * The owner's word before any paid API call (#177).
 *
 * A script that spends the Dux API credit (`DUX_ANTHROPIC_API_KEY(S)`, `~/.dux/keys/*.api`) calls
 * `requireKjorNa()` first. Without `generate/commentary_work/.kjor-na` it exits 75 and says it waits
 * for the owner. The file holds the date and his words, is removed when the run ends, and counts for
 * 24 hours at most. A new month, a missing stopped.json or a restart never lifts it.
 */
import fs from 'fs';
import path from 'path';

export const KJOR_NA_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const WAITING_EXIT = 75;

export function kjorNaFile(env: NodeJS.ProcessEnv = process.env): string {
    return env.KJOR_NA_FIL || path.join(__dirname, 'commentary_work', '.kjor-na');
}

/** Whether the owner has allowed a run now: the file exists and is younger than 24 hours. */
export function hasKjorNa(file: string, now = Date.now()): boolean {
    try {
        const age = now - fs.statSync(file).mtimeMs;
        return age <= KJOR_NA_MAX_AGE_MS;
    } catch {
        return false;
    }
}

/** Null when the run may go on, else the exit code (75) after saying why. */
export function requireKjorNa(file = kjorNaFile(), now = Date.now()): number | null {
    if (hasKjorNa(file, now)) return null;
    console.error(`Venter på eierens ord: ${path.relative(process.cwd(), file)} finnes ikke (eller er over 24 timer gammel). Ingen API-kall er gjort. Eieren sier «kjør nå»; da lages fila med dato og hans ord.`);
    return WAITING_EXIT;
}

/** The run is over: the word is spent. */
export function releaseKjorNa(file = kjorNaFile()): void {
    fs.rmSync(file, {force: true});
}

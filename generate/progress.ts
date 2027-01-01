/**
 * How far each language has come, kind by kind, counted from the files under `generate/`.
 * `build-status.ts` writes the table into README.md and STATUS.md; `progress.test.ts` is red
 * when a kind has been started or finished in a language and the README does not say so.
 */
import {existsSync, readdirSync, readFileSync} from 'fs';
import {join} from 'path';

/** The languages we make, in the order of the table of translations in the README. */
export const PROGRESS_LANGUAGES: Array<{code: string; name: string; bible: string}> = [
    {code: 'nb', name: 'Bokmål', bible: 'osnb'},
    {code: 'nn', name: 'Nynorsk', bible: 'osnn'},
    {code: 'en', name: 'English', bible: 'osen'},
    {code: 'es', name: 'Spanish', bible: 'oses'},
    {code: 'sv', name: 'Swedish', bible: 'ossv'},
    {code: 'fi', name: 'Finnish', bible: 'osfi'},
    {code: 'fr', name: 'French', bible: 'osfr'},
    {code: 'de', name: 'German', bible: 'osde'},
];

interface Kind {
    title: string;
    unit: string;
    /** Directories with one directory per language below them, bokmål being the whole. */
    dirs?: string[];
    /** Where the files of a language are, when it is not `<dir>/<language>`. */
    paths?: (language: string, bible: string) => string[];
    /** What the whole is, when it is not the files in bokmål. */
    of?: 'chapters' | 'verses' | 'Matthew Henry';
}

export const KINDS: Kind[] = [
    {title: 'The Bible', unit: 'chapters', of: 'chapters', paths: (_, bible) => [`bibles_raw/${bible}`]},
    {title: 'Book summaries', unit: 'books', dirs: ['book_summaries']},
    {title: 'Chapter summaries', unit: 'chapters', of: 'chapters', dirs: ['chapter_summaries']},
    {title: 'Background to the chapters', unit: 'chapters', of: 'chapters', dirs: ['chapter_context']},
    {title: 'Background to the books', unit: 'books', dirs: ['book_context']},
    {title: 'People', unit: 'people', dirs: ['persons']},
    {title: 'Themes', unit: 'themes', dirs: ['themes']},
    {title: 'Stories', unit: 'stories', dirs: ['stories']},
    {title: 'Important words', unit: 'chapters', of: 'chapters', dirs: ['important_words']},
    {title: 'Bible dictionary', unit: 'articles', dirs: ['dictionary']},
    {title: 'Insights', unit: 'chapters', dirs: ['chapter_insights']},
    {title: 'Timeline', unit: 'files', dirs: ['timeline']},
    {title: 'Prophecies and gospel parallels', unit: 'files', dirs: ['prophecies', 'gospel_parallels']},
    {title: 'Numbers and what they mean', unit: 'numbers', dirs: ['number_symbolism']},
    {title: 'Days of the church year', unit: 'days', dirs: ['days']},
    {title: 'Confessions of the churches', unit: 'confessions', dirs: ['confessions']},
    {title: 'Reading plans', unit: 'plans', dirs: ['reading_plans']},
    {title: 'Verse of the day, prayers and sermons', unit: 'files', dirs: ['daily_verse', 'verse_prayer', 'verse_sermon']},
    {title: 'Tags', unit: 'files', dirs: ['tags', 'day_tags']},
    {title: '«How are you?»', unit: 'file', paths: language => [`how_are_you/${language}.json`]},
    {title: 'Why one verse leads to another', unit: 'verses', of: 'verses', dirs: ['references']},
    {title: 'Hebrew and Greek word for word', unit: 'verses', of: 'verses', paths: language => [`word4word/tanach/${language}`, `word4word/sblgnt/${language}`]},
    {title: 'Matthew Henry in today\'s language', unit: 'chapters', of: 'Matthew Henry', paths: language => [`commentary/mhc/${language === 'en' ? 'en-modern' : language}`]},
];

/** Directories with a `nb/` that are steps in our work and not something to read. */
export const NOT_READ = ['proofread_number_symbolism', 'proofread_references', 'proofread_stories', 'stories_proposed', 'stories_rejected'];

/** The files at or below a path, relative to it. Hidden files are notes of the scripts. */
function filesOf(path: string, below = ''): string[] {
    if (!existsSync(path)) return [];
    if (path.endsWith('.json') && !below) return ['.'];
    return readdirSync(path, {withFileTypes: true}).flatMap(e =>
        e.name.startsWith('.') ? [] : e.isDirectory() ? filesOf(join(path, e.name), `${below}${e.name}/`) : [`${below}${e.name}`]);
}

export interface Row {title: string; unit: string; whole: number; have: number[]}

export function measure(root: string): Row[] {
    const osnb = join(root, 'bibles_raw/osnb');
    const chapters = filesOf(osnb).filter(f => /^\d+\/\d+\.json$/.test(f));
    // Chapter 0 is his introduction to a book.
    const his = filesOf(join(root, 'commentary/mhc/en')).filter(f => /^\d+\/[1-9]\d*\.json$/.test(f));
    const verses = chapters.reduce((n, f) => n + (JSON.parse(readFileSync(join(osnb, f), 'utf-8')) as unknown[]).length, 0);
    return KINDS.map(kind => {
        const isChapter = kind.of === 'chapters' ? new Set(chapters) : kind.of === 'Matthew Henry' ? new Set(his) : null;
        const files = ({code, bible}: {code: string; bible: string}) => {
            const paths = kind.paths?.(code, bible) ?? kind.dirs!.map(d => `${d}/${code}`);
            const found = paths.flatMap((p, i) => filesOf(join(root, p)).map(f => `${i}/${f}`));
            // By the chapters of the text in question: our Joel has four and our Malachi three, his the other way round.
            return isChapter ? found.map(f => f.match(/(\d+)[-/](\d+)\.\w+$/)).filter(m => m && isChapter.has(`${m[1]}/${m[2]}.json`)).map(m => m![0]) : found;
        };
        const nb = new Set(files(PROGRESS_LANGUAGES[0]!));
        const whole = isChapter ? isChapter.size : kind.of === 'verses' ? verses : nb.size;
        return {title: kind.title, unit: kind.unit, whole, have: PROGRESS_LANGUAGES.map(l => files(l).filter(f => nb.has(f)).length)};
    });
}

/** Finished only when nothing is missing: 99.9 % is 99 %. */
function cell(have: number, whole: number): string {
    if (!have) return '–';
    return have >= whole ? '✓' : `${Math.max(1, Math.floor(100 * have / whole))} %`;
}

export function progressTable(rows: Row[]): string {
    return [
        `| | ${PROGRESS_LANGUAGES.map(l => l.name).join(' | ')} | the whole is |`,
        `|---|${PROGRESS_LANGUAGES.map(() => ':-:').join('|')}|---|`,
        ...rows.map(r => `| ${r.title} | ${r.have.map(n => cell(n, r.whole)).join(' | ')} | ${r.whole.toLocaleString('en-GB')} ${r.unit} |`),
    ].join('\n');
}

const START = '<!-- progress: written by generate/build-status.ts, do not edit by hand -->';
const END = '<!-- /progress -->';

export function progressIn(readme: string): string {
    const from = readme.indexOf(START), to = readme.indexOf(END);
    if (from < 0 || to < from) throw new Error('README.md has lost the marks around the progress table');
    return readme.slice(from + START.length, to).trim();
}

export function withProgress(readme: string, table: string): string {
    progressIn(readme);
    return `${readme.slice(0, readme.indexOf(START) + START.length)}\n${table}\n${readme.slice(readme.indexOf(END))}`;
}

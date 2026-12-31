/**
 * The questions check-text.ts asks, and how it asks them: a fresh `claude -p` on the subscription.
 * eval/proofread/trial.ts uses the same ones, so a trial tests what runs.
 */
type V = {verseId: number; text: string};
const lines = (vs: V[]) => vs.map(v => `${v.verseId}: ${v.text.split('\n\n[^')[0]}`).join('\n');

export const usage = {in: 0, out: 0, calls: 0};
/** How much of the subscription's week is used, 0-1, as the last answer reported it. */
export const week = {used: 0};
const CLI_TOKENS = 1000; // what the command line adds to every call

export async function askClaude(prompt: string, schema: object, model: string, effort: string): Promise<any> {
    // Without the API keys in the environment the command line can only use the subscription.
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ANTHROPIC|DUX)_/.test(k))) as Record<string, string>;
    for (let attempt = 1; ; attempt++) {
        const p = Bun.spawn(['claude', '-p', '--model', model, '--effort', effort, '--tools', '', '--strict-mcp-config', '--setting-sources', '',
            '--no-session-persistence', '--system-prompt', 'Answer the request.', '--output-format', 'stream-json', '--verbose', '--json-schema', JSON.stringify(schema)],
            {stdin: new Blob([prompt]), stdout: 'pipe', stderr: 'ignore', env, cwd: '/private/tmp'});
        const text = await new Response(p.stdout).text(); await p.exited;
        const events = text.split('\n').flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
        for (const e of events) if (e.type === 'rate_limit_event') {
            const w = e.rate_limit_info?.unifiedWindows ?? {};
            if (w.seven_day) week.used = w.seven_day.utilization;
            if (e.rate_limit_info?.status === 'rejected') throw new Error(`usage limit reached (${e.rate_limit_info.rateLimitType}), open again ${new Date(e.rate_limit_info.resetsAt * 1000).toISOString()}`);
        }
        const r = events.find(e => e.type === 'result');
        if (r && !r.is_error && r.structured_output) {
            const u = r.usage;
            usage.in += Math.max(0, u.input_tokens + u.cache_creation_input_tokens + u.cache_read_input_tokens - CLI_TOKENS); usage.out += u.output_tokens; usage.calls++;
            return r.structured_output;
        }
        const why = `${r?.subtype ?? 'no answer'} ${String(r?.result ?? '').slice(0, 200)}`;
        if (attempt >= 3 || /limit/i.test(why)) throw new Error(why);
        await Bun.sleep(5000 * attempt);
    }
}

export const finding = (extra: object, req: string[]) => ({type: 'object', properties: {findings: {type: 'array', items: {type: 'object', properties: {
    ...extra, verseId: {type: 'integer'}, quote: {type: 'string'}, replacement: {type: 'string'}, type: {type: 'string', enum: ['error', 'grammar']}, reason: {type: 'string'},
}, required: [...req, 'verseId', 'quote', 'replacement', 'type', 'reason'], additionalProperties: false}}}, required: ['findings'], additionalProperties: false});

export const CHECK = (std: string, reasonIn = 'Norwegian') => `Check every verse against the original, one by one:
1. Meaning: nothing omitted, nothing added, nothing changed. Watch negations, numbers, names, gender, who does what to whom, tense, whole clauses that are missing, and questions turned into statements.
2. Language: every word is spelt and inflected by the current official written standard of ${std}. An archaic pronoun case, a word or form that belongs to another written standard, a wrong gender or agreement, a misspelling: each is an error, also where the sentence is easy to understand.

Report errors only. A faithful and correct verse is left alone even if you would have worded it differently; free, natural wording is intended.

For each error: "quote" is the exact passage as it stands in the translation, character for character and just long enough to occur once in the verse; "replacement" is what it should say (for a missing clause: quote the word before it and repeat that word with the clause added); "type" is error for meaning, grammar for language; "reason" names the error in one short sentence in ${reasonIn}.`;
export const NOTES: Record<string, string> = {
    osnn: `

Official nynorsk today, where errors are common:
- Object forms: han → han (never «honom»), ho → ho/henne, de → dykk, dei → dei. «Lat dykk», not «lat de».
- A thing or an animal is referred to by its grammatical gender: ein stein … han, ei bok … ho, eit hus … det.
- The possessive and the adjective follow the gender of the noun: sin / si / sitt / sine. Look the gender up in your memory of Nynorskordboka, not in bokmål.
- The participle of strong verbs and of verbs in -gjera, -seia, -leggja agrees with the subject after vera, verta, bli: han vart kalla, ho er skriven, dei er komne, han vart rettferdiggjord, det vart gjort.
- Words and forms from bokmål (ikke, noe, hvem, -ene, -het) and misspelt or invented words.`,
    osnb: `

Official bokmål today, where errors are common: words written apart that are one word, or the other way round; the gender of the noun in article, possessive and adjective; words and forms from nynorsk; misspelt or invented words; quotation marks that open or close in the wrong verse.`,
    osen: `

This text is in American English (honor, toward, plow), with straight quotation marks: "…" for a speech, '…' for a speech inside it. The divine name is «the LORD», and Lord stands for Adonai and Kyrios. Where errors are common: a speech over several verses that closes and opens again in the middle, or never closes; agreement and tense; a word from the original left out because the sentence reads well without it; a pronoun that points to the wrong person. Spelling a name in another accepted way is not an error unless the same person or place is spelt in two ways.`,
    osfi: `

This text is in Finnish as it is written today (yleiskieli), for a grown-up who reads aloud, not the Bible-Finnish of 1776 or 1933. A speech is marked with ”…” (the same mark at both ends) and ’…’ inside it. The divine name is «HERRA» (Adonai JHVH: Herra HERRA; HERRA Sebaot), and Herra stands for Adonai and Kyrios. Pronouns for God are lower case. Names have one Finnish form in the whole Bible and are inflected in the Finnish way: a name is not an error unless it is another person or place. The small connecting words of the source (γάρ, δέ, οὖν, כִּי) may be carried by sillä, by -han/-hän, by the order of the sentences or by nothing: that is an error only when the reasoning is lost. Where errors are common: the case of the object (genitive or partitive), a missing possessive suffix, agreement of verb and subject, hän where it is not clear who is meant (Finnish has no he and she), a Swedish or Norwegian word order, a speech over several verses that never closes, a word from the original left out because the sentence reads well without it.`,
    osfr: `

This text is in French as it is written today, for a grown-up who reads aloud. A speech is marked with « … », with a no-break space inside the marks, and “…” for a speech inside it; there is a no-break space before : ; ! and ?, and the apostrophe is ’. Keep those characters in what you write. «tu» to one, also to God, «vous» to several. A story is told in the passé simple with the imparfait, a speech in the passé composé. The divine name is «le SEIGNEUR» (Adonai JHVH: le Seigneur DIEU; Sebaot: le SEIGNEUR des armées), and le Seigneur stands for Adonai and Kyrios. Names have one French form in the whole Bible (Moïse, Ésaïe, Élisée, Capernaüm): a name is not an error unless it is another person or place. Where errors are common: agreement of the participle, son, sa and leur where it is not clear whose, a negation without ne, tu and vous mixed in one speech to the same person, the sequence of tenses, a speech over several verses that never closes, a word from the original left out because the sentence reads well without it.`,
    osde: `

This text is in German as it is written today (dass, muss, but ß after a long vowel), for a grown-up who reads aloud, not the Bible-German of Luther. A speech is marked with „…“ and ‚…‘ inside it. Keep those characters in what you write. «du» to one, also to God, «ihr» to several, both in lower case, and never «Sie». A story is told in the Präteritum, a speech may use the Perfekt. The divine name is «der HERR» (Adonai JHVH: der Herr, der HERR or Gott, der HERR; Sebaot: der HERR Zebaot), and Herr stands for Adonai and Kyrios. Names have one German form in the whole Bible: a name is not an error unless it is another person or place. The small connecting words of the source (γάρ, δέ, οὖν, כִּי) may be carried by denn, doch, nämlich, by the order of the sentences or by nothing: that is an error only when the reasoning is lost. Where errors are common: case after a preposition or in an apposition, the gender a pronoun takes (er, sie, es) where it is not clear who or what is meant, du and ihr mixed in one speech to the same person, the Konjunktiv in reported speech, a separable verb whose last part is missing, a speech over several verses that never closes, a word from the original left out because the sentence reads well without it.`,
    ossv: `

This text is in Swedish as it is written today (Svenska Akademiens ordlista), for a grown-up who reads aloud: «sade», «ska», «inte», «du» to everybody. A speech is marked with ”…” and ’…’ inside it. The divine name is «HERREN» (Adonai JHVH: Herren HERREN), and Herren stands for Adonai and Kyrios. Names have one Swedish form in the whole Bible, without sh and ch (Elisa, Silo, Sikem, Basan, Simei, Rakel, Abisai, Filippus, Tyros, Dareios): a name is not an error unless it is another person or place. Where errors are common: a Norwegian or Danish word or word order, en and ett, the definite adjective, sin against hans and hennes, a speech over several verses that never closes, a word from the original left out because the sentence reads well without it, a pronoun that points to the wrong person.`,
    oses: `

This text is in Spanish as it is written in Latin America: ustedes for the plural everywhere, tú for one person. A vosotros, os, vuestro or a verb form that goes with them (sois, haced) is an error: correct the whole verse to ustedes. The divine name is «el Señor», never «SEÑOR» and never Yahvé or Jehová. A speech is marked either with a dash that opens it (—No temas) and is not closed at the end, or with «…», and “…” inside «…»: both are right, and one is not to be changed to the other. A dash needs no closing mark; a « does. In Spanish the period stands after the closing mark (…contigo».). Leísmo with le/les for a male person is allowed. Where errors are common: agreement in gender and number, the sequence of tenses, the personal a, a missing opening ¿ or ¡, a word from the original left out because the sentence reads well without it, a pronoun or an unstated subject that points to the wrong person.`,
};
/** One text beside a translation already checked: the other one is a witness, not a standard. */
export const witnessPrompt = (language: string, notes: string, b: number, c: number, src: V[], cur: V[], witness: V[]) => `You are proofreading a Bible translation into ${language}, made for reading aloud. Beside it stands a Norwegian translation made separately from the same original.

${CHECK(language, language)}${notes}

Compare the two: where they say different things, find out from the original which one is wrong. The Norwegian is only a witness, it can be the one that is wrong, and where they agree they can both be wrong. Report errors in the ${language} text only.

Book ID: ${b}, Chapter: ${c}

${src.map(o => `${o.verseId}\nORIGINAL: ${o.text}\n${language}: ${cur.find(v => +v.verseId === +o.verseId)?.text.split('\n\n[^')[0] ?? ''}\nNorwegian: ${witness.find(v => +v.verseId === +o.verseId)?.text.split('\n\n[^')[0] ?? ''}`).join('\n\n')}`;
export const compactPrompt = (language: string, notes: string, b: number, c: number, src: V[], cur: V[]) => `You are proofreading a Bible translation into ${language}, made for reading aloud.

${CHECK(language, language.startsWith('Norwegian') ? 'Norwegian' : language)}${notes}

Book ID: ${b}, Chapter: ${c}

ORIGINAL:
${lines(src)}

TRANSLATION:
${lines(cur)}`;
export const pairPrompt = (b: number, c: number, src: V[], nb: V[], nn: V[]) => `You are proofreading two Bible translations, one into Norwegian bokmål (nb) and one into Norwegian nynorsk (nn), both made for reading aloud. They were made separately from the same original.

${CHECK('its own language, bokmål for nb and nynorsk for nn')}${NOTES.osnb}${NOTES.osnn}

Compare the two with each other as well: where they say different things, find out from the original which one is wrong — it can also be both. Where they agree they can still both be wrong. "text" says which translation the error is in.

Book ID: ${b}, Chapter: ${c}

${src.map(o => `${o.verseId}\nORIGINAL: ${o.text}\nnb: ${nb.find(v => +v.verseId === +o.verseId)?.text.split('\n\n[^')[0] ?? ''}\nnn: ${nn.find(v => +v.verseId === +o.verseId)?.text.split('\n\n[^')[0] ?? ''}`).join('\n\n')}`;

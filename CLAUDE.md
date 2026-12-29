# free-bible

Bible translations produced with LLMs, plus a canonical verse-numbering layer (KVN) that
lets any translation be cross-referenced against any other.

## What this project is — and is not

free-bible is **not** trying to produce *the correct* translation. It is a transparency
layer over the source text: the web interface lets a reader bring up the Hebrew/Greek,
see it explained, and judge for themselves. Any translation is only *one of the versions*
you could produce.

Consequences that are easy to get wrong:

- **Variation between renderings is a feature, not drift.** Two valid ways to render the
  same Hebrew are two things a reader can choose between. Do not build glossaries or
  cross-chapter term-consistency enforcement — that removes the product.
- **`versions[]` on a verse is user-facing depth**, not internal bookkeeping. It holds the
  alternatives. It also stops the proofread swinging back and forth, so entries stay even
  when the earlier reading was wrong — `versions[].alternative` decides what readers see.
- **The only quality metric is faithfulness to the source, per verse, in chapter context.**
- **Chapter is the translation unit** and the reason is good: sentences almost never cross
  a chapter boundary, so a chapter gives the coherence verses need. Don't propose
  book-level or corpus-level units.

## Translations

| translation | language | style | notes |
|---|---|---|---|
| `osnb` | Norwegian bokmål | oral | |
| `osnn` | Norwegian nynorsk | oral | |
| `osen` | English | oral | |

Naming: the base form is the language code. Variants take a suffix (`osnb-child`). Never a
running number — `osnb2`/`osnn1`/`osnb1` were renamed away 2026-07-26 and osnb1 deleted.

Norwegian publisher prefixes: `nb` is **Norsk Bibel** (nb88_nb, nb94_nn); Bibelselskapet
is `dnb` (dnb30, dnb2011_nb, dnb1978_nb, dnb2024_nb, dnb2024_nn). Translation and KVN-mapping
names are written out in full with language suffix — `kvn/mappings/<translation>.ukvn.json`
matches the translation name exactly; old short names (`dnb2024`, `nb1978`) resolve via
`LEGACY_ALIASES` in `kvn/src/ukvn-types.ts`.

Style lives in `constants.ts` → `bibleStyles`, not in a CLI default. A forgotten `--style`
would silently produce text against the wrong brief, and the style is not recorded in the
verse data, so the mistake could not be found afterwards.

All three follow **Hebrew/Greek versification** (Joel has 4 chapters, Jonah 1 has 16
verses), not the common European numbering. Their KVN mappings are therefore identical.

## Data layout

```
generate/bibles_raw/<translation>/<book>/<chapter>.json   verses, 1..66 / 1..n
generate/bibles_raw/<translation>/meta.json               editorial metadata
generate/bibles_raw/<translation>/license.json            licence — required, or the
                                                          translation is silently left out
                                                          of translations/index.json.
                                                          `verification.status: confirmed`
                                                          is the only state that may be
                                                          published (docs/open-bibles/README.md)
kvn/mappings/<translation>.ukvn.json                      canonical numbering ↔ this
                                                          translation
```

A verse:

```jsonc
{
  "bookId": 1, "chapterId": 1, "verseId": 2,
  "text": "...",
  "versions": [                    // earlier readings, newest last
    { "text": "...", "type": "suggestion", "severity": "minor",
      "explanation": "...",
      "alternative": true }        // true = a valid choice to show the reader
  ],
  "footnotes": [ { "text": "...", "source": "oversettelse" } ],
  "textChecked": true,             // per-verse proofread resume marker
  "checked": { "length": "3:214", "changed": "3:214" }   // batch proofread resume markers
}
```

Resume markers are `versions.length:text.length`. Anything that changes the verse
invalidates them, so a cleared verse is re-checked automatically when it needs to be.

Footnote `source` values are Norwegian (`oversettelse`, `lingvistisk`, …) in **every**
language. They are shared identifiers, not display text — the footnote *text* is written in
the translation's own language. Most other enums are English (`type`, `severity`, `era`).

## Pipeline

`generate/bible.ts` — translate, then proofread with `--proofread`, which writes its
corrections into the text. The model is `bibleModel` in `constants.ts` (Opus 5.5), picked by
the model test below. `--method` chooses how to proofread:

- **`retranslate`** (the default) translates the chapter again from the source and lets a
  blind judge (A/B drawn per verse) compare the fresh reading with the current one. It
  replaces a verse only where the current reading has an *error* the fresh one lacks —
  never on taste. On the model test, Opus 5.5 fixed 25–26 of 30 known errors this way
  against 16–17 for `batch`, at $0.0040 per verse ($123 per translation, one pass). The
  verdicts are saved to `proofread/<bible>/<book>/<chapter>.retranslate.json` first;
  `--dry-run` stops there, and the next run uses them without paying again. The replaced
  reading goes to `versions[]` as with `batch`; a fresh reading the judge did not pick is
  kept in that sidecar file only. It writes no footnotes.
- **`batch`** sends the chapter in a few calls and gets back only the findings, in a
  feedback loop until the chapter scores `--min-score` or the rounds run out. **This is
  the method that produced osnb** (99.2% of its chapters predate per-verse mode) and it is
  6.6× cheaper than per-verse — the cheapest mode, but see the model test below for what
  it misses.
- **`per-verse`** reviews each verse with its neighbours, in two phases (text, then
  footnotes). Thorough but expensive; `--text-only` skips the footnote phase.

Measured with Claude Opus 5 ($5/$25 per MTok), per verse and for the whole bible:

| step | per verse | bible |
|---|---|---|
| translation | $0.0022 | $70 |
| batch proofread, stops at score 8 | $0.0055 | $171 |
| batch, 3 forced rounds | $0.0168 | $524 |
| per-verse, text only | $0.0364 | $1,135 |

Re-translating a verse is ~1/16 the cost of proofreading it. Batch API (untried) would
halve any of these.

**osnb and osnn are checked with `generate/check-text.ts`**, on the owner's Claude subscription and
not the API (#205): three readings per chapter, then one ruling with Norsk Ordbank at hand, which
also corrects grammar. Findings and refusals are kept in `proofread/check/`. How to run it:
`docs/running-jobs.md`.

**When a new model arrives**, run `bun generate/eval/proofread/run.ts --model <id>`. It runs
both proofread modes through the production code above over eight frozen chapters with 30
known errors (13 real, 17 planted) and prints the new model next to every model tested
before. If it wins, change `bibleModel` in `constants.ts`. The batch
proofread's history rule («NEVER suggest text that matches ANY previous version») is why
it misses every «honom» in osnn: an earlier round introduced them, and the rule forbids
the fix.

Targeted second passes over the `batch` method, both free to re-run because they write
resume markers:

- `--check-length` re-examines verses whose text is now much shorter than an earlier
  version. **This catches a real and repeated failure**: the model returns only the phrase
  it was focused on in `suggested`, dropping the rest of the verse. 97 verses in osen were
  truncated this way, including the whole divine speech in Genesis 28:13. A length guard
  (`MIN_LENGTH_RATIO`) now rejects such suggestions at write time.
- `--changed-only [types]` re-examines verses already changed, optionally filtered by
  type. Targets pull in their neighbours, marked `[context only]` in the prompt.

## KVN

**Read `kvn/README.md` before touching anything under `kvn/`** — it documents the
architecture (osmain as the pivot every translation maps through), the part-field for
sub-verses, the Type A/B/C psalm deviations, and the exact osmain↔osnb differences (62
psalms, 33 versification pairs, 8 merges). `kvn/BOUNDARY-VERSE-ISSUES.md` lists osmain's
known bad boundary verses. A PreToolUse hook in `.claude/settings.json` blocks the first
edit under `kvn/` each session as a reminder; that hook exists because this was
rediscovered empirically once instead of read.

osmain's *numbering* is not sacred — it exists to keep mapping files small by resembling
the majority of translations. What matters is that every verse in every translation has a
slot in osmain and round-trips: translation → osmain → translation returns the same verse.
Verses missing from osmain are defects to fix by extending osmain.

`kvn/` is the canonical verse-numbering layer. A mapping maps **canonical → that
translation's numbering**: `kvnFrom` "1 Mos 31:55" → `tkvnFrom` "1 Mos 32,1" for a
translation following the Hebrew. Use `CrossMapper` from `kvn/src/ukvn.ts` — do not
reimplement versification. Scripts that need it must run under `bun`.

`kvn/tests` (6,400+) is the safety net; run `bun test` in `kvn/` after touching
mappings or data.

`tests/mapping-integrity.test.ts` checks **structure only** — valid book ids, no
duplicates, no cross-book maps. Nothing verifies that a mapped entry points at
corresponding *text*. That gap is real: osnn's mapping was missing 21 of 26 Joel entries
and pointed Jonah 1:17 at the wrong verse, and every structural test passed.

**That gap is what `kvn/scripts/verify-text.ts` closes** — it reads the text instead
of counting numbers. Run `kvn/scripts/run-verification.sh` (see `kvn/README.md` →
*Verifisere mappingene mot teksten*). Two things are easy to get wrong:
`check-mapping-coverage.ts` must run first — it finds, for free, the 168k verses
where the lookup cannot succeed at all — and the five passes must run one at a
time, because two models resident at once takes throughput from 3.5 s/verse to 11.

## Scripts: live, one-off, and dead

**Two documents, and the split between them is the point.** `STATUS.md` says *what is
missing* — it is generated by `generate/build-status.ts` from the data itself, because
hand-maintained coverage numbers were wrong the same day they were written (the old
`lokale-jobber.md` said 911 of 1,189 chapters while the number was 1,178, and issue
titles still say 301). Never write a coverage number into prose; regenerate instead.
`docs/running-jobs.md` says *how to run* — models, memory, adoption, concurrency — and
carries no counts at all.
The Matthew Henry job *uses up the monthly API budget and waits* — normal, never reported, never a reason to
offer more budget, speed or accounts — «vi bruker opp api budsjettet jeg får hver måned. Helt uinteressant å få den
meldingen» (owner, 2026-11-30; `docs/running-jobs.md` → *The budget*). **It never starts itself, not even
on the 1st:** `generate/kjor-na.ts` makes every script on the Dux API key exit 75 unless the owner has said «kjør nå»
and `generate/commentary_work/.kjor-na` exists — «meg jeg sier i fra når de skal kjøres» (owner, 2026-12-01, API balance -$24.37).


Live and used regularly: `bible.ts`, `translate.ts`, `references.ts`,
`references-semantic.ts`, `eval-judges.ts`, `chapter-tags.ts`, `bible-persons.ts`, `build-translations-index.ts`
(regenerate after any `meta.json`/`license.json` change), `glossary.ts`, `triage.ts`,
`commentary.ts` (old commentaries into today's language, through the Batches API — see
`docs/running-jobs.md` → *Matthew Henry into bokmål*; it reads SWORD modules with `sword.ts` and
checks references with `refcheck.ts`).

Under `kvn/scripts/`: `run-verification.sh` (entry point), `check-mapping-coverage.ts`,
`verify-text.ts`, `verify-text-report.ts` — the text verification of the mappings.

Known stale, do not trust without reading:

- `generate/word4word/` is only correct for `tanach` and `sblgnt`. The `osnb1` directory
  was wrong and was deleted.

`kvn/scripts/build-osnb-mapping.ts` was **deleted** 2026-07-31 (#58). The warning here <!-- dux-drift: ignore -->
understated it: it did not produce an identity mapping, it wrote a different *schema*
entirely — `books[book][chapter] = {max, missing}` instead of the `map: [...]` entry list
`UkvnMapper` reads — so running it would have made every osnb lookup fail, not merely
return the wrong verse. `kvn/mappings/osnb.ukvn.json` was checked and is intact: 1 640
entries, none of them identity. The live generator is `build-mapping.ts`.

Local models: `constants.ts` → `taskModels` sets a **preferred** model per task;
`OLLAMA_MODEL` pins it. Small models handle per-verse yes/no work so the machine stays
usable; the large one is for overnight jobs. `gemma*` is held back from **open** schemas
only — unbounded arrays, free-text fields (`openSchema: false`). It handles closed ones
fine: measured 64/64 valid answers on the four-value enum in `verify-text.ts`, catching
more than it did without the schema. `isClosedSchema` in `llm.ts` draws the line, and
`bun test` covers it.

**Two jobs must never want different models at once.** Ollama keeps one runner, and
qwen3.5:122b (81 GB) plus qwen3.5:27b (17 GB) do not fit side by side on 128 GB — so it
reloads on *every call*: measured 17–19 s for the 122b runner, ~6 s for 27b, with a cold
prompt cache each time (`task 0` in `~/.ollama/logs/server.log`). That is what made
`translate.ts` take 179 s per file on 2026-07-30 while `important-words-chapter.ts` ran
alongside it.

`resolveLocalModel` in `llm.ts` handles this: it asks `/api/ps` what is already loaded and
uses that model instead when it ranks at or above the task's preference in
`localModelRanking`. Both jobs then share one runner and the requests queue. The rule only
ever upgrades, so a tag job cannot drag a translation down onto 27b, and a model that isn't
in `localModelRanking` is never adopted. `OLLAMA_NO_ADOPT=1` turns just the adoption off.

Pass `task:` to `callWithRetry`/`call`/`callOllamaRaw`, not `model:` — `model:` is a pin and
skips adoption. Scripts that pass neither get `ollamaModel` as before. Scripts that record
which model ran (`triage.ts`, `song-references.ts`) must resolve it themselves via
`resolveLocalModel` and store *that* value.

**Local triage does not work for judging translation quality** — measured recall against
Claude's actual corrections was 31% (qwen3.5:27b) and 8% (qwen3.6:35b). Both miss exactly
the valuable class: Hebrew morphology, cross-verse term consistency. Deterministic checks
(regex, length, verse counts) are the part of the local layer that pays off.

## Conventions

- `bun`, never `node`/`npx tsx`. Bun runs `.ts` and `.mjs` side by side, so a
  half-converted tree is fine — but `bun` does **not** typecheck, so `tsc --noEmit`
  runs before `bun test` in both `package.json`.
- **`generate/`'s root is code; data goes in a subdirectory.** The root holds the
  ~58 scripts and nothing else — output belongs under `generate/<name>/`, input
  under `generate/data/`. `tests/generate-rot.test.ts` enforces it with a suffix
  allowlist (`.ts`, `.md`), because the alternative is a list of known offenders
  that nobody maintains. This is what #107 was: eleven `eval_*.json` from one
  tuning day left in the root by a script writing to `__dirname`, until no one
  could tell a program from a measurement.

  **The scripts themselves stay at `generate/<name>.ts`** — not moved down into
  `generate/scripts/`. That path is the interface: 274 `bun generate/…` command <!-- dux-drift: ignore -->
  lines — 39 in the docs, 235 in the scripts' own `--help` examples, which is
  what an operator actually pastes — and 149 `__dirname`-relative data paths
  across 39 scripts that would each need a `..` added. A missed one does
  not fail; it writes bible data one directory off. The reward is a shorter
  `ls`, and it is not worth that trade. `parse-lesetekster.ts` stays here for the
  same reason it never belonged in `kvn/`: it reads `external/dnk/` and writes
  `generate/dnk_lesetekster/`, and touches no numbering code — two `kvn/` tests
  read its *output*, which makes them consumers, not owners.
- **Two kinds of test, two places.** A test of a module lives next to it
  (`generate/cli.test.ts`); a test of *the repository* — docs, tracked files,
  cross-directory invariants — lives in `tests/`. The distinction is what to do when
  a directory is renamed: the first moves with its module, the second does not move
  at all. `tests/` is on `bun test`'s path, so a guard put there runs; that is the
  whole point of the split, since a test nobody discovers passes silently.
- `bun test` scans the whole tree, with `external/`, `generate/bibles_raw/`,
  `node_modules/` and `kvn/` cut out in `bunfig.toml` (`pathIgnorePatterns`). Do not
  narrow `root` to one directory instead — that hides every test outside it. `kvn/`
  is excluded because it has its own suite and tsconfig: `bun run test:all` runs both.
- **Every filename the docs name must exist**, and `tests/docs-filnavn.test.ts`
  enforces it. The `.mjs`→`.ts` rename left CLAUDE.md pointing at nine files that were
  gone and `docs/running-jobs.md` at nine more — including `bun triage.mjs osnb`, a
  command an operator is meant to paste. The guard is structural (any backticked
  filename must resolve, whatever the suffix), so the next rename is caught too.
  Deliberate non-existence — a deleted script, a quoted error message — goes in
  `BEVISST_BORTE` with a reason.
- **As few npm packages as possible — ideally none.** If a dependency would only save a
  few lines, write those lines instead. Bun covers a lot of what used to need a package
  (`.env`, test runner, TypeScript with no build step). The exception is a real client for
  an external API: `@anthropic-ai/sdk` stays, because hand-rolling the Messages API with
  retry and streaming is not "a small thing".
- Never `cp`/`mv` over an existing file without asking.
- Data fixes: prefer fixing them by hand over writing a script — scripts against bible data
  have repeatedly caused errors here.
- Docker is off limits; the local database is started manually.

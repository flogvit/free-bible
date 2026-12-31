# Supporting material for a new translation

Once the Bible text is in place ([new-translation.md](new-translation.md)),
everything that makes it usable in the interface is still missing. That is **36
output directories** under `generate/`.

**How much of it is missing is in [STATUS.md](../STATUS.md)**, generated from the
data — coverage numbers should not be written by hand anywhere, including here.
The flags are in [skript.md](skript.md), and how to run a job is in
[running-jobs.md](running-jobs.md).

---

## Two ways in, and they are easy to confuse

**Generating** produces the content afresh, in the translation's own language,
from the Bible text. **Translating** takes existing Norwegian content and
translates it with `translate.ts`.

Which one applies is not a free choice per directory — it depends on whether the
content is *derived from the text* (generate) or *written about the text*
(translate). Cross references are generated, because which verses belong together
is a property of the text. Summaries are translated, because they are prose about
the content.

### The translation route

```bash
bun generate/translate.ts --language en --status      # what is left
bun generate/translate.ts --language en --dry-run     # without writing
bun generate/translate.ts --language en
```

The order is `CONTENT_DIRS` in `translate.ts`, and **`references` is last on
purpose**: 10,000+ files and a multi-day run.

> ### The trap that broke 1,869 person files
>
> `keepKeys` in `CONTENT_DIRS` lists the fields that are **machine values and
> must not be translated**. `relatedPersons`, `siblings` and `children` are id
> references, not names — but they were not in the list. The model translated
> them into display names: `paulus` became `Paul`, `johannes-apostel` became
> `John the Apostle`.
>
> **1,869 of 2,029 English person files ended up with reference fields that could
> not be looked up.** `father`, `mother` and `spouse` were in the list and were
> undamaged — that difference is what exposed it.
>
> If you add a directory to `CONTENT_DIRS`: go through every field and ask
> whether it is something a *human* reads or something *code* looks up.

### Groups of people

The apostles, the Pharisees, the Levites and the others are person files too, with
two fields more:

- `kind: "group"`
- `members`: the ids of those we know by name, in the order they are shown. It can
  be empty: Luke does not name the seventy-two.

`references` are the verses the **group** is in, not every verse with the word:
«disciples» can be John's, and «twelve» can be baskets. When you add a group, write
it in both `nb` and `en` with the same ids and verses, and run
`bun test tests/persons-groups.test.ts`. The files are written by hand;
`bible-persons.ts` does not make them.

---

## Dependencies

The order is not free. What has to come first:

| this | before this | because |
|---|---|---|
| `generate/days/` (`days.ts`) | `day-tags`, `days-mentions` | both read the day definitions |
| embeddings (`embeddings.ts`) | `references-semantic` | semantic search needs the vectors |
| the Bible text, finished | everything else | they all read `bibles_raw/<name>/` |
| `persons` generated | `persons-reconcile*` | reconciliation needs something to reconcile |
| the KVN mapping | `references` | reference addresses are validated against the numbering |

> **`bun generate/days.ts` deletes `references[]`.** The script writes each of
> the 48 day files in full, with only the ten fields it knows about. 31 of them
> have an eleventh — `references[]`, 103 references in all — that **no generator
> produces**: they arrived in `2bf7bdc8e` and exist only on disk. A run is
> therefore not a regeneration but a deletion without an error message, and it
> propagates to `days/en/` the next time `translate.ts` runs.
>
> Issue #108 fixed this happening merely on *import*. That a deliberate run still
> does it is unresolved — the warning is in `--help`, but the script does not
> preserve the field.

---

## The directories

### Generated from the Bible text

| directory | script | note |
|---|---|---|
| `references` | `references.ts` | cross references (#31) |
| `references` | `references-semantic.ts` | semantic finds — bge-m3 plus LLM verification, surfacing parallels that are not in the standard reference works |
| `tags` | `chapter-tags.ts` | chapter tagging (#32) |
| `day-tags` | `day-tags.ts` | day tagging |
| `days-mentions` | `days-mentions.ts` | mentions of days and feasts per verse (#33) |
| `days` | `days.ts` | the day definitions themselves — **see the warning above** |
| `persons` | `bible-persons.ts` | person profiles |
| `persons` | `persons-reconcile*.ts` → `persons-audit.ts` → `persons-apply-*.ts` | reconciliation: propose → a human looks → write |
| `stories` | `scan-stories.ts`, `stories.ts` | systematic scan, then generation |
| `number-symbolism` | `number-symbolism.ts` | number symbolism |
| `important_words` | `important-words-chapter.ts` | important words, written in the three languages at once (#273) |
| `word4word` | `word4word-fill.ts`, `word4word.ts` | word-for-word. **Only correct for `tanach` and `sblgnt`**. `word4word-fill.ts` finds the verses that do not have all their words, and explains them |
| `verse-translation` | `verse-translation.ts` | notes per verse |
| `chapter_summaries`, `book_summaries` | `chapter-summary.ts`, `book-summary.ts` | |
| `chapter-context`, `book-context` | `chapter-context.ts`, `book-context.ts` | |
| `reading_plans` | `build-reading-plans.ts` | configuration in `reading-plans-config.ts` |
| `songs` | `song-references.ts` | song → verse (#8) |

### Translated from Norwegian

Every directory in `CONTENT_DIRS`, in that order — see `translate.ts`.

### What a reader types — `search_words`

The search on bible.flogvit.com finds what people call things, not only what the text
says. This is written by hand; no script makes it.

| file | what it is |
|---|---|
| `generate/search_words/passages.json` | the passages people know by a name: an id, the place (Hebrew numbering, as `osnb`), and the slug of the story about it when there is one |
| `generate/search_words/<lang>.json` | `names`: what each of those passages is called, the usual name first; `same`: words that mean the same; `endings`: what a word can end with; `common`: words that say nothing about what is looked for |

It is for FINDING, never for translating: `same` puts «fortapt» and «bortkommen»
together because a reader mixes them, not because a translation should.

**To add a name:** write it in every language file where people use it. Capital letters
and commas do not matter to the search. **A new passage** also gets a line in
`passages.json` and a name in all eight files.

**To add words to `same`:** only words that can stand for each other wherever they are
used. A word that also means something else fills the answer with verses about that:
«får» is a sheep and also «gets», so it is not with «sau». An irregular form
(«bortkomne») is written out; a regular ending is not needed.

`bun test tests/search-words.test.ts` checks that every place and story exists and that
the languages have the same passages. The site gets it with the ordinary import.

### Chosen and written by hand

These have no script that makes them, and need none (#39). Each is a chosen set, and is whole as it
stands: a chapter without a file is a chapter that has nothing of the kind, not a gap.
They are translated like the rest.

| directory | what it is | to add one |
|---|---|---|
| `chapter_insights` | a panel for a chapter with a shape of its own: the days of creation, the table of nations, the parables of Matthew 13 | write `nb/<book>-<chapter>.json`, with the `type` of one that looks like it |
| `timeline` | the events, the books and the world around them | add to the file in `nb/` it belongs to |
| `daily_verse` | the verse of the day, one file for each year | a new file in `nb/` before the year begins |
| `verse_prayer`, `verse_sermon` | four prayers and five short sermons, shown at their verses | write `nb/<book>-<chapter>-<verse>.txt` |

Then `bun generate/translate.ts` and `bun generate/nynorsk.ts` with the directory.

### Deliberately not translated

`proofread_*`, `stories_proposed`, `stories_rejected` — internal pipeline
artefacts.

---

## What can run locally

`docs/running-jobs.md` is the reference. Two things from it that are easy to
miss:

**Most scripts go to the Claude API if you forget `--local`.** Three are always
local regardless: `song-references`, `days-mentions` and `persons-reconcile*`.

**Local triage is not good enough to judge translation quality.** Measured recall
against Claude's actual corrections was 31% (qwen3.5:27b) and 8% (qwen3.6:35b),
and both miss exactly the valuable class: Hebrew morphology and consistency of
terms across verses. The **deterministic** checks — regular expressions, length,
verse counts — are where the local layer pays off.

**Two jobs must never want different models at the same time.** Ollama keeps one
runner, and qwen3.5:122b (81 GB) and qwen3.5:27b (17 GB) do not fit side by side
on 128 GB — so it reloads on *every call*: measured at 17–19 s for the 122b
runner. `resolveLocalModel` in `llm.ts` handles this by adopting the model that
is already loaded, when it ranks at or above the task's preference.

---

## Checklist for a new language

- [ ] the Bible text is finished and indexed
- [ ] `days.ts` has been run (or the day definitions are confirmed to exist)
- [ ] embeddings built, if semantic references are wanted
- [ ] generated directories filled, in dependency order
- [ ] `translate.ts --status` shows nothing remaining
- [ ] `keepKeys` checked for every new directory in `CONTENT_DIRS`
- [ ] `build-translations-index.ts` run at the end

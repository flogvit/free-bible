# Free Bibles

**The whole Bible in eight languages, translated from the Hebrew and the Greek, with
everything a reader needs to understand it, and more than 8,000 drawings. It is free to
read, and free to take and build on.**

<p align="center">
<img src="graphics/walk/day-1.svg" width="150" alt="The first day" title="The first day">
<img src="graphics/stories/noahs-dager-og-arken.svg" width="150" alt="Noah and the ark" title="Noah and the ark">
<img src="graphics/walk/david-goliath.svg" width="150" alt="David and Goliath" title="David and Goliath">
<img src="graphics/stories/daniel-i-lovehulen.svg" width="150" alt="Daniel in the lions' den" title="Daniel in the lions' den">
<img src="graphics/stories/jesus-stiller-stormen.svg" width="150" alt="Jesus stills the storm" title="Jesus stills the storm">
</p>

Open a chapter and you find more than the text:

- **What it is about:** a summary, the background, and the words a reader today needs explained.
- **Who is in it:** 1,897 people, each with an article and a portrait of their own.
- **What happens:** 1,355 stories, each with a drawing, and a timeline you can walk along.
  More than 200 of them play out before you as moving drawings, without words.
- **What the words mean:** a Bible dictionary with 2,003 articles, from Aaron's staff to
  Zion, with a small map where the word is a place. In Norwegian so far.
- **What it means:** 136 themes, the prophecies and where they are fulfilled, and Matthew
  Henry's commentary on the whole Bible in today's language.
- **What it says in the original:** every Hebrew and Greek word, explained one by one.

**Read it at [bible.flogvit.com](https://bible.flogvit.com).** Not everything is in every
language yet: [here is how far each one has come](#how-far-each-language-has-come).

### More from the same Bible

Three sister sites are being built on this, and open in time:

- [music.flogvit.com](https://music.flogvit.com): songs about the Bible, with words that
  light up as you sing along
- [video.flogvit.com](https://video.flogvit.com): animated films of the stories for
  children, with the Bible text itself read aloud
- [games.flogvit.com](https://games.flogvit.com): the film stops, and the child plays what
  happens next

### What is in this repository

The texts, the material around them, the drawings, and the scripts that make them. The site
itself is a separate repository. Here is also a [verse numbering](#verse-numbering-as-a-library)
that lets any translation be compared with any other, verse by verse.

## What you can use today

| translation | language | style | licence |
|---|---|---|---|
| `osnb` | Norwegian bokmål | spoken | [MIT, New Testament CC BY 4.0](#licence) |
| `osnn` | Norwegian nynorsk | spoken | [MIT, New Testament CC BY 4.0](#licence) |
| `osen` | English | spoken | [MIT, New Testament CC BY 4.0](#licence) |
| `oses` | Spanish | spoken | [MIT, New Testament CC BY 4.0](#licence) |
| `ossv` | Swedish | spoken | [MIT, New Testament CC BY 4.0](#licence) |
| `osfi` | Finnish | spoken | [MIT, New Testament CC BY 4.0](#licence) |
| `osfr` | French | spoken | [MIT, New Testament CC BY 4.0](#licence) |
| `osde` | German | spoken | [MIT, New Testament CC BY 4.0](#licence) |

All of them are complete: 66 books, 1,189 chapters, translated from the Hebrew
(Leningrad Codex, [tanach.us](https://www.tanach.us)) and the Greek
([SBLGNT](https://sblgnt.com)) — not from another translation.

One JSON document per chapter, an array of verses:

```
generate/bibles_raw/osnb/1/1.json          # Genesis 1
```

```jsonc
{
  "bookId": 1, "chapterId": 1, "verseId": 2,
  "text": "…",
  "versions": [                     // other defensible readings, newest last
    { "text": "…", "explanation": "…", "alternative": true }
  ],
  "footnotes": [ { "text": "…", "source": "oversettelse" } ]
}
```

**Attribution:** our own work needs no credit, but the Greek does. The SBLGNT is
CC BY 4.0, so text from a New Testament here must credit it. The exact wording is
in each translation's `license.json`.

One more modern Norwegian translation is here with its publisher's leave: `bibel2026`, from
Kingdom Holding AS ([bibelen.ai](https://bibelen.ai)). It is **not** ours and not MIT: it is
CC BY-NC-ND 4.0, so it may be shared as it stands and with credit, but not changed or sold.

Around 80 further translations, harvested from open sources rather than made
here, are also in `generate/bibles_raw/` with their own licences. Check the
`license.json` before using one; they are not all as permissive.

## How far each language has come

The Bible comes first in every language. The material around it is written in bokmål and
translated from there, one kind at a time: Spanish is being done now, and the other
languages come after it.

<!-- progress: written by generate/build-status.ts, do not edit by hand -->
| | Bokmål | Nynorsk | English | Spanish | Swedish | Finnish | French | German | the whole is |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| The Bible | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 1,189 chapters |
| Book summaries | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 66 books |
| Chapter summaries | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 1,189 chapters |
| Background to the chapters | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 1,189 chapters |
| Background to the books | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 66 books |
| People | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 1,897 people |
| Themes | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 136 themes |
| Stories | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 1,355 stories |
| Important words | ✓ | ✓ | ✓ | – | – | – | – | – | 1,189 chapters |
| Bible dictionary | ✓ | – | – | – | – | – | – | – | 2,003 articles |
| Insights | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 96 chapters |
| Timeline | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 56 files |
| Prophecies and gospel parallels | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 2 files |
| Numbers and what they mean | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 326 numbers |
| Days of the church year | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 48 days |
| Confessions of the churches | ✓ | ✓ | ✓ | – | – | – | – | – | 16 confessions |
| Reading plans | ✓ | ✓ | ✓ | 86 % | – | – | – | – | 44 plans |
| Verse of the day, prayers and sermons | ✓ | ✓ | ✓ | ✓ | – | – | – | – | 11 files |
| Tags | ✓ | – | ✓ | – | – | – | – | – | 42 files |
| «How are you?» | ✓ | – | – | – | – | – | – | – | 1 file |
| Why one verse leads to another | 95 % | – | 34 % | – | – | – | – | – | 31,167 verses |
| Hebrew and Greek word for word | ✓ | – | – | – | – | – | – | – | 31,167 verses |
| Matthew Henry in today's language | ✓ | – | 21 % | – | – | – | – | – | 1,189 chapters |
<!-- /progress -->

✓ is finished, – is not begun. The links between verses are the same in every language, so a
reader has them everywhere; what is translated is the sentence that says why. Matthew Henry's
own English is here in full. In today's English the New Testament is done.

[STATUS.md](STATUS.md) has the counts behind this, and what to run to fill a gap.

## Can you trust a Bible made by a language model?

The translations are made with large language models. This is not an attempt to produce
*the correct* translation: you can bring up the Hebrew or Greek, see it explained, and
judge the rendering for yourself. Where a verse was changed, the earlier reading and the
reason are kept in the data.

That question deserves a real answer rather than reassurance, and it is in
[docs/how-the-text-is-made.md](docs/how-the-text-is-made.md): how a chapter is
translated, what the proofreading does and does not catch, what is known to be
weak, and how to check any single verse against the source yourself.

## The drawings

[`graphics/`](graphics/README.md) has every drawing on bible.flogvit.com as an SVG of
its own: a cover for each book, a picture for almost every chapter, 1,355 stories, 1,617 moments in
the lives of the people, and the 1,897 people themselves. Use them for whatever you like. They are drawn with Claude Design, and so
is the [walk through time](https://bible.flogvit.com/en/tidslinje/vandring) along the timeline.

## Which models made what

A language model wrote nearly all of this. Matthew Henry, the English texts, the
songs and the proofreading of the Bibles carry the name of the model in the
files (`models`, `model`, `generate/translate_state/`). For the rest, the table
says what the scripts were set to when the files were made.

| what | made by | checked and corrected by |
|---|---|---|
| `osnb`, `osnn` | Claude Opus 4.5 and 4.6 | Claude Opus 5.5 (New Testament), then Claude Opus 5.6 (every chapter) |
| `osen`, `oses` | Claude Opus 5 | Claude Opus 5.6 (every chapter) |
| `ossv` | Claude Opus 5.6 | the same model, twice (every chapter) |
| `osfi` | Claude Opus 5.6 | the same model, twice (every chapter) |
| `osfr` | Claude Opus 5.6 | the same model, twice (every chapter) |
| `osde` | Claude Opus 5.6 | the same model, twice (every chapter) |
| Matthew Henry in bokmål | Claude Fable 5.2 (Genesis to Jeremiah 14), Claude Opus 5.6 (from there on) | the same model as the translator |
| Matthew Henry in modern English | Claude Opus 5.6 | the same model |
| word for word, summaries, background, most of the timeline | Claude Opus 4.5 | |
| people and themes | Claude Opus, several versions from 4.5 on | Claude Opus 5.6 (every article) |
| stories, numbers, the days of the church year | Claude Opus 4.6 and 4.7 | |
| important words of each chapter | Claude Opus 5.6 | the same model (every explanation) |
| Bible dictionary | Claude Opus 5.6 | the same model (every article) |
| tags | Qwen 3.5 122B, on our own machine | |
| cross references | Claude Opus and Qwen 3.5 122B, and Qwen 3.6 35B as judge of what `bge-m3` found | |
| songs and the verses they build on | Gemma 4 31B | |
| the texts around the Bible in English | Qwen 3.5 122B | |
| the texts around the Bible in nynorsk | Gemini Helium High, a few by Claude Opus 5.5 | Gemini Helium Low, then Gemini 4 Hydrogen High where the checks asked |
| the verse numbering of other translations | Gemma 4 31B and Qwen 3.5 122B, checked by code | |
| the drawings and the walk through time | Claude Design | |

A few prayers and sermons from 2024 are by GPT-4. The scripts are written with
Claude Code. No human has reviewed the Bible texts verse by verse, and
[how the text is made](docs/how-the-text-is-made.md) says what that means.

## Want to help?

[**STATUS.md**](STATUS.md) lists what exists and what is missing — measured, not
estimated — with the command that does something about each gap. Some of it runs
on a local model and costs nothing.

[CONTRIBUTING.md](CONTRIBUTING.md) covers how to claim a piece of work so two
people do not do the same job, what to do if you found an error in a verse, and
how to propose a translation into a new language.

## Verse numbering, as a library

Psalm titles, Joel's chapters, Jonah 1:17 — translations disagree about verse
numbers in ways that look like off-by-one bugs and are not. `kvn/` is a canonical
numbering layer with mappings for every translation here, and it is useful on its
own if you have that problem:

```ts
import {CrossMapper} from './kvn/src/ukvn.ts';
```

See [kvn/README.md](kvn/README.md).

### Matthew Henry's commentary in today's bokmål

Matthew Henry's *Complete Commentary on the Whole Bible* (1706–1721, public
domain, CrossWire's `MHC` module) is being rendered into today's bokmål, book by
book, by `generate/commentary.ts`. The brief is a free modernisation that keeps
every argument, reference and quotation — not a word-for-word translation.

```
generate/commentary/mhc/meta.json          # title, author, licence, source
generate/commentary/mhc/en/1/1.json        # the original, Genesis 1
generate/commentary/mhc/nb/1/1.json        # the rendering, once Genesis is done and checked
generate/commentary/mhc/nb/index.json      # which books are out, when, and by which model
```

A chapter is a list of sections, one per verse range (`from: 0` is the chapter's
introduction, chapter `0` the book's), each a list of paragraphs. The rendering
has exactly the paragraphs of the original, so paragraph *n* stands beside
paragraph *n*, and each section names the `models` that wrote and checked it.
Paragraphs use a small HTML subset: `<h>`, `<i>`, `<b>`, `<sup>` (verse number),
`<br>`, `<note>`, and `<ref osisRef="John.3.21">Joh 3,21</ref>`.

The New Testament is in modern English too, in `generate/commentary/mhc/en-modern/`, made
the same way and in the same form: nothing is shortened, only the language is new. The Old
Testament is not done.

Two models have done it, each translating and proofreading its own books: Claude
Fable 5.2 from Genesis to Jeremiah 14, and Claude Opus 5.6 from there on
(`commentaryModel` in `generate/constants.ts`). Both run through the Message
Batches API at effort `high` (`EFFORT` in `generate/commentary.ts`). A book is published only when every part of it has passed a proofread
round with nothing critical or major, kept its argument structure (premises,
conclusions, evidence), and has the same references, verse numbers, § and page
numbers as the original (`generate/refcheck.ts`).

## Running the scripts

```bash
bun install                                  # Bun 1.3+, no build step
bun generate/build-status.ts --print         # what is missing
bun generate/<script>.ts --help              # every script explains itself
```

Generation needs either an `ANTHROPIC_API_KEY` in `generate/.env` or a local
[Ollama](https://ollama.com), depending on the job. Every script and every flag
is listed in [docs/skript.md](docs/skript.md), generated from the source.

## Licence

**Everything made here is [MIT](LICENSE)**, unless it is made from something with a
licence of its own. That goes for the texts, the verse numbering and the drawings as
well as the code. You may use it, change it and sell it, for any purpose. Keep the
licence text with a copy of the files; where you only show a text or a drawing, we
ask for no credit.

| part | licence |
|---|---|
| the scripts and the verse numbering (`kvn/`) | MIT |
| the Old Testament in `osnb`, `osnn`, `osen`, `oses`, `ossv`, `osfi`, `osfr`, `osde` and `osmain` | MIT. The Hebrew it is made from is free to use |
| the New Testament in the same texts | CC BY 4.0, because the Greek it is made from (SBLGNT) is. Credit [sblgnt.com](https://sblgnt.com) |
| the Greek word for word (`generate/word4word/sblgnt/`) | CC BY 4.0, for the same reason |
| Matthew Henry's commentary in bokmål and in modern English | MIT. His own text is in the public domain |
| the texts around the Bible: summaries, background, words, cross references, people, stories, themes, prophecies, numbers, the timeline | MIT |
| the drawings (`graphics/`) | MIT, except the two maps in `figures/journeys/` and `figures/city/`: CC BY 4.0, because the places are from [OpenBible.info](https://www.openbible.info/geo/) |

**Not made here, and under its own licence:** the Hebrew and Greek texts and the
harvested translations (see each `license.json`), Matthew Henry's own text (public
domain), and the choice of readings for the church year. A Bible verse quoted in one
of our texts follows the translation it is from.

What you fetched earlier under CC BY 4.0, you may still use under that licence.

Questions: Vegard.Hanssen@menneske.no

Donations welcome — a translation costs about $250 in API usage, and the
encyclopedic material costs more.

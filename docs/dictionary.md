# The Bible dictionary

One article for each concept («pakt», «nåde»), not for each word. The entries in `generate/important_words` that are the concept carry `"article": "<id>"`, and the site shows a link there.

## Write a new article

`bun generate/dictionary-concepts.ts` made the list from every word in `generate/important_words/nb` (2027-01-01: 5,475 words, 2,003 concepts). Words for a person with a page of their own are in `generate/dictionary/people.json` and have no article. Run it again when the lists have new words: it keeps the concepts that are there and adds the new ones. Its answers are kept in `.dictionary-work/`; empty that folder first.

After new articles, run `bun generate/dictionary-sounds.ts`: it gives each Hebrew and Greek word the same transcription in every article. After new words, run `bun generate/dictionary-people.ts`: it sets `"person": "<id>"` on the words that are a person, in nb, nn and en. Then `bun test tests/dictionary.test.ts`.

1. To add one by hand, put the concept in `generate/dictionary/concepts.json`: `id`, `title`, `stem` (a regular expression for the Norwegian word and its forms, used to find the verses), `words` (the entries that lead to it), `strongs` (the Hebrew and Greek words behind it) and `theme` when a theme page teaches the same matter.
2. Run `bun generate/dictionary.ts`. It writes every concept that has no article, the most used first (`--most 100` for a part), has a second reading correct it, and then links the entries in the chapters, in bokmål, nynorsk and English. It runs on the Claude subscription and stops at `--max-week` per cent.
3. Look at what it prints: `look at …` is a fault the code saw and `not linked` are entries that stay as they are. `FAILED`: run it again.
4. Read the article. Correct it in `generate/dictionary/nb/<id>.json`; it is not written over without `--force`.
5. `bun test tests/dictionary.test.ts`.

After the lists in `generate/important_words` are changed, find the links again with `bun generate/dictionary.ts --links-only`.

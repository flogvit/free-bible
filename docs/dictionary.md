# The Bible dictionary

One article for each concept («pakt», «nåde»), not for each word. The entries in `generate/important_words` that are the concept carry `"article": "<id>"`, and the site shows a link there.

## Write a new article

1. Add the concept to `generate/dictionary/concepts.json`: `id`, `title`, `stem` (a regular expression for the Norwegian word and its forms, used to find the verses and the entries), `strongs` (the Hebrew and Greek words behind it) and `theme` when a theme page teaches the same matter.
2. Run `bun generate/dictionary.ts`. It writes every concept that has no article, has a second reading correct it, and then links the entries in the chapters, in bokmål, nynorsk and English. It runs on the Claude subscription and stops at `--max-week` per cent.
3. Look at what it prints: `look at …` is a fault the code saw and `not linked` are entries that stay as they are. `FAILED`: run it again.
4. Read the article. Correct it in `generate/dictionary/nb/<id>.json`; it is not written over without `--force`.
5. `bun test tests/dictionary.test.ts`.

After the lists in `generate/important_words` are changed, find the links again with `bun generate/dictionary.ts --links-only`.

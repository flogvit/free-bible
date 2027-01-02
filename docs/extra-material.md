# The supporting material in a new language

Summaries, people, themes, stories and the rest, from bokmål to a language we have a Bible of our own in. It runs on the owner's Gemini subscription (`agy`), which may be used up all the time for this. Nynorsk has a script of its own ([nynorsk.md](nynorsk.md)), because it has a word list to be checked against.

1. **The language** must be in `LANGUAGES` in `generate/extra-material.ts`: its name, our Bible in it, and the rules of the language.
2. **The names, once:** `bun generate/extra-material.ts es names`. It reads what our Bible calls every person and place, and counts over all verses. Read the list in `~/.cache/flogvit-extra/es/names.json`. Two spellings of one name mean that the Bible text is uneven: correct that first.
3. **Try a few files:** `bun generate/extra-material.ts es chapter_summaries <file> <file>` with the names of a few files from the nb folder (Genesis 22 and Romans 8 are good ones), and read them.
4. **Run a kind:** `bun generate/extra-material.ts es chapter_summaries`. It goes on where it was when started again, and waits by itself when the quota is used up.
5. **The last reading:** the same with `--leftovers`. What is still doubtful is in `~/.cache/flogvit-extra/es/todo-<kind>.json`, and is not written to `generate/`.
6. **Only for `important_words`:** `bun generate/words-in-the-text.ts es` after the last reading. The word has to stand in the chapter as our Bible in the language has it, and the translation gives another one for about a tenth. `tests/words-in-the-text.test.ts` holds it; add the language there.
7. **Themes need a hand:** `alsoCalled` (what a reader types in the search) comes out in bokmål, and the helplines are Norwegian. Write search words in the language, and give helplines that can be called where it is spoken, each looked up first. The Spanish ones show how; `tests/themes.test.ts` is red until it is done.
8. `bun test tests`, a pull request, and out with the next load of data. Whatever is not there yet is shown in English.

The order is by what a reader meets first: summaries, introductions, people, themes and stories. References and word for word are the largest and come last.

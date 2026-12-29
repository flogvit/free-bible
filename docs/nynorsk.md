# Texts from bokmål to nynorsk

`generate/nynorsk.ts` translates the supporting material from `generate/<kind>/nb` to
`generate/<kind>/nn`, with Gemini through the `agy` command line program. It runs on
the subscription `agy` is signed in to; there is no API key and no bill.

## Before the first run

1. `agy models` lists the Gemini models. If not: `agy login`.
2. The word list. Download
   `https://www.nb.no/sbfil/leksikalske_databaser/ordbank/20220201_norsk_ordbank_nno_2012.tar.gz`
   (Norsk ordbank, nynorsk) and `20220201_norsk_ordbank_nob_2005.tar.gz` (bokmål) from the
   same place. Put them in `~/.cache/flogvit-nynorsk/` as `fullformer_2012.txt` and
   `fullformer_2005.txt` (it is called `fullformsliste.txt` in the archive).

## Run

```sh
bun generate/nynorsk.ts names                       # the names that are spelled in another way in osnn
bun generate/nynorsk.ts themes david.json           # one file
bun generate/nynorsk.ts themes                      # every file of the kind that is not done
bash ~/.cache/flogvit-nynorsk/queue.sh              # every kind, one after the other
bun test tests/nynorsk.test.ts
```

The kinds are in `KINDS` in the script, with the fields that are translated. A new kind
is one line there. A run that stops goes on where it was. When the quota of `agy` is used
up, it waits and tries again every 15 minutes; `agy -p "/usage"` says when it opens.

The Claude models of `agy` have a quota of their own, about 250 kB of text a week. They can
translate at the same time as Gemini, from the other end of the same kind:

```sh
NYNORSK_FROM=end NYNORSK_PARALLEL=2 NYNORSK_MODELS=claude-opus-5-5-high,gemini-helium-low bun generate/nynorsk.ts themes
```

## What to look at afterwards

`~/.cache/flogvit-nynorsk/todo-<kind>.json` has what the checks still find after two readings:
the bokmål, the nynorsk and what is wrong. Most of it is right words the dictionary does
not have. Another model reads these a last time:

```sh
NYNORSK_MODELS=gemini-4-hydrogen-high,gemini-helium-low bun generate/nynorsk.ts persons --leftovers
```

What it lets stand is taken as right. Correct what you find yourself the text in
`~/.cache/flogvit-nynorsk/<kind>/<id>.json` (`texts`), and
run the script again: it writes the files in `generate/` from there.

## When a text is changed in bokmål

Delete `~/.cache/flogvit-nynorsk/<kind>/<id>.json` and run the script with the kind.

## Not book_context and chapter_context yet
The bokmål of these has source criticism in it («moderne forskning», the documentary
hypothesis). That is not how we write about the Bible. The bokmål is written anew first;
then they are translated like the others.

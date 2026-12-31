# The drawings

Every drawing on [bible.flogvit.com](https://bible.flogvit.com), one SVG each.
They are original work, drawn for this project with Claude Design, and not copied
from anybody. You may use them, change them and sell what you make with them: they
are [MIT](../LICENSE), except the two maps in `figures/journeys/` and `figures/city/`,
which are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) because the places
on them are. We ask for no credit where you show a drawing of ours; if you want to
give it:
«free-bible, https://github.com/flogvit/free-bible». The licence of each drawing is
written in the file.

| folder | what | name of the file |
|---|---|---|
| `covers/` | one for each of the 66 books, and one for the time between the testaments | `01-genesis.svg` |
| `chapters/` | one for each chapter that has its own | `01-genesis/002.svg` |
| `people/` | the people of the Bible | the id in `generate/persons/` |
| `themes/` | one for each theme | the id in `generate/themes/` |
| `stories/` | one for each story | the id in `generate/stories/` |
| `days/`, `readings/` | the days of the church year, and Sundays without a name by where the gospel begins | the id in `generate/days/`, `43.10.11.svg` |
| `events/`, `prophecies/`, `parallels/` | what is drawn for an event, a prophecy or what the Gospels tell together; the others have the picture of a story | the id in `generate/timeline/`, `generate/prophecies/`, `generate/gospel_parallels/` |
| `moments/` | moments in the life of a person that no story tells | `into-the-ark.svg` |
| `things/` | the single things the chapters are put together from | `anchor.svg` |
| `walk/` | the walk through time: a picture for each stop | the id in `generate/timeline/`, as `flood.svg` |
| `walk/gates/` | the gate each period begins with | `exodus.svg` |
| `walk/tales/` | the figures of a stop that unfolds into its story, one file for each way they stand | `david-goliath/lion.svg` |
| `walk/beside/`, `walk/far/` | what stands beside the road, and far off | `palm.svg`, `pyramids.svg` |
| `figures/` | figures that explain a text, in eight languages | `camp/en.svg` |
| `sky/` | the town under the sky, for each light and time of the church year | `sky-star-night.svg` |
| `weather/` | the house of «How are you?» in six kinds of weather, alone, and with its light on | `heavy.svg` |
| `answers/` | the answers there that no story or theme has a picture of | the id in `generate/how_are_you/` |
| `tribes/` | the signs of the twelve tribes | `asjer.svg` |
| `icons/` | the line icons, in the colour of the text around them | `map.svg` |

`index.json` lists them all, with the title and, where there is one, the verse the
drawing is made from.

The coasts in `figures/journeys/` and `figures/city/` are from Natural Earth
(public domain), and the places on them from
[OpenBible.info](https://www.openbible.info/geo/) (CC BY 4.0).

The name FLOGVIT and the icon of the app are not here and not part of the licence.

## Do not edit the files here

They are written by the site, where the drawings live. To change one, change it
there and run, in the repository of the site:

```
bun scripts/export-graphics.ts --out <free-bible>/graphics
```

Then commit what changed here. A test over there is red until that is done.

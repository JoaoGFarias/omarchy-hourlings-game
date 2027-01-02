# How it is built

`npm run build` puts the parts named in `src/page.html` together into one `index.html`, without `import` and `export`. The page loads only `three.min.js`, from the folder above. All names share one scope, and the build fails if two parts use the same one.

## The parts

| File | What it does |
| --- | --- |
| `src/base-pack.json` | The whole base game as data: creatures, moves, traits, gifts, people, rivals, areas (as maps of letters), quests, chapters, in six languages |
| `src/packs.js` | Reads and checks packs and puts them together. A pack is data, never code |
| `src/battle.js` | The match. `play(state, a, b)` gives a new state and the events, and changes nothing |
| `src/minds.js` | The computer's side. It gets `view()`, which leaves out what it has not been shown |
| `src/team.js` | Levels, moves, the creatures you own, team codes |
| `src/tale.js` | Walking, ways, talking, quests, what a match leaves behind, saves |
| `src/look.js` | Draws a creature or a person on a canvas from its recipe |
| `src/stage.js` | The 3D world of an area, its light, and the paper figures in it |
| `src/finale.js` | What is seen when a chapter or the story ends, and the last page |
| `src/book.js` | Journal, team, packs, codes, places |
| `src/game.js` | The page: walking, talking and matches on the screen |
| `src/words.js`, `src/shared/` | Texts of the page in six languages; the layer shared with the other games (keys, gamepad, options, sound, log, screens) |

## Nobody is hidden

What stands between the camera and you, or the person you talk with, opens: `opens()` in `src/stage.js` adds a few lines to a material's shader that leave out its points in a soft patch, and `openFor()` says where. In a talk `beside()` in `src/tale.js` finds a spot beside the other person, and `talkView()` in `src/game.js` puts both into the part of the window the text box leaves free. `test-browser/8-sight.js` counts how much of each figure is seen.

## How a quest works

A quest is a list of steps: `say`, `goal`, `give`, `until`, `fight`, `ask` and `set`, each with an optional `if` on flags. An answer sets a flag such as `dawn_wound`. Areas change with flags too (`changes`: sky, light, colours; `only`: who is there). The end Inside the Dial reads the same flags. [PACKS.md](../PACKS.md) describes every field, for making a pack of your own; `npm run check-pack -- file.json` checks one.

## Saves

The game keeps itself in the browser's storage, by creature, move and quest name. A creature whose pack is taken out sleeps, and wakes with everything it knew when the pack comes back. A damaged save is repaired where possible.

## Tests

- `npm test`: rules, packs, codes, texts. `testlib/journey.js` is a plain player who follows any quest: it plays the whole story to its end with every kind of choice, with real matches.
- `npm run coverage`: the rules at 100%.
- `npm run balance`: thousands of matches between equal teams.
- `npm run mutation`: changes the rules in small ways and names each change no test notices. Results are in `mutation-results.json`.
- `npm run browser`: plays it in a headless browser: the first chapter, packs, codes, two players, gamepad, all languages, keyboard only, what a screen reader is told.

The browser checks play only the first chapter. The later ones are played by the rules' own tests, and each region has been looked at in pictures.

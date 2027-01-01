# Hourlings

A colourful creature-collecting game for [Omarchy](https://omarchy.org) Game Vibes. The day has broken into pieces, and each valley is stuck at one hour. You mend clocks. Should the day move again, and who decides?

![The Night Market, which would be gone at sunrise](screenshot.png)

Six regions and the place where they meet, seven chapters, 30 Hourlings, and an ending that each region answers for itself, from what you did there. If somebody trusts you, you may ask for a third answer.

- Walk from a valley where the sun is always about to rise to a market that is only there at night. 30 creatures, each at home in its own hour.
- Creatures join because they trust you. The bar shows how far you are, and at 100 they always say yes. Nothing is caught and nothing is left to chance.
- Matches of three against three. Both sides choose at once. Six hours on a dial, and each beats the next two. No move ever misses.
- The computer chooses before you do, and sees only what you have shown. Three levels.
- Thirteen quests, with choices that change the places you come back to. Nine matches against five rivals.
- **Packs** add creatures, places and quests from a file. [PACKS.md](PACKS.md) says how to make one.
- **Team codes**: swap a line of text with someone and play their team, run by the computer, or play two at one computer.

The [story](docs/STORY.md) and the [walkthrough](docs/WALKTHROUGH.md) give everything away. [TECHNICAL.md](docs/TECHNICAL.md) says how it is built.

**[Play in the browser](https://lantern-row-games.github.io/hourlings/)**, with nothing to install. It needs a keyboard, a mouse or a gamepad.

## Install

```bash
omarchy games vibes install https://github.com/lantern-row-games/omarchy-hourlings-game.git
```

## Play

| Key | What it does |
| --- | --- |
| Arrows or WASD | Walk, or move between buttons |
| Mouse | Click a place to walk there, or a creature to meet it |
| Space or Enter | Talk, meet, choose; skip ahead while a turn is shown |
| 1 to 4 | Use a move |
| J, T, K, C, L | Journal, team, packs, team codes, places nearby |
| N | New game, on the title |
| I | Read out where things stand |
| O | Options, when paused or on the title |
| Esc or P | Close the book, pause, resume, or go back to the list |
| M | Sound on or off |

Every key and every gamepad button can be changed, in the options (`O`) under Controls: two keys and one button for each action. If something else already had the key, the two swap. Button names follow the gamepad: PlayStation, Xbox, Nintendo, or numbers for any other. `Esc` always pauses.

With a gamepad, the stick or the cross stands for the arrows. A chooses, B closes, X opens the journal, Y the places, the bumpers the team and the packs, Back shows the controls, Start pauses. On the title, pause, end and options screens the stick or the cross goes from button to button, A presses and B goes back.

The game saves by itself.

## For everyone

It speaks English, Portuguese, Spanish, French, German and Simplified Chinese. The translations were made by a language model, and no native speaker has reviewed them. Every hour has a shape as well as a colour. Everything can be done from the keyboard, and what happens is written for screen readers; nobody has yet tried it with one from start to end. *Less movement* in the options stills the camera and the creatures.

## Honest limits

- A team code proves that a team is allowed, not that someone raised it. Anyone can write a code by hand.
- A match against a code is played by the computer. There is no play over a network.
- Names were compared with lists of creatures from other games and with a few web searches. That is not a trademark search.

## How it is made

One HTML file drawn with three.js. It follows your Omarchy theme. Creatures are drawn from recipes in the pack, with no picture files.

```bash
npm run build       # src/ into index.html
npm test            # rules, packs, codes, words
npm run coverage    # 100% of the rules
npm run balance     # thousands of matches between equal teams
npm run browser     # plays it in a headless browser
npm run check-pack -- examples/moonmarsh.json
```

It makes no network requests. Built with Claude Code.

Help is welcome, also without writing code: see [CONTRIBUTING.md](CONTRIBUTING.md).

Licensed under the [MIT licence](LICENSE). The frame around the game (menus, input, loop) grew out of Omarchy's game template, also under the MIT licence, with its own notice in `LICENSE-omarchy`.

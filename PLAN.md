# Hourlings: plan

You mend clocks in a world whose day has broken into pieces. Each region is stuck at one hour. Hourlings are the creatures that grew from those hours. The question of the story is not who the villain is, but: **should the day move again, and who decides?**

## Rules that stand
- Six types on a dial. **Every hour beats the next two**: Dew, Bloom, Blaze, Kiln, Gloam, Hush.
- One creature in play, carry four, pick three. Both sides choose at once. Breath instead of move counts. No misses, no lucky hits, at most 5% spread.
- Recruiting is a visible trust bar filled by what you do. At 100 it always joins. Nothing is thrown, no chance is shown, nothing is ridden, and each turn of a match is chosen by the player on a separate screen.
- Why they fight: a good match winds both. Nobody is hurt; tired ones doze.
- Everything in the game is a pack, the base game too. Packs are data, never code.
- Every person is an adult. All names are invented.

## The six regions
| Region | Hour | Colours | Who is safe because the hour never ends |
|---|---|---|---|
| **Dawn Valley** | First light (Dew) | Peach, aqua, mist | Mist gatherers, who live from the dew |
| **Morning Terraces** | Morning (Bloom) | Leaf green, lemon | Gardeners whose flowers never fall |
| **Noon Town** | Noon (Blaze) | White walls, yellow | A town that lost people in the dark, and feels safe without it |
| **Kiln Quarter** | Late afternoon (Kiln) | Brick, copper | Potters whose kilns never cool, and who can't rest |
| **Dusk City** | Dusk (Gloam) | Violet, lamp gold | Bastian, living in the last evening he had with his wife |
| **The Night Market** | Deep night (Hush) | Indigo, lantern red | Traders who would be gone at sunrise |

The end is played **Inside the Dial**, where all six hours meet.

## The 30 creatures
Lines (first form, grows into), 16 creatures. All are in the base pack now.
| Line | Type | Idea | Likes |
|---|---|---|---|
| **Brindew**, Fontlever | Dew | Snail-hare with a bowl shell, then a whole fountain | You heal in a match |
| **Larkspurt**, Carillark | Dew, Bloom | Lark with a flower-bell throat, then a peal of bells | You act first |
| **Tumbelisk**, Obelorchard | Bloom | Tortoise with a stone pillar, then an orchard on it | You end a turn without attacking |
| **Gnomule**, Solstallion | Blaze | Mule with a wrong sundial, then a proud right one | You use a light move |
| **Kilnip**, Brockiln | Kiln | Badger of cracked pots, then a walking kiln | You take a hit and stay |
| **Smokoil**, Flueboros | Kiln, Gloam | Coil of smoke in a chimney pot, then a whole roofline | You use a Kiln move |
| **Duskerchief**, Shawlight | Gloam | Bat folded like a handkerchief, then a great shawl | You switch |
| **Hushwick**, Vigilowl | Hush | Owl with a candle-snuffer hood, then a night watch | You use no heavy moves |

Single forms, 14 creatures, which come with their regions:
| Name | Type | Idea | Likes |
|---|---|---|---|
| Spoutsnipe | Dew | Snipe that lives in gutters | You use a Dew move |
| Teasloth | Bloom | Sloth that combs its fur with thistles | You wait three turns |
| Hedgerogue | Bloom, Gloam | Hedge that walks off with your things | You offer any gift |
| Parasoad | Blaze | Toad under its own parasol | You shield |
| Siestoat | Blaze, Hush | Stoat asleep at noon | You wait |
| Glazelle | Blaze, Kiln | Gazelle with a glassy glaze | You act first |
| Brickadee | Kiln | Small bird, built course by course | You stay in for three turns |
| Crockroach | Kiln, Dew | Beetle under a cracked crock | You heal |
| Gloamworm | Gloam | Lamplighter worm | You use a status move |
| Vesperch | Gloam, Dew | Perch that swims in the evening air | You switch |
| Lullabison | Hush, Bloom | Bison that hums herds to sleep | You use no heavy moves |
| Nocturnip | Hush | Turnip that only surfaces at night | You wait |
| Yawnder | Hush, Kiln | Huge sleepwalker carrying a village's lamps | You wait three turns |
| Tocktopus | Hush, Blaze | Eight hands, none agree. Inside the Dial | You use a different move each turn |

## People
- **You**, a clock mender with a cart and an old Kilnip.
- **Corin Ashby**, 26, mender's apprentice, rival. Wants the day mended at once. Learns what that costs.
- **Marisol Quell**, 41, courier between the hours, rival. Her living is the borders. Wants everything left alone, until she sees who is trapped.
- **Hale Oduya**, 52, dial-keeper. She stopped the day, to give one city one more evening, and says so in phase 4. The honest change of mind.
- **Wenna Tolliver**, 58, keeper of the mist nets; **Idris Penhallow**, 47, barley farmer (Dawn Valley). **Bastian Orrel**, 71 (Dusk City). **Tamsin Vey**, 36, who runs the Night Market.

## Story by phase
1. **Dawn Valley.** The mill clock is stopped. Idris's barley can't ripen; Wenna's nets only fill in the mist. *Wind it one notch, or leave it?* Corin and Marisol each show you their side.
2. **Morning Terraces and Noon Town.** Mending helps, and hurts. Noon Town votes not to be mended. Corin mends its clock anyway, and someone is harmed.
3. **Kiln Quarter and Dusk City.** The potters beg for an evening. Bastian begs for no morning. You choose whom to believe. Marisol carries letters you may read or deliver.
4. **The Night Market.** Tamsin shows you what a sunrise would end. Hale tells you who stopped the day, and why.
5. **Inside the Dial.** Six hands, one for each region.

**The ending, region by region.** You don't decide alone. Each region answers from what you did there: move with the day, stay in its hour, or share (an hour's visit from the day, once a day). You may argue for one region that is undecided. The last walk goes through all six and shows each result, with the people in it: the barley cut, or the nets full; Bastian at an open window, or at the table for two.

## How it is built
| File | What |
|---|---|
| `src/battle.js` | The match: pure, `play(state, a, b)` gives a new state and events |
| `src/minds.js` | Computer opponents. They get `view()`, without your hidden moves |
| `src/packs.js` | Reads and checks packs, puts them together |
| `src/team.js` | Levels, moves, creatures you own; team codes |
| `src/tale.js` | Walking, talking, quests, saves |
| `src/look.js` | Draws a creature or a person from its recipe |
| `src/stage.js`, `src/game.js` | The 3D world, and the screens |
| `src/base-pack.json` | The base game, as a pack |

Steps: 1 engine and opponents. 2 packs. 3 team codes. 4 Dawn Valley, playable. **Stop and play it.** 5 A workshop screen for pack authors. 6 The other five regions with their 14 creatures. 7 Inside the Dial. 8 Release and accessibility ticket.

## Where it stands (31 December 2026)
**Done:** steps 1 to 4, and phase 2: Morning Terraces and Noon Town with their quests (`falling`, `vote`), side quests (`soup`, `borrowed`, `nine_names`) and choices. All 14 single creatures are in the pack and balanced; those of later regions have no home yet. The pack format has light, style, clock, people who come and go, and roads that open after a quest. `src/stage.js` already draws the shapes of all seven styles, `brick`, `city`, `market` and `dial` too, but nobody has looked at those four. Old saves go on.

**Not yet checked:** the browser was not free, so nobody has seen the two new regions or the 14 new creatures drawn, and the browser checks have not run since. Do that first: `scripts/browser.sh`, then look at both regions before and after their choices, in dark and light.

**Next, in this order:**
1. Phase 3, Kiln Quarter (east of Noon Town, `after` `base:vote`) and Dusk City; then the Night Market and Inside the Dial. Wild levels about 12-15, 15-18, 18-21, 21-25.
2. The ending. Each region answers from its flags: `dawn_wound`/`dawn_still`, `terrace_wound`/`terrace_still`, `noon_back`/`noon_dusk`. Where the side quest is done (`valley_friend`, `terrace_friend`, `noon_friend`) you may ask for a shared hour. `corin_stays`/`corin_comes` decides whether Corin walks with you. The Night Market is undecided and hears you.
3. The workshop screen, then the mutation run (`battle.js`, `packs.js`, `tale.js`, `team.js` have changed since the last one), README, accessibility ticket, a new screenshot.

**Facts the story keeps to:** the day stopped twelve years ago. That night nine people from Noon Town went missing on the cliff road; they have lived in the Night Market since and could go home if the sun rose. Marisol carries a letter without a sender, from Hale to Bastian in Dusk City. Hale stopped the day to give Bastian's wife Ines one more evening.

**Tests that help:** `testlib/journey.js` is a plain player who follows any quest to its end. New regions are played by it without further work.

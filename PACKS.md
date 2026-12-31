# Making a pack

A pack is one JSON file that adds creatures, moves, people, places and quests to Hourlings. It holds data only. The game never runs anything from a pack, never loads an address from it, and shows its texts as plain text.

The base game is a pack too: read `src/base-pack.json` for 16 creatures and a whole region. `examples/moonmarsh.json` is a small one: one marsh, one bird, one move, one quest.

## Try it

1. Copy `examples/moonmarsh.json` and change the `id`.
2. Check it: `npm run check-pack -- my-pack.json` (needs Node, no install).
3. In the game press K, then choose the file or paste its text.

A problem is told with its place and, where the game can guess, the word you meant:

    creatures[0].types[1]: base:dww doesn't exist in this pack or one it needs. Did you mean base:dew?

A field the game doesn't know is only a note, not a problem.

## The top of the file

```json
{
  "format": 1,
  "id": "moonmarsh",
  "version": "1.0.0",
  "name": { "en": "Moon Marsh" },
  "about": { "en": "One marsh, one bird." },
  "authors": ["A pen name"],
  "license": "CC0-1.0",
  "requires": { "base": ">=1.0.0 <2.0.0" }
}
```

- **Ids** look like `moonmarsh:bitternight`. Everything you add begins with your pack's id. You can point at things in packs you require.
- **Texts** are an object by language: `en` is needed; `pt`, `es`, `fr`, `de` and `zh` are welcome. At most 600 letters, without `<` or `>`.
- `optional` names packs that load before yours if they are there. `aliases` maps an id you renamed to the new one, so old saves still work.

## What can be in it

| List | What each one has |
|---|---|
| `creatures` | `id`, `num`, `name`, `about`, `types` (1 or 2), `stats`, `moves` as `[level, id]`, `likes`, `look`; may have `trait`, `gift`, `grows` |
| `moves` | `id`, `num`, `name`, `type`, `breath` 1 to 6, `effects`; may have `power` 10 to 85, `priority`, `show` |
| `traits` | `id`, `num`, `name`, `about`, and `hook` with `effects`, or `immune` |
| `gifts` | `id`, `name`, `about` |
| `people` | `id`, `name`, `look`, `lines` (the first whose `if` flag is set, or that has none, is said) |
| `rivals` | `id`, `person`, `team`, `mind` (`gentle`, `normal`, `hard`), `habits` |
| `areas` | `id`, `name`, `sky`, `map`, `legend`, `level`; may have `link`, `ground`, `mist`, `style`, `light`, `signs`, `clock`, `only`, `changes` |
| `quests` | `id`, `name`, `start`, `steps` |
| `phases` | `id`, `name`, `areas`, `quests`, `after` |

`num` is a number of your own, once per list. Team codes use it, so never give an old number to something new.

**Types** are `base:dew`, `base:bloom`, `base:blaze`, `base:kiln`, `base:gloam`, `base:hush`. Each beats the next two in that order, and round again.

### Creatures
- Each stat is 30 to 110, and their sum has a limit, so no pack can add a creature that outgrows the rest.
- At least one move must come at level 1.
- `likes` says what fills the trust bar: `healed`, `acted_first`, `no_attack`, `light_move`, `no_heavy`, `took_hit`, `switched`, `waited`, `move_type` (with `type`), `shielded`, `status_move`, `any_gift`, `stayed` (no change of creature), `new_move` (not the move before). `times` asks for it more than once.
- `look` is a recipe, not a picture: a `plan`, a `palette` of 3 to 5 colours, `parts`, a `pattern`, and an `idle`.

| Field | Choices |
|---|---|
| `plan` | blob, quadruped, biped, bird, serpent, fish, insect, floater |
| ears | long, round, point, reed, leaf, tuft |
| eyes | bright, sleepy, keen, round, glow, dot |
| snout | beak, muzzle, button, long, bill, fangs |
| tail | fan, curl, puff, leaf, wisp, stub |
| wings | feather, square, leaf, shawl, fin, small |
| shell | bowl, fountain, pillar, orchard, pot, kiln |
| top | hood, cone, chimney, roofs, flame, crest |
| fin | dial, grand, sail, spikes, mane, reeds |
| throat | bell, peal, ruff, scarf, lantern, gem |
| mark | cheeks, belly, socks, mask, star, drops |
| `pattern` | none, rings, spots, cracks, stripes, checks, petals, stars |
| `idle` | breathe, sway, hop, float, shiver |

### Moves
A move may do as much as its Breath pays for: 20, 40, 50, 60, 72 or 85 points for 1 to 6 Breath. Power counts one point each. Going first counts 15.

| Effect | Points |
|---|---|
| `status` on the foe (`soaked`, `tangled`, `dazzled`, `smoulder`, `muddled`, `drowsy`), `turns` 1 to 3 | 20 |
| `heal`, `amount` in % | 2 for each % |
| `drain`, `amount` in % of the harm | 0.4 for each % |
| `breath`, `to`, `amount` | 8 for each Breath in your favour |
| `shield` | 40 |
| `charge` | 35 |
| `cleanse` | 10 |
| `tire`, `to`, `amount` in % | 2 for each % on the foe |

### Areas
`map` is a list of rows, all equally long, at most 64 by 64. `legend` says what each sign is: a kind of ground, or the id of a creature, person or gift.

- `style` gives the area its buildings, trees and hills: `village`, `terrace`, `town`, `brick`, `city`, `market` or `dial`.
- `light` may have `sun` and `air` (colours), `strong` and `soft` (their strength, 0 to 2), `high` (0 to 1) and `side` (-1 west to 1 east) for where the sun stands, `glow` (0 to 1) for how lamps shine, and `night: true` for stars and a moon.
- `clock` is what the area's clock says. In `changes`, `going: true` starts its hands.
- `only` shows a person, creature or gift while a flag holds: `{ "I": "!mypack:gone" }`.
- `link.after` keeps the road there shut until a quest is finished.
- Every `if` takes one flag or a list of up to four that must all hold. `!` in front means: not set.

A creature that never grows has 82 % of its stats until level 12, like the young ones around it.

- To walk on: `grass`, `path`, `flowers`, `reeds`, `bridge`, `sand`, `camp`.
- In the way: `water`, `trees`, `rock`, `fence`, `house`, `mill`, `barley`, `sign`, `clock`, `lamp`, `hill`.

Each map has exactly one `camp`, and everything on it must be within walking reach of the camp. `link` joins your area to another: `{ "from": "base:dawn_valley", "side": "north" }` means that walking off the north side of Dawn Valley leads to yours.

### Quests
`start` and `until` wait for something: `enter_area`, `talked`, `recruited`, `recruited_any`, `won`, `flag`, `level`, `finished`. Each step does one thing: `say`, `ask` (2 to 4 options, each setting a flag), `until`, `give`, `fight`, `set`, `rest` or `goal`. A step may have `by`, the person who speaks, and `if`, a flag it needs. Flags begin with your pack's id.

## Changing what is there

```json
"patches": [
  { "target": "base:brindew", "op": "append", "path": "moves", "value": [12, "moonmarsh:reed_hum"] }
]
```

`op` is `set`, `add`, `multiply`, `append` or `remove`. Patches run in the order of the packs. The result is checked like everything else. If two packs set the same thing, the later one counts, and the packs page says so.

## On, off, and gone

Creatures from a pack that is switched off or removed go to sleep with everything they know, and wake when it returns. A team code names the packs it needs, and the other player must have the same versions. A pack that touches creatures, moves or traits changes matches; one that changes only looks or places doesn't matter for codes.

Limits: 1 MB for a file, 200 creatures, 400 of anything else. All packs share about 5 MB of the browser's storage with your other games.

Please invent your own creatures. Don't put in ones from other games, real people, or brands.

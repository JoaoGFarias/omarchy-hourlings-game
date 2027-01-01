# Accessibility audit: Hourlings

This is a job for a person. You do not need to know the game or its code. Work through the steps, tick the list at the end, and write what you find into this file.

## The game

A creature-collecting story. In Dawn Valley the sun is always about to rise. You walk around, talk to people, pick up gifts and meet creatures called Hourlings. In a match each side picks at the same moment: a move, a swap, or a wait. There are six "hours" (types) on a dial, and each beats the next two. A creature you meet joins you if you win its trust (100) within ten turns. Seven chapters in seven places; the steps below use the first one, where you decide whether to wind the valley clock. You can add packs (files with new creatures and places) and swap team codes to play someone's team. Nothing is timed.

## Install and start

Install it with `omarchy games vibes install https://github.com/lantern-row-games/omarchy-hourlings-game.git`. Start it from the app launcher (Game Vibes) or with `omarchy games vibes launch hourlings`. It saves by itself.

- **Title:** Space begins or continues; **Opponents** (Gentle, Normal, Hard); **Packs**; **Codes**; **New game** (press twice).
- **Options:** press **O** on the title or pause screen. **Language**, **Movement** (As the system says, Less, Full), **Glow** (On, Off; dark themes only), **Sound**, **Music**, **Log**. **Esc** goes back. Changing the language reloads the game.
- **Log:** Options, then **Log**, then **Show** or **Save as a file** (saves `hourlings-log.txt`, normally in Downloads).
- If a letter key opens something belonging to Game Vibes itself, the keyboard is not inside the game. Note it, then click once in the game.

| Key | Does |
| --- | --- |
| Arrows / WASD | Walk; in boxes, move between buttons |
| Space / Enter | Talk, meet, choose; skip ahead while a turn is shown |
| 1 to 4 | Use a move in a match |
| J, T, K, C, L | Journal, team, packs, team codes, places nearby |
| B / Backspace | Close the book |
| I | Read out where things stand |
| Esc / P | Close the book; pause; resume |
| N (title) | New game |
| M, ?, Q | Sound; help; back to Game Vibes while paused |

Gamepad (Xbox names): stick or cross = walk or move between buttons, A = choose, B = close the book, X = journal, Y = places, left bumper = team, right bumper = packs, Back/Select = help, Start = pause. On the title, pause, end and options screens the stick or cross goes from button to button, A presses and B goes back.

## What to test with

- **Screen reader:** Orca. Install with `omarchy pkg add orca`. Close all Chromium windows, then `chromium --force-renderer-accessibility --app="$(omarchy games vibes launch --url hourlings)"` and run `orca`. **Orca+A** (Orca key: Insert, or Caps Lock in the laptop layout) switches browse and focus mode.
- **Keyboard only.**
- **A physical gamepad.** Write down its model.
- **200% zoom:** Ctrl and +.
- **Reduced motion:** Options, Movement, Less; also "As the system says" with Chromium started with `--force-prefers-reduced-motion`.
- **Themes:** dark (`omarchy theme set "Tokyo Night"`), light (`"Catppuccin Latte"`), near-monochrome (`"Vantablack"`, `"White"`). Close and reopen the game after each change. Set your own theme back afterwards.

## Steps

**1. Screen reader: title, help, options**
- **Do:** Open with Orca. Tab through. Choose an opponent level. Press ?, read it, press a key. Press O, visit every button, press Esc.
- **Expect:** A dialog "Hourlings" is announced and the goal can be read. The level buttons say which is pressed. Help and every option can be read. Note where focus is after Esc.

**2. Screen reader: talking**
- **Do:** Press Space. Read the opening and go on with Space. Take note of the quest.
- **Expect:** Each speaker and line is spoken once ("Juno: A mender! ..."), gifts are announced ("...: 2 for you"), and focus is on "Go on". A held key does not run through several lines.

**3. Screen reader: finding your way**
- **Do:** Press L. Choose "Wenna" from the list. Then walk with the arrows and press I now and then. Walk near a person or thing without the list.
- **Expect:** Places are listed with direction and distance in steps; choosing one walks you there and starts the talk. I speaks the area, your task and the nearest places. **Recently fixed, please check:** as a person, creature, gift, sign, clock or camp comes within reach, the line at the bottom is spoken once, with its key ("Space: talk to Wenna"). It is not spoken while a chosen place walks you there. Say whether it comes too often or interrupts.

**4. Screen reader: a match**
- **Do:** Use L to go to a creature. Play the match: moves with 1 to 4, a wait, a gift, a swap if you have two. Press I on your turn.
- **Expect:** "... looks at you. Win its trust within ten turns." Each event is spoken in order (move, harm, "Trust grows by 10: a calm turn."). Each move button says name, hour, Breath cost, and "strong" or "weak". I speaks both creatures' health, Breath, state and trust. When trust is 100, "Invite" can be pressed. Note where focus goes while the turn plays and after it.

**5. Screen reader: choosing three, journal and team**
- **Do:** Meet Corin by the bridge (after your first friend joins) and pick your team. Open J, T and K; open a creature in each; press I on a journal page.
- **Expect:** The other team is read before you choose; chosen ones say pressed and their order. In the book the tab, headings, texts and buttons can be read in order. **Recently fixed, please check:** I reads the name of the page and then the whole page, line by line, with pauses and each creature's hours; in a talk box it reads the speaker, the line and the answers. Say whether a long page is too much at once.

**6. Keyboard only: the chapter**
- **Do:** Without the mouse: play through to the choice "Wind it one notch" or "Leave the clock still" and to the end screen ("THE CLOCK HAS SPOKEN"). Pause in the middle, leave with Q, return.
- **Expect:** Everything works; the focused button is always visible; arrows reach every button in a box; you return where you were.

**7. Keyboard only: packs, codes, two at one computer**
- **Do:** K: Tab to "Choose a file" or paste a pack's text, then "Check and add" (paste some nonsense to see the error). C: copy your code, paste it under "Another person’s code", "Read the code", then "Shadow match" and "Two at this computer".
- **Expect:** Typing in a box does not walk or close anything; Esc leaves the box. Errors are spoken. With two players each turn is hidden behind "Player 2, your turn" and "Ready".

**8. Gamepad only**
- **Do:** Begin, talk, walk, meet a creature, play a match, open the book with X, Y and the bumpers, pause with Start, resume. Then try to open **Options**, choose the opponent level, start a new game, and leave the game.
- **Expect:** Everything can be done with the gamepad alone. **Recently added, please check:** the stick or cross reaches every button of the title, pause, end and options screens. No physical gamepad has been tried. Typing or pasting a code or a pack needs a keyboard.

**9. Contrast**
- **Do:** In each theme check title, talk box, names and health bars, trust bar, "strong"/"weak" and short-of-Breath text on move buttons, the dial, the tip at the bottom, book pages, over the brightest and darkest parts of the scene.
- **Expect:** Text 4.5:1 (large 3:1); hour signs, bars, Breath dots and focus ring 3:1.

**10. Information by colour alone**
- **Do:** Play in Vantablack and White.
- **Expect:** The six hours are told apart by shape; health and trust by number; strong and weak by ▲ ▼ and words; people, creatures and gifts stand out from the ground.

**11. Motion, flashing and sound**
- **Do:** Movement Full: walk, fight with strong hits. Repeat with Less. Then mute with M and play a match.
- **Expect:** Nothing flashes more than three times a second. Less: camera snaps without gliding, creatures and mill stay still, no shake. Note what still moves. Muted, nothing is lost. No time limits; note any message that leaves too soon (about 2 to 3 seconds) and cannot be seen again.

**12. 200% zoom and small windows**
- **Do:** At 200% zoom, and in a window about 640 × 360, go through title, options, help, talk, choosing three, a match, the book and end.
- **Expect:** Nothing cut off, overlapped or off screen; every button can be reached, by scrolling if needed. In a small window the dial is hidden in matches: say whether you miss it.

**13. Languages**
- **Do:** In Options choose English, Português, Español, Français, Deutsch and 简体中文 in turn; check title, a talk, a match, the journal and end. Also "Automatic" with Chinese: `LANG=zh_CN.UTF-8 LANGUAGE=zh_CN chromium --lang=zh-CN --app="$(omarchy games vibes launch --url hourlings)"`.
- **Expect:** No English left (names stay), no `{ }`, `undefined` or `NaN`, correct singular and plural, nothing cut off, Chinese characters not boxes, Orca in a fitting voice. A native speaker should judge the dialogue.

## Checklist

- [ ] 1. Title, help, options with screen reader
- [ ] 2. Talking
- [ ] 3. Finding your way
- [ ] 4. A match with screen reader
- [ ] 5. Choosing three, journal, team
- [ ] 6. The chapter, keyboard only
- [ ] 7. Packs, codes, two players
- [ ] 8. Gamepad only
- [ ] 9. Contrast in all themes
- [ ] 10. No information by colour alone
- [ ] 11. Motion, flashing, sound
- [ ] 12. 200% zoom and small windows
- [ ] 13. All six languages

## What is already covered, and what is not

**Automated checks** (`npm test`, `npm run browser`): matches, computer players, packs, team codes, walking, quests and saving have unit tests; every language has every text. A headless browser plays the chapter to its end with both choices and resumes it, adds packs, checks focus on title, options and pause, that the places list exists as buttons, that a person within reach is announced once with the key, that I reads whole pages, that Movement Less takes effect, that the log holds no file paths, that nothing is cut off at 640 × 360 in all six languages, and that a pretend gamepad reaches every button of the title, pause, end and options screens.

**Never tested by a person:** no real screen reader, no physical gamepad, no measurement of contrast or flashing, no native-speaker review (translations were made by a language model).

**Known gaps:**
- The valley itself is a picture; what is around you is only given by L and I.
- Codes and packs can't be typed or pasted with a gamepad.
- The dial is hidden in matches in small or zoomed windows.

## How to report a finding

Write each finding at the end of this file, under "## Findings":

- **Step:** number from above
- **Steps to reproduce:** what you did, starting from opening the game
- **Expected:**
- **Actual:** (name of a screenshot or short recording if it helps)
- **Severity:** *blocker*: someone using that method or setting cannot start, play or finish the chapter, or flashing could harm someone. *major*: they can play, but miss information needed to play well or need help or a workaround. *minor*: awkward or cosmetic.
- **Setup:** theme, language, zoom, Orca or gamepad model
- **Log:** Options, Log, Save as a file, and keep it with this file. Read it first; it should hold no personal details.

## Findings

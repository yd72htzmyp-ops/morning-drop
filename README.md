# Morning Drop

A morning workout played like a rhythm game. A home-screen web app in plain HTML, CSS and JavaScript:
no build step, no backend, all data in `localStorage` on the phone.

| File | What it holds |
| --- | --- |
| `js/config.js` | Default routine, levels, XP, ranks, badges. Start here to change numbers |
| `js/logic.js` | The rules: day statuses, streak, levels, XP. No screen code |
| `js/game.js` | Motivation layer: weekly boss, quests, streak bonus, gear, weekly report |
| `js/player.js` | Guided workout: one clock drives timer, falling blocks and beeps |
| `js/app.js` | Screens, prompts, buttons |
| `js/editor.js` | Routine editor |
| `js/store.js` | Load, check, save, export, import |
| `js/mascot.js`, `js/audio.js`, `js/ui.js`, `js/dates.js` | Mascot and bosses, beeps and music, sheets and hold buttons, calendar helpers |
| `js/share.js` | Draws the "send proof" picture |
| `js/coach.js`, `voice/` | The recorded coach. Lines are in `tools/lines.json`, recorded by `tools/make-voice.py` |
| `sw.js` | Offline copy |

**After changing any file, bump `VERSION` in `sw.js`**, or phones keep showing the old version.
Phones pick up an update in the background and show it the next time the app is opened.

The default routine is copied into the saved data on first launch, so later edits to it in `config.js` only
reach a phone that already has data after Settings > Edit routine > Back to the original routine.

## Run and test

    npm start      # http://localhost:8080
    npm test       # rules, then the whole app at 390x844 and smaller (needs Playwright)

The coach's voice was generated with Kokoro-82M (Apache License 2.0). After re-recording, bump `VOICE_VERSION` in `sw.js`.

Fonts: Anton and Barlow Condensed, SIL Open Font License (texts in `fonts/`).

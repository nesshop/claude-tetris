# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Browser Tetris: vanilla JS, HTML5 Canvas, CSS. No dependencies, `package.json`, build step, linter or test suite. README, code comments and overlay text are in Spanish (HUD labels are in English).

## Commands

```powershell
start index.html              # open directly
python -m http.server 8000    # or: npx serve .  -> http://localhost:8000
node --check game.js          # syntax check, same for the other .js (only automated check)
```

Verify behavior changes by playing in a browser.

## Architecture

Classic scripts (not modules) loaded at the end of `<body>`, in order: `game.js` (core), `skins.js`, `records.js`, `pause.js`, then an inline `boot()`. Each feature has its own `.js` + `.css` pair and its own container in `index.html`. `boot()` calls `showStartScreen()` (defined by `records.js`) or, failing that, `init()`.

- **Extension points** in `game.js`: features hook in with `on(event, fn)` (`init`, `lock` with `{ cleared }`, `gameover`, `pause`, `resume`, `theme`) and by reassigning `colors` / `paintBlock`. Restarting from pause emits `init` without `resume`.
- **Before the first game** `started` is `false` and `current` is undefined: keys and pause are ignored and `redraw()` does nothing.
- **Start level:** `startLevel` feeds the level formula of the running game too, so change it only between games (`pause.js` defers it).
- **Skins** set `data-skin` on `<html>` and override the CSS variables of `style.css`; menus must use those variables. Neon forces the dark theme.
- **localStorage** keys: `tetris.records`, `tetris.skin`.

- **State** in `game.js` is a set of module-level `let`s (`board`, `current`, `next`, `score`, `dropInterval`, `animId`, etc.). `init()` resets all of them and doubles as the restart handler, so new state must be reset there.
- **One number encodes piece type and color.** `board` cells and piece shape matrices hold `0` (empty) or `1`–`7`, which index both `PIECES` and `COLORS`. Adding or reordering pieces means updating both arrays, the digits inside each shape, and the hardcoded `7` in `randomPiece()`.
- **Two paths move pieces down:** the `requestAnimationFrame` `loop` (gravity) and the `keydown` handler (`softDrop`/`hardDrop`). Both end in `lockPiece()` → `merge()` → `clearLines()` → `spawn()`, and `spawn()` calls `endGame()` if the new piece collides. Game over can therefore happen in the middle of a `loop` frame or a key event.
- **HUD** is not redrawn by `draw()`; call `updateHUD()` after changing score, lines or level. The next-piece preview is redrawn only from `spawn()`.
- **Overlays:** `#overlay` (game over), `#pause-overlay` and `#start-screen`, all toggled with the `hidden` class.
- **Board size:** changing `COLS`, `ROWS` or `BLOCK` also requires updating `width`/`height` of `<canvas id="board">` in `index.html`. `drawNext()` has its own cell size and assumes a 4×4 preview grid.

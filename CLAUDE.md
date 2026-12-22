# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Browser Tetris: vanilla JS, HTML5 Canvas, CSS. No dependencies, `package.json`, build step, linter or test suite. README, code comments and overlay text are in Spanish (HUD labels are in English).

## Commands

```powershell
start index.html              # open directly
python -m http.server 8000    # or: npx serve .  -> http://localhost:8000
node --check game.js          # syntax check (only automated check available)
```

Verify behavior changes by playing in a browser.

## Architecture

All logic is in `game.js`, a classic script (not a module) loaded at the end of `<body>`. It grabs DOM elements by id from `index.html` at load time and calls `init()` immediately.

- **State** is a set of module-level `let`s (`board`, `current`, `next`, `score`, `dropInterval`, `animId`, etc.). `init()` resets all of them and doubles as the restart handler, so new state must be reset there.
- **One number encodes piece type and color.** `board` cells and piece shape matrices hold `0` (empty) or `1`–`7`, which index both `PIECES` and `COLORS`. Adding or reordering pieces means updating both arrays, the digits inside each shape, and the hardcoded `7` in `randomPiece()`.
- **Two paths move pieces down:** the `requestAnimationFrame` `loop` (gravity) and the `keydown` handler (`softDrop`/`hardDrop`). Both end in `lockPiece()` → `merge()` → `clearLines()` → `spawn()`, and `spawn()` calls `endGame()` if the new piece collides. Game over can therefore happen in the middle of a `loop` frame or a key event.
- **HUD** is not redrawn by `draw()`; call `updateHUD()` after changing score, lines or level. The next-piece preview is redrawn only from `spawn()`.
- **Overlay** (`#overlay`) is shared by pause and game over, toggled with the `hidden` class.
- **Board size:** changing `COLS`, `ROWS` or `BLOCK` also requires updating `width`/`height` of `<canvas id="board">` in `index.html`. `drawNext()` has its own cell size and assumes a 4×4 preview grid.

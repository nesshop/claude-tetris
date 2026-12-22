'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - azul pálido
  '#ffb74d', // L - orange
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const RECORDS_KEY = 'tetris.records';
const MAX_RECORDS = 5;
const MAX_NAME = 12;
const DEFAULT_NAME = 'Anónimo';

// Cada skin define su paleta (mismos índices que PIECES) y cómo pintar un bloque.
// El resto de la apariencia (fondo, paneles, rejilla) va en style.css con [data-skin].
const SKINS = {
  retro: { colors: COLORS, paint: paintRetro },
  neon: {
    colors: [null, '#00f0ff', '#fff200', '#d400ff', '#39ff14', '#ff1744', '#2979ff', '#ff9100'],
    paint: paintNeon,
  },
  pastel: {
    colors: [null, '#a8e6ef', '#fdeaa7', '#d7bde9', '#bfe6c3', '#f7b7b7', '#b9d3f7', '#fdd3a8'],
    paint: paintPastel,
  },
  pixel: {
    colors: [null, '#29adff', '#ffcc27', '#a35bc9', '#00b543', '#e8304f', '#5a6fd6', '#f28a1e'],
    paint: paintPixel,
  },
};
const SKIN_KEY = 'tetris-skin';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const resumeBtn = document.getElementById('resume-btn');
const pauseOptions = document.getElementById('pause-options');
const controlsBtn = document.getElementById('controls-btn');
const pauseControls = document.getElementById('pause-controls');
const startLevelSelect = document.getElementById('start-level');
const themeToggle = document.getElementById('theme-toggle');
const themeLabel = document.getElementById('theme-label');
const overlayHighlight = document.getElementById('overlay-highlight');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
const recordsPanel = document.getElementById('records');
const recordsList = document.getElementById('records-list');
const recordsStats = document.getElementById('records-stats');
const resetRecordsBtn = document.getElementById('reset-records-btn');
const skinSelect = document.getElementById('skin-select');

let gridColor = '#22222e';
let skin = SKINS.retro;

// Relee los colores de CSS y repinta, aunque el juego esté en pausa o terminado
function repaint() {
  gridColor = getComputedStyle(document.documentElement).getPropertyValue('--grid').trim() || gridColor;
  if (!current) return;
  draw();
  drawNext();
}

function loadSkin() {
  try {
    return localStorage.getItem(SKIN_KEY);
  } catch {
    return null; // almacenamiento bloqueado
  }
}

function saveSkin(name) {
  try {
    localStorage.setItem(SKIN_KEY, name);
  } catch {
    // sin persistencia: la skin vale solo para esta sesión
  }
}

function applySkin(name) {
  if (!Object.prototype.hasOwnProperty.call(SKINS, name)) name = 'retro';
  skin = SKINS[name];
  document.documentElement.dataset.skin = name;
  skinSelect.value = name;
  repaint();
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const light = theme === 'light';
  themeToggle.setAttribute('aria-checked', String(light));
  themeLabel.textContent = light ? 'Claro' : 'Oscuro';
  repaint();
}

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let startLevel;   // nivel con el que empezó la partida actual
let ignoreRepeat; // descarta el autorepeat de teclas que venían pulsadas desde el menú

function speedFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

// combo: piezas consecutivas que limpian al menos una línea
let started = false, combo, maxCombo;
// entrada del top creada en la partida recién terminada (null si no entró)
let currentEntry = null;
let records = loadRecords();

function emptyRecords() {
  return { top: [], bestCombo: 0, maxLines: 0 };
}

// localStorage puede no estar disponible o contener datos corruptos
function loadRecords() {
  const result = emptyRecords();
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    const count = v => Number.isInteger(v) && v > 0 ? v : 0;
    result.bestCombo = count(data?.bestCombo);
    result.maxLines = count(data?.maxLines);
    if (Array.isArray(data?.top)) {
      result.top = data.top
        .filter(e => e && Number.isFinite(e.score) && e.score > 0)
        .map(e => ({ name: cleanName(e.name), score: e.score }))
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_RECORDS);
    }
  } catch {
    // sin datos válidos: se empieza de cero
  }
  return result;
}

function saveRecords() {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // sin almacenamiento los récords duran lo que dure la página
  }
}

function cleanName(name) {
  return (typeof name === 'string' && name.trim().slice(0, MAX_NAME)) || DEFAULT_NAME;
}

// guarda la partida terminada y devuelve su entrada en el top, o null
function registerGame() {
  records.bestCombo = Math.max(records.bestCombo, maxCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  let entry = { name: DEFAULT_NAME, score };
  // en caso de empate queda por delante la puntuación más antigua
  let pos = records.top.findIndex(e => score > e.score);
  if (pos === -1) pos = records.top.length;
  if (score > 0 && pos < MAX_RECORDS) {
    records.top.splice(pos, 0, entry);
    records.top.length = Math.min(records.top.length, MAX_RECORDS);
  } else {
    entry = null;
  }
  saveRecords();
  return entry;
}

function addCell(row, className, text) {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  row.appendChild(span);
}

function renderRecords() {
  recordsList.textContent = '';
  records.top.forEach((entry, i) => {
    const row = document.createElement('li');
    if (entry === currentEntry) row.className = 'current';
    addCell(row, 'rank', `${i + 1}.`);
    addCell(row, 'name', entry.name);
    addCell(row, 'points', entry.score.toLocaleString());
    recordsList.appendChild(row);
  });
  if (!records.top.length) {
    const row = document.createElement('li');
    row.className = 'empty';
    row.textContent = 'Sin récords todavía';
    recordsList.appendChild(row);
  }
  recordsStats.textContent = `Mejor combo: ${records.bestCombo} · Máx. líneas: ${records.maxLines}`;
}

// overlay común a inicio, pausa y game over
function showOverlay(title, text, { button = 'Reiniciar', showRecords = true, isPause = false } = {}) {
  overlayTitle.textContent = title;
  overlayScore.textContent = text;
  restartBtn.textContent = button;
  recordsPanel.classList.toggle('hidden', !showRecords);
  overlayHighlight.classList.add('hidden');
  nameForm.classList.add('hidden');
  if (showRecords) renderRecords();
  resumeBtn.classList.toggle('hidden', !isPause);
  pauseOptions.classList.toggle('hidden', !isPause);
  setControlsVisible(false);
  overlay.classList.remove('hidden');
}

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = startLevel + Math.floor(lines / 10);
    dropInterval = speedFor(level);
    updateHUD();
  }
  return cleared;
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  combo = clearLines() ? combo + 1 : 0;
  maxCombo = Math.max(maxCombo, combo);
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  // save/restore evita que shadowBlur o globalAlpha se filtren a otros dibujos
  context.save();
  context.globalAlpha = alpha ?? 1;
  skin.paint(context, x * size, y * size, size, skin.colors[colorIndex]);
  context.restore();
}

function paintRetro(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(px + 1, py + 1, size - 2, 4);
}

function paintNeon(context, px, py, size, color) {
  context.shadowColor = color;
  context.shadowBlur = 14;
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.strokeRect(px + 3, py + 3, size - 6, size - 6);
  // relleno tenue para que el interior no quede hueco
  context.shadowBlur = 0;
  context.globalAlpha *= 0.3;
  context.fillStyle = color;
  context.fillRect(px + 4, py + 4, size - 8, size - 8);
}

// Rectángulo redondeado trazado a mano (sin depender de ctx.roundRect)
function roundedPath(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + w - r, y);
  context.quadraticCurveTo(x + w, y, x + w, y + r);
  context.lineTo(x + w, y + h - r);
  context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  context.lineTo(x + r, y + h);
  context.quadraticCurveTo(x, y + h, x, y + h - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function paintPastel(context, px, py, size, color) {
  context.fillStyle = color;
  roundedPath(context, px + 1.5, py + 1.5, size - 3, size - 3, size * 0.3);
  context.fill();
  // brillo suave
  context.fillStyle = 'rgba(255,255,255,0.45)';
  roundedPath(context, px + 6, py + 4, size - 12, size * 0.2, size * 0.1);
  context.fill();
}

// Textura sobre una rejilla de 10×10 "píxeles": [columna, fila] de cada mota
const PIXEL_LIGHT = [[2,2],[3,2],[2,3],[5,4],[4,6]];
const PIXEL_DARK = [[6,3],[7,5],[3,5],[5,7],[7,7],[2,7]];

function paintPixel(context, px, py, size, color) {
  const u = size / 10;
  const dot = (c, r, w, h) => context.fillRect(px + c * u, py + r * u, w * u, h * u);
  context.fillStyle = color;
  dot(0, 0, 10, 10);
  // bisel claro arriba/izquierda, oscuro abajo/derecha
  context.fillStyle = 'rgba(255,255,255,0.4)';
  dot(0, 0, 9, 1);
  dot(0, 1, 1, 8);
  PIXEL_LIGHT.forEach(([c, r]) => dot(c, r, 1, 1));
  context.fillStyle = 'rgba(0,0,0,0.35)';
  dot(1, 9, 9, 1);
  dot(9, 1, 1, 8);
  PIXEL_DARK.forEach(([c, r]) => dot(c, r, 1, 1));
}

function drawGrid() {
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // en game over la pieza nueva se solapa con el tablero: no dibujarla
  if (gameOver) return;

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  draw(); // tablero final (en caída dura no habría otro repintado)
  currentEntry = registerGame();
  showOverlay('GAME OVER', `Puntuación: ${score.toLocaleString()}`);
  if (currentEntry) {
    overlayHighlight.textContent = `¡Entras en el top 5! Puesto ${records.top.indexOf(currentEntry) + 1}`;
    overlayHighlight.classList.remove('hidden');
    nameInput.value = '';
    nameForm.classList.remove('hidden');
    nameInput.focus();
  }
}

function hideOverlay() {
  overlay.classList.add('hidden');
  // que Space/Enter/flechas no sigan actuando sobre un botón o el selector
  document.activeElement?.blur();
}

function setControlsVisible(visible) {
  pauseControls.classList.toggle('hidden', !visible);
  controlsBtn.setAttribute('aria-expanded', String(visible));
  controlsBtn.textContent = visible ? 'Ocultar controles' : 'Ver controles';
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  cancelAnimationFrame(animId);
  if (paused) {
    showOverlay('PAUSA', '', { showRecords: false, isPause: true });
    resumeBtn.focus();
  } else {
    hideOverlay();
    ignoreRepeat = true;
    lastTime = performance.now(); // el tiempo en pausa no cuenta para la gravedad
    animId = requestAnimationFrame(loop);
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
      // endGame() no puede cancelar el frame en curso: cortar aquí
      if (gameOver) return;
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  startLevel = Number(startLevelSelect.value) || 1;
  level = startLevel;
  paused = false;
  gameOver = false;
  started = true;
  combo = 0;
  maxCombo = 0;
  currentEntry = null;
  dropInterval = speedFor(level);
  ignoreRepeat = true;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  hideOverlay();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  // en la pantalla de inicio y al escribir el nombre no hay controles de juego
  if (!started || e.target === nameInput) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // atajos del navegador
    e.preventDefault();
    if (!e.repeat) togglePause();
    return;
  }
  if (paused) {
    // una tecla mantenida al pausar no debe activar el botón enfocado
    if (e.repeat && (e.code === 'Space' || e.code === 'Enter')) e.preventDefault();
    return;
  }
  if (gameOver) return;
  if (e.repeat && ignoreRepeat) {
    e.preventDefault();
    return;
  }
  ignoreRepeat = false;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', () => {
  restartBtn.blur(); // evita que Space active el botón durante la partida
  init();
});

// el nombre se guarda según se escribe: no se pierde al reiniciar sin pulsar Guardar
nameInput.addEventListener('input', () => {
  if (!currentEntry) return;
  currentEntry.name = cleanName(nameInput.value);
  saveRecords();
  renderRecords();
});

// si Space seguía pulsado (caída) al terminar la partida, no llenar el campo
nameInput.addEventListener('keydown', e => {
  if (e.repeat && e.code === 'Space') e.preventDefault();
});

nameForm.addEventListener('submit', e => {
  e.preventDefault();
  nameForm.classList.add('hidden');
});

resetRecordsBtn.addEventListener('click', () => {
  resetRecordsBtn.blur();
  if (!confirm('¿Borrar todos los récords?')) return;
  records = emptyRecords();
  currentEntry = null;
  saveRecords();
  overlayHighlight.classList.add('hidden');
  nameForm.classList.add('hidden');
  renderRecords();
});

resumeBtn.addEventListener('click', togglePause);
controlsBtn.addEventListener('click', () => {
  setControlsVisible(pauseControls.classList.contains('hidden'));
});

themeToggle.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeToggle.blur(); // evita que Space active el botón durante la partida
});

// Teclas del juego con el selector enfocado: no deben cambiar la skin
skinSelect.addEventListener('keydown', e => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyP', 'KeyX'].includes(e.code)) {
    e.preventDefault();
    skinSelect.blur();
  }
});

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  saveSkin(skinSelect.value);
  skinSelect.blur();
});

applyTheme('dark');
applySkin(loadSkin());

showOverlay('RÉCORDS', '', { button: 'Jugar' });

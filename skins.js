'use strict';

// Temas visuales / skins
// Cada skin cambia la paleta (colors) y el pintado de bloques (paintBlock) de game.js;
// el resto de la apariencia sale de skins.css a través de <html data-skin="...">.
(() => {
  const STORAGE_KEY = 'tetris.skin';

  // px, py: esquina superior izquierda de la celda, en píxeles.
  // drawBlock ya fijó globalAlpha (ghost); save/restore lo deja como estaba.
  function paintNeon(context, px, py, size, color) {
    context.save();
    context.shadowColor = color;
    context.shadowBlur = size * 0.5;
    context.fillStyle = color;
    context.fillRect(px + 3, py + 3, size - 6, size - 6);
    // núcleo claro, sin glow
    context.shadowBlur = 0;
    context.strokeStyle = 'rgba(255,255,255,0.65)';
    context.lineWidth = 1.5;
    context.strokeRect(px + 6, py + 6, size - 12, size - 12);
    context.restore();
  }

  // sin roundRect (navegadores antiguos) las esquinas quedan rectas
  function roundedPath(context, x, y, w, h, radius) {
    context.beginPath();
    if (context.roundRect) context.roundRect(x, y, w, h, radius);
    else context.rect(x, y, w, h);
  }

  function paintPastel(context, px, py, size, color) {
    context.save();
    roundedPath(context, px + 1.5, py + 1.5, size - 3, size - 3, size * 0.3);
    context.fillStyle = color;
    context.fill();
    // el ghost (translúcido) lleva contorno marcado: el relleno pastel casi no se ve en claro
    const ghost = context.globalAlpha < 1;
    context.strokeStyle = ghost ? '#6b4f8a' : 'rgba(60,40,80,0.22)';
    context.lineWidth = ghost ? 2 : 1;
    context.stroke();
    // brillo suave
    roundedPath(context, px + 6, py + 5, size - 12, size * 0.2, size * 0.1);
    context.fillStyle = 'rgba(255,255,255,0.45)';
    context.fill();
    context.restore();
  }

  // textura de 7x7 "píxeles": L = luz, S = sombra, . = color base
  const PIXEL_PATTERN = [
    'LLLLLLS',
    'LLL...S',
    'LL.S..S',
    'L.....S',
    'L..L.SS',
    'L...SSS',
    'SSSSSSS',
  ];

  function paintPixel(context, px, py, size, color) {
    const dot = (size - 2) / PIXEL_PATTERN.length;
    context.save();
    context.fillStyle = color;
    context.fillRect(px + 1, py + 1, size - 2, size - 2);
    PIXEL_PATTERN.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        if (row[c] === '.') continue;
        context.fillStyle = row[c] === 'L' ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.3)';
        context.fillRect(px + 1 + c * dot, py + 1 + r * dot, dot, dot);
      }
    });
    context.restore();
  }

  // mismo orden que COLORS: I, O, T, S, Z, J, L
  const SKINS = {
    retro: { colors: COLORS, paint: paintRetro },
    neon: {
      colors: [null, '#00f0ff', '#fff01f', '#d24dff', '#39ff14', '#ff2d55', '#4d7cff', '#ff9500'],
      paint: paintNeon,
    },
    pastel: {
      colors: [null, '#8fd8e0', '#f9dc8a', '#cfa9e8', '#a8dca8', '#f4a6a6', '#aac4f5', '#f9c29a'],
      paint: paintPastel,
    },
    pixel: {
      colors: [null, '#29b6c8', '#e8b820', '#9c4fc4', '#4caf50', '#d94a3d', '#6f9fe8', '#e8862a'],
      paint: paintPixel,
    },
  };

  const buttons = document.querySelectorAll('#skin-section [data-skin-option]');
  let themeBeforeNeon = null; // tema a recuperar al salir de Neon

  const isSkin = name => Object.prototype.hasOwnProperty.call(SKINS, name);

  function loadSkin() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return isSkin(saved) ? saved : 'retro';
    } catch {
      return 'retro';
    }
  }

  function saveSkin(name) {
    try {
      localStorage.setItem(STORAGE_KEY, name);
    } catch {
      // sin almacenamiento: la elección dura hasta recargar
    }
  }

  function setSkin(name) {
    const root = document.documentElement;
    let theme = root.dataset.theme;

    // Neon es siempre oscuro
    if (name === 'neon') {
      themeBeforeNeon ??= theme;
      theme = 'dark';
    } else if (themeBeforeNeon) {
      theme = themeBeforeNeon;
      themeBeforeNeon = null;
    }
    themeToggle.disabled = name === 'neon';

    root.dataset.skin = name;
    colors = SKINS[name].colors;
    paintBlock = SKINS[name].paint;
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.skinOption === name)));

    // relee --grid, repinta y emite 'theme'
    applyTheme(theme);
  }

  // redraw() no pinta nada antes de la primera partida: rehacer aquí la rejilla
  on('theme', () => {
    if (current) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid();
  });

  buttons.forEach(button => {
    button.addEventListener('click', () => {
      setSkin(button.dataset.skinOption);
      saveSkin(button.dataset.skinOption);
      button.blur(); // evita que Space active el botón durante la partida
    });
  });

  setSkin(loadSkin());
})();

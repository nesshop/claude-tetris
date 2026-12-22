'use strict';

// Menú de pausa
(() => {
  const mainView = document.getElementById('pause-main');
  const controlsView = document.getElementById('pause-controls');
  const resumeBtn = document.getElementById('pause-resume-btn');
  const restartBtn = document.getElementById('pause-restart-btn');
  const controlsBtn = document.getElementById('pause-controls-btn');
  const backBtn = document.getElementById('pause-back-btn');
  const levelSelect = document.getElementById('pause-level');

  // El nivel elegido no se asigna a startLevel al momento: game.js lo usa para
  // calcular el nivel de la partida en curso. Se aplica al empezar otra.
  let nextLevel = startLevel;
  levelSelect.value = String(nextLevel);

  let lastFocus = resumeBtn;
  // teclas cuya pulsación inicial llegó jugando: solo ellas pueden autorrepetirse
  const freshKeys = new Set();

  function showView(view, focusTarget) {
    mainView.hidden = view !== mainView;
    controlsView.hidden = view !== controlsView;
    focusTarget.focus();
  }

  function releaseFocus() {
    if (pauseOverlay.contains(document.activeElement)) document.activeElement.blur();
  }

  function focusables() {
    return [...pauseOverlay.querySelectorAll('button, select')]
      .filter(el => !el.closest('[hidden]'));
  }

  resumeBtn.addEventListener('click', togglePause);
  restartBtn.addEventListener('click', () => {
    startLevel = nextLevel;
    init();
  });
  controlsBtn.addEventListener('click', () => showView(controlsView, backBtn));
  backBtn.addEventListener('click', () => showView(mainView, controlsBtn));
  levelSelect.addEventListener('change', () => { nextLevel = Number(levelSelect.value); });

  on('pause', () => {
    freshKeys.clear();
    showView(mainView, resumeBtn);
  });
  on('resume', releaseFocus);
  on('init', releaseFocus);
  // tras un game over ya no afecta a la partida: vale para el botón Reiniciar
  on('gameover', () => { startLevel = nextLevel; });

  // fase de captura: se ejecuta antes que el manejador de game.js
  window.addEventListener('keydown', e => {
    if (!started || gameOver) return;

    if (!paused) {
      if (!e.repeat) {
        freshKeys.add(e.code);
      } else if (!freshKeys.has(e.code)) {
        // mantenida desde la pausa: ignorar hasta que se suelte
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      return;
    }

    if (e.code === 'Tab') {
      // el foco no sale del menú
      e.preventDefault();
      const items = focusables();
      const i = items.indexOf(document.activeElement);
      const step = e.shiftKey ? -1 : 1;
      const from = i === -1 && e.shiftKey ? 0 : i;
      items[(from + step + items.length) % items.length].focus();
    } else if (e.repeat && (e.code === 'Space' || e.key === 'Enter')) {
      // una tecla mantenida no debe activar botones del menú
      e.preventDefault();
    } else if (e.code === 'KeyP' && !e.repeat && e.target === levelSelect) {
      // game.js ignora las teclas de un select: reanudar desde aquí
      e.preventDefault();
      e.stopImmediatePropagation();
      togglePause();
    }
  }, true);

  pauseOverlay.addEventListener('focusin', e => { lastFocus = e.target; });
  // clic en el fondo del menú: conservar el foco
  pauseOverlay.addEventListener('mousedown', e => {
    if (!e.target.closest('button, select, label')) e.preventDefault();
  });
  // clic fuera (p. ej. toggle de tema, que hace blur): devolver el foco al menú
  window.addEventListener('click', () => {
    if (paused && document.activeElement === document.body) lastFocus.focus();
  });
})();

'use strict';

// Tabla de records local.
// La puntuación que entra en el top se guarda nada más terminar la partida (como
// «Anónimo»); el campo de nombre solo renombra esa entrada. Así no se pierde al
// reiniciar, recargar o cerrar la pestaña sin pulsar Guardar.
(() => {
  const CLAVE = 'tetris.records';
  const MAX_ENTRADAS = 5;
  const MAX_NOMBRE = 12;
  const ANONIMO = 'Anónimo';
  const SILENCIO_MS = 600; // sin teclas antes de dar el foco al campo de nombre

  const startScreen = document.getElementById('start-screen');
  const panel = document.getElementById('gameover-records');
  const form = document.getElementById('records-form');
  const input = document.getElementById('records-nombre');
  const mensaje = document.getElementById('records-mensaje');

  // ---- Almacenamiento ----
  let memoria = sanear(null); // copia de respaldo si localStorage falla
  let persistente = true;

  function entero(v) {
    return Number.isSafeInteger(v) && v > 0 ? v : 0;
  }

  function recortar(nombre) {
    return Array.from(nombre.trim()).slice(0, MAX_NOMBRE).join('').trim();
  }

  // acepta cualquier cosa y devuelve siempre una estructura válida
  function sanear(datos) {
    const top = Array.isArray(datos?.top) ? datos.top : [];
    return {
      top: top
        .filter(e => e && typeof e.name === 'string' && entero(e.score))
        .map(e => ({ id: String(e.id ?? ''), name: recortar(e.name) || ANONIMO, score: e.score }))
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_ENTRADAS),
      bestCombo: entero(datos?.bestCombo),
      maxLines: entero(datos?.maxLines),
    };
  }

  // se relee en cada operación para no pisar lo guardado desde otra pestaña
  function leer() {
    if (!persistente) return memoria;
    let texto;
    try {
      texto = localStorage.getItem(CLAVE);
    } catch {
      persistente = false;
      return memoria;
    }
    try {
      memoria = sanear(JSON.parse(texto));
    } catch {
      memoria = sanear(null); // JSON corrupto: empezar de cero
    }
    return memoria;
  }

  function escribir(datos) {
    memoria = datos;
    try {
      localStorage.setItem(CLAVE, JSON.stringify(datos));
    } catch {
      persistente = false;
    }
  }

  // inserta detrás de las puntuaciones iguales; devuelve false si no cabe
  function insertar(datos, entrada) {
    if (!entrada.score) return false;
    let i = datos.top.findIndex(e => e.score < entrada.score);
    if (i === -1) i = datos.top.length;
    if (i >= MAX_ENTRADAS) return false;
    datos.top.splice(i, 0, entrada);
    datos.top.length = Math.min(datos.top.length, MAX_ENTRADAS);
    return true;
  }

  // ---- Partida en curso ----
  let combo = 0;      // piezas consecutivas que limpian línea
  let mejorCombo = 0; // el mejor de esta partida
  let actual = null;  // entrada de la última partida, si entró en el top

  function guardarMarcas() {
    const datos = leer();
    if (mejorCombo <= datos.bestCombo && lines <= datos.maxLines) return;
    datos.bestCombo = Math.max(datos.bestCombo, mejorCombo);
    datos.maxLines = Math.max(datos.maxLines, lines);
    escribir(datos);
  }

  // devuelve false si la entrada ya no existe (borrada o desplazada desde otra
  // pestaña): no se vuelve a insertar para no resucitar records borrados
  function renombrar() {
    const datos = leer();
    const guardada = datos.top.find(e => e.id === actual?.id);
    if (!guardada) return false;
    const nombre = recortar(input.value);
    if (nombre) {
      actual.name = guardada.name = nombre;
      escribir(datos);
    }
    return true;
  }

  // ---- Pintado ----
  function crear(tag, texto, clase) {
    const el = document.createElement(tag);
    el.textContent = texto;
    if (clase) el.className = clase;
    return el;
  }

  function pintar() {
    const datos = leer();
    for (const vista of document.querySelectorAll('.records-vista')) {
      const tabla = document.createElement('table');
      tabla.className = 'records-tabla';
      tabla.createCaption().textContent = `TOP ${MAX_ENTRADAS}`;
      const cuerpo = tabla.createTBody();
      for (let i = 0; i < MAX_ENTRADAS; i++) {
        const e = datos.top[i];
        const fila = cuerpo.insertRow();
        if (e && e.id === actual?.id) fila.className = 'records-nueva';
        fila.append(
          crear('td', `${i + 1}.`),
          crear('td', e ? e.name : '—'),
          crear('td', e ? e.score.toLocaleString() : '—'),
        );
      }
      const marcas = crear('p', `Mejor combo: ${datos.bestCombo} · Máx. líneas: ${datos.maxLines}`, 'records-marcas');
      vista.replaceChildren(tabla, marcas);
      if (!persistente) {
        vista.append(crear('p', 'Sin almacenamiento: solo se conservan en esta sesión.', 'records-aviso'));
      }
    }
  }

  // ---- Teclas heredadas de la partida ----
  // Tras el game over las teclas se ignoran hasta que hay un momento de silencio,
  // y la repetición de una tecla pulsada antes no escribe ni activa botones.
  let armado = false;
  let temporizador;
  const nuevas = new Set(); // teclas pulsadas ya con el campo disponible

  function esperarSilencio() {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      armado = true;
      if (!form.hidden) input.focus({ preventScroll: true });
    }, SILENCIO_MS);
  }

  function armar() {
    clearTimeout(temporizador);
    armado = true;
  }

  document.addEventListener('keydown', e => {
    if (!gameOver || overlay.classList.contains('hidden')) return;
    // atajos del navegador
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.code)) return;
    if (e.code === 'Tab') {
      armar();
      return;
    }
    if (!armado) {
      e.preventDefault();
      esperarSilencio();
    } else if (!e.repeat) {
      nuevas.add(e.code);
    } else if (!nuevas.has(e.code)) {
      e.preventDefault();
    }
  }, true);

  // si el jugador pulsa el campo con el ratón, no hay que esperar
  input.addEventListener('pointerdown', armar);

  // ---- Eventos ----
  on('init', () => {
    renombrar(); // Reiniciar sin pulsar Guardar conserva lo escrito
    actual = null;
    combo = 0;
    mejorCombo = 0;
    clearTimeout(temporizador);
    input.value = '';
    startScreen.classList.add('hidden');
  });

  on('lock', ({ cleared }) => {
    combo = cleared ? combo + 1 : 0;
    mejorCombo = Math.max(mejorCombo, combo);
    guardarMarcas();
  });

  on('gameover', () => {
    document.activeElement?.blur();
    armado = false;
    nuevas.clear();
    guardarMarcas();

    const datos = leer();
    const entrada = { id: `${Date.now()}-${Math.random()}`, name: ANONIMO, score };
    actual = insertar(datos, entrada) ? entrada : null;
    if (actual) escribir(datos);

    input.value = '';
    form.hidden = !actual;
    mensaje.textContent = actual
      ? `¡Entras en el top ${MAX_ENTRADAS}! Puesto ${datos.top.indexOf(entrada) + 1}`
      : `No entra en el top ${MAX_ENTRADAS}`;
    mensaje.classList.toggle('records-logro', Boolean(actual));
    pintar();
    esperarSilencio();
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    const guardado = renombrar();
    form.hidden = true;
    mensaje.textContent = guardado
      ? `Guardado como ${actual.name}`
      : 'Esa entrada ya no está en la tabla';
    mensaje.classList.toggle('records-logro', guardado);
    pintar();
  });

  // cerrar o recargar con un nombre a medio escribir
  window.addEventListener('pagehide', renombrar);

  for (const boton of document.querySelectorAll('.records-reset')) {
    boton.addEventListener('click', () => {
      boton.blur();
      if (!confirm('¿Borrar la tabla, el mejor combo y las líneas máximas?')) return;
      escribir(sanear(null));
      actual = null;
      form.hidden = true;
      // solo el overlay de game over tiene mensaje que actualizar
      if (panel.contains(boton)) mensaje.textContent = 'Records borrados';
      mensaje.classList.remove('records-logro');
      pintar();
    });
  }

  const playBtn = document.getElementById('play-btn');
  playBtn.addEventListener('click', init);

  // global: boot() la llama al cargar la página
  window.showStartScreen = () => {
    pintar();
    startScreen.classList.remove('hidden');
    playBtn.focus({ preventScroll: true }); // Enter o Space empiezan a jugar
  };
})();

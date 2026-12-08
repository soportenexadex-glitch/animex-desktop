/* Novedades de cada versión: se muestran una sola vez tras instalar o
 * actualizar (Ajustes → Aplicación → "Ver novedades" las reabre).
 */
(() => {
  const $ = (id) => document.getElementById(id);

  // De más nueva a más antigua.
  const ENTRIES = [
    {
      version: '0.4.10',
      title: 'Servidor elegido de verdad',
      items: [
        'Al elegir un servidor se intenta ese en exclusiva 40 segundos antes de pasar a otro.',
        'El selector muestra siempre el servidor real en uso (antes fingía "Automático").',
        'Las ventanas ocultas van como Chrome real para que más reproductores arranquen.',
      ],
    },
    {
      version: '0.4.9',
      title: 'Filtros y servidores',
      items: [
        'El filtro por tipo (Anime, Película, OVA…) ya separa también en JKanime.',
        'En MonosChinos el selector lista todos los servidores del capítulo y el que elijas se intenta el primero.',
      ],
    },
    {
      version: '0.4.8',
      title: 'Respeto al límite del servidor',
      items: [
        'Si JKanime limita las peticiones (error 429), la app enfría ese servidor 3 minutos y avisa claro en vez de colgarse o insistir.',
        'Los errores de red salen legibles y cortos, sin tecnicismos.',
        'Las carátulas se piden de una en una para no forzar el límite.',
      ],
    },
    {
      version: '0.4.7',
      title: 'Servidores, listas en vivo y vista del capítulo',
      items: [
        'Servidores: el selector lista TODOS los del capítulo (Mega, Streamwish, VOE, Filemoon…) y tu elección manda; Mega abre directo en iframe.',
        'Reproductor: botón "Siguiente capítulo" al terminar sin autoplay; sinopsis y avisos sin solaparse; barra flotante que no deja hueco en pantalla completa.',
        'Reportes: guardan el minuto donde estabas y el panel del admin lo muestra ("Ep 2 · min 4:32").',
        'Búsqueda vacía: las carátulas que falten se rellenan solas, una a una y con pausa ante fallos.',
        'Perfil: el chip usa tu último nombre guardado al arrancar (adiós al "…" desalineado).',
        'Listas: crea las tuyas propias (privadas), búscalas y bórralas; buscador con carátulas al compartir; botón para compartir cualquier lista existente.',
        'Compartidos en vivo: se sincronizan en tiempo real y todos los miembros pueden añadir o quitar animes.',
        'Recomendados bajo "De la misma saga", sin repetir la ficha ni la saga.',
        'Estabilidad: el hover pide sinopsis con calma (800 ms, una petición en vuelo) y la ficha reintenta sola si falla la red.',
        'Servidores caídos: si MonosChinos no responde, la ficha se abre igual desde JKanime y no se queda colgada (falla rápido avisando).',
        'Tu elección de servidor manda de verdad: si eliges Mega, reproduce Mega.',
      ],
    },
    {
      version: '0.4.6',
      title: 'Acciones rápidas, filtros múltiples y relacionados',
      items: [
        'Menú en cada carátula al pasar el ratón: ▶ ver, ⏰ añadir a Ver más tarde (se ilumina si ya está) y ✓ marcar episodios como vistos.',
        'Panel de vistos en la carátula: muestra "Vistos X de Y · sigue en el Z" y permite marcar 1..N de golpe o todos.',
        'Sinopsis en el hover, abreviada a unas 4 líneas, con caché para no repetir peticiones.',
        'Filtro de género múltiple: desplegable con 40 casillas; con varios marcados mezcla los resultados sin duplicados.',
        'Paginación numérica: páginas clicables (1 … actual, siguiente) más salto directo escribiendo el número.',
        'Botones atrás/adelante del ratón, como en el navegador (también salen del reproductor).',
        'Pantalla completa: la barra de controles flota sobre el vídeo y al ocultarse no deja hueco.',
        'Carátulas al compartir: miniaturas al elegir animes y póster bien dimensionado en las listas recibidas.',
        'Ficha del anime: sección "De la misma saga", "Del mismo género" (según tu filtro) y "Recomendados".',
        'El selector del episodio lista todos sus servidores y el elegido se intenta primero.',
      ],
    },
    {
      version: '0.4.5',
      title: 'Temas de apariencia',
      items: [
        '4 temas en Ajustes → Apariencia: Habitación (fondo nuevo + naranja), Clásico (fondo anterior + naranja), Sakura (fondo nuevo + rosa) y Océano (fondo anterior + azul).',
        'El fondo de la app alterna entre los dos wallpapers con velo oscuro para leer bien; el tema se guarda en tu cuenta y se sincroniza.',
      ],
    },
    {
      version: '0.4.4',
      title: 'Pantalla completa más limpia',
      items: [
        'Los controles se ocultan solos a los 5 segundos si no hay pausa y la velocidad de reproducción también está disponible en pantalla completa.',
      ],
    },
    {
      version: '0.4.3',
      title: 'Velocidad en pantalla completa',
      items: [
        'Control de velocidad dentro del reproductor a pantalla completa (antes solo estaba en ajustes).',
      ],
    },
    {
      version: '0.4.2',
      title: 'Auto-ocultar barra en fullscreen',
      items: [
        'La barra de controles se oculta sola a los 5 segundos en pantalla completa y vuelve al mover el ratón.',
      ],
    },
    {
      version: '0.4.1',
      title: 'Fullscreen limpio',
      items: [
        'Pantalla completa sin filas extra: solo el vídeo y la barra principal.',
      ],
    },
    {
      version: '0.4.0',
      title: 'Controles completos en pantalla completa',
      items: [
        'Barra propia con play/pausa, volumen, progreso con buffer, saltar intro, configuración y velocidad, más acciones con iconos (visto, descargar, PiP, fijar, reportar, sala).',
      ],
    },
    {
      version: '0.3.4',
      title: 'Correcciones internas',
      items: [
        'Arreglos de compilación y publicación automática.',
      ],
    },
    {
      version: '0.3.3',
      title: 'App Android',
      items: [
        'Versión Android con Capacitor y login con Google nativo.',
      ],
    },
    {
      version: '0.3.2',
      title: 'Iconos y responsive',
      items: [
        'Iconos en las acciones rápidas y la app ya no se desborda en ventanas pequeñas.',
      ],
    },
    {
      version: '0.3.1',
      title: 'Sala con aire',
      items: [
        'Modal de sala para ver juntos más espacioso y aviso de publicación automática.',
      ],
    },
    {
      version: '0.3.0',
      title: 'Aviso de actualizaciones',
      items: [
        'Al abrir avisa si hay versión nueva, con chivato fijo abajo a la derecha hasta que actualizas.',
      ],
    },
    {
      version: '0.2.1',
      title: 'Código de amigo',
      items: [
        'Añade amigos con su correo o con su código, además del correo.',
      ],
    },
    {
      version: '0.2.0',
      title: 'Sala instantánea y navegación',
      items: [
        'Crear sala al instante desde el episodio, memoria en disco de servidores caídos y lista única "Ver más tarde".',
        'Iconos SVG propios en la barra lateral y barras de desplazamiento rojas.',
      ],
    },
    {
      version: '0.1.4',
      title: 'Sala con mando compartido',
      items: [
        'En la sala manda quien actúa último (con protección anti-arrebato), favorito en las tarjetas y filtro de anime por defecto.',
      ],
    },
    {
      version: '0.1.3',
      title: 'Login con Google sin sesión',
      items: [
        'Entrar con Google funciona desde la puerta incluso sin sesión previa.',
      ],
    },
    {
      version: '0.1.2',
      title: 'Instalador en un clic',
      items: [
        'Instalador sin asistente: actualizar es un clic, y las releases salen publicadas directamente.',
      ],
    },
    {
      version: '0.1.1',
      title: 'Icono propio',
      items: [
        'Icono AX en la app, el exe y el instalador.',
      ],
    },
    {
      version: '0.1.0',
      title: 'Primera versión',
      items: [
        'Reproductor con HLS y MP4, reanudar donde lo dejaste, auto-siguiente y salto de intro.',
        'Cuenta en la nube (correo o Google): historial, favoritos y listas sincronizados.',
        'Salas para ver juntos, amigos, listas compartidas y reportes de episodios caídos.',
        'Discord Rich Presence, subtítulos externos (.srt), descarga de episodios en MP4 y mini-reproductor al navegar.',
        'Actualizador automático desde GitHub Releases.',
      ],
    },
  ];

  function cmp(a, b) {
    const pa = String(a || '').split('.').map(n => Number(n) || 0);
    const pb = String(b || '').split('.').map(n => Number(n) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  function pendingEntries(seen) {
    if (!seen) return ENTRIES.slice();
    return ENTRIES.filter(e => cmp(e.version, seen) > 0);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  let currentVersion = '';

  function render(list) {
    const body = $('changelogBody');
    if (!body) return;
    body.innerHTML = list.map(e =>
      `<div class="changelog-ver"><div class="changelog-title">v${esc(e.version)} · ${esc(e.title)}</div>` +
      `<ul class="changelog-items">${e.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`
    ).join('');
  }

  function open(list) {
    render(list);
    const m = $('changelogModal');
    if (m) m.classList.remove('hidden');
  }

  function close() {
    const m = $('changelogModal');
    if (m) m.classList.add('hidden');
  }

  async function markSeen(version) {
    try { await window.api.setChangelogSeen(version || currentVersion); } catch {}
  }

  async function checkAndShow() {
    try {
      const [v, s] = await Promise.all([
        window.api.getAppVersion().catch(() => null),
        window.api.getSettings().catch(() => null),
      ]);
      const version = typeof v === 'string' ? v : (v && (v.version || v.value)) || '';
      if (!version) return;
      currentVersion = version;
      const seen = (s && s.changelogSeen) || '';
      if (seen && cmp(version, seen) <= 0) return;
      const list = pendingEntries(seen);
      if (!list.length) { await markSeen(version); return; }
      open(list);
    } catch {}
  }

  function showAll() {
    render(ENTRIES.slice());
    const m = $('changelogModal');
    if (m) m.classList.remove('hidden');
    const b = $('changelogAcceptBtn');
    if (b) b.textContent = 'Cerrar';
  }

  function wire() {
    const acc = $('changelogAcceptBtn');
    if (acc) acc.addEventListener('click', async () => {
      close();
      await markSeen(currentVersion);
      acc.textContent = 'Aceptar';
    });
    const view = $('changelogViewBtn');
    if (view) view.addEventListener('click', showAll);
    const m = $('changelogModal');
    if (m) m.addEventListener('click', (e) => { if (e.target === m) close(); });
  }

  window.AnimeXChangelog = { check: checkAndShow, show: showAll };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { wire(); checkAndShow(); }, { once: true });
  } else {
    wire();
    checkAndShow();
  }
})();

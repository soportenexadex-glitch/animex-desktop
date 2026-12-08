(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  const GENRES = [
    ['', 'Género: todos'], ['accion', 'Acción'], ['aventura', 'Aventura'], ['artes-marciales', 'Artes Marciales'],
    ['ciencia-ficcion', 'Ciencia Ficción'], ['comedia', 'Comedia'], ['demonios', 'Demonios'], ['deportes', 'Deportes'],
    ['drama', 'Drama'], ['ecchi', 'Ecchi'], ['escolares', 'Escolares'], ['espacial', 'Espacial'], ['fantasia', 'Fantasía'],
    ['gore', 'Gore'], ['harem', 'Harem'], ['historico', 'Histórico'], ['horror', 'Horror'], ['josei', 'Josei'],
    ['juegos', 'Juegos'], ['lucha', 'Lucha'], ['magia', 'Magia'], ['mecha', 'Mecha'], ['militar', 'Militar'],
    ['misterio', 'Misterio'], ['musica', 'Música'], ['parodia', 'Parodia'], ['policia', 'Policía'],
    ['psicologico', 'Psicológico'], ['recuentos-de-la-vida', 'Recuentos de la vida'], ['romance', 'Romance'],
    ['samurai', 'Samurai'], ['seinen', 'Seinen'], ['shojo', 'Shojo'], ['shonen', 'Shonen'], ['sobrenatural', 'Sobrenatural'],
    ['superpoderes', 'Superpoderes'], ['suspenso', 'Suspenso'], ['terror', 'Terror'], ['vampiros', 'Vampiros'], ['yaoi', 'Yaoi'], ['yuri', 'Yuri'],
  ];
  const TYPES = [
    ['', 'Tipo: todos'], ['anime', 'Anime'], ['pelicula', 'Película'], ['ova', 'OVA'], ['ona', 'ONA'],
    ['especial', 'Especial'], ['corto', 'Corto'], ['donghua', 'Donghua'], ['audio-japones', 'Audio Japonés'],
  ];
  const STATUSES = [['', 'Estado: todos'], ['en-emision', 'En emisión'], ['finalizado', 'Finalizado']];
  const ORDERS = [['', 'Orden'], ['desc', 'Recientes primero'], ['asc', 'Antiguos primero']];

  const state = {
    view: 'home',
    previousView: 'home',
    viewStack: ['home'],
    viewIndex: 0,
    search: { query: '', page: 1, hasNext: false, results: [], filters: {} },
    detail: null,
    detailHistory: null,
    player: {
      anime: null,
      episode: 1,
      stream: null,
      hls: null,
      saveTimer: null,
      lastSavedAt: 0,
      resumeProgress: 0,
      duration: 0,
      servers: [],
      subtitleTrack: null,
      subtitleTimer: null,
    },
    settings: { activeSourceId: 'monoschinos', sources: [], player: {}, checkUpdatesOnStart: true, theme: 'habitacion' },
    lists: [],
    activeList: 'later',
    updatesRunning: false,
  };

  const el = {
    status: $('#statusText'),
    toast: $('#toast'),
    searchInput: $('#searchInput'),
    searchBtn: $('#searchBtn'),
    profileChip: $('#profileChip'),
    profileChipImg: $('#profileChipImg'),
    profileChipName: $('#profileChipName'),
    sourceSelect: $('#sourceSelect'),
    filterBar: $('#filterBar'),
    genreMulti: $('#genreMulti'),
    genreMultiBtn: $('#genreMultiBtn'),
    genreMultiPanel: $('#genreMultiPanel'),
    typeSelect: $('#typeSelect'),
    yearSelect: $('#yearSelect'),
    statusSelect: $('#statusSelect'),
    orderSelect: $('#orderSelect'),
    exploreBtn: $('#exploreBtn'),
    filterResetBtn: $('#filterResetBtn'),
    continueSection: $('#continueSection'),
    continueList: $('#continueList'),
    searchResults: $('#searchResults'),
    searchEmpty: $('#searchEmpty'),
    searchPager: $('#searchPager'),
    prevPageBtn: $('#prevPageBtn'),
    nextPageBtn: $('#nextPageBtn'),
    pageNums: $('#pageNums'),
    pageJumpInput: $('#pageJumpInput'),
    pageJumpBtn: $('#pageJumpBtn'),
    listsChips: $('#listsChips'),
    listsGrid: $('#listsGrid'),
    listsEmpty: $('#listsEmpty'),
    listsTitle: $('#listsTitle'),
    favoritesList: $('#favoritesList'),
    favoritesEmpty: $('#favoritesEmpty'),
    updatesBtn: $('#updatesBtn'),
    updatesInfo: $('#updatesInfo'),
    favBadge: $('#favBadge'),
    historyList: $('#historyList'),
    historyEmpty: $('#historyEmpty'),
    statAnimes: $('#statAnimes'),
    statEpisodes: $('#statEpisodes'),
    statCompleted: $('#statCompleted'),
    statTime: $('#statTime'),
    backFromDetail: $('#backFromDetail'),
    backFromPlayer: $('#backFromPlayer'),
    playerStateBadge: $('#playerStateBadge'),
    playerEpTitle: $('#playerEpTitle'),
    playerTime: $('#playerTime'),
    playerSeekBar: $('#playerSeekBar'),
    playerSeekBuffered: $('#playerSeekBuffered'),
    playerSeekFill: $('#playerSeekFill'),
    playPauseBtn: $('#playPauseBtn'),
    muteBtn: $('#muteBtn'),
    volumeSlider: $('#volumeSlider'),
    fsBtn: $('#fsBtn'),
    fsSpeedBtn: $('#fsSpeedBtn'),
    cfgToggle: $('#cfgToggle'),
    cfgHeadToggle: $('#cfgHeadToggle'),
    cfgChevron: $('#cfgChevron'),
    cfgBody: $('#cfgBody'),
    subtitleSelect: $('#subtitleSelect'),
    audioSelect: $('#audioSelect'),
    detailImage: $('#detailImage'),
    detailType: $('#detailType'),
    detailTitle: $('#detailTitle'),
    detailSynopsis: $('#detailSynopsis'),
    detailMeta: $('#detailMeta'),
    detailLists: $('#detailLists'),
    episodesCount: $('#episodesCount'),
    episodesList: $('#episodesList'),
    playerInfoCard: $('#playerInfoCard'),
    playerAnimePoster: $('#playerAnimePoster'),
    playerAnimeTitle: $('#playerAnimeTitle'),
    playerAnimeMeta: $('#playerAnimeMeta'),
    playerAnimeSynopsis: $('#playerAnimeSynopsis'),
    playerFollowBtn: $('#playerFollowBtn'),
    playerProgressCount: $('#playerProgressCount'),
    playerProgressFill: $('#playerProgressFill'),
    playerEpFilter: $('#playerEpFilter'),
    playerRelatedWrap: $('#playerRelatedWrap'),
    playerRelated: $('#playerRelated'),
    playerContinueWrap: $('#playerContinueWrap'),
    playerContinue: $('#playerContinue'),
    relatedSection: $('#relatedSection'),
    relatedSagaBlock: $('#relatedSagaBlock'),
    relatedSaga: $('#relatedSaga'),
    relatedGenreBlock: $('#relatedGenreBlock'),
    relatedGenreTitle: $('#relatedGenreTitle'),
    relatedGenre: $('#relatedGenre'),
    relatedRecoBlock: $('#relatedRecoBlock'),
    relatedReco: $('#relatedReco'),
    favoriteBtn: $('#favoriteBtn'),
    nextUnwatchedBtn: $('#nextUnwatchedBtn'),
    video: $('#videoPlayer'),
    embedFrame: $('#embedFrame'),
    playerOverlay: $('#playerOverlay'),
    playerOverlayText: $('#playerOverlayText'),
    playerNotice: $('#playerNotice'),
    playerEpisodesList: $('#playerEpisodesList'),
    prevEpBtn: $('#prevEpBtn'),
    nextEpBtn: $('#nextEpBtn'),
    autoNextToggle: $('#autoNextToggle'),
    serverSelect: $('#serverSelect'),
    speedSelect: $('#speedSelect'),
    skipIntroBtn: $('#skipIntroBtn'),
    nextEpCta: $('#nextEpCta'),
    ocrBtn: $('#ocrBtn'),
    ocrOverlay: $('#ocrOverlay'),
    watchedBtn: $('#watchedBtn'),
    downloadBtn: $('#downloadBtn'),
    pipBtn: $('#pipBtn'),
    pinBtn: $('#pinBtn'),
    reportBtn: $('#reportBtn'),
    skipCtaBtn: $('#skipCtaBtn'),
    downloadStatus: $('#downloadStatus'),
    subtitleCueStyle: $('#subtitleCueStyle'),
    sourcesList: $('#sourcesList'),
    addSourceForm: $('#addSourceForm'),
    newSourceName: $('#newSourceName'),
    newSourceUrl: $('#newSourceUrl'),
    newSourceType: $('#newSourceType'),
    skipIntroInput: $('#skipIntroInput'),
    subtitleSizeInput: $('#subtitleSizeInput'),
    subtitleColorInput: $('#subtitleColorInput'),
    subtitleOffsetInput: $('#subtitleOffsetInput'),
    autoNextCheck: $('#autoNextCheck'),
    autoSkipCheck: $('#autoSkipCheck'),
    pinCheck: $('#pinCheck'),
    updatesCheck: $('#updatesCheck'),
    savePlayerSettings: $('#savePlayerSettings'),
    exportBtn: $('#exportBtn'),
    importBtn: $('#importBtn'),
    settingsInfo: $('#settingsInfo'),
    recentRow: $('#recentRow'),
    recentChips: $('#recentChips'),
    clearRecentBtn: $('#clearRecentBtn'),
    discordCheck: $('#discordCheck'),
    saveDiscordBtn: $('#saveDiscordBtn'),
    discordTestBtn: $('#discordTestBtn'),
    discordStatus: $('#discordStatus'),
    miniPlayer: $('#miniPlayer'),
    miniSlot: $('#miniSlot'),
    miniTitle: $('#miniTitle'),
    miniClose: $('#miniClose'),
    themeGrid: $('#themeGrid'),
  };

  // ---------------- Temas de apariencia (Ajustes → Apariencia) ----------------
  const VALID_THEMES = ['habitacion', 'clasico', 'sakura', 'oceano'];
  function currentThemeId() {
    const t = state.settings && state.settings.theme;
    return VALID_THEMES.includes(t) ? t : 'habitacion';
  }
  function paintTheme() {
    const id = currentThemeId();
    document.body.dataset.theme = id;
    if (!el.themeGrid) return;
    for (const card of el.themeGrid.querySelectorAll('.theme-card')) {
      card.classList.toggle('selected', card.dataset.theme === id);
    }
  }
  async function setTheme(id) {
    if (!VALID_THEMES.includes(id)) return;
    document.body.dataset.theme = id;
    state.settings.theme = id;
    paintTheme();
    try {
      if (window.api.setTheme) await window.api.setTheme(id);
      toast('Tema aplicado');
    } catch (e) {
      toast('No se pudo guardar el tema', 'error');
    }
  }

  // Mini-reproductor: al salir de la vista del reproductor con algo en
  // reproducción, el <video>/<iframe> se traslada tal cual a la ventanita
  // (sigue sonando y avanzando); al volver, se devuelve a su sitio.
  let miniAnchor = null;

  function activeMediaEl() {
    if (el.video.currentSrc) return el.video;
    if (el.embedFrame.getAttribute('src')) return el.embedFrame;
    return null;
  }

  function updateMiniTitle() {
    const a = state.player.anime;
    el.miniTitle.textContent = a ? `${a.title || 'Anime'} · Episodio ${state.player.episode || 1}` : '—';
  }

  function minimizePlayer() {
    if (miniAnchor) return;
    const media = activeMediaEl();
    if (!media || !state.player.anime) return;
    miniAnchor = { el: media, parent: media.parentNode, next: media.nextSibling };
    el.miniSlot.appendChild(media);
    updateMiniTitle();
    el.miniPlayer.classList.remove('hidden');
  }

  function hideMiniUI() {
    el.miniPlayer.classList.add('hidden');
  }

  function restorePlayerMedia() {
    if (!miniAnchor) return;
    try {
      miniAnchor.parent.insertBefore(miniAnchor.el, miniAnchor.next);
    } catch {}
    miniAnchor = null;
    hideMiniUI();
  }

  function setStatus(msg = '') { el.status.textContent = msg; }

  let toastTimer;
  function toast(msg, type = 'info') {
    clearTimeout(toastTimer);
    el.toast.textContent = msg;
    el.toast.className = `toast ${type === 'error' ? 'error' : ''}`;
    el.toast.classList.remove('hidden');
    toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 3400);
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function fmtHours(sec) {
    const h = Math.floor((sec || 0) / 3600);
    if (h >= 1) return `${h} h`;
    return `${Math.max(0, Math.floor((sec || 0) / 60))} min`;
  }

  // Errores del puente principal: quita el envoltorio técnico y deja avisos
  // legibles y cortos (p. ej. el 429 con mensaje amable desde main).
  function cleanErr(e) {
    let m = String((e && e.message) || e || 'Error desconocido');
    m = m.replace(/^Error invoking remote method '[^']*':\s*(Error:\s*)?/, '');
    if (/429|Límite de peticiones/i.test(m)) return 'Límite de peticiones del servidor. Espera unos minutos.';
    return m.slice(0, 160);
  }

  function showView(name, opts = {}) {
    if (!opts.keepStack) {
      if (state.view !== name) state.previousView = state.view;
      // Pila de navegación para el botón atrás/adelante del ratón.
      if (name !== state.viewStack[state.viewIndex]) {
        state.viewStack = state.viewStack.slice(0, state.viewIndex + 1);
        state.viewStack.push(name);
        if (state.viewStack.length > 30) state.viewStack.shift();
        state.viewIndex = state.viewStack.length - 1;
      }
    }
    if (state.view === 'player' && name !== 'player') minimizePlayer();
    state.view = name;
    $$('.view').forEach(v => v.classList.remove('active'));
    const target = $(`#view-${name}`);
    if (target) target.classList.add('active');
    $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === name));
    if (name === 'player') restorePlayerMedia();
    if (name === 'home') loadContinueWatching();
    if (name === 'lists') loadLists();
    if (name === 'favorites') loadFavorites();
    if (name === 'history') loadHistory();
    if (name === 'settings') renderSettings();
    if (name === 'profile' || name === 'shared') {
      try { if (window.AnimeXSocial && window.AnimeXSocial.onView) window.AnimeXSocial.onView(name); } catch {}
    }
  }

  function stackGoTo(index) {
    if (index < 0 || index >= state.viewStack.length || index === state.viewIndex) return;
    let name = state.viewStack[index];
    // Salir del reproductor con el botón del ratón equivale a "volver".
    if (state.view === 'player') {
      persistProgress(true).catch(() => {});
      stopPlayer();
      if (!state.detail && name === 'detail') name = 'home';
    }
    state.viewIndex = index;
    state.previousView = state.viewStack[Math.max(0, index - 1)] || 'home';
    showView(name, { keepStack: true });
  }

  // Botones laterales del ratón: atrás (3) y adelante (4), como en el navegador.
  // No interfiere con el clic derecho (botón 2), que sigue marcando episodios.
  document.addEventListener('mousedown', (e) => {
    if (e.button === 3) {
      e.preventDefault();
      stackGoTo(state.viewIndex - 1);
    } else if (e.button === 4) {
      e.preventDefault();
      stackGoTo(state.viewIndex + 1);
    }
  });

  el.miniPlayer.addEventListener('click', (e) => {
    if (e.target.closest('#miniClose')) return;
    showView('player');
  });

  el.miniClose.addEventListener('click', (e) => {
    e.stopPropagation();
    hideMiniUI();
    state.player.anime = null;
    stopPlayer();
    toast('Reproducción detenida');
  });

  if (el.profileChip) el.profileChip.addEventListener('click', () => showView('profile'));

  // ---------------- Settings / sources ----------------
  async function loadSettings() {
    try {
      const s = await window.api.getSettings();
      state.settings = s;
      renderSourceSelect();
      syncPlayerSettingsUI();
      paintTheme();
      applySubtitleStyle();
    } catch (e) {
      console.error('loadSettings failed', e);
    }
  }

  function renderSourceSelect() {
    const sel = el.sourceSelect;
    sel.innerHTML = '';
    for (const src of (state.settings.sources || [])) {
      if (!src.enabled) continue;
      const opt = document.createElement('option');
      opt.value = src.id;
      opt.textContent = src.name;
      if (src.id === state.settings.activeSourceId) opt.selected = true;
      sel.appendChild(opt);
    }
    if (!sel.value && sel.options.length) {
      sel.selectedIndex = 0;
      state.settings.activeSourceId = sel.value;
    }
    syncFilterAvailability();
  }

  function activeSource() {
    return (state.settings.sources || []).find(s => s.id === state.settings.activeSourceId) || null;
  }

  function syncFilterAvailability() {
    const src = activeSource();
    const full = !src || src.type === 'monoschinos';
    // El tipo también filtra en JKanime (por el dato de cada resultado).
    const typeOk = full || (src && src.type === 'jkanime');
    [el.genreMultiBtn, el.yearSelect, el.statusSelect, el.orderSelect].forEach(sel => {
      sel.disabled = !full;
    });
    el.typeSelect.disabled = !typeOk;
    el.exploreBtn.disabled = !(full || typeOk);
    let note = el.filterBar.querySelector('.filter-note');
    if (!full) {
      if (!note) {
        note = document.createElement('span');
        note.className = 'filter-note';
        el.filterBar.appendChild(note);
      }
      note.textContent = typeOk && src
        ? 'En JKanime solo filtra por tipo (Anime/Película/…). El resto de filtros son de MonosChinos.'
        : 'Los filtros solo están disponibles en fuentes tipo MonosChinos.';
    } else if (note) {
      note.remove();
    }
  }

  async function setActiveSource(sourceId) {
    try {
      await window.api.setActiveSource(sourceId);
      state.settings.activeSourceId = sourceId;
      renderSourceSelect();
      toast('Fuente activa actualizada');
    } catch (e) {
      toast('No se pudo cambiar la fuente: ' + (e.message || e), 'error');
      renderSourceSelect();
    }
  }

  function renderSettings() {
    const list = el.sourcesList;
    list.innerHTML = '';
    for (const src of (state.settings.sources || [])) {
      const item = document.createElement('div');
      item.className = 'source-item' + (src.id === state.settings.activeSourceId ? ' active' : '');
      item.innerHTML = `
        <div>
          <div class="source-name">${escapeHtml(src.name)} ${src.builtin ? '<span class="pill">Integrada</span>' : '<span class="pill">Personalizada</span>'} ${src.id === state.settings.activeSourceId ? '<span class="pill accent">Activa</span>' : ''}</div>
          <div class="source-url">${escapeHtml(src.baseUrl || '')}</div>
          <div class="source-meta"><span class="pill">Tipo: ${escapeHtml(src.type || 'generic')}</span></div>
        </div>
        <div class="source-actions">
          <label class="source-toggle"><input type="checkbox" ${src.enabled ? 'checked' : ''} data-action="toggle" /> Habilitada</label>
          <button class="btn btn-ghost" data-action="activate" ${src.id === state.settings.activeSourceId ? 'disabled' : ''}>Usar</button>
          ${src.builtin ? '' : '<button class="btn btn-ghost" data-action="remove">Eliminar</button>'}
        </div>`;
      item.querySelector('[data-action="toggle"]').addEventListener('change', async (e) => {
        try {
          // Las fuentes son compartidas: solo el admin las cambia y van a la nube.
          if (window.AnimeXCloud && window.AnimeXCloud.isAdmin && window.AnimeXCloud.isAdmin()
            && window.AnimeXSources && window.AnimeXSources.setEnabled) {
            await window.AnimeXSources.setEnabled(src.id, e.target.checked);
          } else {
            await window.api.upsertSource({ ...src, enabled: e.target.checked });
          }
          await loadSettings();
          renderSettings();
        } catch (err) { toast(err.message || 'Error', 'error'); }
      });
      item.querySelector('[data-action="activate"]').addEventListener('click', async () => {
        if (!src.enabled) { toast('Habilita la fuente primero', 'error'); return; }
        await setActiveSource(src.id);
        renderSettings();
      });
      const removeBtn = item.querySelector('[data-action="remove"]');
      if (removeBtn) removeBtn.addEventListener('click', async () => {
        if (!confirm(`¿Eliminar la fuente "${src.name}"?`)) return;
        try {
          if (window.AnimeXCloud && window.AnimeXCloud.isAdmin && window.AnimeXCloud.isAdmin()
            && window.AnimeXSources && window.AnimeXSources.remove) {
            await window.AnimeXSources.remove(src.id);
          } else {
            await window.api.removeSource(src.id);
          }
          await loadSettings();
          renderSettings();
        } catch (err) { toast(err.message || 'Error', 'error'); }
      });
      list.appendChild(item);
    }
    syncPlayerSettingsUI();
    paintTheme();
  }

  el.sourceSelect.addEventListener('change', async (e) => {
    await setActiveSource(e.target.value);
    if (state.view === 'settings') renderSettings();
  });

  el.addSourceForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = el.newSourceName.value.trim();
    const baseUrl = el.newSourceUrl.value.trim();
    const type = el.newSourceType.value;
    if (!name || !baseUrl) return;
    try {
      if (window.AnimeXCloud && window.AnimeXCloud.isAdmin && window.AnimeXCloud.isAdmin()
        && window.AnimeXSources && window.AnimeXSources.add) {
        await window.AnimeXSources.add({ name, baseUrl, type });
      } else {
        await window.api.upsertSource({ name, baseUrl, type, enabled: true });
      }
      el.newSourceName.value = '';
      el.newSourceUrl.value = '';
      await loadSettings();
      renderSettings();
      toast('Fuente añadida');
    } catch (err) {
      toast(err.message || 'No se pudo añadir la fuente', 'error');
    }
  });

  // ---------------- Temas de apariencia ----------------
  if (el.themeGrid) {
    el.themeGrid.addEventListener('click', (e) => {
      const card = e.target.closest('.theme-card');
      if (card && card.dataset.theme) setTheme(card.dataset.theme);
    });
  }
  paintTheme();

  // ---------------- Filters ----------------
  function fillSelect(sel, options, placeholder) {
    sel.innerHTML = '';
    for (const [value, label] of options) {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = label;
      sel.appendChild(opt);
    }
    if (placeholder) sel.title = placeholder;
  }

  // Géneros múltiples: casillas dentro de un desplegable.
  function selectedGenres() {
    if (!el.genreMultiPanel) return [];
    return Array.from(el.genreMultiPanel.querySelectorAll('input[type="checkbox"]:checked')).map(c => c.value);
  }

  function paintGenreBtn() {
    const sel = selectedGenres();
    if (!sel.length) { el.genreMultiBtn.textContent = 'Género: todos ▾'; return; }
    if (sel.length === 1) {
      const g = GENRES.find(x => x[0] === sel[0]);
      el.genreMultiBtn.textContent = `Género: ${g ? g[1] : sel[0]} ▾`;
      return;
    }
    el.genreMultiBtn.textContent = `Género: ${sel.length} ▾`;
  }

  function initFilters() {
    el.genreMultiPanel.innerHTML = '';
    for (const [value, label] of GENRES) {
      if (!value) continue;
      const lab = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = value;
      cb.addEventListener('change', paintGenreBtn);
      lab.appendChild(cb);
      lab.appendChild(document.createTextNode(label));
      el.genreMultiPanel.appendChild(lab);
    }
    paintGenreBtn();
    fillSelect(el.typeSelect, TYPES);
    // En MonosChinos el tipo es Anime por defecto.
    el.typeSelect.value = 'anime';
    const years = [['', 'Año: todos']];
    for (let y = 2026; y >= 1970; y--) years.push([String(y), String(y)]);
    fillSelect(el.yearSelect, years);
    fillSelect(el.statusSelect, STATUSES);
    fillSelect(el.orderSelect, ORDERS);
  }

  function readFilters() {
    return {
      genre: selectedGenres(),
      type: el.typeSelect.value,
      year: el.yearSelect.value,
      status: el.statusSelect.value,
      order: el.orderSelect.value,
    };
  }

  function filtersAreActive(f) {
    return !!((f.genre && f.genre.length) || f.type || f.year || f.status);
  }

  async function loadRecentSearches() {
    try {
      const recent = await window.api.getRecentSearches();
      renderRecentSearches(recent);
    } catch {}
  }

  function renderRecentSearches(recent) {
    el.recentChips.innerHTML = '';
    const list = Array.isArray(recent) ? recent : [];
    el.recentRow.classList.toggle('hidden', list.length === 0);
    for (const q of list) {
      const chip = document.createElement('button');
      chip.className = 'chip';
      chip.textContent = q;
      chip.addEventListener('click', () => {
        el.searchInput.value = q;
        doSearch(1);
      });
      el.recentChips.appendChild(chip);
    }
  }

  el.clearRecentBtn.addEventListener('click', async () => {
    try { await window.api.clearRecentSearches(); } catch {}
    renderRecentSearches([]);
  });

  // ---------------- Navigation ----------------
  $$('.nav-item').forEach(btn => btn.addEventListener('click', () => showView(btn.dataset.view)));
  el.backFromDetail.addEventListener('click', () => {
    if (['favorites', 'history', 'home', 'lists'].includes(state.previousView)) showView(state.previousView);
    else showView('home');
  });
  el.backFromPlayer.addEventListener('click', async () => {
    await persistProgress(true);
    stopPlayer();
    if (state.detail) showView('detail');
    else showView('home');
  });

  // ---------------- Search / explore ----------------
  async function doSearch(page = 1) {
    const q = el.searchInput.value.trim();
    const filters = readFilters();
    const exploring = filtersAreActive(filters);
    if (!q && !exploring) {
      toast('Escribe un título o elige algún filtro para explorar');
      return;
    }
    state.search.query = q;
    state.search.filters = filters;
    state.search.page = page;
    setStatus(exploring && !q ? 'Explorando catálogo...' : 'Buscando...');
    el.searchBtn.disabled = true;
    el.searchResults.innerHTML = '';
    el.searchEmpty.classList.add('hidden');
    el.searchPager.classList.add('hidden');
    try {
      const data = await window.api.search(q, page, state.settings.activeSourceId, filters);
      state.search.results = (data.results || []).map(r => ({ ...r, sourceId: data.sourceId || state.settings.activeSourceId }));
      state.search.hasNext = !!data.hasNext;
      renderSearchResults();
      const srcName = data.sourceName ? ` · ${data.sourceName}` : '';
      setStatus(state.search.results.length ? `${state.search.results.length} resultados${srcName}` : `Sin resultados${srcName}`);
      if (q) {
        window.api.addRecentSearch(q).then(renderRecentSearches).catch(() => {});
      }
    } catch (e) {
      console.error(e);
      toast('Error al buscar: ' + cleanErr(e), 'error');
      setStatus('');
      el.searchEmpty.classList.remove('hidden');
    } finally {
      el.searchBtn.disabled = false;
    }
  }

  function renderSearchResults() {
    const results = state.search.results;
    el.searchResults.innerHTML = '';
    // El paginador se mantiene visible al fallar una página (para poder volver),
    // no solo cuando hay resultados.
    const showPager = state.search.page > 1 || state.search.hasNext;
    el.searchPager.classList.toggle('hidden', !showPager);
    if (showPager) {
      el.prevPageBtn.disabled = state.search.page <= 1;
      el.nextPageBtn.disabled = !state.search.hasNext;
      renderPageNums();
    }
    if (!results.length) {
      el.searchEmpty.classList.remove('hidden');
      return;
    }
    el.searchEmpty.classList.add('hidden');
    for (const item of results) {
      el.searchResults.appendChild(makeAnimeCard(item));
    }
    fillMissingCovers();
  }

  // Paginación numérica: primera, anterior, actual y siguiente (si la hay),
  // más salto directo a cualquier página.
  function renderPageNums() {
    const box = el.pageNums;
    box.innerHTML = '';
    const page = Math.max(1, Number(state.search.page) || 1);
    const nums = new Set([1, page - 1, page]);
    if (state.search.hasNext) nums.add(page + 1);
    const list = Array.from(nums).filter(n => n >= 1).sort((a, b) => a - b);
    let prev = 0;
    for (const n of list) {
      if (n - prev > 1) {
        const dots = document.createElement('span');
        dots.className = 'page-ellipsis';
        dots.textContent = '…';
        box.appendChild(dots);
      }
      const b = document.createElement('button');
      b.className = 'page-num' + (n === page ? ' current' : '');
      b.textContent = String(n);
      b.disabled = n === page;
      if (n !== page) b.addEventListener('click', () => doSearch(n));
      box.appendChild(b);
      prev = n;
    }
  }

  function jumpToPage() {
    const n = Math.max(1, Math.min(999, Number(el.pageJumpInput.value) || 0));
    if (!n) return;
    el.pageJumpInput.value = '';
    doSearch(n);
  }

  el.searchBtn.addEventListener('click', () => { showView('home'); doSearch(1); });
  el.searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { showView('home'); doSearch(1); } });
  el.exploreBtn.addEventListener('click', () => { showView('home'); doSearch(1); });
  el.filterResetBtn.addEventListener('click', () => {
    initFilters();
    el.searchInput.value = '';
    state.search.results = [];
    renderSearchResults();
    el.searchEmpty.classList.remove('hidden');
    el.searchPager.classList.add('hidden');
    setStatus('');
  });

  // Desplegable de géneros múltiples: abre/cierra y se cierra al pulsar fuera.
  el.genreMultiBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    el.genreMultiPanel.classList.toggle('hidden');
  });
  el.genreMultiPanel.addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', () => {
    if (el.genreMultiPanel) el.genreMultiPanel.classList.add('hidden');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && el.genreMultiPanel) el.genreMultiPanel.classList.add('hidden');
  });
  el.prevPageBtn.addEventListener('click', () => doSearch(Math.max(1, state.search.page - 1)));
  el.nextPageBtn.addEventListener('click', () => doSearch(state.search.page + 1));
  el.pageJumpBtn.addEventListener('click', jumpToPage);
  el.pageJumpInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') jumpToPage(); });

  // ---------------- Continue watching ----------------
  async function loadContinueWatching() {
    try {
      const items = await window.api.getHistory();
      const pending = items.filter(it => {
        const dur = Number(it.duration) || 0;
        const prog = Number(it.progress) || 0;
        return prog > 15 && (!dur || prog / dur < 0.96);
      }).slice(0, 12);
      el.continueList.innerHTML = '';
      el.continueSection.classList.toggle('hidden', pending.length === 0);
      for (const item of pending) {
        const card = document.createElement('div');
        card.className = 'continue-card';
        const pct = item.duration > 0 ? Math.min(100, Math.floor((item.progress / item.duration) * 100)) : 0;
        card.innerHTML = `
          <img class="continue-thumb" src="${escapeAttr(item.image || '')}" alt="" loading="lazy" />
          <div class="continue-body">
            <div class="continue-title">${escapeHtml(item.title || 'Anime')}</div>
            <div class="continue-meta">Episodio ${escapeHtml(String(item.lastEpisode || 1))}${item.progress ? ` · ${fmtTime(item.progress)}` : ''}</div>
            <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
          </div>`;
        hideBrokenImage(card.querySelector('img'));
        card.addEventListener('click', () => resumeFromHistory(item));
        el.continueList.appendChild(card);
      }
    } catch (e) {
      console.warn('continue watching failed', e);
    }
  }

  async function resumeFromHistory(item) {
    await openAnime(item);
    if (!state.detail) return;
    const detail = state.detail;
    const episode = Number(item.lastEpisode) || 1;
    const savedProgress = Number(item.progress) || 0;
    playEpisode(detail, episode, { startAt: savedProgress });
  }

  // ---------------- Detail ----------------
  async function openAnime(item) {
    showView('detail');
    setStatus('Cargando anime...');
    el.detailTitle.textContent = item.title || 'Cargando...';
    el.detailSynopsis.textContent = '';
    el.detailImage.src = item.image || '';
    el.detailType.textContent = item.type || 'Anime';
    el.detailMeta.textContent = '';
    el.episodesList.innerHTML = '';
    el.episodesCount.textContent = '';
    el.favoriteBtn.classList.remove('active');
    el.favoriteBtn.textContent = '☆ Favorito';
    el.detailLists.innerHTML = '';
    el.nextUnwatchedBtn.classList.add('hidden');
    el.relatedSection.classList.add('hidden');
    el.relatedSagaBlock.classList.add('hidden');
    el.relatedGenreBlock.classList.add('hidden');
    el.relatedRecoBlock.classList.add('hidden');
    el.relatedSaga.innerHTML = '';
    el.relatedGenre.innerHTML = '';
    el.relatedReco.innerHTML = '';

    try {
      const detail = await window.api.getAnimeDetails({
        url: item.url || item.href || '',
        title: item.title || '',
        href: item.href || item.url || '',
        sourceId: item.sourceId || state.settings.activeSourceId,
      });
      state.detail = detail;
      renderDetail(detail);
      setStatus('');
    } catch (e) {
      console.error(e);
      toast('No se pudo cargar el anime: ' + cleanErr(e), 'error');
      setStatus('');
    }
  }

  async function renderDetail(detail) {
    el.detailTitle.textContent = detail.title;
    el.detailSynopsis.textContent = detail.synopsis || 'Sin sinopsis disponible.';
    el.detailImage.src = detail.image || '';
    el.detailImage.onerror = () => { el.detailImage.style.visibility = 'hidden'; };
    el.detailType.textContent = detail.type || 'Anime';
    el.detailMeta.textContent = detail.episodeCount ? `${detail.episodeCount} episodios` : 'Episodios no detectados';

    try {
      const fav = await window.api.isFavorite(detail.url);
      setFavoriteBtn(!!fav.favorite);
    } catch {}

    // Guardar el conteo y limpiar el aviso de novedades al abrir la ficha.
    try {
      if (await window.api.isFavorite(detail.url).then(r => r.favorite)) {
        await window.api.updateFavoriteMeta(detail.url, {
          episodeCount: detail.episodeCount,
          title: detail.title,
          image: detail.image,
        });
        await window.api.clearFavoriteNews(detail.url);
        refreshFavBadge();
      }
    } catch {}

    try { state.detailHistory = await window.api.getHistoryItem(detail.url); } catch { state.detailHistory = null; }

    await renderDetailLists(detail);
    renderEpisodes(detail);
    renderRelated(detail);
  }

  function sagaKeywords(title) {
    const stop = new Set(['de', 'la', 'el', 'los', 'las', 'del', 'the', 'of', 'and', 'a', 'y', 'en', 'no',
      'una', 'uno', 'un', 'vs', 'temporada', 'temporadas', 'season', 'seasons', 'movie', 'movies',
      'pelicula', 'película', 'peliculas', 'ova', 'ova', 'ona', 'especial', 'special', 'parte', 'part',
      'final', 'latino', 'latina', 'castellano', 'castellana', 'español', 'española', 'espanol', 'audio',
      'japones', 'japonés', 'sub', 'subtitulada', 'subtitulado', 'hd', 'ii', 'iii', 'iv', '2nd', '3rd',
      'remake', 'live', 'action']);
    return String(title || '').toLowerCase()
      .replace(/[[(].*?[\])]/g, ' ')
      .replace(/[^a-z0-9áéíóúñü ]/gi, ' ')
      .split(/\s+/)
      .map(w => w.trim())
      .filter(w => w.length >= 3 && !stop.has(w) && !/^\d+$/.test(w))
      .slice(0, 3);
  }

  // Misma saga: búsqueda por palabras clave; devuelve hasta 12 sin repetir.
  function normRelUrl(u) {
    return String(u || '').replace(/\/+$/, '');
  }
  async function fetchSagaRelated(title, sourceId, shown) {
    const kws = sagaKeywords(title);
    let rel = [];
    if (kws.length) {
      const tries = [kws.slice(0, 3).join(' ')];
      if (kws.length > 1) tries.push(kws[0]);
      for (const q of tries) {
        try {
          const r = await window.api.search(q, 1, sourceId, {});
          rel = (r.results || []).filter(x => normRelUrl(x.url || x.href || '') && !shown.has(normRelUrl(x.url || x.href)));
          if (rel.length >= 2) break;
        } catch {}
      }
    }
    const top = rel.slice(0, 12);
    for (const it of top) shown.add(normRelUrl(it.url || it.href));
    return top;
  }

  // 12-13 + Recomendados: misma saga (por nombre), mismo género
  // (según el filtro de género activo) y otros animes parecidos del catálogo.
  async function renderRelated(detail) {
    el.relatedSection.classList.add('hidden');
    el.relatedSagaBlock.classList.add('hidden');
    el.relatedGenreBlock.classList.add('hidden');
    el.relatedRecoBlock.classList.add('hidden');
    el.relatedSaga.innerHTML = '';
    el.relatedGenre.innerHTML = '';
    el.relatedReco.innerHTML = '';
    const sourceId = detail.sourceId || state.settings.activeSourceId;
    const normUrl = (u) => String(u || '').replace(/\/+$/, '');
    const selfUrl = normUrl(detail.url || '');
    const shown = new Set([selfUrl]);
    const cardMeta = (it, meta) => makeAnimeCard({ ...it, sourceId: it.sourceId || sourceId }, { meta });
    // 13. Misma saga o nombre.
    try {
      const rel = await fetchSagaRelated(detail.title, sourceId, shown);
      if (rel.length) {
        el.relatedSagaBlock.classList.remove('hidden');
        el.relatedSection.classList.remove('hidden');
        for (const it of rel) {
          el.relatedSaga.appendChild(cardMeta(it, 'Relacionado'));
        }
      }
    } catch {}
    // 12. Mismo género: solo en fuentes con filtros (MonosChinos).
    try {
      const src = (state.settings.sources || []).find(s => s.id === sourceId);
      if (!src || src.type === 'monoschinos') {
        const gf = state.search.filters && state.search.filters.genre;
        const arr = (Array.isArray(gf) ? gf : (gf ? [gf] : [])).map(g => String(g)).filter(Boolean);
        if (arr.length) {
          const names = arr.map(v => { const g = GENRES.find(x => x[0] === v); return g ? g[1] : v; });
          const r = await window.api.search('', 1, sourceId, { genre: arr, type: '', year: '', status: '', order: '' });
          const rel = (r.results || []).filter(x => normUrl(x.url || x.href || '') && !shown.has(normUrl(x.url || x.href))).slice(0, 8);
          if (rel.length) {
            el.relatedGenreTitle.textContent = `Más de ${names.join(' + ')}`;
            el.relatedGenreBlock.classList.remove('hidden');
            el.relatedSection.classList.remove('hidden');
            for (const it of rel) {
              shown.add(normUrl(it.url || it.href));
              el.relatedGenre.appendChild(cardMeta(it, 'Mismo género'));
            }
          }
        }
      }
    } catch {}
    // Recomendados: OTROS animes, nunca de la misma saga. Se excluye todo lo
    // que comparta la "firma" de la saga (todas las keywords a la vez).
    try {
      const kws = sagaKeywords(detail.title);
      const isSagaFamily = (title) => {
        const t = String(title || '').toLowerCase();
        return kws.length > 0 && kws.every(kw => t.includes(kw));
      };
      const scored = new Map();
      if (kws.length > 1) {
        for (const w of kws) {
          try {
            const r = await window.api.search(w, 1, sourceId, {});
            for (const it of (r.results || [])) {
              const k = normUrl(it.url || it.href);
              if (!k || shown.has(k) || scored.has(k) || isSagaFamily(it.title)) continue;
              const t = String(it.title || '').toLowerCase();
              let s = 0;
              for (const kw of kws) if (t.includes(kw)) s++;
              if (s > 0) scored.set(k, { it, s });
            }
          } catch {}
        }
      }
      const rel = [...scored.values()].sort((a, b) => b.s - a.s).map(x => x.it);
      if (rel.length < 12) {
        try {
          let typeValue = '';
          const t = String(detail.type || '').toLowerCase().trim();
          if (t) {
            const found = TYPES.find(x => x[0] && (x[1].toLowerCase() === t || x[0] === t));
            if (found) typeValue = found[0];
          }
          const r = await window.api.search('', 1, sourceId, { genre: '', type: typeValue, year: '', status: '', order: 'desc' });
          for (const it of (r.results || [])) {
            const k = normUrl(it.url || it.href);
            if (!k || shown.has(k) || scored.has(k) || isSagaFamily(it.title)) continue;
            scored.set(k, { it, s: 0 });
            rel.push(it);
            if (rel.length >= 12) break;
          }
        } catch {}
      }
      const top = rel.slice(0, 12);
      if (!top.length) return;
      el.relatedRecoBlock.classList.remove('hidden');
      el.relatedSection.classList.remove('hidden');
      for (const it of top) {
        el.relatedReco.appendChild(cardMeta(it, 'Recomendado'));
      }
    } catch {}
  }

  async function renderDetailLists(detail) {
    el.detailLists.innerHTML = '';
    const lists = await window.api.getLists();
    const mine = await window.api.listsFor(detail.url);
    for (const list of lists) {
      const chip = document.createElement('button');
      chip.className = 'chip' + (mine.includes(list.id) ? ' active' : '');
      chip.innerHTML = `${escapeHtml(list.name)}${mine.includes(list.id) ? ' ✓' : ''}`;
      chip.addEventListener('click', async () => {
        try {
          await window.api.toggleListItem({
            listId: list.id,
            animeUrl: detail.url,
            title: detail.title,
            image: detail.image,
            sourceId: detail.sourceId,
          });
          await renderDetailLists(detail);
          if (state.view === 'lists') loadLists();
          toast(mine.includes(list.id) ? 'Quitado de la lista' : `Añadido a ${list.name}`);
        } catch (e) { toast('No se pudo actualizar la lista', 'error'); }
      });
      el.detailLists.appendChild(chip);
    }
  }

  function nextUnwatched(detail, hist) {
    const count = Number(detail.episodeCount) || 0;
    const episodes = hist?.episodes || {};
    for (let i = 1; i <= count; i++) {
      if (!episodes[i]?.completed) return i;
    }
    return count ? count + 1 : 1;
  }

  async function renderEpisodes(detail) {
    el.episodesList.innerHTML = '';
    const count = Number(detail.episodeCount) || 0;
    el.episodesCount.textContent = count ? `${count} episodios` : '';
    const hist = state.detailHistory;
    const lastEp = hist ? Number(hist.lastEpisode) : 0;

    if (count) {
      const next = nextUnwatched(detail, hist);
      if (next <= count) {
        el.nextUnwatchedBtn.classList.remove('hidden');
        el.nextUnwatchedBtn.textContent = `▶ Episodio ${next}`;
        el.nextUnwatchedBtn.onclick = () => playEpisode(detail, next);
      } else {
        el.nextUnwatchedBtn.classList.add('hidden');
      }
    }

    if (!count) {
      el.episodesList.innerHTML = `<div class="muted">No se pudo detectar la lista de episodios. Puedes intentar reproducir el episodio 1 desde el historial si el sitio lo permite.</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    for (let i = 1; i <= count; i++) {
      const btn = document.createElement('button');
      btn.className = 'ep-btn';
      const epState = hist?.episodes?.[i];
      if (epState?.completed) { btn.classList.add('completed'); }
      else if (lastEp && i < lastEp) btn.classList.add('watched');
      if (lastEp && i === lastEp) btn.classList.add('current');
      btn.innerHTML = `<span>${i}</span>${epState?.completed ? '<span class="ep-check">✓</span>' : ''}`;
      btn.title = epState?.progress ? `Episodio ${i} · ${fmtTime(epState.progress)}` : `Episodio ${i}`;
      btn.title += ' · clic derecho para marcar visto/no visto';
      btn.addEventListener('click', () => playEpisode(detail, i));
      if (window.AnimeXReports) {
        const flag = document.createElement('span');
        flag.className = 'ep-flag';
        flag.textContent = '⚑';
        flag.title = 'Reportar episodio caído';
        flag.addEventListener('click', (ev) => {
          ev.stopPropagation();
          window.AnimeXReports.report({
            animeUrl: detail.url,
            title: detail.title,
            image: detail.image,
            episode: i,
            sourceId: detail.sourceId,
          });
        });
        btn.appendChild(flag);
      }
      btn.addEventListener('contextmenu', async (e) => {
        e.preventDefault();
        try {
          const currentlyDone = !!state.detailHistory?.episodes?.[i]?.completed;
          const updated = await window.api.markEpisode({
            animeUrl: detail.url,
            title: detail.title,
            image: detail.image,
            episode: i,
            sourceId: detail.sourceId,
            completed: !currentlyDone,
          });
          state.detailHistory = updated;
          renderEpisodes(detail);
          toast(currentlyDone ? `Episodio ${i} marcado como no visto` : `Episodio ${i} marcado como visto`);
        } catch (err) { toast('No se pudo marcar el episodio', 'error'); }
      });
      frag.appendChild(btn);
    }
    el.episodesList.appendChild(frag);
  }

  function setFavoriteBtn(isFav) {
    el.favoriteBtn.classList.toggle('active', isFav);
    el.favoriteBtn.textContent = isFav ? '★ En favoritos' : '☆ Favorito';
  }

  el.favoriteBtn.addEventListener('click', async () => {
    if (!state.detail) return;
    try {
      const res = await window.api.toggleFavorite({
        animeUrl: state.detail.url,
        title: state.detail.title,
        image: state.detail.image,
        sourceId: state.detail.sourceId || state.settings.activeSourceId,
        episodeCount: state.detail.episodeCount,
      });
      setFavoriteBtn(!!res.favorite);
      toast(res.favorite ? 'Agregado a favoritos' : 'Quitado de favoritos');
    } catch (e) {
      toast('No se pudo actualizar favoritos', 'error');
    }
  });

  // ---------------- Player ----------------
  async function playEpisode(anime, episode, opts = {}) {
    if (!opts.keepView) showView('player');
    await persistProgress(true);
    stopPlayer(true);

    state.player.anime = anime;
    state.player.episode = Number(episode);
    try { window.dispatchEvent(new CustomEvent('animex:episode', { detail: { episode: state.player.episode } })); } catch {}
    if (!opts.failover) {
      state.player.failovers = 0;
      state.player.excludedUrls = [];
      state.player.retriedPreferred = false;
      state.player.preferredServer = (opts.preferServer && opts.preferServer !== 'auto') ? opts.preferServer : null;
    }
    if (miniAnchor) updateMiniTitle();
    state.player.resumeProgress = Number(opts.startAt) || 0;
    // Resetea el estado de intro del episodio anterior (evita botones heredados).
    state.player.skip = null;
    state.player.skipInfo = '';
    state.player.skipRetry = false;
    state.player.noticeBase = null;
    el.skipCtaBtn.classList.add('hidden');
    el.nextEpCta.classList.add('hidden');
    el.skipIntroBtn.title = 'Saltar intro (I)';
    el.skipIntroBtn.style.display = '';

    el.playerEpTitle.textContent = `Episodio ${episode}`;
    el.playerTime.textContent = '0:00 / 0:00';
    el.playerSeekFill.style.width = '0%';
    el.playerSeekBuffered.style.width = '0%';
    setPlayerState('loading');
    el.playerNotice.textContent = '';
    el.downloadStatus.classList.add('hidden');
    setPlayerOverlay(true, 'Resolviendo stream...');
    setStatus('Cargando episodio...');

    try { state.detailHistory = await window.api.getHistoryItem(anime.url); } catch {}
    renderPlayerEpisodes(anime, Number(episode));
    renderPlayerInfo(anime);
    renderPlayerContinue();
    ensurePlayerRelated(anime);

    if (!opts.startAt) {
      try {
        const hist = await window.api.getHistoryItem(anime.url);
        if (hist && Number(hist.lastEpisode) === Number(episode) && Number(hist.progress) > 5) {
          state.player.resumeProgress = Number(hist.progress);
        }
      } catch {}
    }

    const sourceId = anime.sourceId || state.detail?.sourceId || state.settings.activeSourceId;
    try {
      const stream = await window.api.getEpisodeStream({
        animeUrl: anime.url,
        episode: Number(episode),
        sourceId,
        title: anime.title,
        preferServer: opts.preferServer || 'auto',
        exclude: state.player.excludedUrls || [],
      });
      state.player.stream = stream;
      state.player.servers = stream.servers || [];
      if (!stream.url) {
        throw new Error('Este episodio no tiene servidores disponibles ahora mismo (ni en el respaldo de JKanime).');
      }
      renderServerSelect();
      applySpeed();

      const srcLabel = [stream.sourceName, stream.source].filter(Boolean).join(' · ') || 'desconocida';
      if (stream.type === 'iframe') {
        el.video.pause();
        el.video.removeAttribute('src');
        el.video.load();
        el.video.classList.add('hidden');
        el.ocrBtn.disabled = true;
        const card = el.video.closest('.player-card');
        if (card) card.classList.add('is-embed');
        el.embedFrame.classList.remove('hidden');
        el.embedFrame.src = stream.url;
        const frameDone = () => { setPlayerOverlay(false); setPlayerState('playing'); };
        el.embedFrame.onload = frameDone;
        setTimeout(() => { setPlayerOverlay(false); setPlayerState('playing'); }, 4000);
        setStatus('');
        el.playerNotice.innerHTML = `Fuente: ${escapeHtml(srcLabel)} · embed · <a href="#" id="openExternalStream" style="color:#ff946f">Abrir en navegador</a>`;
        const link = document.getElementById('openExternalStream');
        if (link) link.addEventListener('click', (ev) => { ev.preventDefault(); window.api.openExternal(stream.url); });
      } else if (stream.type === 'external') {
        setPlayerOverlay(true, 'Este stream no se puede reproducir embebido. Ábrelo externamente.');
        el.ocrBtn.disabled = true;
        setStatus('');
        el.playerNotice.innerHTML = `Fuente: ${escapeHtml(srcLabel)} · ${escapeHtml(stream.type)} · <a href="#" id="openExternalStream" style="color:#ff946f">Abrir en navegador</a>`;
        const link = document.getElementById('openExternalStream');
        if (link) link.addEventListener('click', (ev) => { ev.preventDefault(); window.api.openExternal(stream.url); });
      } else {
        el.embedFrame.removeAttribute('src');
        el.embedFrame.classList.add('hidden');
        el.video.classList.remove('hidden');
        const card = el.video.closest('.player-card');
        if (card) card.classList.remove('is-embed');
        el.ocrBtn.disabled = false;
        await loadStream(stream.url, stream.type);
        setStatus('');
        el.playerNotice.textContent = `Fuente: ${srcLabel}${stream.type ? ` · ${stream.type}` : ''}`;
        state.player.noticeBase = el.playerNotice.textContent;
        fetchSkipTimes(anime, Number(episode));
      }
      updateDownloadAvailability();
      updateDiscordPresence(anime, Number(episode), state.player.resumeProgress || 0);

      await window.api.saveProgress({
        animeUrl: anime.url, title: anime.title, image: anime.image,
        episode: Number(episode), progress: state.player.resumeProgress || 0, duration: 0,
        sourceId, episodeCount: anime.episodeCount,
      });
    } catch (e) {
      console.error(e);
      // Si había un stream asignado y falló por error de medio, intenta solo
      // con otro servidor antes de rendirse (máx. 2 reintentos).
      const failedUrl = state.player.stream && state.player.stream.url;
      const failedCurrent = failedUrl && Number(state.player.stream.episode) === Number(episode);
      if (e && e.isMediaError && failedCurrent && (state.player.failovers || 0) < 2) {
        setPlayerOverlay(true, 'El servidor ha fallado. Probando con otro…');
        setStatus('Cambiando de servidor…');
        tryFailover();
        return;
      }
      setPlayerOverlay(false);
      setStatus('');
      el.playerNotice.textContent = '';
      toast('No se pudo reproducir el episodio: ' + (e.message || e), 'error');
      el.playerOverlay.classList.remove('hidden');
      el.playerOverlayText.textContent = 'No se pudo cargar el stream. Intenta otro episodio o servidor.';
    }
  }

  // Cambia al siguiente servidor disponible sin intervención del usuario.
  // Si el usuario eligió servidor a mano, primero se reintenta ESE una vez
  // (los fallos suelen ser transitorios); solo después se pasa a otro.
  function preferredName() {
    const p = state.player.preferredServer;
    if (!p) return '';
    const s = (state.player.servers || []).find(x => (x.embedUrl || x.url) === p || x.name === p);
    return (s && s.name) || '';
  }

  async function tryFailover() {
    const a = state.player.anime;
    if (!a || !state.player.episode || state.player.failoverPending) return;
    if ((state.player.failovers || 0) >= 2) return;
    const preferred = state.player.preferredServer;
    const v = el.video;
    const pos = Math.floor(v.currentTime || 0);
    const keepView = state.view !== 'player' && !el.miniPlayer.classList.contains('hidden');
    if (preferred && !state.player.retriedPreferred) {
      state.player.retriedPreferred = true;
      state.player.failoverPending = true;
      try {
        const nm = preferredName();
        toast(`${nm || 'El servidor'} ha fallado. Reintentando…`);
        await playEpisode(a, state.player.episode, {
          preferServer: preferred,
          startAt: pos > 5 ? pos : undefined,
          keepView: keepView ? { keepView: true } : {},
          failover: true,
        });
      } catch {} finally {
        state.player.failoverPending = false;
      }
      return;
    }
    state.player.failoverPending = true;
    try {
      state.player.failovers = (state.player.failovers || 0) + 1;
      const cur = state.player.stream || {};
      const excl = new Set([...(state.player.excludedUrls || []), cur.url, cur.embedUrl, cur.serverUrl].filter(Boolean));
      state.player.excludedUrls = [...excl];
      toast('El servidor ha fallado. Probando con otro…');
      await playEpisode(a, state.player.episode, {
        preferServer: 'auto',
        exclude: state.player.excludedUrls,
        startAt: pos > 5 ? pos : undefined,
        keepView: state.view !== 'player',
        failover: true,
      });
    } catch {} finally {
      state.player.failoverPending = false;
    }
  }

  function updateDiscordPresence(anime, episode, position) {
    try {
      const started = Date.now() - Math.max(0, Math.floor(position || 0)) * 1000;
      const total = Number(anime.episodeCount || state.detail?.episodeCount) || 0;
      // Formato mínimo probado: details + state + timestamps. Sin 'name', 'type'
      // ni 'assets': el logo se añade cuando el arte exista en el portal (clave 'animex').
      window.api.setDiscordActivity({
        details: String(anime.title || 'Viendo anime').slice(0, 128),
        state: total ? `Episodio ${episode} de ${total}`.slice(0, 128) : `Episodio ${episode}`.slice(0, 128),
        timestamps: { start: started },
        instance: false,
      }).catch(() => {});
    } catch {}
  }

  function clearDiscordPresence() {
    try { window.api.setDiscordActivity(null).catch(() => {}); } catch {}
  }

  function renderServerSelect() {
    const sel = el.serverSelect;
    sel.innerHTML = '';
    const auto = document.createElement('option');
    auto.value = 'auto';
    auto.textContent = 'Automático';
    sel.appendChild(auto);

    // Todos los servidores del capítulo: el usuario elige y la app lo intenta
    // primero, con respaldo automático si ese falla. (Elegir a mano limpia
    // los excluidos: reintento fresco.)
    const src = activeSource();
    const seen = new Set();
    for (const s of (state.player.servers || [])) {
      const name = String(s.name || '').trim() || 'Servidor';
      if (seen.has(name)) continue;
      seen.add(name);
      const opt = document.createElement('option');
      opt.value = s.embedUrl || s.url;
      opt.textContent = name;
      sel.appendChild(opt);
    }

    if (src && src.type === 'monoschinos') {
      const opt = document.createElement('option');
      opt.value = 'jkanime';
      opt.textContent = 'JKanime (respaldo)';
      sel.appendChild(opt);
    }

    // Marcar el servidor en uso. Si reproduce desde uno que no está en la
    // lista (p. ej. el directo jkplayer), se muestra tal cual en vez de
    // fingir "Automático": el selector siempre dice la verdad.
    const used = state.player.stream?.source || '';
    let match = Array.from(sel.options).find(o => o.value !== 'auto' && o.value !== 'jkanime' && used && used.toLowerCase().includes(o.textContent.toLowerCase()));
    if (!match && used) {
      const opt = document.createElement('option');
      opt.value = '__current__';
      opt.textContent = `${used} (actual)`;
      opt.disabled = true;
      sel.appendChild(opt);
      match = opt;
    }
    if (match) sel.value = match.value;
    else sel.value = 'auto';
  }

  selServerChange();

  function selServerChange() {
    el.serverSelect.addEventListener('change', (e) => {
      const a = state.player.anime;
      if (!a) return;
      const startAt = Math.floor(el.video.currentTime || state.player.resumeProgress || 0);
      playEpisode(a, state.player.episode, { preferServer: e.target.value, startAt });
    });
  }

  function setPlayerOverlay(show, text) {
    el.playerOverlay.classList.toggle('hidden', !show);
    if (text) el.playerOverlayText.textContent = text;
  }

  function stopPlayer(keepState = false) {
    if (!keepState) clearDiscordPresence();
    if (state.player.hls) {
      try { state.player.hls.destroy(); } catch {}
      state.player.hls = null;
    }
    clearInterval(state.player.saveTimer);
    state.player.saveTimer = null;
    clearInterval(state.player.subtitleTimer);
    state.player.subtitleTimer = null;
    el.video.pause();
    el.video.removeAttribute('src');
    el.video.load();
    el.embedFrame.removeAttribute('src');
    el.embedFrame.classList.add('hidden');
    const pcard = el.video.closest('.player-card');
    if (pcard) pcard.classList.remove('is-embed');
    el.video.classList.remove('hidden');
    el.downloadStatus.classList.add('hidden');
    removeSubtitles();
    clearOcrOverlay();
    resetSubtitleSelect();
    state.player.skip = null;
    state.player.skipRetry = false;
    state.player.skipInfo = '';
    state.player.noticeBase = null;
    el.skipCtaBtn.classList.add('hidden');
    el.nextEpCta.classList.add('hidden');
    setPlayIcon(false);
    setMuteIcon(false);
    el.playerTime.textContent = '0:00 / 0:00';
    el.playerSeekFill.style.width = '0%';
    el.playerSeekBuffered.style.width = '0%';
    syncVolumeUI();
    setPlayerState('loading');
    setPlayerOverlay(false);
    if (!keepState) {
      state.player.stream = null;
      state.player.resumeProgress = 0;
    }
  }

  async function loadStream(url, type) {
    const video = el.video;
    const isM3u8 = type === 'hls' || /\.m3u8(\?|$)/i.test(url);

    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        video.removeEventListener('loadedmetadata', onMeta);
        video.removeEventListener('canplay', onCanPlay);
        video.removeEventListener('error', onErr);
      };
      const onMeta = async () => {
        if (state.player.resumeProgress > 0 && state.player.resumeProgress < (video.duration || Infinity) - 5) {
          try { video.currentTime = state.player.resumeProgress; } catch {}
        }
      };
      const onCanPlay = async () => {
        if (settled) return;
        settled = true;
        cleanup();
        setPlayerOverlay(false);
        applySpeed();
        try { await video.play(); } catch { /* autoplay may be blocked */ }
        setPlayerState(video.paused ? 'paused' : 'playing');
        startProgressTimer();
        resolve();
      };
      const onErr = () => {
        if (!settled) {
          settled = true;
          cleanup();
          const err = video.error;
          const e = new Error(err ? `Media error ${err.code}` : 'Error de reproducción');
          e.isMediaError = true;
          reject(e);
        } else {
          // Fallo a mitad de reproducción: probar con otro servidor.
          tryFailover();
        }
      };

      video.addEventListener('loadedmetadata', onMeta);
      video.addEventListener('canplay', onCanPlay);
      video.addEventListener('error', onErr);

      if (isM3u8 && window.Hls && window.Hls.isSupported()) {
        const hls = new window.Hls({
          enableWorker: true,
          lowLatencyMode: false,
          xhrSetup: (xhr) => { try { xhr.withCredentials = false; } catch {} },
        });
        state.player.hls = hls;
        hls.on(window.Hls.Events.ERROR, (_evt, data) => {
          if (data && data.fatal) {
            if (!settled) {
              settled = true;
              cleanup();
              const e = new Error('HLS fatal: ' + data.type);
              e.isMediaError = true;
              reject(e);
            } else {
              // Fallo a mitad de reproducción: probar con otro servidor.
              tryFailover();
            }
          }
        });
        hls.loadSource(url);
        hls.attachMedia(video);
      } else if (isM3u8 && video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url;
      } else {
        video.src = url;
      }
    });
  }

  function startProgressTimer() {
    clearInterval(state.player.saveTimer);
    state.player.saveTimer = setInterval(() => persistProgress(false), 10000);
  }

  async function persistProgress(force = false) {
    const a = state.player.anime;
    if (!a || !state.player.episode) return;
    if (state.player.stream?.type === 'iframe') return;
    const v = el.video;
    const progress = Math.floor(v.currentTime || 0);
    const duration = Math.floor(v.duration || 0);
    if (!force) {
      if (progress <= 0) return;
      if (Date.now() - state.player.lastSavedAt < 4000) return;
    }
    if (force && progress <= 0 && duration <= 0) return;
    state.player.lastSavedAt = Date.now();
    try {
      await window.api.saveProgress({
        animeUrl: a.url,
        title: a.title,
        image: a.image,
        episode: state.player.episode,
        progress,
        duration,
        sourceId: a.sourceId || state.detail?.sourceId || state.settings.activeSourceId,
        episodeCount: a.episodeCount || state.detail?.episodeCount,
      });
    } catch (e) {
      console.warn('saveProgress failed', e);
    }
  }

  // ---------------- Player controls ----------------
  function setPlayerState(state) {
    const badge = el.playerStateBadge;
    badge.classList.remove('state-playing', 'state-paused', 'state-loading');
    if (state === 'playing') {
      badge.textContent = 'Reproduciendo';
      badge.classList.add('state-playing');
      setPlayIcon(true);
    } else if (state === 'paused') {
      badge.textContent = 'En pausa';
      badge.classList.add('state-paused');
      setPlayIcon(false);
    } else {
      badge.textContent = 'Cargando';
      badge.classList.add('state-loading');
      setPlayIcon(false);
    }
  }

  // Iconos finos del reproductor (estilo Mega, dibujados aquí, sin copiar nada).
  const PLAYER_ICONS = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="7" y="5" width="3.4" height="14" rx="1.2" fill="currentColor"/><rect x="13.6" y="5" width="3.4" height="14" rx="1.2" fill="currentColor"/></svg>',
    volume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" stroke="none"/><path d="M15.5 9.5a3.8 3.8 0 0 1 0 5M18 7a7.4 7.4 0 0 1 0 10"/></svg>',
    muted: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" stroke="none"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/></svg>',
  };
  function setPlayIcon(playing) {
    try { el.playPauseBtn.innerHTML = playing ? PLAYER_ICONS.pause : PLAYER_ICONS.play; } catch {}
  }
  function setMuteIcon(muted) {
    try { el.muteBtn.innerHTML = muted ? PLAYER_ICONS.muted : PLAYER_ICONS.volume; } catch {}
  }

  function fmtClock(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    return fmtTime(sec);
  }

  function updatePlayerTime() {
    const v = el.video;
    el.playerTime.textContent = `${fmtClock(v.currentTime)} / ${v.duration ? fmtClock(v.duration) : '0:00'}`;
    if (v.duration > 0) {
      el.playerSeekFill.style.width = Math.min(100, (v.currentTime / v.duration) * 100) + '%';
      try {
        const buf = v.buffered;
        if (buf.length) {
          el.playerSeekBuffered.style.width = Math.min(100, (buf.end(buf.length - 1) / v.duration) * 100) + '%';
        }
      } catch {}
    }
  }

  el.playPauseBtn.addEventListener('click', (e) => {
    e.currentTarget.blur();
    if (el.video.classList.contains('hidden')) return;
    if (el.video.paused) el.video.play().catch(() => {});
    else el.video.pause();
  });

  el.muteBtn.addEventListener('click', (e) => {
    e.currentTarget.blur();
    el.video.muted = !el.video.muted;
    if (!el.video.muted && el.video.volume === 0) {
      el.video.volume = 0.5;
    }
  });

  el.volumeSlider.addEventListener('input', () => {
    const v = el.video;
    v.volume = Math.min(1, Math.max(0, Number(el.volumeSlider.value) / 100 || 0));
    if (v.volume > 0) v.muted = false;
  });

  function syncVolumeUI() {
    const v = el.video;
    setMuteIcon(v.muted || v.volume === 0);
    if (document.activeElement !== el.volumeSlider) {
      el.volumeSlider.value = String(Math.round((v.muted ? 0 : v.volume) * 100));
    }
  }

  el.video.addEventListener('volumechange', syncVolumeUI);

  el.playerSeekBar.addEventListener('click', (e) => {
    const v = el.video;
    if (v.classList.contains('hidden') || !v.duration) return;
    const rect = el.playerSeekBar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    try { v.currentTime = ratio * v.duration; } catch {}
    updatePlayerTime();
  });

  el.fsBtn.addEventListener('click', (e) => {
    e.currentTarget.blur();
    // Toda la tarjeta (vídeo + barra propia) para no perder los controles.
    const card = el.video.closest('.player-card') || el.video.parentElement;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else card.requestFullscreen().catch(() => toast('No se pudo entrar en pantalla completa', 'error'));
  });

  // En pantalla completa la barra se oculta a los 5 s sin actividad para no
  // tapar la reproducción; vuelve al mover el ratón o pulsar teclas. En pausa
  // siempre se queda visible.
  let fsIdleTimer = null;
  function pokeFsUi() {
    const card = el.video.closest('.player-card');
    if (!card) return;
    card.classList.remove('fs-idle');
    if (fsIdleTimer) { clearTimeout(fsIdleTimer); fsIdleTimer = null; }
    if (document.fullscreenElement && !el.video.paused) {
      fsIdleTimer = setTimeout(() => {
        if (document.fullscreenElement && !el.video.paused) card.classList.add('fs-idle');
      }, 5000);
    }
  }
  document.addEventListener('fullscreenchange', () => {
    const card = el.video.closest('.player-card');
    if (!card) return;
    if (!document.fullscreenElement) {
      if (fsIdleTimer) { clearTimeout(fsIdleTimer); fsIdleTimer = null; }
      card.classList.remove('fs-idle');
      return;
    }
    pokeFsUi();
  });
  ['mousemove', 'touchstart'].forEach(evName => {
    const card = document.querySelector('.player-card');
    if (card) card.addEventListener(evName, () => pokeFsUi(), { passive: true });
  });
  document.addEventListener('keydown', () => { if (document.fullscreenElement) pokeFsUi(); });
  el.video.addEventListener('play', () => pokeFsUi());
  el.video.addEventListener('pause', () => pokeFsUi());

  const toggleCfg = (btn) => {
    if (btn && btn.blur) btn.blur();
    const hidden = el.cfgBody.classList.toggle('hidden');
    const card = el.cfgBody.closest('.player-card');
    if (card) card.classList.toggle('open-cfg', !hidden);
    el.cfgChevron.textContent = hidden ? '▸' : '▾';
    el.cfgChevron.textContent = hidden ? '▸' : '▾';
    el.cfgToggle.title = hidden ? 'Mostrar configuración' : 'Ocultar configuración';
    el.cfgHeadToggle.title = el.cfgToggle.title;
  };

  el.cfgToggle.addEventListener('click', (e) => toggleCfg(e.currentTarget));
  el.cfgHeadToggle.addEventListener('click', (e) => toggleCfg(e.currentTarget));

  function applySpeed() {
    const speed = Number(state.settings.player?.speed) || 1;
    el.video.playbackRate = speed;
    el.speedSelect.value = String(speed);
    syncFsSpeedBtn();
  }

  const FS_SPEEDS = [0.75, 1, 1.25, 1.5, 2];
  function syncFsSpeedBtn() {
    if (!el.fsSpeedBtn) return;
    const cur = Number(el.video.playbackRate) || Number(state.settings.player?.speed) || 1;
    el.fsSpeedBtn.textContent = `${cur}×`;
  }

  if (el.fsSpeedBtn) el.fsSpeedBtn.addEventListener('click', async () => {
    const cur = Number(el.video.playbackRate) || 1;
    const next = FS_SPEEDS.find(s => s > cur + 1e-9) ?? FS_SPEEDS[0];
    el.video.playbackRate = next;
    el.speedSelect.value = String(next);
    state.settings.player = { ...(state.settings.player || {}), speed: next };
    try { await window.api.updatePlayerSettings({ speed: next }); } catch {}
    syncFsSpeedBtn();
  });

  el.speedSelect.addEventListener('change', async () => {
    const speed = Number(el.speedSelect.value) || 1;
    el.video.playbackRate = speed;
    state.settings.player = { ...(state.settings.player || {}), speed };
    try { await window.api.updatePlayerSettings({ speed }); } catch {}
    syncFsSpeedBtn();
  });

  el.skipIntroBtn.addEventListener('click', () => {
    if (el.video.classList.contains('hidden')) return;
    // Si hay intro detectada (AniSkip), salta a su final; si no, al +85s manual.
    const op = state.player.skip?.op;
    if (op) {
      jumpPast(op.end);
      toast('Intro saltada');
      return;
    }
    const secs = Number(state.settings.player?.skipIntro) || 85;
    el.video.currentTime = Math.min((el.video.currentTime || 0) + secs, (el.video.duration || Infinity) - 2);
    toast(`+${secs}s`);
  });

  el.pipBtn.addEventListener('click', async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await el.video.requestPictureInPicture();
    } catch (e) {
      toast('La imagen en imagen no está disponible ahora mismo', 'error');
    }
  });

  el.pinBtn.addEventListener('click', async () => {
    const next = !el.pinBtn.classList.contains('active');
    const res = await window.api.setAlwaysOnTop(next);
    el.pinBtn.classList.toggle('active', !!res.value);
    state.settings.player = { ...(state.settings.player || {}), alwaysOnTop: !!res.value };
    toast(res.value ? 'Ventana siempre visible' : 'Ventana normal');
  });

  el.autoNextToggle.addEventListener('change', async () => {
    const autoNext = el.autoNextToggle.checked;
    state.settings.player = { ...(state.settings.player || {}), autoNext };
    try { await window.api.updatePlayerSettings({ autoNext }); } catch {}
  });

  // Subtítulos (selector: desactivados / archivo cargado / cargar...)
  function resetSubtitleSelect() {
    el.subtitleSelect.innerHTML = '';
    const off = document.createElement('option');
    off.value = 'off';
    off.textContent = 'Desactivados';
    const load = document.createElement('option');
    load.value = '__load';
    load.textContent = 'Cargar archivo .srt…';
    el.subtitleSelect.appendChild(off);
    el.subtitleSelect.appendChild(load);
    el.subtitleSelect.value = 'off';
  }

  function setSubtitleSelectFile(name) {
    resetSubtitleSelect();
    const opt = document.createElement('option');
    opt.value = '__file';
    opt.textContent = name;
    el.subtitleSelect.appendChild(opt);
    el.subtitleSelect.value = '__file';
  }

  el.subtitleSelect.addEventListener('change', async () => {
    const v = el.subtitleSelect.value;
    if (v === '__load') {
      try {
        const res = await window.api.openSubtitles();
        if (!res || res.canceled) { el.subtitleSelect.value = state.player.subtitleTrack ? '__file' : 'off'; return; }
        const cues = parseSubtitles(res.content);
        if (!cues.length) {
          toast('No se encontraron subtítulos en el archivo', 'error');
          el.subtitleSelect.value = 'off';
          return;
        }
        applySubtitles(cues, res.name);
        setSubtitleSelectFile(res.name);
        toast(`Subtítulos cargados: ${res.name}`);
      } catch (e) {
        toast('No se pudieron cargar los subtítulos: ' + (e.message || e), 'error');
        el.subtitleSelect.value = 'off';
      }
      return;
    }
    if (v === 'off') {
      removeSubtitles();
      resetSubtitleSelect();
      toast('Subtítulos desactivados');
    }
  });

  function parseSubtitles(text) {
    const clean = String(text || '').replace(/\r/g, '').replace(/^\uFEFF/, '');
    const blocks = clean.split(/\n{2,}/);
    const cues = [];
    for (const block of blocks) {
      const lines = block.split('\n').filter(l => l.trim() !== '');
      if (!lines.length) continue;
      let idx = 0;
      if (/^\d+$/.test(lines[0].trim())) idx = 1;
      const timeLine = lines[idx] || '';
      const m = timeLine.match(/(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})/);
      if (!m) continue;
      const start = (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000;
      const end = (+m[5]) * 3600 + (+m[6]) * 60 + (+m[7]) + (+m[8]) / 1000;
      const body = lines.slice(idx + 1)
        .map(l => l.replace(/<[^>]+>/g, '').replace(/\{\\[^}]*\}/g, ''))
        .join('\n')
        .trim();
      if (!body) continue;
      cues.push({ start, end, text: body });
    }
    return cues;
  }

  function removeSubtitles() {
    const track = state.player.subtitleTrack;
    if (track) {
      try { track.mode = 'disabled'; } catch {}
      state.player.subtitleTrack = null;
    }
    // Limpia pistas añadidas previamente.
    try {
      const tracks = el.video.textTracks;
      for (let i = tracks.length - 1; i >= 0; i--) {
        const t = tracks[i];
        t.mode = 'disabled';
      }
    } catch {}
  }

  function applySubtitles(cues, name) {
    removeSubtitles();
    const offset = Number(state.settings.player?.subtitleOffset) || 0;
    const track = el.video.addTextTrack('subtitles', name || 'Subtítulos', 'es');
    track.mode = 'showing';
    for (const c of cues) {
      try { track.addCue(new VTTCue(Math.max(0, c.start + offset), Math.max(0.1, c.end + offset), c.text)); } catch {}
    }
    state.player.subtitleTrack = track;
    state.player.subtitleCues = cues;
    state.player.subtitleName = name;
    applySubtitleStyle();
  }

  function reapplySubtitleOffset() {
    if (!state.player.subtitleCues?.length) return;
    applySubtitles(state.player.subtitleCues, state.player.subtitleName);
  }

  function applySubtitleStyle() {
    const p = state.settings.player || {};
    const size = Number(p.subtitleSize) || 24;
    const color = p.subtitleColor || '#ffffff';
    el.subtitleCueStyle.textContent = `video::cue { font-size: ${size}px; color: ${color}; }`;
  }

  // ---------------- OCR: traducir texto japonés en pantalla ----------------
  // El OCR corre en el proceso principal (sin trabas del navegador). Solo
  // funciona con reproducción nativa (<video>); en embeds iframe el navegador
  // no deja leer los fotogramas. Traducción por red.
  let ocrBusy = false;
  let ocrTimer = null;
  let ocrEnabled = false;

  window.api.onOcrProgress(({ status, progress } = {}) => {
    if (ocrEnabled && status && status !== 'Listo') setStatus(`OCR: ${status} ${progress || 0}%`);
  });

  el.ocrBtn.addEventListener('click', async () => {
    toast('Traducción de texto desactivada', 'error');
    return;
    if (el.video.classList.contains('hidden')) {
      toast('Solo disponible en reproducción nativa (no en embeds)', 'error');
      return;
    }
    ocrEnabled = !ocrEnabled;
    el.ocrBtn.classList.toggle('active', ocrEnabled);
    clearOcrOverlay();
    if (ocrEnabled) {
      toast('Traducción de texto en pantalla activada');
      runOcrCycle();
      clearInterval(ocrTimer);
      ocrTimer = setInterval(() => { if (ocrEnabled) runOcrCycle(); }, 4000);
    } else {
      clearInterval(ocrTimer);
      ocrTimer = null;
      toast('Traducción desactivada');
    }
  });

  async function runOcrCycle() {
    if (ocrBusy || !ocrEnabled || el.video.classList.contains('hidden')) return;
    const canvas = captureFrame();
    if (!canvas) return;
    ocrBusy = true;
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const res = await window.api.ocrRecognize(dataUrl);
      setStatus('');
      if (res && res.error) throw new Error(res.error);
      const lines = (res.lines || []).filter(l => l.text && l.text.trim().length > 1);
      if (!lines.length) { clearOcrOverlay(); return; }
      const jobs = lines.slice(0, 8).map(async (l) => ({
        line: { text: l.text, bbox: l.bbox },
        es: await translateJaEs(l.text).catch(() => ''),
      }));
      const done = await Promise.all(jobs);
      renderOcrOverlay(done.filter(d => d.es), canvas.width, canvas.height);
    } catch (e) {
      console.warn('OCR falló', e);
      setStatus('');
      toast('OCR no disponible: ' + (e.message || e), 'error');
      ocrEnabled = false;
      el.ocrBtn.classList.remove('active');
      clearInterval(ocrTimer);
      ocrTimer = null;
    } finally {
      ocrBusy = false;
    }
  }

  function captureFrame() {
    const v = el.video;
    const vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) return null;
    const scale = Math.min(1, 960 / vw);
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(vw * scale));
    c.height = Math.max(2, Math.round(vh * scale));
    try {
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    } catch {
      return null; // vídeo con CORS restringido
    }
    return c;
  }

  // (definición única de runOcrCycle arriba; la antigua con worker en renderer está eliminada)

  async function translateJaEs(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=ja&tl=es&dt=t&q=' + encodeURIComponent(clean);
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    return (j[0] || []).map(s => s[0]).join('');
  }

  function renderOcrOverlay(items, cw, ch) {
    const ov = el.ocrOverlay;
    ov.innerHTML = '';
    if (!items.length) return;
    const v = el.video;
    const vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh || !cw || !ch) return;
    const frameRect = v.parentElement.getBoundingClientRect();
    const videoRect = v.getBoundingClientRect();
    // Zona real del vídeo dentro del elemento (letterbox por object-fit: contain).
    const scale = Math.min(videoRect.width / vw, videoRect.height / vh);
    const contentW = vw * scale, contentH = vh * scale;
    const offX = (videoRect.left - frameRect.left) + (videoRect.width - contentW) / 2;
    const offY = (videoRect.top - frameRect.top) + (videoRect.height - contentH) / 2;
    const sx = contentW / cw, sy = contentH / ch;
    for (const { line, es } of items) {
      const b = line.bbox;
      if (!b) continue;
      // Cubre el texto original (lo emborrona) y pone encima la traducción.
      const bw = Math.max(40, (b.x1 - b.x0) * sx);
      const bh = Math.max(20, (b.y1 - b.y0) * sy);
      const fit = bw / Math.max(8, es.length * 0.55);
      const d = document.createElement('div');
      d.className = 'ocr-line';
      d.style.left = (offX + b.x0 * sx) + 'px';
      d.style.top = (offY + b.y0 * sy) + 'px';
      d.style.width = bw + 'px';
      d.style.minHeight = bh + 'px';
      d.style.fontSize = Math.max(11, Math.min(30, bh * 0.72, fit)) + 'px';
      d.textContent = es;
      ov.appendChild(d);
    }
    // Se retira solo para no tapar la imagen.
    clearTimeout(renderOcrOverlay._t);
    renderOcrOverlay._t = setTimeout(() => { if (!ocrBusy) ov.innerHTML = ''; }, 6000);
  }

  function clearOcrOverlay() { el.ocrOverlay.innerHTML = ''; }

  // Descargas
  function updateDownloadAvailability() {
    const isMp4 = state.player.stream?.type === 'mp4' || /\.mp4(\?|$)/i.test(state.player.stream?.url || '');
    el.downloadBtn.disabled = !isMp4;
    el.downloadBtn.title = isMp4
      ? 'Descargar episodio en MP4'
      : 'Solo disponible cuando el episodio tiene MP4 directo';
  }

  el.downloadBtn.addEventListener('click', async () => {
    const stream = state.player.stream;
    const anime = state.player.anime;
    if (!stream || !anime) return;
    const isMp4 = stream.type === 'mp4' || /\.mp4(\?|$)/i.test(stream.url || '');
    if (!isMp4) {
      toast('Este episodio se sirve por HLS y no se puede descargar como MP4', 'error');
      return;
    }
    const filename = `${anime.title || 'Anime'} - Ep ${state.player.episode}.mp4`;
    el.downloadBtn.disabled = true;
    el.downloadStatus.classList.remove('hidden');
    el.downloadStatus.innerHTML = `<span>Descargando ${escapeHtml(filename)}...</span><div class="progress-bar"><div class="progress-fill" style="width:0%"></div></div>`;
    const off = window.api.onDownloadProgress(({ received, total }) => {
      const pct = total ? Math.min(100, Math.round((received / total) * 100)) : 0;
      const fill = el.downloadStatus.querySelector('.progress-fill');
      const label = el.downloadStatus.querySelector('span');
      if (fill) fill.style.width = pct + '%';
      if (label) label.textContent = `Descargando ${filename}... ${pct}% (${(received / 1048576).toFixed(1)} MB)`;
    });
    try {
      const res = await window.api.downloadEpisode({ url: stream.url, filename, referer: 'https://mp4upload.com/' });
      if (res.canceled) {
        el.downloadStatus.classList.add('hidden');
      } else {
        el.downloadStatus.innerHTML = `<span>Descarga completada: ${escapeHtml(res.path)}</span> <button class="btn btn-ghost" id="openDlFolder">Abrir carpeta</button>`;
        const btn = document.getElementById('openDlFolder');
        if (btn) btn.addEventListener('click', () => window.api.openDownloadFolder(res.path));
        toast('Descarga completada');
      }
    } catch (e) {
      el.downloadStatus.innerHTML = `<span>Error en la descarga: ${escapeHtml(e.message || String(e))}</span>`;
      toast('No se pudo descargar: ' + (e.message || e), 'error');
    } finally {
      off();
      updateDownloadAvailability();
    }
  });

  // ---------------- Skip intro/ending (AniSkip, automático) ----------------
  function fetchSkipTimes(anime, episode, isRetry = false) {
    if (!anime || !episode) return;
    if (!isRetry) {
      state.player.skip = null;
      state.player.skipRetry = false;
      state.player.skipInfo = '';
      el.skipCtaBtn.classList.add('hidden');
      el.skipIntroBtn.title = 'Saltar intro (I)';
      updateIntroNotice();
    }
    const dur = el.video.duration;
    const episodeLength = Number.isFinite(dur) && dur > 0 ? Math.round(dur) : 0;
    window.api.aniskipGet({ animeUrl: anime.url, title: anime.title, episode, episodeLength })
      .then(async (r) => {
        // Ignora respuestas de un episodio anterior si el usuario ya cambió.
        if (!state.player.anime || state.player.anime.url !== anime.url) return;
        if (state.player.episode !== episode) return;
        const op = r && r.skip && r.skip.op && r.skip.op.end > r.skip.op.start ? r.skip.op : null;
        const ed = r && r.skip && r.skip.ed && r.skip.ed.end > r.skip.ed.start ? r.skip.ed : null;
        const manual = !!(r && r.manual);
        if (op || ed) {
          state.player.skip = { op, ed, firedOp: false, firedEd: false };
          const total = episodeLength ? ` (ep ${fmtTime(episodeLength)})` : '';
          state.player.skipInfo = op
            ? (manual
              ? ` · Intro ${fmtTime(op.start)}→${fmtTime(op.end)} (fijada)${total}`
              : ` · Intro ${fmtTime(op.start)}→${fmtTime(op.end)} detectada${total}`)
            : ` · Ending ${fmtTime(ed.start)} detectado${total}`;
          if (op) el.skipIntroBtn.title = `Saltar al final de la intro (${fmtTime(op.end)})`;
        } else {
          state.player.skip = null;
          state.player.skipInfo = episodeLength ? ` · Sin datos de intro (ep ${fmtTime(episodeLength)})` : '';
          if (!episodeLength && !state.player.skipRetry) state.player.skipRetry = true;
        }
        updateIntroNotice();
      })
      .catch(() => {});
  }

  function updateIntroNotice() {
    if (state.player.noticeBase == null) return;
    el.playerNotice.textContent = state.player.noticeBase + (state.player.skipInfo || '');
  }

  function jumpPast(end) {
    const v = el.video;
    const dur = v.duration || Infinity;
    try { v.currentTime = Math.max(0, Math.min(end + 0.5, dur - 1)); } catch {}
    state.player.lastJumpAt = Date.now();
    el.skipCtaBtn.classList.add('hidden');
    el.skipCtaBtn.blur();
  }

  function checkSkipIntro() {
    const s = state.player.skip;
    const v = el.video;
    const btn = el.skipCtaBtn;
    if (v.classList.contains('hidden')) {
      btn.classList.add('hidden');
      return;
    }
    const t = v.currentTime || 0;
    // Tras un salto manual, oculta el botón unos segundos aunque sigas en ventana.
    if (Date.now() - (state.player.lastJumpAt || 0) < 5000) {
      btn.classList.add('hidden');
      return;
    }
    if (!s) { btn.classList.add('hidden'); el.skipIntroBtn.style.display = ''; return; }
    const auto = !!state.settings.player?.autoSkipIntro;
    // El botón "Saltar intro" de la barra solo se muestra durante la intro.
    if (s.op) {
      el.skipIntroBtn.style.display = t <= s.op.end + 5 ? '' : 'none';
    } else {
      el.skipIntroBtn.style.display = '';
    }
    // El botón se muestra desde el principio hasta el fin de la intro.
    const inOp = s.op && t <= s.op.end;
    const inEd = !inOp && s.ed && t >= s.ed.start - 3 && t <= s.ed.end;
    if (inOp) {
      if (auto && !s.firedOp && t >= s.op.start) {
        s.firedOp = true;
        jumpPast(s.op.end);
        toast('Intro saltada');
        return;
      }
      btn.textContent = 'Saltar intro';
      btn.onclick = () => { s.firedOp = true; jumpPast(s.op.end); };
      btn.classList.remove('hidden');
    } else if (inEd) {
      if (auto && !s.firedEd && t >= s.ed.start) {
        s.firedEd = true;
        jumpPast(s.ed.end);
        toast('Ending saltado');
        return;
      }
      btn.textContent = 'Saltar ending';
      btn.onclick = () => { s.firedEd = true; jumpPast(s.ed.end); };
      btn.classList.remove('hidden');
    } else {
      btn.classList.add('hidden');
    }
  }

  // ---------------- Progress / episodes ----------------
  el.video.addEventListener('pause', () => { persistProgress(true); setPlayerState('paused'); });
  el.video.addEventListener('play', () => setPlayerState('playing'));
  el.video.addEventListener('playing', () => setPlayerState('playing'));
  el.video.addEventListener('waiting', () => setPlayerState('loading'));
  el.video.addEventListener('timeupdate', () => { checkSkipIntro(); updatePlayerTime(); });
  el.video.addEventListener('durationchange', () => {
    const a = state.player.anime;
    if (a && state.player.skipRetry && !state.player.skip && !el.video.classList.contains('hidden')) {
      state.player.skipRetry = false;
      fetchSkipTimes(a, state.player.episode, true);
    }
  });

  el.video.addEventListener('ended', async () => {
    await persistProgress(true);
    try {
      const a = state.player.anime;
      if (a) {
        const updated = await window.api.markEpisode({
          animeUrl: a.url, title: a.title, image: a.image,
          episode: state.player.episode,
          sourceId: a.sourceId, completed: true,
        });
        state.detailHistory = updated;
        renderPlayerEpisodes(a, state.player.episode);
      }
    } catch {}
    const a = state.player.anime;
    if (!a) return;
    const count = Number(a.episodeCount || state.detail?.episodeCount) || 0;
    if (!state.settings.player?.autoNext) {
      // Sin autoplay: botón visible para pasar al siguiente capítulo
      // (se oculta el de intro para que no se solapen).
      el.skipCtaBtn.classList.add('hidden');
      if (!count || state.player.episode < count) {
        el.nextEpCta.textContent = `▶ Siguiente capítulo (Ep ${state.player.episode + 1})`;
        el.nextEpCta.classList.remove('hidden');
      }
      return;
    }
    if (!count || state.player.episode < count) {
      toast('Episodio terminado. Reproduciendo siguiente...');
      const nextAnime = state.detail && state.detail.url === a.url ? state.detail : a;
      // Si está navegando con el mini visible, avanza sin sacarlo de donde está.
      const keepView = state.view !== 'player' && !el.miniPlayer.classList.contains('hidden');
      playEpisode(nextAnime, state.player.episode + 1, keepView ? { keepView: true } : {});
    }
  });

  el.watchedBtn.addEventListener('click', async () => {
    const a = state.player.anime;
    if (!a) return;
    try {
      const currentlyDone = !!state.detailHistory?.episodes?.[state.player.episode]?.completed;
      const updated = await window.api.markEpisode({
        animeUrl: a.url, title: a.title, image: a.image,
        episode: state.player.episode,
        sourceId: a.sourceId || state.detail?.sourceId,
        completed: !currentlyDone,
      });
      state.detailHistory = updated;
      renderPlayerEpisodes(a, state.player.episode);
      el.watchedBtn.classList.toggle('active', !currentlyDone);
      toast(currentlyDone ? 'Marcado como no visto' : 'Episodio marcado como visto ✓');
    } catch { toast('No se pudo marcar el episodio', 'error'); }
  });

  if (el.reportBtn) el.reportBtn.addEventListener('click', () => {
    const a = state.player.anime;
    if (!a || !window.AnimeXReports) return;
    const stream = state.player.stream || {};
    window.AnimeXReports.report({
      animeUrl: a.url,
      title: a.title,
      image: a.image,
      episode: state.player.episode,
      position: Math.floor(el.video.currentTime || 0),
      sourceId: a.sourceId || state.detail?.sourceId,
      server: stream.source || stream.sourceName || '',
      streamUrl: stream.serverUrl || stream.url || '',
    });
  });

  function renderPlayerEpisodes(anime, currentEp) {
    el.playerEpisodesList.innerHTML = '';
    const count = Number(anime.episodeCount || state.detail?.episodeCount) || 0;
    const max = count || currentEp;
    const episodes = state.detailHistory?.episodes || {};
    const currentDone = !!episodes[currentEp]?.completed;
    el.watchedBtn.classList.toggle('active', currentDone);
    const watchedLabel = el.watchedBtn.querySelector('.quick-label');
    if (watchedLabel) watchedLabel.textContent = 'Visto';
    const onlyNum = el.playerEpFilter && el.playerEpFilter.value !== '' ? Number(el.playerEpFilter.value) : 0;
    const poster = anime.image || '';
    for (let i = 1; i <= max; i++) {
      if (onlyNum && i !== onlyNum) continue;
      const btn = document.createElement('button');
      btn.className = 'player-ep' + (i === currentEp ? ' active' : '');
      const done = episodes[i]?.completed;
      const ep = episodes[i] || {};
      const pct = ep.duration > 0 ? Math.min(100, Math.floor(((ep.progress || 0) / ep.duration) * 100)) : 0;
      btn.innerHTML = `${poster ? `<img class="ep-thumb" src="${escapeAttr(poster)}" alt="" loading="lazy" />` : `<span class="ep-num">${i}</span>`}<span class="ep-row-main"><span class="ep-row-title">Episodio ${i}${done ? ' ✓' : ''}</span>${pct > 0 && !done ? `<span class="ep-row-bar"><span class="ep-row-fill" style="width:${pct}%"></span></span>` : ''}</span>${(ep.progress > 0 && !done) ? `<span class="ep-progress">${fmtTime(ep.progress)}</span>` : ''}`;
      btn.title = 'Clic: reproducir · Clic derecho: marcar visto/no visto';
      btn.addEventListener('click', () => { if (i !== state.player.episode) playEpisode(anime, i); });
      if (window.AnimeXReports) {
        const flag = document.createElement('span');
        flag.className = 'ep-flag';
        flag.textContent = '⚑';
        flag.title = 'Reportar episodio caído';
        flag.addEventListener('click', (ev) => {
          ev.stopPropagation();
          window.AnimeXReports.report({
            animeUrl: anime.url,
            title: anime.title,
            image: anime.image,
            episode: i,
            position: (i === state.player.episode && !el.video.paused) ? Math.floor(el.video.currentTime || 0) : null,
            sourceId: anime.sourceId,
          });
        });
        btn.appendChild(flag);
      }
      btn.addEventListener('contextmenu', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          const updated = await window.api.markEpisode({
            animeUrl: anime.url, title: anime.title, image: anime.image,
            episode: i, sourceId: anime.sourceId, completed: !episodes[i]?.completed,
          });
          state.detailHistory = updated;
          renderPlayerEpisodes(anime, currentEp);
        } catch { toast('No se pudo marcar el episodio', 'error'); }
      });
      el.playerEpisodesList.appendChild(btn);
    }
    el.prevEpBtn.disabled = currentEp <= 1;
    el.nextEpBtn.disabled = count ? currentEp >= count : false;
    paintPlayerProgress();
  }

  // Ficha del anime bajo el reproductor (estilo mockup): carátula, título,
  // meta, sinopsis, seguir (= favorito) y caja de progreso.
  async function renderPlayerInfo(anime) {
    if (!anime) return;
    el.playerAnimePoster.src = anime.image || '';
    el.playerAnimePoster.style.visibility = anime.image ? 'visible' : 'hidden';
    el.playerAnimeTitle.textContent = anime.title || 'Anime';
    const count = Number(anime.episodeCount || state.detail?.episodeCount) || 0;
    el.playerAnimeMeta.textContent = [anime.type || 'Anime', count ? `${count} episodios` : '', state.detail?.sourceName || ''].filter(Boolean).join(' · ');
    paintPlayerFollow(false);
    paintPlayerProgress();
    try {
      const d = await getCardDetail(anime);
      if (state.player.anime && state.player.anime.url === anime.url) {
        el.playerAnimeSynopsis.textContent = (d && d.synopsis) || 'Sin sinopsis disponible.';
      }
    } catch {
      el.playerAnimeSynopsis.textContent = 'Sin sinopsis disponible.';
    }
    try {
      const fav = await window.api.isFavorite(anime.url);
      if (state.player.anime && state.player.anime.url === anime.url) paintPlayerFollow(!!(fav && fav.favorite));
    } catch {}
  }

  function paintPlayerProgress() {
    try {
      const eps = (state.detailHistory && state.detailHistory.episodes) || {};
      const ids = Object.keys(eps);
      const done = ids.filter(k => eps[k] && eps[k].completed).length;
      const count = Number((state.player.anime && (state.player.anime.episodeCount || (state.detail && state.detail.episodeCount))) || 0);
      const total = count || Math.max(done, ids.length);
      el.playerProgressCount.textContent = total ? `${done}/${total}` : `${done}`;
      el.playerProgressFill.style.width = total ? Math.min(100, Math.round((done / total) * 100)) + '%' : '0%';
    } catch {}
  }

  function paintPlayerFollow(isFav) {
    el.playerFollowBtn.classList.toggle('active', !!isFav);
    el.playerFollowBtn.textContent = isFav ? '★ Siguiendo' : '☆ Seguir';
    el.playerFollowBtn.title = isFav ? 'Dejar de seguir (quitar de favoritos)' : 'Seguir (añadir a favoritos)';
  }

  // "Seguir viendo" en el lateral del reproductor (como el "Most Popular"
  // del mockup, pero con tu progreso real).
  async function renderPlayerContinue() {
    el.playerContinue.innerHTML = '';
    el.playerContinueWrap.classList.add('hidden');
    let items = [];
    try {
      const all = await window.api.getHistory();
      items = (all || []).filter(it => {
        if (state.player.anime && it.url === state.player.anime.url) return false;
        const dur = Number(it.duration) || 0;
        const prog = Number(it.progress) || 0;
        return prog > 15 && (!dur || prog / dur < 0.96);
      }).slice(0, 6);
    } catch { return; }
    if (!items.length) return;
    for (const it of items) {
      const pct = it.duration > 0 ? Math.min(100, Math.floor((it.progress / it.duration) * 100)) : 0;
      const b = document.createElement('button');
      b.className = 'player-rel-card';
      b.innerHTML = `${it.image ? `<img src="${escapeAttr(it.image)}" alt="" loading="lazy" />` : '<div class="anime-card-ph">◎</div>'}<div style="min-width:0;flex:1"><div class="player-rel-title">${escapeHtml(it.title || 'Anime')}</div><div class="player-rel-meta">Ep ${escapeHtml(String(it.lastEpisode || 1))} · ${it.progress ? fmtTime(it.progress) : ''}</div>${pct > 0 ? `<div class="ep-row-bar"><div class="ep-row-fill" style="width:${pct}%"></div></div>` : ''}</div>`;
      b.addEventListener('click', () => resumeFromHistory(it));
      el.playerContinue.appendChild(b);
    }
    el.playerContinueWrap.classList.remove('hidden');
  }
  const playerRelatedCache = new Map();
  async function ensurePlayerRelated(anime) {
    el.playerRelated.innerHTML = '';
    el.playerRelatedWrap.classList.add('hidden');
    if (!anime || !anime.url) return;
    try {
      let items = playerRelatedCache.get(anime.url);
      if (!items) {
        const shown = new Set([normRelUrl(anime.url)]);
        items = await fetchSagaRelated(anime.title, anime.sourceId || state.settings.activeSourceId, shown);
        if (playerRelatedCache.size > 30) playerRelatedCache.clear();
        playerRelatedCache.set(anime.url, items);
      }
      if (!items.length) return;
      if (!state.player.anime || state.player.anime.url !== anime.url) return;
      for (const it of items.slice(0, 8)) {
        const b = document.createElement('button');
        b.className = 'player-rel-card';
        b.innerHTML = `${it.image ? `<img src="${escapeAttr(it.image)}" alt="" loading="lazy" />` : '<div class="anime-card-ph">◎</div>'}<div style="min-width:0"><div class="player-rel-title">${escapeHtml(it.title || 'Anime')}</div><div class="player-rel-meta">${escapeHtml(it.type || 'Anime')}</div></div>`;
        b.addEventListener('click', () => openAnime({ url: it.url || it.href, title: it.title, image: it.image, sourceId: it.sourceId }));
        el.playerRelated.appendChild(b);
      }
      el.playerRelatedWrap.classList.remove('hidden');
    } catch {}
  }

  el.prevEpBtn.addEventListener('click', () => {
    const a = state.player.anime;
    if (a && state.player.episode > 1) playEpisode(a, state.player.episode - 1);
  });
  el.nextEpBtn.addEventListener('click', () => {
    const a = state.player.anime;
    if (!a) return;
    const count = Number(a.episodeCount || state.detail?.episodeCount) || 0;
    if (!count || state.player.episode < count) playEpisode(a, state.player.episode + 1);
  });

  el.playerFollowBtn.addEventListener('click', async () => {
    const a = state.player.anime;
    if (!a) return;
    try {
      const res = await window.api.toggleFavorite({
        animeUrl: a.url,
        title: a.title,
        image: a.image,
        sourceId: a.sourceId || state.detail?.sourceId || state.settings.activeSourceId,
        episodeCount: Number(a.episodeCount || state.detail?.episodeCount) || 0,
      });
      paintPlayerFollow(!!res.favorite);
      toast(res.favorite ? 'Agregado a favoritos' : 'Quitado de favoritos');
    } catch {
      toast('No se pudo actualizar favoritos', 'error');
    }
  });

  el.playerEpFilter.addEventListener('input', () => {
    const a = state.player.anime;
    if (a) renderPlayerEpisodes(a, state.player.episode);
  });

  el.nextEpCta.addEventListener('click', () => {
    const a = state.player.anime;
    if (!a) return;
    el.nextEpCta.classList.add('hidden');
    const nextAnime = state.detail && state.detail.url === a.url ? state.detail : a;
    // Si está navegando con el mini visible, avanza sin sacarlo de donde está.
    const keepView = state.view !== 'player' && !el.miniPlayer.classList.contains('hidden');
    playEpisode(nextAnime, state.player.episode + 1, keepView ? { keepView: true } : {});
  });

  // ---------------- Keyboard shortcuts ----------------
  document.addEventListener('keydown', (e) => {
    const miniActive = !!miniAnchor && !el.miniPlayer.classList.contains('hidden');
    if (state.view !== 'player' && !miniActive) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag)) return;
    // Si el foco está en un botón, lo soltamos para que Espacio no haga doble acción.
    if (tag === 'button' && e.target.blur) e.target.blur();
    const v = el.video;
    if (!v || v.classList.contains('hidden')) return;
    const k = e.key;
    const handled = () => { e.preventDefault(); };
    if (k === ' ') { v.paused ? v.play() : v.pause(); handled(); return; }
    // Con el mini visible, solo Espacio controla el vídeo; el resto de atajos
    // son para navegar por las listas sin interferencias.
    if (state.view !== 'player') return;
    if (k === 'ArrowRight') { v.currentTime = Math.min(v.duration || Infinity, v.currentTime + 10); handled(); }
    else if (k === 'ArrowLeft') { v.currentTime = Math.max(0, v.currentTime - 10); handled(); }
    else if (k === 'ArrowUp') { v.volume = Math.min(1, v.volume + 0.05); handled(); }
    else if (k === 'ArrowDown') { v.volume = Math.max(0, v.volume - 0.05); handled(); }
    else if (k === 'f' || k === 'F') { if (document.fullscreenElement) { document.exitFullscreen(); } else { const card = el.video.closest('.player-card') || el.video.parentElement; card.requestFullscreen().catch(() => {}); } handled(); }
    else if (k === 'm' || k === 'M') { v.muted = !v.muted; setMuteIcon(v.muted); handled(); }
    else if (k === 'n' || k === 'N') { el.nextEpBtn.click(); handled(); }
    else if (k === 'p' || k === 'P') { el.prevEpBtn.click(); handled(); }
    else if (k === 'i' || k === 'I') { el.skipIntroBtn.click(); handled(); }
  });

  // ---------------- Favorites ----------------
  async function loadFavorites() {
    try {
      const favs = await window.api.getFavorites();
      el.favoritesList.innerHTML = '';
      el.favoritesEmpty.classList.toggle('hidden', favs.length > 0);
      for (const item of favs) {
        const card = makeAnimeCard(item, {
          meta: item.episodeCount ? `${item.episodeCount} eps` : 'Favorito',
          onToggle: () => loadFavorites(),
        });
        if (item.newEpisodes > 0) {
          const badge = document.createElement('span');
          badge.className = 'card-badge';
          badge.textContent = `+${item.newEpisodes} nuevo${item.newEpisodes > 1 ? 's' : ''}`;
          card.appendChild(badge);
        }
        el.favoritesList.appendChild(card);
      }
      refreshFavBadge(favs);
    } catch (e) {
      toast('Error cargando favoritos', 'error');
    }
  }

  function refreshFavBadge(favs) {
    const apply = (list) => {
      const total = (list || []).reduce((acc, f) => acc + (Number(f.newEpisodes) || 0), 0);
      el.favBadge.textContent = String(total);
      el.favBadge.classList.toggle('hidden', total <= 0);
    };
    if (favs) return apply(favs);
    window.api.getFavorites().then(apply).catch(() => {});
  }

  el.updatesBtn.addEventListener('click', () => checkUpdates(false));

  async function checkUpdates(silent = false) {
    if (state.updatesRunning) return;
    state.updatesRunning = true;
    el.updatesBtn.disabled = true;
    if (!silent) el.updatesInfo.textContent = 'Comprobando...';
    try {
      const res = await window.api.checkUpdates();
      el.updatesInfo.textContent = res.updates.length
        ? `${res.updates.length} anime(s) con episodios nuevos`
        : 'Todo al día';
      await refreshFavBadge();
      if (state.view === 'favorites') await loadFavorites();
      if (res.updates.length && !silent) {
        toast(`${res.updates.length} anime(s) con episodios nuevos`);
      }
    } catch (e) {
      if (!silent) {
        el.updatesInfo.textContent = '';
        toast('No se pudieron comprobar las novedades', 'error');
      }
    } finally {
      state.updatesRunning = false;
      el.updatesBtn.disabled = false;
    }
  }

  // ---------------- Lists ----------------
  async function loadLists() {
    try {
      state.lists = await window.api.getLists();
      if (!state.lists.find(l => l.id === state.activeList)) state.activeList = 'later';
      renderListChips();
      await renderListItems();
    } catch (e) {
      toast('Error cargando listas', 'error');
    }
  }

  function renderListChips() {
    el.listsChips.innerHTML = '';
    // Con una sola lista ("Ver más tarde") no hay nada entre lo que cambiar.
    el.listsChips.classList.toggle('hidden', state.lists.length <= 1);
    for (const list of state.lists) {
      const chip = document.createElement('button');
      chip.className = 'chip' + (list.id === state.activeList ? ' active' : '');
      chip.innerHTML = `${escapeHtml(list.name)}<span class="chip-count">${list.count}</span>`;
      chip.addEventListener('click', () => {
        state.activeList = list.id;
        renderListChips();
        renderListItems();
      });
      el.listsChips.appendChild(chip);
    }
  }

  async function renderListItems() {
    const list = state.lists.find(l => l.id === state.activeList);
    el.listsTitle.textContent = list ? list.name : 'Mis listas';
    const delBtn = $('#listsDeleteBtn');
    if (delBtn) delBtn.classList.toggle('hidden', !(list && list.custom));
    const items = await window.api.getListItems(state.activeList);
    el.listsGrid.innerHTML = '';
    el.listsEmpty.classList.toggle('hidden', items.length > 0);
    for (const item of items) {
      const card = makeAnimeCard(item, { meta: list?.name || 'Lista' });
      const btn = document.createElement('button');
      btn.className = 'icon-btn list-remove';
      btn.title = 'Quitar de la lista';
      btn.textContent = '✕';
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await window.api.removeListItem({ listId: state.activeList, animeUrl: item.url });
        await loadLists();
        toast('Quitado de la lista');
      });
      card.appendChild(btn);
      el.listsGrid.appendChild(card);
    }
  }

  // Tareas 1-3: nueva lista, compartir lista y eliminar personalizadas.
  const listsNewBtn = $('#listsNewBtn');
  const listsNewRow = $('#listsNewRow');
  const listsNewNameInput = $('#listsNewNameInput');
  if (listsNewBtn && listsNewRow) {
    listsNewBtn.addEventListener('click', () => {
      listsNewRow.classList.toggle('hidden');
      if (!listsNewRow.classList.contains('hidden') && listsNewNameInput) listsNewNameInput.focus();
    });
  }
  const listsCancelBtn = $('#listsCancelBtn');
  if (listsCancelBtn && listsNewNameInput) {
    listsCancelBtn.addEventListener('click', () => {
      listsNewRow.classList.add('hidden');
      listsNewNameInput.value = '';
    });
  }
  const listsCreateBtn = $('#listsCreateBtn');
  if (listsCreateBtn && listsNewNameInput) {
    listsCreateBtn.addEventListener('click', async () => {
      const name = listsNewNameInput.value.trim();
      if (!name) { toast('Ponle un nombre a la lista', 'error'); return; }
      try {
        const created = await window.api.createList(name);
        state.activeList = created.id;
        listsNewRow.classList.add('hidden');
        listsNewNameInput.value = '';
        await loadLists();
        toast(`Lista "${created.name}" creada`);
      } catch (e) {
        toast('No se pudo crear la lista', 'error');
      }
    });
  }
  const listsShareBtn = $('#listsShareBtn');
  if (listsShareBtn) {
    listsShareBtn.addEventListener('click', async () => {
      try {
        const list = state.lists.find(l => l.id === state.activeList);
        const items = await window.api.getListItems(state.activeList);
        if (!items.length) { toast('La lista está vacía', 'error'); return; }
        if (window.AnimeXSocial && window.AnimeXSocial.prefillAndOpen) {
          window.AnimeXSocial.prefillAndOpen(items, list ? list.name : '');
        }
      } catch {
        toast('No se pudo preparar la lista', 'error');
      }
    });
  }
  const listsDeleteBtn = $('#listsDeleteBtn');
  if (listsDeleteBtn) {
    listsDeleteBtn.addEventListener('click', async () => {
      const list = state.lists.find(l => l.id === state.activeList);
      if (!list || !list.custom) return;
      if (!window.confirm(`¿Eliminar la lista "${list.name}"? (tus favoritos e historial no se tocan)`)) return;
      try {
        await window.api.deleteList(list.id);
        state.activeList = 'later';
        await loadLists();
        toast('Lista eliminada');
      } catch {
        toast('No se pudo eliminar la lista', 'error');
      }
    });
  }

  // ---------------- History ----------------
  async function loadHistory() {
    try {
      const items = await window.api.getHistory();
      el.historyList.innerHTML = '';
      el.historyEmpty.classList.toggle('hidden', items.length > 0);
      for (const item of items) {
        el.historyList.appendChild(makeHistoryCard(item));
      }
      await loadStats();
    } catch (e) {
      toast('Error cargando historial', 'error');
    }
  }

  async function loadStats() {
    try {
      const s = await window.api.getStats();
      el.statAnimes.textContent = String(s.animes);
      el.statEpisodes.textContent = String(s.episodesSeen);
      el.statCompleted.textContent = String(s.episodesCompleted);
      el.statTime.textContent = fmtHours(s.seconds);
    } catch {}
  }

  // Sinopsis y conteo de episodios por tarjeta (caché para no repetir peticiones).
  // Calmadas a propósito: una sola petición de detalles en vuelo y pausa de 60 s
  // por URL si falla, para no saturar al servidor al barrer muchas carátulas.
  const detailCache = new Map();
  const detailFailUntil = new Map();
  let detailFetchInFlight = false;

  // Rellena carátulas que falten (p. ej. búsqueda vacía en JKanime): de una
  // en una para no forzar el límite del servidor, visibles primero, con
  // parada a los 3 fallos seguidos y pausa de 60 s por URL si falla.
  let coverChain = Promise.resolve();
  let coverRunning = false;
  function fillMissingCovers() {
    const cards = Array.from(el.searchResults.querySelectorAll('.anime-card[data-needs-cover]'));
    if (!cards.length || coverRunning) return;
    coverRunning = true;
    const vis = [];
    const rest = [];
    for (const c of cards) {
      try {
        (c.getBoundingClientRect().top < window.innerHeight + 200 ? vis : rest).push(c);
      } catch { rest.push(c); }
    }
    const queue = vis.concat(rest);
    // catch previo: un rechazo anterior no debe bloquear los siguientes.
    coverChain = coverChain.catch(() => {}).then(async () => {
      let fails = 0;
      try {
        for (const card of queue) {
          if (!card.isConnected) continue;
          const item = card._animeItem;
          if (!item) continue;
          const url = item.url || item.href || '';
          if (!url || Date.now() < (detailFailUntil.get(url) || 0)) continue;
          let d = null;
          try { d = await getCardDetail(item); } catch { d = null; }
          if (d && d.image) {
            fails = 0;
            try {
              const img = card.querySelector('img.anime-card-poster');
              if (img) { img.src = d.image; img.style.visibility = 'visible'; }
              card._animeItem = { ...item, image: d.image };
              card.removeAttribute('data-needs-cover');
            } catch {}
          } else {
            detailFailUntil.set(url, Date.now() + 60000);
            if (++fails >= 3) break;
          }
        }
      } finally {
        coverRunning = false;
      }
      // Si no se rellenó nada y quedan pendientes, reintenta en 60 s (p. ej.
      // tras un bloqueo momentáneo del servidor). Inofensivo si se navegó fuera.
      try {
        if (document.querySelector('.anime-card[data-needs-cover]')) {
          setTimeout(() => { if (!coverRunning) fillMissingCovers(); }, 60000);
        }
      } catch {}
    });
  }
  async function getCardDetail(item) {
    const url = item.url || item.href || '';
    if (url && detailCache.has(url)) return detailCache.get(url);
    if (!url) return item;
    try {
      const d = await window.api.getAnimeDetails({
        url, title: item.title || '', href: url,
        sourceId: item.sourceId || state.settings.activeSourceId,
      });
      const merged = {
        ...item,
        image: d.image || item.image || '',
        synopsis: d.synopsis || '',
        episodeCount: Number(d.episodeCount) || Number(item.episodeCount) || 0,
      };
      if (detailCache.size > 200) detailCache.clear();
      detailCache.set(url, merged);
      return merged;
    } catch {
      return item;
    }
  }

  function shortText(s, max = 220) {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    if (t.length <= max) return t;
    return t.slice(0, max).replace(/\s+\S*$/, '').trim() + '…';
  }

  async function paintLaterBtn(item, btn) {
    const animeUrl = item.url || item.href || '';
    if (!animeUrl) return;
    try {
      const mine = await window.api.listsFor(animeUrl);
      const inLater = Array.isArray(mine) && mine.includes('later');
      btn.classList.toggle('active-later', inLater);
      btn.title = inLater ? 'Quitar de Ver más tarde' : 'Añadir a Ver más tarde';
    } catch {}
  }

  async function toggleLater(item, btn) {
    const animeUrl = item.url || item.href || '';
    if (!animeUrl) return;
    try {
      const lists = await window.api.getLists();
      const target = (lists || []).find(l => l.id === 'later') || (lists || [])[0];
      if (!target) { toast('No hay listas disponibles', 'error'); return; }
      const res = await window.api.toggleListItem({
        listId: target.id,
        animeUrl,
        title: item.title || '',
        image: item.image || '',
        sourceId: item.sourceId || state.settings.activeSourceId,
      });
      btn.classList.toggle('active-later', !!res.added);
      btn.title = res.added ? 'Quitar de Ver más tarde' : 'Añadir a Ver más tarde';
      toast(res.added ? `Añadido a ${target.name}` : `Quitado de ${target.name}`);
    } catch {
      toast('No se pudo actualizar la lista', 'error');
    }
  }

  async function openWatchedPanel(item, panel) {
    const hint = panel.querySelector('.card-eps-hint');
    const input = panel.querySelector('input');
    hint.textContent = 'Cargando episodios…';
    try {
      const [detail, hist] = await Promise.all([
        getCardDetail(item),
        (async () => { try { return await window.api.getHistoryItem(item.url || item.href || ''); } catch { return null; } })(),
      ]);
      const count = Number(detail.episodeCount) || 0;
      const eps = (hist && hist.episodes) || {};
      const done = Object.values(eps).filter(e => e && e.completed).length;
      const next = (() => {
        if (!count) return 1;
        for (let i = 1; i <= count; i++) if (!eps[i]?.completed) return i;
        return count;
      })();
      if (!count) {
        hint.textContent = 'No se detectó el número de episodios.';
        input.disabled = true;
      } else {
        hint.textContent = `Vistos ${done} de ${count} · sigue en el ${Math.min(next, count)}`;
        input.disabled = false;
        input.max = String(count);
        input.value = String(Math.min(next, count));
      }
    } catch {
      hint.textContent = 'No se pudieron cargar los episodios.';
    }
  }

  async function markWatchedRange(item, panel, upTo) {
    const n = Math.max(1, Math.min(2000, Number(upTo) || 0));
    if (!n) { toast('Indica hasta qué episodio marcar', 'error'); return; }
    const animeUrl = item.url || item.href || '';
    if (!animeUrl) return;
    try {
      panel.querySelectorAll('button').forEach(b => { b.disabled = true; });
      for (let i = 1; i <= n; i++) {
        await window.api.markEpisode({
          animeUrl,
          title: item.title || '',
          image: item.image || '',
          episode: i,
          sourceId: item.sourceId || state.settings.activeSourceId,
          completed: true,
        });
      }
      toast(`Episodios 1–${n} marcados como vistos`);
      await openWatchedPanel(item, panel);
    } catch {
      toast('No se pudieron marcar los episodios', 'error');
    } finally {
      panel.querySelectorAll('button').forEach(b => { b.disabled = false; });
    }
  }

  function makeAnimeCard(item, opts = {}) {
    const card = document.createElement('div');
    card.className = 'anime-card';
    card.setAttribute('tabindex', '0');
    card.innerHTML = `
      <img class="anime-card-poster" src="${escapeAttr(item.image || '')}" alt="" loading="lazy" />
      <div class="card-hover">
        <button class="card-act" data-act="play" title="Ver anime"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></button>
        <button class="card-act" data-act="later" title="Añadir a Ver más tarde"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg></button>
        <button class="card-act" data-act="watched" title="Marcar episodios como vistos"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg></button>
      </div>
      <div class="card-tip"><div class="card-tip-text"></div></div>
      <div class="card-eps hidden">
        <div class="card-eps-hint"></div>
        <div class="card-eps-row">
          <input type="number" min="1" value="1" title="Hasta el episodio…" />
          <button class="btn" data-eps="mark">Marcar 1–N</button>
          <button class="btn btn-ghost" data-eps="all">Todos</button>
        </div>
      </div>
      <div class="anime-card-body">
        <div class="anime-card-title">${escapeHtml(item.title || 'Anime')}</div>
        <div class="anime-card-meta"><span class="pill">${escapeHtml(opts.meta || 'Anime')}</span></div>
      </div>`;
    hideBrokenImage(card.querySelector('img'));
    const animeUrl = item.url || item.href || '';
    const favBtn = document.createElement('button');
    favBtn.className = 'card-fav';
    favBtn.textContent = '☆';
    favBtn.title = 'Añadir a favoritos';
    const paintFav = (isFav) => {
      favBtn.textContent = isFav ? '★' : '☆';
      favBtn.classList.toggle('active', !!isFav);
      favBtn.title = isFav ? 'Quitar de favoritos' : 'Añadir a favoritos';
    };
    if (animeUrl) {
      window.api.isFavorite(animeUrl).then(r => paintFav(!!(r && r.favorite))).catch(() => {});
    }
    favBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!animeUrl) return;
      try {
        const res = await window.api.toggleFavorite({
          animeUrl,
          title: item.title || '',
          image: item.image || '',
          sourceId: item.sourceId || state.settings.activeSourceId,
          episodeCount: Number(item.episodeCount) || 0,
        });
        paintFav(!!res.favorite);
        toast(res.favorite ? 'Añadido a favoritos' : 'Quitado de favoritos');
        if (typeof opts.onToggle === 'function') await opts.onToggle(res);
      } catch {
        toast('No se pudo actualizar favoritos', 'error');
      }
    });
    card.appendChild(favBtn);
    if (!item.image) {
      card.dataset.needsCover = '1';
      card._animeItem = item;
    }

    // Acciones rápidas: no propagan al clic de la tarjeta.
    const hover = card.querySelector('.card-hover');
    const tip = card.querySelector('.card-tip');
    const tipText = card.querySelector('.card-tip-text');
    const epsPanel = card.querySelector('.card-eps');
    const laterBtn = card.querySelector('[data-act="later"]');
    hover.addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'play') openAnime(item);
      else if (act === 'later') toggleLater(item, btn);
      else if (act === 'watched') {
        const willShow = epsPanel.classList.contains('hidden');
        epsPanel.classList.toggle('hidden');
        if (willShow) openWatchedPanel(item, epsPanel);
      }
    });
    epsPanel.addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = e.target.closest('[data-eps]');
      if (!btn) return;
      const input = epsPanel.querySelector('input');
      if (btn.dataset.eps === 'mark') {
        markWatchedRange(item, epsPanel, input.value);
      } else if (btn.dataset.eps === 'all') {
        const d = await getCardDetail(item);
        const count = Number(d.episodeCount) || 0;
        if (!count) { toast('No se detectó el número de episodios', 'error'); return; }
        markWatchedRange(item, epsPanel, count);
      }
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') openAnime(item);
    });

    // Sinopsis al pasar el ratón (con retardo largo, caché y una sola petición
    // en vuelo: evita saturar al servidor al barrer varias carátulas).
    let tipTimer = null;
    card.addEventListener('mouseenter', () => {
      paintLaterBtn(item, laterBtn);
      clearTimeout(tipTimer);
      tipTimer = setTimeout(async () => {
        try {
          if (tip.classList.contains('has-text')) return;
          const url = item.url || item.href || '';
          if (url && detailCache.has(url)) {
            const txt = shortText(detailCache.get(url).synopsis, 220);
            if (!txt) return;
            tipText.textContent = txt;
            tip.classList.add('has-text');
            return;
          }
          if (!url || detailFetchInFlight) return;
          if (Date.now() < (detailFailUntil.get(url) || 0)) return;
          detailFetchInFlight = true;
          try {
            const d = await getCardDetail(item);
            const txt = shortText(d.synopsis, 220);
            if (!txt) return;
            tipText.textContent = txt;
            tip.classList.add('has-text');
          } catch {
            detailFailUntil.set(url, Date.now() + 60000);
          } finally {
            detailFetchInFlight = false;
          }
        } catch {}
      }, 800);
    });
    card.addEventListener('mouseleave', () => {
      clearTimeout(tipTimer);
      tip.classList.remove('has-text');
      epsPanel.classList.add('hidden');
    });
    card.addEventListener('click', () => openAnime(item));
    return card;
  }

  function makeHistoryCard(item) {
    const card = document.createElement('div');
    card.className = 'history-card';
    const pct = item.duration > 0 ? Math.min(100, Math.floor((item.progress / item.duration) * 100)) : 0;
    const epCount = Object.keys(item.episodes || {}).length;
    card.innerHTML = `
      <img class="history-poster" src="${escapeAttr(item.image || '')}" alt="" loading="lazy" />
      <div class="history-body">
        <div class="history-title">${escapeHtml(item.title || 'Anime')}</div>
        <div class="history-meta">Episodio ${escapeHtml(String(item.lastEpisode || 1))}${item.progress ? ` · ${fmtTime(item.progress)}` : ''}${epCount ? ` · ${epCount} vistos` : ''}</div>
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>
      <div class="history-actions">
        <button class="icon-btn danger" title="Eliminar del historial">✕</button>
      </div>`;
    hideBrokenImage(card.querySelector('img'));
    card.addEventListener('click', async (e) => {
      if (e.target.closest('.icon-btn')) return;
      await resumeFromHistory(item);
    });
    card.querySelector('.icon-btn').addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await window.api.removeHistory(item.url);
        toast('Eliminado del historial');
        loadHistory();
        loadContinueWatching();
      } catch {
        toast('No se pudo eliminar', 'error');
      }
    });
    return card;
  }

  // ---------------- Settings: player & data ----------------
  function syncPlayerSettingsUI() {
    const p = state.settings.player || {};
    el.skipIntroInput.value = String(Number(p.skipIntro) || 0);
    el.subtitleSizeInput.value = String(Number(p.subtitleSize) || 24);
    el.subtitleColorInput.value = p.subtitleColor || '#ffffff';
    el.subtitleOffsetInput.value = String(Number(p.subtitleOffset) || 0);
    el.autoNextCheck.checked = p.autoNext !== false;
    el.autoSkipCheck.checked = !!p.autoSkipIntro;
    el.pinCheck.checked = !!p.alwaysOnTop;
    el.updatesCheck.checked = state.settings.checkUpdatesOnStart !== false;
    el.autoNextToggle.checked = p.autoNext !== false;
    if (p.alwaysOnTop) el.pinBtn.classList.add('active');
    else el.pinBtn.classList.remove('active');

    const dc = state.settings.discord || {};
    el.discordCheck.checked = !!dc.enabled;
    if (dc.enabled) {
      el.discordStatus.textContent = '';
    } else {
      el.discordStatus.textContent = 'Desactivado';
    }
  }

  el.discordTestBtn.addEventListener('click', async () => {
    el.discordStatus.textContent = 'Enviando prueba...';
    try {
      const res = await window.api.setDiscord({ enabled: true });
      el.discordCheck.checked = true;
      state.settings.discord = { enabled: res.enabled, clientId: res.clientId };
      if (!res.status?.connected) {
        el.discordStatus.textContent = 'No conectado: ' + (res.status?.error || 'abre Discord y vuelve a intentar');
        return;
      }
      await window.api.setDiscordActivity({
        details: 'Prueba AnimeX',
        state: 'Si ves esto, funciona ✓',
        timestamps: { start: Date.now() },
        instance: false,
      });
      el.discordStatus.textContent = 'Prueba enviada: mira tu perfil de Discord ahora';
      toast('Prueba enviada a Discord');
    } catch (e) {
      el.discordStatus.textContent = 'Error: ' + (e.message || e);
    }
  });

  el.saveDiscordBtn.addEventListener('click', async () => {
    const enabled = el.discordCheck.checked;
    el.discordStatus.textContent = enabled ? 'Conectando...' : 'Desactivando...';
    try {
      const res = await window.api.setDiscord({ enabled });
      state.settings.discord = { enabled: res.enabled, clientId: res.clientId };
      const st = res.status || {};
      if (!res.enabled) el.discordStatus.textContent = 'Desactivado';
      else if (st.connected) el.discordStatus.textContent = 'Conectado a Discord ✓' + (st.accounts?.length ? ` · ${st.accounts.join(' · ')}` : '');
      else el.discordStatus.textContent = 'No conectado: ' + (st.error || 'abre Discord y vuelve a intentar');
      toast(res.enabled ? 'Rich Presence actualizado' : 'Rich Presence desactivado');
    } catch (e) {
      el.discordStatus.textContent = 'Error: ' + (e.message || e);
      toast('No se pudo configurar Discord', 'error');
    }
  });

  el.savePlayerSettings.addEventListener('click', async () => {
    try {
      const patch = {
        skipIntro: Math.max(0, Number(el.skipIntroInput.value) || 0),
        subtitleSize: Math.min(60, Math.max(12, Number(el.subtitleSizeInput.value) || 24)),
        subtitleColor: el.subtitleColorInput.value || '#ffffff',
        subtitleOffset: Math.min(30, Math.max(-30, Number(el.subtitleOffsetInput.value) || 0)),
        autoNext: el.autoNextCheck.checked,
        alwaysOnTop: el.pinCheck.checked,
        autoSkipIntro: el.autoSkipCheck.checked,
      };
      await window.api.updatePlayerSettings(patch);
      await window.api.setCheckUpdatesOnStart(el.updatesCheck.checked);
      state.settings.player = { ...(state.settings.player || {}), ...patch };
      state.settings.checkUpdatesOnStart = el.updatesCheck.checked;
      el.pinBtn.classList.toggle('active', patch.alwaysOnTop);
      el.autoNextToggle.checked = patch.autoNext;
      applySubtitleStyle();
      reapplySubtitleOffset();
      toast('Preferencias guardadas');
    } catch (e) {
      toast('No se pudieron guardar las preferencias', 'error');
    }
  });

  el.exportBtn.addEventListener('click', async () => {
    try {
      const res = await window.api.exportData();
      if (res.canceled) return;
      el.settingsInfo.textContent = `Datos exportados en ${res.path}`;
      toast('Datos exportados');
    } catch (e) {
      toast('No se pudieron exportar los datos', 'error');
    }
  });

  el.importBtn.addEventListener('click', async () => {
    try {
      const res = await window.api.importData();
      if (res.canceled) return;
      await loadSettings();
      await loadFavorites();
      el.settingsInfo.textContent = 'Datos importados correctamente.';
      toast('Datos importados');
    } catch (e) {
      toast('No se pudieron importar los datos', 'error');
    }
  });

  // ---------------- Utils ----------------
  function hideBrokenImage(img) {
    if (!img) return;
    img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function escapeAttr(s) { return escapeHtml(s).replace(/`/g, '&#96;'); }

  // ---------------- Init ----------------
  initFilters();
  loadSettings().finally(async () => {
    showView('home');
    loadRecentSearches();
    refreshFavBadge();
    if (state.settings.checkUpdatesOnStart !== false) {
      setTimeout(() => { checkUpdates(true).catch(() => {}); }, 4000);
    }
  });

  // Al recuperar el foco, revisa novedades como máximo cada 15 minutos.
  let lastFocusCheck = 0;
  window.addEventListener('focus', () => {
    if (state.settings.checkUpdatesOnStart === false) return;
    if (Date.now() - lastFocusCheck < 15 * 60 * 1000) return;
    lastFocusCheck = Date.now();
    checkUpdates(true).catch(() => {});
  });

  // Puerta para el panel admin (reportes): abre un reporte en el reproductor.
  window.AnimeXReview = {
    open: async (anime, episode) => {
      await openAnime(anime || {});
      await playEpisode(
        { url: anime.url, title: anime.title, image: anime.image, sourceId: anime.sourceId },
        Number(episode)
      );
    },
  };

  // Navegación y ficha de anime para los módulos sociales.
  window.AnimeXNav = {
    show: (name) => showView(name),
    openAnime: (anime) => openAnime(anime || {}),
  };

  // Recarga de ajustes para los módulos de nube (fuentes compartidas).
  window.AnimeXSettings = {
    reload: async () => {
      await loadSettings();
      renderSourceSelect();
      if (state.view === 'settings') renderSettings();
    },
  };

  // Acceso al reproductor para la sala sincronizada.
  window.AnimeXPlayer = {
    element: () => el.video,
    isEmbed: () => !el.embedFrame.classList.contains('hidden'),
    snapshot: () => ({
      t: Number(el.video.currentTime) || 0,
      paused: !!el.video.paused,
      speed: Number(el.video.playbackRate) || 1,
    }),
    seek: (t) => { try { el.video.currentTime = Number(t) || 0; } catch {} },
    play: () => { try { const p = el.video.play(); if (p && p.catch) p.catch(() => {}); } catch {} },
    pause: () => { try { el.video.pause(); } catch {} },
    setSpeed: (s) => { try { el.video.playbackRate = Number(s) || 1; } catch {} },
    setMuted: (m) => { try { el.video.muted = !!m; } catch {} },
    isMuted: () => { try { return !!el.video.muted; } catch { return false; } },
    episode: () => state.player.episode,
    anime: () => state.player.anime,
  };
})();

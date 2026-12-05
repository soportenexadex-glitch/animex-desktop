const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  search: (query, page = 1, sourceId, filters) => ipcRenderer.invoke('search', { query, page, sourceId, filters }),
  getAnimeDetails: (payload) => ipcRenderer.invoke('get-anime-details', payload),
  getEpisodeStream: (payload) => ipcRenderer.invoke('get-episode-stream', payload),

  getHistory: () => ipcRenderer.invoke('history:get'),
  getHistoryItem: (animeUrl) => ipcRenderer.invoke('history:get-item', { animeUrl }),
  saveProgress: (payload) => ipcRenderer.invoke('history:save-progress', payload),
  markEpisode: (payload) => ipcRenderer.invoke('history:mark-episode', payload),
  removeHistory: (animeUrl) => ipcRenderer.invoke('history:remove', { animeUrl }),

  getFavorites: () => ipcRenderer.invoke('favorites:get'),
  isFavorite: (animeUrl) => ipcRenderer.invoke('favorites:is', { animeUrl }),
  toggleFavorite: (payload) => ipcRenderer.invoke('favorites:toggle', payload),
  updateFavoriteMeta: (animeUrl, meta) => ipcRenderer.invoke('favorites:update-meta', { animeUrl, meta }),
  clearFavoriteNews: (animeUrl) => ipcRenderer.invoke('favorites:clear-news', { animeUrl }),

  getLists: () => ipcRenderer.invoke('lists:get'),
  getListItems: (listId) => ipcRenderer.invoke('lists:get-items', { listId }),
  listsFor: (animeUrl) => ipcRenderer.invoke('lists:for', { animeUrl }),
  toggleListItem: (payload) => ipcRenderer.invoke('lists:toggle', payload),
  removeListItem: (payload) => ipcRenderer.invoke('lists:remove', payload),
  createList: (name) => ipcRenderer.invoke('lists:create', { name }),
  deleteList: (listId) => ipcRenderer.invoke('lists:delete', { listId }),

  checkUpdates: () => ipcRenderer.invoke('updates:check'),

  getRecentSearches: () => ipcRenderer.invoke('search:recent'),
  addRecentSearch: (query) => ipcRenderer.invoke('search:add-recent', { query }),
  clearRecentSearches: () => ipcRenderer.invoke('search:clear-recent'),

  setDiscord: (cfg) => ipcRenderer.invoke('discord:set', cfg),
  setDiscordActivity: (activity) => ipcRenderer.invoke('discord:activity', activity),

  aniskipGet: (payload) => ipcRenderer.invoke('aniskip:get', payload),

  ocrRecognize: (image) => ipcRenderer.invoke('ocr:recognize', { image }),
  onOcrProgress: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('ocr:progress', handler);
    return () => ipcRenderer.removeListener('ocr:progress', handler);
  },

  openSubtitles: () => ipcRenderer.invoke('subtitles:open'),
  downloadEpisode: (payload) => ipcRenderer.invoke('download:start', payload),
  openDownloadFolder: (filePath) => ipcRenderer.invoke('downloads:open-folder', { filePath }),
  onDownloadProgress: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('download:progress', handler);
    return () => ipcRenderer.removeListener('download:progress', handler);
  },

  getStats: () => ipcRenderer.invoke('stats:get'),
  exportData: () => ipcRenderer.invoke('data:export'),
  importData: () => ipcRenderer.invoke('data:import'),

  // Nube (cuentas): blob completo + aviso de cambios locales + login Google.
  dataGet: () => ipcRenderer.invoke('data:get'),
  dataReplace: (raw) => ipcRenderer.invoke('data:replace', raw),
  dataReset: () => ipcRenderer.invoke('data:reset'),
  replaceSources: (sources) => ipcRenderer.invoke('settings:replace-sources', { sources }),
  authSwitchUid: (uid) => ipcRenderer.invoke('auth:switch-uid', { uid }),
  googleSignIn: (cfg) => ipcRenderer.invoke('auth:google', cfg || {}),
  onStoreChanged: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('store:changed', handler);
    return () => ipcRenderer.removeListener('store:changed', handler);
  },

  setAlwaysOnTop: (value) => ipcRenderer.invoke('window:always-on-top', { value }),
  updatePlayerSettings: (patch) => ipcRenderer.invoke('player:update-settings', patch),
  setCheckUpdatesOnStart: (value) => ipcRenderer.invoke('settings:check-updates-on-start', { value }),
  setTheme: (theme) => ipcRenderer.invoke('settings:set-theme', { theme }),
  setChangelogSeen: (version) => ipcRenderer.invoke('settings:set-changelog-seen', { version }),
  getAppUpdatesAuto: () => ipcRenderer.invoke('settings:get-app-updates-auto'),
  setAppUpdatesAuto: (value) => ipcRenderer.invoke('settings:set-app-updates-auto', { value }),

  // Actualizaciones de la app (GitHub Releases).
  getAppVersion: () => ipcRenderer.invoke('app:get-version'),
  getUpdateStatus: () => ipcRenderer.invoke('app:get-update-status'),
  checkAppUpdate: () => ipcRenderer.invoke('app:check-update'),
  downloadAppUpdate: () => ipcRenderer.invoke('app:download-update'),
  installAppUpdate: () => ipcRenderer.invoke('app:install-update'),
  onAppUpdate: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('app-update:status', handler);
    return () => ipcRenderer.removeListener('app-update:status', handler);
  },

  getSettings: () => ipcRenderer.invoke('settings:get'),
  getSources: () => ipcRenderer.invoke('settings:get-sources'),
  setActiveSource: (sourceId) => ipcRenderer.invoke('settings:set-active-source', { sourceId }),
  upsertSource: (source) => ipcRenderer.invoke('settings:upsert-source', source),
  removeSource: (sourceId) => ipcRenderer.invoke('settings:remove-source', { sourceId }),

  openExternal: (url) => ipcRenderer.invoke('open-external', { url }),
});

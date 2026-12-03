const { createJKanime } = require('./jkanime');
const { createMonosChinos } = require('./monoschinos');
const { createAnimeFlv } = require('./animeflv');

function createProvider(source) {
  const type = source?.type || 'jkanime';
  const baseUrl = source?.baseUrl;
  switch (type) {
    case 'monoschinos':
      return { ...createMonosChinos(baseUrl), sourceId: source.id, sourceName: source.name };
    case 'animeflv':
      return { ...createAnimeFlv(baseUrl), sourceId: source.id, sourceName: source.name };
    case 'jkanime':
    default:
      return { ...createJKanime(baseUrl), sourceId: source.id, sourceName: source.name };
  }
}

function getProviderForSource(source) {
  if (!source) throw new Error('Fuente no configurada');
  return createProvider(source);
}

module.exports = { getProviderForSource, createProvider };

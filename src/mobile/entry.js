// Punto de entrada del bundle móvil (esbuild → mobile-www/vendor/providers.bundle.js).
// Expone proveedores + store + aniskip como window.AnimeXMobile para mobile-api.js.
import { Buffer as Buf } from 'buffer';

if (typeof window !== 'undefined') {
  window.Buffer = window.Buffer || Buf;
  window.global = window;
  window.process = window.process || { env: {} };
}

export * from './store-mobile.js';
export { getProviderForSource, createProvider } from '../providers/index.js';
export * as aniskip from '../aniskip.js';
import './shim.js';

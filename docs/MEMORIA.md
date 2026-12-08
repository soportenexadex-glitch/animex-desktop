# AnimeX Desktop — Memoria del proyecto

> Este archivo existe para retomar el trabajo sin contexto previo. Leer primero.
> Última actualización: 2026-12-08. Versión publicada: v0.4.10.
> Fondo de app: `assets/app-bg.png` (wallpaper habitación anime) + `assets/login-bg.jpg`.
> 4 temas en Ajustes → Apariencia (`body[data-theme]`): Habitación (nuevo+naranja),
> Clásico (anterior+naranja), Sakura (nuevo+rosa), Océano (anterior+azul).
> `settings.theme` con `settings:set-theme` (desktop+móvil), se sincroniza en la nube.
> Mejoras Jona (carátulas con hover: ▶/⏰/✓ + sinopsis abreviada + marcado 1..N;
> multi-género con mezcla en main/shim; paginación numérica + salto; atrás/adelante
> ratón con pila de vistas; barra flotante en fullscreen; carátulas en compartir;
> relacionados por saga y por género del filtro activo).
> Fixes: hover calmado (800 ms, 1 petición en vuelo, pausa 60 s al fallar) + reintento
> en get-anime-details; iconos SVG en acciones rápidas; botón "Siguiente capítulo"
> al terminar sin autoplay (#nextEpCta); sección "Recomendados" bajo la saga
> (por palabras del título con puntuación + relleno del catálogo, sin repetir);
> reportes con minuto (positionSec) desde el reproductor; relleno de carátulas
> en búsquedas sin imagen (de una en una, visibles primero, con parada ante
> fallos + reintento); respaldo de ficha
> MonosChinos→JKanime + fallo rápido con hosts caídos en memoria y disco
> ("bloqueada o caída" en vez de colgarse); 429 con pausa de 3 min sin
> reintento y avisos legibles (sin envoltorio técnico); vista del capítulo que cuadra sin
> scroll en cualquier resolución (vídeo limitado por alto de ventana, lateral
> con tope y sticky, altura de vista exacta);
> selector con todos los servidores del capítulo (JKanime/AnimeFLV); la elección
> explícita manda (Mega directo en iframe, resto con prioridad + directo de
> respaldo); chip de perfil con caché al arrancar y sin "…" fantasma; CTA de
> siguiente sin solape en fullscreen; el selector muestra el servidor real en
> uso aunque no esté en la lista (antes fingía "Automático"); resolvedor con UA Chrome, mudo y sin
> bloqueo en ventanas ocultas (Filemoon a veces no arranca su reproductor
> ahí: se le dan 40 s en exclusiva y si no, respaldo automático).
> Listas: buscador en el panel de compartir, crear privada, compartir lista
> existente, listas personalizadas (crear/borrar) y compartidas en vivo con
> edición colaborativa (fan-out por miembro + onSnapshot); filtro de tipo
> (Anime/Película/…) también en JKanime (lado cliente, proveedores intactos);
> todos los servidores también en MonosChinos (el elegido se incluye el
> primero al resolver); vista del capítulo
> estilo mockup (ficha con seguir y progreso, episodios con miniatura, filtro y
> progreso, relacionados y seguir viendo en el lateral; sin pestañas de temporada,
> votos ni estudio: los proveedores no dan esos datos).

## Qué es
App de escritorio (Electron) para ver anime en español. Stack: Electron +
renderer plano, cheerio, hls.js. Datos locales en `%APPDATA%\ani-es-desktop\`
(un fichero `ani-es-data-<uid>.json` por cuenta + `ani-es-data.json` legado vacío
+ `ani-es-session.json` con el uid activo). Sin sincronización AniList/MyAnimeList.

## Fuentes de streaming
- **MonosChinos** (`monoschinos`, base `https://vww.monoschinos2.net`):
  BLOQUEADA por operadores españoles (página judicial de cultura.gob.es, 443
  muere). Código intacto pero inútil en España. NO tocar su lógica.
- **JKanime** (`jkanime`, `https://jkanime.net`): fuente activa por defecto.
  `getEpisodeStream` itera y valida en paralelo: jkplayer directo, vídeo en
  página, mp4upload, mediafire. Si no hay directo, main.js prueba embeds por
  ventana oculta y deja **Mega en iframe** como último recurso.
- **AnimeFLV** (`animeflv`, `https://animeflv.or.at`, clon WordPress):
  búsqueda WP `/?s=` + filtro local, ficha con episodios en JSON embebido
  (solo el último rango) + respaldo por sitemap para viejos, HLS zilla
  (Cloudflare lo bloquea fuera del navegador: validar solo playlist NO basta;
  hoy cae a embeds/Mega), mp4upload, filemoon/voe por ventana oculta,
  Mega embed transformado de la tabla de descargas.
- Validador HLS compartido: `src/hlsvalidate.js` (variantes, anti-bucles,
  segmentos reales, descarta señuelos <90 s; admite `referer` opcional).
- Failover del reproductor: al fallar un servidor salta solo al siguiente
  (máx. 2 reintentos, `exclude` + `serverUrl` estable por servidor). Los hosts
  caídos se recuerdan en memoria y en disco (`ani-es-dead-hosts.json`, con
  caducidad de minutos) y se saltan sin esperar al timeout.
- Selector de fuente en el topbar; la lista es COMPARTIDA (ver Cuentas).

## Cuentas y nube (Firebase)
- Proyecto: **animex-960c2**. Auth: correo+contraseña y Google.
- Login Google por loopback (navegador del sistema + `auth:google` en main).
  Las credenciales OAuth de escritorio viven en **Firestore `config/auth`**
  (doc `{googleClientId, googleClientSecret}`), NUNCA en el repo (GitHub
  Push Protection las bloquea). El formulario de Ajustes es anulación manual.
- Datos por usuario en `users/{uid}`: historial, favoritos, listas, ajustes,
  `updatedAt`. Gana el más nuevo. Subida con debounce (~8 s) + anti-eco.
- Reglas Firestore: ver `renderer/account.js` → `RULES_TEXT` (fuente de
  verdad para el botón Copiar). No duplicarlas aquí para no desincronizar.
- Admin: **joshuaazorperez@gmail.com** + cuenta de pruebas **animex@gmail.com**
  (constante `ADMIN_EMAILS` + función `isAdmin()` en reglas). Ven reportes y
  editan fuentes. La cuenta de pruebas se usa para verificaciones con CDP.

## Funciones sociales
- Perfil editable (nombre + URL de foto), chip arriba-derecha.
- Amigos por correo (`profiles/{uid}`, índice `emails/{correo}`).
- Listas compartidas de animes (`shares/{uid}/lists/{id}`), sección
  Compartidos con Recibidas/Mías. Son copias, no se auto-actualizan.
- Reportes de caídos (`reports/{uid...}` → colección `reports`), panel admin
  en Ajustes con Revisar (abre el episodio) y Arreglado.
- Salas para ver juntos (`rooms/{code}` + `members`): cada uno resuelve su
  stream; manda quien actúa último (play/pausa/buscar/cambio de episodio te
  hace anfitrión y los demás te siguen al instante + sondeo cada 5 s).
  El cambio de episodio lo publica quien lo hace y los demás recargan solos
  (silenciado para autoplay y devuelve el sonido). Relevo si el host cae (>45 s).

## Actualizaciones
- Repo: `soportenexadex-glitch/animex-desktop` (público). Releases con
  instalador NSIS (`AnimeX-Setup-X.Y.Z.exe` + `latest.yml`) vía workflow
  `.github/workflows/release.yml` (tag `v*` → compila y publica).

## Android (solo Android, sin iOS)
- App nativa con Capacitor (`com.animex.app`): `mobile-www/` se genera con
  `npm run mobile:www` (esbuild empaqueta providers+store+shim; Firebase e
  hls.js en local). El renderer NO se toca: `window.api` lo pone el shim.
- `npm run mobile:apk` compila `android/app/build/outputs/apk/debug/app-debug.apk`.
- Estado: reproduce, busca y sincroniza con la nube; login por correo sí,
  Google pendiente de `google-services.json` (pedirlo tras crear la app
  Android en Firebase); las descargas abren el navegador; sin Discord.
- Pendiente: probar en móvil real, firma release y publicación en Releases.
- electron-updater en modo **manual con aviso**: comprueba al arrancar
  (desactivable), Ajustes → Aplicación muestra estado, Descargar e Instalar.
- Publicar versión: `npm version [patch|minor|major]` (crea el tag) →
  `git push` + `git push --tags`. La primera instalación es manual desde
  Releases; el resto llega por aviso en app. SIEMPRE se publica release
  tras cada cambio, sin esperar a que lo pidan.

## Decisiones que respetar
- No tocar la lógica de MonosChinos (solo se le cambió la URL base si hace falta).
- Nada de acciones manuales para saltar intros: solo base de datos o forzados
  verificados (`src/aniskip.js` → `MANUAL_SKIPS` por URL exacta).
- Todo en español, sin emojis salvo petición.
- No commitear secretos: ni `GOCSPX-…`, ni client IDs OAuth, ni tokens.
  Credenciales compartidas → Firestore `config/*`. Local overrides → sin commit.
- Verificar con `node --check` + pruebas CDP antes de dar por hecho nada.

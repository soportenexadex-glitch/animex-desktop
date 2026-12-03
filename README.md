# Ani-ES Desktop

Interfaz de escritorio para ver anime en español, basada en la lógica del script [ani-es](https://github.com/Zhuchii/ani-es) (búsqueda y resolución de streams desde jkanime.net).

## Características

- Búsqueda de animes.
- Listado de episodios por anime.
- Reproducción integrada con soporte HLS (`hls.js`) y MP4.
- Progreso de reproducción guardado automáticamente.
- Reanudar episodio donde lo dejaste.
- Historial de animes vistos.
- Favoritos.
- Ajustes con gestión de fuentes de scraping (por defecto MonosChinos), con opción de añadir/activar/deshabilitar fuentes.

## Requisitos

- Node.js 20+ (probado con Node 24).
- npm.

## Instalación

```bash
npm install
```

Si en tu entorno npm bloquea scripts de instalación y Electron no descarga el binario, ejecuta:

```bash
node node_modules/electron/install.js
```

## Ejecutar

```bash
npm start
```

## Notas

- Esta app no aloja contenido; actúa como interfaz sobre fuentes externas.
- La resolución de streams depende de la estructura actual de jkanime.net y puede requerir ajustes si el sitio cambia.
- El historial y favoritos se guardan localmente en el directorio de datos de usuario de Electron (`app.getPath('userData')`).

## Estructura

- `src/main.js`: proceso principal de Electron, IPC y configuración de sesión.
- `src/preload.js`: API segura expuesta al renderer.
- `src/scraper.js`: lógica de búsqueda, detalle de anime y resolución de episodios (adaptada de ani-es).
- `src/store.js`: persistencia local de historial/favoritos.
- `renderer/`: interfaz (HTML/CSS/JS).

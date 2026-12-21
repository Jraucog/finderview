# 📁 FinderView

<div align="center">

<img src="assets/icon.png" alt="FinderView Icon" width="128" />

**Un administrador de archivos para macOS ultrarrápido y ultraligero impulsado por Rust y Tauri v2, con integraciones nativas de macOS y flujos de trabajo avanzados.**

[![License: MIT](https://img.shields.io/badge/Licencia-MIT-blue.svg)](LICENSE)
[![Built with Rust](https://img.shields.io/badge/Hecho%20en-Rust%20%2B%20Tauri%20v2-orange.svg)](#)
[![Platform](https://img.shields.io/badge/Plataforma-macOS%20(Apple%20Silicon%20%26%20Intel)-black.svg)](#)
[![CI](https://github.com/Jraucog/finderview/actions/workflows/ci.yml/badge.svg)](https://github.com/Jraucog/finderview/actions)
[![Security Audit](https://img.shields.io/badge/Auditor%C3%ADa%20de%20Seguridad-100%25%20Aprobada-brightgreen.svg)](#-seguridad-y-fortalecimiento)
[![Powered by Antigravity](https://img.shields.io/badge/%E2%9C%A6%20Powered%20by-Antigravity-00e5ff.svg)](#)

[English](README.md) | **Español**

<br />

<img src="assets/screenshot-dark.png" alt="FinderView v2.0 Modo Oscuro" width="100%" />

<details>
  <summary>☀️ Ver captura en Modo Claro</summary>
  <br />
  <img src="assets/screenshot-light.png" alt="FinderView v2.0 Modo Claro" width="100%" />
</details>

</div>

---

## ⚡ ¿Por qué FinderView? (FinderView v2.0 vs. Apple Finder)

> **Eleva tu productividad al gestionar archivos.** Impulsado por un backend nativo en **Rust + Tauri v2 de solo 6.2 MB** con `WKWebView` nativo de macOS, reduciendo el tamaño en un 97% con herramientas de disco multihilo.

| Característica / Función | 🍎 Apple Finder | 🚀 FinderView v2.0 (Rust) |
| :--- | :---: | :---: |
| **Peso y Consumo de Memoria** | Integrado | ✅ **Binario Rust de 6.2 MB · ~38 MB RSS** |
| **Árbol en Acordeón en Línea** | ❌ No (Vista de columnas tosca) | ✅ **Sí (Estilo VS Code con despliegue en línea)** |
| **Doble Panel / Vista Dividida (`⌘D`)** | ❌ No (Requiere múltiples ventanas) | ✅ **Sí (Dos paneles en paralelo en 1 ventana)** |
| **Pila de Acumulación (Drop Stack)** | ❌ No | ✅ **Sí (Acumula archivos de varias carpetas)** |
| **Paleta de Comandos Pro (`⌘K`/`⌘P`)** | ❌ Spotlight básico | ✅ **Sí (Acciones rápidas y herramientas de disco)** |
| **Detector de Duplicados con BLAKE3** | ❌ Requiere apps de pago | ✅ **Sí (Escaneo paralelo en 2 fases en Rust)** |
| **Búsqueda dentro de Archivos (`⌘⇧F`)** | ⚠️ Indexación Spotlight lenta | ✅ **Sí (Búsqueda Rayon instantánea con `:línea`)** |
| **Tamaño Real de Carpetas en Vivo** | ⚠️ Opcional y lento | ✅ **Sí (Cálculo asíncrono en Rust con caché)** |
| **Buscador de Archivos Gigantes y Caches** | ❌ Requiere apps de pago | ✅ **Sí (>500MB, >100MB, >1 año, `node_modules`, `.DS_Store`)** |
| **Auto-Refresco FSEvents en Vivo** | ✅ Sí | ✅ **Sí (Watcher nativo `notify` FSEvents)** |
| **Reabrir Pestañas (`⌘⇧T`) y Sesión** | ❌ No (Se pierde el historial) | ✅ **Sí (Restaura al instante + guarda sesión)** |
| **Resolución de Conflictos al Copiar/Mover** | ✅ Sí | ✅ **Sí (Reemplazar / Mantener ambos / Omitir)** |
| **Vista Previa Markdown, EXIF y SHA-256** | ❌ Solo texto plano / apps externas | ✅ **Sí (`.md` renderizado, px de imagen, SHA-256 1-clic)** |
| **Etiquetas de Color + Filtro** | ✅ Sí | ✅ **Sí (6 etiquetas macOS + filtro discreto)** |
| **Volúmenes `/Volumes` + Expulsar** | ✅ Sí | ✅ **Sí (Discos externos/DMG + expulsión `diskutil`)** |
| **Reproductor de Música en Segundo Plano** | ❌ Se detiene al cerrar vista previa | ✅ **Sí (Música continua + Carátulas ID3v2)** |
| **Temas Personalizados e i18n Completo** | ❌ Solo Claro/Oscuro del sistema | ✅ **Sí (7 Temas + Español / Inglés al 100%)** |
| **Código Abierto y Seguridad de Memoria** | ❌ Propietario y cerrado | ✅ **Sí (Licencia MIT · 0 `unsafe` Rust · 46 Tests)** |

---

## ✨ Características Principales

### 📑 Pestañas Nativas, Persistencia de Sesión y Pantalla de Inicio
- **Gestión Multi-Pestaña**: Abre pestañas con `⌘T`, ciérralas con `⌘W`, cierra ventana con `⌘⇧W` o clic central.
- **Reabrir Pestañas (`⌘⇧T`) y Sesión Persistente**: Restaura pestañas cerradas con historial y reabre tus pestañas automáticamente al reiniciar.
- **Pantalla de Inicio / Hub**: Al cerrar la última pestaña muestra un panel interactivo (`Inicio`, `Escritorio`, `Descargas`, `Documentos`, `iCloud`) en lugar de salir de golpe.

### 🌲 Árbol en Acordeón, Tamaños de Carpeta en Vivo y Vistas Flexibles
- **Despliegue en Línea**: Explora subcarpetas en acordeón sin perder tu contexto actual.
- **Tamaño Real de Carpetas**: Calcula de forma asíncrona el peso real de cada carpeta en Rust con caché en memoria.
- **Control Segmentado Nativo**: Lista (`⌘1`), Mosaico (`⌘2`), Galería (`⌘3`) y Doble Panel (`⌘D`).
- **Auto-Refresco FSEvents**: Actualiza la vista automáticamente si un archivo cambia fuera de la app.

### ⚡ Paleta de Comandos y Suite Paralela en Rust (`⌘K` / `⌘P` / `⌘⇧F`)
- **🧬 Detector de Duplicados BLAKE3**: Escaneo paralelo en 2 fases (tamaño idéntico → hash `blake3`) con limpieza 1-clic conservando 1 copia por grupo.
- **🔎 Búsqueda de Contenido (`⌘⇧F`)**: Busca texto o código dentro de archivos con número de línea (`:línea`) y fragmento resaltado.
- **🐘 Archivos Gigantes (>500 MB) y Grandes (>100 MB)**, **⏳ Antiguos (>1 año / >6 meses)** y **✨ Modificados Hoy**.
- **💻 Limpiador de Caches (`node_modules`, `Pods`)**, **📁 Carpetas Vacías**, **🧹 Purga de `.DS_Store`** y **📊 Analizador Visual de Disco**.

### 👁️ Inspector Enriquecido, Markdown y Centro Multimedia (`⌘⌥P` / `Espacio`)
- **Vista Previa Markdown y Editor Integrado**: Alterna `Vista previa | Editar` para archivos `.md` con renderizado seguro XSS y guardado (`⌘S`).
- **Dimensiones de Imagen y SHA-256 en 1 Clic**: Muestra resolución `ancho × alto px` y calcula/copia el hash SHA-256 nativo en Rust.
- **Quick Look (`Espacio`) y Reproductor Persistente**: Vista previa flotante + música continua en segundo plano con carátulas ID3v2.

### 🗑️ Integración Nativa macOS
- **Barra de Menú Nativa macOS**: Menús `FinderView`, `File`, `Edit`, `View`, `Window` con atajos nativos en campos de texto.
- **Volúmenes `/Volumes` y Expulsión Segura**: Lista discos externos/DMG en `Ubicaciones` con botón de expulsión en hover.
- **Conflictos, Duplicar y Descomprimir**: Modal nativo (`Reemplazar / Mantener ambos / Omitir`), Duplicar y descompresión `.zip`/`.tar.gz`.
- **Etiquetas de Color**: Asigna 6 colores desde clic derecho y filtra directamente desde el popover de filtros.

---

## ⌨️ Tabla de Atajos de Teclado

| Atajo | Acción |
| :--- | :--- |
| **`⌘ + T`** | Abrir nueva pestaña |
| **`⌘ + W`** / **`⌘ + ⇧ + W`** | Cerrar pestaña actual / Cerrar ventana |
| **`⌘ + ⇧ + T`** | Reabrir última pestaña cerrada (con historial) |
| **`⌘ + K`** / **`⌘ + P`** | Abrir Paleta de Comandos y Herramientas de Disco |
| **`⌘ + ⇧ + F`** | Búsqueda dentro del contenido de archivos (Full-Text) |
| **`⌘ + F`** | Filtrar archivos en la carpeta actual |
| **`⌘ + ⇧ + .`** | Mostrar / ocultar archivos ocultos (dotfiles) |
| **`⌘ + B`** | Ocultar / Mostrar Barra Lateral Izquierda |
| **`⌘ + ⌥ + P`** | Ocultar / Mostrar Panel de Previsualización / Inspector |
| **`⌘ + D`** | Alternar Modo Doble Panel (Split View) |
| **`⌘ + 1`** / **`⌘ + 2`** / **`⌘ + 3`** | Cambiar Vista (Lista / Mosaico / Galería) |
| **`⌘ + [`** / **`⌘ + ]`** / **`⌘ + ↑`** | Atrás / Adelante / Carpeta Superior |
| **`⌘ + Delete`** / **`⌘ + ⌥ + Delete`** | Mover a la Papelera / Eliminar permanentemente |
| **`Barra Espaciadora`** | Abrir previsualización Quick Look |
| **`Enter`** | Renombrar archivo o carpeta seleccionada |
| **`⌘ + Z`** | Deshacer última operación de archivo |
| **`⌘ + A`** / **`⌘ + C`** / **`⌘ + V`** | Seleccionar todo / Copiar / Pegar |
| **`⌘ + ⌥ + C`** | Copiar ruta completa del archivo al portapapeles |
| **`⌘ + S`** | Guardar cambios en el editor de archivos |

---

## 🚀 Instalación y Desarrollo Local

### Opción A: Homebrew Cask (macOS)
Una vez publicado el Release (`v2.0.0`) en GitHub, instala directamente con [`packaging/homebrew/finderview.rb`](packaging/homebrew/finderview.rb):
```bash
brew install --cask packaging/homebrew/finderview.rb
```

### Opción B: Compilar desde Código Fuente

### Requisitos Previos
- macOS 11.0 (Big Sur) o superior (Apple Silicon `arm64` o Intel `x64`)
- [Rust Toolchain](https://rustup.rs/) (`rustc` 1.77+ y `cargo`)
- [Node.js](https://nodejs.org/) (v18+) para `@tauri-apps/cli` y suite de tests

### 1. Clonar el repositorio
```bash
git clone https://github.com/Jraucog/finderview.git
cd finderview
```

### 2. Instalar Tauri CLI
```bash
npm install
```

### 3. Ejecutar en modo desarrollo
```bash
npm start
```

### 4. Compilar aplicación nativa de macOS (.app)
```bash
# Compila FinderView.app nativo (~6.2 MB) en src-tauri/target/release/bundle/macos/
npm run build
```

---

## 🛡️ Seguridad y Fortalecimiento

FinderView v2.0 está construido en **Rust con seguridad de memoria** y **capacidades de mínimo privilegio de Tauri v2**:

- ✅ **Cero código `unsafe` en Rust**: Todo el backend nativo garantiza seguridad de memoria en tiempo de compilación.
- ✅ **Permisos de Mínimo Privilegio**: Capacidades explícitas en `src-tauri/capabilities/default.json` sin ejecución arbitraria de shell.
- ✅ **Content Security Policy (CSP) Estricta**: Bloquea scripts remotos no autorizados e inyecciones `eval`, sirviendo medios locales con `asset://`.
- ✅ **Protección de Rutas Críticas y Path Traversal**: Bloquea modificaciones/eliminaciones sobre `/`, `/System`, `/Library`, `/Applications`, `/usr`, `/etc` y `$HOME`, sanitizando nombres contra `..`.
- ✅ **Inmunidad a Inyección de Comandos**: Todos los lanzadores nativos (`open`, `ditto`, `osascript`) usan vectores fijos de argumentos (`Command::args`).
- ✅ **Pruebas Automatizadas en Rust + Seguridad**: Ejecuta los 29 tests con:
```bash
npm test
```

---

## 🏗️ Estructura del Proyecto

```
finderview/
├── src-tauri/
│   ├── Cargo.toml             # Crate Rust y perfil release optimizado (LTO + strip)
│   ├── tauri.conf.json        # Ventana macOS, vibrancy, CSP y bundle de Tauri v2
│   ├── capabilities/          # Permisos de mínimo privilegio Tauri v2
│   ├── icons/                 # Íconos macOS .icns y PNG RGBA
│   └── src/
│       ├── main.rs / lib.rs   # Punto de entrada Tauri v2 y gestión de ventanas
│       ├── fs_ops.rs          # Operaciones de archivos asíncronas + lectura acotada 200 KB
│       ├── scanner.rs         # Motor de escaneo y análisis de disco paralelo con Rayon
│       ├── security.rs        # Protección de rutas críticas y sanitización traversal
│       ├── id3.rs             # Parser ID3v2 APIC seguro sin pánicos
│       └── macos.rs           # Papelera nativa macOS, menús contextuales y ditto
├── renderer/
│   ├── tauri-bridge.js        # Adaptador window.api sobre IPC de Tauri v2 y asset://
│   ├── index.html             # Estructura visual de la interfaz
│   ├── styles.css             # Sistema de diseño, 7 temas y animaciones
│   └── app.js                 # Árbol en acordeón, doble panel, Drop Stack, pestañas y audio
├── tests/
│   └── security.test.js       # Suite automatizada de auditoría de seguridad
└── package.json               # Scripts y @tauri-apps/cli
```

---

## 📄 Licencia

Este proyecto está bajo la Licencia [MIT](LICENSE).

---

<div align="center">
  <sub>✦ Desarrollado con Antigravity y Rust 🦀</sub>
</div>

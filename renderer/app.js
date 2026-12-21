/* ═══════════════════════════════════════════════════════════════════════════
   FinderView — app.js  (2026 — VS Code tree + column resize + inline editor)
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── Column definitions ──────────────────────────────────────────────────────── */
function escapeHTML(str) { return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
const COL_DEFS = [
  { id:'name',      label:'Nombre',     required:true,  cssVar:'--col-w-name',      sort: e => e.name.toLowerCase() },
  { id:'mtime',     label:'Modificado', required:false, cssVar:'--col-w-mtime',     sort: e => typeof e.mtime === 'number' ? e.mtime : (e.mtime ? Date.parse(e.mtime) || 0 : 0) },
  { id:'size',      label:'Tamaño',     required:false, cssVar:'--col-w-size',      sort: e => e.isDir ? (_folderSizeCache.has(e.fullPath) ? _folderSizeCache.get(e.fullPath) : -1) : (e.size ?? 0) },
  { id:'type',      label:'Tipo',       required:false, cssVar:'--col-w-type',      sort: e => fileTypeLabel(e.name,e.isDir).toLowerCase() },
  { id:'birthtime', label:'Creado',     required:false, cssVar:'--col-w-birthtime', sort: e => typeof e.birthtime === 'number' ? e.birthtime : (e.birthtime ? Date.parse(e.birthtime) || 0 : 0) },
  { id:'ext',       label:'Extensión',  required:false, cssVar:'--col-w-ext',       sort: e => e.isDir ? '' : getExt(e.name).toLowerCase() },
];

/* ── App state ───────────────────────────────────────────────────────────────── */
const state = {
  currentPath:   null,
  treeItems:     [],   // flat visible tree: [{entry, level, expanded, childrenLoaded, children}]
  entries:       [],   // raw entries of currentPath (level 0)
  selectedFile:  null,
  selectedItems: new Set(),
  focusedIdx:    -1,
  theme:        'default',
  lang:         'es', // 'es' | 'en'
  viewMode:     'list',
  sort:          { col:'name', dir:'asc' },
  visibleCols:   ['name','mtime','size'],
  colWidths:     {},   // colId → px (overrides CSS default)
  showHidden:    false,
  compactMode:   false,
  compactSidebar:false,
  sidebarVisible:true,
  showRecents:   false,
  showFrequents: false,
  smartFilter:   null,
  tagFilter:     null,
  searchQuery:   '',
  homeDirs:      {},
  icloudPath:    null,
  favorites:     [],
  fileTags:      {},
  dragSrcEl:     null,
  renaming:      false,
  editorEntry:   null,  // currently open file in editor
  editorModified:false,
  editorSaveFn:  null,
};

/* ── Multilingual i18n Dictionary ───────────────────────────────────────────── */
const I18N = {
  es: {
    settings: 'Configuración',
    view: 'Vista',
    language: 'Idioma',
    spanish: 'Español (ES)',
    english: 'English (US)',
    themes: 'Temas',
    columns: 'Columnas',
    sort: 'Ordenar',
    shortcuts: 'Atajos',
    favorites: 'Favoritos',
    locations: 'Ubicaciones',
    recents: 'Recientes',
    frequents: 'Más Frecuentes',
    home: 'Inicio',
    homeFull: 'Inicio (Home)',
    trash: 'Papelera',
    icloud: 'iCloud Drive',
    desktop: 'Escritorio',
    downloads: 'Descargas',
    documents: 'Documentos',
    pictures: 'Imágenes',
    music: 'Música',
    movies: 'Películas',
    applications: 'Aplicaciones',
    expandAll: 'Expandir todo',
    collapseAll: 'Compactar todo',
    addFolder: 'Agregar carpeta',
    favEmptyHint: 'Haz clic en + para agregar',
    clearRecents: 'Borrar recientes',
    clearFrequents: 'Borrar frecuentes',
    moreItems: 'más',
    eject: 'Expulsar',
    col_name: 'Nombre',
    col_mtime: 'Modificado',
    col_size: 'Tamaño',
    col_type: 'Tipo',
    col_birthtime: 'Creado',
    col_ext: 'Extensión',
    kindFolder: 'Carpeta',
    kindFile: 'Archivo',
    kindApp: 'Aplicación',
    kindDiskImage: 'Imagen de disco',
    kindText: 'Texto',
    // Settings toggles & labels
    setListViewTitle: 'Vista de lista',
    setListViewSub: 'Vista predeterminada al abrir carpetas',
    setCompactFilesTitle: 'Vista compacta de archivos',
    setCompactFilesSub: 'Mayor densidad de información en archivos',
    setCompactSidebarTitle: 'Compactar barra lateral',
    setCompactSidebarSub: 'Menor espaciado y tamaño en la barra lateral izquierda',
    setShowRecentsTitle: 'Mostrar Recientes en barra lateral',
    setShowRecentsSub: 'Muestra las últimas 5 carpetas visitadas en la barra lateral',
    setShowFrequentsTitle: 'Mostrar Más Frecuentes en barra lateral',
    setShowFrequentsSub: 'Muestra las 5 carpetas más frecuentadas en la barra lateral',
    setShowHiddenTitle: 'Mostrar archivos ocultos',
    setShowHiddenSub: 'Archivos que comienzan con "." (⌘⇧.)',
    presetMinimal: 'Mínimo',
    presetMinimalSub: 'Solo nombre',
    presetStandard: 'Estándar',
    presetStandardSub: 'Nombre, fecha, tamaño',
    presetFull: 'Completo',
    presetFullSub: 'Todas las columnas',
    sortColumn: 'Columna',
    sortDirection: 'Dirección',
    themeDark: 'Oscuro',
    themeNavy: 'Azul marino',
    themePinkDark: 'Pink oscuro',
    themePinkLight: 'Pink claro',
    themeLight: 'Full blanca',
    // Shortcuts help
    scNavigate: 'Navegar',
    scExpand: 'Expandir carpeta',
    scCollapse: 'Contraer / Subir',
    scQuickLook: 'Vista previa (Quick Look)',
    scRename: 'Renombrar',
    scSave: 'Guardar archivo',
    scSearch: 'Buscar',
    scOpenExt: 'Abrir externamente',
    scToggleHidden: 'Mostrar / Ocultar archivos ocultos',
    scDblClick: 'Navegar / Abrir app',
    scSpaceKey: 'Espacio',
    scDblClickKey: 'Doble clic',
    // Toolbar & filters
    tipNewTab: 'Nueva pestaña (⌘T)',
    tipCloseTab: 'Cerrar pestaña (⌘W)',
    tipSidebar: 'Ocultar/Mostrar Barra Lateral (⌘B)',
    tipBack: 'Atrás (⌘[)',
    tipForward: 'Adelante (⌘])',
    tipUp: 'Carpeta Superior (⌘↑)',
    tipViewList: 'Vista lista (⌘1)',
    tipViewGrid: 'Vista íconos (⌘2)',
    tipViewGallery: 'Vista galería (⌘3)',
    tipSplit: 'Modo Doble Panel (⌘D)',
    tipPreview: 'Previsualización (⌘⌥P)',
    tipFilter: 'Filtrar archivos y etiquetas',
    tipCmdPalette: 'Paleta de Comandos y Herramientas de Disco (⌘K)',
    tipSearch: 'Buscar (⌘F)',
    searchPlaceholder: 'Buscar…',
    filterImages: 'Imágenes',
    filterAudio: 'Audio',
    filterVideo: 'Video',
    filterDocs: 'Documentos',
    filterTags: 'Etiquetas',
    tag_red: 'Rojo',
    tag_orange: 'Naranja',
    tag_yellow: 'Amarillo',
    tag_green: 'Verde',
    tag_blue: 'Azul',
    tag_purple: 'Morado',
    // Context & sidebar menu
    ctxTagLabel: 'Etiqueta:',
    ctxOpenNewTab: 'Abrir en nueva pestaña',
    ctxOpenNewWin: 'Abrir en nueva ventana',
    ctxRename: 'Renombrar',
    ctxPromptRename: 'Nuevo nombre:',
    ctxRemoveFav: 'Eliminar de Favoritos',
    // Command Palette
    cmdPlaceholder: 'Escribe para buscar archivos, carpetas o comandos...',
    cmdEscHint: 'ESC para cerrar',
    cmdNoResults: 'No se encontraron resultados',
    badgeDisk: 'Disco',
    badgeAction: 'Acción',
    badgeFolder: 'Carpeta',
    badgeFile: 'Archivo',
    newFolder: 'Nueva Carpeta',
    newFolderSub: 'Crear una carpeta en la ruta actual',
    newFile: 'Nuevo Archivo (.txt)',
    newFileSub: 'Crear un archivo de texto',
    openTerminal: 'Abrir en Terminal',
    openTerminalSub: 'Lanzar Terminal en la carpeta actual',
    openEditor: 'Abrir en VS Code',
    openEditorSub: 'Abrir proyecto en Visual Studio Code',
    copyPath: 'Copiar Ruta Actual',
    splitView: 'Modo Doble Panel (Split View)',
    splitViewSub: 'Alternar vista dividida (⌘D)',
    listView: 'Vista Lista',
    listViewSub: 'Vista detallada con columnas (⌘1)',
    gridView: 'Vista Íconos (Grid)',
    gridViewSub: 'Vista mosaico de íconos (⌘2)',
    galleryView: 'Vista Galería',
    galleryViewSub: 'Vista multimedia / carrusel (⌘3)',
    reopenTab: 'Reabrir Pestaña Cerrada',
    reopenTabSub: 'Restaurar la última pestaña cerrada (⇧⌘T)',
    sidebarToggle: 'Ocultar / Mostrar Barra Lateral',
    sidebarToggleSub: 'Alternar panel izquierdo (⌘B)',
    previewToggle: 'Ocultar / Mostrar Previsualización',
    previewToggleSub: 'Alternar panel derecho (⌘⌥P)',
    toggleHiddenCmd: 'Mostrar / Ocultar Archivos Ocultos',
    toggleHiddenCmdSub: 'Alternar archivos que comienzan con "." (⌘⇧.)',
    diskAnalyzer: 'Analizador de Espacio en Disco',
    diskAnalyzerSub: 'Desglose visual de espacio por tipo (Imágenes, Videos, Docs...)',
    giantFiles: 'Buscar Archivos Gigantes (> 500 MB)',
    giantFilesSub: 'Escanear archivos muy pesados para liberar espacio',
    largeFiles: 'Buscar Archivos Grandes (> 100 MB)',
    largeFilesSub: 'Escanear archivos mayores a 100 MB en la carpeta actual',
    oldFiles1Y: 'Buscar Archivos Antiguos (> 1 Año)',
    oldFiles1YSub: 'Archivos no modificados en los últimos 365 días',
    oldFiles6M: 'Buscar Archivos Antiguos (> 6 Meses)',
    oldFiles6MSub: 'Archivos sin modificar en más de 180 días',
    modifiedToday: 'Buscar Archivos Modificados Hoy',
    modifiedTodaySub: 'Archivos creados o modificados en las últimas 24 horas',
    screenshots: 'Buscar Capturas de Pantalla',
    screenshotsSub: 'Encontrar capturas y screenshots en el directorio',
    emptyFolders: 'Buscar Carpetas Vacías',
    emptyFoldersSub: 'Detectar carpetas sin contenido para purgar',
    devCaches: 'Buscar Caches y node_modules',
    devCachesSub: 'Detectar directorios de dependencias y caches pesadas',
    cleanDsStore: 'Limpiar Archivos .DS_Store Ocultos',
    cleanDsStoreSub: 'Eliminar archivos .DS_Store de la carpeta actual recursivamente',
    // Welcome Hub & Empty States
    welcomeTitle: 'Selecciona una carpeta para comenzar',
    welcomeSub: 'Elige un acceso rápido a continuación o haz clic en cualquier carpeta de la barra lateral izquierda.',
    browse: 'Examinar...',
    noActiveTab: 'Sin pestaña activa',
    emptyFolder: 'Esta carpeta está vacía.',
    noAccessOrEmpty: 'Sin acceso o carpeta vacía.',
    noResultsFor: 'Sin resultados para',
    noTagMatches: 'Sin elementos con esta etiqueta.',
    trashMac: 'Papelera de macOS',
    trashDesc: 'Los elementos enviados a la papelera están protegidos por el sistema de seguridad de macOS.',
    trashTip: 'Tip: Puedes arrastrar archivos a la barra lateral o presionar ⌘ + Delete para enviarlos aquí.',
    confirmEmptyTrash: '¿Estás seguro de que deseas vaciar la Papelera de macOS?',
    confirmPermDeleteOne: '¿Eliminar permanentemente este elemento?',
    confirmPermDeleteMulti: '¿Eliminar permanentemente {n} elementos?',
    confirmCleanDsStore: '¿Limpiar archivos .DS_Store recursivamente en "{path}"?',
    openInFinder: 'Abrir en Finder',
    emptyTrash: 'Vaciar Papelera',
    newTabShort: 'Nueva pestaña',
    diskToolsShort: 'Herramientas',
    // Disk Analyzer
    diskLoading: 'Analizando uso de espacio...',
    diskError: 'No se pudo analizar esta carpeta.',
    diskUsedSpace: 'Espacio Ocupado',
    diskFiles: 'archivos',
    diskSubfolders: 'subcarpetas',
    close: 'Cerrar',
    scanningDisk: 'Analizando disco...',
    // Preview / Drop Stack / Status / QL
    previewPlaceholder: 'Selecciona un elemento para ver su información',
    qlCloseHint: 'Espacio · Esc para cerrar',
    dsMoveHere: '📥 Mover aquí',
    dsCopyHere: '📋 Copiar aquí',
    dsDropHint: 'Arrastra archivos aquí para apilarlos',
    statusItems: 'elementos',
    statusItem: 'elemento',
    statusSelected: 'seleccionados',
    statusFiltered: '(filtrado)',
    statusHint: 'Espacio: vista previa · Enter: renombrar · ⌘S: guardar',
    save: 'Guardar',
    loading: 'Cargando…',
    // Conflict Modal
    conflictTitleSingle: 'Ya existe un elemento con el mismo nombre',
    conflictTitleMulti: 'Ya existen {n} elementos con el mismo nombre',
    conflictDescSingle: 'El elemento ya existe en "{dest}". Elige cómo deseas continuar.',
    conflictDescMulti: 'Estos elementos ya existen en "{dest}". Elige cómo resolver los conflictos.',
    conflictReplace: 'Reemplazar',
    conflictKeepBoth: 'Mantener ambos',
    conflictSkip: 'Omitir',
    conflictCancel: 'Cancelar',
    // Toasts
    errorPrefix: 'Error',
    toastPathCopied: 'Ruta copiada al portapapeles',
    toastHiddenShown: 'Archivos ocultos visibles',
    toastHiddenHidden: 'Archivos ocultos ocultados',
    toastCopiedCount: 'Copiado(s): {n} elemento(s)',
    toastMovedCount: 'Movido(s): {n} elemento(s)',
    toastSkipped: 'Operación omitida sin sobrescribir',
    toastClipCopied: '{n} elemento(s) copiado(s)',
    toastClipCut: '{n} elemento(s) cortado(s)',
    toastDuplicated: 'Duplicado(s): {n} elemento(s)',
    toastExtracting: 'Extrayendo archivo…',
    toastExtracted: 'Archivo extraído correctamente',
    toastCompressed: 'Archivo comprimido (.zip) creado',
    toastTrashed: 'Enviado a la Papelera ({n})',
    toastTrashEmptied: 'Papelera vaciada correctamente',
    toastEjected: '"{name}" expulsado correctamente',
    toastEjectError: 'No se pudo expulsar',
    toastDsStoreCleaned: 'Limpieza completada: {n} archivo(s) .DS_Store eliminados',
    toastDsStoreNone: 'No se encontraron archivos .DS_Store',
    toastUndoDone: 'Última acción deshecha',
    toastUndoEmpty: 'Nada que deshacer',
    toastSaved: 'Archivo guardado',
    toastAlreadyInFolder: 'Los archivos ya se encuentran en la carpeta actual',
    toastTagApplied: 'Etiqueta {tag} aplicada',
    toastTagCleared: 'Etiqueta eliminada',
    toastRenamed: 'Renombrado correctamente',
    // Duplicate File Finder (BLAKE3)
    findDuplicates: 'Buscar Archivos Duplicados (BLAKE3)',
    findDuplicatesSub: 'Detectar archivos idénticos por hash criptográfico BLAKE3 y recuperar espacio',
    dupScanning: 'Buscando archivos duplicados con BLAKE3…',
    dupEmptyTitle: 'No se encontraron archivos duplicados',
    dupEmptySub: 'Se escanearon {n} archivos en esta carpeta. Todo está limpio.',
    dupError: 'No se pudo completar la búsqueda de duplicados.',
    dupWastedSpace: 'Espacio recuperable',
    dupGroups: 'Grupos duplicados',
    dupScannedFiles: 'Archivos escaneados',
    dupCopies: '{n} copias',
    dupKeep: 'Conservar',
    dupTrashBtn: 'Papelera',
    dupCleanAll: 'Limpiar duplicados (conservar 1 por grupo)',
    dupConfirmCleanAll: '¿Mover {n} archivo(s) duplicado(s) a la Papelera? Se conservará 1 copia de cada grupo.',
    dupRescan: 'Reescanear',
    dupCleanedToast: '{n} archivo(s) duplicado(s) enviados a la Papelera',
    dupNoFolder: 'Abre una carpeta antes de buscar duplicados.',
    // Full-Text Content Search (⌘⇧F)
    contentSearch: 'Buscar dentro de archivos (Contenido)',
    contentSearchSub: 'Búsqueda rápida de texto completo en archivos de código y documentos (⌘⇧F)',
    scContentSearch: 'Buscar dentro de archivos',
    csPlaceholder: 'Buscar texto dentro de archivos…',
    csEmptyPrompt: 'Escribe al menos 2 caracteres para buscar contenido en esta carpeta.',
    csSearching: 'Buscando contenido…',
    csNoMatches: 'Sin coincidencias de contenido para "{q}"',
    csMatchesSummary: '{matches} coincidencias en {files} archivo(s)',
    csError: 'No se pudo buscar contenido en esta carpeta.',
    csKbdHint: '↑↓ navegar · Enter abrir · ESC cerrar',
    // Markdown Preview & Inspector Enrichment
    mdPreview: 'Vista previa',
    mdEdit: 'Editar',
    edHintSave: 'guardar',
    edHintUndo: 'deshacer',
    edHintTab: 'Tab para indentar',
    propInfo: 'Información',
    propType: 'Tipo',
    propSize: 'Tamaño',
    propDimensions: 'Dimensiones',
    propExt: 'Extensión',
    propModified: 'Modificado',
    propCreated: 'Creado',
    propPath: 'Ruta',
    shaCalculate: 'Calcular',
    shaCalculating: 'Calculando…',
    shaCopyHint: 'Haz clic para copiar el SHA-256 completo',
    toastShaCopied: 'SHA-256 copiado',
    shaError: 'No se pudo calcular SHA-256',
  },
  en: {
    settings: 'Settings',
    view: 'View',
    language: 'Language',
    spanish: 'Español (ES)',
    english: 'English (US)',
    themes: 'Themes',
    columns: 'Columns',
    sort: 'Sort',
    shortcuts: 'Shortcuts',
    favorites: 'Favorites',
    locations: 'Locations',
    recents: 'Recents',
    frequents: 'Most Frequent',
    home: 'Home',
    homeFull: 'Home',
    trash: 'Trash',
    icloud: 'iCloud Drive',
    desktop: 'Desktop',
    downloads: 'Downloads',
    documents: 'Documents',
    pictures: 'Pictures',
    music: 'Music',
    movies: 'Movies',
    applications: 'Applications',
    expandAll: 'Expand all',
    collapseAll: 'Collapse all',
    addFolder: 'Add folder',
    favEmptyHint: 'Click + to add a folder',
    clearRecents: 'Clear recents',
    clearFrequents: 'Clear most frequent',
    moreItems: 'more',
    eject: 'Eject',
    col_name: 'Name',
    col_mtime: 'Date Modified',
    col_size: 'Size',
    col_type: 'Kind',
    col_birthtime: 'Date Created',
    col_ext: 'Extension',
    kindFolder: 'Folder',
    kindFile: 'File',
    kindApp: 'Application',
    kindDiskImage: 'Disk Image',
    kindText: 'Text',
    // Settings toggles & labels
    setListViewTitle: 'List view',
    setListViewSub: 'Default view when opening folders',
    setCompactFilesTitle: 'Compact file rows',
    setCompactFilesSub: 'Higher information density in file lists',
    setCompactSidebarTitle: 'Compact sidebar',
    setCompactSidebarSub: 'Tighter spacing in the left sidebar',
    setShowRecentsTitle: 'Show Recents in sidebar',
    setShowRecentsSub: 'Shows the last 5 visited folders in the sidebar',
    setShowFrequentsTitle: 'Show Most Frequent in sidebar',
    setShowFrequentsSub: 'Shows your 5 most visited folders in the sidebar',
    setShowHiddenTitle: 'Show hidden files',
    setShowHiddenSub: 'Files starting with "." (⌘⇧.)',
    presetMinimal: 'Minimal',
    presetMinimalSub: 'Name only',
    presetStandard: 'Standard',
    presetStandardSub: 'Name, modified, size',
    presetFull: 'Full',
    presetFullSub: 'All columns',
    sortColumn: 'Column',
    sortDirection: 'Order',
    themeDark: 'Dark',
    themeNavy: 'Navy',
    themePinkDark: 'Dark Pink',
    themePinkLight: 'Light Pink',
    themeLight: 'Light',
    // Shortcuts help
    scNavigate: 'Navigate',
    scExpand: 'Expand folder',
    scCollapse: 'Collapse / Go up',
    scQuickLook: 'Quick Look preview',
    scRename: 'Rename',
    scSave: 'Save file',
    scSearch: 'Search',
    scOpenExt: 'Open externally',
    scToggleHidden: 'Toggle hidden files',
    scDblClick: 'Open folder / launch app',
    scSpaceKey: 'Space',
    scDblClickKey: 'Double-click',
    // Toolbar & filters
    tipNewTab: 'New tab (⌘T)',
    tipCloseTab: 'Close tab (⌘W)',
    tipSidebar: 'Toggle Sidebar (⌘B)',
    tipBack: 'Back (⌘[)',
    tipForward: 'Forward (⌘])',
    tipUp: 'Enclosing Folder (⌘↑)',
    tipViewList: 'List view (⌘1)',
    tipViewGrid: 'Icon grid view (⌘2)',
    tipViewGallery: 'Gallery view (⌘3)',
    tipSplit: 'Dual Pane Mode (⌘D)',
    tipPreview: 'Preview Panel (⌘⌥P)',
    tipFilter: 'Filter by type or color tag',
    tipCmdPalette: 'Command Palette & Disk Tools (⌘K)',
    tipSearch: 'Search (⌘F)',
    searchPlaceholder: 'Search…',
    filterImages: 'Images',
    filterAudio: 'Audio',
    filterVideo: 'Video',
    filterDocs: 'Documents',
    filterTags: 'Tags',
    tag_red: 'Red',
    tag_orange: 'Orange',
    tag_yellow: 'Yellow',
    tag_green: 'Green',
    tag_blue: 'Blue',
    tag_purple: 'Purple',
    // Context & sidebar menu
    ctxTagLabel: 'Tag:',
    ctxOpenNewTab: 'Open in new tab',
    ctxOpenNewWin: 'Open in new window',
    ctxRename: 'Rename',
    ctxPromptRename: 'New name:',
    ctxRemoveFav: 'Remove from Favorites',
    // Command Palette
    cmdPlaceholder: 'Type to search files, folders, or commands...',
    cmdEscHint: 'ESC to close',
    cmdNoResults: 'No results found',
    badgeDisk: 'Disk',
    badgeAction: 'Action',
    badgeFolder: 'Folder',
    badgeFile: 'File',
    newFolder: 'New Folder',
    newFolderSub: 'Create a folder in the current directory',
    newFile: 'New File (.txt)',
    newFileSub: 'Create a plain text file',
    openTerminal: 'Open in Terminal',
    openTerminalSub: 'Launch Terminal in the current folder',
    openEditor: 'Open in VS Code',
    openEditorSub: 'Open project in Visual Studio Code',
    copyPath: 'Copy Current Path',
    splitView: 'Dual Pane Mode (Split View)',
    splitViewSub: 'Toggle split view (⌘D)',
    listView: 'List View',
    listViewSub: 'Detailed column view (⌘1)',
    gridView: 'Icon Grid View',
    gridViewSub: 'Icon grid layout (⌘2)',
    galleryView: 'Gallery View',
    galleryViewSub: 'Media gallery / carousel (⌘3)',
    reopenTab: 'Reopen Closed Tab',
    reopenTabSub: 'Restore the last closed tab (⇧⌘T)',
    sidebarToggle: 'Hide / Show Sidebar',
    sidebarToggleSub: 'Toggle left panel (⌘B)',
    previewToggle: 'Hide / Show Preview Panel',
    previewToggleSub: 'Toggle right panel (⌘⌥P)',
    toggleHiddenCmd: 'Show / Hide Hidden Files',
    toggleHiddenCmdSub: 'Toggle dotfiles starting with "." (⌘⇧.)',
    diskAnalyzer: 'Disk Space Analyzer',
    diskAnalyzerSub: 'Visual breakdown by type (Images, Videos, Docs...)',
    giantFiles: 'Find Giant Files (> 500 MB)',
    giantFilesSub: 'Scan very large files to reclaim space',
    largeFiles: 'Find Large Files (> 100 MB)',
    largeFilesSub: 'Scan files larger than 100 MB in current folder',
    oldFiles1Y: 'Find Old Files (> 1 Year)',
    oldFiles1YSub: 'Files unmodified in the last 365 days',
    oldFiles6M: 'Find Old Files (> 6 Months)',
    oldFiles6MSub: 'Files unmodified for over 180 days',
    modifiedToday: 'Find Files Modified Today',
    modifiedTodaySub: 'Files created or modified in the last 24 hours',
    screenshots: 'Find Screenshots',
    screenshotsSub: 'Locate screenshots in this directory',
    emptyFolders: 'Find Empty Folders',
    emptyFoldersSub: 'Detect empty folders to clean up',
    devCaches: 'Find Caches and node_modules',
    devCachesSub: 'Detect heavy build caches and dependency folders',
    cleanDsStore: 'Clean Hidden .DS_Store Files',
    cleanDsStoreSub: 'Recursively remove .DS_Store files in current folder',
    // Welcome Hub & Empty States
    welcomeTitle: 'Select a folder to get started',
    welcomeSub: 'Choose a quick shortcut below or click any folder in the left sidebar.',
    browse: 'Browse...',
    noActiveTab: 'No active tab',
    emptyFolder: 'This folder is empty.',
    noAccessOrEmpty: 'No access or empty folder.',
    noResultsFor: 'No results for',
    noTagMatches: 'No items match this tag.',
    trashMac: 'macOS Trash',
    trashDesc: 'Items moved to Trash are protected by macOS system permissions.',
    trashTip: 'Tip: Drag files to the sidebar or press ⌘ + Delete to move them to Trash.',
    confirmEmptyTrash: 'Are you sure you want to empty the macOS Trash?',
    confirmPermDeleteOne: 'Permanently delete this item?',
    confirmPermDeleteMulti: 'Permanently delete {n} items?',
    confirmCleanDsStore: 'Recursively clean .DS_Store files inside "{path}"?',
    openInFinder: 'Open in Finder',
    emptyTrash: 'Empty Trash',
    newTabShort: 'New tab',
    diskToolsShort: 'Disk tools',
    // Disk Analyzer
    diskLoading: 'Analyzing disk usage...',
    diskError: 'Could not analyze this folder.',
    diskUsedSpace: 'Used Space',
    diskFiles: 'files',
    diskSubfolders: 'subfolders',
    close: 'Close',
    scanningDisk: 'Scanning disk...',
    // Preview / Drop Stack / Status / QL
    previewPlaceholder: 'Select an item to view its details',
    qlCloseHint: 'Space · Esc to close',
    dsMoveHere: '📥 Move here',
    dsCopyHere: '📋 Copy here',
    dsDropHint: 'Drop files here to stack them',
    statusItems: 'items',
    statusItem: 'item',
    statusSelected: 'selected',
    statusFiltered: '(filtered)',
    statusHint: 'Space: preview · Enter: rename · ⌘S: save',
    save: 'Save',
    loading: 'Loading…',
    // Conflict Modal
    conflictTitleSingle: 'An item with the same name already exists',
    conflictTitleMulti: '{n} items with the same name already exist',
    conflictDescSingle: 'This item already exists in "{dest}". Choose how you would like to proceed.',
    conflictDescMulti: 'These items already exist in "{dest}". Choose how to resolve the conflicts.',
    conflictReplace: 'Replace',
    conflictKeepBoth: 'Keep Both',
    conflictSkip: 'Skip',
    conflictCancel: 'Cancel',
    // Toasts
    errorPrefix: 'Error',
    toastPathCopied: 'Path copied to clipboard',
    toastHiddenShown: 'Hidden files shown',
    toastHiddenHidden: 'Hidden files hidden',
    toastCopiedCount: 'Copied {n} item(s)',
    toastMovedCount: 'Moved {n} item(s)',
    toastSkipped: 'Skipped existing item(s)',
    toastClipCopied: 'Copied {n} item(s)',
    toastClipCut: 'Cut {n} item(s)',
    toastDuplicated: 'Duplicated {n} item(s)',
    toastExtracting: 'Extracting archive…',
    toastExtracted: 'Archive extracted',
    toastCompressed: 'Compressed archive (.zip) created',
    toastTrashed: 'Moved to Trash ({n})',
    toastTrashEmptied: 'Trash emptied successfully',
    toastEjected: '"{name}" ejected',
    toastEjectError: 'Could not eject',
    toastDsStoreCleaned: 'Cleaned {n} .DS_Store file(s)',
    toastDsStoreNone: 'No .DS_Store files found',
    toastUndoDone: 'Undid last action',
    toastUndoEmpty: 'Nothing to undo',
    toastSaved: 'File saved',
    toastAlreadyInFolder: 'Files are already in the current folder',
    toastTagApplied: '{tag} tag applied',
    toastTagCleared: 'Tag removed',
    toastRenamed: 'Renamed successfully',
    // Duplicate File Finder (BLAKE3)
    findDuplicates: 'Find Duplicate Files (BLAKE3)',
    findDuplicatesSub: 'Detect identical files via BLAKE3 cryptographic hashing and reclaim space',
    dupScanning: 'Scanning for duplicate files with BLAKE3…',
    dupEmptyTitle: 'No duplicate files found',
    dupEmptySub: 'Scanned {n} files in this folder. Everything is clean.',
    dupError: 'Could not complete duplicate file scan.',
    dupWastedSpace: 'Reclaimable space',
    dupGroups: 'Duplicate groups',
    dupScannedFiles: 'Scanned files',
    dupCopies: '{n} copies',
    dupKeep: 'Keep',
    dupTrashBtn: 'Trash',
    dupCleanAll: 'Clean Duplicates (keep 1 per group)',
    dupConfirmCleanAll: 'Move {n} duplicate file(s) to Trash? 1 copy from each group will be kept.',
    dupRescan: 'Rescan',
    dupCleanedToast: 'Moved {n} duplicate file(s) to Trash',
    dupNoFolder: 'Open a folder before scanning for duplicates.',
    // Full-Text Content Search (⌘⇧F)
    contentSearch: 'Search Inside Files (Full-Text)',
    contentSearchSub: 'Fast full-text search inside code and document files (⌘⇧F)',
    scContentSearch: 'Search inside files',
    csPlaceholder: 'Search text inside files…',
    csEmptyPrompt: 'Type at least 2 characters to search file contents in this folder.',
    csSearching: 'Searching file contents…',
    csNoMatches: 'No content matches for "{q}"',
    csMatchesSummary: '{matches} matches across {files} file(s)',
    csError: 'Could not search file contents in this folder.',
    csKbdHint: '↑↓ navigate · Enter open · ESC close',
    // Markdown Preview & Inspector Enrichment
    mdPreview: 'Preview',
    mdEdit: 'Edit',
    edHintSave: 'save',
    edHintUndo: 'undo',
    edHintTab: 'Tab to indent',
    propInfo: 'Information',
    propType: 'Kind',
    propSize: 'Size',
    propDimensions: 'Dimensions',
    propExt: 'Extension',
    propModified: 'Modified',
    propCreated: 'Created',
    propPath: 'Path',
    shaCalculate: 'Calculate',
    shaCalculating: 'Calculating…',
    shaCopyHint: 'Click to copy full SHA-256 hash',
    toastShaCopied: 'SHA-256 copied',
    shaError: 'Could not calculate SHA-256',
  }
};

function t(key) {
  const lang = state.lang || 'es';
  return I18N[lang]?.[key] || I18N['es']?.[key] || key;
}

function tf(key, vars = {}) {
  let s = t(key);
  Object.entries(vars).forEach(([k, v]) => {
    s = s.replaceAll(`{${k}}`, String(v));
  });
  return s;
}

/* ── Apply i18n to static DOM elements ──────────────────────────────────────── */
function applyI18nStaticDOM() {
  document.documentElement.lang = state.lang || 'es';
  const setText = (sel, val) => { const el = document.querySelector(sel); if (el) el.textContent = val; };
  const setAttr = (sel, attr, val) => { const el = document.querySelector(sel); if (el) el.setAttribute(attr, val); };

  setText('#btn-settings span', t('settings'));
  setAttr('#btn-settings', 'title', t('settings'));
  setAttr('#btn-settings', 'aria-label', t('settings'));
  setText('#settings-title', t('settings'));
  setAttr('#settings-panel', 'aria-label', t('settings'));

  setAttr('#btn-new-tab', 'title', t('tipNewTab'));
  setAttr('#btn-new-tab', 'aria-label', t('newTabShort'));
  setAttr('#btn-toggle-sidebar', 'title', t('tipSidebar'));
  setAttr('#btn-hist-back', 'title', t('tipBack'));
  setAttr('#btn-hist-forward', 'title', t('tipForward'));
  setAttr('#btn-hist-up', 'title', t('tipUp'));
  setAttr('#btn-view-list', 'title', t('tipViewList'));
  setAttr('#btn-view-grid', 'title', t('tipViewGrid'));
  setAttr('#btn-view-gallery', 'title', t('tipViewGallery'));
  setAttr('#btn-toggle-split', 'title', t('tipSplit'));
  setAttr('#btn-toggle-preview', 'title', t('tipPreview'));
  setAttr('#btn-filter-toggle', 'title', t('tipFilter'));
  setAttr('#btn-cmd-palette', 'title', t('tipCmdPalette'));
  setAttr('#search-icon-btn', 'title', t('tipSearch'));
  setAttr('#search-input', 'placeholder', t('searchPlaceholder'));

  // Filter popover labels & tags
  setText('.smart-filter[data-type="image"] span', t('filterImages'));
  setText('.smart-filter[data-type="audio"] span', t('filterAudio'));
  setText('.smart-filter[data-type="video"] span', t('filterVideo'));
  setText('.smart-filter[data-type="doc"] span', t('filterDocs'));
  setText('#filter-tags-label', t('filterTags'));
  ['red', 'orange', 'yellow', 'green', 'blue', 'purple'].forEach(color => {
    const label = t('tag_' + color);
    setAttr(`.tag-filter-dot[data-tag="${color}"]`, 'title', label);
    setAttr(`.tag-filter-dot[data-tag="${color}"]`, 'aria-label', label);
  });

  // Command palette
  setAttr('#cmd-palette-input', 'placeholder', t('cmdPlaceholder'));
  setText('#cmd-shortcut-hint', t('cmdEscHint'));

  // Disk Analyzer
  setText('#disk-analyzer-title', `📊 ${t('diskAnalyzer')}`);
  setText('#disk-analyzer-btn-close', t('close'));

  // Duplicate File Finder modal
  setText('#dup-modal-title', t('findDuplicates'));
  setText('#dup-btn-rescan', t('dupRescan'));
  setText('#dup-btn-close', t('close'));
  setAttr('#dup-close', 'aria-label', t('close'));

  // Full-Text Content Search modal
  setText('#cs-modal-label', t('contentSearch'));
  setAttr('#cs-input', 'placeholder', t('csPlaceholder'));
  setText('#cs-hint', t('csKbdHint'));
  setAttr('#cs-close', 'aria-label', t('close'));

  // Conflict Modal buttons
  setText('#conflict-btn-cancel', t('conflictCancel'));
  setText('#conflict-btn-skip', t('conflictSkip'));
  setText('#conflict-btn-replace', t('conflictReplace'));
  setText('#conflict-btn-keep', t('conflictKeepBoth'));

  // Drop stack & preview & Quick Look
  setText('#ds-btn-move', t('dsMoveHere'));
  setText('#ds-btn-copy', t('dsCopyHere'));
  setText('#preview-placeholder p', t('previewPlaceholder'));
  setText('#ql-footer-hint', t('qlCloseHint'));
}

/* ── Quiet Native macOS Toast System ────────────────────────────────────────── */
function showToast(message, type = 'info', duration = 2600) {
  const container = document.getElementById('toast-container');
  if (!container || !message) return;

  // Keep stack calm (max 3 visible toasts)
  while (container.children.length >= 3) {
    container.firstElementChild?.remove();
  }

  const toast = document.createElement('div');
  toast.className = `fv-toast fv-toast--${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

  const iconEl = document.createElement('span');
  iconEl.className = 'fv-toast-icon';
  iconEl.setAttribute('aria-hidden', 'true');
  iconEl.textContent = type === 'success' ? '✓' : (type === 'error' ? '⚠' : 'ℹ');

  const msgEl = document.createElement('span');
  msgEl.className = 'fv-toast-msg';
  msgEl.textContent = String(message);

  toast.appendChild(iconEl);
  toast.appendChild(msgEl);
  container.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add('is-visible'));

  const dismiss = () => {
    if (toast._dismissed) return;
    toast._dismissed = true;
    toast.classList.remove('is-visible');
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 170);
  };

  toast.addEventListener('click', dismiss);
  setTimeout(dismiss, duration);
}

/* ── Conflict Resolution Sheet Modal ────────────────────────────────────────── */
let _conflictResolver = null;

function closeConflictModal(result = null) {
  const overlay = document.getElementById('conflict-overlay');
  if (!overlay || overlay.classList.contains('hidden')) return;
  overlay.classList.add('hidden');
  const resolve = _conflictResolver;
  _conflictResolver = null;
  if (resolve) resolve(result);
}

function openConflictModal(conflicts, destDir) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('conflict-overlay');
    const titleEl = document.getElementById('conflict-title');
    const descEl  = document.getElementById('conflict-desc');
    const listEl  = document.getElementById('conflict-list');
    const keepBtn = document.getElementById('conflict-btn-keep');

    if (!overlay || !titleEl || !descEl || !listEl) {
      resolve('keep-both');
      return;
    }

    if (_conflictResolver) _conflictResolver(null);
    _conflictResolver = resolve;

    const count = conflicts.length;
    const destName = destDir === '/' ? 'Macintosh HD' : (window.api.basename(destDir) || destDir);
    titleEl.textContent = count === 1
      ? t('conflictTitleSingle')
      : tf('conflictTitleMulti', { n: count });
    descEl.textContent = count === 1
      ? tf('conflictDescSingle', { dest: destName })
      : tf('conflictDescMulti', { dest: destName });

    listEl.innerHTML = conflicts.map(name => `
      <div class="conflict-file-row" role="listitem">
        <span aria-hidden="true">${fileIcon(name, false)}</span>
        <span class="conflict-file-name" title="${escapeHTML(name)}">${escapeHTML(name)}</span>
      </div>
    `).join('');

    overlay.classList.remove('hidden');
    requestAnimationFrame(() => keepBtn?.focus());
  });
}

(function bindConflictModalControls() {
  document.getElementById('conflict-btn-cancel')?.addEventListener('click', () => closeConflictModal(null));
  document.getElementById('conflict-btn-skip')?.addEventListener('click', () => closeConflictModal('skip'));
  document.getElementById('conflict-btn-replace')?.addEventListener('click', () => closeConflictModal('replace'));
  document.getElementById('conflict-btn-keep')?.addEventListener('click', () => closeConflictModal('keep-both'));
  document.getElementById('conflict-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'conflict-overlay') closeConflictModal(null);
  });
})();

/* ── Safe Copy / Move with Conflict Detection ───────────────────────────────── */
async function safeFileTransfer(action, paths, destDir) {
  const valid = (Array.isArray(paths) ? paths : [paths]).filter(p => p && p !== destDir);
  if (!valid.length || !destDir) return { skipped: true };

  let policy = null;
  if (typeof window.api.checkConflicts === 'function') {
    const conflicts = await window.api.checkConflicts(valid, destDir);
    if (Array.isArray(conflicts) && conflicts.length > 0) {
      policy = await openConflictModal(conflicts, destDir);
      if (!policy) return { cancelled: true };
    }
  }

  const res = await window.api[action](valid, destDir, policy);
  if (res && res.error) {
    showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
    return res;
  }

  if (policy === 'skip') {
    showToast(t('toastSkipped'), 'info');
  } else {
    showToast(tf(action === 'copy' ? 'toastCopiedCount' : 'toastMovedCount', { n: valid.length }), 'success');
  }
  return res || { success: true };
}

/* ── Undo Stack & Inline Rename Helpers ─────────────────────────────────────── */
const undoStack = [];

function pushUndo(type, payload) {
  undoStack.push({ type, payload, ts: Date.now() });
  if (undoStack.length > 30) undoStack.shift();
}

async function performUndo() {
  if (!undoStack.length) {
    showToast(t('toastUndoEmpty'), 'info');
    return;
  }
  const op = undoStack.pop();
  try {
    if (op.type === 'rename' && op.payload?.oldPath && op.payload?.newPath) {
      const oldName = window.api.basename(op.payload.oldPath);
      const res = await originalApi.rename(op.payload.newPath, oldName);
      if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
      else {
        migratePathMetadata(op.payload.newPath, res?.newPath || op.payload.oldPath);
        showToast(t('toastUndoDone'), 'success');
        await reloadCurrentDir();
      }
      return;
    }
    if (op.type === 'move' && Array.isArray(op.payload?.moves)) {
      for (const m of op.payload.moves) {
        const origDir = window.api.dirname(m.from);
        await originalApi.move([m.to], origDir, 'keep-both');
      }
      showToast(t('toastUndoDone'), 'success');
      await reloadCurrentDir();
      return;
    }
    if (op.type === 'copy' && Array.isArray(op.payload?.copies)) {
      await window.api.trashItem(op.payload.copies);
      showToast(t('toastUndoDone'), 'success');
      await reloadCurrentDir();
      return;
    }
    showToast(t('toastUndoEmpty'), 'info');
  } catch (err) {
    showToast(`${t('errorPrefix')}: ${err.message || err}`, 'error');
  }
}

function startRename(entry) {
  if (!entry || state.renaming) return;
  const rowEl = document.querySelector(`#file-list .file-item[data-path="${CSS.escape(entry.fullPath)}"]`);
  if (!rowEl) return;
  const nameEl = rowEl.querySelector('.file-name-text') || rowEl.querySelector('.col-name');
  if (!nameEl) return;

  state.renaming = true;
  const originalName = entry.name;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'inline-rename-input';
  input.value = originalName;
  input.spellcheck = false;

  const originalDisplay = nameEl.style.display;
  nameEl.style.display = 'none';
  nameEl.parentElement.insertBefore(input, nameEl.nextSibling);
  input.focus();

  const dotIdx = !entry.isDir ? originalName.lastIndexOf('.') : -1;
  if (dotIdx > 0) input.setSelectionRange(0, dotIdx);
  else input.select();

  let finished = false;
  const finish = async (commit) => {
    if (finished) return;
    finished = true;
    const newName = input.value.trim();
    input.remove();
    nameEl.style.display = originalDisplay;
    state.renaming = false;

    if (commit && newName && newName !== originalName) {
      const res = await window.api.rename(entry.fullPath, newName);
      if (res && res.error) {
        showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
      } else {
        showToast(t('toastRenamed'), 'success');
        await reloadCurrentDir();
      }
    }
  };

  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('dblclick', (e) => e.stopPropagation());
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  input.addEventListener('blur', () => finish(true));
}

async function toggleHiddenFiles() {
  state.showHidden = !state.showHidden;
  saveSettings();
  await reloadCurrentDir(true);
  if (isSplitMode && secondaryPath) await loadSecondaryPane(secondaryPath);
  if (!document.getElementById('settings-panel')?.classList.contains('hidden')) {
    renderSettings();
  }
  showToast(state.showHidden ? t('toastHiddenShown') : t('toastHiddenHidden'), 'info');
}

/* ── File type utils ─────────────────────────────────────────────────────────── */
const AUDIO_EXTS = new Set(['mp3','wav','flac','aif','aiff','m4a','ogg','opus','wma']);
const IMAGE_EXTS = new Set(['jpg','jpeg','png','gif','webp','svg','heic','bmp','tiff','avif','ico']);
const VIDEO_EXTS = new Set(['mp4','mov','avi','mkv','webm','m4v','flv','wmv']);
const TEXT_EXTS  = new Set(['txt','md','markdown','js','ts','jsx','tsx','mjs','cjs','py','rb','go','rs','java','c','cpp','h','hpp','cs','html','htm','css','scss','less','json','xml','yaml','yml','sh','bash','zsh','fish','log','ini','toml','env','conf','cfg','csv','sql','graphql','vue','svelte','kt','swift','r','m','mm','pl','lua','dart','ex','exs','erl','clj','hs','fs','ml','nim','v','zig','tex','gitignore','dockerfile','makefile','editorconfig']);

function getExt(name)  { return (name.split('.').pop()||'').toLowerCase(); }
function isAudio(n)    { return AUDIO_EXTS.has(getExt(n)); }
function isImage(n)    { return IMAGE_EXTS.has(getExt(n)); }
function isVideo(n)    { return VIDEO_EXTS.has(getExt(n)); }
function isText(n)     { return TEXT_EXTS.has(getExt(n)); }
function isMarkdown(n) { const ext = getExt(n); return ext === 'md' || ext === 'markdown'; }
function isPDF(n)      { return getExt(n)==='pdf'; }
function isArchive(n)  {
  const lower = String(n || '').toLowerCase();
  return lower.endsWith('.zip') || lower.endsWith('.tar') || lower.endsWith('.tar.gz') || lower.endsWith('.tgz') || lower.endsWith('.tar.bz2') || lower.endsWith('.tar.xz');
}

function fileTypeLabel(name, isDir) {
  if (isDir) return t('kindFolder');
  const e=getExt(name);
  const isEn = state.lang === 'en';
  const M = {
    mp3:'Audio MP3', wav:'Audio WAV', flac:'Audio FLAC', aif:'Audio AIFF', aiff:'Audio AIFF', m4a:'Audio M4A', ogg:'Audio OGG',
    mp4:'Video MP4', mov:'Video QuickTime', avi:'Video AVI', mkv:'Video MKV', webm:'Video WebM',
    jpg: isEn ? 'JPEG Image' : 'Imagen JPEG', jpeg: isEn ? 'JPEG Image' : 'Imagen JPEG',
    png: isEn ? 'PNG Image' : 'Imagen PNG', gif: isEn ? 'GIF Image' : 'Imagen GIF',
    webp: isEn ? 'WebP Image' : 'Imagen WebP', svg:'SVG', heic: isEn ? 'HEIC Image' : 'Imagen HEIC',
    pdf:'PDF', doc:'Word', docx:'Word', txt: t('kindText'), md:'Markdown',
    xls:'Excel', xlsx:'Excel', csv:'CSV', zip:'ZIP', rar:'RAR', tar:'TAR', gz:'GZIP', tgz:'TGZ',
    app: t('kindApp'), dmg: t('kindDiskImage'),
    js:'JavaScript', ts:'TypeScript', py:'Python', html:'HTML', css:'CSS', json:'JSON',
    sh:'Shell Script', swift:'Swift', kt:'Kotlin', rs:'Rust', go:'Go', java:'Java', c:'C', cpp:'C++'
  };
  return M[e]||(e?e.toUpperCase():t('kindFile'));
}
function fileIcon(name, isDir) {
  if (isDir) return '📁';
  const e=getExt(name);
  const M={mp3:'🎵',wav:'🎵',flac:'💿',aif:'🎵',aiff:'🎵',m4a:'🎵',ogg:'🎵',mp4:'🎬',mov:'🎬',avi:'🎬',mkv:'🎬',webm:'🎬',jpg:'🖼️',jpeg:'🖼️',png:'🖼️',gif:'🖼️',webp:'🖼️',svg:'🖼️',heic:'🖼️',pdf:'📄',doc:'📝',docx:'📝',txt:'📝',md:'📝',xls:'📊',xlsx:'📊',csv:'📊',zip:'🗜️',rar:'🗜️',tar:'🗜️',gz:'🗜️',tgz:'🗜️',bz2:'🗜️',xz:'🗜️',app:'⚙️',dmg:'💿',pkg:'📦',js:'📜',ts:'📜',py:'🐍',html:'🌐',css:'🎨',json:'📋',sh:'🖥️',swift:'🍎',kt:'🤖',rs:'🦀',go:'🐹',java:'☕',c:'⚡',cpp:'⚡'};
  return M[e]||'📄';
}
function audioArt(n) { return ['flac','alac'].includes(getExt(n))?'💿':['wav','aif','aiff'].includes(getExt(n))?'🎤':'🎵'; }

function formatSize(b) { if(!b&&b!==0)return'—'; if(b<1024)return`${b} B`; if(b<1024**2)return`${(b/1024).toFixed(1)} KB`; if(b<1024**3)return`${(b/1024**2).toFixed(1)} MB`; return`${(b/1024**3).toFixed(2)} GB`; }
function formatDate(iso) { if(!iso)return'—'; return new Date(iso).toLocaleDateString(state.lang === 'en' ? 'en-US' : 'es-CL',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}); }
function formatTime(s)  { if(isNaN(s))return'—'; return`${Math.floor(s/60)}:${Math.floor(s%60).toString().padStart(2,'0')}`; }
function mediaUrl(p)    { return window.api?.toMediaUrl ? window.api.toMediaUrl(p) : ('file://' + encodeURI(p).replace(/#/g, '%23')); }

/* ── Persistence ─────────────────────────────────────────────────────────────── */
function setTheme(themeId) { document.documentElement.dataset.theme = themeId; }
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem('fv-settings')||'{}');
    if(s.sort)        state.sort        = s.sort;
    if(s.visibleCols) state.visibleCols = s.visibleCols;
    if(s.viewMode)    state.viewMode    = s.viewMode;
    if(s.showHidden!==undefined) state.showHidden=s.showHidden;
    if(s.compactMode!==undefined) state.compactMode=s.compactMode;
    if(s.compactSidebar!==undefined) state.compactSidebar=s.compactSidebar;
    if(s.sidebarVisible!==undefined) state.sidebarVisible=s.sidebarVisible;
    if(s.showRecents!==undefined) state.showRecents=s.showRecents;
    if(s.showFrequents!==undefined) state.showFrequents=s.showFrequents;
    if(s.theme) state.theme = s.theme;
    if(s.lang)  state.lang  = s.lang;
    if(s.fileTags)    state.fileTags    = s.fileTags;
    if(s.colWidths)   state.colWidths   = s.colWidths;
    // Apply saved column widths to CSS
    setTheme(state.theme);
    Object.entries(state.colWidths).forEach(([id,w])=>{
      const def=COL_DEFS.find(c=>c.id===id);
      if(!def?.cssVar) return;
      const clamped = id === 'name'
        ? Math.max(120, Math.min(600, Number(w) || 220))
        : Math.max(60, Math.min(360, Number(w) || 100));
      state.colWidths[id] = clamped;
      document.documentElement.style.setProperty(def.cssVar, clamped + 'px');
      if (id === 'name') document.documentElement.classList.add('col-name-resized');
    });
  } catch(_) {}
}
function saveSettings() {
  localStorage.setItem('fv-settings', JSON.stringify({
    sort:state.sort, visibleCols:state.visibleCols, viewMode:state.viewMode, theme:state.theme,
    lang:state.lang,
    showHidden:state.showHidden, compactMode:state.compactMode, compactSidebar:state.compactSidebar,
    sidebarVisible:state.sidebarVisible, showRecents:state.showRecents, showFrequents:state.showFrequents,
    fileTags:state.fileTags, colWidths:state.colWidths,
  }));
}
function loadFavorites() { try { const s=localStorage.getItem('fv-favorites'); return s?JSON.parse(s):null; } catch(_){return null;} }
function saveFavorites() { localStorage.setItem('fv-favorites',JSON.stringify(state.favorites)); }
function getDefaultFavorites(h) {
  return [
    { key:'desktop',      label:t('desktop'),      path:h.desktop,      icon:'🖥️' },
    { key:'downloads',    label:t('downloads'),    path:h.downloads,    icon:'⬇️' },
    { key:'documents',    label:t('documents'),    path:h.documents,    icon:'📄' },
    { key:'pictures',     label:t('pictures'),     path:h.pictures,     icon:'🖼️' },
    { key:'music',        label:t('music'),        path:h.music,        icon:'🎵' },
    { key:'movies',       label:t('movies'),       path:h.movies,       icon:'🎬' },
    { key:'applications', label:t('applications'), path:h.applications, icon:'🚀' },
  ].filter(f=>f.path);
}
function getFavoriteDisplayLabel(fav) {
  if (!fav) return '';
  if (fav.customLabel) return fav.label;
  const h = state.homeDirs || {};
  const defaults = [
    ['desktop', h.desktop, ['Escritorio', 'Desktop']],
    ['downloads', h.downloads, ['Descargas', 'Downloads']],
    ['documents', h.documents, ['Documentos', 'Documents']],
    ['pictures', h.pictures, ['Imágenes', 'Pictures']],
    ['music', h.music, ['Música', 'Music']],
    ['movies', h.movies, ['Películas', 'Movies']],
    ['applications', h.applications, ['Aplicaciones', 'Applications']],
  ];
  for (const [key, path, stdLabels] of defaults) {
    if ((fav.key === key || (path && fav.path === path)) && (!fav.label || stdLabels.includes(fav.label))) {
      return t(key);
    }
  }
  return fav.label;
}

/* ── Sort & filter (applied to any entries array) ────────────────────────────── */
function sortAndFilterEntries(entries) {
  const def = COL_DEFS.find(c=>c.id===state.sort.col)||COL_DEFS[0];
  const dir = state.sort.dir==='asc'?1:-1;
  let list  = [...entries];
  if (state.smartFilter) {
    const exts = {
      image: ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "heic", "avif"],
      audio: ["mp3", "wav", "m4a", "flac", "ogg", "aif", "aiff"],
      video: ["mp4", "mkv", "mov", "avi", "webm", "m4v"],
      doc: ["pdf", "doc", "docx", "xls", "xlsx", "txt", "md", "csv"]
    }[state.smartFilter];
    if (exts) list = list.filter(e => e.isDir || exts.includes(e.name.split('.').pop().toLowerCase()));
  }
  if (state.tagFilter) {
    list = list.filter(e => state.fileTags[e.fullPath] === state.tagFilter);
  }
  if (!state.showHidden) list=list.filter(e=>!e.name.startsWith('.'));
  if (state.searchQuery && !state.searchResults) { const q=state.searchQuery.toLowerCase(); list=list.filter(e=>e.name.toLowerCase().includes(q)); }
  list.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    const av = def.sort(a);
    const bv = def.sort(b);
    let cmp = 0;
    if (typeof av === 'string' && typeof bv === 'string') {
      cmp = av.localeCompare(bv, undefined, { numeric: true, sensitivity: 'base' });
    } else if (av < bv) {
      cmp = -1;
    } else if (av > bv) {
      cmp = 1;
    }
    if (cmp !== 0) return cmp * dir;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  });
  return list;
}

function colValue(colId, entry) {
  switch(colId) {
    case 'name':      return entry.name;
    case 'type':      return fileTypeLabel(entry.name,entry.isDir);
    case 'mtime':     return formatDate(entry.mtime);
    case 'birthtime': return formatDate(entry.birthtime);
    case 'size':      return entry.isDir?'—':formatSize(entry.size);
    case 'ext':       return entry.isDir?'—':'.'+getExt(entry.name);
    default:          return '';
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   COLUMN RESIZE
   ═══════════════════════════════════════════════════════════════════════════ */
let _rzHandle = null; // the handle being dragged

function initColResize(handle, colId, def, th) {
  handle.addEventListener('mousedown', (e) => {
    e.preventDefault(); e.stopPropagation();
    _rzHandle = handle; handle.classList.add('resizing');
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const startX = e.clientX;
    const startW = th.getBoundingClientRect().width;

    const onMove = (me) => {
      const delta = me.clientX - startX;
      const newW  = colId === 'name'
        ? Math.max(120, Math.min(600, Math.round(startW + delta)))
        : Math.max(60, Math.min(360, Math.round(startW + delta)));
      state.colWidths[colId] = newW;
      if (def.cssVar) document.documentElement.style.setProperty(def.cssVar, newW + 'px');
      if (colId === 'name') document.documentElement.classList.add('col-name-resized');
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      if (_rzHandle) { _rzHandle.classList.remove('resizing'); _rzHandle=null; }
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      saveSettings();
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });
}

/* ── Render column headers ───────────────────────────────────────────────────── */
function renderColHeaders() {
  const hdr = document.getElementById('col-headers');
  hdr.innerHTML = '';
  if (state.viewMode === 'grid' || state.viewMode === 'gallery') return;

  state.visibleCols.forEach((colId) => {
    const def = COL_DEFS.find(c => c.id === colId);
    if (!def) return;

    // Adding col-{id} class gives the header the SAME width as file-row cells (CSS vars)
    const th = document.createElement('div');
    th.className = `col-head col-${colId}${colId === state.sort.col ? ' sorted' : ''}`;
    th.dataset.col = colId;

    const label  = document.createElement('span'); label.textContent = t('col_' + colId);
    const sortIco = document.createElement('span'); sortIco.className = 'col-sort-icon';
    sortIco.innerHTML = colId === state.sort.col
      ? (state.sort.dir === 'asc'
          ? `<svg width="8" height="6" viewBox="0 0 8 6" fill="none"><path d="M4 1L7 5H1L4 1z" fill="currentColor"/></svg>`
          : `<svg width="8" height="6" viewBox="0 0 8 6" fill="none"><path d="M4 5L1 1H7L4 5z" fill="currentColor"/></svg>`)
      : '';
    th.appendChild(label); th.appendChild(sortIco);
    th.addEventListener('click', () => setSort(colId));
    hdr.appendChild(th);

    // Resize handle = sibling flex item (NOT inside col-head)
    const rh = document.createElement('div'); rh.className = 'col-rz-handle';
    initColResize(rh, colId, def, th);
    hdr.appendChild(rh);
  });
}


function setSort(colId) {
  if (state.sort.col === colId) {
    state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
  } else {
    state.sort.col = colId;
    state.sort.dir = ['size', 'mtime', 'birthtime'].includes(colId) ? 'desc' : 'asc';
  }
  saveSettings(); renderColHeaders(); rerenderActiveView();
}

/* ═══════════════════════════════════════════════════════════════════════════
   SIDEBAR
   ═══════════════════════════════════════════════════════════════════════════ */
function chevronSVG() { return `<svg width="9" height="7" viewBox="0 0 9 7" fill="none"><path d="M1 1.5L4.5 6L8 1.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }

function getRecents() {
  try { return JSON.parse(localStorage.getItem('fv-recents') || '[]'); } catch(_) { return []; }
}

function getFrequents() {
  try {
    const map = JSON.parse(localStorage.getItem('fv-frequents') || '{}');
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([path, count]) => ({ path, count }));
  } catch(_) { return []; }
}

function trackNavigationStats(dirPath) {
  if (!dirPath || dirPath === '/' || dirPath === '.') return;
  try {
    // 1. Recents: top 5 unique visited paths
    let recents = getRecents().filter(p => p !== dirPath);
    recents.unshift(dirPath);
    if (recents.length > 5) recents = recents.slice(0, 5);
    localStorage.setItem('fv-recents', JSON.stringify(recents));

    // 2. Frequents: path -> frequency counter
    let map = JSON.parse(localStorage.getItem('fv-frequents') || '{}');
    map[dirPath] = (map[dirPath] || 0) + 1;
    localStorage.setItem('fv-frequents', JSON.stringify(map));

    updateRecentsFrequentsSidebar();
  } catch(_) {}
}

function updateRecentsFrequentsSidebar() {
  buildRecentsSection();
  buildFrequentsSection();
}

function formatPathDisplay(path) {
  if (!path) return '';
  if (state.icloudPath && path.startsWith(state.icloudPath)) {
    const rel = path.slice(state.icloudPath.length).replace(/^\//, '');
    return rel ? `iCloud: ${rel}` : 'iCloud Drive';
  }
  if (path.includes('com~apple~CloudDocs')) {
    const rel = path.split('com~apple~CloudDocs').pop().replace(/^\//, '');
    return rel ? `iCloud: ${rel}` : 'iCloud Drive';
  }
  if (state.homeDirs.home && path === state.homeDirs.home) return t('homeFull');
  const last = path.split('/').filter(Boolean).pop();
  return last || path;
}

function buildRecentsSection() {
  const inner = document.getElementById('sidebar-inner');
  if (!inner) return;
  document.getElementById('recents-section')?.remove();
  if (!state.showRecents) return;
  const recents = getRecents();
  if (!recents.length) return;

  const section = document.createElement('div');
  section.className = 'sidebar-section';
  section.id = 'recents-section';

  const header = document.createElement('div');
  header.className = 'sidebar-section-header';
  const title = document.createElement('div');
  title.className = 'sidebar-section-title';
  title.textContent = t('recents');

  const actions = document.createElement('div');
  actions.className = 'sidebar-header-actions';
  const clearBtn = document.createElement('button');
  clearBtn.className = 'sidebar-header-btn';
  clearBtn.title = t('clearRecents');
  clearBtn.innerHTML = `<span style="font-size:10px;">✕</span>`;
  clearBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    localStorage.removeItem('fv-recents');
    section.remove();
  });
  actions.appendChild(clearBtn);

  header.appendChild(title);
  header.appendChild(actions);
  section.appendChild(header);

  recents.forEach(path => {
    const name = formatPathDisplay(path);
    const el = document.createElement('div');
    el.className = 'sidebar-item';
    el.dataset.path = path;
    const row = document.createElement('div');
    row.className = 'sidebar-item-row';
    row.innerHTML = `<span class="sidebar-icon">🕒</span><span class="sidebar-label" title="${escapeHTML(path)}">${escapeHTML(name)}</span>`;
    row.addEventListener('click', (e) => {
      e.stopPropagation();
      selectSidebarItem(el);
      navigateTo(path);
    });
    el.appendChild(row);
    section.appendChild(el);
  });

  const frequentsSection = document.getElementById('frequents-section');
  const locSection = document.getElementById('locations-section');
  if (frequentsSection) {
    inner.insertBefore(section, frequentsSection);
  } else if (locSection) {
    inner.insertBefore(section, locSection);
  } else {
    inner.appendChild(section);
  }
}

function buildFrequentsSection() {
  const inner = document.getElementById('sidebar-inner');
  if (!inner) return;
  document.getElementById('frequents-section')?.remove();
  if (!state.showFrequents) return;
  const frequents = getFrequents();
  if (!frequents.length) return;

  const section = document.createElement('div');
  section.className = 'sidebar-section';
  section.id = 'frequents-section';

  const header = document.createElement('div');
  header.className = 'sidebar-section-header';
  const title = document.createElement('div');
  title.className = 'sidebar-section-title';
  title.textContent = t('frequents');

  const actions = document.createElement('div');
  actions.className = 'sidebar-header-actions';
  const clearBtn = document.createElement('button');
  clearBtn.className = 'sidebar-header-btn';
  clearBtn.title = t('clearFrequents');
  clearBtn.innerHTML = `<span style="font-size:10px;">✕</span>`;
  clearBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    localStorage.removeItem('fv-frequents');
    section.remove();
  });
  actions.appendChild(clearBtn);

  header.appendChild(title);
  header.appendChild(actions);
  section.appendChild(header);

  frequents.forEach(item => {
    const name = formatPathDisplay(item.path);
    const el = document.createElement('div');
    el.className = 'sidebar-item';
    el.dataset.path = item.path;
    const row = document.createElement('div');
    row.className = 'sidebar-item-row';
    row.innerHTML = `<span class="sidebar-icon">🔥</span><span class="sidebar-label" title="${escapeHTML(item.path)}">${escapeHTML(name)}</span><span class="freq-badge">${item.count}</span>`;
    row.addEventListener('click', (e) => {
      e.stopPropagation();
      selectSidebarItem(el);
      navigateTo(item.path);
    });
    el.appendChild(row);
    section.appendChild(el);
  });

  const locSection = document.getElementById('locations-section');
  if (locSection) {
    inner.insertBefore(section, locSection);
  } else {
    inner.appendChild(section);
  }
}

function sidebarIconSVG(iconOrKey) {
  const s = 'width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"';
  const map = {
    '🖥️': `<svg ${s}><rect x="1.8" y="2.4" width="12.4" height="8.6" rx="1.5"/><path d="M5.5 13.6h5M8 11v2.6"/></svg>`,
    '⬇️': `<svg ${s}><circle cx="8" cy="8" r="6"/><path d="M8 5.2v5.4M5.6 8.4L8 10.8l2.4-2.4"/></svg>`,
    '📄': `<svg ${s}><path d="M4.2 2h5.2L12.5 5.1V14H4.2V2z"/><path d="M9.4 2v3.1h3.1"/></svg>`,
    '🖼️': `<svg ${s}><rect x="2" y="2.6" width="12" height="10.8" rx="1.6"/><circle cx="5.8" cy="6.2" r="1.1"/><path d="M2.5 11.8l3.2-3.1 2.4 2.2 2.4-2.4 3 3.3"/></svg>`,
    '🎵': `<svg ${s}><path d="M6.2 12.2V4.5l6.8-1.4v7.6"/><circle cx="4.6" cy="12.2" r="1.6"/><circle cx="11.4" cy="10.7" r="1.6"/></svg>`,
    '🎬': `<svg ${s}><rect x="2" y="3" width="12" height="10" rx="1.6"/><path d="M6.6 6l3.8 2-3.8 2V6z" fill="currentColor" stroke="none"/></svg>`,
    '🚀': `<svg ${s}><path d="M8 2.2L13.2 5v6L8 13.8 2.8 11V5L8 2.2z"/><path d="M8 8v5.8M8 8l5.2-3M8 8L2.8 5"/></svg>`,
    '🏠': `<svg ${s}><path d="M2.2 7.5L8 2.6l5.8 4.9"/><path d="M4 6.5v6.7h8V6.5"/></svg>`,
    '☁️': `<svg ${s}><path d="M4.6 12.2h7.1a2.6 2.6 0 0 0 .4-5.1A3.9 3.9 0 0 0 4.6 6a3.1 3.1 0 0 0 0 6.2z"/></svg>`,
    'gdrive': `<svg ${s}><path d="M5.6 2.6h4.8l4.1 7.1-2.4 3.7H3.9L1.5 9.7l4.1-7.1z"/><path d="M5.6 2.6l4.8 8.3M1.5 9.7h13M10.4 2.6L5.6 10.9" opacity="0.7"/></svg>`,
    'onedrive': `<svg ${s}><path d="M4.4 12.2h7.6a2.4 2.4 0 0 0 .3-4.8A3.6 3.6 0 0 0 5.4 6.2a2.9 2.9 0 0 0-1 6z"/></svg>`,
    'dropbox': `<svg ${s}><path d="M5 2.8L1.8 5l3.2 2.2L8 5 5 2.8zM11 2.8L8 5l3 2.2L14.2 5 11 2.8zM1.8 9.4L5 11.6 8 9.4 5 7.2 1.8 9.4zM11 7.2L8 9.4l3 2.2 3.2-2.2L11 7.2z"/></svg>`,
    'box': `<svg ${s}><rect x="2.2" y="3" width="11.6" height="10" rx="2"/><path d="M5.2 8h5.6"/></svg>`,
    'cloud': `<svg ${s}><path d="M4.6 12.2h7.1a2.6 2.6 0 0 0 .4-5.1A3.9 3.9 0 0 0 4.6 6a3.1 3.1 0 0 0 0 6.2z"/></svg>`,
    '🗑️': `<svg ${s}><path d="M3 4.4h10M6 4.4V3h4v1.4M4.3 4.4l.7 8.8h6l.7-8.8"/></svg>`,
    '📁': `<svg ${s}><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h3l1.4 1.5h4.6A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-7z"/></svg>`,
    'drive-ext': `<svg ${s}><rect x="2.2" y="4.2" width="11.6" height="7.6" rx="1.8"/><path d="M4.5 9.2h3.2"/><circle cx="11.2" cy="9.2" r="0.8" fill="currentColor" stroke="none"/></svg>`,
    'drive-int': `<svg ${s}><rect x="2.2" y="3" width="11.6" height="10" rx="1.8"/><line x1="2.5" y1="9.6" x2="13.5" y2="9.6"/><circle cx="11.2" cy="11.3" r="0.7" fill="currentColor" stroke="none"/></svg>`,
  };
  return map[iconOrKey] || map['📁'];
}

function ejectSVG() {
  return `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M6 2.4L10 7.2H2L6 2.4Z" fill="currentColor"/><rect x="2" y="8.8" width="8" height="1.4" rx="0.6" fill="currentColor"/></svg>`;
}

function macFolderSVG() {
  return `<svg class="mac-folder-svg" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M1.6 4.2A1.4 1.4 0 0 1 3 2.8h3.1c.4 0 .78.17 1.05.46l.95 1.04H13a1.4 1.4 0 0 1 1.4 1.4v6.1A1.4 1.4 0 0 1 13 13.2H3a1.4 1.4 0 0 1-1.4-1.4V4.2z" fill="var(--folder-color)"/><path d="M1.6 5.4h12.8v6.4a1.4 1.4 0 0 1-1.4 1.4H3a1.4 1.4 0 0 1-1.4-1.4V5.4z" fill="var(--folder-front)"/></svg>`;
}

function createVolumeItem(vol) {
  const el = document.createElement('div');
  el.className = 'sidebar-item volume-item';
  el.dataset.path = vol.path;

  const row = document.createElement('div');
  row.className = 'sidebar-item-row';

  const sp = document.createElement('span');
  sp.className = 'drag-handle drag-handle--hidden';
  const ch = document.createElement('span');
  ch.className = 'sidebar-chevron';
  const ic = document.createElement('span');
  ic.className = 'sidebar-icon';
  ic.innerHTML = sidebarIconSVG(vol.isExternal ? 'drive-ext' : 'drive-int');
  const lb = document.createElement('span');
  lb.className = 'sidebar-label';
  lb.textContent = vol.name;
  lb.title = vol.path;

  row.appendChild(sp);
  row.appendChild(ch);
  row.appendChild(ic);
  row.appendChild(lb);

  if (vol.isExternal !== false && vol.path && vol.path !== '/') {
    const ejectBtn = document.createElement('button');
    ejectBtn.type = 'button';
    ejectBtn.className = 'sidebar-volume-eject';
    ejectBtn.title = t('eject');
    ejectBtn.setAttribute('aria-label', `${t('eject')} ${vol.name}`);
    ejectBtn.innerHTML = ejectSVG();
    ejectBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const res = await window.api.ejectVolume(vol.path);
      if (res && res.error) {
        showToast(`${t('toastEjectError')}: ${res.error}`, 'error');
      } else {
        showToast(tf('toastEjected', { name: vol.name }), 'success');
        const wasInside = state.currentPath && (state.currentPath === vol.path || state.currentPath.startsWith(vol.path + '/'));
        await buildSidebar();
        if (wasInside) {
          navigateTo(state.homeDirs.home || '/');
        }
      }
    });
    row.appendChild(ejectBtn);
  }

  row.addEventListener('click', (e) => {
    e.stopPropagation();
    selectSidebarItem(el);
    navigateTo(vol.path);
  });

  el.addEventListener('dragover', (e) => {
    if (e.dataTransfer.types.includes('application/json')) {
      e.preventDefault(); e.stopPropagation();
      e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
      el.classList.add('drag-over');
    }
  });
  el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
  el.addEventListener('drop', async (e) => {
    e.preventDefault(); e.stopPropagation();
    el.classList.remove('drag-over');
    const paths = getDroppedPaths(e);
    const valid = paths.filter(p => p !== vol.path);
    if (valid.length) {
      const action = e.altKey ? 'copy' : 'move';
      const res = await safeFileTransfer(action, valid, vol.path);
      if (!res?.cancelled && !res?.error) {
        if (action === 'move') { valid.forEach(p => dropStackPaths.delete(p)); updateDropStack(); }
        await reloadCurrentDir();
      }
    }
  });

  el.appendChild(row);
  return el;
}

async function buildSidebar() {
  const inner = document.getElementById('sidebar-inner');
  inner.innerHTML = '';
  buildFavoritesSection();
  buildRecentsSection();
  buildFrequentsSection();

  // Unified macOS Finder "Ubicaciones" / "Locations" section (Home + iCloud + Volumes + Trash)
  const locSection = makeSection(t('locations'));
  locSection.id = 'locations-section';
  locSection.appendChild(await createExpandableItem(t('home'), state.homeDirs.home, '🏠'));

  if (state.icloudPath) {
    locSection.appendChild(await createExpandableItem(t('icloud'), state.icloudPath, '☁️'));
  }

  const cloudDrives = await (window.api.getCloudDrives ? window.api.getCloudDrives() : Promise.resolve([]));
  if (Array.isArray(cloudDrives) && cloudDrives.length) {
    for (const drive of cloudDrives) {
      if (drive && drive.path) {
        locSection.appendChild(await createExpandableItem(drive.name, drive.path, drive.provider || 'cloud'));
      }
    }
  }

  const volumes = await (window.api.getVolumes ? window.api.getVolumes() : Promise.resolve([]));
  if (Array.isArray(volumes) && volumes.length) {
    volumes.forEach(vol => {
      if (vol && vol.path) locSection.appendChild(createVolumeItem(vol));
    });
  }

  const trashPath = state.homeDirs?.trash || (state.homeDirs?.home ? `${state.homeDirs.home}/.Trash` : null);
  if (trashPath) {
    const trashItem = await createExpandableItem(t('trash'), trashPath, '🗑️', false);
    trashItem.addEventListener('dragover', (e) => {
      if (e.dataTransfer.types.includes('application/json')) {
        e.preventDefault(); e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';
        trashItem.classList.add('drag-over');
      }
    });
    trashItem.addEventListener('dragleave', () => trashItem.classList.remove('drag-over'));
    trashItem.addEventListener('drop', async (e) => {
      e.preventDefault(); e.stopPropagation();
      trashItem.classList.remove('drag-over');
      const paths = getDroppedPaths(e);
      if (paths.length) {
        const res = await window.api.trashItem(paths);
        if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
        else showToast(tf('toastTrashed', { n: paths.length }), 'info');
        paths.forEach(p => dropStackPaths.delete(p));
        updateDropStack();
        await reloadCurrentDir();
      }
    });
    locSection.appendChild(trashItem);
  }

  inner.appendChild(locSection);
}

function makeSection(title) {
  const s = document.createElement('div');
  s.className = 'sidebar-section';
  const header = document.createElement('div');
  header.className = 'sidebar-section-header';
  const h = document.createElement('div');
  h.className = 'sidebar-section-title';
  h.textContent = title;
  header.appendChild(h);
  s.appendChild(header);
  return s;
}

function buildFavoritesSection() {
  const inner = document.getElementById('sidebar-inner');
  document.getElementById('fav-section')?.remove();
  const section = document.createElement('div'); section.className='sidebar-section'; section.id='fav-section';
  const header  = document.createElement('div'); header.className='sidebar-section-header';
  const title   = document.createElement('div'); title.className='sidebar-section-title'; title.textContent=t('favorites');

  const actions = document.createElement('div'); actions.className='sidebar-header-actions';

  const expandAllBtn = document.createElement('button');
  expandAllBtn.className = 'sidebar-header-btn';
  expandAllBtn.title = t('expandAll');
  expandAllBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;
  expandAllBtn.addEventListener('click', expandAllSidebar);

  const collapseAllBtn = document.createElement('button');
  collapseAllBtn.className = 'sidebar-header-btn';
  collapseAllBtn.title = t('collapseAll');
  collapseAllBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;
  collapseAllBtn.addEventListener('click', collapseAllSidebar);

  const addBtn = document.createElement('button');
  addBtn.className = 'sidebar-add-btn';
  addBtn.title = t('addFolder');
  addBtn.innerHTML = `<svg width="11" height="11" viewBox="0 0 11 11" fill="none"><path d="M5.5 1v9M1 5.5h9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;
  addBtn.addEventListener('click', addFavoriteFolder);

  actions.appendChild(expandAllBtn);
  actions.appendChild(collapseAllBtn);
  actions.appendChild(addBtn);

  header.appendChild(title); header.appendChild(actions); section.appendChild(header);
  if (!state.favorites.length) { const h=document.createElement('div'); h.className='fav-empty-hint'; h.textContent=t('favEmptyHint'); section.appendChild(h); }
  else state.favorites.forEach((fav,idx)=>section.appendChild(createFavoriteItem(fav,idx)));
  const first=inner.querySelector('.sidebar-section:not(#fav-section)');
  first?inner.insertBefore(section,first):inner.appendChild(section);
}

async function collapseAllSidebar() {
  const items = document.querySelectorAll('#sidebar .sidebar-item.expanded');
  items.forEach(el => collapseItem(el));
}

async function expandAllSidebar() {
  const rootFavs = document.querySelectorAll('#sidebar .sidebar-item.has-children');
  for (const el of rootFavs) {
    if (!el.classList.contains('expanded')) {
      const sub = el.querySelector('.sidebar-subtree') || el.querySelector('.sidebar-subitems');
      if (sub) {
        if (el._subdirs) {
          await expandItem(el, sub, el._subdirs);
        } else if (el.dataset.path) {
          const s = await window.api.readdir(el.dataset.path, state.showHidden).catch(()=>[]);
          if (s && s.length) await expandItem(el, sub, s);
        }
      }
    }
  }
}

function createFavoriteItem(fav, idx) {
  const el=document.createElement('div'); el.className='sidebar-item fav-item'; el.dataset.path=fav.path; el.dataset.idx=idx;
  if(fav.color) el.dataset.color=fav.color;
  const dot=document.createElement('span'); dot.className='sidebar-color-dot';
  const dh =document.createElement('span'); dh.className='drag-handle';
  dh.innerHTML=`<svg width="9" height="13" viewBox="0 0 9 13" fill="none"><circle cx="2.5" cy="2.5" r="1.1" fill="currentColor"/><circle cx="6.5" cy="2.5" r="1.1" fill="currentColor"/><circle cx="2.5" cy="6.5" r="1.1" fill="currentColor"/><circle cx="6.5" cy="6.5" r="1.1" fill="currentColor"/><circle cx="2.5" cy="10.5" r="1.1" fill="currentColor"/><circle cx="6.5" cy="10.5" r="1.1" fill="currentColor"/></svg>`;
  const ch=document.createElement('span'); ch.className='sidebar-chevron'; ch.innerHTML=chevronSVG();
  const ic=document.createElement('span'); ic.className='sidebar-icon'; ic.innerHTML=sidebarIconSVG(fav.icon);
  const lb=document.createElement('span'); lb.className='sidebar-label'; lb.textContent=getFavoriteDisplayLabel(fav);
  const row=document.createElement('div'); row.className='sidebar-item-row';
  row.appendChild(dot); row.appendChild(dh); row.appendChild(ch); row.appendChild(ic); row.appendChild(lb);
  el.appendChild(row);
  const sub=document.createElement('div'); sub.className='sidebar-subtree'; el.appendChild(sub);
  window.api.readdir(fav.path, state.showHidden).then(s=>{if(s?.length){el.classList.add('has-children');el._subdirs=s;}}).catch(()=>{});

  let suppressClick = false;

  // Chevron click: only expand/collapse
  ch.style.cursor = 'pointer';
  ch.addEventListener('click', async(e)=>{
    e.stopPropagation();
    if(el.classList.contains('has-children')){
      const exp=el.classList.contains('expanded');
      exp?collapseItem(el):await expandItem(el,sub,el._subdirs||[]);
    }
  });

  // Pointer-based reordering on drag-handle and row (works reliably in Tauri WKWebView)
  row.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('.sidebar-chevron')) return;
    const startY = e.clientY;
    let dragging = false;
    let dropTargetEl = null;
    let insertAfter = false;

    const clearIndicators = () => {
      document.querySelectorAll('.fav-item.drag-over-top, .fav-item.drag-over-bottom').forEach(x => {
        x.classList.remove('drag-over-top', 'drag-over-bottom');
      });
    };

    const onMouseMove = (ev) => {
      if (!dragging && Math.abs(ev.clientY - startY) > 5) {
        dragging = true;
        suppressClick = true;
        el.classList.add('dragging');
        document.body.style.cursor = 'grabbing';
        document.body.style.userSelect = 'none';
      }
      if (!dragging) return;

      clearIndicators();
      dropTargetEl = null;
      const favItems = Array.from(document.querySelectorAll('.fav-item'));
      for (const item of favItems) {
        const rect = item.getBoundingClientRect();
        if (ev.clientY >= rect.top && ev.clientY <= rect.bottom) {
          if (item !== el) {
            dropTargetEl = item;
            insertAfter = ev.clientY >= rect.top + rect.height / 2;
            item.classList.add(insertAfter ? 'drag-over-bottom' : 'drag-over-top');
          }
          break;
        }
      }
    };

    const onMouseUp = () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      clearIndicators();
      el.classList.remove('dragging');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';

      if (dragging && dropTargetEl && dropTargetEl !== el) {
        const src = parseInt(el.dataset.idx, 10);
        let dst = parseInt(dropTargetEl.dataset.idx, 10);
        if (!isNaN(src) && !isNaN(dst)) {
          if (insertAfter) dst += 1;
          if (src < dst) dst -= 1;
          if (dst !== src) {
            const [m] = state.favorites.splice(src, 1);
            state.favorites.splice(dst, 0, m);
            saveFavorites();
            buildFavoritesSection();
          }
        }
      }
      if (dragging) {
        setTimeout(() => { suppressClick = false; }, 0);
      }
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  });

  // Row click: navigate only (no expand)
  row.addEventListener('click', async(e)=>{
    e.stopPropagation();
    if (suppressClick) { suppressClick = false; return; }
    selectSidebarItem(el); navigateTo(fav.path);
  });
  el.addEventListener('contextmenu',(e)=>{e.preventDefault(); e.stopPropagation();showSidebarCtx(e.clientX,e.clientY,parseInt(el.dataset.idx,10),fav);});
  el.addEventListener('dragover',(e)=>{
    if(e.dataTransfer.types.includes('application/json')) {
      e.preventDefault(); e.stopPropagation();
      e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
      document.querySelectorAll('.drag-over').forEach(x=>x.classList.remove('drag-over'));
      el.classList.add('drag-over');
    }
  });
  el.addEventListener('dragleave',()=>el.classList.remove('drag-over'));
  el.addEventListener('drop',async (e)=>{
    e.preventDefault(); e.stopPropagation();
    el.classList.remove('drag-over');
    if(e.dataTransfer.types.includes('application/json')) {
      try {
        const raw = e.dataTransfer.getData('application/json');
        if(!raw) return;
        const data = JSON.parse(raw);
        const valid = data.filter(p => p !== fav.path);
        if(valid.length) {
          const action = e.altKey ? 'copy' : 'move';
          const res = await safeFileTransfer(action, valid, fav.path);
          if(!res?.cancelled && !res?.error) {
            if(action === 'move') { valid.forEach(p => dropStackPaths.delete(p)); updateDropStack(); }
            await reloadCurrentDir();
          }
        }
      } catch(err) { showToast(`${t('errorPrefix')}: ${err.message}`, 'error'); }
    }
  });
  return el;
}

async function addFavoriteFolder() {
  const p=await window.api.openFolderDialog(); if(!p||state.favorites.some(f=>f.path===p))return;
  const name=p.split('/').filter(Boolean).pop()||p;
  state.favorites.push({label:name,path:p,icon:'📁'}); saveFavorites(); buildFavoritesSection();
}

async function createExpandableItem(label, dirPath, icon, isDir=true) {
  let subdirs=[]; 
  if (isDir) { try{subdirs=await window.api.readdir(dirPath, state.showHidden);}catch(_){} }
  const hasCh=isDir && subdirs.length>0;
  const el=document.createElement('div'); el.className=`sidebar-item${hasCh?' has-children':''}${isDir?'':' is-file'}`; el.dataset.path=dirPath; el.dataset.isDir=isDir?'true':'false';
  const sp=document.createElement('span'); sp.className='drag-handle drag-handle--hidden';
  const ch=document.createElement('span'); ch.className='sidebar-chevron'; ch.innerHTML=chevronSVG();
  const ic=document.createElement('span'); ic.className='sidebar-icon';
  if (isDir || icon === '🗑️' || icon === '🏠' || icon === '☁️') ic.innerHTML = sidebarIconSVG(icon);
  else ic.textContent = icon;
  const txt=document.createElement('span'); txt.className='sidebar-label'; txt.textContent=label;
  const row=document.createElement('div'); row.className='sidebar-item-row';
  row.appendChild(sp);row.appendChild(ch);row.appendChild(ic);row.appendChild(txt);
  el.appendChild(row);
  const sub=document.createElement('div'); sub.className='sidebar-subtree'; el.appendChild(sub);

  // Hover & DND logic
  row.addEventListener('mouseenter',()=>{sp.classList.remove('drag-handle--hidden');});
  row.addEventListener('mouseleave',()=>{el.classList.remove('drag-over');sp.classList.add('drag-handle--hidden');});
  el.addEventListener('dragover',(e)=>{
    if (isDir && e.dataTransfer.types.includes('application/json')) {
      e.preventDefault(); e.stopPropagation();
      e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
      el.classList.add('drag-over');
    }
  });
  el.addEventListener('dragleave',()=>el.classList.remove('drag-over'));
  el.addEventListener('drop',async (e)=>{
    e.preventDefault(); e.stopPropagation();
    el.classList.remove('drag-over');
    if(!isDir) return;
    try {
      const raw = e.dataTransfer.getData('application/json');
      if(!raw) return;
      const data = JSON.parse(raw);
      const valid = data.filter(p => p !== dirPath);
      if(valid.length) {
        const action = e.altKey ? 'copy' : 'move';
        const res = await safeFileTransfer(action, valid, dirPath);
        if(!res?.cancelled && !res?.error) {
          if(action === 'move') { valid.forEach(p => dropStackPaths.delete(p)); updateDropStack(); }
          await reloadCurrentDir();
        }
      }
    } catch(err) {}
  });

  // Chevron click: only expand/collapse, don't navigate
  if(hasCh) {
    ch.style.cursor = 'pointer';
    ch.addEventListener('click', async(e)=>{
      e.stopPropagation();
      const exp=el.classList.contains('expanded');
      exp?collapseItem(el):await expandItem(el,sub,subdirs);
    });
  }

  // Row click: navigate or preview (never expand)
  row.addEventListener('click', async(e)=>{
    e.stopPropagation();
    selectSidebarItem(el);
    if (isDir) {
      navigateTo(dirPath);
    } else {
      const stats = await window.api.stat(dirPath);
      const entry = { name: label, fullPath: dirPath, isDir: false, size: stats?.size || 0, mtime: stats?.mtime || Date.now() };
      state.selectedFile = entry;
      document.getElementById('preview-panel').classList.remove('hidden');
      showFileContent(entry);
    }
  });
  return el;
}

async function expandItem(el, sub, subdirs) {
  el.classList.add('expanded');
  if(!sub.children.length) {
    const sorted = sortAndFilterEntries(subdirs);
    const limit = sorted.slice(0, 50);
    for(const s of limit) {
      sub.appendChild(await createExpandableItem(s.name, s.fullPath, fileIcon(s.name, s.isDir), s.isDir));
    }
    if (sorted.length > 50) {
      const more = document.createElement('div');
      more.className = 'sidebar-item sidebar-more-btn';
      more.innerHTML = `<div class="sidebar-item-row" style="padding-left:45px;color:rgba(255,255,255,0.4);font-size:11px;font-style:italic;cursor:pointer;">... ${sorted.length - 50} ${escapeHTML(t('moreItems'))}</div>`;
      more.addEventListener('click', async(e)=>{
        e.stopPropagation();
        more.remove();
        for(const s of sorted.slice(50)) sub.appendChild(await createExpandableItem(s.name, s.fullPath, fileIcon(s.name, s.isDir), s.isDir));
      });
      sub.appendChild(more);
    }
  }
}
function collapseItem(el)  { el.classList.remove('expanded'); el.querySelectorAll('.sidebar-item.expanded').forEach(c=>c.classList.remove('expanded')); }
function selectSidebarItem(el) { document.querySelectorAll('.sidebar-item.selected').forEach(e=>e.classList.remove('selected')); el.classList.add('selected'); }

/* ── Context menus ───────────────────────────────────────────────────────────── */
const COLOR_OPTIONS = [{id:'red',bg:'#ff453a'},{id:'orange',bg:'#ff9f0a'},{id:'yellow',bg:'#ffd60a'},{id:'green',bg:'#30d158'},{id:'blue',bg:'#0a7aff'},{id:'purple',bg:'#bf5af2'},{id:'',bg:'transparent',label:'✕'}];

function showSidebarCtx(x,y,favIdx,fav) {
  removeCtx();
  const menu=document.createElement('div'); menu.id='ctx-menu';
  const colorRow=document.createElement('div'); colorRow.className='ctx-colors';
  const cl=document.createElement('span'); cl.className='ctx-color-label'; cl.textContent=t('ctxTagLabel'); colorRow.appendChild(cl);
  COLOR_OPTIONS.forEach(c=>{
    const btn=document.createElement('div'); btn.className='ctx-color-btn'; btn.style.background=c.bg||'rgba(255,255,255,.1)';
    if(c.label){btn.style.cssText='font-size:11px;display:flex;align-items:center;justify-content:center;color:var(--t2);border:1px solid var(--border);';btn.textContent=c.label;}
    if(fav.color===c.id) btn.classList.add('active');
    btn.addEventListener('click',()=>{state.favorites[favIdx].color=c.id||undefined;saveFavorites();buildFavoritesSection();removeCtx();});
    colorRow.appendChild(btn);
  });
  menu.appendChild(colorRow);
  menu.appendChild(mkSep());

  const openTab=mkCtxItem('📑',t('ctxOpenNewTab'));
  openTab.addEventListener('click',()=>{removeCtx();openNewTab(fav.path);});
  menu.appendChild(openTab);

  const openWin=mkCtxItem('🪟',t('ctxOpenNewWin'));
  openWin.addEventListener('click',()=>{removeCtx();window.api.newWindow(fav.path);});
  menu.appendChild(openWin);
  menu.appendChild(mkSep());

  const ren=mkCtxItem('✏️',t('ctxRename')); ren.addEventListener('click',()=>{
    removeCtx();
    const favEl = document.querySelector(`#fav-section .sidebar-item[data-idx="${favIdx}"]`);
    const labelEl = favEl?.querySelector('.sidebar-label');
    if (!favEl || !labelEl) return;
    const oldLabel = getFavoriteDisplayLabel(fav);
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'sidebar-rename-input';
    input.value = oldLabel;
    input.style.cssText = 'flex:1;min-width:0;font-size:12px;background:var(--bg-hover);color:var(--t1);border:1px solid var(--accent);border-radius:4px;padding:1px 5px;outline:none;';
    labelEl.style.display = 'none';
    labelEl.parentNode.insertBefore(input, labelEl.nextSibling);
    input.focus();
    input.select();
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      const val = input.value.trim();
      input.remove();
      labelEl.style.display = '';
      if (save && val && val !== oldLabel) {
        state.favorites[favIdx].label = val;
        state.favorites[favIdx].customLabel = true;
        saveFavorites();
        buildFavoritesSection();
      }
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
    });
    input.addEventListener('click', (e) => e.stopPropagation());
    input.addEventListener('blur', () => finish(true));
  });
  menu.appendChild(ren);
  menu.appendChild(mkSep());
  const rem=mkCtxItem('🗑️',t('ctxRemoveFav'),true); rem.addEventListener('click',()=>{state.favorites.splice(favIdx,1);saveFavorites();buildFavoritesSection();removeCtx();});
  menu.appendChild(rem);
  document.body.appendChild(menu); positionMenu(menu,x,y);
  setTimeout(()=>document.addEventListener('click',removeCtx,{once:true}),0);
}

function showFileCtx(x,y,entry) {
  removeCtx(); // clear any html menus just in case
  const itemCount = state.selectedItems.size;
  const primary = entry || state.selectedFile;
  const isArch = itemCount <= 1 && primary && !primary.isDir && isArchive(primary.name);
  const currentTag = primary ? (state.fileTags[primary.fullPath] || null) : null;
  window.api.showContextMenu({
    isDir: !!primary?.isDir,
    canPaste: !!(window._clipboard && window._clipboard.paths.length > 0),
    itemCount,
    lang: state.lang || 'es',
    isArchive: !!isArch,
    currentTag,
  });
}

function mkCtxItem(icon,label,destructive=false,disabled=false) {
  const el=document.createElement('div'); el.className=`ctx-item${destructive?' ctx-destructive':''}${disabled?' ctx-disabled':''}`;
  el.innerHTML=`<span class="ctx-icon">${icon}</span>${escapeHTML(label)}`; return el;
}
function mkSep() { const s=document.createElement('div'); s.className='ctx-sep'; return s; }
function positionMenu(menu,x,y) { menu.style.left=x+'px'; menu.style.top=y+'px'; requestAnimationFrame(()=>{const r=menu.getBoundingClientRect();if(r.right>window.innerWidth)menu.style.left=(x-r.width)+'px';if(r.bottom>window.innerHeight)menu.style.top=(y-r.height)+'px';}); }
function removeCtx() { document.getElementById('ctx-menu')?.remove(); }

/* ═══════════════════════════════════════════════════════════════════════════
   NAVIGATION
   ═══════════════════════════════════════════════════════════════════════════ */
async function reloadCurrentDir(preserveSelection = false) {
  if (!state.currentPath) return;
  _folderSizeJobId++;
  _folderSizeCache.clear();
  const res = await window.api.readdir(state.currentPath, state.showHidden);
  if (res && !res.error) {
    state.entries = res;
    // Recursively refresh any expanded folders to prevent stale UI
    const refreshExpanded = async (items) => {
      for (const item of items) {
        if (item.expanded && item.entry.isDir) {
          const subRes = await window.api.readdir(item.entry.fullPath, state.showHidden);
          if (subRes && !subRes.error) {
            item.children = subRes;
            await refreshExpanded(item.children.map(c => ({
              entry: c, expanded: state.treeItems.find(t => t.entry.fullPath === c.fullPath)?.expanded || false
            })));
          }
        }
      }
    };
    await refreshExpanded(state.treeItems);
    if (!preserveSelection) {
      state.selectedItems.clear();
      state.selectedFile = null;
    } else {
      const existing = new Set([
        ...state.entries.map(e => e.fullPath),
        ...state.treeItems.map(t => t.entry.fullPath),
        ...state.treeItems.flatMap(t => (t.children || []).map(c => c.fullPath)),
      ]);
      for (const p of Array.from(state.selectedItems)) {
        if (!existing.has(p)) state.selectedItems.delete(p);
      }
      if (state.selectedFile && !existing.has(state.selectedFile.fullPath)) {
        state.selectedFile = null;
        hidePreview();
      }
    }
    if (state.viewMode === 'gallery') {
      renderGalleryView();
    } else {
      rerenderTree();
    }
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   TABS MANAGEMENT
   ═══════════════════════════════════════════════════════════════════════════ */
let tabs = [];
let activeTabId = null;

function saveSession() {
  try {
    const activeIdx = Math.max(0, tabs.findIndex(tab => tab.id === activeTabId));
    localStorage.setItem('fv-session', JSON.stringify({
      tabs: tabs.map(tab => ({ path: tab.path, title: tab.title })),
      activeIdx,
    }));
  } catch (_) {}
}

function initTabs(initialPath) {
  const p = initialPath || state.currentPath || '/';
  const firstTab = createTabObj(p);
  tabs = [firstTab];
  activeTabId = firstTab.id;
  renderTabs();
  saveSession();
}

function createTabObj(p) {
  const cleanP = p || '/';
  const name = cleanP === '/' ? 'Macintosh HD' : (cleanP.endsWith('.Trash') ? t('trash') : (cleanP.split('/').filter(Boolean).pop() || 'Macintosh HD'));
  return {
    id: 'tab_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
    path: cleanP,
    title: name,
    history: [cleanP],
    historyIdx: 0,
  };
}

function updateHistoryButtons() {
  const activeTab = tabs.find(t => t.id === activeTabId);
  const backBtn = document.getElementById('btn-hist-back');
  const fwdBtn = document.getElementById('btn-hist-forward');
  const upBtn = document.getElementById('btn-hist-up');
  if (upBtn) {
    upBtn.disabled = (!state.currentPath || state.currentPath === '/');
  }
  if (!activeTab || !activeTab.history) {
    if (backBtn) backBtn.disabled = true;
    if (fwdBtn) fwdBtn.disabled = true;
    return;
  }
  if (backBtn) backBtn.disabled = (activeTab.historyIdx <= 0);
  if (fwdBtn) fwdBtn.disabled = (activeTab.historyIdx >= activeTab.history.length - 1);
}

function navigateBack() {
  const activeTab = tabs.find(t => t.id === activeTabId);
  if (!activeTab || !activeTab.history || activeTab.historyIdx <= 0) return;
  activeTab.historyIdx--;
  const prevPath = activeTab.history[activeTab.historyIdx];
  navigateTo(prevPath, true, false);
}

function navigateForward() {
  const activeTab = tabs.find(t => t.id === activeTabId);
  if (!activeTab || !activeTab.history || activeTab.historyIdx >= activeTab.history.length - 1) return;
  activeTab.historyIdx++;
  const nextPath = activeTab.history[activeTab.historyIdx];
  navigateTo(nextPath, true, false);
}

function navigateUp() {
  if (!state.currentPath || state.currentPath === '/') return;
  const parent = state.currentPath.split('/').slice(0, -1).join('/') || '/';
  navigateTo(parent);
}

let closedTabsStack = [];

function openNewTab(dirPath) {
  const p = dirPath || state.currentPath || state.homeDirs.downloads || state.homeDirs.home || '/';
  const tab = createTabObj(p);
  tabs.push(tab);
  switchTab(tab.id);
  setTimeout(() => {
    const list = document.getElementById('tab-list');
    if (list) list.scrollLeft = list.scrollWidth;
  }, 20);
}

function reopenClosedTab() {
  if (!closedTabsStack.length) return;
  const lastTab = closedTabsStack.pop();
  if (!lastTab || !lastTab.path) return;
  
  const tab = {
    id: 'tab_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
    path: lastTab.path,
    title: lastTab.title || (lastTab.path === '/' ? 'Macintosh HD' : (lastTab.path.split('/').filter(Boolean).pop() || 'Macintosh HD')),
    history: lastTab.history && lastTab.history.length ? lastTab.history : [lastTab.path],
    historyIdx: typeof lastTab.historyIdx === 'number' ? lastTab.historyIdx : (lastTab.history ? lastTab.history.length - 1 : 0),
  };
  tabs.push(tab);
  switchTab(tab.id);
  setTimeout(() => {
    const list = document.getElementById('tab-list');
    if (list) list.scrollLeft = list.scrollWidth;
  }, 20);
}

function closeTab(tabId, e) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  const idx = tabs.findIndex(t => t.id === tabId);
  if (idx === -1) return;
  const closingTab = tabs[idx];
  closedTabsStack.push({
    path: closingTab.path,
    title: closingTab.title,
    history: closingTab.history ? [...closingTab.history] : [closingTab.path],
    historyIdx: closingTab.historyIdx || 0,
  });
  if (closedTabsStack.length > 30) closedTabsStack.shift();

  tabs.splice(idx, 1);
  if (tabs.length === 0) {
    activeTabId = null;
    state.currentPath = null;
    state.entries = [];
    state.treeItems = [];
    state.selectedFile = null;
    state.selectedItems.clear();
    hidePreview();
    window.api.watchDir && window.api.watchDir('');
    document.getElementById('gallery-view')?.classList.add('hidden');
    const galleryHero = document.getElementById('gallery-hero-preview');
    if (galleryHero) galleryHero.innerHTML = '';
    document.getElementById('file-list')?.classList.remove('hidden');
    renderTabs();
    saveSession();
    updateHistoryButtons();
    showWelcomeScreen();
  } else {
    if (activeTabId === tabId) {
      const newIdx = Math.max(0, idx - 1);
      switchTab(tabs[newIdx].id);
    } else {
      renderTabs();
      saveSession();
    }
  }
}

function showWelcomeScreen() {
  const listEl = document.getElementById('file-list');
  const bc = document.getElementById('breadcrumb');
  const titleEl = document.getElementById('toolbar-folder-title');
  if (titleEl) titleEl.textContent = 'FinderView';
  if (bc) bc.innerHTML = `<span class="bc-item bc-last" style="color:var(--t3);font-style:italic;">${escapeHTML(t('noActiveTab'))}</span>`;
  
  if (listEl) {
    listEl.innerHTML = `
      <div class="empty-state welcome-hub" style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;text-align:center;padding:40px 20px;user-select:none;">
        <div class="welcome-icon" style="font-size:52px;margin-bottom:12px;opacity:0.9;">✦</div>
        <h2 style="font-size:18px;font-weight:600;color:var(--t1);margin-bottom:6px;text-wrap:balance;">${escapeHTML(t('welcomeTitle'))}</h2>
        <p style="color:var(--t2);font-size:13px;max-width:420px;line-height:1.5;margin-bottom:28px;text-wrap:pretty;">
          ${escapeHTML(t('welcomeSub'))}
        </p>

        <div class="welcome-grid" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:12px;max-width:560px;width:100%;margin-bottom:24px;">
          ${state.homeDirs.home ? `
            <div class="welcome-card" data-path="${escapeHTML(state.homeDirs.home)}">
              <span class="welcome-card-icon">🏠</span>
              <span class="welcome-card-title">${escapeHTML(t('home'))}</span>
            </div>
          ` : ''}
          ${state.homeDirs.desktop ? `
            <div class="welcome-card" data-path="${escapeHTML(state.homeDirs.desktop)}">
              <span class="welcome-card-icon">🖥️</span>
              <span class="welcome-card-title">${escapeHTML(t('desktop'))}</span>
            </div>
          ` : ''}
          ${state.homeDirs.downloads ? `
            <div class="welcome-card" data-path="${escapeHTML(state.homeDirs.downloads)}">
              <span class="welcome-card-icon">📥</span>
              <span class="welcome-card-title">${escapeHTML(t('downloads'))}</span>
            </div>
          ` : ''}
          ${state.homeDirs.documents ? `
            <div class="welcome-card" data-path="${escapeHTML(state.homeDirs.documents)}">
              <span class="welcome-card-icon">📄</span>
              <span class="welcome-card-title">${escapeHTML(t('documents'))}</span>
            </div>
          ` : ''}
          ${state.icloudPath ? `
            <div class="welcome-card" data-path="${escapeHTML(state.icloudPath)}">
              <span class="welcome-card-icon">☁️</span>
              <span class="welcome-card-title">iCloud</span>
            </div>
          ` : ''}
          <div class="welcome-card" id="welcome-card-browse">
            <span class="welcome-card-icon">📂</span>
            <span class="welcome-card-title">${escapeHTML(t('browse'))}</span>
          </div>
        </div>

        <div style="font-size:11px;color:var(--t3);display:flex;align-items:center;gap:14px;">
          <span><kbd style="padding:2px 5px;background:var(--bg-card);border:1px solid var(--border);border-radius:4px;">⌘ + T</kbd> ${escapeHTML(t('newTabShort'))}</span>
          <span><kbd style="padding:2px 5px;background:var(--bg-card);border:1px solid var(--border);border-radius:4px;">⌘ + K</kbd> ${escapeHTML(t('diskToolsShort'))}</span>
        </div>
      </div>
    `;

    listEl.querySelectorAll('.welcome-card[data-path]').forEach(card => {
      card.addEventListener('click', () => {
        const p = card.dataset.path;
        if (p) openNewTab(p);
      });
    });

    document.getElementById('welcome-card-browse')?.addEventListener('click', async () => {
      const selected = await window.api.openFolderDialog();
      if (selected) openNewTab(selected);
    });
  }

  const statusEl = document.getElementById('status-text');
  if (statusEl) statusEl.textContent = t('noActiveTab');
}

function getDroppedPaths(e) {
  const paths = [];
  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
    for (let i = 0; i < e.dataTransfer.files.length; i++) {
      const f = e.dataTransfer.files[i];
      if (f && f.path) paths.push(f.path);
    }
  }
  if (!paths.length && e.dataTransfer.types.includes('application/json')) {
    try {
      const raw = e.dataTransfer.getData('application/json');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) paths.push(...parsed);
      }
    } catch (_) {}
  }
  if (!paths.length) {
    const raw = e.dataTransfer.getData('text/plain');
    if (raw) {
      const lines = raw.split(/[\r\n]+/).map(s => s.trim()).filter(s => s.startsWith('/'));
      if (lines.length) paths.push(...lines);
    }
  }
  return Array.from(new Set(paths));
}

function switchTab(tabId) {
  activeTabId = tabId;
  const tab = tabs.find(t => t.id === tabId);
  if (!tab) return;
  renderTabs();
  saveSession();
  updateHistoryButtons();
  navigateTo(tab.path, false, false);
}

function renderTabs() {
  const tabBar = document.getElementById('tab-bar');
  const tabList = document.getElementById('tab-list');
  if (!tabList) return;
  tabList.innerHTML = '';
  if (tabBar) tabBar.classList.toggle('single-tab', tabs.length <= 1);

  tabs.forEach((tab, tabIdx) => {
    const tabEl = document.createElement('div');
    tabEl.className = 'tab-item' + (tab.id === activeTabId ? ' active' : '');
    tabEl.dataset.tabIdx = tabIdx;

    const iconSvg = tab.path.endsWith('.Trash')
      ? sidebarIconSVG('🗑️')
      : sidebarIconSVG('📁');
    const displayTitle = tab.path.endsWith('.Trash') ? t('trash') : tab.title;

    tabEl.innerHTML = `
      <span class="tab-icon">${iconSvg}</span>
      <span class="tab-title">${escapeHTML(displayTitle)}</span>
      <button type="button" class="tab-close" title="${escapeHTML(t('tipCloseTab'))}" draggable="false">✕</button>
    `;

    let suppressTabClick = false;

    tabEl.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('.tab-close')) return;
      if (tabs.length <= 1) return;

      const startX = e.clientX;
      let dragging = false;
      let dropTargetEl = null;
      let insertAfter = false;

      const clearIndicators = () => {
        tabList.querySelectorAll('.tab-item.tab-drop-left, .tab-item.tab-drop-right').forEach(x => {
          x.classList.remove('tab-drop-left', 'tab-drop-right');
        });
      };

      const onMouseMove = (ev) => {
        if (!dragging && Math.abs(ev.clientX - startX) > 6) {
          dragging = true;
          suppressTabClick = true;
          tabEl.classList.add('dragging');
          document.body.style.cursor = 'grabbing';
          document.body.style.userSelect = 'none';
        }
        if (!dragging) return;

        clearIndicators();
        dropTargetEl = null;
        const tabItems = Array.from(tabList.querySelectorAll('.tab-item'));
        for (const item of tabItems) {
          const rect = item.getBoundingClientRect();
          if (ev.clientX >= rect.left && ev.clientX <= rect.right) {
            if (item !== tabEl) {
              dropTargetEl = item;
              insertAfter = ev.clientX >= rect.left + rect.width / 2;
              item.classList.add(insertAfter ? 'tab-drop-right' : 'tab-drop-left');
            }
            break;
          }
        }
      };

      const onMouseUp = () => {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        clearIndicators();
        tabEl.classList.remove('dragging');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';

        if (dragging && dropTargetEl && dropTargetEl !== tabEl) {
          const src = parseInt(tabEl.dataset.tabIdx, 10);
          let dst = parseInt(dropTargetEl.dataset.tabIdx, 10);
          if (!isNaN(src) && !isNaN(dst)) {
            if (insertAfter) dst += 1;
            if (src < dst) dst -= 1;
            if (dst !== src) {
              const [moved] = tabs.splice(src, 1);
              tabs.splice(dst, 0, moved);
              saveSession();
              renderTabs();
            }
          }
        }
        if (dragging) {
          setTimeout(() => { suppressTabClick = false; }, 0);
        }
      };

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });

    tabEl.addEventListener('click', (e) => {
      if (e.target.closest('.tab-close')) return;
      if (suppressTabClick) { suppressTabClick = false; return; }
      switchTab(tab.id);
    });

    // Middle-click (wheel click) on tab to close it
    tabEl.addEventListener('auxclick', (e) => {
      if (e.button === 1) {
        e.preventDefault();
        e.stopPropagation();
        closeTab(tab.id, e);
      }
    });

    const closeBtn = tabEl.querySelector('.tab-close');
    if (closeBtn) {
      closeBtn.addEventListener('mousedown', (e) => {
        e.stopPropagation();
      });
      closeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeTab(tab.id, e);
      });
    }

    // Drag & Drop on Tab (Hover to switch + Drop to move/copy)
    tabEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
      tabEl.classList.add('drag-over');

      if (tab.id !== activeTabId && !tabEl._hoverTimer) {
        tabEl._hoverTimer = setTimeout(() => {
          switchTab(tab.id);
        }, 400);
      }
    });

    tabEl.addEventListener('dragleave', () => {
      tabEl.classList.remove('drag-over');
      if (tabEl._hoverTimer) {
        clearTimeout(tabEl._hoverTimer);
        tabEl._hoverTimer = null;
      }
    });

    tabEl.addEventListener('drop', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      tabEl.classList.remove('drag-over');
      if (tabEl._hoverTimer) {
        clearTimeout(tabEl._hoverTimer);
        tabEl._hoverTimer = null;
      }

      const paths = getDroppedPaths(e);
      const valid = paths.filter(p => p !== tab.path);
      if (valid.length) {
        const action = e.altKey ? 'copy' : 'move';
        const res = await safeFileTransfer(action, valid, tab.path);
        if (!res?.cancelled && !res?.error) {
          if (action === 'move') {
            valid.forEach(p => dropStackPaths.delete(p));
            updateDropStack();
          }
          await reloadCurrentDir();
        }
      }
    });

    tabList.appendChild(tabEl);
  });
}

async function navigateTo(dirPath, updateTab = true, pushHistory = true) {
  if (!dirPath) return;
  const activeTab = tabs.find(t => t.id === activeTabId);
  if (!activeTab) {
    openNewTab(dirPath);
    return;
  }
  state.currentPath   = dirPath;
  _folderSizeJobId++;
  state.selectedFile  = null;
  state.selectedItems.clear();
  state.focusedIdx    = -1;
  state.searchQuery   = '';
  state.editorEntry   = null;
  state.editorModified= false;

  if (activeTab) {
    if (updateTab) {
      activeTab.path = dirPath;
      activeTab.title = dirPath === '/' ? 'Macintosh HD' : (dirPath.endsWith('.Trash') ? t('trash') : (dirPath.split('/').filter(Boolean).pop() || 'Macintosh HD'));
      renderTabs();
      saveSession();
    }
    if (pushHistory) {
      if (!activeTab.history) { activeTab.history = [dirPath]; activeTab.historyIdx = 0; }
      else {
        if (activeTab.history[activeTab.historyIdx] !== dirPath) {
          activeTab.history = activeTab.history.slice(0, activeTab.historyIdx + 1);
          activeTab.history.push(dirPath);
          activeTab.historyIdx = activeTab.history.length - 1;
        }
      }
    }
    updateHistoryButtons();
  }

  window.api.watchDir?.(dirPath);

  clearSearch();
  hidePreview();
  renderBreadcrumb(dirPath);
  renderColHeaders();
  trackNavigationStats(dirPath);
  if (state.viewMode === 'gallery') {
    await renderGalleryView(dirPath);
  } else if (document.startViewTransition) {
    let p;
    const vt = document.startViewTransition(() => {
      p = renderFileList(dirPath);
      return p;
    });
    if (p) await p;
    else if (vt?.updateCallbackDone) await vt.updateCallbackDone.catch(() => {});
  } else {
    await renderFileList(dirPath);
  }
}

function renderBreadcrumb(dirPath) {
  const titleEl = document.getElementById('toolbar-folder-title');
  if (titleEl && dirPath) {
    const folderLabel = dirPath === '/'
      ? 'Macintosh HD'
      : (dirPath.endsWith('.Trash') ? t('trash') : (dirPath.split('/').filter(Boolean).pop() || 'Macintosh HD'));
    titleEl.textContent = folderLabel;
  }

  const bc=document.getElementById('breadcrumb');
  if(!bc || !dirPath) return;
  bc.innerHTML='';
  const parts=dirPath.split('/').filter(Boolean);
  const paths=parts.map((_,i)=>'/'+parts.slice(0,i+1).join('/'));
  
  const root=document.createElement('span');
  root.className='bc-item';
  root.innerHTML=`<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" style="opacity:.7"><rect x="2" y="3" width="12" height="10" rx="2"/><circle cx="11" cy="10" r="1" fill="currentColor"/></svg><span>Macintosh HD</span>`;
  root.title='/';
  root.addEventListener('click',()=>navigateTo('/'));
  bc.appendChild(root);

  paths.forEach((p,i)=>{
    const sep=document.createElement('span');
    sep.className='bc-sep';
    sep.textContent='›';
    bc.appendChild(sep);

    const isTrash = parts[i] === '.Trash';
    const label = isTrash ? t('trash') : parts[i];

    const el=document.createElement('span');
    el.className=`bc-item${i===paths.length-1?' bc-last':''}`;
    el.textContent=label;
    el.title=p;
    if(i<paths.length-1) el.addEventListener('click',()=>navigateTo(p));
    bc.appendChild(el);
  });
  
  // Auto-scroll to end so current location is in view
  setTimeout(() => { bc.scrollLeft = bc.scrollWidth; }, 10);
}

/* ═══════════════════════════════════════════════════════════════════════════
   VS CODE–STYLE TREE VIEW
   ═══════════════════════════════════════════════════════════════════════════ */
let _navJobId = 0;
let _searchJobId = 0;

async function renderFileList(dirPath) {
  const navJob = ++_navJobId;
  const listEl=document.getElementById('file-list'); listEl.innerHTML='';
  // Show skeleton
  for(let i=0;i<10;i++){const sk=document.createElement('div');sk.className='skeleton-row';sk.innerHTML=`<div class="skel skel-icon"></div><div class="skel skel-name" style="width:${80+Math.random()*140}px"></div><div class="skel skel-meta"></div>`;listEl.appendChild(sk);}
  // Fetch
  const raw=await window.api.readdir(dirPath, state.showHidden);
  if (navJob !== _navJobId || state.currentPath !== dirPath) return;
  state.entries=(raw&&!raw.error)?raw:[];
  // Build flat tree items from root entries
  const sorted=sortAndFilterEntries(state.entries);
  state.treeItems=sorted.map(e=>({entry:e,level:0,expanded:false,childrenLoaded:false,children:[]}));
  renderTreeView(listEl);
  updateStatus();
}

function rerenderTree() {
  const listEl=document.getElementById('file-list');
  if(!listEl) return;
  
  if (state.searchQuery && state.searchResults) {
    const sorted = sortAndFilterEntries(state.searchResults);
    state.treeItems = sorted.map(e => ({entry: e, level: 0, expanded: false, childrenLoaded: false, children: []}));
    renderTreeView(listEl);
    updateStatus();
    return;
  }

  const sorted=sortAndFilterEntries(state.entries);
  function rebuild(entries,level) {
    const items=[];
    entries.forEach(e=>{
      const prev=state.treeItems.find(t=>t.entry.fullPath===e.fullPath&&t.level===level);
      const item={entry:e,level,expanded:prev?.expanded||false,childrenLoaded:prev?.childrenLoaded||false,children:prev?.children||[]};
      items.push(item);
      if(item.expanded&&item.childrenLoaded&&item.children.length) items.push(...rebuild(sortAndFilterEntries(item.children),level+1));
    });
    return items;
  }
  state.treeItems=rebuild(sorted,0);
  renderTreeView(listEl);
  updateStatus();
}

function rerenderActiveView() {
  if (state.viewMode === 'gallery') return renderGalleryView(state.currentPath);
  rerenderTree();
}

let _folderSizeJobId = 0;
const _folderSizeCache = new Map();

function scheduleFolderSizes(listEl, dirPaths, jobId, expectedPath) {
  if (!dirPaths.length || typeof window.api?.folderSize !== 'function') return;
  const CONCURRENCY = 3;
  let cursor = 0;
  let anyNewlyComputed = false;

  async function worker() {
    while (cursor < dirPaths.length) {
      if (jobId !== _folderSizeJobId || state.currentPath !== expectedPath) return;
      const dirPath = dirPaths[cursor++];
      let bytes = _folderSizeCache.get(dirPath);
      if (bytes === undefined) {
        try {
          bytes = await window.api.folderSize(dirPath);
        } catch (_) {
          bytes = null;
        }
        if (jobId !== _folderSizeJobId || state.currentPath !== expectedPath) return;
        if (typeof bytes === 'number' && Number.isFinite(bytes)) {
          _folderSizeCache.set(dirPath, bytes);
          anyNewlyComputed = true;
        }
      }
      if (jobId !== _folderSizeJobId || state.currentPath !== expectedPath) return;
      const cells = listEl.querySelectorAll(`.col-size[data-folder-size-path="${CSS.escape(dirPath)}"]`);
      cells.forEach(cell => {
        cell.classList.remove('col-size-pending');
        if (typeof bytes === 'number' && Number.isFinite(bytes)) {
          cell.textContent = formatSize(bytes);
        }
      });
    }
  }

  const workerCount = Math.min(CONCURRENCY, dirPaths.length);
  const workers = [];
  for (let w = 0; w < workerCount; w++) {
    workers.push(worker());
  }
  Promise.all(workers).then(() => {
    if (anyNewlyComputed && state.sort.col === 'size' && jobId === _folderSizeJobId && state.currentPath === expectedPath) {
      rerenderTree();
    }
  });
}

function renderTreeView(listEl) {
  listEl.innerHTML='';
  const folderSizeJobId = ++_folderSizeJobId;
  const expectedPath = state.currentPath;
  const shouldComputeFolderSizes = state.viewMode !== 'grid' && state.visibleCols.includes('size');
  const pendingFolderSet = new Set();

  if (!state.entries.length) {
    if (state.currentPath && state.currentPath.endsWith('.Trash')) {
      listEl.innerHTML = `
        <div class="empty-state trash-hub" style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;text-align:center;padding:30px;">
          <div class="es-icon" style="font-size:56px;margin-bottom:12px;">🗑️</div>
          <h2 style="font-size:16px;font-weight:600;color:var(--t1);margin-bottom:6px;text-wrap:balance;">${escapeHTML(t('trashMac'))}</h2>
          <p style="color:var(--t2);max-width:380px;font-size:12px;line-height:1.5;margin-bottom:20px;text-wrap:pretty;">
            ${escapeHTML(t('trashDesc'))}
          </p>
          <div style="display:flex;gap:10px;">
            <button id="btn-open-mac-trash" class="brm-btn brm-btn-pri" style="padding:7px 16px;font-size:12px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
              <span>🪟</span> ${escapeHTML(t('openInFinder'))}
            </button>
            <button id="btn-empty-mac-trash" class="brm-btn brm-btn-sec" style="padding:7px 16px;font-size:12px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
              <span>🧹</span> ${escapeHTML(t('emptyTrash'))}
            </button>
          </div>
          <p style="font-size:11px;color:var(--t3);margin-top:24px;">
            💡 ${escapeHTML(t('trashTip'))}
          </p>
        </div>
      `;
      document.getElementById('btn-open-mac-trash')?.addEventListener('click', () => window.api.openTrash());
      document.getElementById('btn-empty-mac-trash')?.addEventListener('click', async () => {
        if (confirm(t('confirmEmptyTrash'))) {
          const res = await window.api.emptyTrash();
          if (res?.error) {
            showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
          } else {
            showToast(t('toastTrashEmptied'), 'success');
            await reloadCurrentDir();
          }
        }
      });
      return;
    }
    listEl.innerHTML=`<div class="empty-state"><div class="es-icon">🔒</div><p>${escapeHTML(t('noAccessOrEmpty'))}</p></div>`;
    return;
  }
  if (!state.treeItems.length) {
    const msg = state.searchQuery
      ? `${escapeHTML(t('noResultsFor'))} "<strong>${escapeHTML(state.searchQuery)}</strong>"`
      : (state.tagFilter ? escapeHTML(t('noTagMatches')) : escapeHTML(t('emptyFolder')));
    listEl.innerHTML=`<div class="empty-state"><div class="es-icon">📂</div><p>${msg}</p></div>`; return;
  }

  let _renderId = Date.now();
  listEl._renderId = _renderId;
  let i = 0;
  const CHUNK_SIZE = 100;
  function nextChunk() {
    if (listEl._renderId !== _renderId) return;
    const frag = document.createDocumentFragment();
    const end = Math.min(i + CHUNK_SIZE, state.treeItems.length);
    for (; i < end; i++) {
      const item = state.treeItems[i];
      const visualIdx = i;

      const {entry,level}=item;
      const el=document.createElement('div');
      el.className='file-item'; el.dataset.path=entry.fullPath; el.dataset.isdir=entry.isDir;
      el.style.setProperty('--row-idx',Math.min(visualIdx,40));
      el.setAttribute('role','option'); el.setAttribute('aria-label',entry.name);
      const tag=state.fileTags[entry.fullPath]; if(tag) el.dataset.tag=tag;
      if(state.selectedFile?.fullPath===entry.fullPath) el.classList.add('selected');
      if(state.selectedItems.has(entry.fullPath)) el.classList.add('multi-selected');

      /* Chevron for folders / spacer for files */
      const chevEl=document.createElement('span'); chevEl.className='tree-chevron';
      if(entry.isDir) {
        chevEl.innerHTML=item.expanded?svgChevDown():svgChevRight();
        chevEl.addEventListener('click',(e)=>{e.stopPropagation();toggleFolder(item,listEl);});
        chevEl.addEventListener('dblclick',(e)=>{e.stopPropagation();});
      }

      /* Icon */
      const iconEl=document.createElement('span'); iconEl.className='file-icon';
      if(state.viewMode==='grid' && !entry.isDir) {
        if(isImage(entry.name)) {
          iconEl.innerHTML = `<img src="${escapeHTML(mediaUrl(entry.fullPath))}" loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:4px;" onerror="this.parentElement.innerHTML='${fileIcon(entry.name,false)}'"/>`;
        } else if(isVideo(entry.name)) {
          iconEl.innerHTML = `<video src="${escapeHTML(mediaUrl(entry.fullPath))}#t=0.1" preload="metadata" muted playsinline style="width:100%;height:100%;object-fit:cover;border-radius:4px;" onerror="this.parentElement.innerHTML='${fileIcon(entry.name,false)}'"></video>`;
        } else {
          iconEl.textContent=fileIcon(entry.name,entry.isDir);
        }
      } else if (entry.isDir) {
        iconEl.innerHTML = macFolderSVG();
      } else {
        iconEl.textContent=fileIcon(entry.name,entry.isDir);
      }

      /* Tag dot */
      const dot=document.createElement('span'); dot.className='file-tag-dot';

      /* In grid mode, icon is at top level */
      if (state.viewMode === 'grid') {
        el.appendChild(iconEl);
      }

      /* Columns */
      state.visibleCols.forEach(colId=>{
        const def=COL_DEFS.find(c=>c.id===colId); if(!def) return;
        const col=document.createElement('span');
        col.className=`file-col col-${colId}`;

        if (colId === 'name') {
          if (state.viewMode !== 'grid') {
            col.style.paddingLeft = (6 + level * 16) + 'px';
            col.appendChild(chevEl);
            col.appendChild(iconEl);
            col.appendChild(dot);
            const nameSpan = document.createElement('span');
            nameSpan.className = 'file-name-text';
            nameSpan.textContent = entry.name;
            col.appendChild(nameSpan);
          } else {
            col.textContent = entry.name;
          }
        } else if (colId === 'size' && entry.isDir && shouldComputeFolderSizes) {
          col.dataset.folderSizePath = entry.fullPath;
          if (_folderSizeCache.has(entry.fullPath)) {
            col.textContent = formatSize(_folderSizeCache.get(entry.fullPath));
          } else {
            col.textContent = '—';
            col.classList.add('col-size-pending');
            pendingFolderSet.add(entry.fullPath);
          }
        } else {
          col.textContent = colValue(colId, entry);
        }
        el.appendChild(col);
      });

      /* Drag and Drop to Move/Copy */
      el.draggable = true;
      el.addEventListener('dragstart', (e) => {
        if(!state.selectedItems.has(entry.fullPath)) {
          state.selectedItems.clear(); state.selectedItems.add(entry.fullPath); state.selectedFile=entry;
          document.querySelectorAll('.file-item.selected,.file-item.multi-selected').forEach(x=>x.classList.remove('selected','multi-selected'));
          el.classList.add('selected');
        }
        const selectedList = Array.from(state.selectedItems);
        const payload = JSON.stringify(selectedList);
        e.dataTransfer.setData('application/json', payload);
        e.dataTransfer.setData('text/plain', selectedList.join('\n'));
        e.dataTransfer.setData('text/uri-list', selectedList.map(p => 'file://' + encodeURI(p)).join('\r\n'));
        e.dataTransfer.effectAllowed = 'copyMove';
        e.dataTransfer.setDragImage(el, 20, 14);
      });
      if (entry.isDir) {
        el.classList.add('is-dir');
        el.addEventListener('dragover', (e) => {
          e.preventDefault(); e.stopPropagation();
          e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
          el.classList.add('drag-over');
        });
        el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
        el.addEventListener('drop', async (e) => {
          e.preventDefault(); e.stopPropagation();
          el.classList.remove('drag-over');
          try {
            const paths = getDroppedPaths(e);
            const valid = paths.filter(p => p !== entry.fullPath);
            if(valid.length) {
              const action = e.altKey ? 'copy' : 'move';
              const res = await safeFileTransfer(action, valid, entry.fullPath);
              if (!res?.cancelled && !res?.error) {
                if (action === 'move') {
                  valid.forEach(p => dropStackPaths.delete(p));
                  updateDropStack();
                }
                await reloadCurrentDir();
              }
            }
          } catch(err) {}
        });
      }

      /* Click — VS Code style: folder expands, file shows content */
      el.addEventListener('click',(e)=>{
        if(e.metaKey||e.ctrlKey) { toggleMultiSelect(el,entry); return; }
        if(e.shiftKey&&state.focusedIdx>=0) { rangeSelect(visualIdx,listEl); return; }
        state.selectedItems.clear();
        state.selectedItems.add(entry.fullPath);
        document.querySelectorAll('.file-item.multi-selected').forEach(x=>x.classList.remove('multi-selected'));

        if(entry.isDir) {
          // Apple Finder behavior: single click selects folder (chevron arrow toggles inline expand)
          selectTreeItem(el,item,visualIdx); if(!qlOverlay.classList.contains('hidden')) openQuickLook(entry);
          showFolderPreview(entry);
        } else {
          selectTreeItem(el,item,visualIdx); if(!qlOverlay.classList.contains('hidden')) openQuickLook(entry);
          // Single click on file: open inline editor / preview in right panel
          showFileContent(entry);
        }
      });

      /* Double-click: navigate folder or open file externally */
      el.addEventListener('dblclick',()=>{
        if(entry.isDir) navigateTo(entry.fullPath);
        else window.api.openFile(entry.fullPath);
      });

      el.addEventListener('contextmenu',(e)=>{
        e.preventDefault(); e.stopPropagation();
        if(!state.selectedItems.has(entry.fullPath)) {
          state.selectedItems.clear(); state.selectedItems.add(entry.fullPath); state.selectedFile=entry;
          document.querySelectorAll('.file-item.selected,.file-item.multi-selected').forEach(x=>x.classList.remove('selected','multi-selected'));
          el.classList.add('selected');
        }
        showFileCtx(e.clientX,e.clientY,entry);
      });
      frag.appendChild(el);
    }
    listEl.appendChild(frag);
    if (i < state.treeItems.length) {
      requestAnimationFrame(nextChunk);
    } else if (pendingFolderSet.size > 0) {
      scheduleFolderSizes(listEl, Array.from(pendingFolderSet), folderSizeJobId, expectedPath);
    }
  }
  nextChunk();

  if (!listEl._listenersBound) {
    listEl._listenersBound = true;
    listEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
    });
    listEl.addEventListener('drop', async (e) => {
      if (e.target === listEl || e.target.classList.contains('empty-state')) {
        e.preventDefault();
        e.stopPropagation();
        const paths = getDroppedPaths(e);
        const valid = paths.filter(p => p !== state.currentPath && window.api.dirname(p) !== state.currentPath);
        if (valid.length && state.currentPath) {
          const action = e.altKey ? 'copy' : 'move';
          const res = await safeFileTransfer(action, valid, state.currentPath);
          if (!res?.cancelled && !res?.error) {
            if (action === 'move') {
              valid.forEach(p => dropStackPaths.delete(p));
              updateDropStack();
            }
            await reloadCurrentDir();
          }
        }
      }
    });

    // Right-click on empty space
    listEl.addEventListener('contextmenu',(e)=>{
      if(e.target===listEl){
        e.preventDefault(); e.stopPropagation();
        state.selectedItems.clear();
        state.selectedFile = null;
        document.querySelectorAll('.file-item.selected,.file-item.multi-selected').forEach(x=>x.classList.remove('selected','multi-selected'));
        hidePreview(); updateStatus();
        window.api.showContextMenu({
          isDir: true,
          canPaste: !!(window._clipboard && window._clipboard.paths.length > 0),
          itemCount: 0,
          lang: state.lang || 'es',
          isArchive: false,
          currentTag: null,
        });
      }
    });

    // Click on empty space = deselect
    listEl.addEventListener('click',(e)=>{
      if(e.target===listEl){
        document.querySelectorAll('.file-item.selected,.file-item.multi-selected').forEach(x=>x.classList.remove('selected','multi-selected'));
        state.selectedFile=null;state.selectedItems.clear();state.focusedIdx=-1;
        hidePreview();updateStatus();
      }
    },{passive:true});
  }
  listEl.tabIndex=0;
}

/* Toggle folder expand/collapse in the tree */
async function toggleFolder(item, listEl) {
  const idx=state.treeItems.indexOf(item); if(idx<0) return;

  if(item.expanded) {
    // Collapse — remove all descendants
    item.expanded=false;
    let end=idx+1;
    while(end<state.treeItems.length&&state.treeItems[end].level>item.level) end++;
    state.treeItems.splice(idx+1,end-idx-1);
  } else {
    // Expand — load children if needed
    item.expanded=true;
    if(!item.childrenLoaded){
      const raw=await window.api.readdir(item.entry.fullPath, state.showHidden);
      item.children=(raw&&!raw.error)?raw:[];
      item.childrenLoaded=true;
    }
    const childEntries=sortAndFilterEntries(item.children);
    const childItems=childEntries.map(e=>({entry:e,level:item.level+1,expanded:false,childrenLoaded:false,children:[]}));
    state.treeItems.splice(idx+1,0,...childItems);
  }
  renderTreeView(listEl);
}

function selectTreeItem(el, item, visualIdx) {
  document.querySelectorAll('.file-item.selected').forEach(x=>x.classList.remove('selected'));
  el.classList.add('selected');
  state.selectedFile=item.entry; state.focusedIdx=visualIdx;
  updateStatus();
}

function toggleMultiSelect(el, entry) {
  if(state.selectedItems.has(entry.fullPath)){state.selectedItems.delete(entry.fullPath);el.classList.remove('multi-selected','selected');}
  else{state.selectedItems.add(entry.fullPath);el.classList.add('multi-selected');}
  updateStatus();
}
function rangeSelect(toIdx, listEl) {
  const all=[...listEl.querySelectorAll('.file-item')];
  const start=Math.min(state.focusedIdx,toIdx); const end=Math.max(state.focusedIdx,toIdx);
  state.selectedItems.clear();
  all.forEach(x=>x.classList.remove('multi-selected'));
  all.slice(start,end+1).forEach(x=>{state.selectedItems.add(x.dataset.path);x.classList.add('multi-selected');});
  updateStatus();
}

function moveSelection(delta) {
  const listEl = document.getElementById('file-list');
  const items  = [...listEl.querySelectorAll('.file-item')];
  if (!items.length) return;
  const newIdx = Math.max(0, Math.min(items.length - 1, state.focusedIdx + delta));
  const el     = items[newIdx];
  const item   = state.treeItems[newIdx];
  if (!el || !item) return;

  document.querySelectorAll('.file-item.selected').forEach(x => x.classList.remove('selected'));
  document.querySelectorAll('.file-item.multi-selected').forEach(x => x.classList.remove('multi-selected'));
  state.selectedItems.clear();
  state.selectedItems.add(item.entry.fullPath);
  el.classList.add('selected');
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  state.selectedFile = item.entry;
  state.focusedIdx   = newIdx;

  // If Quick Look is open → update the preview with the new file
  if (!qlOverlay.classList.contains('hidden')) {
    if (!item.entry.isDir) openQuickLook(item.entry);
    // if it's a dir, close QL
    else closeQuickLook();
  } else {
    showFileContent(item.entry);
  }
  updateStatus();
}

function updateStatus() {
  const textEl=document.getElementById('status-text');
  if (!textEl) return;
  const rootCount = state.viewMode === 'gallery'
    ? _galleryEntries.length
    : state.treeItems.filter(item=>item.level===0).length;
  const mc=state.selectedItems.size;
  if(mc>0) {
    textEl.innerHTML=`${rootCount} ${escapeHTML(rootCount===1?t('statusItem'):t('statusItems'))} <span class="sel-badge">${mc} ${escapeHTML(t('statusSelected'))}</span>`;
  } else if(state.selectedFile) {
    const e=state.selectedFile;
    textEl.textContent=e.isDir?`📁 ${e.name}`:(`${e.name} — ${formatSize(e.size)}`);
  } else {
    const filtered = (state.searchQuery || state.smartFilter || state.tagFilter) ? ` ${t('statusFiltered')}` : '';
    textEl.textContent=`${rootCount} ${rootCount===1?t('statusItem'):t('statusItems')}${filtered}`;
    document.getElementById('status-hint').textContent='';
  }
  if(state.selectedFile&&!state.selectedFile.isDir) {
    document.getElementById('status-hint').textContent=t('statusHint');
  }
}

/* SVG helpers */
function svgChevRight() { return `<svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M3.5 2L7 5L3.5 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }
function svgChevDown()  { return `<svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 3.5L5 7L8 3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }

/* ═══════════════════════════════════════════════════════════════════════════
   FILE CONTENT PANEL (inline editor + preview, like VS Code)
   ═══════════════════════════════════════════════════════════════════════════ */
async function showFileContent(entry) {
  // Show preview panel
  document.getElementById('preview-panel')?.classList.remove('hidden');
  document.getElementById('preview-divider')?.classList.remove('hidden');
  document.getElementById('btn-toggle-preview')?.classList.add('active');

  if (entry.isDir) { showFolderPreview(entry); return; }

  // Text files → inline editable editor
  if (isText(entry.name)) { await showTextEditor(entry); return; }

  // Audio files → modern audio player card
  if (isAudio(entry.name)) { await showAudioPreview(entry); return; }

  // Images, PDF, video, other → preview info
  showFilePreview(entry);
}

/* ── XSS-Safe Zero-Dependency Markdown Renderer ────────────────────────────── */
function renderMarkdownSafe(mdText) {
  // ALWAYS escape raw HTML first so zero untrusted markup can survive
  const escaped = escapeHTML(String(mdText ?? '').replace(/\r\n?/g, '\n'));
  const codeBlocks = [];

  // Extract fenced code blocks before line/inline parsing
  const withPlaceholders = escaped.replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre class="md-code-block"><code>${code.replace(/\n$/, '')}</code></pre>`);
    return `\n@@MD_CODE_${idx}@@\n`;
  });

  function formatInline(str) {
    const inlineCodes = [];
    let out = str.replace(/`([^`\n]+)`/g, (_, code) => {
      const idx = inlineCodes.length;
      inlineCodes.push(`<code class="md-inline-code">${code}</code>`);
      return `@@MD_INLINE_${idx}@@`;
    });
    out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    out = out.replace(/(^|[^\w])_([^_\n]+)_(?=[^\w]|$)/g, '$1<em>$2</em>');
    out = out.replace(/@@MD_INLINE_(\d+)@@/g, (_, i) => inlineCodes[Number(i)] || '');
    return out;
  }

  const lines = withPlaceholders.split('\n');
  const htmlParts = [];
  let paraBuf = [];
  let listType = null; // 'ul' | 'ol'
  let listItems = [];
  let quoteBuf = [];

  function flushPara() {
    if (!paraBuf.length) return;
    htmlParts.push(`<p>${formatInline(paraBuf.join('<br>'))}</p>`);
    paraBuf = [];
  }
  function flushList() {
    if (!listItems.length) return;
    htmlParts.push(`<${listType} class="md-list">${listItems.join('')}</${listType}>`);
    listItems = [];
    listType = null;
  }
  function flushQuote() {
    if (!quoteBuf.length) return;
    htmlParts.push(`<blockquote class="md-quote"><p>${formatInline(quoteBuf.join('<br>'))}</p></blockquote>`);
    quoteBuf = [];
  }
  function flushAll() {
    flushPara();
    flushList();
    flushQuote();
  }

  for (const rawLine of lines) {
    const line = rawLine;
    const trimmed = line.trim();

    if (!trimmed) {
      flushAll();
      continue;
    }

    const codeMatch = trimmed.match(/^@@MD_CODE_(\d+)@@$/);
    if (codeMatch) {
      flushAll();
      htmlParts.push(codeBlocks[Number(codeMatch[1])] || '');
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      flushAll();
      htmlParts.push('<hr class="md-hr" />');
      continue;
    }

    const headingMatch = line.match(/^\s*(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushAll();
      const lvl = headingMatch[1].length;
      htmlParts.push(`<h${lvl}>${formatInline(headingMatch[2].trim())}</h${lvl}>`);
      continue;
    }

    const quoteMatch = line.match(/^\s*&gt;\s?(.*)$/);
    if (quoteMatch) {
      flushPara();
      flushList();
      quoteBuf.push(quoteMatch[1]);
      continue;
    }

    const ulMatch = line.match(/^\s*[-*+]\s+(.+)$/);
    if (ulMatch) {
      flushPara();
      flushQuote();
      if (listType && listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(`<li>${formatInline(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = line.match(/^\s*\d+\.\s+(.+)$/);
    if (olMatch) {
      flushPara();
      flushQuote();
      if (listType && listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(`<li>${formatInline(olMatch[1])}</li>`);
      continue;
    }

    flushList();
    flushQuote();
    paraBuf.push(line);
  }

  flushAll();
  return `<div class="md-preview">${htmlParts.join('')}</div>`;
}

/* ── 1-Click SHA-256 Inspector Row Binder ────────────────────────────────── */
function bindInspectorSha256(entry, valElId = 'prev-sha-val', btnElId = 'prev-sha-btn') {
  const btn = document.getElementById(btnElId);
  const valEl = document.getElementById(valElId);
  if (!btn || !valEl || !entry || entry.isDir) return;

  btn.addEventListener('click', async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = t('shaCalculating');
    const res = await window.api.fileSha256(entry.fullPath);
    if (!valEl.isConnected) return;

    const hash = typeof res === 'string' ? res.trim() : (typeof res?.hash === 'string' ? res.hash.trim() : '');
    if (!hash || res?.error) {
      btn.disabled = false;
      btn.textContent = t('shaCalculate');
      showToast(res?.error ? `${t('errorPrefix')}: ${res.error}` : t('shaError'), 'error');
      return;
    }

    const shortHash = hash.length > 22 ? `${hash.slice(0, 12)}…${hash.slice(-8)}` : hash;
    valEl.innerHTML = '';
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'sha-hash-btn';
    copyBtn.title = `${hash}\n${t('shaCopyHint')}`;
    copyBtn.innerHTML = `<span class="sha-hash-text">${escapeHTML(shortHash)}</span><svg width="11" height="11" viewBox="0 0 14 14" fill="none" aria-hidden="true"><rect x="4.5" y="4.5" width="7.5" height="7.5" rx="1.5" stroke="currentColor" stroke-width="1.3"/><path d="M9.5 4.5V2.8A1.3 1.3 0 0 0 8.2 1.5H2.8A1.3 1.3 0 0 0 1.5 2.8v5.4a1.3 1.3 0 0 0 1.3 1.3h1.7" stroke="currentColor" stroke-width="1.3"/></svg>`;
    copyBtn.addEventListener('click', async () => {
      if (window.api?.copyToClipboard) {
        await window.api.copyToClipboard(hash);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(hash).catch(() => {});
      }
      showToast(t('toastShaCopied'), 'success');
    });
    valEl.appendChild(copyBtn);
  });
}

async function showTextEditor(entry) {
  if (_previewAudio) { _previewAudio.pause(); _previewAudio.src = ''; _previewAudio = null; }
  state.editorEntry=entry; state.editorModified=false;
  const inner=document.getElementById('preview-inner');
  const isMd = isMarkdown(entry.name);

  inner.innerHTML=`
    <div class="editor-container">
      <div class="editor-topbar">
        <span class="editor-topbar-icon">${fileIcon(entry.name,false)}</span>
        <span class="editor-topbar-name">${escapeHTML(entry.name)}</span>
        ${isMd ? `
          <div class="md-segmented" role="tablist" aria-label="Markdown">
            <button type="button" class="md-seg-btn active" id="ed-mode-preview" role="tab" aria-selected="true">${escapeHTML(t('mdPreview'))}</button>
            <button type="button" class="md-seg-btn" id="ed-mode-edit" role="tab" aria-selected="false">${escapeHTML(t('mdEdit'))}</button>
          </div>
        ` : ''}
        <span class="editor-modified-dot" id="ed-dot">●</span>
        <button class="editor-save-btn" id="ed-save" disabled>${escapeHTML(t('save'))}</button>
      </div>
      ${isMd ? `<div class="editor-md-preview" id="ed-md-preview"><div style="color:var(--t3);font-size:12px;">${escapeHTML(t('loading'))}</div></div>` : ''}
      <textarea class="editor-textarea${isMd ? ' hidden' : ''}" id="ed-area" spellcheck="false" placeholder="${escapeHTML(t('loading'))}" wrap="off"></textarea>
      <div class="editor-hint${isMd ? ' hidden' : ''}" id="ed-hint">
        <span><kbd>⌘S</kbd> ${escapeHTML(t('edHintSave'))}</span>
        <span><kbd>⌘Z</kbd> ${escapeHTML(t('edHintUndo'))}</span>
        <span>${escapeHTML(t('edHintTab'))}</span>
      </div>
    </div>`;

  const textarea = document.getElementById('ed-area');
  const saveBtn  = document.getElementById('ed-save');
  const dot      = document.getElementById('ed-dot');
  const mdPrev   = document.getElementById('ed-md-preview');
  const hintEl   = document.getElementById('ed-hint');
  const btnPrev  = document.getElementById('ed-mode-preview');
  const btnEdit  = document.getElementById('ed-mode-edit');

  // Load content
  const res = await window.api.readText(entry.fullPath);
  if (state.editorEntry?.fullPath !== entry.fullPath) return;
  if (res.error) {
    if (mdPrev) mdPrev.innerHTML = `<div style="color:var(--accent-red);font-size:12px;">${escapeHTML(t('errorPrefix'))}: ${escapeHTML(res.error)}</div>`;
    textarea.value = `Error: ${res.error}`;
    textarea.disabled = true;
    return;
  }

  let original = res.content;
  textarea.value = original;
  if (isMd && mdPrev) {
    mdPrev.innerHTML = renderMarkdownSafe(original);
  }

  if (isMd && btnPrev && btnEdit && mdPrev) {
    const setMdMode = (mode) => {
      const showPrev = mode === 'preview';
      btnPrev.classList.toggle('active', showPrev);
      btnPrev.setAttribute('aria-selected', showPrev ? 'true' : 'false');
      btnEdit.classList.toggle('active', !showPrev);
      btnEdit.setAttribute('aria-selected', showPrev ? 'false' : 'true');
      mdPrev.classList.toggle('hidden', !showPrev);
      textarea.classList.toggle('hidden', showPrev);
      hintEl?.classList.toggle('hidden', showPrev);
      if (showPrev) {
        mdPrev.innerHTML = renderMarkdownSafe(textarea.value);
      } else {
        textarea.focus();
      }
    };
    btnPrev.addEventListener('click', () => setMdMode('preview'));
    btnEdit.addEventListener('click', () => setMdMode('edit'));
  }

  textarea.addEventListener('input',()=>{
    const changed=textarea.value!==original;
    saveBtn.disabled=!changed;
    dot.classList.toggle('visible',changed);
    state.editorModified=changed;
  });

  // Tab key → insert 2 spaces
  textarea.addEventListener('keydown',(e)=>{
    if(e.key==='Tab'){ e.preventDefault(); e.stopPropagation(); const s=textarea.selectionStart; textarea.setRangeText('  ',s,textarea.selectionEnd,'end'); }
    if((e.metaKey||e.ctrlKey)&&e.key==='s'){ e.preventDefault(); e.stopPropagation(); doSave(); }
  });

  async function doSave() {
    if(saveBtn.disabled) return;
    const r=await window.api.writeFile(entry.fullPath,textarea.value);
    if(r.success){
      original=textarea.value;
      saveBtn.disabled=true;
      dot.classList.remove('visible');
      state.editorModified=false;
      if (isMd && mdPrev && !mdPrev.classList.contains('hidden')) {
        mdPrev.innerHTML = renderMarkdownSafe(textarea.value);
      }
      showToast(t('toastSaved'), 'success');
    } else {
      showToast(`${t('errorPrefix')}: ${r.error}`, 'error');
    }
  }
  saveBtn.addEventListener('click',doSave);
  state.editorSaveFn=doSave;
}

function hidePreview() {
  if (_previewAudio) { _previewAudio.pause(); _previewAudio.src = ''; _previewAudio = null; }
  document.getElementById('preview-panel')?.classList.add('hidden');
  document.getElementById('preview-divider')?.classList.add('hidden');
  document.getElementById('btn-toggle-preview')?.classList.remove('active');
  const inner = document.getElementById('preview-inner');
  if (inner) inner.innerHTML=`<div id="preview-placeholder"><div class="prev-empty-icon">👆</div><p>${escapeHTML(t('previewPlaceholder'))}</p></div>`;
  state.editorEntry=null; state.editorModified=false; state.editorSaveFn=null;
}

async function showFolderPreview(entry) {
  if (_previewAudio) { _previewAudio.pause(); _previewAudio.src = ''; _previewAudio = null; }
  state.editorEntry = null; state.editorModified = false; state.editorSaveFn = null;
  const inner=document.getElementById('preview-inner');
  inner.innerHTML=`
    <div class="prev-thumb"><span class="prev-emoji">📂</span></div>
    <div class="prev-header">
      <div class="prev-name-wrap"><input type="text" class="prev-name-input" id="prev-name-folder" value="${escapeHTML(entry.name)}" spellcheck="false" /></div>
      <div class="prev-kind">${escapeHTML(t('kindFolder'))}</div>
    </div>
    <div class="prev-section-title">${state.lang==='en'?'Information':'Información'}</div><div class="prev-separator"></div>
    <div class="prop-row"><span class="prop-key">${escapeHTML(t('col_mtime'))}</span><span class="prop-val">${formatDate(entry.mtime)}</span></div>
    <div class="prop-row"><span class="prop-key">${state.lang==='en'?'Path':'Ruta'}</span><span class="prop-val" style="word-break:break-all">${escapeHTML(entry.fullPath)}</span></div>
    <div class="prop-row" id="prev-count"><span class="prop-key">${state.lang==='en'?'Items':'Elementos'}</span><span class="prop-val">…</span></div>
    <div class="prev-section-title" style="margin-top:8px">${state.lang==='en'?'Contents':'Contenido'}</div><div class="prev-separator"></div>
    <div class="prev-folder-list" id="prev-folder-list"><div style="padding:8px 16px;font-size:11px;color:rgba(255,255,255,.3)">${escapeHTML(t('loading'))}</div></div>`;

  setupRenameInput(document.getElementById('prev-name-folder'), entry);

  const entries=await window.api.readdir(entry.fullPath, state.showHidden);
  const cnt=document.getElementById('prev-count'); if(cnt)cnt.querySelector('.prop-val').textContent=entries?.length?`${entries.length} ${t('statusItems')}`:'0';
  const listEl=document.getElementById('prev-folder-list'); if(!listEl)return;
  listEl.innerHTML='';
  if(!entries?.length){listEl.innerHTML=`<div class="prev-more">${escapeHTML(t('noAccessOrEmpty'))}</div>`;return;}
  entries.slice(0,24).forEach(sub=>{
    const row=document.createElement('div'); row.className='prev-folder-item';
    row.innerHTML=`<span class="pf-icon">${fileIcon(sub.name,sub.isDir)}</span><span class="pf-name">${escapeHTML(sub.name)}</span>`;

    row.addEventListener('click',()=>sub.isDir?navigateTo(sub.fullPath):window.api.openFile(sub.fullPath));
    listEl.appendChild(row);
  });
  if(entries.length>24){const m=document.createElement('div');m.className='prev-more';m.textContent=`+${entries.length-24} ${t('moreItems')}…`;listEl.appendChild(m);}
}

let _previewAudio = null;
let _audioWasPlaying = false;

async function showAudioPreview(entry) {
  state.editorEntry = null; state.editorModified = false; state.editorSaveFn = null;
  const shouldAutoPlay = _previewAudio ? !_previewAudio.paused : _audioWasPlaying;
  if (_previewAudio) {
    _previewAudio.pause();
    _previewAudio.src = '';
    _previewAudio = null;
  }
  const inner = document.getElementById('preview-inner');

  const fileExt = getExt(entry.name).toUpperCase();
  const fileSz = formatSize(entry.size);

  inner.innerHTML = `
    <div class="audio-player-card">
      <div class="audio-disc-wrap">
        <div class="audio-disc paused" id="prev-audio-disc">
          <div class="audio-disc-center" id="prev-audio-art">
            <span class="disc-icon">🎵</span>
          </div>
        </div>
      </div>
      <div class="audio-info">
        <div class="audio-title" title="${escapeHTML(entry.name)}">${escapeHTML(entry.name)}</div>
        <div class="audio-badges">
          <span class="audio-badge accent">${fileExt}</span>
          <span class="audio-badge">${fileSz}</span>
        </div>
      </div>
      <div class="audio-waveform paused" id="prev-audio-wf">
        ${Array.from({length: 12}, () => '<div class="audio-wave-bar"></div>').join('')}
      </div>
      <div class="audio-seek-container">
        <div class="audio-seek-track" id="prev-audio-seek">
          <div class="audio-seek-fill" id="prev-audio-fill"></div>
        </div>
        <div class="audio-time-row">
          <span id="prev-audio-cur">0:00</span>
          <span id="prev-audio-dur">—:——</span>
        </div>
      </div>
      <div class="audio-controls">
        <button class="audio-ctrl-btn" id="prev-audio-rwd" title="Retroceder 5s">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 19l-9-7 9-7v14z"/><path d="M22 19l-9-7 9-7v14z"/></svg>
        </button>
        <button class="audio-play-main" id="prev-audio-play" title="Reproducir">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
        </button>
        <button class="audio-ctrl-btn" id="prev-audio-fwd" title="Adelantar 5s">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 19l9-7-9-7v14z"/><path d="M2 19l9-7-9-7v14z"/></svg>
        </button>
        <button class="audio-ctrl-btn" id="prev-audio-loop" title="Repetir">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>
        </button>
      </div>
      <div class="audio-vol-wrap">
        <button class="audio-ctrl-btn" id="prev-audio-mute" style="width:24px;height:24px;border:none;background:transparent;" title="Silenciar">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
        </button>
        <input type="range" class="audio-vol-slider" id="prev-audio-vol" min="0" max="1" step="0.05" value="1" title="Volumen" />
      </div>
    </div>
    <div class="prev-section-title">${escapeHTML(t('propInfo'))}</div><div class="prev-separator"></div>
    <div class="prop-row"><span class="prop-key">${escapeHTML(t('propType'))}</span><span class="prop-val">${escapeHTML(fileTypeLabel(entry.name,false))}</span></div>
    <div class="prop-row"><span class="prop-key">${escapeHTML(t('propSize'))}</span><span class="prop-val tabular-nums">${escapeHTML(formatSize(entry.size))}</span></div>
    <div class="prop-row"><span class="prop-key">${escapeHTML(t('propExt'))}</span><span class="prop-val">.${escapeHTML(getExt(entry.name))}</span></div>
    <div class="prop-row"><span class="prop-key">${escapeHTML(t('propModified'))}</span><span class="prop-val tabular-nums">${escapeHTML(formatDate(entry.mtime))}</span></div>
    ${entry.birthtime?`<div class="prop-row"><span class="prop-key">${escapeHTML(t('propCreated'))}</span><span class="prop-val tabular-nums">${escapeHTML(formatDate(entry.birthtime))}</span></div>`:''}
    <div class="prop-row prop-row-sha"><span class="prop-key">SHA-256</span><span class="prop-val" id="prev-sha-val"><button type="button" class="sha-calc-btn" id="prev-sha-btn">${escapeHTML(t('shaCalculate'))}</button></span></div>
    <div class="prop-row"><span class="prop-key">${escapeHTML(t('propPath'))}</span><span class="prop-val" style="word-break:break-all">${escapeHTML(entry.fullPath)}</span></div>
  `;

  bindInspectorSha256(entry, 'prev-sha-val', 'prev-sha-btn');

  const disc = document.getElementById('prev-audio-disc');
  const wf = document.getElementById('prev-audio-wf');
  const seekTrack = document.getElementById('prev-audio-seek');
  const seekFill = document.getElementById('prev-audio-fill');
  const curEl = document.getElementById('prev-audio-cur');
  const durEl = document.getElementById('prev-audio-dur');
  const playBtn = document.getElementById('prev-audio-play');
  const rwdBtn = document.getElementById('prev-audio-rwd');
  const fwdBtn = document.getElementById('prev-audio-fwd');
  const loopBtn = document.getElementById('prev-audio-loop');
  const muteBtn = document.getElementById('prev-audio-mute');
  const volSlider = document.getElementById('prev-audio-vol');

  const audio = new Audio();
  audio.preload = 'metadata';
  audio.src = mediaUrl(entry.fullPath);
  _previewAudio = audio;

  const playIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>`;
  const pauseIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`;

  audio.addEventListener('loadedmetadata', () => {
    durEl.textContent = formatTime(audio.duration);
  });
  audio.addEventListener('timeupdate', () => {
    if (!audio.duration) return;
    const pct = (audio.currentTime / audio.duration) * 100;
    seekFill.style.width = pct + '%';
    curEl.textContent = formatTime(audio.currentTime);
  });
  audio.addEventListener('play', () => {
    _audioWasPlaying = true;
  });
  audio.addEventListener('ended', () => {
    if (audio.loop) return;
    // Auto-advance to next audio track in directory
    const allAudio = state.treeItems.filter(t => !t.entry.isDir && isAudio(t.entry.name));
    const currentIndex = allAudio.findIndex(t => t.entry.fullPath === entry.fullPath);
    if (currentIndex >= 0 && currentIndex + 1 < allAudio.length) {
      const nextItem = allAudio[currentIndex + 1];
      const el = document.querySelector(`.file-item[data-path="${CSS.escape(nextItem.entry.fullPath)}"]`);
      state.selectedItems.clear();
      state.selectedItems.add(nextItem.entry.fullPath);
      state.selectedFile = nextItem.entry;
      document.querySelectorAll('.file-item.selected').forEach(x => x.classList.remove('selected'));
      if (el) el.classList.add('selected');
      _audioWasPlaying = true;
      showAudioPreview(nextItem.entry);
    } else {
      _audioWasPlaying = false;
      playBtn.innerHTML = playIcon;
      disc.classList.remove('spinning');
      disc.classList.add('paused');
      wf.classList.add('paused');
      wf.classList.remove('active');
    }
  });

  playBtn.addEventListener('click', () => {
    if (audio.paused) {
      audio.play().then(() => {
        _audioWasPlaying = true;
        playBtn.innerHTML = pauseIcon;
        disc.classList.add('spinning');
        disc.classList.remove('paused');
        wf.classList.remove('paused');
        wf.classList.add('active');
      }).catch(() => {});
    } else {
      audio.pause();
      _audioWasPlaying = false;
      playBtn.innerHTML = playIcon;
      disc.classList.add('paused');
      wf.classList.add('paused');
      wf.classList.remove('active');
    }
  });

  rwdBtn.addEventListener('click', () => { audio.currentTime = Math.max(0, audio.currentTime - 5); });
  fwdBtn.addEventListener('click', () => { if(audio.duration) audio.currentTime = Math.min(audio.duration, audio.currentTime + 5); });
  loopBtn.addEventListener('click', () => {
    audio.loop = !audio.loop;
    loopBtn.classList.toggle('active', audio.loop);
  });
  seekTrack.addEventListener('click', (e) => {
    if (!audio.duration) return;
    const r = seekTrack.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    audio.currentTime = pos * audio.duration;
  });
  volSlider.addEventListener('input', () => {
    audio.volume = parseFloat(volSlider.value);
    audio.muted = (audio.volume === 0);
  });
  muteBtn.addEventListener('click', () => {
    audio.muted = !audio.muted;
    muteBtn.style.opacity = audio.muted ? '0.4' : '1';
  });

  // Auto-play if previous track was playing
  if (shouldAutoPlay) {
    audio.play().then(() => {
      _audioWasPlaying = true;
      playBtn.innerHTML = pauseIcon;
      disc.classList.add('spinning');
      disc.classList.remove('paused');
      wf.classList.remove('paused');
      wf.classList.add('active');
    }).catch(() => {});
  }

  // Load Album Art asynchronously
  window.api.getAlbumArt(entry.fullPath).then(art => {
    if (art) {
      const artContainer = document.getElementById('prev-audio-art');
      if (artContainer) {
        artContainer.innerHTML = `<img src="${art}" alt="${escapeHTML(entry.name)}" />`;
      }
    }
  });
}

async function showFilePreview(entry) {
  if (_previewAudio) { _previewAudio.pause(); _previewAudio.src = ''; _previewAudio = null; }
  state.editorEntry = null; state.editorModified = false; state.editorSaveFn = null;
  const inner=document.getElementById('preview-inner');
  const isImg=isImage(entry.name); const isVid=isVideo(entry.name);
  let thumbHTML=`<div class="prev-thumb"><span class="prev-emoji" id="prev-art-emoji">${fileIcon(entry.name,false)}</span></div>`;

  if (isImg) {
    thumbHTML=`<div class="prev-thumb" id="prev-img-wrap"><img id="prev-img-el" src="${escapeHTML(mediaUrl(entry.fullPath))}" alt="${escapeHTML(entry.name)}" loading="lazy" /></div>`;
  } else if (isVid) {
    thumbHTML=`<div class="prev-thumb"><video src="${escapeHTML(mediaUrl(entry.fullPath))}#t=0.1" preload="metadata" muted playsinline style="width:100%;height:100%;object-fit:cover;border-radius:6px;" onerror="this.parentElement.innerHTML='<span class=prev-emoji>🎬</span>'"></video></div>`;
  }

  const extStr = getExt(entry.name);
  inner.innerHTML=`${thumbHTML}
    <div class="prev-header">
      <div class="prev-name-wrap"><input type="text" class="prev-name-input" id="prev-name-file" value="${escapeHTML(entry.name)}" spellcheck="false" /></div>
      <div class="prev-kind">${escapeHTML(fileTypeLabel(entry.name,false))}</div>
    </div>
    <div class="prev-section-title">${escapeHTML(t('propInfo'))}</div><div class="prev-separator"></div>
    <div class="prop-row"><span class="prop-key">${escapeHTML(t('propType'))}</span><span class="prop-val">${escapeHTML(fileTypeLabel(entry.name,false))}</span></div>
    <div class="prop-row"><span class="prop-key">${escapeHTML(t('propSize'))}</span><span class="prop-val tabular-nums">${escapeHTML(formatSize(entry.size))}</span></div>
    ${isImg ? `<div class="prop-row" id="prev-dim-row"><span class="prop-key">${escapeHTML(t('propDimensions'))}</span><span class="prop-val tabular-nums" id="prev-dim-val">—</span></div>` : ''}
    ${extStr ? `<div class="prop-row"><span class="prop-key">${escapeHTML(t('propExt'))}</span><span class="prop-val">.${escapeHTML(extStr)}</span></div>` : ''}
    <div class="prop-row"><span class="prop-key">${escapeHTML(t('propModified'))}</span><span class="prop-val tabular-nums">${escapeHTML(formatDate(entry.mtime))}</span></div>
    ${entry.birthtime?`<div class="prop-row"><span class="prop-key">${escapeHTML(t('propCreated'))}</span><span class="prop-val tabular-nums">${escapeHTML(formatDate(entry.birthtime))}</span></div>`:''}
    ${!entry.isDir ? `<div class="prop-row prop-row-sha"><span class="prop-key">SHA-256</span><span class="prop-val" id="prev-sha-val"><button type="button" class="sha-calc-btn" id="prev-sha-btn">${escapeHTML(t('shaCalculate'))}</button></span></div>` : ''}
    <div class="prop-row"><span class="prop-key">${escapeHTML(t('propPath'))}</span><span class="prop-val" style="word-break:break-all">${escapeHTML(entry.fullPath)}</span></div>`;

  if (isImg) {
    const imgEl = document.getElementById('prev-img-el');
    const dimVal = document.getElementById('prev-dim-val');
    const updateDims = () => {
      if (imgEl && dimVal && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
        dimVal.textContent = `${imgEl.naturalWidth} × ${imgEl.naturalHeight} px`;
      }
    };
    if (imgEl) {
      imgEl.addEventListener('load', updateDims);
      imgEl.addEventListener('error', () => {
        const wrap = document.getElementById('prev-img-wrap');
        if (wrap) wrap.innerHTML = '<span class="prev-emoji">🖼️</span>';
      });
      if (imgEl.complete && imgEl.naturalWidth > 0) updateDims();
    }
  }

  if (!entry.isDir) {
    bindInspectorSha256(entry, 'prev-sha-val', 'prev-sha-btn');
  }

  setupRenameInput(document.getElementById('prev-name-file'), entry);
}

function setupRenameInput(input, entry) {
  if(!input) return;
  input.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault(); e.stopPropagation();
      const newName = input.value.trim();
      if (newName && newName !== entry.name) {
        const res = await window.api.rename(entry.fullPath, newName);
        if (res && !res.error) {
          const nextPath = res.newPath || window.api.pathJoin(window.api.dirname(entry.fullPath), newName);
          if (state.selectedItems.has(entry.fullPath)) {
            state.selectedItems.delete(entry.fullPath);
            state.selectedItems.add(nextPath);
          }
          entry.name = newName;
          entry.fullPath = nextPath;
          input.blur();
          rerenderActiveView();
        } else {
          showToast(`${t('errorPrefix')}: ${res?.error || 'Rename failed'}`, 'error');
          input.value = entry.name;
          input.blur();
        }
      } else {
        input.blur();
      }
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      input.value = entry.name;
      input.blur();
    }
  });
}

/* ═══════════════════════════════════════════════════════════════════════════
   SETTINGS PANEL
   ═══════════════════════════════════════════════════════════════════════════ */
function openSettings() {
  document.getElementById('settings-overlay').classList.remove('hidden');
  document.getElementById('settings-panel').classList.remove('hidden');
  renderSettings();
  document.getElementById('btn-settings').classList.add('active');
}
function closeSettings() {
  document.getElementById('settings-overlay').classList.add('hidden');
  document.getElementById('settings-panel').classList.add('hidden');
  document.getElementById('btn-settings').classList.remove('active');
}
function renderSettings() {
  const body=document.getElementById('settings-body'); body.innerHTML='';

  // ── Language Selector ──
  const langs = [
    { id: 'es', label: '🇪🇸 Español', desc: 'Español (Latinoamérica / España)' },
    { id: 'en', label: '🇺🇸 English', desc: 'English (United States)' },
  ];
  const langRows = langs.map(l => {
    const isActive = (state.lang || 'es') === l.id;
    const row = document.createElement('div'); row.className = 's-row';
    row.style.cssText = 'cursor:pointer;border-radius:6px;' + (isActive ? 'background:var(--bg-row-sel);' : '');
    const ic = document.createElement('span'); ic.className='s-row-icon'; ic.textContent=l.id==='es'?'🇪🇸':'🇺🇸';
    const te = document.createElement('div'); te.className='s-row-text';
    const tl = document.createElement('div'); tl.className='s-row-title'; tl.textContent=l.label;
    const sb = document.createElement('div'); sb.className='s-row-sub'; sb.textContent=l.desc;
    te.appendChild(tl); te.appendChild(sb);
    row.appendChild(ic); row.appendChild(te);
    if(isActive) { const ck = document.createElement('span'); ck.textContent='✓'; ck.style.cssText='color:var(--accent);font-weight:700;font-size:14px;'; row.appendChild(ck); }
    row.addEventListener('click', ()=>{
      state.lang = l.id;
      saveSettings();
      applyI18nStaticDOM();
      buildSidebar();
      renderColHeaders();
      renderTabs();
      renderBreadcrumb(state.currentPath);
      if (!tabs.length) showWelcomeScreen();
      else rerenderActiveView();
      renderSettings();
    });
    return row;
  });
  body.appendChild(makeSettingsSection(t('language'), langRows));

  body.appendChild(makeSettingsSection(t('view'),[
    makeToggleRow('🗂️',t('setListViewTitle'),t('setListViewSub'),state.viewMode==='list',v=>{state.viewMode=v?'list':'grid';setView(state.viewMode);saveSettings();}),
    makeToggleRow('📐',t('setCompactFilesTitle'),t('setCompactFilesSub'),state.compactMode,v=>{state.compactMode=v;saveSettings();document.getElementById('file-list').classList.toggle('compact-mode', v); document.getElementById('content').classList.toggle('compact-grid', v);}),
    makeToggleRow('📑',t('setCompactSidebarTitle'),t('setCompactSidebarSub'),state.compactSidebar,v=>{state.compactSidebar=v;saveSettings();document.getElementById('sidebar')?.classList.toggle('compact-sidebar', v);}),
    makeToggleRow('🕒',t('setShowRecentsTitle'),t('setShowRecentsSub'),state.showRecents,v=>{state.showRecents=v;saveSettings();buildRecentsSection();}),
    makeToggleRow('🔥',t('setShowFrequentsTitle'),t('setShowFrequentsSub'),state.showFrequents,v=>{state.showFrequents=v;saveSettings();buildFrequentsSection();}),
    makeToggleRow('🔍',t('setShowHiddenTitle'),t('setShowHiddenSub'),state.showHidden,async v=>{
      state.showHidden = v;
      saveSettings();
      await reloadCurrentDir(true);
      if (isSplitMode && secondaryPath) await loadSecondaryPane(secondaryPath);
      showToast(state.showHidden ? t('toastHiddenShown') : t('toastHiddenHidden'), 'info');
    }),
  ]));
  body.appendChild(makeSettingsSection(t('themes'), [
    (function(){
      const div=document.createElement('div'); div.className='theme-selector';
      const themes = [
        {id:'antigravity', bg:'linear-gradient(135deg, #00f0ff, #6366f1)', title:'Antigravity'},
        {id:'default', bg:'#1c1c1e', title:t('themeDark')},
        {id:'navy', bg:'#0B132B', title:t('themeNavy')},
        {id:'goku-blue', bg:'linear-gradient(135deg, #030B1E, #00E5FF)', title:'Goku Blue'},
        {id:'pink', bg:'#2d1b2e', title:t('themePinkDark')},
        {id:'pink-light', bg:'#FFF0F5', title:t('themePinkLight')},
        {id:'light', bg:'#ffffff', title:t('themeLight')},
      ];
      themes.forEach(th=>{
        const wrap=document.createElement('div'); wrap.style.cssText='display:flex;flex-direction:column;align-items:center;gap:4px;';
        const btn=document.createElement('div'); btn.className='theme-btn'+(state.theme===th.id?' active':'');
        btn.style.background=th.bg; btn.title=th.title;
        const lbl=document.createElement('span'); lbl.textContent=th.title; lbl.style.cssText='font-size:9px;color:var(--t3);white-space:nowrap;';
        btn.addEventListener('click', ()=>{
          state.theme=th.id; saveSettings(); setTheme(th.id);
          div.querySelectorAll('.theme-btn').forEach(b=>b.classList.remove('active'));
          btn.classList.add('active');
        });
        wrap.appendChild(btn); wrap.appendChild(lbl);
        div.appendChild(wrap);
      });
      return div;
    })()
  ]));
  // Column presets
  const presets = [
    {label:t('presetMinimal'),  icon:'📄', cols:['name'], desc:t('presetMinimalSub')},
    {label:t('presetStandard'), icon:'📋', cols:['name','mtime','size'], desc:t('presetStandardSub')},
    {label:t('presetFull'),     icon:'📊', cols:['name','mtime','size','type','birthtime','ext'], desc:t('presetFullSub')},
  ];
  const presetRows = presets.map(p => {
    const isActive = JSON.stringify([...state.visibleCols].sort()) === JSON.stringify([...p.cols].sort());
    const row = document.createElement('div'); row.className = 's-row';
    row.style.cssText = 'cursor:pointer;border-radius:6px;' + (isActive ? 'background:var(--bg-row-sel);' : '');
    const ic = document.createElement('span'); ic.className='s-row-icon'; ic.textContent=p.icon;
    const te = document.createElement('div'); te.className='s-row-text';
    const tl = document.createElement('div'); tl.className='s-row-title'; tl.textContent=p.label;
    const sb = document.createElement('div'); sb.className='s-row-sub'; sb.textContent=p.desc;
    te.appendChild(tl); te.appendChild(sb);
    row.appendChild(ic); row.appendChild(te);
    if(isActive) { const ck = document.createElement('span'); ck.textContent='✓'; ck.style.cssText='color:var(--accent);font-weight:700;font-size:14px;'; row.appendChild(ck); }
    row.addEventListener('click', ()=>{
      state.visibleCols = [...p.cols];
      saveSettings(); renderColHeaders(); rerenderTree(); renderSettings();
    });
    return row;
  });
  body.appendChild(makeSettingsSection(t('columns'), presetRows));
  // Sort
  const sortCard=document.createElement('div'); sortCard.className='s-card';
  const selRow=document.createElement('div'); selRow.className='s-row';
  const si=document.createElement('span'); si.className='s-row-icon'; si.textContent='🔤';
  const st=document.createElement('div'); st.className='s-row-text'; const stT=document.createElement('div'); stT.className='s-row-title'; stT.textContent=t('sortColumn'); st.appendChild(stT);
  const sel=document.createElement('select'); sel.className='s-select';
  COL_DEFS.forEach(c=>{const o=document.createElement('option');o.value=c.id;o.textContent=t('col_' + c.id);if(c.id===state.sort.col)o.selected=true;sel.appendChild(o);});
  sel.addEventListener('change',()=>{state.sort.col=sel.value;saveSettings();renderColHeaders();rerenderActiveView();});
  selRow.appendChild(si);selRow.appendChild(st);selRow.appendChild(sel);sortCard.appendChild(selRow);
  const dirRow=document.createElement('div'); dirRow.className='s-row';
  const di=document.createElement('span'); di.className='s-row-icon'; di.textContent='↕️';
  const dt=document.createElement('div'); dt.className='s-row-text'; const dtT=document.createElement('div'); dtT.className='s-row-title'; dtT.textContent=t('sortDirection'); dt.appendChild(dtT);
  const dg=document.createElement('div'); dg.className='s-btn-group';
  const asc=document.createElement('button'); asc.className=`s-btn${state.sort.dir==='asc'?' active':''}`; asc.textContent='A→Z';
  const desc=document.createElement('button'); desc.className=`s-btn${state.sort.dir==='desc'?' active':''}`; desc.textContent='Z→A';
  asc.addEventListener('click',()=>{state.sort.dir='asc';asc.classList.add('active');desc.classList.remove('active');saveSettings();renderColHeaders();rerenderActiveView();});
  desc.addEventListener('click',()=>{state.sort.dir='desc';desc.classList.add('active');asc.classList.remove('active');saveSettings();renderColHeaders();rerenderActiveView();});
  dg.appendChild(asc);dg.appendChild(desc);dirRow.appendChild(di);dirRow.appendChild(dt);dirRow.appendChild(dg);sortCard.appendChild(dirRow);
  const sortSec=document.createElement('div');sortSec.className='s-section';const sl=document.createElement('div');sl.className='s-label';sl.textContent=t('sort');sortSec.appendChild(sl);sortSec.appendChild(sortCard);body.appendChild(sortSec);
  // Shortcuts
  const ic=document.createElement('div');ic.className='s-section';const il=document.createElement('div');il.className='s-label';il.textContent=t('shortcuts');ic.appendChild(il);
  const icard=document.createElement('div');icard.className='s-card';
  [
    ['↑↓', t('scNavigate')],
    ['→', t('scExpand')],
    ['←/⌫', t('scCollapse')],
    [t('scSpaceKey'), t('scQuickLook')],
    ['Enter', t('scRename')],
    ['⌘S', t('scSave')],
    ['⌘F', t('scSearch')],
    ['⌘⇧F', t('scContentSearch')],
    ['⌘O', t('scOpenExt')],
    ['⌘⇧.', t('scToggleHidden')],
    [t('scDblClickKey'), t('scDblClick')],
  ].forEach(([k,v])=>{
    const r=document.createElement('div');r.className='s-row';r.innerHTML=`<span class="s-row-icon" style="font-size:10px;background:var(--bg-row-inac);border-radius:4px;padding:2px 6px;width:auto;font-family:monospace;color:var(--t1)">${escapeHTML(k)}</span><span class="s-row-title" style="font-size:11.5px;color:var(--t2);margin-left:8px;">${escapeHTML(v)}</span>`;icard.appendChild(r);
  });
  ic.appendChild(icard);body.appendChild(ic);
}
function makeSettingsSection(title,rows){const s=document.createElement('div');s.className='s-section';const l=document.createElement('div');l.className='s-label';l.textContent=title;const c=document.createElement('div');c.className='s-card';rows.forEach(r=>c.appendChild(r));s.appendChild(l);s.appendChild(c);return s;}
function makeToggleRow(icon,title,sub,val,onChange){const row=document.createElement('div');row.className='s-row';const ie=document.createElement('span');ie.className='s-row-icon';ie.textContent=icon;const te=document.createElement('div');te.className='s-row-text';const tl=document.createElement('div');tl.className='s-row-title';tl.textContent=title;te.appendChild(tl);if(sub){const sl=document.createElement('div');sl.className='s-row-sub';sl.textContent=sub;te.appendChild(sl);}const tog=document.createElement('label');tog.className='s-toggle';const inp=document.createElement('input');inp.type='checkbox';inp.checked=val;const tr=document.createElement('span');tr.className='s-toggle-track';const th=document.createElement('span');th.className='s-toggle-thumb';inp.addEventListener('change',()=>onChange(inp.checked));tog.appendChild(inp);tog.appendChild(tr);tog.appendChild(th);row.appendChild(ie);row.appendChild(te);row.appendChild(tog);return row;}

document.getElementById('btn-settings').addEventListener('click',()=>document.getElementById('settings-panel').classList.contains('hidden')?openSettings():closeSettings());
document.getElementById('settings-close').addEventListener('click',closeSettings);
document.getElementById('settings-overlay').addEventListener('click',closeSettings);

/* ═══════════════════════════════════════════════════════════════════════════
   SEARCH
   ═══════════════════════════════════════════════════════════════════════════ */
const searchWrap=document.getElementById('search-wrap');
const searchInput=document.getElementById('search-input');
const searchClear=document.getElementById('search-clear');
document.getElementById('search-icon-btn').addEventListener('click',()=>{searchWrap.classList.remove('search-collapsed');searchInput.focus();});
let searchTimeout = null;
searchInput.addEventListener('input',()=>{
  clearTimeout(searchTimeout);
  _searchJobId++;
  state.searchQuery=searchInput.value.trim();
  searchClear.classList.toggle('hidden',!state.searchQuery);
  if (!state.currentPath) {
    state.searchResults = null;
    return;
  }
  if (!state.searchQuery || state.searchQuery.startsWith('>') || state.searchQuery.startsWith('/') || state.searchQuery.startsWith('~')) {
    state.searchResults = null;
    rerenderActiveView();
    return;
  }
  const searchJob = ++_searchJobId;
  const searchDir = state.currentPath;
  const query = state.searchQuery;
  searchTimeout = setTimeout(async () => {
    if (searchJob !== _searchJobId || state.currentPath !== searchDir) return;
    const results = await window.api.search(searchDir, query);
    if (searchJob !== _searchJobId || state.currentPath !== searchDir) return;
    if (results && results.error) {
      showToast(`${t('errorPrefix')}: ${results.error}`, 'error');
      state.searchResults = [];
    } else {
      state.searchResults = Array.isArray(results) ? results : [];
    }
    rerenderActiveView();
  }, 250);
});
searchInput.addEventListener('keydown', async (e) => {
  if (e.key === 'Enter') {
    const val = searchInput.value.trim();
    if (val.startsWith('/') || val.startsWith('~')) {
      e.preventDefault();
      let p = val;
      if (val.startsWith('~')) p = val.replace('~', state.homeDirs.home);
      navigateTo(p);
      clearSearch();
    }
  }
});
searchInput.addEventListener('blur',()=>{if(!state.searchQuery)searchWrap.classList.add('search-collapsed');});
searchClear.addEventListener('click',()=>{clearSearch();rerenderActiveView();});
function clearSearch(){clearTimeout(searchTimeout);_searchJobId++;state.searchQuery='';state.searchResults=null;searchInput.value='';searchClear.classList.add('hidden');searchWrap.classList.add('search-collapsed');}

/* ═══════════════════════════════════════════════════════════════════════════
   QUICK LOOK (multi-type: image, PDF, video, audio, text, other)
   ═══════════════════════════════════════════════════════════════════════════ */
let _qlAudio=null;
const qlOverlay=document.getElementById('ql-overlay');
const qlBody=document.getElementById('ql-body');
const qlFilename=document.getElementById('ql-filename');
const qlTopIcon=document.getElementById('ql-topbar-icon');
const qlFooterInfo=document.getElementById('ql-footer-info');

function openQuickLook(entry){
  if(_qlAudio){_qlAudio.pause();_qlAudio.src='';_qlAudio=null;}
  qlFilename.textContent=entry.name; qlTopIcon.textContent=fileIcon(entry.name,entry.isDir);
  qlFooterInfo.textContent=[formatSize(entry.size),fileTypeLabel(entry.name,entry.isDir),formatDate(entry.mtime)].filter(Boolean).join('  ·  ');
  qlBody.innerHTML=''; qlBody.style.display=''; qlOverlay.classList.remove('hidden');
  if(isImage(entry.name))renderQlImage(entry);
  else if(isPDF(entry.name))renderQlPDF(entry);
  else if(isVideo(entry.name))renderQlVideo(entry);
  else if(isAudio(entry.name))renderQlAudio(entry);
  else if(isText(entry.name))renderQlText(entry);
  else renderQlOther(entry);
}
function closeQuickLook(){if(qlOverlay.classList.contains('hidden'))return;if(_qlAudio){_qlAudio.pause();_qlAudio.src='';_qlAudio=null;}qlBody.innerHTML='';qlOverlay.classList.add('hidden');}
function renderQlImage(e){const w=document.createElement('div');w.className='ql-img-wrap';const i=document.createElement('img');i.src=mediaUrl(e.fullPath);i.alt=e.name;i.onerror=()=>{w.innerHTML=`<div class="ql-other-wrap"><div class="ql-other-icon">🖼️</div><div class="ql-other-name">${escapeHTML(e.name)}</div></div>`;};w.appendChild(i);qlBody.appendChild(w);}
function renderQlPDF(e){const em=document.createElement('embed');em.className='ql-pdf-embed';em.type='application/pdf';em.src=mediaUrl(e.fullPath);qlBody.style.display='block';qlBody.appendChild(em);}
function renderQlVideo(e){const v=document.createElement('video');v.className='ql-video';v.controls=true;v.autoplay=true;v.src=mediaUrl(e.fullPath);v.onerror=()=>renderQlOther(e);qlBody.appendChild(v);}
async function renderQlAudio(e) {
  if (_previewAudio) { _previewAudio.pause(); }
  const w = document.createElement('div');
  w.className = 'ql-audio-container';

  const fileExt = getExt(e.name).toUpperCase();
  const fileSz = formatSize(e.size);

  w.innerHTML = `
    <div class="audio-disc-wrap">
      <div class="audio-disc paused" id="ql-audio-disc">
        <div class="audio-disc-center" id="ql-audio-art">
          <span class="disc-icon">🎵</span>
        </div>
      </div>
    </div>
    <div class="audio-info">
      <div class="audio-title" title="${escapeHTML(e.name)}">${escapeHTML(e.name)}</div>
      <div class="audio-badges">
        <span class="audio-badge accent">${fileExt}</span>
        <span class="audio-badge">${fileSz}</span>
      </div>
    </div>
    <div class="audio-waveform paused" id="ql-audio-wf">
      ${Array.from({length: 14}, () => '<div class="audio-wave-bar"></div>').join('')}
    </div>
    <div class="audio-seek-container">
      <div class="audio-seek-track" id="ql-audio-seek">
        <div class="audio-seek-fill" id="ql-audio-fill"></div>
      </div>
      <div class="audio-time-row">
        <span id="ql-audio-cur">0:00</span>
        <span id="ql-audio-dur">—:——</span>
      </div>
    </div>
    <div class="audio-controls">
      <button class="audio-ctrl-btn" id="ql-audio-rwd" title="Retroceder 5s">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 19l-9-7 9-7v14z"/><path d="M22 19l-9-7 9-7v14z"/></svg>
      </button>
      <button class="audio-play-main" id="ql-audio-play" title="Reproducir / Pausa">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
      </button>
      <button class="audio-ctrl-btn" id="ql-audio-fwd" title="Adelantar 5s">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 19l9-7-9-7v14z"/><path d="M2 19l9-7-9-7v14z"/></svg>
      </button>
      <button class="audio-ctrl-btn" id="ql-audio-loop" title="Repetir">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>
      </button>
    </div>
  `;

  qlBody.appendChild(w);

  const disc = document.getElementById('ql-audio-disc');
  const wf = document.getElementById('ql-audio-wf');
  const seekTrack = document.getElementById('ql-audio-seek');
  const seekFill = document.getElementById('ql-audio-fill');
  const curEl = document.getElementById('ql-audio-cur');
  const durEl = document.getElementById('ql-audio-dur');
  const playBtn = document.getElementById('ql-audio-play');
  const rwdBtn = document.getElementById('ql-audio-rwd');
  const fwdBtn = document.getElementById('ql-audio-fwd');
  const loopBtn = document.getElementById('ql-audio-loop');

  const playIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>`;
  const pauseIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`;

  const audio = document.createElement('audio');
  audio.preload = 'metadata';
  audio.src = mediaUrl(e.fullPath);
  _qlAudio = audio;

  audio.addEventListener('loadedmetadata', () => { durEl.textContent = formatTime(audio.duration); });
  audio.addEventListener('timeupdate', () => {
    if (!audio.duration) return;
    seekFill.style.width = ((audio.currentTime / audio.duration) * 100) + '%';
    curEl.textContent = formatTime(audio.currentTime);
  });
  audio.addEventListener('ended', () => {
    if (!audio.loop) {
      playBtn.innerHTML = playIcon;
      disc.classList.remove('spinning');
      disc.classList.add('paused');
      wf.classList.add('paused');
      wf.classList.remove('active');
    }
  });

  playBtn.addEventListener('click', () => {
    if (audio.paused) {
      audio.play().then(() => {
        playBtn.innerHTML = pauseIcon;
        disc.classList.add('spinning');
        disc.classList.remove('paused');
        wf.classList.remove('paused');
        wf.classList.add('active');
      }).catch(() => {});
    } else {
      audio.pause();
      playBtn.innerHTML = playIcon;
      disc.classList.add('paused');
      wf.classList.add('paused');
      wf.classList.remove('active');
    }
  });

  rwdBtn.addEventListener('click', () => { audio.currentTime = Math.max(0, audio.currentTime - 5); });
  fwdBtn.addEventListener('click', () => { if(audio.duration) audio.currentTime = Math.min(audio.duration, audio.currentTime + 5); });
  loopBtn.addEventListener('click', () => {
    audio.loop = !audio.loop;
    loopBtn.classList.toggle('active', audio.loop);
  });
  seekTrack.addEventListener('click', (ev) => {
    if (!audio.duration) return;
    const r = seekTrack.getBoundingClientRect();
    audio.currentTime = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * audio.duration;
  });

  audio.play().then(() => {
    playBtn.innerHTML = pauseIcon;
    disc.classList.add('spinning');
    disc.classList.remove('paused');
    wf.classList.remove('paused');
    wf.classList.add('active');
  }).catch(() => {});

  window.api.getAlbumArt(e.fullPath).then(albumArt => {
    if (albumArt) {
      const artEl = document.getElementById('ql-audio-art');
      if (artEl) artEl.innerHTML = `<img src="${albumArt}" alt="${escapeHTML(e.name)}" />`;
    }
  });
}
async function renderQlText(e) {
  const w = document.createElement('div');
  w.className = 'ql-text-wrap';
  w.innerHTML = `<div style="color:var(--t3);padding:16px;font-size:12px">${escapeHTML(t('loading'))}</div>`;
  qlBody.style.display = 'block';
  qlBody.appendChild(w);
  const res = await window.api.readText(e.fullPath);
  if (!w.isConnected) return;
  if (res.error) {
    w.innerHTML = `<div style="color:var(--accent-red);padding:16px">${escapeHTML(t('errorPrefix'))}: ${escapeHTML(res.error)}</div>`;
    return;
  }
  if (isMarkdown(e.name)) {
    w.innerHTML = `<div class="ql-md-wrap">${renderMarkdownSafe(res.content)}</div>`;
    return;
  }
  const pre = document.createElement('pre');
  pre.textContent = res.content;
  w.innerHTML = '';
  w.appendChild(pre);
}
function renderQlOther(e){const w=document.createElement('div');w.className='ql-other-wrap';w.innerHTML=`<div class="ql-other-icon">${fileIcon(e.name,e.isDir)}</div><div class="ql-other-name">${escapeHTML(e.name)}</div><div class="ql-other-info">No hay vista previa disponible.<br><strong>${fileTypeLabel(e.name,e.isDir)}</strong> · ${formatSize(e.size)}</div><button class="ql-open-btn" id="ql-open-ext">Abrir con app predeterminada</button>`;qlBody.appendChild(w);document.getElementById('ql-open-ext').addEventListener('click',()=>{window.api.openFile(e.fullPath);closeQuickLook();});}
function svgPlay()  { return `<svg width="22" height="22" viewBox="0 0 22 22" fill="none"><path d="M6 3.5l13 7.5-13 7.5V3.5z" fill="white"/></svg>`; }
function svgPause() { return `<svg width="22" height="22" viewBox="0 0 22 22" fill="none"><rect x="4" y="3" width="5" height="16" rx="2" fill="white"/><rect x="13" y="3" width="5" height="16" rx="2" fill="white"/></svg>`; }
document.getElementById('ql-close').addEventListener('click',closeQuickLook);
document.getElementById('ql-backdrop').addEventListener('click',closeQuickLook);

/* ═══════════════════════════════════════════════════════════════════════════
   CODE SYNTAX HIGHLIGHTING (Lightweight & Safe)
   ═══════════════════════════════════════════════════════════════════════════ */
function highlightCode(rawCode, ext) {
  const esc = escapeHTML(rawCode);
  let html = esc.replace(/(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*)/g, '<span class="tok-comment">$1</span>');
  html = html.replace(/(&quot;[\s\S]*?&quot;|&#039;[\s\S]*?&#039;|`[\s\S]*?`)/g, '<span class="tok-str">$1</span>');
  html = html.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
  const kws = /\b(const|let|var|function|async|await|return|if|else|for|while|import|from|export|default|class|extends|new|try|catch|finally|throw|typeof|instanceof|switch|case|break|continue|null|undefined|true|false|def|self|print|elif|lambda|yield|struct|fn|pub|impl|type|interface|package|select)\b/g;
  html = html.replace(kws, '<span class="tok-kw">$1</span>');
  html = html.replace(/\b([a-zA-Z_$][a-zA-Z0-9_$]*)(?=\s*\()/g, '<span class="tok-fn">$1</span>');
  return `<pre class="code-preview-wrap"><code>${html}</code></pre>`;
}

/* ═══════════════════════════════════════════════════════════════════════════
   GALLERY VIEW MODE
   ═══════════════════════════════════════════════════════════════════════════ */
let _galleryEntries = [];
let _galleryJobId = 0;

async function renderGalleryView(dirPath) {
  const gView = document.getElementById('gallery-view');
  const fList = document.getElementById('file-list');
  const heroPrev = document.getElementById('gallery-hero-preview');
  const heroMeta = document.getElementById('gallery-hero-meta');
  const strip = document.getElementById('gallery-strip');

  if (!gView || !fList || !strip || !heroPrev || !heroMeta) return;
  gView.classList.remove('hidden');
  fList.classList.add('hidden');
  renderColHeaders();

  const isSearchActive = Boolean(state.searchQuery && state.searchResults);
  if (dirPath && !isSearchActive) {
    const job = ++_galleryJobId;
    const res = await window.api.readdir(dirPath, state.showHidden);
    if (job !== _galleryJobId || state.currentPath !== dirPath || state.viewMode !== 'gallery') return;
    if (res && !res.error) {
      state.entries = res;
      state.currentPath = dirPath;
    }
  }

  strip.innerHTML = '';
  const sourceEntries = (state.searchQuery && state.searchResults) ? state.searchResults : state.entries;
  const mediaEntries = sortAndFilterEntries(sourceEntries).filter(e => !e.isDir);
  _galleryEntries = mediaEntries;

  if (!mediaEntries.length) {
    state.selectedFile = null;
    state.selectedItems.clear();
    state.focusedIdx = -1;
    heroPrev.innerHTML = `<div style="color:var(--t3);font-size:13px;">${escapeHTML(state.lang === 'en' ? 'No media files in this folder' : 'No hay archivos multimedia en esta carpeta')}</div>`;
    heroMeta.innerHTML = '';
    updateStatus();
    return;
  }

  const foundIdx = state.selectedFile ? mediaEntries.findIndex(e => e.fullPath === state.selectedFile.fullPath) : -1;
  const activeIdx = foundIdx >= 0 ? foundIdx : 0;
  const activeEntry = mediaEntries[activeIdx];
  state.selectedFile = activeEntry;
  state.selectedItems.clear();
  state.selectedItems.add(activeEntry.fullPath);
  state.focusedIdx = activeIdx;
  showGalleryHero(activeEntry);

  mediaEntries.forEach((entry, idx) => {
    const thumb = document.createElement('div');
    thumb.className = 'gallery-thumb' + (entry.fullPath === activeEntry.fullPath ? ' active' : '');
    thumb.dataset.path = entry.fullPath;
    if (isImage(entry.name)) {
      thumb.innerHTML = `<img src="${escapeHTML(mediaUrl(entry.fullPath))}" alt="" loading="lazy"/><span class="gt-name">${escapeHTML(entry.name)}</span>`;
    } else {
      thumb.innerHTML = `<span class="gt-icon">${fileIcon(entry.name, entry.isDir)}</span><span class="gt-name">${escapeHTML(entry.name)}</span>`;
    }
    thumb.addEventListener('click', () => {
      state.selectedFile = entry;
      state.selectedItems.clear();
      state.selectedItems.add(entry.fullPath);
      state.focusedIdx = idx;
      strip.querySelectorAll('.gallery-thumb').forEach(t => t.classList.remove('active'));
      thumb.classList.add('active');
      showGalleryHero(entry);
      updateStatus();
    });
    strip.appendChild(thumb);
  });
  updateStatus();
}

function moveGallerySelection(delta) {
  const strip = document.getElementById('gallery-strip');
  if (!strip || !_galleryEntries.length) return;
  const thumbs = [...strip.querySelectorAll('.gallery-thumb')];
  if (!thumbs.length) return;
  const currentIdx = state.selectedFile
    ? _galleryEntries.findIndex(e => e.fullPath === state.selectedFile.fullPath)
    : -1;
  const baseIdx = currentIdx >= 0 ? currentIdx : 0;
  const newIdx = Math.max(0, Math.min(_galleryEntries.length - 1, baseIdx + delta));
  const entry = _galleryEntries[newIdx];
  const thumb = thumbs[newIdx];
  if (!entry || !thumb) return;

  thumbs.forEach(t => t.classList.remove('active'));
  thumb.classList.add('active');
  thumb.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  state.selectedFile = entry;
  state.selectedItems.clear();
  state.selectedItems.add(entry.fullPath);
  state.focusedIdx = newIdx;

  if (!qlOverlay.classList.contains('hidden')) {
    openQuickLook(entry);
  } else {
    showGalleryHero(entry);
  }
  updateStatus();
}

function showGalleryHero(entry) {
  const heroPrev = document.getElementById('gallery-hero-preview');
  const heroMeta = document.getElementById('gallery-hero-meta');
  if (!heroPrev || !heroMeta) return;

  if (isImage(entry.name)) {
    heroPrev.innerHTML = `<img src="${escapeHTML(mediaUrl(entry.fullPath))}" alt="${escapeHTML(entry.name)}"/>`;
  } else if (isVideo(entry.name)) {
    heroPrev.innerHTML = `<video src="${escapeHTML(mediaUrl(entry.fullPath))}" controls autoplay style="max-height:100%;max-width:100%;"></video>`;
  } else if (isAudio(entry.name)) {
    heroPrev.innerHTML = `<div style="text-align:center;"><div style="font-size:64px;margin-bottom:12px;">🎵</div><button class="audio-play-main" id="gh-play-btn" style="width:48px;height:48px;border-radius:50%;background:var(--accent);color:#fff;border:none;cursor:pointer;font-size:20px;">▶</button></div>`;
    heroPrev.querySelector('#gh-play-btn')?.addEventListener('click', () => playTrackGlobally(entry));
  } else {
    heroPrev.innerHTML = `<div style="font-size:72px;">${fileIcon(entry.name, entry.isDir)}</div>`;
  }

  heroMeta.innerHTML = `
    <span class="gh-title">${escapeHTML(entry.name)}</span>
    <span>${formatSize(entry.size)} · ${formatDate(entry.mtime)}</span>
  `;
}

/* ═══════════════════════════════════════════════════════════════════════════
   DUAL PANE SPLIT VIEW MODE
   ═══════════════════════════════════════════════════════════════════════════ */
let isSplitMode = false;
let secondaryPath = null;
let secondaryEntries = [];

function toggleSplitView() {
  isSplitMode = !isSplitMode;
  const secPane = document.getElementById('secondary-pane');
  const divider = document.getElementById('split-divider');
  const btn = document.getElementById('btn-toggle-split');

  if (btn) btn.classList.toggle('active', isSplitMode);
  if (secPane && divider) {
    secPane.classList.toggle('hidden', !isSplitMode);
    divider.classList.toggle('hidden', !isSplitMode);
  }

  if (isSplitMode) {
    secondaryPath = secondaryPath || state.homeDirs.desktop || state.homeDirs.home || '/';
    loadSecondaryPane(secondaryPath);
  }
}

async function loadSecondaryPane(dirPath) {
  secondaryPath = dirPath;
  const secList = document.getElementById('secondary-file-list');
  if (!secList) return;
  secList.innerHTML = `<div style="padding:10px;color:var(--t3);font-size:12px;">${escapeHTML(t('loading'))}</div>`;
  const res = await window.api.readdir(dirPath, state.showHidden);
  if (res && !res.error) {
    secondaryEntries = res;
    renderSecondaryList();
  }
}

function renderSecondaryList() {
  const secList = document.getElementById('secondary-file-list');
  if (!secList) return;
  secList.innerHTML = '';

  const header = document.createElement('div');
  header.style.cssText = 'display:flex;align-items:center;gap:6px;padding:5px 10px;font-size:11px;font-weight:600;background:var(--bg-toolbar);border-bottom:1px solid var(--border);color:var(--t1);';

  const upBtn = document.createElement('button');
  upBtn.type = 'button';
  upBtn.className = 'nav-hist-btn';
  upBtn.style.cssText = 'width:22px;height:22px;flex-shrink:0;';
  upBtn.title = t('tipUp');
  upBtn.disabled = !secondaryPath || secondaryPath === '/';
  upBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 15 15" fill="none"><path d="M3.5 9.2l4-4 4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  upBtn.addEventListener('click', () => {
    if (!secondaryPath || secondaryPath === '/') return;
    const parent = window.api.dirname(secondaryPath);
    if (parent && parent !== secondaryPath) loadSecondaryPane(parent);
  });

  const pathLabel = document.createElement('span');
  pathLabel.style.cssText = 'flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
  pathLabel.textContent = secondaryPath || '/';
  pathLabel.title = secondaryPath || '/';

  header.appendChild(upBtn);
  header.appendChild(pathLabel);
  secList.appendChild(header);

  const sortedSec = sortAndFilterEntries(secondaryEntries);
  sortedSec.forEach(entry => {
    const el = document.createElement('div');
    el.className = `file-item file-row sec-row${entry.isDir ? ' is-dir' : ''}`;
    el.dataset.path = entry.fullPath;
    el.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 10px;cursor:pointer;font-size:12px;';
    el.innerHTML = `
      <span class="file-icon">${entry.isDir ? macFolderSVG() : fileIcon(entry.name, false)}</span>
      <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHTML(entry.name)}</span>
      <span style="color:var(--t3);font-size:11px;font-variant-numeric:tabular-nums;">${entry.isDir ? '—' : formatSize(entry.size)}</span>
    `;
    el.draggable = true;
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('application/json', JSON.stringify([entry.fullPath]));
      e.dataTransfer.setData('text/plain', entry.fullPath);
      e.dataTransfer.effectAllowed = 'copyMove';
    });
    if (entry.isDir) {
      el.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
        el.classList.add('drag-over');
      });
      el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
      el.addEventListener('drop', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.remove('drag-over');
        const paths = getDroppedPaths(e);
        const valid = paths.filter(p => p !== entry.fullPath && window.api.dirname(p) !== entry.fullPath);
        if (valid.length) {
          const action = e.altKey ? 'copy' : 'move';
          const res = await safeFileTransfer(action, valid, entry.fullPath);
          if (!res?.cancelled && !res?.error) {
            if (action === 'move') {
              valid.forEach(p => dropStackPaths.delete(p));
              updateDropStack();
            }
            await reloadCurrentDir();
            if (secondaryPath) await loadSecondaryPane(secondaryPath);
          }
        }
      });
    }
    el.addEventListener('dblclick', () => {
      if (entry.isDir) loadSecondaryPane(entry.fullPath);
      else window.api.openFile(entry.fullPath);
    });
    secList.appendChild(el);
  });

  if (!secList._dndBound) {
    secList._dndBound = true;
    secList.addEventListener('dragover', (e) => {
      if (!secondaryPath) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
      secList.classList.add('drag-over');
    });
    secList.addEventListener('dragleave', (e) => {
      if (!secList.contains(e.relatedTarget)) secList.classList.remove('drag-over');
    });
    secList.addEventListener('drop', async (e) => {
      secList.classList.remove('drag-over');
      if (!secondaryPath) return;
      e.preventDefault();
      e.stopPropagation();
      const paths = getDroppedPaths(e);
      const valid = paths.filter(p => p !== secondaryPath && window.api.dirname(p) !== secondaryPath);
      if (valid.length) {
        const action = e.altKey ? 'copy' : 'move';
        const res = await safeFileTransfer(action, valid, secondaryPath);
        if (!res?.cancelled && !res?.error) {
          if (action === 'move') {
            valid.forEach(p => dropStackPaths.delete(p));
            updateDropStack();
          }
          await reloadCurrentDir();
          await loadSecondaryPane(secondaryPath);
        }
      }
    });
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   PERSISTENT BACKGROUND AUDIO PLAYER
   ═══════════════════════════════════════════════════════════════════════════ */
let globalAudio = null;
let currentTrack = null;

function setupPersistentPlayer() {
  const playerEl = document.getElementById('persistent-player');
  const playBtn = document.getElementById('pp-play');
  const prevBtn = document.getElementById('pp-prev');
  const nextBtn = document.getElementById('pp-next');
  const seekbar = document.getElementById('pp-seekbar');
  const seekFill = document.getElementById('pp-seek-fill');
  const timeCurr = document.getElementById('pp-time-curr');
  const timeDur = document.getElementById('pp-time-dur');
  const closeBtn = document.getElementById('pp-close');
  const openQlBtn = document.getElementById('pp-open-ql');

  playBtn?.addEventListener('click', () => {
    if (!globalAudio) return;
    if (globalAudio.paused) { globalAudio.play(); playBtn.textContent = '⏸'; }
    else { globalAudio.pause(); playBtn.textContent = '▶'; }
  });

  prevBtn?.addEventListener('click', () => playAdjacentTrack(-1));
  nextBtn?.addEventListener('click', () => playAdjacentTrack(1));

  closeBtn?.addEventListener('click', () => {
    if (globalAudio) { globalAudio.pause(); globalAudio = null; }
    playerEl?.classList.add('hidden');
  });

  openQlBtn?.addEventListener('click', () => {
    if (currentTrack) openQuickLook(currentTrack);
  });

  seekbar?.addEventListener('click', (e) => {
    if (!globalAudio || !globalAudio.duration) return;
    const rect = seekbar.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    globalAudio.currentTime = pos * globalAudio.duration;
  });
}

function playTrackGlobally(entry) {
  currentTrack = entry;
  const playerEl = document.getElementById('persistent-player');
  const titleEl = document.getElementById('pp-title');
  const artistEl = document.getElementById('pp-artist');
  const coverEl = document.getElementById('pp-cover');
  const playBtn = document.getElementById('pp-play');
  const seekFill = document.getElementById('pp-seek-fill');
  const timeCurr = document.getElementById('pp-time-curr');
  const timeDur = document.getElementById('pp-time-dur');

  if (playerEl) playerEl.classList.remove('hidden');
  if (titleEl) titleEl.textContent = entry.name.replace(/\.[^/.]+$/, '');
  if (artistEl) artistEl.textContent = 'FinderView Player';

  if (!globalAudio) {
    globalAudio = new Audio();
    globalAudio.addEventListener('timeupdate', () => {
      if (!globalAudio || !globalAudio.duration) return;
      const pct = (globalAudio.currentTime / globalAudio.duration) * 100;
      if (seekFill) seekFill.style.width = pct + '%';
      if (timeCurr) timeCurr.textContent = fmtSecs(globalAudio.currentTime);
      if (timeDur) timeDur.textContent = fmtSecs(globalAudio.duration);
    });
    globalAudio.addEventListener('ended', () => playAdjacentTrack(1));
  }

  globalAudio.src = mediaUrl(entry.fullPath);
  globalAudio.play().then(() => {
    if (playBtn) playBtn.textContent = '⏸';
  }).catch(() => {});

  window.api.getAlbumArt(entry.fullPath).then(art => {
    if (coverEl) coverEl.src = art || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" fill="%23222"/><text x="8" y="22" fill="%2300f0ff" font-size="16">🎵</text></svg>';
  });
}

function playAdjacentTrack(dir) {
  const audioEntries = state.entries.filter(e => !e.isDir && isAudio(e.name));
  if (!audioEntries.length) return;
  let idx = currentTrack ? audioEntries.findIndex(e => e.fullPath === currentTrack.fullPath) : -1;
  idx = (idx + dir + audioEntries.length) % audioEntries.length;
  playTrackGlobally(audioEntries[idx]);
}

function fmtSecs(s) {
  if (isNaN(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec < 10 ? '0' : ''}${sec}`;
}

/* ═══════════════════════════════════════════════════════════════════════════
   COMMAND PALETTE (⌘K / ⌘P)
   ═══════════════════════════════════════════════════════════════════════════ */
function openCommandPalette() {
  const overlay = document.getElementById('cmd-palette-overlay');
  const input = document.getElementById('cmd-palette-input');
  if (!overlay || !input) return;
  overlay.classList.remove('hidden');
  input.value = '';
  input.focus();
  renderCommandPaletteResults('');
}

function closeCommandPalette() {
  document.getElementById('cmd-palette-overlay')?.classList.add('hidden');
}

function renderCommandPaletteResults(query) {
  const resultsContainer = document.getElementById('cmd-palette-results');
  if (!resultsContainer) return;
  resultsContainer.innerHTML = '';
  const q = query.toLowerCase().trim();
  const items = [];

  const commands = [
    // ── Disk & Storage Tools ──
    { title: `🧬 ${t('findDuplicates')}`, sub: t('findDuplicatesSub'), icon: '🧬', type: 'tool', action: () => openDuplicatesModal() },
    { title: `🔎 ${t('contentSearch')}`, sub: t('contentSearchSub'), icon: '🔎', type: 'tool', action: () => openContentSearchModal() },
    { title: `🐘 ${t('giantFiles')}`, sub: t('giantFilesSub'), icon: '🐘', type: 'tool', action: () => runSmartScan('large_500mb', t('giantFiles')) },
    { title: `📦 ${t('largeFiles')}`, sub: t('largeFilesSub'), icon: '📦', type: 'tool', action: () => runSmartScan('large_100mb', t('largeFiles')) },
    { title: `⏳ ${t('oldFiles1Y')}`, sub: t('oldFiles1YSub'), icon: '⏳', type: 'tool', action: () => runSmartScan('old_1year', t('oldFiles1Y')) },
    { title: `📅 ${t('oldFiles6M')}`, sub: t('oldFiles6MSub'), icon: '📅', type: 'tool', action: () => runSmartScan('old_6months', t('oldFiles6M')) },
    { title: `✨ ${t('modifiedToday')}`, sub: t('modifiedTodaySub'), icon: '✨', type: 'tool', action: () => runSmartScan('modified_today', t('modifiedToday')) },
    { title: `📸 ${t('screenshots')}`, sub: t('screenshotsSub'), icon: '📸', type: 'tool', action: () => runSmartScan('screenshots', t('screenshots')) },
    { title: `📁 ${t('emptyFolders')}`, sub: t('emptyFoldersSub'), icon: '📂', type: 'tool', action: () => runSmartScan('empty_folders', t('emptyFolders')) },
    { title: `💻 ${t('devCaches')}`, sub: t('devCachesSub'), icon: '💻', type: 'tool', action: () => runSmartScan('junk_folders', t('devCaches')) },
    { title: `🧹 ${t('cleanDsStore')}`, sub: t('cleanDsStoreSub'), icon: '🧹', type: 'tool', action: () => cleanDsStoreAction() },
    { title: `📊 ${t('diskAnalyzer')}`, sub: t('diskAnalyzerSub'), icon: '📊', type: 'tool', action: () => openDiskAnalyzer() },

    // ── Quick Actions ──
    { title: t('reopenTab'), sub: t('reopenTabSub'), icon: '↺', type: 'command', action: () => reopenClosedTab() },
    { title: t('newFolder'), sub: t('newFolderSub'), icon: '📁', type: 'command', action: () => createNewFolderAction() },
    { title: t('newFile'), sub: t('newFileSub'), icon: '📄', type: 'command', action: () => createNewTextFileAction() },
    { title: t('toggleHiddenCmd'), sub: t('toggleHiddenCmdSub'), icon: '👁️', type: 'command', action: () => toggleHiddenFiles() },
    { title: t('sidebarToggle'), sub: t('sidebarToggleSub'), icon: '📐', type: 'command', action: () => toggleSidebar() },
    { title: t('previewToggle'), sub: t('previewToggleSub'), icon: '👁️', type: 'command', action: () => togglePreviewPanel() },
    { title: t('openTerminal'), sub: t('openTerminalSub'), icon: '🖥️', type: 'command', action: () => window.api.openTerminal(state.currentPath) },
    { title: t('openEditor'), sub: t('openEditorSub'), icon: '💻', type: 'command', action: () => window.api.openEditor(state.currentPath) },
    { title: t('copyPath'), sub: state.currentPath || '', icon: '📋', type: 'command', action: () => { if (state.currentPath) { window.api.copyToClipboard(state.currentPath); showToast(t('toastPathCopied'), 'info'); } } },
    { title: t('splitView'), sub: t('splitViewSub'), icon: '🪟', type: 'command', action: () => toggleSplitView() },
    { title: t('listView'), sub: t('listViewSub'), icon: '📋', type: 'command', action: () => setView('list') },
    { title: t('gridView'), sub: t('gridViewSub'), icon: '▦', type: 'command', action: () => setView('grid') },
    { title: t('galleryView'), sub: t('galleryViewSub'), icon: '🖼️', type: 'command', action: () => setView('gallery') },
    { title: 'Tema Antigravity', sub: 'Cosmic Cyan & Quantum Indigo', icon: '🚀', type: 'command', action: () => { state.theme='antigravity'; saveSettings(); setTheme('antigravity'); } },
    { title: 'Tema Goku Blue', sub: 'Goku Blue', icon: '⚡', type: 'command', action: () => { state.theme='goku-blue'; saveSettings(); setTheme('goku-blue'); } },
    { title: 'Tema Pink', sub: 'Pink Pastel', icon: '🌸', type: 'command', action: () => { state.theme='pink-light'; saveSettings(); setTheme('pink-light'); } }
  ];

  commands.forEach(c => {
    if (!q || c.title.toLowerCase().includes(q) || String(c.sub || '').toLowerCase().includes(q)) {
      items.push(c);
    }
  });

  state.favorites.forEach(f => {
    const label = getFavoriteDisplayLabel(f);
    if (!q || label.toLowerCase().includes(q) || f.path.toLowerCase().includes(q)) {
      items.push({
        type: 'folder',
        title: label,
        sub: f.path,
        icon: f.icon || '⭐',
        action: () => navigateTo(f.path)
      });
    }
  });

  state.entries.forEach(e => {
    if (!q || e.name.toLowerCase().includes(q)) {
      items.push({
        type: e.isDir ? 'folder' : 'file',
        title: e.name,
        sub: e.fullPath,
        icon: fileIcon(e.name, e.isDir),
        action: () => {
          if (e.isDir) navigateTo(e.fullPath);
          else window.api.openFile(e.fullPath);
        }
      });
    }
  });

  if (!items.length) {
    resultsContainer.innerHTML = `<div style="padding:16px;text-align:center;color:var(--t3);font-size:12px;">${escapeHTML(t('cmdNoResults'))}</div>`;
    return;
  }

  items.slice(0, 35).forEach((item, idx) => {
    const el = document.createElement('div');
    el.className = 'cmd-item' + (idx === 0 ? ' selected' : '');
    const badgeLabel = item.type === 'tool' ? t('badgeDisk') : (item.type === 'command' ? t('badgeAction') : (item.type === 'folder' ? t('badgeFolder') : t('badgeFile')));
    el.innerHTML = `
      <span class="cmd-item-icon">${item.icon}</span>
      <div class="cmd-item-text">
        <span class="cmd-item-title">${escapeHTML(item.title)}</span>
        <span class="cmd-item-sub">${escapeHTML(item.sub)}</span>
      </div>
      <span class="cmd-badge">${escapeHTML(badgeLabel)}</span>
    `;
    el.addEventListener('click', () => {
      closeCommandPalette();
      item.action();
    });
    resultsContainer.appendChild(el);
  });
}

async function runSmartScan(type, label) {
  closeCommandPalette();
  if (!state.currentPath) return;
  const scanJob = ++_searchJobId;
  const scanDir = state.currentPath;
  if (state.viewMode === 'gallery') {
    const heroPrev = document.getElementById('gallery-hero-preview');
    const heroMeta = document.getElementById('gallery-hero-meta');
    if (heroPrev) {
      heroPrev.innerHTML = `<div style="text-align:center;color:var(--t2);"><div style="font-size:40px;margin-bottom:8px;">🔍</div><div style="font-size:14px;font-weight:600;color:var(--t1);">${escapeHTML(t('scanningDisk'))}</div><div style="font-size:12px;margin-top:4px;">${escapeHTML(label)}</div></div>`;
    }
    if (heroMeta) heroMeta.innerHTML = '';
  } else {
    const listEl = document.getElementById('file-list');
    if (listEl) {
      listEl.innerHTML = `
        <div class="empty-state" style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;text-align:center;padding:30px;">
          <div class="es-icon" style="font-size:48px;margin-bottom:12px;">🔍</div>
          <h2 style="font-size:15px;font-weight:600;color:var(--t1);">${escapeHTML(t('scanningDisk'))}</h2>
          <p style="color:var(--t2);font-size:12px;margin-top:4px;">${escapeHTML(label)}</p>
        </div>
      `;
    }
  }
  const results = await window.api.smartScan(scanDir, type);
  if (scanJob !== _searchJobId || state.currentPath !== scanDir) return;
  if (results && results.error) {
    showToast(`${t('errorPrefix')}: ${results.error}`, 'error');
    state.searchResults = [];
  } else {
    state.searchResults = Array.isArray(results) ? results : [];
  }
  state.searchQuery = label;
  rerenderActiveView();
  updateStatus();
}

async function cleanDsStoreAction() {
  closeCommandPalette();
  if (!state.currentPath) return;
  if (confirm(tf('confirmCleanDsStore', { path: state.currentPath }))) {
    const res = await window.api.cleanDsStore(state.currentPath);
    if (res?.error) {
      showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
    } else if (res && res.count > 0) {
      showToast(tf('toastDsStoreCleaned', { n: res.count }), 'success');
      await reloadCurrentDir();
    } else {
      showToast(t('toastDsStoreNone'), 'info');
    }
  }
}

async function openDiskAnalyzer() {
  closeCommandPalette();
  if (!state.currentPath) return;
  const overlay = document.getElementById('disk-analyzer-overlay');
  const body = document.getElementById('disk-analyzer-body');
  if (!overlay || !body) return;
  overlay.classList.remove('hidden');
  body.innerHTML = `
    <div style="text-align:center;padding:28px 10px;">
      <div style="font-size:40px;margin-bottom:10px;">📊</div>
      <div style="font-size:14px;font-weight:600;color:var(--t1);">${escapeHTML(t('diskLoading'))}</div>
      <div style="font-size:12px;color:var(--t3);margin-top:4px;">${escapeHTML(state.currentPath)}</div>
    </div>
  `;

  const data = await window.api.diskBreakdown(state.currentPath);
  if (!data || !data.categories) {
    body.innerHTML = `<div style="text-align:center;padding:20px;color:var(--t2);">${escapeHTML(t('diskError'))}</div>`;
    return;
  }

  const { totalSize, fileCount, dirCount, categories } = data;
  const colors = {
    images: '#ff6b6b',
    videos: '#f06595',
    audio: '#cc5de8',
    docs: '#339af0',
    code: '#20c997',
    archives: '#fcc419',
    other: '#868e96'
  };
  const enCatLabels = {
    images: 'Images',
    videos: 'Videos',
    audio: 'Audio',
    docs: 'Documents',
    code: 'Code',
    archives: 'Archives',
    other: 'Other',
  };

  let segsHtml = '';
  let catsHtml = '';

  Object.entries(categories).forEach(([key, cat]) => {
    const pct = totalSize > 0 ? (cat.size / totalSize) * 100 : 0;
    const color = colors[key] || '#868e96';
    const catLabel = state.lang === 'en' ? (enCatLabels[key] || cat.label) : cat.label;
    if (pct > 0) {
      segsHtml += `<div class="disk-bar-seg" style="width:${pct.toFixed(1)}%;background:${color};" title="${escapeHTML(catLabel)}: ${formatSize(cat.size)} (${pct.toFixed(1)}%)"></div>`;
    }
    catsHtml += `
      <div class="disk-cat-row">
        <div class="disk-cat-left">
          <span class="disk-cat-dot" style="background:${color};"></span>
          <span>${cat.icon} ${escapeHTML(catLabel)}</span>
        </div>
        <div class="disk-cat-right">
          <span class="disk-cat-count">${cat.count} ${escapeHTML(t('diskFiles'))}</span>
          <span class="disk-cat-size">${formatSize(cat.size)}</span>
        </div>
      </div>
    `;
  });

  body.innerHTML = `
    <div style="margin-bottom:14px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-end;">
        <div>
          <div style="font-size:11px;color:var(--t3);text-transform:uppercase;font-weight:600;letter-spacing:0.5px;">${escapeHTML(t('diskUsedSpace'))}</div>
          <div style="font-size:20px;font-weight:700;color:var(--t1);font-variant-numeric:tabular-nums;">${formatSize(totalSize)}</div>
        </div>
        <div style="text-align:right;font-size:12px;color:var(--t2);font-variant-numeric:tabular-nums;">
          ${fileCount} ${escapeHTML(t('diskFiles'))} · ${dirCount} ${escapeHTML(t('diskSubfolders'))}
        </div>
      </div>
      <div class="disk-bar-track">
        ${segsHtml || '<div class="disk-bar-seg" style="width:100%;background:var(--bg-hover);"></div>'}
      </div>
    </div>
    <div style="max-height:240px;overflow-y:auto;padding-right:2px;">
      ${catsHtml}
    </div>
  `;
}

document.getElementById('disk-analyzer-close')?.addEventListener('click', () => {
  document.getElementById('disk-analyzer-overlay')?.classList.add('hidden');
});
document.getElementById('disk-analyzer-btn-close')?.addEventListener('click', () => {
  document.getElementById('disk-analyzer-overlay')?.classList.add('hidden');
});
document.getElementById('disk-analyzer-overlay')?.addEventListener('click', (e) => {
  if (e.target.id === 'disk-analyzer-overlay') {
    e.currentTarget.classList.add('hidden');
  }
});

/* ═══════════════════════════════════════════════════════════════════════════
   DUPLICATE FILE FINDER MODAL (BLAKE3)
   ═══════════════════════════════════════════════════════════════════════════ */
let _dupJobId = 0;
let _dupData = null;
let _dupBusy = false;

function closeDuplicatesModal() {
  _dupJobId++;
  document.getElementById('duplicates-overlay')?.classList.add('hidden');
}

function formatRelativeSubPath(fullPath, basePath) {
  if (!fullPath) return '';
  if (basePath && fullPath.startsWith(basePath)) {
    const rel = fullPath.slice(basePath.length).replace(/^\/+/, '');
    return rel || window.api.basename(fullPath);
  }
  return formatPathDisplay(fullPath);
}

async function openDuplicatesModal() {
  closeCommandPalette();
  if (!state.currentPath) {
    showToast(t('dupNoFolder'), 'info');
    return;
  }
  const overlay = document.getElementById('duplicates-overlay');
  const titleEl = document.getElementById('dup-modal-title');
  const pathEl  = document.getElementById('dup-modal-path');
  if (!overlay) return;

  if (titleEl) titleEl.textContent = t('findDuplicates');
  if (pathEl) {
    pathEl.textContent = formatPathDisplay(state.currentPath);
    pathEl.title = state.currentPath;
  }
  overlay.classList.remove('hidden');
  await scanDuplicates(state.currentPath);
}

async function scanDuplicates(dirPath) {
  const body = document.getElementById('dup-body');
  const cleanAllBtn = document.getElementById('dup-btn-clean-all');
  const rescanBtn = document.getElementById('dup-btn-rescan');
  if (!body) return;

  const jobId = ++_dupJobId;
  _dupData = null;
  _dupBusy = false;
  if (cleanAllBtn) { cleanAllBtn.classList.add('hidden'); cleanAllBtn.disabled = true; }
  if (rescanBtn) rescanBtn.disabled = true;

  body.innerHTML = `
    <div class="fv-sheet-state">
      <div class="fv-spinner" aria-hidden="true"></div>
      <div class="fv-sheet-state-title">${escapeHTML(t('dupScanning'))}</div>
      <div class="fv-sheet-state-sub">${escapeHTML(formatPathDisplay(dirPath))}</div>
    </div>
  `;

  const res = await window.api.findDuplicates(dirPath, null);
  if (jobId !== _dupJobId) return;
  if (rescanBtn) rescanBtn.disabled = false;

  if (!res || res.error || !Array.isArray(res.groups)) {
    body.innerHTML = `
      <div class="fv-sheet-state">
        <div class="fv-sheet-state-icon" aria-hidden="true">⚠️</div>
        <div class="fv-sheet-state-title">${escapeHTML(t('dupError'))}</div>
        ${res?.error ? `<div class="fv-sheet-state-sub">${escapeHTML(res.error)}</div>` : ''}
      </div>
    `;
    return;
  }

  _dupData = {
    dirPath,
    scannedFiles: Number(res.scannedFiles || 0),
    groups: res.groups
      .filter(g => Array.isArray(g.files) && g.files.length >= 2)
      .map(g => ({
        hash: String(g.hash || ''),
        size: Number(g.size || 0),
        files: g.files.map(f => ({
          name: String(f.name || window.api.basename(f.fullPath)),
          fullPath: String(f.fullPath || ''),
          mtime: f.mtime || null,
        })),
      })),
  };

  renderDuplicatesBody();
}

function renderDuplicatesBody() {
  const body = document.getElementById('dup-body');
  const cleanAllBtn = document.getElementById('dup-btn-clean-all');
  if (!body || !_dupData) return;

  // Keep only groups with at least 2 copies remaining
  _dupData.groups = _dupData.groups.filter(g => g.files.length >= 2);
  const groups = _dupData.groups;

  if (!groups.length) {
    if (cleanAllBtn) {
      cleanAllBtn.classList.add('hidden');
      cleanAllBtn.disabled = true;
    }
    body.innerHTML = `
      <div class="fv-sheet-state">
        <div class="fv-sheet-state-icon" aria-hidden="true">✨</div>
        <div class="fv-sheet-state-title">${escapeHTML(t('dupEmptyTitle'))}</div>
        <div class="fv-sheet-state-sub">${escapeHTML(tf('dupEmptySub', { n: _dupData.scannedFiles }))}</div>
      </div>
    `;
    return;
  }

  let totalWasted = 0;
  let totalDupCopies = 0;
  groups.forEach(g => {
    const extra = Math.max(0, g.files.length - 1);
    totalDupCopies += extra;
    totalWasted += extra * g.size;
  });

  if (cleanAllBtn) {
    cleanAllBtn.classList.remove('hidden');
    cleanAllBtn.disabled = _dupBusy || totalDupCopies === 0;
    cleanAllBtn.textContent = `${t('dupCleanAll')} (${totalDupCopies})`;
  }

  body.innerHTML = `
    <div class="dup-summary">
      <div class="dup-stat">
        <div class="dup-stat-label">${escapeHTML(t('dupWastedSpace'))}</div>
        <div class="dup-stat-val dup-stat-val--warn">${escapeHTML(formatSize(totalWasted))}</div>
      </div>
      <div class="dup-stat">
        <div class="dup-stat-label">${escapeHTML(t('dupGroups'))}</div>
        <div class="dup-stat-val">${groups.length} <span style="font-size:11.5px;font-weight:500;color:var(--t2);">(${totalDupCopies} ${escapeHTML(t('diskFiles'))})</span></div>
      </div>
      <div class="dup-stat">
        <div class="dup-stat-label">${escapeHTML(t('dupScannedFiles'))}</div>
        <div class="dup-stat-val">${_dupData.scannedFiles.toLocaleString()}</div>
      </div>
    </div>
    <div class="dup-groups" id="dup-groups-list"></div>
  `;

  const listEl = document.getElementById('dup-groups-list');
  if (!listEl) return;

  const autoExpandLimit = 15;
  groups.forEach((group, gIdx) => {
    const groupEl = document.createElement('div');
    groupEl.className = 'dup-group' + (gIdx >= autoExpandLimit ? ' is-collapsed' : '');

    const wasted = Math.max(0, group.files.length - 1) * group.size;
    const shortHash = group.hash.slice(0, 12) || 'blake3';
    const primaryName = group.files[0]?.name || shortHash;

    const headBtn = document.createElement('button');
    headBtn.type = 'button';
    headBtn.className = 'dup-group-head';
    headBtn.setAttribute('aria-expanded', gIdx < autoExpandLimit ? 'true' : 'false');
    headBtn.innerHTML = `
      <span class="dup-group-chev" aria-hidden="true">${svgChevDown()}</span>
      <span class="dup-hash-pill" title="${escapeHTML(group.hash)}">${escapeHTML(shortHash)}</span>
      <span class="dup-group-name" title="${escapeHTML(primaryName)}">${escapeHTML(primaryName)}</span>
      <span class="dup-group-meta">
        <span class="dup-copies-pill">${escapeHTML(tf('dupCopies', { n: group.files.length }))}</span>
        <span>${escapeHTML(formatSize(group.size))}</span>
        <span class="dup-wasted-tag">+${escapeHTML(formatSize(wasted))}</span>
      </span>
    `;
    headBtn.addEventListener('click', () => {
      const collapsed = groupEl.classList.toggle('is-collapsed');
      headBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    });

    const filesWrap = document.createElement('div');
    filesWrap.className = 'dup-group-files';

    group.files.forEach((file, fIdx) => {
      const row = document.createElement('div');
      row.className = 'dup-file-row';

      const iconSpan = document.createElement('span');
      iconSpan.className = 'dup-file-icon';
      iconSpan.textContent = fileIcon(file.name, false);

      const info = document.createElement('div');
      info.className = 'dup-file-info';
      info.title = file.fullPath;
      info.innerHTML = `
        <div class="dup-file-name-line">
          <span class="dup-file-name">${escapeHTML(file.name)}</span>
          ${fIdx === 0 ? `<span class="dup-keep-badge">${escapeHTML(t('dupKeep'))}</span>` : ''}
        </div>
        <div class="dup-file-path">${escapeHTML(formatRelativeSubPath(file.fullPath, _dupData.dirPath))}</div>
      `;
      info.addEventListener('click', async () => {
        const parent = window.api.dirname(file.fullPath);
        closeDuplicatesModal();
        if (parent && parent !== state.currentPath) {
          await navigateTo(parent);
        }
        const found = state.entries.find(e => e.fullPath === file.fullPath);
        if (found) {
          state.selectedFile = found;
          state.selectedItems.clear();
          state.selectedItems.add(found.fullPath);
          rerenderTree();
          showFileContent(found);
        }
      });

      const trashBtn = document.createElement('button');
      trashBtn.type = 'button';
      trashBtn.className = 'dup-trash-btn';
      trashBtn.textContent = t('dupTrashBtn');
      trashBtn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        if (_dupBusy) return;
        _dupBusy = true;
        trashBtn.disabled = true;
        const res = await window.api.trashItem([file.fullPath]);
        _dupBusy = false;
        if (res && res.error) {
          trashBtn.disabled = false;
          showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
          return;
        }
        group.files = group.files.filter(x => x.fullPath !== file.fullPath);
        renderDuplicatesBody();
        showToast(tf('toastTrashed', { n: 1 }), 'success');
        await reloadCurrentDir(true);
      });

      row.appendChild(iconSpan);
      row.appendChild(info);
      row.appendChild(trashBtn);
      filesWrap.appendChild(row);
    });

    groupEl.appendChild(headBtn);
    groupEl.appendChild(filesWrap);
    listEl.appendChild(groupEl);
  });
}

(function bindDuplicatesModalControls() {
  document.getElementById('dup-close')?.addEventListener('click', closeDuplicatesModal);
  document.getElementById('dup-btn-close')?.addEventListener('click', closeDuplicatesModal);
  document.getElementById('duplicates-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'duplicates-overlay') closeDuplicatesModal();
  });
  document.getElementById('dup-btn-rescan')?.addEventListener('click', () => {
    if (state.currentPath && !_dupBusy) scanDuplicates(state.currentPath);
  });
  document.getElementById('dup-btn-clean-all')?.addEventListener('click', async () => {
    if (!_dupData || _dupBusy) return;
    const toTrash = [];
    _dupData.groups.forEach(g => {
      if (g.files.length >= 2) {
        g.files.slice(1).forEach(f => toTrash.push(f.fullPath));
      }
    });
    if (!toTrash.length) return;
    if (!confirm(tf('dupConfirmCleanAll', { n: toTrash.length }))) return;

    const btn = document.getElementById('dup-btn-clean-all');
    _dupBusy = true;
    if (btn) btn.disabled = true;

    const res = await window.api.trashItem(toTrash);
    _dupBusy = false;

    if (res && res.error) {
      if (btn) btn.disabled = false;
      showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
      return;
    }

    _dupData.groups = [];
    renderDuplicatesBody();
    showToast(tf('dupCleanedToast', { n: toTrash.length }), 'success');
    await reloadCurrentDir(true);
  });
})();

/* ═══════════════════════════════════════════════════════════════════════════
   FULL-TEXT CONTENT SEARCH MODAL (⌘⇧F)
   ═══════════════════════════════════════════════════════════════════════════ */
let _csJobId = 0;
let _csDebounceTimer = null;
let _csResults = [];
let _csSelectedIdx = 0;
let _csLastQuery = '';

function highlightSnippetSafe(rawSnippet, rawQuery) {
  const snippet = String(rawSnippet ?? '');
  const q = String(rawQuery ?? '').trim();
  if (!q) return escapeHTML(snippet);
  const lowerSnippet = snippet.toLowerCase();
  const lowerQ = q.toLowerCase();
  let out = '';
  let idx = 0;
  let pos = lowerSnippet.indexOf(lowerQ, idx);
  while (pos !== -1) {
    out += escapeHTML(snippet.slice(idx, pos));
    out += `<mark class="cs-hl">${escapeHTML(snippet.slice(pos, pos + q.length))}</mark>`;
    idx = pos + q.length;
    pos = lowerSnippet.indexOf(lowerQ, idx);
  }
  out += escapeHTML(snippet.slice(idx));
  return out;
}

function closeContentSearchModal() {
  _csJobId++;
  clearTimeout(_csDebounceTimer);
  document.getElementById('content-search-overlay')?.classList.add('hidden');
}

function openContentSearchModal() {
  closeCommandPalette();
  if (!state.currentPath) {
    showToast(t('dupNoFolder'), 'info');
    return;
  }
  const overlay = document.getElementById('content-search-overlay');
  const input = document.getElementById('cs-input');
  const scope = document.getElementById('cs-scope');
  if (!overlay || !input) return;

  if (scope) {
    const folderName = state.currentPath === '/' ? 'Macintosh HD' : (window.api.basename(state.currentPath) || state.currentPath);
    scope.textContent = folderName;
    scope.title = state.currentPath;
  }

  overlay.classList.remove('hidden');
  input.focus();
  input.select();

  const q = input.value.trim();
  if (q.length >= 2) {
    runContentSearch(q);
  } else {
    renderContentSearchPrompt();
  }
}

function renderContentSearchPrompt() {
  const resultsEl = document.getElementById('cs-results');
  const statusEl = document.getElementById('cs-status');
  _csResults = [];
  _csSelectedIdx = 0;
  if (statusEl) statusEl.textContent = formatPathDisplay(state.currentPath || '');
  if (resultsEl) {
    resultsEl.innerHTML = `
      <div class="fv-sheet-state">
        <div class="fv-sheet-state-icon" aria-hidden="true">🔎</div>
        <div class="fv-sheet-state-title">${escapeHTML(t('contentSearch'))}</div>
        <div class="fv-sheet-state-sub">${escapeHTML(t('csEmptyPrompt'))}</div>
      </div>
    `;
  }
}

async function runContentSearch(rawQuery) {
  const resultsEl = document.getElementById('cs-results');
  const statusEl = document.getElementById('cs-status');
  if (!resultsEl || !state.currentPath) return;

  const q = String(rawQuery || '').trim();
  if (q.length < 2) {
    renderContentSearchPrompt();
    return;
  }

  const jobId = ++_csJobId;
  _csLastQuery = q;
  if (statusEl) statusEl.textContent = t('csSearching');
  resultsEl.innerHTML = `
    <div class="fv-sheet-state">
      <div class="fv-spinner" aria-hidden="true"></div>
      <div class="fv-sheet-state-title">${escapeHTML(t('csSearching'))}</div>
      <div class="fv-sheet-state-sub">${escapeHTML(formatPathDisplay(state.currentPath))}</div>
    </div>
  `;

  const res = await window.api.contentSearch(state.currentPath, q, 120);
  if (jobId !== _csJobId) return;

  if (!res || res.error || !Array.isArray(res)) {
    _csResults = [];
    if (statusEl) statusEl.textContent = t('csError');
    resultsEl.innerHTML = `
      <div class="fv-sheet-state">
        <div class="fv-sheet-state-icon" aria-hidden="true">⚠️</div>
        <div class="fv-sheet-state-title">${escapeHTML(t('csError'))}</div>
        ${res?.error ? `<div class="fv-sheet-state-sub">${escapeHTML(res.error)}</div>` : ''}
      </div>
    `;
    return;
  }

  _csResults = res;
  _csSelectedIdx = 0;

  if (!res.length) {
    if (statusEl) statusEl.textContent = tf('csMatchesSummary', { matches: 0, files: 0 });
    resultsEl.innerHTML = `
      <div class="fv-sheet-state">
        <div class="fv-sheet-state-icon" aria-hidden="true">📂</div>
        <div class="fv-sheet-state-title">${escapeHTML(tf('csNoMatches', { q }))}</div>
        <div class="fv-sheet-state-sub">${escapeHTML(formatPathDisplay(state.currentPath))}</div>
      </div>
    `;
    return;
  }

  const uniqueFiles = new Set(res.map(r => r.fullPath)).size;
  if (statusEl) statusEl.textContent = tf('csMatchesSummary', { matches: res.length, files: uniqueFiles });

  resultsEl.innerHTML = '';
  const frag = document.createDocumentFragment();
  res.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'cs-item' + (idx === 0 ? ' selected' : '');
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
    row.dataset.idx = String(idx);

    const parentDisplay = formatRelativeSubPath(item.parentDir || window.api.dirname(item.fullPath), state.currentPath);
    const snippetHtml = highlightSnippetSafe(item.lineSnippet, q);

    row.innerHTML = `
      <div class="cs-item-head">
        <span class="cs-item-icon">${fileIcon(item.name, false)}</span>
        <span class="cs-item-name" title="${escapeHTML(item.fullPath)}">${escapeHTML(item.name)}</span>
        <span class="cs-line-badge">:${Number(item.lineNumber || 1)}</span>
        <span class="cs-item-dir" title="${escapeHTML(item.parentDir || '')}">${escapeHTML(parentDisplay)}</span>
      </div>
      <div class="cs-item-snippet">${snippetHtml}</div>
    `;

    row.addEventListener('mouseenter', () => {
      setContentSearchSelection(idx, false);
    });
    row.addEventListener('click', () => {
      openContentSearchResult(item);
    });
    frag.appendChild(row);
  });
  resultsEl.appendChild(frag);
}

function setContentSearchSelection(idx, scrollIntoView = true) {
  const resultsEl = document.getElementById('cs-results');
  if (!resultsEl || !_csResults.length) return;
  const clamped = Math.max(0, Math.min(_csResults.length - 1, idx));
  _csSelectedIdx = clamped;
  const rows = resultsEl.querySelectorAll('.cs-item');
  rows.forEach((r, i) => {
    const sel = i === clamped;
    r.classList.toggle('selected', sel);
    r.setAttribute('aria-selected', sel ? 'true' : 'false');
    if (sel && scrollIntoView) {
      r.scrollIntoView({ block: 'nearest' });
    }
  });
}

async function openContentSearchResult(item) {
  if (!item || !item.fullPath) return;
  closeContentSearchModal();

  const targetDir = item.parentDir || window.api.dirname(item.fullPath);
  if (targetDir && targetDir !== state.currentPath) {
    await navigateTo(targetDir);
  }

  const foundEntry = state.entries.find(e => e.fullPath === item.fullPath) || {
    name: item.name || window.api.basename(item.fullPath),
    fullPath: item.fullPath,
    isDir: false,
    size: item.size ?? 0,
    mtime: item.mtime ?? null,
  };

  state.selectedItems.clear();
  state.selectedItems.add(foundEntry.fullPath);
  state.selectedFile = foundEntry;
  const treeIdx = state.treeItems.findIndex(ti => ti.entry.fullPath === foundEntry.fullPath);
  if (treeIdx >= 0) state.focusedIdx = treeIdx;

  document.querySelectorAll('#file-list .file-item.selected, #file-list .file-item.multi-selected')
    .forEach(x => x.classList.remove('selected', 'multi-selected'));
  const rowEl = document.querySelector(`#file-list .file-item[data-path="${CSS.escape(foundEntry.fullPath)}"]`);
  if (rowEl) {
    rowEl.classList.add('selected');
    rowEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  updateStatus();
  await showFileContent(foundEntry);
}

(function bindContentSearchControls() {
  const overlay = document.getElementById('content-search-overlay');
  const input = document.getElementById('cs-input');
  const clearBtn = document.getElementById('cs-clear');
  const closeBtn = document.getElementById('cs-close');

  closeBtn?.addEventListener('click', closeContentSearchModal);
  overlay?.addEventListener('click', (e) => {
    if (e.target.id === 'content-search-overlay') closeContentSearchModal();
  });

  clearBtn?.addEventListener('click', () => {
    if (!input) return;
    input.value = '';
    clearBtn.classList.add('hidden');
    clearTimeout(_csDebounceTimer);
    _csJobId++;
    renderContentSearchPrompt();
    input.focus();
  });

  input?.addEventListener('input', () => {
    const val = input.value;
    clearBtn?.classList.toggle('hidden', !val.length);
    clearTimeout(_csDebounceTimer);
    if (val.trim().length < 2) {
      _csJobId++;
      renderContentSearchPrompt();
      return;
    }
    _csDebounceTimer = setTimeout(() => {
      runContentSearch(val);
    }, 220);
  });

  input?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setContentSearchSelection(_csSelectedIdx + 1, true);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setContentSearchSelection(_csSelectedIdx - 1, true);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = input.value.trim();
      if (_csResults.length && q === _csLastQuery) {
        openContentSearchResult(_csResults[_csSelectedIdx] || _csResults[0]);
      } else if (q.length >= 2) {
        clearTimeout(_csDebounceTimer);
        runContentSearch(q);
      }
    }
  });
})();

async function createNewFolderAction() {
  if (!state.currentPath) return;
  const p = window.api.pathJoin(state.currentPath, state.lang === 'en' ? 'New_Folder' : 'Nueva_Carpeta');
  const res = await window.api.createFolder(p);
  if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
  await reloadCurrentDir();
}

async function createNewTextFileAction() {
  if (!state.currentPath) return;
  const p = window.api.pathJoin(state.currentPath, state.lang === 'en' ? 'New_File.txt' : 'Nuevo_Archivo.txt');
  const res = await window.api.createFile(p);
  if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
  await reloadCurrentDir();
}

/* ═══════════════════════════════════════════════════════════════════════════
   BATCH RENAME MODAL
   ═══════════════════════════════════════════════════════════════════════════ */
let batchRenameFiles = [];
let batchMode = 'replace';

function openBatchRename(paths) {
  batchRenameFiles = paths || Array.from(state.selectedItems);
  if (!batchRenameFiles.length && state.selectedFile) batchRenameFiles = [state.selectedFile.fullPath];
  if (!batchRenameFiles.length) return;

  const modal = document.getElementById('batch-rename-overlay');
  document.getElementById('brm-count').textContent = batchRenameFiles.length;
  modal.classList.remove('hidden');
  updateBatchRenamePreview();
}

function closeBatchRename() {
  document.getElementById('batch-rename-overlay')?.classList.add('hidden');
}

function updateBatchRenamePreview() {
  const previewList = document.getElementById('brm-preview-list');
  if (!previewList) return;
  previewList.innerHTML = '';

  const findVal = document.getElementById('brm-find')?.value || '';
  const replaceVal = document.getElementById('brm-replace')?.value || '';
  const isCase = document.getElementById('brm-case-sensitive')?.checked || false;

  const prefixVal = document.getElementById('brm-prefix')?.value || '';
  const suffixVal = document.getElementById('brm-suffix')?.value || '';

  const numBase = document.getElementById('brm-num-base')?.value || 'Track';
  const numStart = parseInt(document.getElementById('brm-num-start')?.value, 10) || 1;
  const numDigits = parseInt(document.getElementById('brm-num-digits')?.value, 10) || 2;

  batchRenameFiles.forEach((fullPath, idx) => {
    const oldName = fullPath.split('/').pop();
    const ext = oldName.includes('.') ? '.' + oldName.split('.').pop() : '';
    const baseWithoutExt = oldName.slice(0, oldName.length - ext.length);
    let newName = oldName;

    if (batchMode === 'replace') {
      if (findVal) {
        const regex = new RegExp(findVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), isCase ? 'g' : 'gi');
        newName = oldName.replace(regex, replaceVal);
      }
    } else if (batchMode === 'prefix-suffix') {
      newName = `${prefixVal}${baseWithoutExt}${suffixVal}${ext}`;
    } else if (batchMode === 'numbering') {
      const numStr = String(numStart + idx).padStart(numDigits, '0');
      newName = `${numBase} ${numStr}${ext}`;
    }

    const row = document.createElement('div');
    row.className = 'brm-preview-row';
    row.innerHTML = `
      <span class="brm-old-name">${escapeHTML(oldName)}</span>
      <span class="brm-arrow">➔</span>
      <span class="brm-new-name">${escapeHTML(newName)}</span>
    `;
    previewList.appendChild(row);
  });
}

async function applyBatchRename() {
  const findVal = document.getElementById('brm-find')?.value || '';
  const replaceVal = document.getElementById('brm-replace')?.value || '';
  const isCase = document.getElementById('brm-case-sensitive')?.checked || false;

  const prefixVal = document.getElementById('brm-prefix')?.value || '';
  const suffixVal = document.getElementById('brm-suffix')?.value || '';

  const numBase = document.getElementById('brm-num-base')?.value || 'Track';
  const numStart = parseInt(document.getElementById('brm-num-start')?.value, 10) || 1;
  const numDigits = parseInt(document.getElementById('brm-num-digits')?.value, 10) || 2;

  const plan = [];
  const seenTargets = new Set();

  for (let idx = 0; idx < batchRenameFiles.length; idx++) {
    const fullPath = batchRenameFiles[idx];
    const oldName = fullPath.split('/').pop();
    const ext = oldName.includes('.') ? '.' + oldName.split('.').pop() : '';
    const baseWithoutExt = oldName.slice(0, oldName.length - ext.length);
    let newName = oldName;

    if (batchMode === 'replace') {
      if (findVal) {
        const regex = new RegExp(findVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), isCase ? 'g' : 'gi');
        newName = oldName.replace(regex, replaceVal);
      }
    } else if (batchMode === 'prefix-suffix') {
      newName = `${prefixVal}${baseWithoutExt}${suffixVal}${ext}`;
    } else if (batchMode === 'numbering') {
      const numStr = String(numStart + idx).padStart(numDigits, '0');
      newName = `${numBase} ${numStr}${ext}`;
    }

    const parentDir = window.api.dirname(fullPath);
    const targetKey = `${parentDir}/${newName}`.toLowerCase();
    if (seenTargets.has(targetKey)) {
      showToast(state.lang === 'en' ? `Duplicate target name: ${newName}` : `Nombre destino duplicado: ${newName}`, 'error');
      return;
    }
    seenTargets.add(targetKey);
    if (newName && newName !== oldName) {
      plan.push({ fullPath, newName });
    }
  }

  let errorCount = 0;
  let lastError = '';
  for (const item of plan) {
    const res = await window.api.rename(item.fullPath, item.newName);
    if (res && res.error) {
      errorCount++;
      lastError = res.error;
    }
  }
  if (errorCount > 0) {
    showToast(`${t('errorPrefix')}: ${lastError}`, 'error');
  }

  closeBatchRename();
  state.selectedItems.clear();
  state.selectedFile = null;
  await reloadCurrentDir();
}

/* ═══════════════════════════════════════════════════════════════════════════
   KEYBOARD SHORTCUTS
   ═══════════════════════════════════════════════════════════════════════════ */
function isAnyModalOpen() {
  const modalIds = [
    'conflict-overlay',
    'settings-panel',
    'disk-analyzer-overlay',
    'batch-rename-overlay',
    'cmd-palette-overlay',
    'duplicates-overlay',
    'content-search-overlay',
  ];
  return modalIds.some((id) => {
    const el = document.getElementById(id);
    return Boolean(el && !el.classList.contains('hidden'));
  });
}

document.addEventListener('keydown',(e)=>{
  const isCmd = e.metaKey || e.ctrlKey;

  // Ordered topmost-only Escape stack
  if (e.key === 'Escape') {
    const conflictOverlay = document.getElementById('conflict-overlay');
    if (conflictOverlay && !conflictOverlay.classList.contains('hidden')) {
      e.preventDefault(); e.stopPropagation();
      closeConflictModal(null);
      return;
    }
    const cmdOverlay = document.getElementById('cmd-palette-overlay');
    if (cmdOverlay && !cmdOverlay.classList.contains('hidden')) {
      e.preventDefault(); e.stopPropagation();
      closeCommandPalette();
      return;
    }
    const dupOverlay = document.getElementById('duplicates-overlay');
    if (dupOverlay && !dupOverlay.classList.contains('hidden')) {
      e.preventDefault(); e.stopPropagation();
      closeDuplicatesModal();
      return;
    }
    const csOverlay = document.getElementById('content-search-overlay');
    if (csOverlay && !csOverlay.classList.contains('hidden')) {
      e.preventDefault(); e.stopPropagation();
      closeContentSearchModal();
      return;
    }
    const batchOverlay = document.getElementById('batch-rename-overlay');
    if (batchOverlay && !batchOverlay.classList.contains('hidden')) {
      e.preventDefault(); e.stopPropagation();
      closeBatchRename();
      return;
    }
    const diskOverlay = document.getElementById('disk-analyzer-overlay');
    if (diskOverlay && !diskOverlay.classList.contains('hidden')) {
      e.preventDefault(); e.stopPropagation();
      diskOverlay.classList.add('hidden');
      return;
    }
    if (qlOverlay && !qlOverlay.classList.contains('hidden')) {
      e.preventDefault(); e.stopPropagation();
      closeQuickLook();
      return;
    }
    const settingsPanel = document.getElementById('settings-panel');
    if (settingsPanel && !settingsPanel.classList.contains('hidden')) {
      e.preventDefault(); e.stopPropagation();
      closeSettings();
      return;
    }
    const fPopover = document.getElementById('filter-popover');
    if (fPopover && !fPopover.classList.contains('hidden')) {
      e.preventDefault(); e.stopPropagation();
      closeFilterPopover();
      return;
    }
    if (document.getElementById('ctx-menu')) {
      e.preventDefault(); e.stopPropagation();
      removeCtx();
      return;
    }
    const isSearchOpen = Boolean(
      (searchWrap && !searchWrap.classList.contains('search-collapsed')) ||
      (searchInput && (searchInput.value || document.activeElement === searchInput)) ||
      state.searchQuery
    );
    if (isSearchOpen) {
      e.preventDefault(); e.stopPropagation();
      const hadSearchState = Boolean(state.searchQuery || state.searchResults);
      clearSearch();
      searchInput?.blur();
      if (hadSearchState) rerenderActiveView();
      return;
    }
    return;
  }

  // Block all workspace/file-list shortcuts while any modal is visible
  if (isAnyModalOpen()) return;

  // Global saves and Full-Text Content Search (⌘⇧F) work even from inputs/textareas
  if(isCmd&&e.key==='s'){e.preventDefault(); e.stopPropagation();state.editorSaveFn?.();return;}
  if(isCmd&&e.shiftKey&&e.key.toLowerCase()==='f'){e.preventDefault(); e.stopPropagation();openContentSearchModal();return;}

  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
    return;
  }

  const isInteractiveTarget = Boolean(
    e.target instanceof Element && e.target.closest('button, select, input, textarea, [role="button"]')
  );

  if(isCmd&&e.shiftKey&&(e.key==='.'||e.code==='Period')){e.preventDefault(); e.stopPropagation();toggleHiddenFiles();return;}
  if(isCmd&&e.shiftKey&&e.key.toLowerCase()==='t'){e.preventDefault(); e.stopPropagation();reopenClosedTab();return;}
  if(isCmd&&!e.shiftKey&&e.key.toLowerCase()==='t'){e.preventDefault(); e.stopPropagation();openNewTab();return;}
  if(isCmd&&!e.shiftKey&&e.key.toLowerCase()==='w'){e.preventDefault(); e.stopPropagation();closeTab(activeTabId);return;}
  if(isCmd&&e.altKey&&(e.code==='KeyP'||e.key.toLowerCase()==='p')){e.preventDefault(); e.stopPropagation();togglePreviewPanel();return;}
  if(isCmd&&!e.altKey&&(e.key.toLowerCase()==='k'||e.key.toLowerCase()==='p')){e.preventDefault(); e.stopPropagation();openCommandPalette();return;}
  if(isCmd&&e.key.toLowerCase()==='b'){e.preventDefault(); e.stopPropagation();toggleSidebar();return;}
  if(isCmd&&!e.shiftKey&&e.key.toLowerCase()==='d'){e.preventDefault(); e.stopPropagation();toggleSplitView();return;}
  if(isCmd&&e.key==='['){e.preventDefault(); e.stopPropagation();navigateBack();return;}
  if(isCmd&&e.key===']'){e.preventDefault(); e.stopPropagation();navigateForward();return;}
  if(isCmd&&e.altKey&&(e.code==='KeyC'||e.key.toLowerCase()==='c')){
    e.preventDefault(); e.stopPropagation();
    const p = state.selectedFile?.fullPath || state.currentPath;
    if (p) { window.api.copyToClipboard(p); showToast(t('toastPathCopied'), 'info'); }
    return;
  }

  if(e.ctrlKey&&e.key==='Tab'){
    e.preventDefault(); e.stopPropagation();
    if(tabs.length>1){
      const currIdx = tabs.findIndex(t => t.id === activeTabId);
      const nextIdx = e.shiftKey ? (currIdx - 1 + tabs.length) % tabs.length : (currIdx + 1) % tabs.length;
      switchTab(tabs[nextIdx].id);
    }
    return;
  }
  if(isCmd && e.key === '1'){ e.preventDefault(); setView('list'); return; }
  if(isCmd && e.key === '2'){ e.preventDefault(); setView('grid'); return; }
  if(isCmd && e.key === '3'){ e.preventDefault(); setView('gallery'); return; }

  if(isCmd&&e.key.toLowerCase()==='z'){e.preventDefault(); e.stopPropagation();performUndo();return;}
  if(isCmd&&e.shiftKey&&e.key.toLowerCase()==='n'){e.preventDefault(); e.stopPropagation();createNewFolderAction();return;}
  if(isCmd&&!e.shiftKey&&e.key.toLowerCase()==='n'){e.preventDefault(); e.stopPropagation();window.api.newWindow(state.currentPath);return;}
  if(isCmd&&!e.shiftKey&&e.key.toLowerCase()==='f'){e.preventDefault(); e.stopPropagation();searchWrap.classList.remove('search-collapsed');searchInput.focus();return;}
  if(isCmd&&e.key.toLowerCase()==='o'&&state.selectedFile){
    e.preventDefault(); e.stopPropagation();
    if(state.selectedFile.isDir){ navigateTo(state.selectedFile.fullPath); }
    else { window.api.openFile(state.selectedFile.fullPath); }
    return;
  }
  
  // Cmd+A: Select All
  if(isCmd&&e.key.toLowerCase()==='a'){
    e.preventDefault(); e.stopPropagation();
    state.selectedItems.clear();
    if (state.viewMode === 'gallery') {
      _galleryEntries.forEach(entry => state.selectedItems.add(entry.fullPath));
      if (_galleryEntries.length) {
        state.selectedFile = _galleryEntries[_galleryEntries.length - 1];
        state.focusedIdx = _galleryEntries.length - 1;
      }
      updateStatus();
    } else {
      state.treeItems.forEach(item => state.selectedItems.add(item.entry.fullPath));
      if(state.treeItems.length) {
        state.selectedFile = state.treeItems[state.treeItems.length - 1].entry;
        state.focusedIdx = state.treeItems.length - 1;
      }
      rerenderTree();
    }
    return;
  }

  // Cmd+C: Copy
  if(isCmd&&e.key.toLowerCase()==='c'){
    const list = state.selectedItems.size > 0
      ? Array.from(state.selectedItems)
      : (state.selectedFile ? [state.selectedFile.fullPath] : []);
    if(list.length > 0) {
      window._clipboard = { type: 'copy', paths: list };
      showToast(tf('toastClipCopied', { n: list.length }), 'info');
    }
    return;
  }

  // Cmd+X: Cut
  if(isCmd&&e.key.toLowerCase()==='x'){
    const list = state.selectedItems.size > 0
      ? Array.from(state.selectedItems)
      : (state.selectedFile ? [state.selectedFile.fullPath] : []);
    if(list.length > 0) {
      window._clipboard = { type: 'move', paths: list };
      showToast(tf('toastClipCut', { n: list.length }), 'info');
    }
    return;
  }

  // Cmd+V: Paste
  if(isCmd&&e.key.toLowerCase()==='v'){
    if(window._clipboard && window._clipboard.paths.length > 0 && state.currentPath) {
      const dest = (state.selectedFile && state.selectedFile.isDir) ? state.selectedFile.fullPath : state.currentPath;
      const valid = window._clipboard.paths.filter(p => p !== dest);
      if(valid.length) {
        const opType = window._clipboard.type;
        safeFileTransfer(opType, valid, dest).then((res) => {
          if (!res?.cancelled && !res?.error) {
            if (opType === 'move') window._clipboard = null;
            reloadCurrentDir();
          }
        });
      }
    }
    return;
  }

  // Cmd+Backspace or Cmd+Delete: Send to macOS Trash (or Cmd+Alt+Delete for permanent)
  if (isCmd && (e.key === 'Backspace' || e.key === 'Delete' || e.code === 'Backspace' || e.code === 'Delete')) {
    e.preventDefault(); e.stopPropagation();
    const targets = state.selectedItems.size > 0 
      ? Array.from(state.selectedItems) 
      : (state.selectedFile ? [state.selectedFile.fullPath] : []);
    if (targets.length > 0) {
      if (e.altKey) {
        const msg = targets.length === 1 ? t('confirmPermDeleteOne') : tf('confirmPermDeleteMulti', { n: targets.length });
        if (confirm(msg)) {
          window.api.delete(targets).then((res) => {
            if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
            state.selectedItems.clear();
            state.selectedFile = null;
            reloadCurrentDir();
          });
        }
      } else {
        window.api.trashItem(targets).then((res) => {
          if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
          else showToast(tf('toastTrashed', { n: targets.length }), 'info');
          state.selectedItems.clear();
          state.selectedFile = null;
          reloadCurrentDir();
        });
      }
    }
    return;
  }

  // Do not hijack Space/Enter/arrow keys when focus is on an interactive control
  if (isInteractiveTarget && (e.key === ' ' || e.key === 'Enter' || e.key.startsWith('Arrow'))) {
    return;
  }

  // Cmd+Up/Down
  if(isCmd&&e.key==='ArrowDown'&&state.selectedFile){
    e.preventDefault(); e.stopPropagation();
    if(state.selectedFile.isDir) navigateTo(state.selectedFile.fullPath);
    else window.api.openFile(state.selectedFile.fullPath);
    return;
  }
  if(isCmd&&e.key==='ArrowUp'){
    e.preventDefault(); e.stopPropagation();
    if(state.currentPath&&state.currentPath!=='/') navigateTo(window.api.dirname(state.currentPath));
    return;
  }

  if(e.key==='ArrowDown'){
    e.preventDefault(); e.stopPropagation();
    if (state.viewMode === 'gallery') { moveGallerySelection(+1); return; }
    let jump = 1;
    if(state.viewMode==='grid'){
      const items=document.querySelectorAll('#file-list .file-item');
      if(items.length>1){ let cols=0,y=items[0].offsetTop; for(let i=0;i<items.length;i++){if(items[i].offsetTop===y)cols++;else break;} jump=cols||1; }
    }
    moveSelection(jump);
    return;
  }
  if(e.key==='ArrowUp'){
    e.preventDefault(); e.stopPropagation();
    if (state.viewMode === 'gallery') { moveGallerySelection(-1); return; }
    let jump = -1;
    if(state.viewMode==='grid'){
      const items=document.querySelectorAll('#file-list .file-item');
      if(items.length>1){ let cols=0,y=items[0].offsetTop; for(let i=0;i<items.length;i++){if(items[i].offsetTop===y)cols++;else break;} jump=-(cols||1); }
    }
    moveSelection(jump);
    return;
  }
  if(e.key==='ArrowRight'){
    e.preventDefault(); e.stopPropagation();
    if (state.viewMode === 'gallery') { moveGallerySelection(+1); return; }
    if(state.viewMode==='grid'){ moveSelection(+1); return; }
    if(state.selectedFile?.isDir){
      const item=state.treeItems.find(t=>t.entry.fullPath===state.selectedFile.fullPath);
      if(item&&!item.expanded) toggleFolder(item,document.getElementById('file-list'));
    }
    return;
  }
  if(e.key==='ArrowLeft'){
    e.preventDefault(); e.stopPropagation();
    if (state.viewMode === 'gallery') { moveGallerySelection(-1); return; }
    if(state.viewMode==='grid'){ moveSelection(-1); return; }
    if(state.selectedFile?.isDir){
      const item=state.treeItems.find(t=>t.entry.fullPath===state.selectedFile.fullPath);
      if(item?.expanded){toggleFolder(item,document.getElementById('file-list'));return;}
    }
    if(state.currentPath&&state.currentPath!=='/') navigateTo(window.api.dirname(state.currentPath));
    return;
  }

  if(e.key===' '){e.preventDefault(); e.stopPropagation();if(!qlOverlay.classList.contains('hidden')){closeQuickLook();}else if(state.selectedFile&&!state.selectedFile.isDir){openQuickLook(state.selectedFile);}return;}
  if(e.key==='Enter'&&state.selectedFile&&!state.renaming){e.preventDefault(); e.stopPropagation();startRename(state.selectedFile);return;}
  if((e.key==='Backspace'||e.key==='Delete')&&!state.renaming&&qlOverlay.classList.contains('hidden')){if(state.currentPath&&state.currentPath!=='/')navigateTo(window.api.dirname(state.currentPath));}
});

/* ═══════════════════════════════════════════════════════════════════════════
   VIEW TOGGLE + RESIZE SIDEBAR + DIVIDER
   ═══════════════════════════════════════════════════════════════════════════ */
document.getElementById('btn-view-list')?.addEventListener('click',()=>setView('list'));
document.getElementById('btn-view-grid')?.addEventListener('click',()=>setView('grid'));
document.getElementById('btn-view-gallery')?.addEventListener('click',()=>setView('gallery'));
document.getElementById('btn-toggle-split')?.addEventListener('click',()=>toggleSplitView());
document.getElementById('btn-cmd-palette')?.addEventListener('click',()=>openCommandPalette());

function setView(mode){
  state.viewMode = mode || 'list';
  saveSettings();
  const content = document.getElementById('content');
  if (content) {
    content.classList.toggle('view-grid', mode === 'grid');
    content.classList.toggle('view-gallery', mode === 'gallery');
  }
  
  document.getElementById('btn-view-list')?.classList.toggle('active', mode === 'list');
  document.getElementById('btn-view-grid')?.classList.toggle('active', mode === 'grid');
  document.getElementById('btn-view-gallery')?.classList.toggle('active', mode === 'gallery');

  const gView = document.getElementById('gallery-view');
  const fList = document.getElementById('file-list');
  if (mode === 'gallery') {
    gView?.classList.remove('hidden');
    fList?.classList.add('hidden');
    renderColHeaders();
    renderGalleryView(state.currentPath);
  } else {
    gView?.classList.add('hidden');
    const heroPrev = document.getElementById('gallery-hero-preview');
    if (heroPrev) heroPrev.innerHTML = '';
    fList?.classList.remove('hidden');
    renderColHeaders();
    rerenderTree();
  }
}

function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  const div = document.getElementById('divider');
  const btn = document.getElementById('btn-toggle-sidebar');
  if (!sb) return;
  const isHidden = sb.classList.toggle('hidden');
  div?.classList.toggle('hidden', isHidden);
  btn?.classList.toggle('active', !isHidden);
  state.sidebarVisible = !isHidden;
  saveSettings();
}

function togglePreviewPanel() {
  const prev = document.getElementById('preview-panel');
  const div = document.getElementById('preview-divider');
  const btn = document.getElementById('btn-toggle-preview');
  if (!prev) return;
  const isHidden = prev.classList.contains('hidden');
  if (isHidden) {
    if (state.selectedFile) {
      showFileContent(state.selectedFile);
    } else {
      prev.classList.remove('hidden');
      div?.classList.remove('hidden');
      const inner = document.getElementById('preview-inner');
      if (inner) inner.innerHTML = `<div id="preview-placeholder"><div class="prev-empty-icon">👆</div><p>${escapeHTML(t('previewPlaceholder'))}</p></div>`;
    }
    btn?.classList.add('active');
  } else {
    hidePreview();
    btn?.classList.remove('active');
  }
}

/* Sidebar resize */
const divider = document.getElementById('divider');
const sidebar = document.getElementById('sidebar');
let isResizingSb = false;
divider?.addEventListener('mousedown',()=>{
  isResizingSb = true;
  divider.classList.add('dragging');
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
  if (sidebar) sidebar.style.transition = 'none';
});

const prevDivider = document.getElementById('preview-divider');
const prevPanel = document.getElementById('preview-panel');
let isResizingPrev = false;
prevDivider?.addEventListener('mousedown',()=>{
  isResizingPrev = true;
  prevDivider.classList.add('dragging');
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
  if (prevPanel) prevPanel.style.transition = 'none';
});

const splitDivider = document.getElementById('split-divider');
const secondaryPane = document.getElementById('secondary-pane');
let isResizingSplit = false;
splitDivider?.addEventListener('mousedown',()=>{
  isResizingSplit = true;
  splitDivider.classList.add('dragging');
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
});

document.addEventListener('mousemove',(e)=>{
  if(isResizingSb && sidebar){
    sidebar.style.width = Math.max(160, Math.min(e.clientX, 340)) + 'px';
  }
  if(isResizingPrev){
    const maxW = Math.round(window.innerWidth * 0.75);
    const w = Math.max(180, Math.min(window.innerWidth - e.clientX, maxW));
    document.documentElement.style.setProperty('--preview-w', w + 'px');
  }
  if(isResizingSplit && secondaryPane){
    const rightEdge = secondaryPane.getBoundingClientRect().right;
    const maxW = Math.max(300, Math.round(window.innerWidth * 0.65));
    const w = Math.max(220, Math.min(rightEdge - e.clientX, maxW));
    secondaryPane.style.flex = `0 0 ${w}px`;
    secondaryPane.style.width = `${w}px`;
  }
});

document.addEventListener('mouseup',()=>{
  if(isResizingSb){
    isResizingSb = false;
    divider?.classList.remove('dragging');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    if (sidebar) sidebar.style.transition = '';
  }
  if(isResizingPrev){
    isResizingPrev = false;
    prevDivider?.classList.remove('dragging');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    if (prevPanel) prevPanel.style.transition = '';
  }
  if(isResizingSplit){
    isResizingSplit = false;
    splitDivider?.classList.remove('dragging');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }
});

function migratePathMetadata(oldPath, newPath) {
  if (!oldPath || !newPath || oldPath === newPath) return;
  const oldPrefix = oldPath.endsWith('/') ? oldPath : oldPath + '/';
  let tagsChanged = false;
  for (const [k, v] of Object.entries(state.fileTags)) {
    if (k === oldPath || k.startsWith(oldPrefix)) {
      const migrated = k === oldPath ? newPath : newPath + k.slice(oldPath.length);
      delete state.fileTags[k];
      state.fileTags[migrated] = v;
      tagsChanged = true;
    }
  }
  if (tagsChanged) saveSettings();

  let stackChanged = false;
  for (const p of Array.from(dropStackPaths)) {
    if (p === oldPath || p.startsWith(oldPrefix)) {
      const migrated = p === oldPath ? newPath : newPath + p.slice(oldPath.length);
      dropStackPaths.delete(p);
      dropStackPaths.add(migrated);
      stackChanged = true;
    }
  }
  if (stackChanged) updateDropStack();

  if (state.selectedFile?.fullPath === oldPath) {
    state.selectedFile = {
      ...state.selectedFile,
      fullPath: newPath,
      name: window.api.basename(newPath) || state.selectedFile.name,
    };
  } else if (state.selectedFile?.fullPath?.startsWith(oldPrefix)) {
    state.selectedFile = {
      ...state.selectedFile,
      fullPath: newPath + state.selectedFile.fullPath.slice(oldPath.length),
    };
  }
}

function removePathMetadata(paths) {
  const list = (Array.isArray(paths) ? paths : [paths]).filter(Boolean);
  if (!list.length) return;
  const prefixes = list.map((p) => (p.endsWith('/') ? p : p + '/'));
  const matches = (candidate) => list.some((p, i) => candidate === p || candidate.startsWith(prefixes[i]));

  let tagsChanged = false;
  for (const k of Object.keys(state.fileTags)) {
    if (matches(k)) {
      delete state.fileTags[k];
      tagsChanged = true;
    }
  }
  if (tagsChanged) saveSettings();

  let stackChanged = false;
  for (const p of Array.from(dropStackPaths)) {
    if (matches(p)) {
      dropStackPaths.delete(p);
      stackChanged = true;
    }
  }
  if (stackChanged) updateDropStack();

  if (state.selectedFile && matches(state.selectedFile.fullPath)) {
    state.selectedFile = null;
    hidePreview();
  }
}

const originalApi = {
  rename: window.api.rename,
  move: window.api.move,
  copy: window.api.copy,
  delete: window.api.delete,
  trashItem: window.api.trashItem,
};
window.api.rename = async (oldPath, newName) => {
  const res = await originalApi.rename(oldPath, newName);
  if (res && res.success) {
    const resolvedNewPath = res.newPath || window.api.pathJoin(window.api.dirname(oldPath), newName);
    migratePathMetadata(oldPath, resolvedNewPath);
    pushUndo('rename', { oldPath, newPath: resolvedNewPath });
  }
  return res;
};
window.api.move = async (srcs, destDir, conflictPolicy) => {
  const res = await originalApi.move(srcs, destDir, conflictPolicy);
  if (res && (res.success || !res.error) && conflictPolicy !== 'skip' && conflictPolicy !== 'keep-both') {
    const moves = srcs.map(p => ({ from: p, to: window.api.pathJoin(destDir, window.api.basename(p)) }));
    pushUndo('move', { moves });
  }
  return res;
};
window.api.copy = async (srcs, destDir, conflictPolicy) => {
  const res = await originalApi.copy(srcs, destDir, conflictPolicy);
  if (res && (res.success || !res.error) && conflictPolicy !== 'skip' && conflictPolicy !== 'keep-both') {
    const copies = srcs.map(p => window.api.pathJoin(destDir, window.api.basename(p)));
    pushUndo('copy', { copies });
  }
  return res;
};
window.api.delete = async (srcs) => {
  const res = await originalApi.delete(srcs);
  if (res && !res.error) removePathMetadata(srcs);
  return res;
};
window.api.trashItem = async (srcs) => {
  const res = await originalApi.trashItem(srcs);
  if (res && !res.error) removePathMetadata(srcs);
  return res;
};

// Smart filters & tag filter dots inside quiet popover
const filterToggleBtn = document.getElementById('btn-filter-toggle');
const filterPopover = document.getElementById('filter-popover');
const filterActiveDot = document.getElementById('filter-active-dot');

function syncFilterIndicator() {
  const hasFilter = Boolean(state.smartFilter || state.tagFilter);
  filterActiveDot?.classList.toggle('hidden', !hasFilter);
  filterToggleBtn?.classList.toggle('active', hasFilter);
}

function closeFilterPopover() {
  if (!filterPopover || filterPopover.classList.contains('hidden')) return;
  filterPopover.classList.add('hidden');
  filterToggleBtn?.setAttribute('aria-expanded', 'false');
}

filterToggleBtn?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  const isOpen = !filterPopover?.classList.contains('hidden');
  if (isOpen) {
    closeFilterPopover();
  } else {
    filterPopover?.classList.remove('hidden');
    filterToggleBtn.setAttribute('aria-expanded', 'true');
  }
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('#filter-menu-wrap')) closeFilterPopover();
});

document.querySelectorAll('.smart-filter').forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    const type = btn.dataset.type;
    if (state.smartFilter === type) {
      state.smartFilter = null;
      btn.classList.remove('active');
    } else {
      state.smartFilter = type;
      document.querySelectorAll('.smart-filter').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    }
    syncFilterIndicator();
    closeFilterPopover();
    rerenderActiveView();
  });
});

document.querySelectorAll('.tag-filter-dot').forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    const tag = btn.dataset.tag;
    if (state.tagFilter === tag) {
      state.tagFilter = null;
      btn.classList.remove('active');
    } else {
      state.tagFilter = tag;
      document.querySelectorAll('.tag-filter-dot').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    }
    syncFilterIndicator();
    closeFilterPopover();
    rerenderActiveView();
  });
});

// Drop Stack Logic
let dropStackPaths = new Set();
const dsEl = document.getElementById('drop-stack');
const dsItems = document.getElementById('ds-items');
const dsCount = document.getElementById('ds-count');

function updateDropStack() {
  if (dropStackPaths.size > 0) {
    dsEl.classList.remove('hidden');
    dsCount.textContent = dropStackPaths.size;
    dsItems.innerHTML = '';
    Array.from(dropStackPaths).forEach(p => {
      const el = document.createElement('div');
      el.className = 'ds-item';
      el.title = p;
      el.draggable = true;

      const icon = fileIcon(window.api.basename(p), false);
      const name = document.createElement('span');
      name.textContent = `${icon} ${window.api.basename(p)}`;

      const delBtn = document.createElement('span');
      delBtn.className = 'ds-item-del';
      delBtn.innerHTML = '&times;';
      delBtn.title = state.lang === 'en' ? 'Remove from stack' : 'Quitar de la pila';
      delBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        dropStackPaths.delete(p);
        updateDropStack();
      });

      el.appendChild(name);
      el.appendChild(delBtn);

      el.addEventListener('dragstart', (e) => {
        e.dataTransfer.effectAllowed = 'copyMove';
        e.dataTransfer.setData('application/json', JSON.stringify(Array.from(dropStackPaths)));
      });
      dsItems.appendChild(el);
    });
  } else {
    dsEl.classList.add('hidden');
  }
}

document.getElementById('ds-clear')?.addEventListener('click', () => {
  dropStackPaths.clear();
  updateDropStack();
});

document.getElementById('ds-btn-move')?.addEventListener('click', async () => {
  if (dropStackPaths.size === 0 || !state.currentPath) return;
  const list = Array.from(dropStackPaths).filter(p => window.api.dirname(p) !== state.currentPath);
  if (list.length > 0) {
    const res = await safeFileTransfer('move', list, state.currentPath);
    if (!res?.cancelled && !res?.error) {
      list.forEach(p => dropStackPaths.delete(p));
      updateDropStack();
      await reloadCurrentDir();
    }
  } else {
    showToast(t('toastAlreadyInFolder'), 'info');
  }
});

document.getElementById('ds-btn-copy')?.addEventListener('click', async () => {
  if (dropStackPaths.size === 0 || !state.currentPath) return;
  const list = Array.from(dropStackPaths);
  if (list.length > 0) {
    const res = await safeFileTransfer('copy', list, state.currentPath);
    if (!res?.cancelled && !res?.error) {
      await reloadCurrentDir();
    }
  }
});

// Drop files directly INTO drop stack container
dsEl.addEventListener('dragover', (e) => {
  e.preventDefault(); e.stopPropagation();
  e.dataTransfer.dropEffect = 'copy';
});
dsEl.addEventListener('drop', (e) => {
  e.preventDefault(); e.stopPropagation();
  try {
    const raw = e.dataTransfer.getData('application/json');
    if (raw) {
      const data = JSON.parse(raw);
      data.forEach(p => dropStackPaths.add(p));
      updateDropStack();
    }
  } catch(err) {}
});

document.addEventListener('dragstart', (e) => {
  const target = e.target;
  if (!target || typeof target.closest !== 'function') return;
  if (target.closest('.tab-item, .sidebar-item') || !target.closest('.file-item, .sec-row, .grid-card')) return;
  if (dropStackPaths.size === 0) {
    dsCount.textContent = '0';
    dsItems.innerHTML = `<div style="color:var(--t3);font-size:11px;text-align:center;padding:12px;width:100%;">${escapeHTML(t('dsDropHint'))}</div>`;
    dsEl.classList.remove('hidden');
  }
});
document.addEventListener('dragend', () => {
  if (dropStackPaths.size === 0) {
    dsEl.classList.add('hidden');
  }
});

/* ═══════════════════════════════════════════════════════════════════════════
   INIT & EVENT LISTENERS
   ═══════════════════════════════════════════════════════════════════════════ */
async function restoreSavedSession() {
  try {
    const raw = localStorage.getItem('fv-session');
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || !Array.isArray(saved.tabs) || !saved.tabs.length) return null;

    const validTabs = [];
    for (const item of saved.tabs) {
      if (!item || typeof item.path !== 'string' || !item.path) continue;
      const st = await window.api.stat(item.path);
      if (st && !st.error && st.isDir !== false) {
        const tabObj = createTabObj(item.path);
        if (item.title && !item.path.endsWith('.Trash')) tabObj.title = item.title;
        validTabs.push(tabObj);
      }
    }
    if (!validTabs.length) return null;

    const safeIdx = Math.max(0, Math.min(Number(saved.activeIdx || 0), validTabs.length - 1));
    tabs = validTabs;
    activeTabId = validTabs[safeIdx].id;
    renderTabs();
    saveSession();
    return validTabs[safeIdx].path;
  } catch (_) {
    return null;
  }
}

async function init() {
  loadSettings();
  applyI18nStaticDOM();
  state.homeDirs  = await window.api.getHomeDirs();
  state.icloudPath= await window.api.getiCloudPath();
  state.favorites = loadFavorites() || getDefaultFavorites(state.homeDirs);
  setView(state.viewMode);
  await buildSidebar();
  document.getElementById('file-list')?.classList.toggle('compact-mode', state.compactMode);
  document.getElementById('content')?.classList.toggle('compact-grid', state.compactMode);
  document.getElementById('sidebar')?.classList.toggle('compact-sidebar', state.compactSidebar);

  if (!state.sidebarVisible) {
    document.getElementById('sidebar')?.classList.add('hidden');
    document.getElementById('divider')?.classList.add('hidden');
    document.getElementById('btn-toggle-sidebar')?.classList.remove('active');
  } else {
    document.getElementById('btn-toggle-sidebar')?.classList.add('active');
  }

  const urlParams = new URLSearchParams(window.location.search);
  const startParam = urlParams.get('startPath');
  const defaultStart = state.homeDirs.downloads || state.homeDirs.home || '/';

  let activeStartPath = null;
  if (!startParam) {
    activeStartPath = await restoreSavedSession();
  }
  if (!activeStartPath) {
    activeStartPath = startParam || defaultStart;
    initTabs(activeStartPath);
  }
  await navigateTo(activeStartPath, false, false);
  setTimeout(() => {
    const m = document.querySelector(`.sidebar-item[data-path="${CSS.escape(activeStartPath)}"]`);
    if (m) selectSidebarItem(m);
  }, 100);

  document.getElementById('btn-new-tab')?.addEventListener('click', () => openNewTab());
  document.getElementById('btn-hist-back')?.addEventListener('click', () => navigateBack());
  document.getElementById('btn-hist-forward')?.addEventListener('click', () => navigateForward());
  document.getElementById('btn-hist-up')?.addEventListener('click', () => navigateUp());
  document.getElementById('btn-toggle-sidebar')?.addEventListener('click', toggleSidebar);
  document.getElementById('btn-toggle-preview')?.addEventListener('click', togglePreviewPanel);

  // Setup Command Palette listeners
  const cmdInput = document.getElementById('cmd-palette-input');
  cmdInput?.addEventListener('input', (e) => renderCommandPaletteResults(e.target.value));
  cmdInput?.addEventListener('keydown', (e) => {
    const items = Array.from(document.querySelectorAll('#cmd-palette-results .cmd-item'));
    if (!items.length) return;
    const currIdx = items.findIndex(el => el.classList.contains('selected'));
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (currIdx + 1) % items.length;
      items.forEach((el, i) => el.classList.toggle('selected', i === next));
      items[next]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = (currIdx - 1 + items.length) % items.length;
      items.forEach((el, i) => el.classList.toggle('selected', i === prev));
      items[prev]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const active = items[currIdx >= 0 ? currIdx : 0];
      active?.click();
    }
  });
  document.getElementById('cmd-palette-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'cmd-palette-overlay') closeCommandPalette();
  });

  // Setup Batch Rename listeners
  document.getElementById('brm-close')?.addEventListener('click', closeBatchRename);
  document.getElementById('brm-btn-cancel')?.addEventListener('click', closeBatchRename);
  document.getElementById('brm-btn-apply')?.addEventListener('click', applyBatchRename);
  document.getElementById('batch-rename-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'batch-rename-overlay') closeBatchRename();
  });
  document.querySelectorAll('#batch-rename-modal input').forEach(inp => {
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyBatchRename();
      }
    });
  });
  document.querySelectorAll('.brm-tab').forEach(tabBtn => {
    tabBtn.addEventListener('click', () => {
      document.querySelectorAll('.brm-tab').forEach(x => x.classList.remove('active'));
      tabBtn.classList.add('active');
      batchMode = tabBtn.dataset.mode;
      document.getElementById('brm-form-replace')?.classList.toggle('hidden', batchMode !== 'replace');
      document.getElementById('brm-form-prefix-suffix')?.classList.toggle('hidden', batchMode !== 'prefix-suffix');
      document.getElementById('brm-form-numbering')?.classList.toggle('hidden', batchMode !== 'numbering');
      updateBatchRenamePreview();
    });
  });
  ['brm-find','brm-replace','brm-case-sensitive','brm-prefix','brm-suffix','brm-num-base','brm-num-start','brm-num-digits'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateBatchRenamePreview);
    document.getElementById(id)?.addEventListener('change', updateBatchRenamePreview);
  });

  setupPersistentPlayer();

  // Listen for new-window navigate-to messages
  window.api.onNavigateTo && window.api.onNavigateTo((path) => {
    navigateTo(path);
  });

  // Live Filesystem Watcher (300ms debounce)
  let _fsWatchTimer = null;
  window.api.onFsChanged && window.api.onFsChanged((payload) => {
    const changedDir = typeof payload === 'string' ? payload : payload?.dirPath;
    if (!changedDir || changedDir !== state.currentPath || state.renaming) return;
    clearTimeout(_fsWatchTimer);
    _fsWatchTimer = setTimeout(() => {
      if (changedDir === state.currentPath && !state.renaming) {
        reloadCurrentDir(true);
      }
    }, 300);
  });

  // Native macOS App Menu Actions
  window.api.onAppMenuAction && window.api.onAppMenuAction((action) => {
    if (action === 'new-tab') openNewTab();
    else if (action === 'new-window') window.api.newWindow(state.currentPath);
    else if (action === 'close-tab') closeTab(activeTabId);
    else if (action === 'toggle-sidebar') toggleSidebar();
    else if (action === 'toggle-hidden') toggleHiddenFiles();
  });

  // Listen for native external OS file drag-and-drop (Tauri WKWebView)
  window.api.onNativeFileDrop && window.api.onNativeFileDrop(async (paths, position) => {
    if (!paths || !paths.length) return;
    let targetEl = null;
    if (position && typeof position.x === 'number' && typeof position.y === 'number') {
      const dpr = window.devicePixelRatio || 1;
      targetEl = document.elementFromPoint(position.x / dpr, position.y / dpr)
        || document.elementFromPoint(position.x, position.y);
    }

    if (targetEl?.closest('#drop-stack')) {
      paths.forEach(p => dropStackPaths.add(p));
      updateDropStack();
      return;
    }

    const sidebarEl = targetEl?.closest('.sidebar-item[data-path]');
    if (sidebarEl && !sidebarEl.classList.contains('is-file') && sidebarEl.dataset.isDir !== 'false') {
      const dest = sidebarEl.dataset.path;
      if (dest && dest.endsWith('.Trash')) {
        const res = await window.api.trashItem(paths);
        if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
        else showToast(tf('toastTrashed', { n: paths.length }), 'info');
        await reloadCurrentDir();
        return;
      }
      if (dest) {
        const valid = paths.filter(p => window.api.dirname(p) !== dest && p !== dest);
        if (valid.length) {
          const res = await safeFileTransfer('copy', valid, dest);
          if (!res?.cancelled && !res?.error) await reloadCurrentDir();
        }
        return;
      }
    }

    const secPaneEl = targetEl?.closest('#secondary-pane');
    if (secPaneEl && secondaryPath && !secondaryPath.endsWith('.Trash')) {
      const secDirRow = targetEl?.closest('.sec-row.is-dir[data-path]');
      const dest = secDirRow?.dataset.path || secondaryPath;
      const valid = paths.filter(p => window.api.dirname(p) !== dest && p !== dest);
      if (valid.length) {
        const res = await safeFileTransfer('copy', valid, dest);
        if (!res?.cancelled && !res?.error) {
          await reloadCurrentDir();
          await loadSecondaryPane(secondaryPath);
        }
      }
      return;
    }

    const fileDirRow = targetEl?.closest('#file-list .file-item.is-dir[data-path]');
    if (fileDirRow) {
      const dest = fileDirRow.dataset.path;
      if (dest && !dest.endsWith('.Trash')) {
        const valid = paths.filter(p => window.api.dirname(p) !== dest && p !== dest);
        if (valid.length) {
          const res = await safeFileTransfer('copy', valid, dest);
          if (!res?.cancelled && !res?.error) await reloadCurrentDir();
        }
        return;
      }
    }

    if (state.currentPath && !state.currentPath.endsWith('.Trash')) {
      const valid = paths.filter(p => window.api.dirname(p) !== state.currentPath && p !== state.currentPath);
      if (valid.length) {
        const res = await safeFileTransfer('copy', valid, state.currentPath);
        if (!res?.cancelled && !res?.error) await reloadCurrentDir();
      }
    }
  });
}

init();

// Context Menu IPC Handling
window.api.onContextAction && window.api.onContextAction(async (action) => {
  if (!action) return;
  const selected = Array.from(state.selectedItems);
  if (!selected.length && state.selectedFile) selected.push(state.selectedFile.fullPath);
  
  if (action === 'add-to-drop-stack') {
    selected.forEach(p => dropStackPaths.add(p));
    updateDropStack();
    return;
  }
  if (action === 'new-tab') {
    const target = (state.selectedFile && state.selectedFile.isDir) ? state.selectedFile.fullPath : state.currentPath;
    openNewTab(target);
    return;
  }
  if (action === 'new-window') {
    const target = (state.selectedFile && state.selectedFile.isDir) ? state.selectedFile.fullPath : state.currentPath;
    window.api.newWindow(target);
    return;
  }
  if (action === 'open-terminal') {
    const target = (state.selectedFile && state.selectedFile.isDir) ? state.selectedFile.fullPath : state.currentPath;
    window.api.openTerminal(target);
    return;
  }
  if (action === 'open-vscode') {
    const target = selected[0] || state.selectedFile?.fullPath || state.currentPath;
    if (target) window.api.openEditor(target);
    return;
  }
  if (action === 'copy-path') {
    const target = selected.length > 1
      ? selected.join('\n')
      : (selected[0] || state.selectedFile?.fullPath || state.currentPath);
    if (target) {
      window.api.copyToClipboard(target);
      showToast(t('toastPathCopied'), 'info');
    }
    return;
  }
  if (action === 'duplicate') {
    if (!selected.length) return;
    const res = await window.api.duplicate(selected);
    if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
    else {
      showToast(tf('toastDuplicated', { n: selected.length }), 'success');
      await reloadCurrentDir();
    }
    return;
  }
  if (action === 'extract') {
    const target = selected[0] || state.selectedFile?.fullPath;
    if (!target) return;
    showToast(t('toastExtracting'), 'info');
    const res = await window.api.extractArchive(target);
    if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
    else {
      showToast(t('toastExtracted'), 'success');
      await reloadCurrentDir();
    }
    return;
  }
  if (action.startsWith('tag-')) {
    const color = action.replace('tag-', '');
    if (!selected.length) return;
    selected.forEach(p => {
      if (color === 'none') delete state.fileTags[p];
      else state.fileTags[p] = color;
    });
    saveSettings();
    rerenderActiveView();
    showToast(color === 'none' ? t('toastTagCleared') : tf('toastTagApplied', { tag: t('tag_' + color) }), 'info');
    return;
  }
  if (action === 'compress') {
    const res = await window.api.compressZip(selected);
    if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
    else showToast(t('toastCompressed'), 'success');
    await reloadCurrentDir();
    return;
  }
  if (action === 'batch-rename') {
    openBatchRename(selected);
    return;
  }
  if (action === 'trash') {
    const res = await window.api.trashItem(selected);
    if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
    else showToast(tf('toastTrashed', { n: selected.length }), 'info');
    state.selectedItems.clear();
    state.selectedFile = null;
    await reloadCurrentDir();
    return;
  }
  if (action.startsWith('new-file-') || action === 'new-folder') {
    const targetDir = (state.selectedFile && state.selectedFile.isDir) ? state.selectedFile.fullPath : state.currentPath;
    let res;
    if (action === 'new-folder') {
      const p = window.api.pathJoin(targetDir, state.lang === 'en' ? 'New_Folder' : 'Nueva_Carpeta');
      res = await window.api.createFolder(p);
    } else {
      const ext = action.replace('new-file-', '');
      const base = state.lang === 'en' ? 'New_File' : 'Nuevo_Archivo';
      const p = window.api.pathJoin(targetDir, `${base}.${ext}`);
      res = await window.api.createFile(p);
    }
    if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
    await reloadCurrentDir();
    if (res && res.success) {
      setTimeout(() => {
        const item = state.treeItems.find(item => item.entry.fullPath === res.filePath);
        if(item) startRename(item.entry);
      }, 50);
    }
    return;
  }
  if (action === 'delete') {
    const ok = confirm(
      state.lang === 'en'
        ? `Permanently delete ${selected.length} item(s)? This cannot be undone.`
        : `¿Eliminar permanentemente ${selected.length} elemento(s)? Esta acción no se puede deshacer.`
    );
    if (!ok) return;
    const res = await window.api.delete(selected);
    if (res && res.error) showToast(`${t('errorPrefix')}: ${res.error}`, 'error');
    state.selectedItems.clear();
    state.selectedFile = null;
    await reloadCurrentDir();
  } else if (action === 'rename') {
    if (selected.length === 1) {
      const item = state.treeItems.find(item=>item.entry.fullPath===selected[0]);
      if(item) startRename(item.entry);
    } else {
      openBatchRename(selected);
    }
  } else if (action === 'copy') {
    window._clipboard = { type: 'copy', paths: selected };
    showToast(tf('toastClipCopied', { n: selected.length }), 'info');
  } else if (action === 'paste') {
    if(window._clipboard && window._clipboard.paths.length > 0 && state.currentPath) {
      const dest = (state.selectedFile && state.selectedFile.isDir) ? state.selectedFile.fullPath : state.currentPath;
      const valid = window._clipboard.paths.filter(p => p !== dest);
      if(valid.length) {
        const opType = window._clipboard.type;
        const res = await safeFileTransfer(opType, valid, dest);
        if (!res?.cancelled && !res?.error) {
          if(opType === 'move') window._clipboard = null;
          await reloadCurrentDir();
        }
      }
    }
  }
});

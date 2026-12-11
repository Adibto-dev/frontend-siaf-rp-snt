export type DocumentsRecordsTab = 'documents' | 'records';
export type DocumentFlowStatus = 'Elaborado' | 'Verificado';
export type RecordStatus = 'Activo';
export type ColumnVisibility = 'visible' | 'hidden' | 'internal';
export type ColumnGroup = 'default' | 'more' | 'internal';

export type DocumentsRecordsBreadcrumbItem = {
  label: string;
  href?: string;
};

export type DocumentsRecordsCreateDocumentOption = {
  label: string;
  route?: string;
  actionTypes?: string[];
};

export type DocumentsRecordsCreateProcessOption = {
  id: string;
  label: string;
  route?: string;
  documents: string[];
  documentOptions?: DocumentsRecordsCreateDocumentOption[];
  actionTypes: string[];
};

export type DocumentsRecordsRow = {
  selected?: boolean;
  [key: string]: string | boolean | undefined;
};

export type DocumentsRecordsColumn = {
  key: string;
  label: string;
  visibility: ColumnVisibility;
  group: ColumnGroup;
  widthClass?: string;
  /** Valor que se muestra entero en una línea (p. ej. el número de cuenta de registro): la columna crece lo necesario. */
  sinCorte?: boolean;
  align?: 'left' | 'right' | 'center';
  kind?: 'text' | 'document-link' | 'flow-status' | 'record-status' | 'status-tag';
  /** Con `kind: 'status-tag'`: tono de `siaf-status-tag` por valor (p. ej. Procesado → success). Sin valor, «—». */
  tones?: Record<string, 'default' | 'info' | 'success' | 'warning' | 'danger'>;
  /** Cabecera agrupadora: las columnas seguidas con el mismo texto comparten una celda arriba (p. ej. «Libro bancos»). */
  headerGroup?: string;
  /** Término completo de la cabecera agrupadora cuando es una abreviatura (p. ej. «Imp. a trasladar»): sale como tooltip. */
  headerGroupTooltip?: string;
  /** Término completo cuando `label` es una abreviatura del glosario (`ABREVIATURAS`): sale como tooltip. */
  tooltip?: string;
  /** Clave de la fila con el texto del tooltip de la celda (p. ej. la lista de cuentas detrás de «248 cuentas»). */
  cellTooltipKey?: string;
  /** Clave de la fila con el valor que va al Excel cuando difiere del que se ve (p. ej. la lista completa de IDs). */
  exportKey?: string;
  /**
   * Fija la columna a la derecha, junto a las acciones, al desplazar la tabla en horizontal (p. ej. Imp. a trasladar).
   * Solo para las últimas columnas; necesita un ancho en px en `widthClass` (`w-[160px]`).
   */
  stickyRight?: boolean;
};

export type DocumentsRecordsFilterOption = {
  label: string;
  value: string;
};

export type DocumentsRecordsMenuOption = {
  label: string;
  hasChildren?: boolean;
};

/**
 * Consulta remota de la pestaña Documentos: búsqueda + paginación resueltas
 * por el backend. La emite `siaf-documents-records-page` vía `(documentsQueryChange)`
 * cuando la config declara `serverQuery`.
 */
export type DocumentsQuery = {
  search: string;
  page: number;
  limit: number;
};

/** Acción de ícono por fila en la pestaña Registros (va antes del historial). */
export type DocumentsRecordsRowAction = {
  id: string;
  /** Nombre de Material Icons. */
  icon: string;
  /** Texto del tooltip y del `aria-label`. */
  label: string;
  /** Deshabilita la acción en esa fila (p. ej. sin documento de sustento). */
  disabled?: (row: DocumentsRecordsRow) => boolean;
};

/**
 * `actionId` del ícono de historial de Registros con `recordHistoryKind: 'propio'`: la página no abre panel, emite
 * `recordActionTriggered` con este id y el proceso muestra su propio historial.
 */
export const ACCION_HISTORIAL_REGISTRO = 'historial';

export type DocumentsRecordsRowActionEvent = { actionId: string; row: DocumentsRecordsRow };

export type DocumentsRecordsConfig = {
  title: string;
  processId: string;
  defaultRequestRoute: string;
  createDocumentOptions: DocumentsRecordsCreateProcessOption[];
  breadcrumbs: DocumentsRecordsBreadcrumbItem[];
  documentRows: DocumentsRecordsRow[];
  /**
   * Modo servidor para la pestaña Documentos: `documentRows` ya viene
   * filtrado y paginado por el backend, así que la página no filtra por texto
   * ni pagina en memoria — emite `(documentsQueryChange)` y muestra `total`
   * en el paginador. Sin este campo, todo sigue en memoria (módulos mock).
   */
  serverQuery?: { total: number };
  /**
   * Modo servidor para la pestaña Registros — mismo contrato que
   * `serverQuery` pero para `recordRows`, emitiendo `(recordsQueryChange)`.
   */
  serverRecordsQuery?: { total: number };
  recordRows: DocumentsRecordsRow[];
  documentColumns: DocumentsRecordsColumn[];
  recordColumns: DocumentsRecordsColumn[];
  documentTableMinWidthClass: string;
  recordTableMinWidthClass: string;
  recordTrackKey: string;
  recordHistoryDocumentLabel: string;
  /** Variante del panel "Historial del registro" de la pestaña Registros:
   *  'cuenta' (default, plan de cuentas) o 'asiento' (asiento de ajuste). */
  recordHistoryKind?: 'cuenta' | 'asiento' | 'documento' | 'propio';
  /** Acciones de ícono por fila en Registros, antes del historial; la página las reemite en `recordActionTriggered`. */
  recordRowActions?: DocumentsRecordsRowAction[];
  /** Ruta del detalle de un registro: con ella, la fila entera de Registros abre esa página (salvo sus controles). */
  recordRoute?: (row: DocumentsRecordsRow) => string;
  // Filtros para tab Documentos
  statusFilterOptions: string[];
  actionTypeFilterOptions: string[];
  filterCampoOptions: DocumentsRecordsFilterOption[];
  filterValorOptions: DocumentsRecordsFilterOption[];
  fieldsMenuOptions: DocumentsRecordsMenuOption[];
  // Filtros específicos para tab Registros (reemplazan Estado/Tipo de acción)
  recordFilter1Options?: string[];
  recordFilter1Label?: string;
  recordFilter1Key?: string;
  recordFilter2Options?: string[];
  recordFilter2Label?: string;
  recordFilter2Key?: string;
  // Filtros personalizados (+) específicos de Registros
  recordFilterCampoOptions?: DocumentsRecordsFilterOption[];
  recordFilterValorOptions?: DocumentsRecordsFilterOption[];
  // Controla el botón de acción principal en la sección de documentos
  // 'verificar' = rol CREADOR (selecciona Elaborados y verifica)
  // 'aprobar'   = rol APROBADOR (selecciona Verificados y aprueba)
  accionPrincipal?: 'verificar' | 'aprobar';
  /** Solo la DGTP registra este documento: el creador de una entidad lo consulta (sin «Crear» ni «Verificar»). */
  soloDgtpCrea?: boolean;
  /**
   * Proceso de solo consulta: sin botón "+Crear documento" ni acción
   * principal (Verificar/Aprobar), y sin filtrar las filas por los
   * estados del rol. Útil para procesos cuyos documentos genera un
   * motor externo (p.ej. pedidos de contabilización).
   */
  modoConsulta?: boolean;
  /**
   * Flujo sin verificación ni aprobador (el creador autoriza en el formulario): sin acción principal en bloque y sin
   * filtrar las filas por rol. A diferencia de `modoConsulta`, respeta `createDocumentOptions`.
   */
  flujoDirecto?: boolean;
  /**
   * Personaliza el "Historial del documento" de una fila: permite
   * aportar atributos propios y filas de historial pre-resueltas
   * (documentos que no son solicitudes del workflow, ej. asientos de
   * apertura anual). Lo devuelto se mezcla sobre el summary estándar.
   */
  buildDocumentHistory?: (row: DocumentsRecordsRow) => Record<string, unknown> | null | undefined;
};

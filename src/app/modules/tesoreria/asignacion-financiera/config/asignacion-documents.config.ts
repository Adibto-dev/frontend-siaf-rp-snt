import { ESTADO } from '../../../../core/models/documento.model';
import type {
  DocumentsRecordsColumn,
  DocumentsRecordsConfig,
  DocumentsRecordsFilterOption,
  DocumentsRecordsMenuOption,
} from '../../../../shared/types/documents-records.types';
import { ABREVIATURAS } from '../../../../shared/utils/abreviaturas.util';
import { buildProcessBreadcrumbs } from '../../../../shared/utils/breadcrumbs.util';
import { nombreDeProceso } from '../../../../shared/utils/process-tree.util';
import { CREATE_DOCUMENT_OPTIONS, PROCESS_ID, PROCESS_ROUTE, REQUEST_ROUTE } from './asignacion.rutas';

/**
 * Configuración de «Documentos de asignación financiera» (Figma 781:62657). La pantalla la pinta
 * `siaf-documents-records-page`: aquí solo van las columnas, los filtros y las opciones.
 */

const documentColumns: DocumentsRecordsColumn[] = [
  { key: 'document', label: 'Documento', visibility: 'visible', group: 'default', widthClass: 'w-[340px]', kind: 'document-link' },
  { key: 'number', label: 'Número', visibility: 'visible', group: 'default', widthClass: 'w-[280px]' },
  { key: 'actionType', label: 'Tipo de acción', visibility: 'visible', group: 'default', widthClass: 'w-[160px]' },
  { key: 'status', label: 'Estado', visibility: 'visible', group: 'default', widthClass: 'w-[150px]', kind: 'flow-status' },
  { key: 'system', label: 'Sistema', visibility: 'visible', group: 'default', widthClass: 'w-[160px]' },
  { key: 'date', label: 'Fecha de registro', visibility: 'visible', group: 'default', widthClass: 'w-[170px]' },
  { key: 'entity', label: 'Entidad', visibility: 'visible', group: 'default', widthClass: 'w-[320px]' },
  { key: 'creator', label: 'Creador', visibility: 'hidden', group: 'more', widthClass: 'w-[220px]' },
  { key: 'subject', label: 'Asunto/Motivo', visibility: 'hidden', group: 'more', widthClass: 'w-[280px]' },
  { key: 'requesterArea', label: 'Área solicitante', visibility: 'hidden', group: 'more', widthClass: 'w-[240px]' },
  { key: 'evaluationDate', label: 'Fecha de evaluación', visibility: 'hidden', group: 'more', widthClass: 'w-[200px]' },
  { key: 'evaluationUser', label: 'Usuario de evaluación', visibility: 'hidden', group: 'more', widthClass: 'w-[220px]' },
  { key: 'approvalDate', label: 'Fecha de aprobación', visibility: 'hidden', group: 'more', widthClass: 'w-[200px]' },
  { key: 'approvalUser', label: 'Usuario de aprobación', visibility: 'hidden', group: 'more', widthClass: 'w-[220px]' },
];

/** Acción de fila de Registros: abre el panel con el origen y sus destinos. */
export const ACCION_VER_DESTINOS = 'ver-destinos';

/**
 * Registros (definición del usuario, 2026-12-28), como en Traslado: secuencia, fecha de asignación, cuenta principal (la
 * de origen o, en Deducción, la de destino), moneda, estados, documento que lo creó y total. Las demás cuentas se ven en
 * «Ver detalle de la asignación»; el resto de datos queda en «más columnas».
 */
const recordColumns: DocumentsRecordsColumn[] = [
  { key: 'secuencia', label: ABREVIATURAS.secuencia.abreviatura, tooltip: ABREVIATURAS.secuencia.termino, visibility: 'visible', group: 'default', widthClass: 'w-[100px]' },
  { key: 'fechaAsignacion', label: ABREVIATURAS.fechaAsignacion.abreviatura, tooltip: ABREVIATURAS.fechaAsignacion.termino, visibility: 'visible', group: 'default', widthClass: 'w-[130px]' },
  { key: 'cuentaDescripcion', label: 'Descripción', visibility: 'visible', group: 'default', widthClass: 'w-[380px] min-w-[300px]' },
  { key: 'moneda', label: 'Moneda', visibility: 'visible', group: 'default', widthClass: 'w-[100px]' },
  // Propuesta 2026-12-18: procesamiento simulado como en Traslado.
  { key: 'procesamiento', label: 'Estado de procesamiento', visibility: 'visible', group: 'default', widthClass: 'w-[160px]', kind: 'status-tag',
    tones: { Pendiente: 'warning', Registrado: 'default', Procesado: 'success', Rechazado: 'danger' } },
  { key: 'status', label: 'Estado de registro', visibility: 'visible', group: 'default', widthClass: 'w-[140px]', kind: 'record-status' },
  { key: 'number', label: 'Número', headerGroup: 'Documentos', visibility: 'visible', group: 'default', widthClass: 'min-w-[240px]', kind: 'document-link', sinCorte: true },
  { key: 'descripcionDocumento', label: 'Descripción', headerGroup: 'Documentos', visibility: 'visible', group: 'default', widthClass: 'w-[320px] min-w-[320px]' },
  { key: 'cuentaId', label: ABREVIATURAS.idCorrelativo.abreviatura, tooltip: ABREVIATURAS.idCorrelativo.termino, visibility: 'hidden', group: 'more', widthClass: 'min-w-[140px]', sinCorte: true },
  { key: 'cuentaNumero', label: 'N.° de cuenta de registro', visibility: 'hidden', group: 'more', widthClass: 'min-w-[220px]', sinCorte: true },
  { key: 'tipoDestino', label: 'Tipo de destino', visibility: 'hidden', group: 'more', widthClass: 'min-w-[140px]', sinCorte: true },
  { key: 'periodo', label: 'Período', visibility: 'hidden', group: 'more', widthClass: 'min-w-[280px]', sinCorte: true },
  { key: 'fechaProcesamiento', label: ABREVIATURAS.fechaProcesamiento.abreviatura, tooltip: ABREVIATURAS.fechaProcesamiento.termino, visibility: 'hidden', group: 'more', widthClass: 'min-w-[160px]' },
  { key: 'cuentaBancaria', label: 'Cuenta bancaria', visibility: 'hidden', group: 'more', widthClass: 'w-[220px]' },
  { key: 'denominacion', label: 'Denominación', visibility: 'hidden', group: 'more', widthClass: 'w-[260px]' },
  // Fija a la derecha, junto a las acciones, al desplazar la tabla.
  { key: 'total', label: ABREVIATURAS.importeAsignar.abreviatura, tooltip: ABREVIATURAS.importeAsignar.termino, visibility: 'visible', group: 'default', widthClass: 'w-[170px]', align: 'right', stickyRight: true },
];

const fieldsMenuOptions: DocumentsRecordsMenuOption[] = [
  { label: 'Documento' },
  { label: 'Tipo de acción' },
  { label: 'Estado' },
  { label: 'Fecha de registro', hasChildren: true },
  { label: 'Entidad' },
];

const filterCampoOptions: DocumentsRecordsFilterOption[] = [
  { label: 'Documento', value: 'document' },
  { label: 'Número', value: 'number' },
  { label: 'Tipo de acción', value: 'actionType' },
  { label: 'Estado', value: 'status' },
  { label: 'Fecha', value: 'date' },
  { label: 'Entidad', value: 'entity' },
];

const filterValorOptions: DocumentsRecordsFilterOption[] = [
  { label: ESTADO.ELABORADO, value: ESTADO.ELABORADO },
  { label: ESTADO.VERIFICADO, value: ESTADO.VERIFICADO },
  { label: ESTADO.VALIDADO, value: ESTADO.VALIDADO },
  { label: ESTADO.APROBADO, value: ESTADO.APROBADO },
  { label: 'Creación', value: 'Creación' },
];

export const ASIGNACION_DOCUMENTS_CONFIG: DocumentsRecordsConfig = {
  // Título = nombre del MFD en el menú de procesos.
  title: nombreDeProceso(PROCESS_ID, 'Documentos de asignación financiera'),
  processId: PROCESS_ID,
  defaultRequestRoute: REQUEST_ROUTE,
  createDocumentOptions: CREATE_DOCUMENT_OPTIONS,
  breadcrumbs: buildProcessBreadcrumbs(PROCESS_ID, PROCESS_ROUTE),
  documentRows: [],
  recordRows: [],
  documentColumns,
  recordColumns,
  recordRowActions: [{ id: ACCION_VER_DESTINOS, icon: 'account_tree', label: 'Ver detalle de la asignación' }],
  documentTableMinWidthClass: 'min-w-[1700px]',
  recordTableMinWidthClass: 'min-w-[1700px]',
  recordTrackKey: 'recordId',
  recordHistoryDocumentLabel: 'Solicitud de Asignación Financiera',
  recordHistoryKind: 'propio',
  // Observar deja el documento en Observado (definición del usuario, 2026-12-15).
  statusFilterOptions: [ESTADO.ELABORADO, ESTADO.VERIFICADO, ESTADO.VALIDADO, ESTADO.OBSERVADO, ESTADO.APROBADO, ESTADO.RECHAZADO],
  actionTypeFilterOptions: ['Creación'],
  filterCampoOptions,
  filterValorOptions,
  fieldsMenuOptions,
  recordFilter1Label: 'Período',
  recordFilter1Key: 'tipoPeriodicidad',
  recordFilter1Options: ['Mensual', 'Anual'],
  recordFilter2Label: 'Moneda',
  recordFilter2Key: 'moneda',
  recordFilter2Options: ['PEN', 'USD'],
  recordFilterCampoOptions: [
    { label: 'Cuenta bancaria', value: 'cuentaBancaria' },
    { label: 'Período', value: 'tipoPeriodicidad' },
    { label: 'Moneda', value: 'moneda' },
    { label: 'Tipo de destino', value: 'tipoDestino' },
  ],
  recordFilterValorOptions: [
    { label: 'Mensual', value: 'Mensual' },
    { label: 'Semestral', value: 'Semestral' },
    { label: 'Anual', value: 'Anual' },
    { label: 'PEN', value: 'PEN' },
    { label: 'USD', value: 'USD' },
    { label: 'Asignación', value: 'Asignación' },
    { label: 'Deducción', value: 'Deducción' },
  ],
};

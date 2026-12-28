import { ESTADO } from '../../../../core/models/documento.model';
import type {
  DocumentsRecordsColumn,
  DocumentsRecordsConfig,
  DocumentsRecordsFilterOption,
  DocumentsRecordsMenuOption,
} from '../../../../shared/types/documents-records.types';
import { buildProcessBreadcrumbs } from '../../../../shared/utils/breadcrumbs.util';
import { nombreDeProceso } from '../../../../shared/utils/process-tree.util';
import { ABREVIATURAS } from '../../../../shared/utils/abreviaturas.util';
import { NOMBRE_DOCUMENTO } from '../models/traslado.model';
import { CREATE_DOCUMENT_OPTIONS, PROCESS_ID, PROCESS_ROUTE, REQUEST_ROUTE } from './traslados.rutas';

/**
 * Configuración de «Documentos y registros» del traslado entre cuentas de registros (Figma 2.10.6.6). La pantalla
 * completa la pinta `siaf-documents-records-page`: aquí solo se dice qué columnas, filtros y opciones tiene.
 */

const documentColumns: DocumentsRecordsColumn[] = [
  { key: 'document', label: 'Documento', visibility: 'visible', group: 'default', widthClass: 'w-[380px]', kind: 'document-link' },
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

/**
 * Registros (definición del usuario, 2026-12-28): una fila por traslado aprobado, con su secuencia, la fecha de traslado,
 * la cuenta principal (la de origen o, en «Por cuenta de destino», la de destino), la moneda, los estados, el documento
 * que lo creó y el total. Las demás
 * cuentas se ven en «Ver detalle del traslado»; el resto de datos queda en «más columnas».
 */
const recordColumns: DocumentsRecordsColumn[] = [
  { key: 'secuencia', label: ABREVIATURAS.secuencia.abreviatura, tooltip: ABREVIATURAS.secuencia.termino, visibility: 'visible', group: 'default', widthClass: 'w-[100px]' },
  { key: 'fechaTraslado', label: ABREVIATURAS.fechaTraslado.abreviatura, tooltip: ABREVIATURAS.fechaTraslado.termino, visibility: 'visible', group: 'default', widthClass: 'w-[130px]' },
  { key: 'cuentaDescripcion', label: 'Descripción', visibility: 'visible', group: 'default', widthClass: 'w-[380px] min-w-[300px]' },
  { key: 'moneda', label: 'Moneda', visibility: 'visible', group: 'default', widthClass: 'w-[100px]' },
  { key: 'procesamiento', label: 'Estado de procesamiento', visibility: 'visible', group: 'default', widthClass: 'w-[160px]', kind: 'status-tag',
    tones: { Pendiente: 'warning', Registrado: 'default', Procesado: 'success', Rechazado: 'danger' } },
  { key: 'status', label: 'Estado de registro', visibility: 'visible', group: 'default', widthClass: 'w-[140px]', kind: 'record-status' },
  { key: 'number', label: 'Número', headerGroup: 'Documentos', visibility: 'visible', group: 'default', widthClass: 'min-w-[240px]', kind: 'document-link', sinCorte: true },
  { key: 'descripcionDocumento', label: 'Descripción', headerGroup: 'Documentos', visibility: 'visible', group: 'default', widthClass: 'w-[320px] min-w-[320px]' },
  { key: 'cuentaId', label: ABREVIATURAS.idCorrelativo.abreviatura, tooltip: ABREVIATURAS.idCorrelativo.termino, visibility: 'hidden', group: 'more', widthClass: 'min-w-[140px]', sinCorte: true },
  { key: 'cuentaNumero', label: 'N.° de cuenta de registro', visibility: 'hidden', group: 'more', widthClass: 'min-w-[220px]', sinCorte: true },
  { key: 'tipoTraslado', label: 'Tipo de traslado', visibility: 'hidden', group: 'more', widthClass: 'min-w-[140px]', sinCorte: true },
  { key: 'modalidad', label: 'Modalidad', visibility: 'hidden', group: 'more', widthClass: 'w-[260px]' },
  { key: 'fechaProcesamiento', label: ABREVIATURAS.fechaProcesamiento.abreviatura, tooltip: ABREVIATURAS.fechaProcesamiento.termino, visibility: 'hidden', group: 'more', widthClass: 'min-w-[160px]' },
  { key: 'cuentaBancaria', label: 'Cuenta bancaria', visibility: 'hidden', group: 'more', widthClass: 'w-[220px]' },
  { key: 'denominacion', label: 'Denominación', visibility: 'hidden', group: 'more', widthClass: 'w-[260px]' },
  // Fijas a la derecha, junto a las acciones, al desplazar la tabla (van al final por eso).
  { key: 'importeNacional', label: ABREVIATURAS.importeNacional.abreviatura, tooltip: ABREVIATURAS.importeNacional.termino, visibility: 'hidden', group: 'more', widthClass: 'w-[160px]', align: 'right', stickyRight: true },
  { key: 'importeCuenta', label: ABREVIATURAS.importeDebitar.abreviatura, tooltip: ABREVIATURAS.importeDebitar.termino, visibility: 'visible', group: 'default', widthClass: 'w-[170px]', align: 'right', stickyRight: true },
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
  { label: ESTADO.APROBADO, value: ESTADO.APROBADO },
  { label: 'Creación', value: 'Creación' },
];

/** Acción de fila de Registros: ver las cuentas de origen y destino del traslado. */
export const ACCION_VER_CUENTAS = 'ver-cuentas';

export const TRASLADOS_DOCUMENTS_CONFIG: DocumentsRecordsConfig = {
  soloDgtpCrea: true,
  // Título = nombre del MFD en el menú de procesos.
  title: nombreDeProceso(PROCESS_ID, 'Traslado de recursos entre cuentas de registros'),
  processId: PROCESS_ID,
  defaultRequestRoute: REQUEST_ROUTE,
  createDocumentOptions: CREATE_DOCUMENT_OPTIONS,
  breadcrumbs: buildProcessBreadcrumbs(PROCESS_ID, PROCESS_ROUTE),
  documentRows: [],
  recordRows: [],
  documentColumns,
  recordColumns,
  documentTableMinWidthClass: 'min-w-[1800px]',
  recordTableMinWidthClass: 'min-w-[1700px]',
  recordTrackKey: 'recordId',
  // Ícono del Figma antes del historial: las cuentas de origen y destino del traslado.
  recordRowActions: [{ id: ACCION_VER_CUENTAS, icon: 'account_tree', label: 'Ver detalle del traslado' }],
  recordHistoryDocumentLabel: NOMBRE_DOCUMENTO,
  // El historial de un registro es el del documento que lo creó.
  recordHistoryKind: 'propio',
  // Observar deja el documento en Observado (definición del usuario, 2026-12-15).
  statusFilterOptions: [ESTADO.ELABORADO, ESTADO.VERIFICADO, ESTADO.OBSERVADO, ESTADO.APROBADO, ESTADO.RECHAZADO],
  actionTypeFilterOptions: ['Creación'],
  filterCampoOptions,
  filterValorOptions,
  fieldsMenuOptions,
  recordFilter1Label: 'Estado de procesamiento',
  recordFilter1Key: 'procesamiento',
  recordFilter1Options: ['Pendiente', 'Registrado', 'Procesado', 'Rechazado'],
  recordFilter2Label: 'Moneda',
  recordFilter2Key: 'moneda',
  recordFilter2Options: ['PEN', 'USD'],
  recordFilterCampoOptions: [
    { label: 'Cuenta bancaria', value: 'cuentaBancaria' },
    { label: 'Tipo de traslado', value: 'tipoTraslado' },
    { label: 'Modalidad', value: 'modalidad' },
    { label: 'Moneda', value: 'moneda' },
  ],
  recordFilterValorOptions: [
    { label: 'Traslado', value: 'Traslado' },
    { label: 'Devolución', value: 'Devolución' },
    { label: 'Por cuenta de registro de origen', value: 'Por cuenta de registro de origen' },
    { label: 'Por cuenta de registro de destino', value: 'Por cuenta de registro de destino' },
    { label: 'PEN', value: 'PEN' },
    { label: 'USD', value: 'USD' },
  ],
};

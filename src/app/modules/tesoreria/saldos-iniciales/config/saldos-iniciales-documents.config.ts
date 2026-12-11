import { ABREVIATURAS } from '../../../../shared/utils/abreviaturas.util';
import { ESTADO } from '../../../../core/models/documento.model';
import type {
  DocumentsRecordsColumn,
  DocumentsRecordsConfig,
  DocumentsRecordsFilterOption,
  DocumentsRecordsMenuOption,
} from '../../../../shared/types/documents-records.types';
import { buildProcessBreadcrumbs } from '../../../../shared/utils/breadcrumbs.util';
import { nombreDeProceso } from '../../../../shared/utils/process-tree.util';
import { NOMBRE_DOCUMENTO } from '../models/saldo-inicial.model';
import { CREATE_DOCUMENT_OPTIONS, PROCESS_ID, PROCESS_ROUTE, REQUEST_ROUTE } from './saldos-iniciales.rutas';

/**
 * Configuración de «Documentos de saldos iniciales». La pantalla completa la pinta
 * `siaf-documents-records-page`: aquí solo se dice qué columnas, filtros y opciones tiene.
 */

/** Acciones por fila de la pestaña Registros. */
export const ACCION_VER_SUSTENTO = 'ver-sustento';
export const ACCION_VER_CUENTAS = 'ver-cuentas-registro';

const documentColumns: DocumentsRecordsColumn[] = [
  { key: 'document', label: 'Documento', visibility: 'visible', group: 'default', widthClass: 'w-[380px]', kind: 'document-link' },
  { key: 'number', label: 'Número', visibility: 'visible', group: 'default', widthClass: 'w-[280px]' },
  { key: 'actionType', label: 'Tipo de acción', visibility: 'visible', group: 'default', widthClass: 'w-[160px]' },
  { key: 'status', label: 'Estado', visibility: 'visible', group: 'default', widthClass: 'w-[150px]', kind: 'flow-status' },
  { key: 'system', label: 'Sistemas Nacionales', visibility: 'visible', group: 'default', widthClass: 'w-[240px]' },
  { key: 'date', label: 'Fecha de registro', visibility: 'visible', group: 'default', widthClass: 'w-[170px]' },
  { key: 'creator', label: 'Creador', visibility: 'visible', group: 'more', widthClass: 'w-[220px]' },
  { key: 'subject', label: 'Asunto/Motivo', visibility: 'hidden', group: 'more', widthClass: 'w-[280px]' },
  { key: 'requesterArea', label: 'Área solicitante', visibility: 'hidden', group: 'more', widthClass: 'w-[240px]' },
  { key: 'entity', label: 'Entidad', visibility: 'visible', group: 'more', widthClass: 'w-[320px]' },
  { key: 'evaluationDate', label: 'Fecha de evaluación', visibility: 'hidden', group: 'more', widthClass: 'w-[200px]' },
  { key: 'evaluationUser', label: 'Usuario de evaluación', visibility: 'hidden', group: 'more', widthClass: 'w-[220px]' },
  { key: 'approvalDate', label: 'Fecha de aprobación', visibility: 'hidden', group: 'more', widthClass: 'w-[200px]' },
  { key: 'approvalUser', label: 'Usuario de aprobación', visibility: 'hidden', group: 'more', widthClass: 'w-[220px]' },
];

// Orden, textos y grupos de cabecera del Figma (tabla «Saldos-iniciales-cuentas-bancarias»).
const recordColumns: DocumentsRecordsColumn[] = [
  { key: 'entity', label: 'Entidad', visibility: 'visible', group: 'default', widthClass: 'w-[160px]' },
  { key: 'secuencia', label: ABREVIATURAS.secuencia.abreviatura, tooltip: ABREVIATURAS.secuencia.termino, visibility: 'visible', group: 'default', widthClass: 'w-[100px]' },
  { key: 'fechaOperacion', label: ABREVIATURAS.fechaOperacion.abreviatura, tooltip: ABREVIATURAS.fechaOperacion.termino, visibility: 'visible', group: 'default', widthClass: 'w-[140px]' },
  { key: 'numeroCuenta', label: 'Número', headerGroup: 'Cuenta bancaria', visibility: 'visible', group: 'default', widthClass: 'w-[220px]' },
  { key: 'moneda', label: 'Moneda', headerGroup: 'Cuenta bancaria', visibility: 'visible', group: 'default', widthClass: 'w-[90px]' },
  { key: 'movimiento', label: 'Movimiento', visibility: 'visible', group: 'default', widthClass: 'w-[220px]' },
  { key: 'importeCuenta', label: ABREVIATURAS.importeCuenta.abreviatura, tooltip: ABREVIATURAS.importeCuenta.termino, headerGroup: 'Libro bancos', visibility: 'visible', group: 'default', widthClass: 'w-[160px]', align: 'right' },
  { key: 'importeNacional', label: ABREVIATURAS.importeNacional.abreviatura, tooltip: ABREVIATURAS.importeNacional.termino, headerGroup: 'Libro bancos', visibility: 'visible', group: 'default', widthClass: 'w-[160px]', align: 'right' },
  { key: 'status', label: 'Estado de registro', visibility: 'visible', group: 'default', widthClass: 'w-[120px]', kind: 'record-status' },
  { key: 'number', label: 'Número', headerGroup: 'Documentos', visibility: 'visible', group: 'default', widthClass: 'w-[160px]' },
  { key: 'descripcion', label: 'Descripción', headerGroup: 'Documentos', visibility: 'visible', group: 'default', widthClass: 'w-[220px]' },
  { key: 'entidadFinanciera', label: 'Entidad financiera', visibility: 'hidden', group: 'more', widthClass: 'w-[280px]' },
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

export const SALDOS_INICIALES_DOCUMENTS_CONFIG: DocumentsRecordsConfig = {
  soloDgtpCrea: true,
  // Título = nombre del MFD en el menú de procesos.
  title: nombreDeProceso(PROCESS_ID, 'Documentos de saldos iniciales'),
  processId: PROCESS_ID,
  defaultRequestRoute: REQUEST_ROUTE,
  createDocumentOptions: CREATE_DOCUMENT_OPTIONS,
  breadcrumbs: buildProcessBreadcrumbs(PROCESS_ID, PROCESS_ROUTE),
  documentRows: [],
  recordRows: [],
  documentColumns,
  recordColumns,
  documentTableMinWidthClass: 'min-w-[2200px]',
  recordTableMinWidthClass: 'min-w-[1600px]',
  recordTrackKey: 'recordId',
  recordHistoryDocumentLabel: NOMBRE_DOCUMENTO,
  // El historial de un registro es el de la solicitud que lo creó.
  recordHistoryKind: 'propio',
  // Íconos del Figma antes del historial; el sustento es opcional, sin archivo queda deshabilitado.
  recordRowActions: [
    { id: ACCION_VER_SUSTENTO, icon: 'description', label: 'Ver documento de sustento', disabled: (row) => !row['sustento'] },
    { id: ACCION_VER_CUENTAS, icon: 'table_view', label: 'Ver saldos iniciales libretas' },
  ],
  statusFilterOptions: [ESTADO.ELABORADO, ESTADO.VERIFICADO, ESTADO.OBSERVADO, ESTADO.APROBADO, ESTADO.RECHAZADO],
  actionTypeFilterOptions: ['Creación'],
  filterCampoOptions,
  filterValorOptions,
  fieldsMenuOptions,
  // Periodo: año de operación; las opciones las arma la pantalla con los registros.
  recordFilter1Label: 'Periodo',
  recordFilter1Key: 'periodo',
  recordFilter1Options: [],
  recordFilter2Label: 'Moneda',
  recordFilter2Key: 'moneda',
  recordFilter2Options: ['PEN', 'USD'],
  recordFilterCampoOptions: [
    { label: 'Estado', value: 'status' },
    { label: 'Entidad financiera', value: 'entidadFinanciera' },
    { label: 'Moneda', value: 'moneda' },
  ],
  recordFilterValorOptions: [
    { label: 'Activo', value: 'Activo' },
    { label: 'Inactivo', value: 'Inactivo' },
    { label: 'PEN', value: 'PEN' },
    { label: 'USD', value: 'USD' },
  ],
};

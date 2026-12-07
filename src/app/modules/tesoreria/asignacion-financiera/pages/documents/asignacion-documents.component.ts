import { ABREVIATURAS } from '../../../../../shared/utils/abreviaturas.util';
import { asignacionesDe } from '../../../traspasos-cuentas-registros/models/traslado.model';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';

import { PermissionService } from '../../../../../core/auth/permission.service';
import { ESTADO } from '../../../../../core/models/documento.model';
import { SolicitudesFacadeService } from '../../../../../core/state/solicitudes-facade.service';
import { SolicitudesStateService } from '../../../../../core/state/solicitudes-state.service';
import { ACCION_HISTORIAL_REGISTRO, type DocumentsRecordsRowActionEvent } from '../../../../../shared/types/documents-records.types';
import { DocumentsRecordsPageComponent } from '../../../../../shared/components/documents-records-page/documents-records-page.component';
import { FILAS_POR_PAGINA } from '../../../../../shared/components/pagination/pagination.component';
import type { DocumentsQuery, DocumentsRecordsConfig, DocumentsRecordsRow } from '../../../../../shared/types/documents-records.types';
import { createNewDocumentIdsSignal } from '../../../../../shared/utils/new-document-ids.util';
import { cuentaPorNumero, formatoImporte } from '../../../saldos-iniciales/models/saldo-inicial.model';
import { AsignacionesApiService } from '../../api/asignaciones-api.service';
import { ASIGNACION_DOCUMENTS_CONFIG } from '../../config/asignacion-documents.config';
import { REQUEST_ROUTE } from '../../config/asignacion.rutas';
import { CODIGO_DOCUMENTO, NOMBRE_DOCUMENTO, AsignacionRegistro, NOMBRE_PERIODICIDAD, textoPeriodo } from '../../models/asignacion.model';



import { RegistroHistorial, RegistroHistorialPanelComponent } from '../../../traspasos-cuentas-registros/components/registro-historial-panel.component';
import { ENTIDAD_DGTP_ID, etiquetaEntidad } from '../../../../../shared/utils/entidad-cabecera.util';
import { CurrentUserService } from '../../../../../core/auth/current-user.service';

/** «000032, 000033» para las columnas Origen y Destino. */
const cuentas = (r: AsignacionRegistro, naturaleza: 'Débito' | 'Crédito'): string =>
  r.movimientos.filter((m) => m.naturaleza === naturaleza).map((m) => m.idCorrelativo).join(', ');

const idsDe = (r: AsignacionRegistro, naturaleza: 'Débito' | 'Crédito'): string[] =>
  r.movimientos.filter((m) => m.naturaleza === naturaleza).map((m) => m.idCorrelativo);
const resumenCuentas = (ids: string[]): string => (ids.length === 1 ? ids[0] : `${ids.length} cuentas`);
const tooltipCuentas = (ids: string[]): string =>
  ids.length <= 1 ? '' : ids.slice(0, 10).join(', ') + (ids.length > 10 ? ` … y ${ids.length - 10} más` : '');

/**
 * «Documentos y registros» de la asignación financiera. La pantalla entera la arma
 * `siaf-documents-records-page`: esta página solo carga la bandeja (documentos) y las asignaciones aprobadas
 * (registros) y los pasa como filas.
 */
@Component({
  selector: 'siaf-asignacion-documents',
  standalone: true,
  imports: [DocumentsRecordsPageComponent, RegistroHistorialPanelComponent],
  template: `
    <siaf-documents-records-page
      [config]="pageConfig()"
      [loading]="cargando()"
      (documentsQueryChange)="onDocumentsQuery($event)"
      (recordActionTriggered)="onRecordAction($event)"
    />

    <!-- Historial del registro (como en saldos iniciales): el documento que lo creó y sus movimientos. -->
    <siaf-registro-historial-panel [registro]="registroHistorial()" (closed)="registroHistorial.set(null)" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AsignacionDocumentsComponent implements OnInit {
  private readonly solicitudesState = inject(SolicitudesStateService);
  private readonly solicitudesFacade = inject(SolicitudesFacadeService);
  private readonly permissions = inject(PermissionService);
  private readonly currentUser = inject(CurrentUserService);
  private readonly asignacionesApi = inject(AsignacionesApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly nuevos = createNewDocumentIdsSignal();

  private readonly registros = signal<AsignacionRegistro[]>([]);
  readonly cargando = signal(true);
  /** Registro cuyo historial se ve a pantalla completa. */
  readonly registroHistorial = signal<RegistroHistorial | null>(null);

  onRecordAction({ actionId, row }: DocumentsRecordsRowActionEvent): void {
    if (actionId !== ACCION_HISTORIAL_REGISTRO) return;
    const r = this.registros().find((x) => x.id === row['recordId']);
    if (!r) return;
    this.registroHistorial.set({
      registroId: r.id,
      documentoId: r.documentoId,
      numeroDocumento: r.numeroDocumento,
      nombreDocumento: NOMBRE_DOCUMENTO,
      estado: r.estado,
      cuentaBancaria: r.cuentaBancaria,
      moneda: r.moneda,
      fechaOperacion: r.fechaRegistro,
      movimientoInterno: { codigo: 'AF0001', denominacion: 'ASIGNACIÓN FINANCIERA', naturaleza: 'CRÉDITO / DÉBITO', sigla: 'AF' },
      textos: {
        seccion: 'Asignación financiera',
        total: 'Total a asignar',
        importeOrigen: ABREVIATURAS.importeAsignar,
        motivo: 'Motivo de la asignación',
      },
      campos: [{ caption: 'Periodicidad', value: textoPeriodo(r.periodicidad) }],
      movimientos: r.movimientos,
      asignaciones: asignacionesDe(r),
      saldosAntes: () => this.asignacionesApi.saldosAntes(r.id),
    });
  }

  ngOnInit(): void {
    // Bandeja según el rol (el aprobador además refresca cada 30 s). La primera página la resuelve el backend.
    this.solicitudesFacade.iniciarBandeja(this.permissions.currentRole(), this.destroyRef, [CODIGO_DOCUMENTO], { page: 1, limit: FILAS_POR_PAGINA });
    this.asignacionesApi.listarRegistros().subscribe({
      next: (registros) => { this.registros.set(registros); this.cargando.set(false); },
      error: () => this.cargando.set(false),
    });
  }

  /** Búsqueda y paginación de la pestaña Documentos (Enter, lupa o cambio de página). */
  onDocumentsQuery(q: DocumentsQuery): void {
    const query = { search: q.search, page: q.page, limit: q.limit };
    if (this.permissions.currentRole() === 'approver') this.solicitudesFacade.cargarBandejaAprobador([CODIGO_DOCUMENTO], query);
    else this.solicitudesFacade.cargarBandejaCreador([CODIGO_DOCUMENTO], query);
  }

  readonly pageConfig = computed((): DocumentsRecordsConfig => {
    // El validador de la entidad ve todos los formatos (la bandeja que le manda el backend ya trae todos los estados).
    const esValidador = this.permissions.currentRole() === 'approver' && this.currentUser.user()?.entidadId !== ENTIDAD_DGTP_ID;
    const solicitudes = this.permissions.currentRole() === 'approver' && !esValidador
      ? this.solicitudesState.bandejaAprobador()
      : this.solicitudesState.bandejaCreador();
    const nuevos = this.nuevos();

    const documentRows: DocumentsRecordsRow[] = solicitudes.map((s) => {
      const verificado = [...s.historial].reverse().find((h) => h.estado === ESTADO.VERIFICADO);
      const aprobado = [...s.historial].reverse().find((h) => h.estado === ESTADO.APROBADO);
      return {
        document: s.tipoDocumento,
        documentId: s.id,
        isNew: nuevos.has(s.id),
        number: s.numero || '—',
        actionType: s.tipoAccion === 'creacion' ? 'Creación' : s.tipoAccion,
        status: s.estado,
        system: 'Tesorería',
        date: s.fecha,
        entity: etiquetaEntidad(s.entidadCodigo, s.entidad),
        entidadCodigo: s.entidadCodigo,
        creator: s.creador,
        subject: s.justificacion,
        requesterArea: s.unidad,
        evaluationDate: verificado?.fecha ?? '—',
        evaluationUser: verificado?.usuario ?? '—',
        approvalDate: aprobado?.fecha ?? '—',
        approvalUser: aprobado?.usuario ?? '—',
        linkRoute: `${REQUEST_ROUTE}/${s.id}`,
      };
    });

    const recordRows: DocumentsRecordsRow[] = this.registros().map((r) => ({
      recordId: r.id,
      status: r.estado,
      secuencia: r.secuencia,
      entity: etiquetaEntidad(r.entidadSiglas),
      cuentaBancaria: r.cuentaBancaria,
      denominacion: cuentaPorNumero(r.cuentaBancaria)?.denominacion ?? '—',
      tipoPeriodicidad: r.periodicidad ? NOMBRE_PERIODICIDAD[r.periodicidad.tipo] : '—',
      periodo: textoPeriodo(r.periodicidad),
      origenes: cuentas(r, 'Débito'),
      destinos: resumenCuentas(idsDe(r, 'Crédito')),
      destinosTooltip: tooltipCuentas(idsDe(r, 'Crédito')),
      destinosLista: idsDe(r, 'Crédito').join(', '),
      moneda: r.moneda,
      total: formatoImporte(r.total),
      fechaRegistro: new Date(r.fechaRegistro).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      // Para el historial del registro: el documento que lo creó.
      document: NOMBRE_DOCUMENTO,
      documentId: r.documentoId,
      number: r.numeroDocumento,
      actionType: 'Creación',
      linkRoute: `${REQUEST_ROUTE}/${r.documentoId}`,
    }));

    return {
      ...ASIGNACION_DOCUMENTS_CONFIG,
      documentRows,
      recordRows,
      serverQuery: { total: this.solicitudesState.bandejaTotal() },
    };
  });
}

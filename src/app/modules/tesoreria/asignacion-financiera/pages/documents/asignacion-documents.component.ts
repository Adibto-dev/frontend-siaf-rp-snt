import { formatFechaHora } from '../../../../../shared/utils/fecha.util';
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
import { cuentaPorNumero, cuentasRegistroDe, formatoImporte } from '../../../saldos-iniciales/models/saldo-inicial.model';
import { AsignacionesApiService } from '../../api/asignaciones-api.service';
import { ACCION_VER_DESTINOS, ASIGNACION_DOCUMENTS_CONFIG } from '../../config/asignacion-documents.config';
import { codigoFuente, nombreConcepto } from '../../utils/clasificacion-cuentas.util';
import { OpcionesPanelCuentas, TrasladoCuentasPanelComponent } from '../../../traspasos-cuentas-registros/components/traslado-cuentas-panel.component';
import { REQUEST_ROUTE } from '../../config/asignacion.rutas';
import { CODIGO_DOCUMENTO, NOMBRE_DOCUMENTO, AsignacionRegistro, NOMBRE_PERIODICIDAD, textoPeriodo, MOVIMIENTO_INTERNO_DESTINO, NOMBRE_TIPO_DESTINO } from '../../models/asignacion.model';



import { RegistroHistorial, RegistroHistorialPanelComponent } from '../../../traspasos-cuentas-registros/components/registro-historial-panel.component';
import { ENTIDAD_DGTP_ID, cuentaOculta, esUsuarioDgtp, etiquetaEntidad } from '../../../../../shared/utils/entidad-cabecera.util';
import { CurrentUserService } from '../../../../../core/auth/current-user.service';

/** dd/mm/aaaa, o «—» si no hay fecha. */
const soloFecha = (iso: string | null | undefined): string =>
  iso ? new Date(iso).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

const idsDe = (r: AsignacionRegistro, naturaleza: 'Débito' | 'Crédito'): string[] =>
  r.movimientos.filter((m) => m.naturaleza === naturaleza).map((m) => m.idCorrelativo);

/**
 * «Documentos y registros» de la asignación financiera. La pantalla entera la arma
 * `siaf-documents-records-page`: esta página solo carga la bandeja (documentos) y las asignaciones aprobadas
 * (registros) y los pasa como filas.
 */
@Component({
  selector: 'siaf-asignacion-documents',
  standalone: true,
  imports: [DocumentsRecordsPageComponent, RegistroHistorialPanelComponent, TrasladoCuentasPanelComponent],
  template: `
    <siaf-documents-records-page
      [config]="pageConfig()"
      [loading]="cargando()"
      (documentsQueryChange)="onDocumentsQuery($event)"
      (recordActionTriggered)="onRecordAction($event)"
    />

    <!-- Historial del registro (como en saldos iniciales): el documento que lo creó y sus movimientos. -->
    <siaf-registro-historial-panel [registro]="registroHistorial()" (closed)="registroHistorial.set(null)" />
    <!-- Ver detalle de la asignación: la cuenta de origen y sus destinos, con búsqueda y paginación. -->
    <siaf-traslado-cuentas-panel [opciones]="opcionesPanel()" [registro]="registroDestinos()" (closed)="registroDestinos.set(null)" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AsignacionDocumentsComponent implements OnInit {
  private readonly solicitudesState = inject(SolicitudesStateService);
  private readonly solicitudesFacade = inject(SolicitudesFacadeService);
  private readonly permissions = inject(PermissionService);
  private readonly currentUser = inject(CurrentUserService);

  /** Entidad y UE no ven el número completo de la cuenta bancaria de la DGTP: solo sus últimos dígitos. */
  private verCuenta(numero: string): string {
    return esUsuarioDgtp(this.currentUser.user()) ? numero : cuentaOculta(numero);
  }
  private readonly asignacionesApi = inject(AsignacionesApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly nuevos = createNewDocumentIdsSignal();

  private readonly registros = signal<AsignacionRegistro[]>([]);
  readonly cargando = signal(true);
  /** Registro cuyo historial se ve a pantalla completa. */
  readonly registroHistorial = signal<RegistroHistorial | null>(null);

  /** Registro cuyo origen y destinos se ven en el panel lateral. */
  readonly registroDestinos = signal<AsignacionRegistro | null>(null);
  readonly opcionesPanel = computed((): Partial<OpcionesPanelCuentas> => {
    const r = this.registroDestinos();
    return {
      titulo: 'Detalle de la asignación',
      campo: { caption: 'Período', value: r ? textoPeriodo(r.periodicidad) : '' },
      total: 'Total asignado',
      importeOrigen: ABREVIATURAS.importeAsignar,
      saldosAntes: (id: string) => this.asignacionesApi.saldosAntes(id),
      clasificacion: (id: string) => ({ fuente: codigoFuente(id), concepto: nombreConcepto(id) }),
      cuentaBancaria: r ? this.verCuenta(r.cuentaBancaria) : null,
      principalDestino: r?.tipoDestino === 'DD',
      procesamiento: r
        ? {
            estado: r.procesamiento ?? 'Procesado',
            motivo: r.procesamiento === 'Rechazado'
              ? [r.codigoError, r.descripcionError].filter(Boolean).join(' - ') || 'El Motor Automático no informó el motivo.'
              : undefined,
          }
        : null,
      fecha: { caption: ABREVIATURAS.fechaAsignacion.termino, value: soloFecha(r?.fechaAsignacion) },
      fechaProcesamiento: { caption: ABREVIATURAS.fechaProcesamiento.termino, value: soloFecha(r?.fechaProcesamiento) },
    };
  });

  onRecordAction({ actionId, row }: DocumentsRecordsRowActionEvent): void {
    if (actionId === ACCION_VER_DESTINOS) {
      this.registroDestinos.set(this.registros().find((x) => x.id === row['recordId']) ?? null);
      return;
    }
    if (actionId !== ACCION_HISTORIAL_REGISTRO) return;
    const r = this.registros().find((x) => x.id === row['recordId']);
    if (!r) return;
    this.registroHistorial.set({
      registroId: r.id,
      documentoId: r.documentoId,
      numeroDocumento: r.numeroDocumento,
      nombreDocumento: NOMBRE_DOCUMENTO,
      estado: r.estado,
      cuentaBancaria: this.verCuenta(r.cuentaBancaria),
      moneda: r.moneda,
      fechaOperacion: r.fechaRegistro,
      movimientoInterno: MOVIMIENTO_INTERNO_DESTINO[r.tipoDestino ?? 'AF'],
      textos: {
        seccion: 'Asignación financiera',
        total: 'Total a asignar',
        importeOrigen: ABREVIATURAS.importeAsignar,
        motivo: 'Motivo de la asignación',
      },
      campos: [
        { caption: ABREVIATURAS.fechaAsignacion.termino, value: r.fechaAsignacion ? formatFechaHora(r.fechaAsignacion) : '—' },
        { caption: 'Período', value: textoPeriodo(r.periodicidad) },
      ],
      procesamiento: {
        fechaCaption: ABREVIATURAS.fechaProcesamiento.termino,
        fecha: r.fechaProcesamiento ? formatFechaHora(r.fechaProcesamiento) : '—',
        estado: r.procesamiento ?? 'Procesado',
        motivo: r.procesamiento === 'Rechazado' && r.descripcionError ? `${r.codigoError ?? ''} - ${r.descripcionError}` : undefined,
      },
      movimientos: r.movimientos,
      asignaciones: asignacionesDe(r),
      saldosAntes: () => this.asignacionesApi.saldosAntes(r.id),
    });
  }

  ngOnInit(): void {
    // Bandeja según el rol (el aprobador además refresca cada 30 s). La primera página la resuelve el backend.
    this.solicitudesFacade.iniciarBandeja(this.permissions.currentRole(), this.destroyRef, [CODIGO_DOCUMENTO], { page: 1, limit: FILAS_POR_PAGINA });
    this.cargarRegistros();
    // Mientras haya asignaciones Pendientes o Registradas, se consulta de nuevo cada 4 s (como en Traslado).
    const intervalo = setInterval(() => {
      if (this.registros().some((r) => r.procesamiento === 'Pendiente' || r.procesamiento === 'Registrado')) this.cargarRegistros();
    }, 4000);
    this.destroyRef.onDestroy(() => clearInterval(intervalo));
  }

  private cargarRegistros(): void {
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
    // El validador de la DGTP ve todos los formatos (la bandeja que le manda el backend ya trae todos los estados).
    const esValidador = this.permissions.can('document.validate');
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

    const recordRows: DocumentsRecordsRow[] = this.registros().map((r) => {
      // Cuenta principal, como en el traslado: la de origen o, en Deducción, la de destino (2026-12-28).
      const cuentasBanco = new Map(cuentasRegistroDe(r.cuentaBancaria).map((c) => [c.idCorrelativo, c]));
      const principalId = idsDe(r, r.tipoDestino === 'DD' ? 'Crédito' : 'Débito')[0] ?? '';
      const principal = cuentasBanco.get(principalId);
      return {
      recordId: r.id,
      cuentaDescripcion: principal?.descripcion ?? '—',
      cuentaId: principalId || '—',
      cuentaNumero: principal?.numero ?? '—',
      // No se ve: permite buscar la asignación por cualquiera de sus cuentas.
      cuentasBusqueda: r.movimientos.map((m) => `${m.idCorrelativo} ${cuentasBanco.get(m.idCorrelativo)?.descripcion ?? ''} ${cuentasBanco.get(m.idCorrelativo)?.numero ?? ''}`).join(' · '),
      status: r.estado,
      secuencia: r.secuencia,
      cuentaBancaria: this.verCuenta(r.cuentaBancaria),
      denominacion: cuentaPorNumero(r.cuentaBancaria)?.denominacion ?? '—',
      tipoPeriodicidad: r.periodicidad ? NOMBRE_PERIODICIDAD[r.periodicidad.tipo] : '—',
      tipoDestino: NOMBRE_TIPO_DESTINO[r.tipoDestino ?? 'AF'],
      periodo: textoPeriodo(r.periodicidad),
      moneda: r.moneda,
      total: formatoImporte(r.total),
      // F. Asignación: cuándo pasó a Elaborado; F. Procesamiento: cuándo respondió el Motor (2026-12-28).
      fechaAsignacion: soloFecha(r.fechaAsignacion),
      fechaProcesamiento: soloFecha(r.fechaProcesamiento),
      procesamiento: r.procesamiento ?? '',
      // Para el historial del registro: el documento que lo creó.
      document: NOMBRE_DOCUMENTO,
      documentId: r.documentoId,
      number: r.numeroDocumento,
      descripcionDocumento: NOMBRE_DOCUMENTO,
      actionType: 'Creación',
      linkRoute: `${REQUEST_ROUTE}/${r.documentoId}`,
      };
    });

    // La entidad o UE también ve la cuenta de origen en sus registros (2026-12-21).
    return {
      ...ASIGNACION_DOCUMENTS_CONFIG,
      documentRows,
      recordRows,
      serverQuery: { total: this.solicitudesState.bandejaTotal() },
    };
  });
}

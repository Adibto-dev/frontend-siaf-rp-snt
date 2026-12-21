import { formatFechaHora } from '../../../../../shared/utils/fecha.util';
import { TrasladoCuentasPanelComponent } from '../../components/traslado-cuentas-panel.component';
import { ABREVIATURAS } from '../../../../../shared/utils/abreviaturas.util';
import { NOMBRE_TIPO_TRASLADO, anioMesDePeriodo, asignacionesDe, tipoTrasladoDe } from '../../models/traslado.model';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';

import { Router } from '@angular/router';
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
import { TrasladosApiService } from '../../api/traslados-api.service';
import { ACCION_VER_CUENTAS, TRASLADOS_DOCUMENTS_CONFIG } from '../../config/traslados-documents.config';
import { RECORD_ROUTE, REQUEST_ROUTE } from '../../config/traslados.rutas';
import { CODIGO_DOCUMENTO, NOMBRE_DOCUMENTO, TrasladoRegistro } from '../../models/traslado.model';


import { RegistroHistorial, RegistroHistorialPanelComponent } from '../../components/registro-historial-panel.component';
import { etiquetaEntidad } from '../../../../../shared/utils/entidad-cabecera.util';

/** «000032, 000033» para las columnas Origen y Destino. */
const idsDe = (r: TrasladoRegistro, naturaleza: 'Débito' | 'Crédito'): string[] =>
  r.movimientos.filter((m) => m.naturaleza === naturaleza).map((m) => m.idCorrelativo);

/** Tooltip de la celda: hasta 10 IDs y cuántos faltan; con una sola cuenta, nada (ya se ve). */
const tooltipCuentas = (ids: string[]): string =>
  ids.length <= 1 ? '' : ids.slice(0, 10).join(', ') + (ids.length > 10 ? ` … y ${ids.length - 10} más` : '');

/**
 * «Documentos y registros» del traslado entre cuentas de registros. La pantalla entera la arma
 * `siaf-documents-records-page`: esta página solo carga la bandeja (documentos) y los traslados aprobados
 * (registros) y los pasa como filas.
 */
@Component({
  selector: 'siaf-traslados-documents',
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
    <!-- Ver detalle del traslado: solo sus cuentas de origen y destino, como «Saldos iniciales libretas». -->
    <siaf-traslado-cuentas-panel [opciones]="opcionesPanel()" [registro]="registroCuentas()" (closed)="registroCuentas.set(null)" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrasladosDocumentsComponent implements OnInit {
  private readonly solicitudesState = inject(SolicitudesStateService);
  private readonly solicitudesFacade = inject(SolicitudesFacadeService);
  private readonly permissions = inject(PermissionService);
  private readonly trasladosApi = inject(TrasladosApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly nuevos = createNewDocumentIdsSignal();

  private readonly registros = signal<TrasladoRegistro[]>([]);
  readonly cargando = signal(true);
  /** Registro cuyo historial se ve a pantalla completa. */
  readonly registroHistorial = signal<RegistroHistorial | null>(null);

  /** Registro cuyas cuentas de origen y destino se ven en el panel lateral. */
  readonly registroCuentas = signal<TrasladoRegistro | null>(null);
  /** El panel muestra la Fecha de traslado (procesamiento del Motor) en lugar de la de operación. */
  readonly opcionesPanel = computed(() => {
    const f = this.registroCuentas()?.solicitudProcesamiento?.fechaProcesamiento;
    return { fecha: { caption: ABREVIATURAS.fechaTraslado.termino, value: f ? new Date(f).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—' } };
  });

  onRecordAction({ actionId, row }: DocumentsRecordsRowActionEvent): void {
    // «Ver detalle del traslado» abre el panel lateral con sus cuentas; el historial, el panel con la línea de tiempo.
    if (actionId === ACCION_VER_CUENTAS) {
      this.registroCuentas.set(this.registros().find((x) => x.id === row['recordId']) ?? null);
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
      cuentaBancaria: r.cuentaBancaria,
      moneda: r.moneda,
      fechaOperacion: r.fechaRegistro,
      movimientoInterno: { codigo: 'TRL001', denominacion: 'TRASLADO ENTRE CUENTAS DE REGISTROS', naturaleza: 'CRÉDITO / DÉBITO', sigla: 'TRL' },
      textos: {
        seccion: 'Traslado entre cuentas de registro',
        total: 'Total a trasladar',
        importeOrigen: ABREVIATURAS.importeDebitar,
        motivo: 'Motivo del traslado',
      },
      campos: [
        { caption: 'Año', value: anioMesDePeriodo(r.periodo, r.fechaRegistro).anio },
        { caption: 'Mes', value: anioMesDePeriodo(r.periodo, r.fechaRegistro).mes },
      ],
      procesamiento: {
        fechaCaption: 'Fecha de traslado',
        fecha: r.solicitudProcesamiento?.fechaProcesamiento ? formatFechaHora(r.solicitudProcesamiento.fechaProcesamiento) : '—',
        estado: r.procesamiento,
        motivo: r.procesamiento === 'Rechazado'
          ? [r.solicitudProcesamiento?.codigoError, r.solicitudProcesamiento?.descripcionError].filter(Boolean).join(' - ') || undefined
          : undefined,
      },
      movimientos: r.movimientos,
      asignaciones: asignacionesDe(r),
      saldosAntes: () => this.trasladosApi.saldosAntes(r.id),
    });
  }

  ngOnInit(): void {
    // Bandeja según el rol (el aprobador además refresca cada 30 s). La primera página la resuelve el backend.
    this.solicitudesFacade.iniciarBandeja(this.permissions.currentRole(), this.destroyRef, [CODIGO_DOCUMENTO], { page: 1, limit: FILAS_POR_PAGINA });
    this.cargarRegistros();
    // Mientras el Motor tenga traslados Pendientes o Registrados, se consulta de nuevo cada 4 s.
    const intervalo = setInterval(() => {
      if (this.registros().some((r) => r.procesamiento === 'Pendiente' || r.procesamiento === 'Registrado')) this.cargarRegistros();
    }, 4000);
    this.destroyRef.onDestroy(() => clearInterval(intervalo));
  }

  private cargarRegistros(): void {
    this.trasladosApi.listarRegistros().subscribe({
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
    const solicitudes = this.permissions.currentRole() === 'approver'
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

    // Una fila por cuenta de origen (débito) del traslado, con sus destinos (Figma 1040:32141).
    const recordRows: DocumentsRecordsRow[] = this.registros().flatMap((r) => {
      const cuentas = new Map(cuentasRegistroDe(r.cuentaBancaria).map((c) => [c.idCorrelativo, c]));
      const destinos = idsDe(r, 'Crédito');
      // F. Traslado: la fecha en que el Motor procesó el traslado; vacía mientras está Pendiente o Registrado (2026-12-16).
      const procesado = r.solicitudProcesamiento?.fechaProcesamiento;
      const fecha = procesado ? new Date(procesado).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
      return r.movimientos
        .filter((m) => m.naturaleza === 'Débito')
        .map((m) => ({
          filaId: `${r.id}-${m.idCorrelativo}`,
          recordId: r.id,
          entity: etiquetaEntidad(r.entidadSiglas),
          status: r.estado,
          procesamiento: r.procesamiento ?? '',
          fechaTraslado: fecha,
          origenId: m.idCorrelativo,
          origenDescripcion: cuentas.get(m.idCorrelativo)?.descripcion ?? '—',
          origenNumero: cuentas.get(m.idCorrelativo)?.numero ?? '—',
          destinos: String(destinos.length),
          destinosTooltip: tooltipCuentas(destinos),
          destinosLista: destinos.join(', '),
          cuentaBancaria: r.cuentaBancaria,
          denominacion: cuentaPorNumero(r.cuentaBancaria)?.denominacion ?? '—',
          moneda: r.moneda,
          importeCuenta: formatoImporte(m.importe),
          // En soles el importe nacional es el mismo; en dólares no hay tipo de cambio en el traslado.
          importeNacional: r.moneda === 'PEN' ? formatoImporte(m.importe) : '—',
          descripcionDocumento: NOMBRE_DOCUMENTO,
          secuencia: r.secuencia,
          tipoTraslado: NOMBRE_TIPO_TRASLADO[tipoTrasladoDe(r) ?? 'origen'],
          // Para el historial del registro: el documento que lo creó.
          document: NOMBRE_DOCUMENTO,
          documentId: r.documentoId,
          number: r.numeroDocumento,
          actionType: 'Creación',
          linkRoute: `${REQUEST_ROUTE}/${r.documentoId}`,
        }));
    });

    return {
      ...TRASLADOS_DOCUMENTS_CONFIG,
      documentRows,
      recordRows,
      recordRoute: (row) => `${RECORD_ROUTE}/${row['recordId']}`,
      serverQuery: { total: this.solicitudesState.bandejaTotal() },
    };
  });
}

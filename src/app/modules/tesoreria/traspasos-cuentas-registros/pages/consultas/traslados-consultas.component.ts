import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { QueryReportExportEvent, QueryReportPageComponent } from '../../../../../shared/components/query-report-page/query-report-page.component';
import type { QueryReportConfig, QueryReportParameters, QueryReportResult, QueryReportRow } from '../../../../../shared/types/query-report.types';
import { buildProcessBreadcrumbs } from '../../../../../shared/utils/breadcrumbs.util';
import { nombreDeProceso } from '../../../../../shared/utils/process-tree.util';
import { CUENTAS_BANCARIAS, cuentaPorNumero, formatoImporte } from '../../../saldos-iniciales/models/saldo-inicial.model';
import { TrasladosApiService } from '../../api/traslados-api.service';
import { CONSULTAS_PROCESS_ID, CONSULTAS_ROUTE, REQUEST_ROUTE } from '../../config/traslados.rutas';
import { MOVIMIENTO_INTERNO, NOMBRE_TIPO_TRASLADO, TIPOS_TRASLADO, TipoTraslado, TrasladoRegistro, sumar, tipoTrasladoDe } from '../../models/traslado.model';
import type { SolicitudResponse } from '../../../../../core/api/solicitudes-api.service';
import { ESTADO } from '../../../../../core/models/documento.model';
import type { TextFieldOption } from '../../../../../shared/ui/text-field/text-field.component';
import { exportarTraslados } from '../../utils/traslados-export.util';

/** TTR01: los dos tipos de traslado (RN-1045). */
const TIPOS = TIPOS_TRASLADO.map((t) => ({ value: t.valor, label: t.nombre }));
/** Estados que puede tener un documento de traslado (observar devuelve a Elaborado). */
const ESTADOS_DOCUMENTO = [ESTADO.ELABORADO, ESTADO.VERIFICADO, ESTADO.APROBADO, ESTADO.RECHAZADO].map((e) => ({ value: e, label: e }));
const ESTADOS_PROCESAMIENTO = ['Pendiente', 'Registrado', 'Procesado', 'Rechazado'].map((e) => ({ value: e, label: e }));
const MONEDAS = [{ label: 'PEN', value: 'PEN' }, { label: 'USD', value: 'USD' }];
const ANIOS = [2025, 2026].map((a) => ({ value: String(a), label: String(a) }));

type DocumentoTraslado = { solicitud: SolicitudResponse; registro: TrasladoRegistro | null };

/** ISO → dd/mm/aaaa (el formato que agrupa por mes la vista de gráficas). */
const aFechaPe = (iso: string): string => iso.slice(0, 10).split('-').reverse().join('/');

/**
 * «Consultas y reportes» del traslado entre cuentas de registros. La pantalla entera la arma `siaf-query-report-page`
 * desde esta configuración. Esta página solo responde la consulta (filtra los traslados aprobados con los
 * parámetros) y genera el archivo al exportar.
 */
@Component({
  selector: 'siaf-traslados-consultas',
  standalone: true,
  imports: [QueryReportPageComponent],
  template: `
    <siaf-query-report-page
      [config]="config()"
      [result]="resultado()"
      [loading]="cargando()"
      (queried)="consultar($event)"
      (exported)="exportar($event)"
      (linkClicked)="abrirDocumento($event.row)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrasladosConsultasComponent {
  private readonly trasladosApi = inject(TrasladosApiService);
  private readonly router = inject(Router);

  readonly resultado = signal<QueryReportResult | null>(null);
  readonly cargando = signal(false);

  /** Documentos cargados al entrar: dan las opciones de N.° de documento y de cuentas de registro. */
  private documentos: DocumentoTraslado[] = [];
  readonly config = signal<QueryReportConfig>(this.armarConfig([], [], []));

  constructor() {
    this.trasladosApi.listarDocumentos().subscribe((docs) => {
      this.documentos = docs;
      const numeros = docs.map((d) => d.solicitud.numero ?? '').filter(Boolean).map((n) => ({ value: n, label: n }));
      const cuentas = (naturaleza: 'Débito' | 'Crédito') =>
        [...new Set(docs.flatMap((d) => (d.solicitud.detalleTraslado?.movimientos ?? []).filter((m) => m.naturaleza === naturaleza).map((m) => m.idCorrelativo)))]
          .sort()
          .map((id) => ({ value: id, label: id }));
      this.config.set(this.armarConfig(numeros, cuentas('Débito'), cuentas('Crédito')));
    });
  }

  /** Opción 01 – Consulta de Documentos de Traslado (act. 11, RN-1029, RN-1030, RN-1048 a RN-1052). */
  private armarConfig(numeros: TextFieldOption[], origenes: TextFieldOption[], destinos: TextFieldOption[]): QueryReportConfig {
    return {
      // Título y última miga = nombre del MFD en el menú de procesos.
      title: nombreDeProceso(CONSULTAS_PROCESS_ID, 'Consultas y reportes de traslado entre cuentas de registros'),
      breadcrumbs: buildProcessBreadcrumbs(CONSULTAS_PROCESS_ID, CONSULTAS_ROUTE),
      parameterFields: [
        { key: 'anio', label: 'Año fiscal', type: 'select', icon: 'calendar_month', options: ANIOS },
        { key: 'moneda', label: 'Moneda', type: 'select', icon: 'payments', options: MONEDAS },
        { key: 'desde', label: 'Fecha de registro desde', type: 'date', icon: 'calendar_today' },
        { key: 'hasta', label: 'Fecha de registro hasta', type: 'date', icon: 'event' },
        { key: 'numeros', label: 'N.° de documento', type: 'select-multiple', icon: 'description', options: numeros },
        { key: 'cuentas', label: 'Cuenta bancaria', type: 'select-multiple', icon: 'account_balance', options: CUENTAS_BANCARIAS.map((c) => ({ value: c.numero, label: `${c.numero} - ${c.denominacion}` })) },
        { key: 'origenes', label: 'Cuenta de registro de origen', type: 'select-multiple', icon: 'north_east', options: origenes },
        { key: 'destinos', label: 'Cuenta de registro de destino', type: 'select-multiple', icon: 'south_west', options: destinos },
        { key: 'tipo', label: 'Tipo de traslado', type: 'select', icon: 'swap_horiz', options: TIPOS },
        { key: 'estado', label: 'Estado del documento', type: 'select', icon: 'flag', options: ESTADOS_DOCUMENTO },
        { key: 'procesamiento', label: 'Estado de procesamiento', type: 'select', icon: 'sync', options: ESTADOS_PROCESAMIENTO },
      ],
      columns: [
        { key: 'documento', label: 'N.° de documento', width: 280, kind: 'link' },
        { key: 'fecha', label: 'Fecha', width: 120 },
        { key: 'cuentaBancaria', label: 'Cuenta bancaria', width: 200 },
        { key: 'tipo', label: 'Tipo de traslado', width: 260 },
        { key: 'movimiento', label: 'Movimiento interno', width: 300 },
        { key: 'moneda', label: 'Moneda', width: 100 },
        { key: 'totalDebito', label: 'Total débito', width: 150 },
        { key: 'totalCredito', label: 'Total crédito', width: 150 },
        { key: 'origenes', label: 'Origen (débito)', width: 180 },
        { key: 'destinos', label: 'Destino (crédito)', width: 180 },
        { key: 'solicitud', label: 'Identificador de la solicitud', width: 200 },
        { key: 'procesamiento', label: 'Estado de procesamiento', width: 170 },
        { key: 'fechaProcesamiento', label: 'Fecha de procesamiento', width: 170 },
        { key: 'estado', label: 'Estado del documento', width: 150, fixed: true },
      ],
      rowKey: 'documento',
      resultTitle: 'Documentos de traslado',
      tableLabel: 'Documentos de traslado consultados',
      presetFilters: [
        { key: 'estado', label: 'Estado del documento', options: ESTADOS_DOCUMENTO },
        { key: 'procesamiento', label: 'Estado de procesamiento', options: ESTADOS_PROCESAMIENTO.concat([{ value: '—', label: '—' }]) },
      ],
      charts: {
        kpis: [
          { title: 'Documentos', icon: 'description', tone: 'informative', aggregate: 'count' },
          { title: 'Procesados', icon: 'task_alt', tone: 'success', aggregate: 'count', where: { column: 'procesamiento', value: 'Procesado' } },
          { title: 'Rechazados', icon: 'block', tone: 'warning', aggregate: 'count', where: { column: 'estado', value: ESTADO.RECHAZADO } },
        ],
        charts: [
          { title: 'Documentos por estado', type: 'donut', groupBy: 'estado', aggregate: 'count', seriesName: 'Documentos' },
          { title: 'Documentos por tipo de traslado', type: 'donut', groupBy: 'tipo', aggregate: 'count', seriesName: 'Documentos' },
          { title: 'Documentos por mes', description: 'Documentos registrados en cada mes del periodo consultado.', type: 'line', groupBy: 'fecha', byMonth: true, aggregate: 'count', seriesName: 'Documentos', width: 'wide' },
        ],
      },
      emptyTitle: 'Realice una consulta',
      emptyDescription: 'Todos los filtros son opcionales: sin filtros se listan todos los documentos de traslado.',
    };
  }

  consultar(p: QueryReportParameters): void {
    const texto = (k: string) => String(p[k] ?? '');
    const lista = (k: string) => (p[k] as string[] | undefined) ?? [];
    const [anio, moneda, desde, hasta, tipo, estado, procesamiento] = ['anio', 'moneda', 'desde', 'hasta', 'tipo', 'estado', 'procesamiento'].map(texto);
    const [numeros, cuentas, origenes, destinos] = ['numeros', 'cuentas', 'origenes', 'destinos'].map(lista);
    this.cargando.set(true);
    this.trasladosApi.listarDocumentos().subscribe({
      next: (docs) => {
        this.documentos = docs;
        const filas = docs
          .filter(({ solicitud: s, registro: r }) => {
            const d = s.detalleTraslado;
            const dia = (s.fechaRegistro ?? s.createdAt).slice(0, 10);
            const ids = (n: 'Débito' | 'Crédito') => (d?.movimientos ?? []).filter((m) => m.naturaleza === n).map((m) => m.idCorrelativo);
            return (!anio || dia.startsWith(anio))
              && (!moneda || (cuentaPorNumero(d?.cuentaBancaria ?? '')?.moneda ?? 'PEN') === moneda)
              && (!desde || dia >= desde) && (!hasta || dia <= hasta)
              && (!numeros.length || numeros.includes(s.numero ?? ''))
              && (!cuentas.length || cuentas.includes(d?.cuentaBancaria ?? ''))
              && (!origenes.length || ids('Débito').some((id) => origenes.includes(id)))
              && (!destinos.length || ids('Crédito').some((id) => destinos.includes(id)))
              && (!tipo || tipoTrasladoDe(d) === tipo)
              && (!estado || this.estadoUi(s) === estado)
              && (!procesamiento || r?.procesamiento === procesamiento);
          })
          .map((doc) => this.aFila(doc));
        this.resultado.set({
          rows: filas,
          summary: {
            label: 'Resultado de la consulta',
            icon: 'swap_horiz',
            title: `${filas.length} ${filas.length === 1 ? 'documento' : 'documentos'}`,
            description: desde && hasta ? `Registrados entre el ${aFechaPe(desde)} y el ${aFechaPe(hasta)}.` : undefined,
            fields: [
              { label: 'Año fiscal', value: anio || 'Todos' },
              { label: 'Tipo de traslado', value: tipo ? NOMBRE_TIPO_TRASLADO[tipo as TipoTraslado] : 'Todos' },
              { label: 'Estado del documento', value: estado || 'Todos' },
              { label: 'Estado de procesamiento', value: procesamiento || 'Todos' },
            ],
          },
        });
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false),
    });
  }

  exportar(evento: QueryReportExportEvent): void {
    void exportarTraslados(evento.format, this.config().columns, evento.rows);
  }

  abrirDocumento(fila: QueryReportRow): void {
    if (fila['documentoId']) void this.router.navigate([REQUEST_ROUTE, fila['documentoId']]);
  }

  private estadoUi(s: SolicitudResponse): string {
    return (ESTADO as Record<string, string>)[s.estado] ?? s.estado;
  }

  /** Cabecera del documento; el detalle (cuentas y naturaleza) y la trazabilidad se ven al abrirlo. */
  private aFila({ solicitud: s, registro: r }: DocumentoTraslado): QueryReportRow {
    const d = s.detalleTraslado;
    const movs = d?.movimientos ?? [];
    const ids = (n: 'Débito' | 'Crédito') => movs.filter((m) => m.naturaleza === n).map((m) => m.idCorrelativo).join(', ');
    const tipo = tipoTrasladoDe(d);
    return {
      documento: s.numero ?? '',
      documentoId: s.id,
      fecha: aFechaPe(s.fechaRegistro ?? s.createdAt),
      cuentaBancaria: d?.cuentaBancaria ?? '',
      tipo: tipo ? NOMBRE_TIPO_TRASLADO[tipo] : '—',
      movimiento: `${MOVIMIENTO_INTERNO.codigo} · ${MOVIMIENTO_INTERNO.descripcion}`,
      moneda: cuentaPorNumero(d?.cuentaBancaria ?? '')?.moneda ?? 'PEN',
      totalDebito: formatoImporte(sumar(movs, 'Débito')),
      totalCredito: formatoImporte(sumar(movs, 'Crédito')),
      origenes: ids('Débito'),
      destinos: ids('Crédito'),
      // «—» mientras el documento no se aprueba (no hay solicitud al Motor).
      solicitud: r?.solicitudProcesamiento?.identificador ?? '—',
      procesamiento: r?.procesamiento ?? '—',
      fechaProcesamiento: r?.solicitudProcesamiento?.fechaProcesamiento ? aFechaPe(r.solicitudProcesamiento.fechaProcesamiento) : '—',
      estado: this.estadoUi(s),
    };
  }
}

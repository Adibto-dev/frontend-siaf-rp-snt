import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { forkJoin, of, switchMap } from 'rxjs';
import { map } from 'rxjs/operators';
import { QueryReportExportEvent, QueryReportPageComponent } from '../../../../../shared/components/query-report-page/query-report-page.component';
import type { QueryReportConfig, QueryReportParameters, QueryReportResult, QueryReportRow } from '../../../../../shared/types/query-report.types';
import { ABREVIATURAS } from '../../../../../shared/utils/abreviaturas.util';
import { buildProcessBreadcrumbs } from '../../../../../shared/utils/breadcrumbs.util';
import { nombreDeProceso } from '../../../../../shared/utils/process-tree.util';
import type { TextFieldOption } from '../../../../../shared/ui/text-field/text-field.component';
import { clasificacionDe, codigoBeneficiario, nombreCuentaRegistro, prefijoCuentaRegistro, textoFuenteSubfuente } from '../../../asignacion-financiera/utils/clasificacion-cuentas.util';
import { CUENTAS_BANCARIAS, CUENTAS_REGISTRO, formatoImporte, tipoCambio } from '../../../saldos-iniciales/models/saldo-inicial.model';
import { TrasladosApiService } from '../../api/traslados-api.service';
import { CONSULTAS_PROCESS_ID, CONSULTAS_ROUTE } from '../../config/traslados.rutas';
import { NOMBRE_TIPO_TRASLADO, TIPOS_TRASLADO, TrasladoRegistro, tipoTrasladoDe } from '../../models/traslado.model';
import { exportarTraslados } from '../../utils/traslados-export.util';

const abrev = ABREVIATURAS;

/** Tipo de operación: los dos tipos de traslado (RN-1045). */
const TIPOS_OPERACION = TIPOS_TRASLADO.map((t) => ({ value: t.valor, label: t.nombre }));

/** Un movimiento (débito o crédito) de una cuenta de registro en un traslado aprobado, con su saldo antes. */
interface MovimientoConsulta {
  registro: TrasladoRegistro;
  idCorrelativo: string;
  naturaleza: 'Débito' | 'Crédito';
  importe: number;
  saldoAntes: number;
}

/** ISO → dd/mm/aaaa hh:mm:ss. */
function fechaHora(iso: string): string {
  const d = new Date(iso);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} ${dos(d.getHours())}:${dos(d.getMinutes())}:${dos(d.getSeconds())}`;
}

/** ISO → aaaa-mm-dd en hora local (así compara con las fechas de los parámetros). */
function dia(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Unidad ejecutora: tercer segmento del número de la cuenta de registro (3 dígitos). */
function unidadEjecutora(idCorrelativo: string): string {
  return prefijoCuentaRegistro(idCorrelativo).split(' ')[2] ?? '';
}

/** Beneficiario simulado: la entidad dueña de la cuenta (código de 6 dígitos y nombre). */
function beneficiario(idCorrelativo: string): { codigo: string; descripcion: string } {
  const codigo = (codigoBeneficiario(idCorrelativo) || '0').padStart(6, '0');
  return { codigo, descripcion: (clasificacionDe(idCorrelativo).entidad || 'Tesoro Público').toUpperCase() };
}

const opciones = (valores: string[]): TextFieldOption[] => [...new Set(valores.filter(Boolean))].sort().map((v) => ({ value: v, label: v }));

/**
 * «Consultas y reportes de Traslado de Recursos entre Cuentas de Registro» (Figma 1161:46142, 1161:46124 y 1161:48747):
 * los movimientos de las cuentas de registro en los traslados aprobados, con su saldo inicial, débito, crédito y saldo
 * final. La pantalla la arma `siaf-query-report-page`; esta página solo responde la consulta y genera el archivo.
 */
@Component({
  selector: 'siaf-traslados-consultas',
  standalone: true,
  imports: [QueryReportPageComponent],
  template: `
    <siaf-query-report-page [config]="config()" [result]="resultado()" [loading]="cargando()" (queried)="consultar($event)" (exported)="exportar($event)" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrasladosConsultasComponent {
  private readonly trasladosApi = inject(TrasladosApiService);

  readonly resultado = signal<QueryReportResult | null>(null);
  readonly cargando = signal(false);
  readonly config = signal<QueryReportConfig>(this.armarConfig([]));

  constructor() {
    this.trasladosApi.listarRegistros().subscribe((registros) => {
      const ids = registros.flatMap((r) => r.movimientos.map((m) => m.idCorrelativo));
      this.config.set(this.armarConfig(ids));
    });
  }

  private armarConfig(ids: string[]): QueryReportConfig {
    const grupoMc = { group: abrev.importeCuenta.abreviatura, groupTooltip: abrev.importeCuenta.termino, align: 'right' as const, width: 150 };
    const grupoMn = { group: abrev.importeNacional.abreviatura, groupTooltip: abrev.importeNacional.termino, align: 'right' as const, width: 150 };
    return {
      // Título y última miga = nombre del MFD en el menú de procesos.
      title: nombreDeProceso(CONSULTAS_PROCESS_ID, 'Consultas y reportes de Traslado de Recursos entre Cuentas de Registro'),
      breadcrumbs: buildProcessBreadcrumbs(CONSULTAS_PROCESS_ID, CONSULTAS_ROUTE),
      parameterFields: [
        { key: 'desde', label: 'Fecha desde', type: 'date', icon: 'calendar_today', required: true },
        { key: 'hasta', label: 'Fecha hasta', type: 'date', icon: 'event', required: true },
        { key: 'tipos', label: 'Tipo de operación', type: 'select-multiple', icon: 'calculate', options: TIPOS_OPERACION },
        { key: 'cuentas', label: 'Cuenta bancaria', type: 'select-multiple', icon: 'account_balance_wallet', required: true, options: CUENTAS_BANCARIAS.map((c) => ({ value: c.numero, label: `${c.numero} - ${c.denominacion}` })) },
        { key: 'entidades', label: 'Entidad', type: 'select-multiple', icon: 'account_balance', options: opciones(ids.map((id) => clasificacionDe(id).entidad)) },
        { key: 'ues', label: 'Unidad ejecutora', type: 'select-multiple', icon: 'domain', options: opciones(ids.map(unidadEjecutora)) },
        { key: 'beneficiarios', label: 'Beneficiario', type: 'select-multiple', icon: 'groups', options: opciones(ids.map((id) => { const b = beneficiario(id); return `${b.codigo} - ${b.descripcion}`; })) },
      ],
      columns: [
        { key: 'secuencia', label: abrev.secuencia.abreviatura, tooltip: abrev.secuencia.termino, group: 'Acreditación', width: 100 },
        { key: 'fecha', label: 'Fecha', group: 'Acreditación', width: 130 },
        { key: 'beneficiarioCodigo', label: 'Código', group: 'Beneficiario', width: 110 },
        { key: 'beneficiario', label: 'Descripción', group: 'Beneficiario', width: 260 },
        { key: 'cuentaRegistro', label: 'Número', group: 'Cuenta de registro', width: 300 },
        { key: 'cuentaDescripcion', label: 'Descripción', group: 'Cuenta de registro', width: 300 },
        { key: 'fuente', label: 'Fuente de financiamiento', width: 240 },
        { key: 'tipoOperacion', label: 'Tipo de operación', width: 280 },
        { key: 'entidad', label: 'Entidad', width: 240 },
        { key: 'unidadEjecutora', label: 'Unidad ejecutora', width: 150 },
        { key: 'tipoCotizacion', label: 'Tipo de cotiz.', tooltip: 'Tipo de cotización', group: 'Tipo de cambio', width: 150 },
        { key: 'compra', label: 'Compra', group: 'Tipo de cambio', align: 'right', width: 100 },
        { key: 'venta', label: 'Venta', group: 'Tipo de cambio', align: 'right', width: 100 },
        { key: 'mcSaldoInicial', label: 'Saldo inicial', ...grupoMc },
        { key: 'mcDebito', label: 'Débito', ...grupoMc },
        { key: 'mcCredito', label: 'Crédito', ...grupoMc },
        { key: 'mnSaldoInicial', label: 'Saldo inicial', ...grupoMn },
        { key: 'mnDebito', label: 'Débito', ...grupoMn },
        { key: 'mnCredito', label: 'Crédito', ...grupoMn },
        { key: 'mnSaldoFinal', label: 'Saldo final', ...grupoMn },
        { key: 'mcSaldoFinal', label: 'Saldo final', ...grupoMc, fixed: true },
      ],
      rowKey: 'id',
      resultTitle: 'Resultado de reporte',
      tableLabel: 'Movimientos de las cuentas de registro en traslados',
      presetFilters: [
        { key: 'cuentaRegistro', label: 'Cuenta de registro', options: opciones(ids.map(prefijoCuentaRegistro)) },
        { key: 'entidad', label: 'Entidad', options: opciones(ids.map((id) => clasificacionDe(id).entidad)) },
      ],
      charts: {
        kpis: [
          { title: 'Movimientos', icon: 'swap_horiz', tone: 'informative', aggregate: 'count' },
          { title: 'Débito', icon: 'north_east', tone: 'warning', aggregate: 'sum', column: 'mcDebito' },
          { title: 'Crédito', icon: 'south_west', tone: 'success', aggregate: 'sum', column: 'mcCredito' },
        ],
        charts: [
          { title: 'Movimientos por tipo de operación', type: 'donut', groupBy: 'tipoOperacion', aggregate: 'count', seriesName: 'Movimientos' },
          { title: 'Crédito por entidad', type: 'bar', groupBy: 'entidad', aggregate: 'sum', column: 'mcCredito', seriesName: 'Crédito' },
        ],
      },
      emptyTitle: 'Aún no se encontraron resultados',
      emptyDescription: 'Ingrese los parámetros de consulta para visualizar la información disponible.',
    };
  }

  consultar(p: QueryReportParameters): void {
    const texto = (k: string) => String(p[k] ?? '');
    const lista = (k: string) => (p[k] as string[] | undefined) ?? [];
    const [desde, hasta] = ['desde', 'hasta'].map(texto);
    const [tipos, cuentas, entidades, ues, beneficiarios] = ['tipos', 'cuentas', 'entidades', 'ues', 'beneficiarios'].map(lista);

    this.cargando.set(true);
    this.trasladosApi
      .listarRegistros()
      .pipe(
        map((registros) =>
          registros.filter((r) => {
            const d = dia(r.fechaRegistro);
            return (!desde || d >= desde) && (!hasta || d <= hasta)
              && (!cuentas.length || cuentas.includes(r.cuentaBancaria))
              && (!tipos.length || tipos.includes(tipoTrasladoDe(r) ?? ''));
          }),
        ),
        // Saldo de cada cuenta justo antes del traslado: da el saldo inicial y el final de la fila.
        switchMap((registros) =>
          registros.length
            ? forkJoin(registros.map((r) => this.trasladosApi.saldosAntes(r.id).pipe(map((saldos) => ({ r, saldos })))))
            : of([]),
        ),
      )
      .subscribe({
        next: (lotes) => {
          const movimientos: MovimientoConsulta[] = lotes.flatMap(({ r, saldos }) =>
            r.movimientos.map((m) => ({ registro: r, idCorrelativo: m.idCorrelativo, naturaleza: m.naturaleza, importe: m.importe, saldoAntes: saldos.find((s) => s.idCorrelativo === m.idCorrelativo)?.saldoAntes ?? 0 })),
          );
          const filas = movimientos
            .filter((m) => {
              const b = beneficiario(m.idCorrelativo);
              return (!entidades.length || entidades.includes(clasificacionDe(m.idCorrelativo).entidad))
                && (!ues.length || ues.includes(unidadEjecutora(m.idCorrelativo)))
                && (!beneficiarios.length || beneficiarios.includes(`${b.codigo} - ${b.descripcion}`));
            })
            .sort((a, b) => a.registro.fechaRegistro.localeCompare(b.registro.fechaRegistro))
            .map((m) => this.aFila(m));
          this.resultado.set({ rows: filas });
          this.cargando.set(false);
        },
        error: () => this.cargando.set(false),
      });
  }

  /** El Excel y el CSV llevan el término completo de cada cabecera abreviada. */
  exportar(evento: QueryReportExportEvent): void {
    const columnas = this.config().columns.map((c) => ({ ...c, label: [c.groupTooltip ?? c.group, c.tooltip ?? c.label].filter(Boolean).join(' - ') }));
    void exportarTraslados(evento.format, columnas, evento.rows);
  }

  private aFila(m: MovimientoConsulta): QueryReportRow {
    const r = m.registro;
    const b = beneficiario(m.idCorrelativo);
    const tc = tipoCambio(r.moneda, r.fechaRegistro.slice(0, 10));
    const debito = m.naturaleza === 'Débito' ? m.importe : 0;
    const credito = m.naturaleza === 'Crédito' ? m.importe : 0;
    const final = m.saldoAntes - debito + credito;
    const tipo = tipoTrasladoDe(r);
    const cuenta = CUENTAS_REGISTRO.find((c) => c.idCorrelativo === m.idCorrelativo);
    return {
      id: `${r.id}-${m.idCorrelativo}-${m.naturaleza}`,
      secuencia: r.secuencia,
      fecha: fechaHora(r.fechaRegistro),
      beneficiarioCodigo: b.codigo,
      beneficiario: b.descripcion,
      cuentaRegistro: prefijoCuentaRegistro(m.idCorrelativo),
      cuentaDescripcion: cuenta?.descripcion ?? nombreCuentaRegistro(m.idCorrelativo),
      fuente: textoFuenteSubfuente(m.idCorrelativo),
      tipoOperacion: tipo ? NOMBRE_TIPO_TRASLADO[tipo] : '—',
      entidad: clasificacionDe(m.idCorrelativo).entidad,
      unidadEjecutora: unidadEjecutora(m.idCorrelativo),
      tipoCotizacion: '1. Compra / Venta',
      compra: tc.toFixed(2),
      venta: tc.toFixed(2),
      mcSaldoInicial: formatoImporte(m.saldoAntes),
      mcDebito: formatoImporte(debito),
      mcCredito: formatoImporte(credito),
      mnSaldoInicial: formatoImporte(m.saldoAntes * tc),
      mnDebito: formatoImporte(debito * tc),
      mnCredito: formatoImporte(credito * tc),
      mnSaldoFinal: formatoImporte(final * tc),
      mcSaldoFinal: formatoImporte(final),
    };
  }
}

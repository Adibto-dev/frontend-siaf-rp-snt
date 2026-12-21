import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CurrentUserService } from '../../../../../core/auth/current-user.service';
import { QueryReportExportEvent, QueryReportPageComponent } from '../../../../../shared/components/query-report-page/query-report-page.component';
import type {
  QueryReportColumn, QueryReportConfig, QueryReportParameterField, QueryReportParameters, QueryReportResult, QueryReportRow,
} from '../../../../../shared/types/query-report.types';
import { buildProcessBreadcrumbs } from '../../../../../shared/utils/breadcrumbs.util';
import { nombreDeProceso } from '../../../../../shared/utils/process-tree.util';
import type { StatusTagTone } from '../../../../../shared/ui/status-tag/status-tag.component';
import type { TextFieldOption } from '../../../../../shared/ui/text-field/text-field.component';
import { nombreCuentaRegistro, prefijoCuentaRegistro } from '../../../asignacion-financiera/utils/clasificacion-cuentas.util';
import { CUENTAS_BANCARIAS, CUENTAS_REGISTRO, MonedaSaldo, cuentaPorNumero, formatoImporte } from '../../../saldos-iniciales/models/saldo-inicial.model';
import { DocumentoTrasladoConsulta, TrasladosApiService } from '../../api/traslados-api.service';
import { CONSULTAS_PROCESS_ID, CONSULTAS_ROUTE, REQUEST_ROUTE } from '../../config/traslados.rutas';
import { NOMBRE_TIPO_TRASLADO, TIPOS_TRASLADO, tipoTrasladoDe } from '../../models/traslado.model';
import { exportarTraslados } from '../../utils/traslados-export.util';

import { formatHora } from '../../../../../shared/utils/fecha.util';
type DocumentoConsulta = DocumentoTrasladoConsulta;
type Agrupacion = 'cuenta' | 'documento' | 'ninguna';
type Rol = 'ambos' | 'origen' | 'destino';

const OPCION_DOCUMENTOS = '01';
const OPCION_CONSOLIDADO = '02';
const solo = (opcion: string) => ({ key: 'opcion', values: [opcion] });

const ANIO_ACTUAL = String(new Date().getFullYear());
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MONEDAS: TextFieldOption[] = [{ value: 'PEN', label: 'PEN' }, { value: 'USD', label: 'USD' }];
const SIMBOLO: Record<MonedaSaldo, string> = { PEN: 'S/', USD: 'US$' };
const EN_MONEDA: Record<MonedaSaldo, string> = { PEN: 'en PEN', USD: 'en USD' };
const NOMBRE_MONEDA: Record<MonedaSaldo, string> = { PEN: 'PEN', USD: 'USD' };
const ESTADOS_DOCUMENTO = ['ELABORADO', 'VERIFICADO', 'OBSERVADO', 'APROBADO', 'RECHAZADO', 'ELIMINADO'];
const ESTADOS_PROCESAMIENTO = ['Pendiente', 'Registrado', 'Procesado', 'Rechazado'];
/** Colores del UI Kit, como en el detalle del registro: Pendiente amarillo, Registrado gris, Procesado verde, Rechazado rojo. */
const TONO_PROCESAMIENTO: Record<string, StatusTagTone> = { Pendiente: 'warning', Registrado: 'default', Procesado: 'success', Rechazado: 'danger' };
/** Aprobados con saldo reservado (RN-1038): se informan, nunca se suman. */
const RESERVADOS = ['Pendiente', 'Registrado'];

/** Nota fija bajo la tabla de la opción 01. */
const NOTA_DOCUMENTOS =
  'Solo incluye movimientos de traslado. No incluye recaudación ni otros movimientos de la cuenta; para el saldo actual, consulte la ' +
  'Libreta de la Cuenta de Registro. Saldo al registrar es el saldo que tenía la cuenta de origen cuando se registró el traslado.';
/** Notas del formato oficial del reporte consolidado (v1.13, 4.8.1). */
const NOTAS_CONSOLIDADO = [
  'Criterio: importe neto = créditos – débitos del periodo.',
  'Los traslados internos no constituyen nueva recaudación; el neto no representa saldo de cierre.',
];

const nombreEstado = (codigo: string): string => codigo.charAt(0) + codigo.slice(1).toLowerCase();
const fechaCorta = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`;
};
/** ISO → aaaa-mm-dd en hora local (así compara con las fechas de los parámetros). */
const dia = (iso: string): string => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const descripcionCuenta = (id: string): string => CUENTAS_REGISTRO.find((c) => c.idCorrelativo === id)?.descripcion ?? nombreCuentaRegistro(id);
// Como la lista de referencia (Figma 2435:49701): el nombre arriba y el número debajo (2026-12-17).
const opcionCuenta = (id: string): TextFieldOption => ({ value: id, label: descripcionCuenta(id), descripcion: prefijoCuentaRegistro(id) });
/** «0000007996 · Fondo de Compensación Municipal – …». */
const cuentaCorta = (id: string): string => `${id} · ${descripcionCuenta(id)}`;

const fechaDe = (d: DocumentoConsulta): string => d.solicitud.fechaRegistro ?? d.solicitud.createdAt ?? '';
/** Período del documento (AAAA-MM); sin período, el mes de la fecha de registro. */
const periodoDe = (d: DocumentoConsulta): string => d.solicitud.detalleTraslado?.periodo || dia(fechaDe(d)).slice(0, 7);
const monedaDe = (d: DocumentoConsulta): MonedaSaldo => cuentaPorNumero(d.solicitud.detalleTraslado?.cuentaBancaria)?.moneda ?? 'PEN';
const movimientosDe = (d: DocumentoConsulta) => d.solicitud.detalleTraslado?.movimientos ?? [];
const origenesDe = (d: DocumentoConsulta) => movimientosDe(d).filter((m) => m.naturaleza === 'Débito');
const destinosDe = (d: DocumentoConsulta) => movimientosDe(d).filter((m) => m.naturaleza === 'Crédito');
/** Total a trasladar: la suma de los orígenes (RN-1046). */
const totalDe = (d: DocumentoConsulta): number => origenesDe(d).reduce((s, m) => s + m.importe, 0);

/**
 * Estado de procesamiento visible: solo para los documentos que llegaron a Aprobado (o que el Motor rechazó); los
 * demás muestran «—».
 */
function procesamientoDe(d: DocumentoConsulta): string {
  const e = d.solicitud.estado;
  if (!d.registro) return '—';
  if (e === 'APROBADO' || (e === 'RECHAZADO' && d.registro.procesamiento === 'Rechazado')) return d.registro.procesamiento;
  return '—';
}

/** Saldo de la cuenta justo antes del traslado; si la demo no lo tiene, el importe (nunca menor). */
function saldoAlRegistrar(d: DocumentoConsulta, id: string, importe: number): number {
  const saldo = d.saldosAntes?.find((s) => s.idCorrelativo === id)?.saldoAntes;
  return saldo === undefined ? importe : Math.max(saldo, importe);
}

/** 1 a 1, 1 a varias o Varias a 1, con el detalle («1 → 5 cuentas»). */
function combinacionDe(d: DocumentoConsulta): string {
  const o = origenesDe(d).length;
  const de = destinosDe(d).length;
  if (o === 1 && de === 1) return '1 a 1\n1 → 1 cuenta';
  if (o === 1) return `1 a varias\n1 → ${de} cuentas`;
  if (de === 1) return `Varias a 1\n${o} cuentas → 1`;
  return `${o} a ${de}\n${o} → ${de} cuentas`;
}

/** «Enero – Marzo» si los meses son seguidos; si no, la lista. */
/** «Ene – Mar 2026» (o «Ene, Mar 2026» si no son seguidos): el período de una fila del consolidado. */
function periodoCorto(meses: number[], anio: string): string {
  const orden = [...meses].sort((a, b) => a - b);
  const corto = (m: number) => MESES[m - 1].slice(0, 3);
  if (!orden.length) return anio;
  const seguidos = orden.every((m, i) => i === 0 || m === orden[i - 1] + 1);
  const texto = orden.length === 1 ? corto(orden[0]) : seguidos ? `${corto(orden[0])} – ${corto(orden[orden.length - 1])}` : orden.map(corto).join(', ');
  return `${texto} ${anio}`;
}

function rangoMeses(meses: number[]): string {
  const orden = [...meses].sort((a, b) => a - b);
  if (orden.length <= 1) return orden.length ? MESES[orden[0] - 1] : '';
  const seguidos = orden.every((m, i) => i === 0 || m === orden[i - 1] + 1);
  return seguidos ? `${MESES[orden[0] - 1]} – ${MESES[orden[orden.length - 1] - 1]}` : orden.map((m) => MESES[m - 1]).join(', ');
}

/** Variación de una cuenta (Importe − Total a trasladar): «+X entró» o «−X salió». No es un saldo. */
function textoVariacion(valor: number): string {
  if (Math.abs(valor) < 0.005) return '0.00';
  return valor > 0 ? `+${formatoImporte(valor)} entró` : `−${formatoImporte(-valor)} salió`;
}

const numero = (texto: string | undefined): number => Number(String(texto ?? '').replace(/,/g, '')) || 0;

/** Parámetros de las dos opciones: el panel muestra los de la opción elegida (RN-1030). */
function camposParametros(): QueryReportParameterField[] {
  const anios = ['2025', '2026', '2027'].map((a) => ({ value: a, label: a }));
  const cuentasRegistro = CUENTAS_REGISTRO.map((c) => opcionCuenta(c.idCorrelativo));
  return [
    { key: 'opcion', label: 'Tipo de reporte', type: 'select', icon: 'list_alt', required: true, defaultValue: OPCION_CONSOLIDADO, options: [
      { value: OPCION_DOCUMENTOS, label: '01 – Consulta de Documentos de Traslado' },
      { value: OPCION_CONSOLIDADO, label: '02 – Reporte consolidado de recursos por Cuenta de Registro' },
    ] },
    { key: 'anio', label: 'Año fiscal', type: 'select', icon: 'calendar_month', required: true, defaultValue: ANIO_ACTUAL, options: anios },
    { key: 'moneda', label: 'Moneda', type: 'select', icon: 'payments', required: true, defaultValue: 'PEN', options: MONEDAS },
    // 01 – Consulta de Documentos de Traslado (filtros de la v1.12; en la v1.13 quedan como propuesta, duda 89)
    { key: 'desde', label: 'Fecha de registro desde', type: 'date', icon: 'calendar_today', visibleWhen: solo(OPCION_DOCUMENTOS) },
    { key: 'hasta', label: 'Fecha de registro hasta', type: 'date', icon: 'event', visibleWhen: solo(OPCION_DOCUMENTOS) },
    { key: 'numero', label: 'N.° de documento', type: 'text', icon: 'tag', visibleWhen: solo(OPCION_DOCUMENTOS) },
    { key: 'cuentasBancarias', label: 'Cuenta Bancaria', type: 'select-multiple', icon: 'account_balance_wallet', visibleWhen: solo(OPCION_DOCUMENTOS),
      options: CUENTAS_BANCARIAS.map((c) => ({ value: c.numero, label: `${c.numero} - ${c.denominacion} (${c.moneda})` })) },
    { key: 'origenes', label: 'Cuenta de Registro de origen', type: 'select-multiple', icon: 'north_east', visibleWhen: solo(OPCION_DOCUMENTOS), options: cuentasRegistro },
    { key: 'destinos', label: 'Cuenta de Registro de destino', type: 'select-multiple', icon: 'south_west', visibleWhen: solo(OPCION_DOCUMENTOS), options: cuentasRegistro },
    { key: 'cuentas', label: 'Cuenta de Registro (cualquier rol) – propuesta', type: 'select-multiple', icon: 'account_balance', visibleWhen: solo(OPCION_DOCUMENTOS), options: cuentasRegistro },
    { key: 'tipo', label: 'Tipo de traslado', type: 'select', icon: 'swap_horiz', visibleWhen: solo(OPCION_DOCUMENTOS),
      options: [{ value: 'todos', label: 'Todos' }, ...TIPOS_TRASLADO.map((t) => ({ value: t.valor, label: t.nombre }))] },
    { key: 'estados', label: 'Estado del documento', type: 'select-multiple', icon: 'flag', visibleWhen: solo(OPCION_DOCUMENTOS),
      options: ESTADOS_DOCUMENTO.map((e) => ({ value: e, label: nombreEstado(e) })) },
    { key: 'procesamientos', label: 'Estado de procesamiento', type: 'select-multiple', icon: 'sync', visibleWhen: solo(OPCION_DOCUMENTOS),
      options: ESTADOS_PROCESAMIENTO.map((e) => ({ value: e, label: e })) },
    // 02 – Reporte consolidado (RN-1048)
    { key: 'presentacion', label: 'Presentación', type: 'select', icon: 'view_agenda', required: true, defaultValue: 'acumulada', visibleWhen: solo(OPCION_CONSOLIDADO),
      options: [{ value: 'acumulada', label: 'Acumulada' }, { value: 'mensual', label: 'Mensual' }] },
    { key: 'meses', label: 'Mes', type: 'select-multiple', icon: 'date_range', required: true, visibleWhen: solo(OPCION_CONSOLIDADO),
      options: MESES.map((m, i) => ({ value: String(i + 1).padStart(2, '0'), label: m })) },
    { key: 'cuentasRegistro', label: 'Cuentas de Registro', type: 'select-multiple', icon: 'account_balance', required: true, visibleWhen: solo(OPCION_CONSOLIDADO), options: cuentasRegistro },
  ];
}

/** Columnas de la opción 01 según la agrupación y el rol: Origen oculta Importe; Destino, Saldo y Total a trasladar. */
function columnasDocumentos(agrupacion: Agrupacion, rol: Rol): QueryReportColumn[] {
  if (agrupacion === 'ninguna') {
    return [
      { key: 'fecha', label: 'Fecha', width: 140, multiline: true },
      { key: 'numero', label: 'N.° documento', kind: 'link', width: 230 },
      { key: 'combinacion', label: 'Combinación', width: 150, multiline: true },
      { key: 'origenes', label: 'Cuentas de origen · total a trasladar', width: 420, multiline: true },
      { key: 'destinos', label: 'Cuentas de destino · importe', width: 420, multiline: true },
      { key: 'total', label: 'Total a trasladar', align: 'right', width: 170 },
      { key: 'procesamiento', label: 'Estado de procesamiento', width: 190, kind: 'tag', tagTones: TONO_PROCESAMIENTO },
    ];
  }
  const origen = rol !== 'destino';
  const destino = rol !== 'origen';
  return [
    ...(agrupacion === 'documento' ? [{ key: 'cuenta', label: 'Cuenta de Registro', width: 380 }] : []),
    { key: 'fecha', label: 'Fecha', width: 120 },
    { key: 'numero', label: 'N.° documento', kind: 'link', width: 230 },
    { key: 'periodo', label: 'Período', width: 100 },
    { key: 'movimiento', label: 'Movimiento', width: 380 },
    ...(origen ? [
      { key: 'saldo', label: 'Saldo al registrar', align: 'right' as const, width: 170, summable: false },
      { key: 'totalTrasladar', label: 'Total a trasladar', align: 'right' as const, width: 170 },
    ] : []),
    ...(destino ? [{ key: 'importe', label: 'Importe', align: 'right' as const, width: 160 }] : []),
    { key: 'procesamiento', label: 'Estado de procesamiento', width: 190, kind: 'tag', tagTones: TONO_PROCESAMIENTO },
    ...(agrupacion === 'cuenta' && rol === 'ambos'
      ? [{ key: 'variacion', label: 'Variación (no es saldo)', align: 'right' as const, width: 190, summable: false, toneBySign: true }]
      : []),
  ];
}

function columnasConsolidado(mensual: boolean): QueryReportColumn[] {
  return [
    { key: 'numeroCuenta', label: 'Número', group: 'Cuenta de Registro', width: 260 },
    { key: 'denominacion', label: 'Denominación', group: 'Cuenta de Registro', width: 300 },
    // Sin columna Período (2026-12-17: el rango ya está en el título); en Mensual, el mes de cada fila.
    ...(mensual ? [{ key: 'mes', label: 'Mes', width: 130 }] : []),
    { key: 'creditos', label: 'Crédito', align: 'right', width: 180 },
    { key: 'debitos', label: 'Débito', align: 'right', width: 180 },
    { key: 'neto', label: 'Importe neto', align: 'right', width: 180, toneBySign: true, fixed: true },
  ];
}

const INTRO: Record<Agrupacion, string> = {
  cuenta:
    'cada grupo es una Cuenta de Registro y cada fila, un movimiento suyo en un traslado. Total a trasladar es lo que salió de la cuenta ' +
    '(origen) e Importe, lo que entró (destino). Solo suman los movimientos Procesados; los demás se ven en gris.',
  documento:
    'cada grupo es un Documento de Traslado y cada fila, una de sus cuentas. En un documento Procesado, el total a trasladar es igual al ' +
    'importe. Solo suman los movimientos Procesados; los demás se ven en gris.',
  ninguna:
    'cada fila es un Documento de Traslado completo, con todas sus cuentas de origen y de destino. Solo suman los documentos Procesados; ' +
    'los demás se ven en gris.',
};

/**
 * «Consultas y reportes» del Traslado entre Cuentas de Registro (MFD V2 v1.12 y extracto v1.13 de la actividad 11;
 * RN-1029, RN-1030, RN-1041 y RN-1048 a RN-1052). En el panel de parámetros se elige la opción:
 * - **01 Consulta de Documentos de Traslado**: sobre la tabla, «Agrupar por» (Cuenta de Registro, Documento o sin
 *   agrupar) y «Rol de la cuenta». Solo suman los movimientos Procesados; lo Reservado se informa y no suma.
 * - **02 Reporte consolidado de recursos por Cuenta de Registro**: créditos, débitos e importe neto de los traslados
 *   Procesados, acumulados o por mes; el Excel y el PDF llevan el formato oficial (4.8.1).
 * La pantalla la arma `siaf-query-report-page`; esta página solo responde la consulta y genera el archivo. Todo es de
 * solo lectura.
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
      (controlChanged)="presentar($event.controls)"
      (linkClicked)="abrirDocumento($event.row)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrasladosConsultasComponent {
  private readonly trasladosApi = inject(TrasladosApiService);
  private readonly router = inject(Router);
  private readonly usuario = inject(CurrentUserService);

  readonly resultado = signal<QueryReportResult | null>(null);
  readonly cargando = signal(false);
  readonly config = signal<QueryReportConfig>(this.armarConfig(OPCION_CONSOLIDADO, { agrupacion: 'cuenta', rol: 'ambos', mensual: false }));

  /** Documentos de la última consulta de la opción 01 (ya filtrados) y sus parámetros. */
  private documentos: DocumentoConsulta[] = [];
  private parametros: QueryReportParameters = {};
  private agrupacion: Agrupacion = 'cuenta';
  private rol: Rol = 'ambos';
  /** Encabezado y notas del reporte generado (vista de impresión y Excel). */
  private encabezado: string[] = [];
  private notas: string[] = [];

  private armarConfig(opcion: string, v: { agrupacion: Agrupacion; rol: Rol; mensual: boolean }): QueryReportConfig {
    const documentos = opcion === OPCION_DOCUMENTOS;
    return {
      title: nombreDeProceso(CONSULTAS_PROCESS_ID, 'Consultas y reportes de Traslado de Recursos entre Cuentas de Registro'),
      breadcrumbs: buildProcessBreadcrumbs(CONSULTAS_PROCESS_ID, CONSULTAS_ROUTE),
      parameterFields: camposParametros(),
      columns: documentos ? columnasDocumentos(v.agrupacion, v.rol) : columnasConsolidado(v.mensual),
      rowKey: 'id',
      favoritesKey: 'traslados-cuentas-registros/consultas',
      resultTitle: documentos ? 'Documentos de traslado' : 'Reporte consolidado de recursos por Cuenta de Registro',
      tableLabel: documentos ? 'Documentos de traslado entre cuentas de registro' : 'Reporte consolidado de recursos por Cuenta de Registro',
      tableControls: documentos
        ? [
            { key: 'agrupacion', label: 'Agrupar por', defaultValue: 'cuenta', options: [
              { value: 'cuenta', label: 'Cuenta de Registro' }, { value: 'documento', label: 'Documento' }, { value: 'ninguna', label: 'Sin agrupar' },
            ] },
            { key: 'rol', label: 'Rol de la cuenta', defaultValue: 'ambos', hiddenWhen: { key: 'agrupacion', values: ['ninguna'] }, options: [
              { value: 'ambos', label: 'Ambos' }, { value: 'origen', label: 'Origen' }, { value: 'destino', label: 'Destino' },
            ] },
          ]
        : [],
      emptyTitle: 'Aún no se encontraron resultados',
      emptyDescription: 'Elija la opción e ingrese los parámetros de consulta para visualizar la información disponible.',
    };
  }

  consultar(p: QueryReportParameters): void {
    const opcion = String(p['opcion'] ?? OPCION_CONSOLIDADO);
    this.agrupacion = 'cuenta';
    this.rol = 'ambos';
    this.config.set(this.armarConfig(opcion, { agrupacion: this.agrupacion, rol: this.rol, mensual: p['presentacion'] === 'mensual' }));
    this.cargando.set(true);
    this.trasladosApi.listarDocumentos().subscribe({
      next: (lista) => {
        this.resultado.set(opcion === OPCION_CONSOLIDADO ? this.consolidado(lista, p) : this.consultaDocumentos(lista, p));
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false),
    });
  }

  /** «Agrupar por» o «Rol de la cuenta» cambiaron: misma consulta, otra presentación. */
  presentar(controles: Record<string, string>): void {
    this.agrupacion = (controles['agrupacion'] as Agrupacion) || 'cuenta';
    this.rol = this.agrupacion === 'ninguna' ? 'ambos' : (controles['rol'] as Rol) || 'ambos';
    this.config.set(this.armarConfig(OPCION_DOCUMENTOS, { agrupacion: this.agrupacion, rol: this.rol, mensual: false }));
    this.resultado.set(this.presentacionDocumentos());
  }

  /** Opción 01: filtra los documentos (RN-1030) y los presenta según la agrupación. */
  private consultaDocumentos(lista: DocumentoConsulta[], p: QueryReportParameters): QueryReportResult {
    const texto = (k: string) => String(p[k] ?? '');
    const varios = (k: string) => (p[k] as string[] | undefined) ?? [];
    const [anio, moneda, desde, hasta, numeroDoc, tipo] = ['anio', 'moneda', 'desde', 'hasta', 'numero', 'tipo'].map(texto);
    const [bancarias, origenes, destinos, cuentas, estados, procesamientos] = ['cuentasBancarias', 'origenes', 'destinos', 'cuentas', 'estados', 'procesamientos'].map(varios);
    this.parametros = p;
    this.documentos = [];
    const titulo = `Documentos de traslado · ${anio} · ${moneda}`;

    if (desde && hasta && desde > hasta) return { rows: [], title: titulo, footnote: 'La fecha «desde» no puede ser mayor que la fecha «hasta».' };
    if ((desde && !desde.startsWith(anio)) || (hasta && !hasta.startsWith(anio))) {
      return { rows: [], title: titulo, footnote: `Las fechas de registro deben estar dentro del año fiscal ${anio}.` };
    }

    this.documentos = lista
      .filter((d) => {
        const s = d.solicitud;
        const movs = movimientosDe(d);
        const f = dia(fechaDe(d));
        return f.startsWith(anio) && monedaDe(d) === moneda
          && (!desde || f >= desde) && (!hasta || f <= hasta)
          && (!numeroDoc || (s.numero ?? '').toLowerCase().includes(numeroDoc.toLowerCase()))
          && (!bancarias.length || bancarias.includes(s.detalleTraslado?.cuentaBancaria ?? ''))
          && (!origenes.length || movs.some((m) => m.naturaleza === 'Débito' && origenes.includes(m.idCorrelativo)))
          && (!destinos.length || movs.some((m) => m.naturaleza === 'Crédito' && destinos.includes(m.idCorrelativo)))
          && (!cuentas.length || movs.some((m) => cuentas.includes(m.idCorrelativo)))
          && (!tipo || tipo === 'todos' || tipoTrasladoDe(s.detalleTraslado) === tipo)
          && (!estados.length || estados.includes(s.estado))
          && (!procesamientos.length || procesamientos.includes(procesamientoDe(d)));
      })
      .sort((a, b) => fechaDe(a).localeCompare(fechaDe(b)));

    this.encabezado = this.armarEncabezado(['SIAF-RP · Dirección General del Tesoro Público · Consulta de Documentos de Traslado', `Año fiscal ${anio} · Moneda ${moneda}`]);
    this.notas = [NOTA_DOCUMENTOS];
    return this.presentacionDocumentos();
  }

  /** Una fila por movimiento de una cuenta en un traslado (vistas A y B y el Excel). */
  private filasMovimiento(): QueryReportRow[] {
    const cuentas = (this.parametros['cuentas'] as string[] | undefined) ?? [];
    return this.documentos.flatMap((d) => {
      const proc = procesamientoDe(d);
      const origenes = origenesDe(d);
      const destinos = destinosDe(d);
      return movimientosDe(d)
        .filter((m) => !cuentas.length || cuentas.includes(m.idCorrelativo))
        .filter((m) => this.rol === 'ambos' || (this.rol === 'origen') === (m.naturaleza === 'Débito'))
        .map((m, i) => {
          const esOrigen = m.naturaleza === 'Débito';
          const contrapartes = esOrigen ? destinos : origenes;
          const otra = contrapartes.length === 1 ? cuentaCorta(contrapartes[0].idCorrelativo) : `${contrapartes.length} cuentas`;
          return {
            id: `${d.solicitud.id}-${i}-${m.idCorrelativo}`,
            solicitudId: d.solicitud.id,
            cuentaId: m.idCorrelativo,
            cuenta: cuentaCorta(m.idCorrelativo),
            fecha: fechaCorta(fechaDe(d)),
            numero: d.solicitud.numero ?? '—',
            periodo: periodoDe(d),
            movimiento: esOrigen ? `trasladó a ${otra}` : `recibió de ${otra}`,
            saldo: esOrigen ? formatoImporte(saldoAlRegistrar(d, m.idCorrelativo, m.importe)) : '',
            totalTrasladar: esOrigen ? formatoImporte(m.importe) : '',
            importe: esOrigen ? '' : formatoImporte(m.importe),
            procesamiento: proc,
            __atenuada: proc === 'Procesado' ? '' : '1',
          };
        });
    });
  }

  /** Arma la vista elegida: grupos por cuenta, por documento o una fila por documento. */
  private presentacionDocumentos(): QueryReportResult {
    const anio = String(this.parametros['anio'] ?? ANIO_ACTUAL);
    const moneda = String(this.parametros['moneda'] ?? 'PEN');
    const titulo = `Documentos de traslado · ${anio} · ${moneda}`;
    const comun = { title: titulo, intro: INTRO[this.agrupacion], footnote: NOTA_DOCUMENTOS, sumWhen: (f: QueryReportRow) => !f['__atenuada'] };

    if (this.agrupacion === 'ninguna') {
      const filas = this.documentos.map((d) => this.filaDocumento(d));
      const procesados = this.documentos.filter((d) => procesamientoDe(d) === 'Procesado');
      const reservado = this.documentos.filter((d) => RESERVADOS.includes(procesamientoDe(d))).reduce((s, d) => s + totalDe(d), 0);
      return {
        ...comun,
        rows: filas,
        totals: {
          fecha: `Total registrado en las Libretas (Procesado) · Reservado ${formatoImporte(reservado)}`,
          total: formatoImporte(procesados.reduce((s, d) => s + totalDe(d), 0)),
        },
      };
    }

    const filas = this.filasMovimiento();
    const suma = (lista: QueryReportRow[], k: string) => lista.reduce((s, f) => s + numero(f[k]), 0);
    const procesadas = filas.filter((f) => !f['__atenuada']);
    const reservadoDe = (lista: QueryReportRow[]) => suma(lista.filter((f) => RESERVADOS.includes(f['procesamiento'])), this.rol === 'destino' ? 'importe' : 'totalTrasladar');
    const totales: QueryReportRow = {
      [this.agrupacion === 'documento' ? 'cuenta' : 'fecha']: `Total registrado en las Libretas (Procesado) · Reservado ${formatoImporte(reservadoDe(filas))}`,
      ...(this.rol !== 'destino' ? { totalTrasladar: formatoImporte(suma(procesadas, 'totalTrasladar')) } : {}),
      ...(this.rol !== 'origen' ? { importe: formatoImporte(suma(procesadas, 'importe')) } : {}),
      // Lo que sale de una cuenta entra en otra: con ambos roles, la variación total es 0.00.
      ...(this.agrupacion === 'cuenta' && this.rol === 'ambos' ? { variacion: textoVariacion(suma(procesadas, 'importe') - suma(procesadas, 'totalTrasladar')) } : {}),
    };

    if (this.agrupacion === 'documento') {
      const porDocumento = new Map(this.documentos.map((d) => [d.solicitud.numero ?? '—', d]));
      return {
        ...comun,
        rows: filas.map((f) => ({ ...f, documento: f['numero'] })),
        groupBy: ['documento'],
        groupLabel: (_campo, valor) => {
          const d = porDocumento.get(valor);
          return d ? `${valor} · ${fechaCorta(fechaDe(d))} · período ${periodoDe(d)} · ${procesamientoDe(d)}` : valor;
        },
        totals: totales,
      };
    }

    return {
      ...comun,
      rows: filas,
      groupBy: ['cuenta'],
      groupLabel: (_campo, valor, grupo) => {
        const sinRegistrar = grupo.filter((f) => f['__atenuada']).length;
        const movimientos = `${grupo.length} ${grupo.length === 1 ? 'movimiento' : 'movimientos'}`;
        const pendientes = sinRegistrar ? ` · ${sinRegistrar} sin registrar, no suman` : '';
        const reservado = reservadoDe(grupo);
        return `${valor} (${movimientos}${pendientes}${reservado ? ` · Reservado ${formatoImporte(reservado)}` : ''})`;
      },
      groupExtra: (grupo): QueryReportRow => {
        if (this.rol !== 'ambos') return {};
        const sumadas = grupo.filter((f) => !f['__atenuada']);
        return { variacion: textoVariacion(suma(sumadas, 'importe') - suma(sumadas, 'totalTrasladar')) };
      },
      totals: totales,
    };
  }

  /** Vista C: una fila por documento completo, con todas sus cuentas (no se parte en pares). */
  private filaDocumento(d: DocumentoConsulta): QueryReportRow {
    const proc = procesamientoDe(d);
    return {
      id: d.solicitud.id,
      solicitudId: d.solicitud.id,
      fecha: `${fechaCorta(fechaDe(d))}\nPeríodo ${periodoDe(d)}`,
      numero: d.solicitud.numero ?? '—',
      combinacion: combinacionDe(d),
      origenes: origenesDe(d)
        .map((m) => `${cuentaCorta(m.idCorrelativo)}   ${formatoImporte(m.importe)}\n   saldo al registrar ${formatoImporte(saldoAlRegistrar(d, m.idCorrelativo, m.importe))}`)
        .join('\n'),
      destinos: destinosDe(d).map((m) => `${cuentaCorta(m.idCorrelativo)}   ${formatoImporte(m.importe)}`).join('\n'),
      total: formatoImporte(totalDe(d)),
      procesamiento: proc,
      __atenuada: proc === 'Procesado' ? '' : '1',
    };
  }

  /** Opción 02: créditos, débitos e importe neto de los traslados Procesados (RN-1048 a RN-1052). */
  private consolidado(lista: DocumentoConsulta[], p: QueryReportParameters): QueryReportResult {
    const anio = String(p['anio'] ?? ANIO_ACTUAL);
    const moneda = String(p['moneda'] ?? 'PEN') as MonedaSaldo;
    const mensual = p['presentacion'] === 'mensual';
    const meses = ((p['meses'] as string[] | undefined) ?? []).map(Number).sort((a, b) => a - b);
    const cuentas = (p['cuentasRegistro'] as string[] | undefined) ?? [];

    // Solo movimientos registrados en las Libretas: estado de procesamiento Procesado, sin saldos iniciales (RN-1051).
    const procesados = lista.filter((d) => {
      const [a, m] = periodoDe(d).split('-');
      return d.registro?.procesamiento === 'Procesado' && d.solicitud.estado === 'APROBADO' && monedaDe(d) === moneda && a === anio && meses.includes(Number(m));
    });

    type Acumulado = { creditos: number; debitos: number; documentos: Set<string> };
    const vacio = (): Acumulado => ({ creditos: 0, debitos: 0, documentos: new Set() });
    const porClave = new Map<string, Acumulado>();
    for (const d of procesados) {
      const mes = Number(periodoDe(d).split('-')[1]);
      for (const m of movimientosDe(d)) {
        if (!cuentas.includes(m.idCorrelativo)) continue;
        const clave = mensual ? `${m.idCorrelativo}|${mes}` : m.idCorrelativo;
        const a = porClave.get(clave) ?? vacio();
        if (m.naturaleza === 'Crédito') a.creditos += m.importe;
        else a.debitos += m.importe;
        a.documentos.add(d.solicitud.id);
        porClave.set(clave, a);
      }
    }

    const fila = (id: string, extra: Record<string, string>, a: Acumulado): QueryReportRow => ({
      id: `${id}-${extra['mes'] ?? 'total'}`,
      numeroCuenta: prefijoCuentaRegistro(id),
      denominacion: descripcionCuenta(id),
      ...extra,
      documentos: String(a.documentos.size),
      creditos: formatoImporte(a.creditos),
      debitos: formatoImporte(a.debitos),
      neto: formatoImporte(a.creditos - a.debitos),
    });

    const filas: QueryReportRow[] = [];
    const total = vacio();
    const ordenadas = [...cuentas].sort((a, b) => prefijoCuentaRegistro(a).localeCompare(prefijoCuentaRegistro(b)));
    for (const id of ordenadas) {
      // Una cuenta sin movimientos se muestra en 0.00: así se ve que se consideró.
      if (mensual) {
        const subtotal = vacio();
        for (const mes of meses) {
          const a = porClave.get(`${id}|${mes}`) ?? vacio();
          filas.push(fila(id, { mes: MESES[mes - 1], periodo: periodoCorto([mes], anio) }, a));
          subtotal.creditos += a.creditos;
          subtotal.debitos += a.debitos;
          a.documentos.forEach((x) => subtotal.documentos.add(x));
        }
        total.creditos += subtotal.creditos;
        total.debitos += subtotal.debitos;
        subtotal.documentos.forEach((x) => total.documentos.add(x));
      } else {
        const a = porClave.get(id) ?? vacio();
        filas.push(fila(id, { periodo: periodoCorto(meses, anio) }, a));
        total.creditos += a.creditos;
        total.debitos += a.debitos;
        a.documentos.forEach((x) => total.documentos.add(x));
      }
    }

    const rango = rangoMeses(meses);
    // Formato oficial del reporte generado (v1.13, 4.8.1); la fecha, la hora y el usuario son propuesta.
    this.encabezado = this.armarEncabezado([
      'SIAF-RP',
      'MEF | DIRECCIÓN GENERAL DEL TESORO PÚBLICO',
      'REPORTE CONSOLIDADO DE RECURSOS POR CUENTA DE REGISTRO',
      `EJERCICIO ${anio} | ${rango} | ${mensual ? 'MENSUAL' : 'ACUMULADO'}`,
      'Destinatario: Presidencia del Consejo de Ministros',
      `Moneda: ${NOMBRE_MONEDA[moneda]}`,
      `Cuentas de Registro seleccionadas: ${cuentas.length}`,
    ]);
    this.notas = NOTAS_CONSOLIDADO;
    return {
      rows: filas,
      title: `Vista previa · ${rango} ${anio} · ${mensual ? 'Mensual' : 'Acumulado'} ${EN_MONEDA[moneda]}`,
      footnote:
        'Los importes se calculan únicamente sobre las cuentas y meses seleccionados. Solo traslados con estado de procesamiento Procesado (registrados en las Libretas). ' +
        'Propuesta: las cuentas sin movimientos en 0.00.',
    };
  }

  /** Encabezado del reporte generado, con la fecha y hora de generación y el usuario (propuesta). */
  private armarEncabezado(lineas: string[]): string[] {
    const ahora = new Date();
    const usuario = this.usuario.user().nombreCompleto ?? '';
    return [...lineas, `Generado el ${fechaCorta(ahora.toISOString())} a las ${formatHora(ahora)}${usuario ? ` por ${usuario}` : ''}`];
  }

  /** El número del documento abre el documento: cabecera, cuentas, historial y trazabilidad. */
  abrirDocumento(fila: QueryReportRow): void {
    if (fila['solicitudId']) void this.router.navigate([REQUEST_ROUTE, fila['solicitudId']]);
  }

  exportar(evento: QueryReportExportEvent): void {
    const opcion = String(evento.parameters['opcion'] ?? OPCION_CONSOLIDADO);
    const etiqueta = (c: QueryReportColumn) => [c.groupTooltip ?? c.group, c.tooltip ?? c.label].filter(Boolean).join(' - ');
    if (opcion === OPCION_CONSOLIDADO) {
      // Las mismas filas e importes que la vista previa (RN-1030); el formato oficial no trae la columna Documentos.
      const columnas = this.config().columns.filter((c) => c.key !== 'documentos').map((c) => ({ ...c, label: etiqueta(c) }));
      void exportarTraslados(evento.format, columnas, evento.rows, {
        encabezado: this.encabezado, total: this.resultado()?.totals ?? null, notas: this.notas, nombre: 'reporte-consolidado-traslados', hoja: 'Consolidado',
      });
      return;
    }
    // Opción 01: una fila por movimiento (como la vista por Cuenta de Registro), con los datos de cabecera del documento.
    const ids = new Set(evento.rows.map((r) => r['solicitudId']));
    const porId = new Map(this.documentos.map((d) => [d.solicitud.id, d]));
    const rol = this.rol;
    this.rol = 'ambos';
    const filas = this.filasMovimiento()
      .filter((f) => ids.has(f['solicitudId']))
      .map((f) => {
        const d = porId.get(f['solicitudId'])!;
        const cuenta = cuentaPorNumero(d.solicitud.detalleTraslado?.cuentaBancaria);
        const tipo = tipoTrasladoDe(d.solicitud.detalleTraslado);
        return {
          ...f,
          cuentaRegistro: f['cuentaId'],
          numeroCuenta: prefijoCuentaRegistro(f['cuentaId']),
          denominacion: descripcionCuenta(f['cuentaId']),
          tipo: tipo ? NOMBRE_TIPO_TRASLADO[tipo] : '—',
          combinacion: combinacionDe(d).split('\n')[0],
          cuentaBancaria: cuenta ? `${cuenta.numero} - ${cuenta.denominacion}` : (d.solicitud.detalleTraslado?.cuentaBancaria ?? '—'),
          estadoDocumento: nombreEstado(d.solicitud.estado),
          fechaProcesamiento: fechaCorta(d.registro?.solicitudProcesamiento?.fechaProcesamiento ?? d.registro?.procesamientoEn),
        };
      });
    this.rol = rol;
    const columnas: QueryReportColumn[] = [
      { key: 'cuentaRegistro', label: 'Cuenta de Registro (ID correlativo)' },
      { key: 'numeroCuenta', label: 'Número de Cuenta de Registro', width: 260 },
      { key: 'denominacion', label: 'Denominación de la Cuenta de Registro', width: 300 },
      { key: 'fecha', label: 'Fecha de registro' },
      { key: 'numero', label: 'N.° de documento', width: 230 },
      { key: 'periodo', label: 'Período' },
      { key: 'tipo', label: 'Tipo de traslado', width: 260 },
      { key: 'combinacion', label: 'Combinación' },
      { key: 'cuentaBancaria', label: 'Cuenta Bancaria', width: 260 },
      { key: 'estadoDocumento', label: 'Estado del documento' },
      { key: 'movimiento', label: 'Movimiento', width: 360 },
      { key: 'saldo', label: 'Saldo al registrar', align: 'right' },
      { key: 'totalTrasladar', label: 'Total a trasladar (origen)', align: 'right' },
      { key: 'importe', label: 'Importe (destino)', align: 'right' },
      { key: 'procesamiento', label: 'Estado de procesamiento' },
      { key: 'fechaProcesamiento', label: 'Fecha de procesamiento' },
    ];
    void exportarTraslados(evento.format, columnas, filas, { encabezado: this.encabezado, notas: this.notas, nombre: 'documentos-traslado', hoja: 'Movimientos' });
  }
}

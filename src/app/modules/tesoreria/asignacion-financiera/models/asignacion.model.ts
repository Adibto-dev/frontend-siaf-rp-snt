import { clasificadorIngresoPorCodigo } from './clasificador-ingresos.data';
import { redondear, type MonedaSaldo } from '../../saldos-iniciales/models/saldo-inicial.model';
import {
  AsignacionTraslado,
  ErrorTraslado,
  LibretaSaldo,
  MovimientoTraslado,
  validarTraslado,
} from '../../traspasos-cuentas-registros/models/traslado.model';

/**
 * «Asignación financiera» (Figma 2.10.6.6, Traspasos entre cuentas de registros).
 *
 * Reparte el saldo de UNA cuenta de registro de origen (débito) entre varias de destino (crédito) de la misma cuenta
 * bancaria, para una periodicidad (año y, según el tipo, mes o semestre). Usa las cuentas bancarias y las libretas
 * de Saldos iniciales; al aprobarse mueve su saldo igual que un traslado.
 */

/** Código del documento en el catálogo de documentos. */
export const CODIGO_DOCUMENTO = 'RAFI';
export const NOMBRE_DOCUMENTO = 'Solicitud de Asignación Financiera';
/** Prefijo del número: AF-DAF-<correlativo>-<año>-<entidad>-<unidad>. */
export const PREFIJO_NUMERO = 'AF-DAF';

/** Periodicidades de la asignación (lista PER01 del Catálogo Maestro de Listas), en su orden. */
export type TipoPeriodicidad = 'anual-adelanto' | 'anual' | 'semestral' | 'mensual';

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
] as const;

/**
 * Orden en pantalla (lista y ayuda): de la más frecuente a la menos, Mensual → Semestral → Anual → Anual (adelanto).
 * Los códigos PER01 no cambian (01 Anual (adelanto), 02 Anual, 03 Semestral, 04 Mensual).
 */
export const ORDEN_PERIODICIDAD: TipoPeriodicidad[] = ['mensual', 'semestral', 'anual', 'anual-adelanto'];

export const NOMBRE_PERIODICIDAD: Record<TipoPeriodicidad, string> = {
  'anual-adelanto': 'Anual (adelanto)',
  anual: 'Anual',
  semestral: 'Semestral',
  mensual: 'Mensual',
};

/** PER01: código, valor y valor corto de cada periodicidad. */
export const CODIGO_PERIODICIDAD: Record<TipoPeriodicidad, string> = { 'anual-adelanto': '01', anual: '02', semestral: '03', mensual: '04' };
export const DESCRIPCION_PERIODICIDAD: Record<TipoPeriodicidad, string> = {
  'anual-adelanto': 'Asignación anual distribuida en cuotas mensuales',
  anual: 'Un solo pago',
  semestral: 'Semestral',
  mensual: 'Mensual',
};
export const VALOR_CORTO_PERIODICIDAD: Record<TipoPeriodicidad, string> = { 'anual-adelanto': 'ANU-CUOTAS', anual: 'ANU-UNICO', semestral: 'SEMESTRAL', mensual: 'MENSUAL' };

/** Qué pide cada periodicidad además del año: Mensual, el mes; Semestral, el semestre. */
export const pideMes = (tipo: TipoPeriodicidad | '' | null | undefined): boolean => tipo === 'mensual';
export const pideSemestre = (tipo: TipoPeriodicidad | '' | null | undefined): boolean => tipo === 'semestral';

/** SEM01: 01 Primer semestre (enero–junio), 02 Segundo semestre (julio–diciembre). */
export const SEMESTRES = ['Primer semestre', 'Segundo semestre'] as const;

/** Periodicidad, año y, según el tipo, mes (Mensual) o semestre (Semestral). */
export interface Periodicidad {
  tipo: TipoPeriodicidad;
  anio: number;
  /** Mes de asignación (1-12), solo en Mensual. */
  mesAsignacion?: number;
  /** Semestre (1 o 2), solo en Semestral. */
  semestre?: 1 | 2;
}

/** Texto corto del periodo: «Mensual · 2026 · Noviembre», «Semestral · 2026 · 2.º semestre», «Anual · 2026». */
export function textoPeriodo(p: Periodicidad | null | undefined): string {
  if (!p) return '--';
  const partes = [NOMBRE_PERIODICIDAD[p.tipo], String(p.anio)];
  if (pideMes(p.tipo)) partes.push(p.mesAsignacion ? MESES[p.mesAsignacion - 1] : '--');
  if (pideSemestre(p.tipo)) partes.push(p.semestre ? SEMESTRES[p.semestre - 1] : '--');
  return partes.join(' · ');
}

/** Lo que el creador registra en el documento. */
export interface AsignacionDatos {
  cuentaBancaria: string;
  periodicidad: Periodicidad | null;
  /** Resumen por cuenta: un débito (el origen) y un crédito por destino. */
  movimientos: MovimientoTraslado[];
  /** Pares origen → destino con su importe. */
  asignaciones: AsignacionTraslado[];
  /** Código del Clasificador de Ingresos (PROPUESTA; obligatorio al verificar). */
  clasificadorIngreso?: string;
}

/** Una asignación aprobada: la pestaña Registros. */
export interface AsignacionRegistro {
  id: string;
  secuencia: string;
  estado: 'Activo' | 'Inactivo';
  cuentaBancaria: string;
  periodicidad: Periodicidad | null;
  movimientos: MovimientoTraslado[];
  moneda: MonedaSaldo;
  total: number;
  entidadSiglas: string;
  documentoId: string;
  numeroDocumento: string;
  fechaRegistro: string;
}

/** Un par por destino, todos desde el mismo origen. */
export function movimientosAsignacion(origen: string, asignaciones: AsignacionTraslado[]): MovimientoTraslado[] {
  const con = asignaciones.filter((a) => a.importe > 0);
  if (!origen || !con.length) return [];
  return [
    { idCorrelativo: origen, naturaleza: 'Débito', importe: redondear(con.reduce((t, a) => t + a.importe, 0)) },
    ...con.map((a): MovimientoTraslado => ({ idCorrelativo: a.destino, naturaleza: 'Crédito', importe: a.importe })),
  ];
}

/**
 * Reglas al verificar (y de nuevo al aprobar): las del traslado (cuenta, saldo, totales, origen ≠ destino) más una
 * sola cuenta de origen y la periodicidad completa (tipo, año y, según el tipo, mes o semestre).
 */
export function validarAsignacion(d: AsignacionDatos | null | undefined, libretas: LibretaSaldo[]): ErrorTraslado[] {
  // El tipo de traslado y el período AAAA-MM son del traslado: la asignación usa su periodicidad.
  const errores = validarTraslado(d, libretas).filter((e) => e.campo !== 'Tipo de traslado' && e.campo !== 'Período').map((e) =>
    e.campo === 'Cuentas de origen y destino'
      ? { ...e, motivo: 'Elija la cuenta de origen y al menos una de destino.', regla: 'La asignación tiene un origen y al menos un destino.' }
      : e,
  );
  if (!d) return errores;
  const origenes = d.movimientos.filter((m) => m.naturaleza === 'Débito').length;
  if (origenes > 1) {
    errores.push({ campo: 'Cuenta de origen', valor: String(origenes), motivo: 'Solo se admite una cuenta de origen.', regla: 'La asignación tiene una sola cuenta de origen.' });
  }
  if (!clasificadorIngresoPorCodigo(d.clasificadorIngreso)) {
    errores.push({ campo: 'Clasificador de ingresos', valor: d.clasificadorIngreso || '--', motivo: 'Seleccione el clasificador de ingresos.', regla: 'La asignación indica su clasificador de ingresos (propuesta).' });
  }
  const p = d.periodicidad;
  const completo = !!p && !!p.anio && (!pideMes(p.tipo) || !!p.mesAsignacion) && (!pideSemestre(p.tipo) || !!p.semestre);
  if (!completo) {
    errores.push({
      campo: 'Periodicidad',
      valor: textoPeriodo(p),
      motivo: 'Complete la periodicidad, el año y, según corresponda, el mes (Mensual) o el semestre (Semestral).',
      regla: 'La asignación indica su periodicidad y año; la Mensual, su mes, y la Semestral, su semestre.',
    });
  }
  return errores;
}

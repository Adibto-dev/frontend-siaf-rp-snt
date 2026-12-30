import { admiteEnLista, esCuentaSunatDe, esDelConcepto } from '../utils/clasificacion-cuentas.util';
import { conceptoPorId } from './catalogo-conceptos.data';
import { clasificadorIngresoPorCodigo } from './clasificador-ingresos.data';
import { cuentaPorNumero, redondear, type MonedaSaldo } from '../../saldos-iniciales/models/saldo-inicial.model';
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
export const ORDEN_PERIODICIDAD: TipoPeriodicidad[] = ['mensual', 'anual']; // Solo Mensual y Anual (2026-12-21); el tipo se conserva para documentos grabados.

export const NOMBRE_PERIODICIDAD: Record<TipoPeriodicidad, string> = {
  'anual-adelanto': 'Anual (adelanto)',
  anual: 'Anual',
  semestral: 'Período', // Antes «Semestral» (2026-12-21): pide el año y el semestre.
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

/** Año escrito a mano (2026-12-28): cuatro dígitos. */
export const anioValido = (anio: number | null | undefined): boolean => !!anio && anio >= 1000 && anio <= 9999;

/** Lo que el creador registra en el documento. */
/** Tipo de destino (propuesta 2026-12-21): Asignación (AF, crédito) o Deducción (DD, débito; lógica por definir). */
export type TipoDestino = 'AF' | 'DD';
export const NOMBRE_TIPO_DESTINO: Record<TipoDestino, string> = { AF: 'Asignación', DD: 'Deducción' };
/** Movimiento interno de cada tipo (Deducción: AF0002, definido el 2026-12-21). Naturaleza Crédito/Débito en los dos (2026-12-28). */
export const MOVIMIENTO_INTERNO_DESTINO: Record<TipoDestino, { codigo: string; denominacion: string; naturaleza: string; sigla: string }> = {
  AF: { codigo: 'AF0001', denominacion: 'ASIGNACIÓN FINANCIERA', naturaleza: 'CRÉDITO/DÉBITO', sigla: 'AF' },
  DD: { codigo: 'AF0002', denominacion: 'ASIGNACIÓN FINANCIERA - DEDUCCIÓN', naturaleza: 'CRÉDITO/DÉBITO', sigla: 'AF' },
};

export interface AsignacionDatos {
  cuentaBancaria: string;
  /** ID del concepto en el catálogo (2026-12-27): determina la fuente y la sub fuente, que limitan las cuentas de la lista (2026-12-28). */
  concepto?: string | null;
  /** Tipo de destino (propuesta 2026-12-21; los documentos antiguos no lo traen: Asignación). */
  tipoDestino?: TipoDestino | null;
  periodicidad: Periodicidad | null;
  /** Cuenta principal elegida: se guarda aparte para no perderla en un borrador sin destinos (2026-12-27). */
  origen?: string;
  /** Resumen por cuenta: un débito (el origen) y un crédito por destino. */
  movimientos: MovimientoTraslado[];
  /** Pares origen → destino con su importe. */
  asignaciones: AsignacionTraslado[];
  /** Códigos del Clasificador de Ingresos (PROPUESTA; sin importes; al menos uno al verificar). */
  clasificadoresIngreso?: string[];
}

/** Una asignación aprobada: la pestaña Registros. */
export interface AsignacionRegistro {
  id: string;
  tipoDestino?: TipoDestino | null;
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
  /** Fecha de asignación: cuándo el documento pasó por primera vez a Elaborado (2026-12-28). */
  fechaAsignacion?: string;
  /** Procesamiento simulado como en Traslado (propuesta 2026-12-18; el MFD de Asignación no lo define). */
  procesamiento?: 'Pendiente' | 'Registrado' | 'Procesado' | 'Rechazado';
  procesamientoEn?: string;
  procesamientoAutomatico?: boolean;
  fechaProcesamiento?: string | null;
  codigoError?: string | null;
  descripcionError?: string | null;
}

/**
 * Un par por destino, todos desde el mismo origen. Sin origen (formato de entidad o UE, 2026-12-15: el origen se
 * agrega en otro flujo), solo los créditos de los destinos.
 */
export function movimientosAsignacion(origen: string, asignaciones: AsignacionTraslado[], tipo: TipoDestino | null = 'AF'): MovimientoTraslado[] {
  const con = asignaciones.filter((a) => a.importe > 0);
  if (!con.length) return [];
  // Deducción (propuesta 2026-12-21): flujo inverso. La cuenta principal (Tesoro público) recibe el crédito y cada
  // cuenta de la lista entrega su importe (débito); el saldo de cada una se valida al verificar.
  if (tipo === 'DD') {
    return [
      ...(origen ? [{ idCorrelativo: origen, naturaleza: 'Crédito' as const, importe: redondear(con.reduce((t, a) => t + a.importe, 0)) }] : []),
      ...con.map((a): MovimientoTraslado => ({ idCorrelativo: a.destino, naturaleza: 'Débito', importe: a.importe })),
    ];
  }
  if (!origen) return con.map((a): MovimientoTraslado => ({ idCorrelativo: a.destino, naturaleza: 'Crédito', importe: a.importe }));
  return [
    { idCorrelativo: origen, naturaleza: 'Débito', importe: redondear(con.reduce((t, a) => t + a.importe, 0)) },
    ...con.map((a): MovimientoTraslado => ({ idCorrelativo: a.destino, naturaleza: 'Crédito', importe: a.importe })),
  ];
}

/**
 * Reglas al verificar (y de nuevo al aprobar): las del traslado (cuenta, saldo, totales, origen ≠ destino) más una
 * sola cuenta de origen y la periodicidad completa (tipo, año y, según el tipo, mes o semestre). `conceptoOpcional`: la
 * entidad usa sus cuentas SUNAT como origen (2026-12-30).
 */
export function validarAsignacion(d: AsignacionDatos | null | undefined, libretas: LibretaSaldo[], sinOrigen = false, conceptoOpcional = false): ErrorTraslado[] {
  if (sinOrigen) return [...validarDestinos(d, libretas), ...validarComunes(d, conceptoOpcional)];
  // El tipo de traslado y el período AAAA-MM son del traslado: la asignación usa su periodicidad.
  const errores = validarTraslado(d, libretas).filter((e) => e.campo !== 'Tipo de traslado' && e.campo !== 'Modalidad' && e.campo !== 'Período' && !e.regla.includes('ID correlativo hasta')).map((e) =>
    e.campo === 'Cuentas de origen y destino'
      ? { ...e, motivo: 'Elija la cuenta de origen y al menos una de destino.', regla: 'La asignación tiene un origen y al menos un destino.' }
      : e,
  );
  if (!d) return errores;
  const origenes = d.movimientos.filter((m) => m.naturaleza === 'Débito').length;
  if (d.tipoDestino !== 'DD' && origenes > 1) {
    errores.push({ campo: 'Cuenta de origen', valor: String(origenes), motivo: 'Solo se admite una cuenta de origen.', regla: 'La asignación tiene una sola cuenta de origen.' });
  }
  return [...errores, ...validarComunes(d, conceptoOpcional)];
}

/**
 * Al verificar la solicitud de una entidad que usa sus cuentas SUNAT (2026-12-30): el origen es una de ellas y los destinos,
 * sus cuentas con fuente de financiamiento. No se repite al validar ni al aprobar: el Validador DGTP puede cambiar el origen.
 */
export function erroresOrigenSunat(d: AsignacionDatos | null | undefined, entidadSunat: string): ErrorTraslado[] {
  if (!d || !entidadSunat) return [];
  const errores: ErrorTraslado[] = [];
  const origen = d.origen || d.movimientos.find((m) => m.naturaleza === 'Débito')?.idCorrelativo || '';
  if (!origen || !esCuentaSunatDe(origen, entidadSunat)) {
    errores.push({
      campo: 'Cuenta de origen', valor: origen || '--',
      motivo: origen ? 'No es una cuenta de la recaudación SUNAT de su entidad.' : 'Seleccione la cuenta de origen.',
      regla: 'El origen es una cuenta de la recaudación SUNAT de la entidad, sin fuente de financiamiento.',
    });
  }
  for (const m of d.movimientos.filter((x) => x.naturaleza === 'Crédito' && !admiteEnLista(x.idCorrelativo, '', entidadSunat))) {
    errores.push({
      campo: `Cuenta de registro ${m.idCorrelativo}`, valor: m.idCorrelativo,
      motivo: 'No es una cuenta de su entidad con fuente de financiamiento.',
      regla: 'Los destinos son cuentas de la misma entidad con fuente de financiamiento.',
    });
  }
  return errores;
}

/**
 * Formato de entidad o UE (2026-12-15): solo destinos, sin origen ni control de saldo. Cuenta bancaria (la de la
 * moneda), al menos un destino con importe mayor que cero, destinos de esa cuenta y sin repetir.
 */
function validarDestinos(d: AsignacionDatos | null | undefined, libretas: LibretaSaldo[]): ErrorTraslado[] {
  if (!d?.cuentaBancaria) {
    return [{ campo: 'Moneda', valor: '--', motivo: 'Seleccione la moneda.', regla: 'La asignación indica su moneda.' }];
  }
  const errores: ErrorTraslado[] = [];
  const creditos = d.movimientos.filter((m) => m.naturaleza === 'Crédito');
  if (!creditos.length) {
    errores.push({ campo: 'Cuentas de destino', valor: '--', motivo: 'Agregue al menos una cuenta de destino con su importe.', regla: 'La asignación tiene al menos un destino con importe.' });
  }
  const ids = new Set(libretas.map((l) => l.idCorrelativo));
  const vistos = new Set<string>();
  for (const m of creditos) {
    if (libretas.length && !ids.has(m.idCorrelativo)) {
      errores.push({ campo: `Cuenta de registro ${m.idCorrelativo}`, valor: m.idCorrelativo, motivo: 'No pertenece a la cuenta bancaria.', regla: 'Las cuentas de registro pertenecen a la cuenta bancaria.' });
    }
    if (vistos.has(m.idCorrelativo)) {
      errores.push({ campo: `Cuenta de registro ${m.idCorrelativo}`, valor: m.idCorrelativo, motivo: 'La cuenta de destino está repetida.', regla: 'Cada cuenta de destino va una sola vez.' });
    }
    vistos.add(m.idCorrelativo);
  }
  return errores;
}

/** Monedas que admite la asignación. De momento solo soles (2026-12-30); para volver a dólares, agregar 'USD'. */
export const MONEDAS_ASIGNACION: readonly string[] = ['PEN'];

/** Reglas de todo formato: clasificador de ingresos y periodicidad completa. */
function validarComunes(d: AsignacionDatos | null | undefined, conceptoOpcional = false): ErrorTraslado[] {
  if (!d) return [];
  const errores: ErrorTraslado[] = [];
  if (!d.tipoDestino) {
    errores.push({ campo: 'Tipo de destino', valor: '--', motivo: 'Seleccione el tipo de destino.', regla: 'La asignación indica su tipo de destino: Asignación o Deducción (propuesta).' });
  }
  const moneda = cuentaPorNumero(d.cuentaBancaria)?.moneda;
  if (moneda && !MONEDAS_ASIGNACION.includes(moneda)) {
    errores.push({ campo: 'Cuenta bancaria', valor: moneda, motivo: 'De momento solo se admiten cuentas bancarias en soles.', regla: 'La asignación usa una cuenta bancaria en soles (de momento).' });
  }
  const concepto = conceptoPorId(d.concepto);
  if (!concepto && !(conceptoOpcional && !d.concepto)) {
    errores.push({ campo: 'Concepto financiero', valor: d.concepto || '--', motivo: 'Seleccione el concepto financiero.', regla: 'La asignación indica un concepto financiero del catálogo (propuesta).' });
  }
  if (concepto) {
    // La lista son los destinos (crédito) o, en Deducción, los orígenes (débito); la cuenta principal no se limita.
    const naturaleza = d.tipoDestino === 'DD' ? 'Débito' : 'Crédito';
    for (const m of d.movimientos.filter((x) => x.naturaleza === naturaleza && !esDelConcepto(x.idCorrelativo, d.concepto))) {
      errores.push({
        campo: `Cuenta de registro ${m.idCorrelativo}`,
        valor: m.idCorrelativo,
        motivo: `No es del concepto financiero «${concepto.codigo} - ${concepto.nombre}».`,
        regla: `Las cuentas de ${d.tipoDestino === 'DD' ? 'origen' : 'destino'} son del concepto financiero elegido.`,
      });
    }
  }
  if (!(d.clasificadoresIngreso ?? []).some((c) => clasificadorIngresoPorCodigo(c))) {
    errores.push({ campo: 'Clasificador de ingresos', valor: '--', motivo: 'Seleccione al menos un clasificador de ingresos.', regla: 'La asignación indica uno o más clasificadores de ingresos (propuesta).' });
  }
  const p = d.periodicidad;
  const completo = !!p && anioValido(p.anio) && (!pideMes(p.tipo) || !!p.mesAsignacion) && (!pideSemestre(p.tipo) || !!p.semestre);
  if (!completo) {
    errores.push({
      campo: 'Período',
      valor: textoPeriodo(p),
      motivo: 'Indique el año (4 dígitos) y el mes.',
      regla: 'La asignación indica su período: año y mes.',
    });
  }
  return errores;
}

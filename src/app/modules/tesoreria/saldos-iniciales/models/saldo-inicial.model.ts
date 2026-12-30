import { BENEFICIARIOS_RECAUDACION } from '../../asignacion-financiera/utils/beneficiarios-recaudacion.data';
import { beneficiarioRecaudacion, cuentaPoblado, nombreCuentaRegistro, numerarCuentasRegistro } from '../../asignacion-financiera/utils/clasificacion-cuentas.util';
import { CUENTAS_POBLADO, CuentaPoblado } from '../../asignacion-financiera/utils/cuentas-poblado.data';

/**
 * Proceso «Registro de saldos iniciales en libro bancos y libretas de cuentas de registro» (Figma 2.10.6.1.3).
 *
 * Un documento RSIN elige UNA entidad financiera y registra uno o varios saldos iniciales en libro bancos: cada saldo
 * es una cuenta bancaria de esa entidad con los importes de sus cuentas de registro (libretas). El importe en moneda
 * de la cuenta es la suma de las libretas; el nacional, esa suma por el tipo de cambio de la fecha de operación.
 * Al aprobarse, cada saldo recibe su secuencia y pasa a los registros.
 *
 * Los catálogos (entidades, cuentas bancarias, cuentas de registro y tipo de cambio) son datos sintéticos del taller.
 */

export type MonedaSaldo = 'PEN' | 'USD';

/** Código del documento en el catálogo de documentos. */
export const CODIGO_DOCUMENTO = 'RSIN';
export const NOMBRE_DOCUMENTO = 'Registro de saldos iniciales';

/** Movimiento de cada registro según su origen: RSIN, registro automático (RASA) o ajuste. */
export const MOVIMIENTO_SALDO_INICIAL = 'SI0001 - Saldo Inicial';
export const MOVIMIENTO_APERTURA = 'SIA001 - Saldo de Apertura';

/** Datos fijos de la cabecera y de «Tipo de operación del saldo». */
export const ENTE_RECTOR = 'Dirección General del Tesoro Público';
export const TIPO_OPERACION = '1 - Saldos iniciales';
export const PERIODO = '2026';
export const TIPO_COTIZACION = '01 - Compra / Venta';

export const MOVIMIENTO_INTERNO = { codigo: 'SI0001', denominacion: 'SALDO INICIAL', naturaleza: 'Crédito', sigla: 'SI' };

/** Documento automático: lo crea y procesa el sistema (estados Registrado y Procesado), sin intervención de usuarios. */
export const CODIGO_AUTOMATICO = 'RASA';
export const NOMBRE_AUTOMATICO = 'Registro automático de saldos de apertura';
export const TIPO_OPERACION_APERTURA = '3 - Saldo de apertura';
export const MOVIMIENTO_INTERNO_APERTURA = { codigo: 'SIA001', denominacion: 'SALDO DE APERTURA', naturaleza: 'Crédito', sigla: 'SIA' };

/**
 * Ajuste de saldo inicial: un RSIN con tipo de operación 2. Se autoriza en otro módulo (el flujo llega después) y
 * ajusta UNA cuenta bancaria ya registrada: suma (Crédito) o resta (Débito) al saldo de referencia.
 */
export const TIPO_OPERACION_AJUSTE = '2 - Ajuste de saldo inicial';
export const MOVIMIENTO_INTERNO_AJUSTE = { codigo: 'ASC002', denominacion: 'AJUSTE DEL SALDO INICIAL', naturaleza: 'Crédito / Débito', sigla: 'ASC' };
export const MOVIMIENTO_AJUSTE = 'ASC002 - Ajuste del Saldo Inicial';

export type NaturalezaAjuste = 'Crédito' | 'Débito';

/** Datos del ajuste dentro de un saldo: el registro que ajusta y su saldo antes del ajuste. */
export interface AjusteSaldo {
  naturaleza: NaturalezaAjuste;
  /** Secuencia del saldo inicial que se ajusta. */
  secuenciaReferencia: string;
  /** Importe en moneda de la cuenta del saldo de referencia. */
  saldoInicial: number;
  /** Importes de las libretas del saldo de referencia. */
  libretasIniciales: ImporteLibreta[];
}

/** Saldo después del ajuste: el crédito suma y el débito resta. */
export function saldoActualizado(inicial: number, importe: number, naturaleza: NaturalezaAjuste): number {
  return redondear(naturaleza === 'Crédito' ? inicial + importe : inicial - importe);
}

export interface EntidadFinanciera {
  codigo: string;
  tipo: string;
  denominacion: string;
  sigla: string;
}

export interface CuentaBancaria {
  numero: string;
  denominacion: string;
  moneda: MonedaSaldo;
  entidadCodigo: string;
}

export interface CuentaRegistro {
  idCorrelativo: string;
  numero: string;
  descripcion: string;
  cuentaBancaria: string;
}

/** Entidades financieras de la demo: el BCRP y el Banco de la Nación (poblado v1.4, hoja BANCO NACION). */
export const ENTIDADES_FINANCIERAS: EntidadFinanciera[] = [
  { codigo: '0001', tipo: 'BANCO', denominacion: 'Banco Central de Reserva del Perú', sigla: 'BCRP' },
  // Poblado base (2026-12-28): el código del Banco de la Nación es provisional (duda 11).
  { codigo: '0002', tipo: 'BANCO', denominacion: 'Banco de la Nación', sigla: 'BN' },
];

/** Cuenta bancaria en soles: la CUT, con todas las cuentas de registro del poblado y el saldo inicial aprobado. */
export const CUENTA_SOLES = '11040103570200000000';
/** Cuenta bancaria en dólares del BCRP, con un saldo inicial de ejemplo de 2026. */
export const CUENTA_DOLARES = '12073303572000000003';
/** Cuentas del Banco de la Nación (poblado v1.4, hoja BANCO NACION), tal como vienen en el Excel (duda 11: formato). */
export const CUENTA_BN_SOLES = '00-000-299294';
export const CUENTA_BN_DOLARES = '6000020328';

/** Cuentas bancarias de la demo: una en soles y otra en dólares, del BCRP y del Banco de la Nación. */
export const CUENTAS_BANCARIAS: CuentaBancaria[] = [
  { numero: CUENTA_SOLES, denominacion: 'MEF - DGTP - CUT', moneda: 'PEN', entidadCodigo: '0001' },
  { numero: CUENTA_DOLARES, denominacion: 'MEF - DGTP', moneda: 'USD', entidadCodigo: '0001' },
  // Banco de la Nación (poblado v1.4): no se mezcla con el BCRP. Sus cuentas de registro de la DGTP son origen en la asignación.
  { numero: CUENTA_BN_SOLES, denominacion: 'MEF - DGTP CUENTA PRINCIPAL', moneda: 'PEN', entidadCodigo: '0002' },
  { numero: CUENTA_BN_DOLARES, denominacion: 'MEF - DGTP - PAGO DE OBLIGACIONES DEL TESORO PUBLICO D.S. 103-91-EF', moneda: 'USD', entidadCodigo: '0002' },
];

/** Cuenta bancaria con las cuentas de registros de demostración (la de soles). */
export const CUENTA_DEMOSTRACION = CUENTA_SOLES;

/**
 * Cuentas de registro de la muestra del poblado (hoja DATA) y las sintéticas (`cuentas-poblado.data.ts`), cada una en
 * su cuenta bancaria: soles (CUT) o dólares.
 */
const BANCARIA_DE: Record<CuentaPoblado['banco'], string> = { S: CUENTA_SOLES, D: CUENTA_DOLARES, NS: CUENTA_BN_SOLES, ND: CUENTA_BN_DOLARES };

function cuentasDelPoblado(): Omit<CuentaRegistro, 'numero'>[] {
  return CUENTAS_POBLADO.map((c) => ({ idCorrelativo: c.id, descripcion: nombreCuentaRegistro(c.id), cuentaBancaria: BANCARIA_DE[c.banco] }));
}

/**
 * Cuentas de registro con su número (`numerarCuentasRegistro`), ordenadas por número dentro de cada cuenta bancaria:
 * así se listan agrupadas por ámbito institucional, entidad, fuente y subfuente, acreedor, convenio y secuencial.
 */
export const CUENTAS_REGISTRO: CuentaRegistro[] = distinguirDescripciones(numerarCuentasRegistro(
  cuentasDelPoblado().concat(cuentasDeRecaudacion()),
)).sort((a, b) =>
  CUENTAS_BANCARIAS.findIndex((c) => c.numero === a.cuentaBancaria) - CUENTAS_BANCARIAS.findIndex((c) => c.numero === b.cuentaBancaria)
  || a.numero.localeCompare(b.numero));

/**
 * Si dos cuentas quedan con la misma descripción (mismo recurso y entidad), cada una suma su unidad ejecutora o, si
 * también la comparten, su secuencial: «… – UE 002» o «… – UE 002-02».
 */
function distinguirDescripciones(cuentas: CuentaRegistro[]): CuentaRegistro[] {
  const veces = new Map<string, number>();
  cuentas.forEach((c) => veces.set(c.descripcion, (veces.get(c.descripcion) ?? 0) + 1));
  const conUe = cuentas.map((c) => (veces.get(c.descripcion)! > 1 ? `${c.descripcion} – UE ${c.numero.split(' ')[2]}` : c.descripcion));
  const vecesUe = new Map<string, number>();
  conUe.forEach((d) => vecesUe.set(d, (vecesUe.get(d) ?? 0) + 1));
  return cuentas.map((c, i) => ({ ...c, descripcion: vecesUe.get(conUe[i])! > 1 ? `${conUe[i]}-${c.numero.slice(-2)}` : conUe[i] }));
}

/**
 * IDs de las cuentas que usan los documentos semilla (traslados, asignaciones y ajustes de `mock-db`): reciben el
 * reparto del saldo inicial. Se repiten aquí para no importar `mock-db` (dependencia circular).
 */
export const IDS_SEMILLA = new Set([
  '0000004344', '0000018204', '0000007996', '0000017715', '0000017729', '0000017725', '0000004026', '0000000317', '0000000311',
  '0000090216', '0000090264', '0000090252', '0000090233', '0000090245',
]);

/**
 * Cuentas de demostración: el resto de la muestra del poblado en soles (las que no usan los documentos semilla). Tienen
 * un importe propio en el saldo inicial, para que haya orígenes con saldo en Traslados y Asignación.
 */
export function esCuentaDeDemostracion(idCorrelativo: string): boolean {
  const c = cuentaPoblado(idCorrelativo);
  return !!c && c.banco === 'S' && !IDS_SEMILLA.has(idCorrelativo);
}

/** Cuentas de los beneficiarios de la recaudación (poblado del usuario, ID 1 a 81). Solo se usan en el traslado. */
export function esCuentaDeRecaudacion(idCorrelativo: string): boolean {
  return !!beneficiarioRecaudacion(idCorrelativo);
}

/**
 * Las 80 cuentas del poblado de beneficiarios de la recaudación, con sus ID exactos, en la cuenta bancaria en soles
 * («MEF - DGTP - CUT»). La descripción de la cuenta es el ente beneficiario.
 */
function cuentasDeRecaudacion(): Omit<CuentaRegistro, 'numero'>[] {
  return BENEFICIARIOS_RECAUDACION.map((b) => ({
    idCorrelativo: String(b.id).padStart(10, '0'),
    descripcion: b.ente,
    cuentaBancaria: CUENTA_SOLES,
  }));
}

export function entidadPorCodigo(codigo: string | null | undefined): EntidadFinanciera | undefined {
  return ENTIDADES_FINANCIERAS.find((e) => e.codigo === codigo);
}

export function cuentaPorNumero(numero: string | null | undefined): CuentaBancaria | undefined {
  return CUENTAS_BANCARIAS.find((c) => c.numero === numero);
}

export function cuentasRegistroDe(numeroCuenta: string): CuentaRegistro[] {
  return CUENTAS_REGISTRO.filter((c) => c.cuentaBancaria === numeroCuenta);
}

/** Cotizaciones de compra del mercado simulado: el tipo de cambio se mueve dentro de este rango según la fecha. */
const COTIZACIONES = [3.41, 3.39, 3.45, 3.42, 3.4, 3.44, 3.43];

/**
 * Tipo de cambio de compra para una fecha (yyyy-mm-dd): 1 para soles; para dólares, un valor entre 3.39 y 3.45 que
 * cambia con la fecha y es siempre el mismo para el mismo día.
 */
export function tipoCambio(moneda: MonedaSaldo, fecha: string): number {
  if (moneda === 'PEN' || !fecha) return 1;
  const dia = Math.floor(new Date(`${fecha}T00:00:00Z`).getTime() / 86_400_000);
  return COTIZACIONES[((dia % COTIZACIONES.length) + COTIZACIONES.length) % COTIZACIONES.length];
}

/** Tipo de cambio en dólares de un documento: el de su fecha local; sin fecha (aún no se graba), el de hoy. */
export function tipoCambioDeDocumento(iso: string | null | undefined): number {
  const f = iso ? new Date(iso) : new Date();
  const dos = (n: number) => String(n).padStart(2, '0');
  return tipoCambio('USD', `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`);
}

/** Redondeo a céntimos (evita 0.1 + 0.2). */
export const redondear = (valor: number): number => Math.round(valor * 100) / 100;

/** 100000 → «100,000.00». */
export function formatoImporte(valor: number | null | undefined): string {
  return (valor ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Importe que sale (−) o entra (+) de una cuenta, para leerlo entre su saldo y su saldo final: «− S/ 2,000.00». Sin
 * signo cuando es cero o no hubo movimiento (`signo` 0). Solo para las tarjetas: en tablas y Excel va sin signo.
 */
export function importeConSigno(simbolo: string, valor: number, signo: -1 | 0 | 1): string {
  const texto = `${simbolo} ${formatoImporte(valor)}`;
  return !signo || !valor ? texto : `${signo < 0 ? '−' : '+'} ${texto}`;
}

/** yyyy-mm-dd → dd/mm/aaaa. */
export const formatoFecha = (iso: string): string => (iso ? iso.split('-').reverse().join('/') : '');

/** Importe de una libreta dentro de un saldo. */
export interface ImporteLibreta {
  idCorrelativo: string;
  importe: number;
  /** Solo en un ajuste: cada libreta suma (crédito) o resta (débito). */
  naturaleza?: NaturalezaAjuste;
}

/** Un saldo inicial en libro bancos: una cuenta bancaria con los importes de sus libretas. */
export interface SaldoInicial {
  /** Id local del saldo dentro del documento. */
  id: string;
  fechaOperacion: string;
  cuentaBancaria: string;
  moneda: MonedaSaldo;
  tipoCambio: number;
  libretas: ImporteLibreta[];
  importeCuenta: number;
  importeNacional: number;
  /** La asigna el sistema al aprobar el documento. */
  secuencia?: string | null;
  /** Nombre del documento de sustento del saldo (opcional; el taller guarda solo el nombre). */
  sustento?: string | null;
  /** Id del archivo del sustento guardado (el taller lo guarda en el navegador: `mock/archivos-demo.ts`). */
  sustentoId?: string | null;
  /** Solo en un ajuste de saldo inicial (tipo de operación 2). */
  ajuste?: AjusteSaldo;
}

/** Lo que el creador registra en el documento. */
export interface SaldosInicialesDatos {
  entidadFinanciera: string;
  saldos: SaldoInicial[];
}

/** El saldo registrado que se ajusta. */
export interface SaldoReferencia {
  secuencia?: string | null;
  importeCuenta: number;
  libretas: ImporteLibreta[];
}

/** Importe y naturaleza escritos en una libreta del ajuste. */
export interface MovimientoAjuste {
  importe: number;
  naturaleza: NaturalezaAjuste;
}

/** Libreta con su importe firmado: el débito resta. */
export const importeFirmado = (l: { importe: number; naturaleza?: NaturalezaAjuste }): number => (l.naturaleza === 'Débito' ? -l.importe : l.importe);

/**
 * Arma un ajuste de saldo inicial: cada libreta tiene su naturaleza; el ajuste guarda el resultado neto (importe
 * positivo y naturaleza Crédito si suma, Débito si resta).
 */
export function calcularAjuste(id: string, fechaOperacion: string, numeroCuenta: string, movimientos: Record<string, MovimientoAjuste>, referencia: SaldoReferencia): SaldoInicial {
  const moneda = cuentaPorNumero(numeroCuenta)?.moneda ?? 'PEN';
  const cambio = tipoCambio(moneda, fechaOperacion);
  const libretas: ImporteLibreta[] = cuentasRegistroDe(numeroCuenta)
    .map((c) => ({ idCorrelativo: c.idCorrelativo, importe: redondear(movimientos[c.idCorrelativo]?.importe ?? 0), naturaleza: movimientos[c.idCorrelativo]?.naturaleza ?? 'Crédito' }))
    .filter((l) => l.importe > 0);
  const neto = redondear(libretas.reduce((total, l) => total + importeFirmado(l), 0));
  const importeCuenta = Math.abs(neto);
  // RN-1031: cada libreta se convierte y redondea; el nacional es la suma de esos importes (aquí, firmados).
  const nacionalNeto = redondear(libretas.reduce((total, l) => total + importeFirmado({ ...l, importe: redondear(l.importe * cambio) }), 0));
  return {
    id,
    fechaOperacion,
    cuentaBancaria: numeroCuenta,
    moneda,
    tipoCambio: cambio,
    libretas,
    importeCuenta,
    importeNacional: Math.abs(nacionalNeto),
    ajuste: {
      naturaleza: neto < 0 ? 'Débito' : 'Crédito',
      secuenciaReferencia: referencia.secuencia ?? '',
      saldoInicial: redondear(referencia.importeCuenta),
      libretasIniciales: referencia.libretas.map((l) => ({ idCorrelativo: l.idCorrelativo, importe: l.importe })),
    },
  };
}

/** Un saldo aprobado: la pestaña Registros. */
export interface SaldoInicialRegistro extends SaldoInicial {
  registroId: string;
  estado: 'Activo' | 'Inactivo';
  /** Código y nombre del movimiento en libro bancos (p. ej. «SIA001 - Saldo de Apertura»). */
  movimiento: string;
  entidadFinanciera: string;
  entidadSiglas: string;
  documentoId: string;
  numeroDocumento: string;
  fechaRegistro: string;
  /** Viene de un registro automático de saldos de apertura (RASA). */
  automatico?: boolean;
}

/** Arma un saldo a partir de lo ingresado: suma las libretas y calcula el nacional con el tipo de cambio. */
export function calcularSaldo(id: string, fechaOperacion: string, numeroCuenta: string, importes: Record<string, number>): SaldoInicial {
  const cuenta = cuentaPorNumero(numeroCuenta);
  const moneda = cuenta?.moneda ?? 'PEN';
  const cambio = tipoCambio(moneda, fechaOperacion);
  const libretas = cuentasRegistroDe(numeroCuenta)
    .map((c) => ({ idCorrelativo: c.idCorrelativo, importe: redondear(importes[c.idCorrelativo] ?? 0) }))
    .filter((l) => l.importe > 0);
  const importeCuenta = redondear(libretas.reduce((total, l) => total + l.importe, 0));
  return {
    id,
    fechaOperacion,
    cuentaBancaria: numeroCuenta,
    moneda,
    tipoCambio: cambio,
    libretas,
    importeCuenta,
    // RN-1031: suma de las libretas convertidas y redondeadas una por una (sin convertir el total aparte).
    importeNacional: redondear(libretas.reduce((total, l) => total + redondear(l.importe * cambio), 0)),
  };
}

/** Saldo inicial (o de apertura) activo de una cuenta: el que se ajusta. No incluye ajustes. */
export function saldoOrigen(registros: SaldoInicialRegistro[], cuenta: string): SaldoInicialRegistro | undefined {
  return registros.find((r) => r.estado === 'Activo' && !r.ajuste && r.cuentaBancaria === cuenta);
}

/**
 * Saldo vigente de una cuenta (RN-1039): el saldo de origen más los créditos y menos los débitos de los ajustes ya
 * aprobados, por libreta. Conserva la secuencia del saldo de origen (Secuencia de Referencia).
 */
export function saldoVigente(registros: SaldoInicialRegistro[], cuenta: string): SaldoReferencia | null {
  const origen = saldoOrigen(registros, cuenta);
  if (!origen) return null;
  const libretas = new Map(origen.libretas.map((l) => [l.idCorrelativo, l.importe]));
  for (const r of registros) {
    if (r.estado !== 'Activo' || !r.ajuste || r.cuentaBancaria !== cuenta) continue;
    for (const l of r.libretas) libretas.set(l.idCorrelativo, redondear((libretas.get(l.idCorrelativo) ?? 0) + importeFirmado(l)));
  }
  const lista = [...libretas].map(([idCorrelativo, importe]) => ({ idCorrelativo, importe }));
  return { secuencia: origen.secuencia, importeCuenta: redondear(lista.reduce((t, l) => t + l.importe, 0)), libretas: lista };
}

/**
 * RN-1029 / RN-1039: con el ajuste aplicado, ninguna libreta ni la cuenta pueden quedar con saldo negativo.
 * Devuelve un mensaje por cada una afectada (saldo vigente e importe del débito), o una lista vacía.
 */
export function erroresSaldoSuficiente(ajuste: SaldoInicial, vigente: SaldoReferencia): string[] {
  const errores: string[] = [];
  for (const l of ajuste.libretas) {
    const actual = vigente.libretas.find((x) => x.idCorrelativo === l.idCorrelativo)?.importe ?? 0;
    if (l.naturaleza === 'Débito' && redondear(actual - l.importe) < 0) {
      errores.push(`La cuenta de registro ${l.idCorrelativo} tiene un saldo vigente de ${formatoImporte(actual)} y el débito es de ${formatoImporte(l.importe)}.`);
    }
  }
  const neto = ajuste.ajuste?.naturaleza === 'Débito' ? -ajuste.importeCuenta : ajuste.importeCuenta;
  if (redondear(vigente.importeCuenta + neto) < 0) {
    errores.push(`La cuenta bancaria ${ajuste.cuentaBancaria} tiene un saldo vigente de ${formatoImporte(vigente.importeCuenta)} y el ajuste es de ${formatoImporte(ajuste.importeCuenta)}.`);
  }
  return errores;
}

/**
 * Saldo de cada cuenta de registro antes de aplicar un documento ya aprobado (traslado o asignación). Al aprobarse,
 * el backend mueve el saldo; al consultar el documento, validar contra el saldo actual restaría el débito dos veces.
 * Saldo previo = saldo actual + débitos del documento − créditos del documento.
 */
export function conSaldoPrevio<T extends { idCorrelativo: string; saldoDisponible: number }>(
  libretas: readonly T[],
  movimientos: readonly { idCorrelativo: string; naturaleza: string; importe: number }[],
): T[] {
  const ajuste = new Map<string, number>();
  for (const m of movimientos) {
    const signo = m.naturaleza === 'Débito' ? 1 : -1;
    ajuste.set(m.idCorrelativo, (ajuste.get(m.idCorrelativo) ?? 0) + signo * m.importe);
  }
  return libretas.map((l) => (ajuste.has(l.idCorrelativo) ? { ...l, saldoDisponible: redondear(l.saldoDisponible + (ajuste.get(l.idCorrelativo) ?? 0)) } : l));
}

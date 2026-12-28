import type { Naturaleza, TipoMovimiento } from '../models/traslado.model';

/** Reporte consolidado de traslados entre cuentas de registro (opción 03): cálculo, sin pantalla ni formato. */
export type TipoConsolidacion = 'acumulada' | 'diaria' | 'mensual';

/** Una línea de un traslado procesado: una cuenta que sale (débito) o que entra (crédito). */
export interface LineaTraslado {
  documentoId: string;
  numero: string;
  tipoMovimiento: TipoMovimiento;
  cuentaBancaria: string;
  /** Fecha de acreditación (aaaa-mm-dd). */
  fecha: string;
  /** Orden de registro dentro del día. */
  orden: string;
  /** Secuencia en libreta del registro del traslado. */
  secuencia: string;
  cuentaId: string;
  naturaleza: Naturaleza;
  importe: number;
  saldoAnterior: number;
}

/** Una fila del reporte. Los importes van en céntimos para no arrastrar errores de redondeo. */
export interface GrupoReporte {
  clave: string;
  cuentaId: string;
  /** '' en Acumulada, aaaa-mm-dd en Diaria y aaaa-mm en Mensual. */
  periodo: string;
  creditos: number;
  debitos: number;
  saldoFinal: number;
  documentos: string[];
}

export interface TotalesReporte {
  creditos: number;
  debitos: number;
  saldoFinal: number;
}

export const aCentimos = (importe: number): number => Math.round(importe * 100);

const firmado = (l: LineaTraslado): number => (l.naturaleza === 'Crédito' ? aCentimos(l.importe) : -aCentimos(l.importe));
export const saldoFinalDe = (l: LineaTraslado): number => aCentimos(l.saldoAnterior) + firmado(l);

const comparar = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Agrupa las líneas por cuenta y, según el tipo, por día o por mes. Créditos y débitos se suman; el saldo final es el
 * del último movimiento del grupo (por fecha y, dentro del día, por orden de registro). `ordenCuenta` da el texto con
 * que se ordenan las cuentas (su número).
 */
export function consolidar(lineas: LineaTraslado[], tipo: TipoConsolidacion, ordenCuenta: (id: string) => string = (id) => id): GrupoReporte[] {
  const grupos = new Map<string, GrupoReporte>();
  for (const l of [...lineas].sort((a, b) => comparar(a.fecha, b.fecha) || comparar(a.orden, b.orden))) {
    const periodo = tipo === 'diaria' ? l.fecha : tipo === 'mensual' ? l.fecha.slice(0, 7) : '';
    const clave = `${l.cuentaId}|${periodo}`;
    const g = grupos.get(clave) ?? { clave, cuentaId: l.cuentaId, periodo, creditos: 0, debitos: 0, saldoFinal: 0, documentos: [] };
    if (l.naturaleza === 'Crédito') g.creditos += aCentimos(l.importe);
    else g.debitos += aCentimos(l.importe);
    g.saldoFinal = saldoFinalDe(l);
    if (!g.documentos.includes(l.documentoId)) g.documentos.push(l.documentoId);
    grupos.set(clave, g);
  }
  return [...grupos.values()].sort((a, b) => comparar(ordenCuenta(a.cuentaId), ordenCuenta(b.cuentaId)) || comparar(a.cuentaId, b.cuentaId) || comparar(a.periodo, b.periodo));
}

/** Total de las filas: el saldo final suma una sola vez por cuenta, con su último día o mes. */
export function totalizar(grupos: GrupoReporte[]): TotalesReporte {
  const ultimo = new Map<string, GrupoReporte>();
  for (const g of grupos) {
    const previo = ultimo.get(g.cuentaId);
    if (!previo || g.periodo >= previo.periodo) ultimo.set(g.cuentaId, g);
  }
  const suma = (lista: GrupoReporte[], campo: 'creditos' | 'debitos' | 'saldoFinal') => lista.reduce((s, g) => s + g[campo], 0);
  return { creditos: suma(grupos, 'creditos'), debitos: suma(grupos, 'debitos'), saldoFinal: suma([...ultimo.values()], 'saldoFinal') };
}

/**
 * Ordenamiento de tablas por columna: una columna a la vez, con el ciclo ascendente → descendente → sin orden.
 * Lo usan `th[siafOrdenable]` (cabecera) y las tablas del kit; el orden se aplica antes de paginar.
 */
export type DireccionOrden = 'asc' | 'desc';

export interface OrdenTabla {
  /** Clave de la columna ordenada. */
  clave: string;
  direccion: DireccionOrden;
}

/** Siguiente estado al pulsar la cabecera `clave`: otra columna empieza en ascendente. */
export function siguienteOrden(actual: OrdenTabla | null, clave: string): OrdenTabla | null {
  if (!actual || actual.clave !== clave) return { clave, direccion: 'asc' };
  return actual.direccion === 'asc' ? { clave, direccion: 'desc' } : null;
}

const FECHA = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/;
const NUMERO = /^-?[\d,]+(\.\d+)?$/;

/** Valor comparable: números (también «1,250.00»), fechas «dd/mm/aaaa [hh:mm[:ss]]» y texto. */
function comparable(valor: unknown): number | string | null {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor === 'number') return valor;
  if (valor instanceof Date) return valor.getTime();
  if (typeof valor === 'boolean') return valor ? 1 : 0;
  const texto = String(valor).trim();
  const fecha = FECHA.exec(texto);
  if (fecha) {
    const [, d, m, a, h = '0', mi = '0', s = '0'] = fecha;
    return new Date(+a, +m - 1, +d, +h, +mi, +s).getTime();
  }
  if (NUMERO.test(texto)) return Number(texto.replace(/,/g, ''));
  return texto;
}

const colator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

/** Compara dos valores de celda; los vacíos van siempre al final. */
export function compararValores(a: unknown, b: unknown): number {
  const x = comparable(a);
  const y = comparable(b);
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
  if (typeof x === 'number' && typeof y === 'number') return x - y;
  return colator.compare(String(x), String(y));
}

/**
 * Devuelve las filas ordenadas (copia estable); sin orden, las mismas filas.
 * @param valor Lee la celda de la columna; por defecto `fila[clave]`.
 */
export function ordenarFilas<T>(filas: readonly T[], orden: OrdenTabla | null, valor?: (fila: T, clave: string) => unknown): T[] {
  if (!orden) return filas as T[];
  const leer = valor ?? ((fila: T, clave: string) => (fila as Record<string, unknown>)[clave]);
  const signo = orden.direccion === 'asc' ? 1 : -1;
  return filas
    .map((fila, i) => ({ fila, i }))
    .sort((a, b) => {
      const va = leer(a.fila, orden.clave);
      const vb = leer(b.fila, orden.clave);
      const vacioA = comparable(va) === null;
      const vacioB = comparable(vb) === null;
      // Los vacíos quedan al final en los dos sentidos.
      if (vacioA || vacioB) return vacioA === vacioB ? a.i - b.i : vacioA ? 1 : -1;
      return compararValores(va, vb) * signo || a.i - b.i;
    })
    .map(({ fila }) => fila);
}

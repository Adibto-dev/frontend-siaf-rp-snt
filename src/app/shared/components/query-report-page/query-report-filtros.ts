import type { ReportTableColumn, ReportTableRow } from '../../ui/report-table/report-table.component';
import type { TextFieldOption } from '../../ui/text-field/text-field.component';

/** Operadores de una condición: los de texto y los de importes. */
export type OperadorCondicion = 'contiene' | 'no-contiene' | 'igual' | 'empieza' | 'mayor' | 'menor' | 'entre';

export interface CondicionFiltro {
  campo: string;
  operador: OperadorCondicion | '';
  valor: string;
  /** Solo con `entre`. */
  valorHasta?: string;
}

export type TipoResultado = 'agrupado' | 'agregado';

/** Lo que aplica el panel «Filtros avanzados». */
export interface FiltroAvanzado {
  condiciones: CondicionFiltro[];
  tipo: TipoResultado;
  /** Campos de agrupación, en orden (nivel 1, 2, 3). */
  niveles: string[];
}

export const FILTRO_AVANZADO_VACIO: FiltroAvanzado = { condiciones: [], tipo: 'agrupado', niveles: [] };

/** Máximo de niveles de agrupación. */
export const MAX_NIVELES = 3;

/** Etiqueta de cada operador («contiene», «mayor que»…). */
export const OPERADOR_TEXTO: Record<string, string> = {
  contiene: 'contiene', 'no-contiene': 'no contiene', igual: 'es igual a', empieza: 'empieza con', mayor: 'mayor que', menor: 'menor que', entre: 'entre',
};

const OPERADORES_TEXTO: TextFieldOption[] = [
  { value: 'contiene', label: 'Contiene' },
  { value: 'no-contiene', label: 'No contiene' },
  { value: 'igual', label: 'Es igual a' },
  { value: 'empieza', label: 'Empieza con' },
];

const OPERADORES_IMPORTE: TextFieldOption[] = [
  { value: 'igual', label: 'Igual a' },
  { value: 'mayor', label: 'Mayor que' },
  { value: 'menor', label: 'Menor que' },
  { value: 'entre', label: 'Entre' },
];

/** Columna de importes: alineada a la derecha. */
export const esImporte = (c: Pick<ReportTableColumn, 'align'> | undefined): boolean => c?.align === 'right';

/** Columnas que se suman en subtotales y agregados (importes salvo las marcadas `summable: false`). */
export const esSumable = (c: ReportTableColumn): boolean => esImporte(c) && c.summable !== false;

export function operadoresDe(columna: ReportTableColumn | undefined): TextFieldOption[] {
  return esImporte(columna) ? OPERADORES_IMPORTE : OPERADORES_TEXTO;
}

/** Nombre legible de una columna: con su grupo cuando lo tiene («Imp. M. Cuenta - Débito»). */
export function nombreColumna(c: ReportTableColumn): string {
  const grupo = c.groupTooltip ?? c.group;
  return grupo ? `${grupo} - ${c.tooltip ?? c.label}` : c.tooltip ?? c.label;
}

export const opcionesCampos = (columnas: readonly ReportTableColumn[]): TextFieldOption[] => columnas.map((c) => ({ value: c.key, label: nombreColumna(c) }));

/** «1,234.56» → 1234.56 (NaN si no es número). */
export function aNumero(texto: string | undefined): number {
  const limpio = (texto ?? '').replace(/,/g, '').trim();
  return limpio === '' || limpio === '—' ? NaN : Number(limpio);
}

export const formatoSuma = (n: number): string => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const normalizar = (texto: string): string => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

export const condicionCompleta = (c: CondicionFiltro): boolean => !!c.campo && !!c.operador && c.valor.trim() !== '' && (c.operador !== 'entre' || (c.valorHasta ?? '').trim() !== '');

export function cumpleCondicion(fila: ReportTableRow, c: CondicionFiltro, columnas: readonly ReportTableColumn[]): boolean {
  if (!condicionCompleta(c)) return true;
  const columna = columnas.find((x) => x.key === c.campo);
  const valor = fila[c.campo] ?? '';
  if (esImporte(columna)) {
    const n = aNumero(valor);
    const a = aNumero(c.valor);
    if (Number.isNaN(n)) return false;
    switch (c.operador) {
      case 'igual': return n === a;
      case 'mayor': return n > a;
      case 'menor': return n < a;
      case 'entre': return n >= Math.min(a, aNumero(c.valorHasta)) && n <= Math.max(a, aNumero(c.valorHasta));
      default: return true;
    }
  }
  const texto = normalizar(valor);
  const buscado = normalizar(c.valor);
  switch (c.operador) {
    case 'contiene': return texto.includes(buscado);
    case 'no-contiene': return !texto.includes(buscado);
    case 'igual': return texto === buscado;
    case 'empieza': return texto.startsWith(buscado);
    default: return true;
  }
}

/** Todas las condiciones completas se cumplen a la vez (Y). */
export const cumpleCondiciones = (fila: ReportTableRow, f: FiltroAvanzado, columnas: readonly ReportTableColumn[]): boolean =>
  f.condiciones.every((c) => cumpleCondicion(fila, c, columnas));

/** Opciones de la pantalla para la fila de grupo y qué filas suman. */
export interface OpcionesAgrupacion {
  etiqueta?: (campo: string, valor: string, filas: ReportTableRow[]) => string;
  extra?: (filas: ReportTableRow[]) => ReportTableRow;
  suma?: (fila: ReportTableRow) => boolean;
}

/** Suma de cada columna sumable en esas filas, formateada. */
function subtotales(filas: readonly ReportTableRow[], columnas: readonly ReportTableColumn[]): ReportTableRow {
  const totales: ReportTableRow = {};
  for (const c of columnas.filter(esSumable)) {
    totales[c.key] = formatoSuma(filas.reduce((s, f) => s + (Number.isNaN(aNumero(f[c.key])) ? 0 : aNumero(f[c.key])), 0));
  }
  return totales;
}

/** Agrupa conservando el orden de aparición. */
function agruparPor(filas: readonly ReportTableRow[], campo: string): Map<string, ReportTableRow[]> {
  const grupos = new Map<string, ReportTableRow[]>();
  for (const f of filas) {
    const valor = f[campo] || '—';
    grupos.set(valor, [...(grupos.get(valor) ?? []), f]);
  }
  return grupos;
}

/** Claves especiales de una fila de grupo (las lee `siaf-report-table`). */
export const FILA_GRUPO = '__grupo';

/**
 * Agrupado: filas de grupo por nivel (con su cantidad y subtotales) y, bajo cada grupo abierto, el siguiente nivel o el
 * detalle. `abiertos` guarda las claves de los grupos desplegados.
 */
export function filasAgrupadas(
  filas: readonly ReportTableRow[],
  niveles: string[],
  columnas: readonly ReportTableColumn[],
  abiertos: ReadonlySet<string>,
  opciones: OpcionesAgrupacion = {},
): ReportTableRow[] {
  const salida: ReportTableRow[] = [];
  const recorrer = (bloque: readonly ReportTableRow[], nivel: number, prefijo: string) => {
    if (nivel >= niveles.length) {
      salida.push(...bloque);
      return;
    }
    const campo = niveles[nivel];
    const columna = columnas.find((c) => c.key === campo);
    for (const [valor, grupo] of agruparPor(bloque, campo)) {
      const clave = `${prefijo}${nivel}:${valor}|`;
      const abierto = abiertos.has(clave);
      const propia = opciones.etiqueta?.(campo, valor, grupo);
      salida.push({
        ...subtotales(opciones.suma ? grupo.filter(opciones.suma) : grupo, columnas),
        ...(opciones.extra?.(grupo) ?? {}),
        [FILA_GRUPO]: '1',
        __clave: clave,
        __nivel: String(nivel),
        __abierto: abierto ? '1' : '',
        __etiqueta: propia ?? `${columna ? nombreColumna(columna) : campo}: ${valor}`,
        __cantidad: propia ? '' : `${grupo.length} ${grupo.length === 1 ? 'registro' : 'registros'}`,
      });
      if (abierto) recorrer(grupo, nivel + 1, clave);
    }
  };
  recorrer(filas, 0, '');
  return salida;
}

/** Agregado: una fila por combinación de los niveles, con la cantidad de registros y la suma de los importes. */
export function resultadoAgregado(filas: readonly ReportTableRow[], niveles: string[], columnas: readonly ReportTableColumn[]): { columnas: ReportTableColumn[]; filas: ReportTableRow[] } {
  const delNivel = niveles.map((k) => columnas.find((c) => c.key === k)).filter((c): c is ReportTableColumn => !!c);
  const sumables = columnas.filter(esSumable);
  const combinaciones = new Map<string, ReportTableRow[]>();
  for (const f of filas) {
    const clave = niveles.map((k) => f[k] ?? '').join('\u0000');
    combinaciones.set(clave, [...(combinaciones.get(clave) ?? []), f]);
  }
  return {
    columnas: [
      ...delNivel.map((c) => ({ key: c.key, label: nombreColumna(c), width: c.width })),
      { key: '__cantidad', label: 'Registros', align: 'right' as const, width: 120 },
      ...sumables.map((c) => ({ ...c, fixed: false })),
    ],
    filas: [...combinaciones.values()].map((grupo) => ({
      ...Object.fromEntries(niveles.map((k) => [k, grupo[0][k] ?? ''])),
      __cantidad: String(grupo.length),
      ...subtotales(grupo, columnas),
    })),
  };
}

/** «2 condiciones · 3 agrupados»: lo que suma un filtro avanzado. */
export function resumenFiltroAvanzado(f: FiltroAvanzado | null | undefined): string[] {
  if (!f) return [];
  const condiciones = f.condiciones.filter(condicionCompleta).length;
  const niveles = f.niveles.filter(Boolean).length;
  return [
    condiciones ? `${condiciones} ${condiciones === 1 ? 'condición' : 'condiciones'}` : '',
    niveles ? `${niveles} ${f.tipo === 'agregado' ? (niveles === 1 ? 'agregado' : 'agregados') : niveles === 1 ? 'agrupado' : 'agrupados'}` : '',
  ].filter(Boolean);
}

export const filtroActivo = (f: FiltroAvanzado | null | undefined): boolean => !!f && (f.condiciones.some(condicionCompleta) || f.niveles.some(Boolean));

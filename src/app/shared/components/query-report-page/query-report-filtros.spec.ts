import type { ReportTableColumn, ReportTableRow } from '../../ui/report-table/report-table.component';
import { FILA_GRUPO, cumpleCondiciones, filasAgrupadas, resultadoAgregado, resumenFiltroAvanzado } from './query-report-filtros';

const COLUMNAS: ReportTableColumn[] = [
  { key: 'entidad', label: 'Entidad' },
  { key: 'ue', label: 'Unidad ejecutora' },
  { key: 'importe', label: 'Importe', align: 'right' },
  { key: 'tc', label: 'T. C.', align: 'right', summable: false },
];

const FILAS: ReportTableRow[] = [
  { entidad: 'MEF', ue: '001', importe: '1,000.00', tc: '3.35' },
  { entidad: 'MEF', ue: '002', importe: '500.50', tc: '3.35' },
  { entidad: 'IPD', ue: '001', importe: '200.00', tc: '3.35' },
];

describe('filtros avanzados de las consultas', () => {
  it('condiciones de texto (sin tildes ni mayúsculas) e importes, todas a la vez', () => {
    const filtrar = (condiciones: Parameters<typeof cumpleCondiciones>[1]['condiciones']) =>
      FILAS.filter((f) => cumpleCondiciones(f, { tipo: 'agrupado', niveles: [], condiciones }, COLUMNAS)).map((f) => f['importe']);

    expect(filtrar([{ campo: 'entidad', operador: 'igual', valor: 'mef' }])).toEqual(['1,000.00', '500.50']);
    expect(filtrar([{ campo: 'importe', operador: 'mayor', valor: '300' }])).toEqual(['1,000.00', '500.50']);
    expect(filtrar([{ campo: 'importe', operador: 'entre', valor: '100', valorHasta: '600' }])).toEqual(['500.50', '200.00']);
    expect(filtrar([{ campo: 'entidad', operador: 'igual', valor: 'MEF' }, { campo: 'ue', operador: 'empieza', valor: '00' }, { campo: 'importe', operador: 'menor', valor: '600' }])).toEqual(['500.50']);
    // Una condición incompleta no filtra.
    expect(filtrar([{ campo: 'entidad', operador: 'contiene', valor: '' }]).length).toBe(3);
  });

  it('agrupado: filas de grupo con cantidad y subtotales; el detalle aparece al abrir el grupo', () => {
    const cerrado = filasAgrupadas(FILAS, ['entidad'], COLUMNAS, new Set());
    expect(cerrado.map((f) => [f['__etiqueta'], f['__cantidad'], f['importe'], f['tc'] ?? ''])).toEqual([
      ['Entidad: MEF', '2 registros', '1,500.50', ''],
      ['Entidad: IPD', '1 registro', '200.00', ''],
    ]);

    const abierto = filasAgrupadas(FILAS, ['entidad', 'ue'], COLUMNAS, new Set([cerrado[0]['__clave']]));
    expect(abierto.filter((f) => f[FILA_GRUPO]).map((f) => `${f['__nivel']} ${f['__etiqueta']}`)).toEqual([
      '0 Entidad: MEF', '1 Unidad ejecutora: 001', '1 Unidad ejecutora: 002', '0 Entidad: IPD',
    ]);
  });

  it('agregado: una fila por combinación con registros y la suma de los importes sumables', () => {
    const { columnas, filas } = resultadoAgregado(FILAS, ['entidad'], COLUMNAS);
    expect(columnas.map((c) => c.key)).toEqual(['entidad', '__cantidad', 'importe']);
    expect(filas).toEqual([
      { entidad: 'MEF', __cantidad: '2', importe: '1,500.50' },
      { entidad: 'IPD', __cantidad: '1', importe: '200.00' },
    ]);
  });

  it('resume condiciones y niveles', () => {
    expect(resumenFiltroAvanzado({ tipo: 'agregado', niveles: ['entidad', 'ue'], condiciones: [{ campo: 'entidad', operador: 'igual', valor: 'MEF' }] })).toEqual(['1 condición', '2 agregados']);
  });
});

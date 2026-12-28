import { CONCEPTOS_ASIGNACION, conceptoPorId, conceptosVigentes, fuenteDeConcepto } from './catalogo-conceptos.data';

describe('catálogo de conceptos', () => {
  it('trae 25 conceptos con ID único y sin repetir el código dentro de una sub fuente', () => {
    expect(new Set(CONCEPTOS_ASIGNACION.map((c) => c.id)).size).toBe(25);
    expect(new Set(CONCEPTOS_ASIGNACION.map((c) => `${fuenteDeConcepto(c)}.${c.codigo}`)).size).toBe(25);
  });

  it('distingue los dos conceptos 011 por su sub fuente', () => {
    expect([conceptoPorId('2')!, conceptoPorId('24')!].map((c) => [c.codigo, fuenteDeConcepto(c)])).toEqual([['011', '5.07'], ['011', '5.18']]);
  });

  it('solo ofrece los vigentes en la fecha', () => {
    expect(conceptosVigentes(new Date(2026, 11, 26)).length).toBe(0);
    expect(conceptosVigentes(new Date(2026, 11, 27)).length).toBe(25);
  });
});

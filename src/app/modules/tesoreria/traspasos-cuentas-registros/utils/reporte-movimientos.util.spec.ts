import { consolidar, totalizar, type LineaTraslado, type TipoConsolidacion } from './reporte-movimientos.util';

const linea = (numero: string, dia: string, cuentaId: string, credito: number, debito: number, saldoFinal: number): LineaTraslado => ({
  documentoId: numero, numero, tipoMovimiento: 'traslado', cuentaBancaria: 'CUT', fecha: `2026-12-${dia}`, orden: numero, secuencia: '000001', cuentaId,
  naturaleza: credito ? 'Crédito' : 'Débito', importe: credito || debito, saldoAnterior: saldoFinal - credito + debito,
});

/** Ejemplo TR-006 y TR-007 del requerimiento. */
const LINEAS = [
  linea('TR-007', '23', 'FONCOMUN', 0, 15000, 985000),
  linea('TR-007', '23', 'TESORO', 15000, 0, 15000),
  linea('TR-006', '22', 'IPM', 0, 800000, 0),
  linea('TR-006', '22', 'RODAJE', 0, 150000, 0),
  linea('TR-006', '22', 'RECREO', 0, 50000, 0),
  linea('TR-006', '22', 'FONCOMUN', 1000000, 0, 1000000),
];

describe('Reporte consolidado de traslados (opción 03)', () => {
  const casos: [TipoConsolidacion, number][] = [['acumulada', 5], ['diaria', 6], ['mensual', 5]];
  casos.forEach(([tipo, filas]) => {
    it(`${tipo}: ${filas} filas y los mismos totales`, () => {
      const grupos = consolidar(LINEAS, tipo);
      expect(grupos.length).toBe(filas);
      expect(totalizar(grupos)).toEqual({ creditos: 101500000, debitos: 101500000, saldoFinal: 100000000 });
    });
  });

  it('acumulada: suma créditos y débitos, y el saldo final es el del último movimiento', () => {
    const g = consolidar(LINEAS, 'acumulada').find((x) => x.cuentaId === 'FONCOMUN')!;
    expect([g.creditos, g.debitos, g.saldoFinal]).toEqual([100000000, 1500000, 98500000]);
    expect(g.documentos).toEqual(['TR-006', 'TR-007']);
  });

  it('diaria ordena por cuenta y fecha; mensual usa el período aaaa-mm', () => {
    expect(consolidar(LINEAS, 'diaria').filter((g) => g.cuentaId === 'FONCOMUN').map((g) => g.periodo)).toEqual(['2026-12-22', '2026-12-23']);
    expect(new Set(consolidar(LINEAS, 'mensual').map((g) => g.periodo))).toEqual(new Set(['2026-12']));
  });

  it('en el mismo día manda el orden de registro', () => {
    const lineas = [{ ...LINEAS[0], fecha: '2026-12-22' }, LINEAS[5]];
    expect(consolidar(lineas, 'diaria')[0].saldoFinal).toBe(98500000);
  });

  it('suma en céntimos sin errores de redondeo', () => {
    expect(totalizar(consolidar([linea('A', '01', 'X', 0.1, 0, 0.1), linea('B', '02', 'X', 0.2, 0, 0.3)], 'acumulada')).creditos).toBe(30);
  });
});

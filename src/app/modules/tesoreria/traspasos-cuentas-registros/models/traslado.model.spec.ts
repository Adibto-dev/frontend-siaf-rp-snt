import { CUENTA_BN_DOLARES, CUENTA_DOLARES, CUENTA_SOLES, cuentasRegistroDe } from '../../saldos-iniciales/models/saldo-inicial.model';
import { ID_MAXIMO_TRASLADO, cuentaPermitidaEnTraslado, origenesSinSaldo, sinSaldo } from './traslado.model';

describe('Cuentas de registro que admite el traslado', () => {
  const permitidas = (cuenta: string) => cuentasRegistroDe(cuenta).filter((c) => cuentaPermitidaEnTraslado(c.idCorrelativo));

  it('en soles, solo las de ID correlativo del 1 al 81', () => {
    const soles = permitidas(CUENTA_SOLES);
    expect(soles.length).toBeGreaterThan(1);
    expect(soles.every((c) => Number(c.idCorrelativo) <= ID_MAXIMO_TRASLADO)).toBeTrue();
  });

  it('en dólares del BCRP, todas; la única del Banco de la Nación no', () => {
    expect(permitidas(CUENTA_DOLARES).length).toBe(cuentasRegistroDe(CUENTA_DOLARES).length);
    expect(permitidas(CUENTA_DOLARES).length).toBeGreaterThan(1);
    expect(permitidas(CUENTA_BN_DOLARES)).toEqual([]);
  });
});

describe('Cuentas de origen sin saldo', () => {
  const libreta = (idCorrelativo: string, saldoDisponible: number) => ({ idCorrelativo, numero: '', descripcion: '', saldoDisponible });

  it('sin saldo es cero o negativo; un saldo que no se obtuvo no cuenta como cero', () => {
    expect([0, -5, 0.01, NaN].map((saldoDisponible) => sinSaldo({ saldoDisponible }))).toEqual([true, true, false, false]);
  });

  it('se bloquean las que no tienen saldo, salvo las que el documento ya usa', () => {
    const libretas = [libreta('1', 0), libreta('2', 100), libreta('3', 0)];
    expect(origenesSinSaldo(libretas, [])).toEqual(['1', '3']);
    expect(origenesSinSaldo(libretas, ['3'])).toEqual(['1']);
  });
});

import { CUENTAS_POBLADO } from '../utils/cuentas-poblado.data';
import { conceptoTieneCuentas, esDelConcepto } from '../utils/clasificacion-cuentas.util';
import { CONCEPTOS_ASIGNACION } from './catalogo-conceptos.data';
import { movimientosAsignacion } from './asignacion.model';

describe('movimientosAsignacion', () => {
  const pares = [
    { origen: '0000000010', destino: '0000000021', importe: 100 },
    { origen: '0000000010', destino: '0000000022', importe: 50 },
  ];

  it('Asignación: la cuenta principal entrega el total y cada destino recibe su importe', () => {
    expect(movimientosAsignacion('0000000010', pares, 'AF')).toEqual([
      { idCorrelativo: '0000000010', naturaleza: 'Débito', importe: 150 },
      { idCorrelativo: '0000000021', naturaleza: 'Crédito', importe: 100 },
      { idCorrelativo: '0000000022', naturaleza: 'Crédito', importe: 50 },
    ]);
  });

  it('Deducción: flujo inverso, cada cuenta entrega su importe y la principal recibe el total', () => {
    expect(movimientosAsignacion('0000000010', pares, 'DD')).toEqual([
      { idCorrelativo: '0000000010', naturaleza: 'Crédito', importe: 150 },
      { idCorrelativo: '0000000021', naturaleza: 'Débito', importe: 100 },
      { idCorrelativo: '0000000022', naturaleza: 'Débito', importe: 50 },
    ]);
  });
});

describe('esDelConcepto', () => {
  it('Canon Minero admite sus cuentas y no las de otro concepto de la 5.18 ni las de FONCOR', () => {
    expect(esDelConcepto('0000004026', '15')).toBeTrue();
    expect(esDelConcepto('0000017715', '15')).toBeFalse();
    expect(esDelConcepto('0000017715', '20')).toBeTrue();
    expect(esDelConcepto('0000090264', '15')).toBeFalse();
  });

  it('FONCOMUN vale para sus dos conceptos; una cuenta sin concepto no es de ninguno', () => {
    expect(['2', '4'].map((c) => esDelConcepto('0000018204', c))).toEqual([true, true]);
    expect(CONCEPTOS_ASIGNACION.some((c) => esDelConcepto('0000000082', c.id))).toBeFalse();
  });

  it('la equivalencia con el poblado respeta el nombre del concepto', () => {
    for (const c of CUENTAS_POBLADO.filter((x) => x.concepto)) {
      const delCatalogo = CONCEPTOS_ASIGNACION.filter((x) => esDelConcepto(c.id, x.id)).map((x) => x.nombre);
      const plano = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
      const clave = plano(c.concepto.split(' - ')[1].split(' ').pop()!).slice(0, 5);
      if (c.concepto.startsWith('5 -')) expect(delCatalogo).toEqual([]);
      else expect(plano(delCatalogo[0])).withContext(c.concepto).toContain(clave);
    }
    expect(CONCEPTOS_ASIGNACION.filter((c) => conceptoTieneCuentas(c.id)).length).toBe(12);
  });

  it('sin concepto, o con una cuenta sin fuente, no cumple', () => {
    expect(esDelConcepto('0000004026', '')).toBeFalse();
    expect(esDelConcepto('0000000010', '15')).toBeFalse();
  });
});

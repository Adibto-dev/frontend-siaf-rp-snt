import { esDeFuenteDelConcepto } from '../utils/clasificacion-cuentas.util';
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

describe('esDeFuenteDelConcepto', () => {
  it('compara fuente y sub fuente: Canon Minero (5.18) admite 5.18 y no FONCOR (5.15)', () => {
    expect(esDeFuenteDelConcepto('0000004026', '15')).toBeTrue();
    expect(esDeFuenteDelConcepto('0000090264', '15')).toBeFalse();
  });

  it('sin sub fuente en la cuenta compara solo la fuente: Vigencia de Minas (2.09) admite las de fuente 2', () => {
    expect(esDeFuenteDelConcepto('0000000082', '12')).toBeTrue();
  });

  it('sin concepto, o con una cuenta sin fuente, no cumple', () => {
    expect(esDeFuenteDelConcepto('0000004026', '')).toBeFalse();
    expect(esDeFuenteDelConcepto('0000000010', '15')).toBeFalse();
  });
});

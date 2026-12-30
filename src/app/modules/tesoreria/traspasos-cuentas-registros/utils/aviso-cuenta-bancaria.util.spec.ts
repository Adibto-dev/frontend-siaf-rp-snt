import { descripcionPerderCuentas } from './aviso-cuenta-bancaria.util';

describe('descripcionPerderCuentas', () => {
  const base = { ladoPrincipal: 'origen' as const, cuentaActual: 'MEF - DGTP - CUT', seConserva: 'El período y el motivo' };

  it('dice cuántas cuentas se pierden, por qué y qué se conserva', () => {
    expect(descripcionPerderCuentas({ ...base, principales: 1, lista: 2 })).toBe(
      'Se quitarán la cuenta de origen y sus 2 cuentas de destino, con sus importes, porque pertenecen a la cuenta bancaria actual (MEF - DGTP - CUT).\nEl período y el motivo se conservan.');
  });

  it('con una sola cuenta va en singular y sin importes', () => {
    expect(descripcionPerderCuentas({ ...base, principales: 1, lista: 0 })).toContain('Se quitará la cuenta de origen porque pertenece a');
  });

  it('por destino invierte los lados y no nombra la cuenta si el usuario no la ve', () => {
    expect(descripcionPerderCuentas({ ...base, ladoPrincipal: 'destino', principales: 1, lista: 1, cuentaActual: '' })).toContain(
      'la cuenta de destino y su cuenta de origen, con su importe, porque pertenecen a la cuenta bancaria actual.');
  });
});

import { ColumnasVisibles } from './columnas-visibles';

describe('ColumnasVisibles', () => {
  const crear = () => new ColumnasVisibles(() => [{ key: 'saldo', label: 'Saldo' }, { key: 'concepto', label: 'Concepto' }]);

  it('empieza con todas visibles y solo cambia la tabla al aplicar', () => {
    const c = crear();
    c.abrir();
    c.alternar('saldo');
    expect(c.ve('saldo')).toBeTrue();
    expect(c.conCambios()).toBeTrue();
    c.aplicar();
    expect(c.ve('saldo')).toBeFalse();
    expect(c.cuantas('saldo', 'concepto')).toBe(1);
    expect(c.abierto()).toBeFalse();
  });

  it('al cerrar sin aplicar, el borrador se descarta', () => {
    const c = crear();
    c.abrir();
    c.alternarTodas({ target: { checked: false } } as unknown as Event);
    expect(c.todas()).toBeFalse();
    c.abierto.set(false);
    c.abrir();
    expect(c.todas()).toBeTrue();
    expect(c.conCambios()).toBeFalse();
  });
});

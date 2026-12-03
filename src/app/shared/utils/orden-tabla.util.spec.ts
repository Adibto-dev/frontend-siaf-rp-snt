import { compararValores, ordenarFilas, siguienteOrden } from './orden-tabla.util';

describe('orden-tabla.util', () => {
  it('el clic sigue ascendente → descendente → sin orden, y otra columna empieza en ascendente', () => {
    const asc = siguienteOrden(null, 'numero');
    expect(asc).toEqual({ clave: 'numero', direccion: 'asc' });
    const desc = siguienteOrden(asc, 'numero');
    expect(desc).toEqual({ clave: 'numero', direccion: 'desc' });
    expect(siguienteOrden(desc, 'numero')).toBeNull();
    expect(siguienteOrden(desc, 'fecha')).toEqual({ clave: 'fecha', direccion: 'asc' });
  });

  it('compara importes con separador de miles, fechas dd/mm/aaaa y texto con números', () => {
    expect(compararValores('1,250.00', '320.50')).toBeGreaterThan(0);
    expect(compararValores('02/01/2026', '16/07/2025')).toBeGreaterThan(0);
    expect(compararValores('TR-2', 'TR-10')).toBeLessThan(0);
    expect(compararValores('árbol', 'Banco')).toBeLessThan(0);
  });

  it('ordena una copia, deja los vacíos al final y sin orden devuelve las mismas filas', () => {
    const filas = [{ v: '20' }, { v: '' }, { v: '3' }];
    expect(ordenarFilas(filas, { clave: 'v', direccion: 'asc' }).map((f) => f.v)).toEqual(['3', '20', '']);
    expect(ordenarFilas(filas, { clave: 'v', direccion: 'desc' }).map((f) => f.v)).toEqual(['20', '3', '']);
    expect(ordenarFilas(filas, null)).toBe(filas);
    expect(filas.map((f) => f.v)).toEqual(['20', '', '3']);
  });
});

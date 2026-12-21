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

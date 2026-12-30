import { CUENTAS_POBLADO } from './cuentas-poblado.data';
import { nombreConcepto } from './clasificacion-cuentas.util';

describe('nombreConcepto', () => {
  const nombres = (subfuente: string): string[] => [
    ...new Set(CUENTAS_POBLADO.filter((c) => c.subfuente.startsWith(subfuente)).map((c) => nombreConcepto(c.id))),
  ];

  it('muestra el concepto propio de la cuenta', () => {
    expect(nombres('18')).toContain('Canon Minero');
    expect(nombres('18')).not.toContain('—');
  });

  it('FONCOMUN y FONCOR muestran su concepto aunque la cuenta no traiga código', () => {
    expect(nombres('07')).toEqual(['Fondo de Compensación Municipal']);
    expect(nombres('15')).toEqual(['FONCOR']);
  });

  it('sin un concepto único, muestra «—»', () => {
    expect(nombres('08')).toEqual(['—']);
  });
});

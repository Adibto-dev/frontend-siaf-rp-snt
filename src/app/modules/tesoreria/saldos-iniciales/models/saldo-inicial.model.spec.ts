import { cuentaPoblado } from '../../asignacion-financiera/utils/clasificacion-cuentas.util';
import { CUENTAS_BANCARIAS, CUENTAS_REGISTRO, calcularSaldo, conSaldoPrevio, cuentasRegistroDe, esCuentaDeDemostracion, esCuentaDeRecaudacion, formatoImporte, importeConSigno, tipoCambio, tipoCambioDeDocumento } from './saldo-inicial.model';

describe('saldo-inicial.model', () => {
  it('el importe de una tarjeta lleva signo, salvo en cero o sin movimiento', () => {
    expect(importeConSigno('S/', 2000, -1)).toBe('− S/ 2,000.00');
    expect(importeConSigno('US$', 800, 1)).toBe('+ US$ 800.00');
    expect(importeConSigno('S/', 0, -1)).toBe('S/ 0.00');
    expect(importeConSigno('S/', 800, 0)).toBe('S/ 800.00');
  });

  it('el tipo de cambio de un documento es el de su fecha y no depende de la hora', () => {
    expect(tipoCambioDeDocumento('2026-07-14T09:00:00')).toBe(tipoCambio('USD', '2026-07-14'));
    expect(tipoCambioDeDocumento('2026-07-14T21:30:00')).toBe(tipoCambio('USD', '2026-07-14'));
  });

  it('el tipo de cambio de dólares cambia con la fecha dentro de 3.39 – 3.45 y en soles es 1', () => {
    const valores = ['2026-07-13', '2026-07-14', '2026-07-15', '2026-07-16'].map((f) => tipoCambio('USD', f));

    expect(valores.every((v) => v >= 3.39 && v <= 3.45)).toBeTrue();
    expect(new Set(valores).size).toBeGreaterThan(1);
    expect(tipoCambio('USD', '2026-07-13')).toBe(valores[0]);
    expect(tipoCambio('PEN', '2026-07-13')).toBe(1);
  });

  it('hay dos cuentas del BCRP (soles con el poblado y dólares con 5 cuentas) y dos del Banco de la Nación, con una cuenta de la DGTP cada una', () => {
    expect(CUENTAS_BANCARIAS.map((c) => [c.numero, c.moneda, c.entidadCodigo])).toEqual([
      ['11040103570200000000', 'PEN', '0001'],
      ['12073303572000000003', 'USD', '0001'],
      ['00-000-299294', 'PEN', '0002'],
      ['6000020328', 'USD', '0002'],
    ]);
    expect(cuentasRegistroDe('00-000-299294').map((c) => c.idCorrelativo)).toEqual(['0000021154']);
    expect(cuentasRegistroDe('6000020328').map((c) => c.idCorrelativo)).toEqual(['0000021155']);
    expect(cuentasRegistroDe('12073303572000000003').map((c) => c.idCorrelativo).sort()).toEqual(['0000090212', '0000090213', '0000090214', '0000090300', '0000090301']);
    expect(cuentasRegistroDe('11040103570200000000').length + 5 + 2).toBe(CUENTAS_REGISTRO.length);
  });

  it('sin descripciones repetidas y el MEF en soles: 42 cuentas de la recaudación y 2 de fuente 2 (hoja DATA)', () => {
    const descripciones = CUENTAS_REGISTRO.map((c) => c.descripcion);
    expect(new Set(descripciones).size).toBe(descripciones.length);
    const delMef = cuentasRegistroDe('11040103570200000000').filter((c) => c.numero.split(' ')[1] === '0009');
    expect(delMef.length).toBe(44);
    expect(delMef.filter((c) => !esCuentaDeRecaudacion(c.idCorrelativo)).map((c) => c.idCorrelativo).sort()).toEqual(['0000000083', '0000000086']);
  });

  it('la cuenta en soles tiene 224 cuentas de demostración de la muestra del poblado (sin las de los documentos semilla)', () => {
    const demo = cuentasRegistroDe('11040103570200000000').filter((c) => esCuentaDeDemostracion(c.idCorrelativo));
    expect(demo.length).toBe(224);
    expect(demo.map((c) => c.idCorrelativo).sort()[0]).toBe('0000000082');
    expect(new Set(CUENTAS_REGISTRO.map((c) => c.idCorrelativo)).size).toBe(CUENTAS_REGISTRO.length);
  });

  it('cada cuenta de registro tiene un número propio, con sus segmentos y el secuencial correlativo', () => {
    expect(new Set(CUENTAS_REGISTRO.map((c) => c.numero)).size).toBe(CUENTAS_REGISTRO.length);
    // ámbito (5) · entidad (4) · UE (3) · fuente.subfuente (1.2) · acreedor (3) · convenio (6) · secuencial (2)
    CUENTAS_REGISTRO.forEach((c) => expect(c.numero).toMatch(/^\d{5} \d{4} \d{3} \d\.\d{2} \d{3} \d{6} \d{2}$/));
    // Las del poblado llevan su número real tal cual (p. ej. secuencial «00»); las que numera la demo van 01, 02…
    const porPrefijo = new Map<string, string[]>();
    for (const c of CUENTAS_REGISTRO.filter((cuenta) => !cuentaPoblado(cuenta.idCorrelativo))) {
      const prefijo = c.numero.slice(0, -3);
      porPrefijo.set(prefijo, [...(porPrefijo.get(prefijo) ?? []), c.numero.slice(-2)]);
    }
    porPrefijo.forEach((secuencias) => expect([...secuencias].sort()).toEqual(secuencias.map((_, k) => String(k + 1).padStart(2, '0'))));
  });

  it('el saldo suma las libretas, ignora las vacías y calcula el nacional', () => {
    const [primera, segunda, tercera] = cuentasRegistroDe('12073303572000000003');
    const saldo = calcularSaldo('s1', '2026-07-13', '12073303572000000003', {
      [primera.idCorrelativo]: 50000,
      [segunda.idCorrelativo]: 50000.005,
      [tercera?.idCorrelativo ?? 'x']: 0,
    });

    expect(saldo.libretas.length).toBe(2);
    expect(saldo.importeCuenta).toBe(100000.01);
    expect(saldo.importeNacional).toBe(Math.round(100000.01 * saldo.tipoCambio * 100) / 100);
    expect(formatoImporte(saldo.importeCuenta)).toBe('100,000.01');
  });

  it('conSaldoPrevio: devuelve el saldo de antes de aplicar un documento aprobado (suma débitos, resta créditos)', () => {
    const libretas = [
      { idCorrelativo: 'A', saldoDisponible: 5000 },
      { idCorrelativo: 'B', saldoDisponible: 16000 },
      { idCorrelativo: 'C', saldoDisponible: 700 },
    ];
    const previas = conSaldoPrevio(libretas, [
      { idCorrelativo: 'A', naturaleza: 'Débito', importe: 10000 },
      { idCorrelativo: 'B', naturaleza: 'Crédito', importe: 6000 },
    ]);
    expect(previas.map((l) => l.saldoDisponible)).toEqual([15000, 10000, 700]);
    expect(libretas[0].saldoDisponible).toBe(5000);
  });
});

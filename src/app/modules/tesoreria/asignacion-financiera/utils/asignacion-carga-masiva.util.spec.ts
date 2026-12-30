import { CUENTAS_REGISTRO } from '../../saldos-iniciales/models/saldo-inicial.model';
import { libroExcel } from '../../saldos-iniciales/utils/saldos-carga-masiva.util';
import { CONCEPTOS_ASIGNACION } from '../models/catalogo-conceptos.data';
import { leerPlantillaAsignacion } from './asignacion-carga-masiva.util';
import { esDelConcepto } from './clasificacion-cuentas.util';

describe('Carga masiva de Asignación: cuentas de origen sin saldo (Deducción)', () => {
  const concepto = CONCEPTOS_ASIGNACION.find((c) => CUENTAS_REGISTRO.filter((r) => esDelConcepto(r.idCorrelativo, c.id)).length > 1)!.id;
  const [a, b] = CUENTAS_REGISTRO.filter((r) => esDelConcepto(r.idCorrelativo, concepto));
  const libretas = [{ ...a, saldoDisponible: 0 }, { ...b, saldoDisponible: 500 }];

  async function archivo(importeA: number, importeB: number): Promise<File> {
    const Workbook = await libroExcel();
    const libro = new Workbook();
    const hoja = libro.addWorksheet('Plantilla');
    [[a.idCorrelativo, importeA], [b.idCorrelativo, importeB]].forEach(([id, importe], i) => {
      hoja.getCell(3 + i, 1).value = id;
      hoja.getCell(3 + i, 7).value = importe;
    });
    return new File([(await libro.xlsx.writeBuffer()) as BlobPart], 'plantilla.xlsx');
  }

  it('una cuenta sin saldo con importe es un error de su fila; sin importe, no', async () => {
    const conError = await leerPlantillaAsignacion(await archivo(10, 20), libretas, '', concepto, [a.idCorrelativo]);
    expect(conError.errores).toEqual([`Fila 3: la cuenta de origen ${a.idCorrelativo} no tiene saldo.`]);
    const sinError = await leerPlantillaAsignacion(await archivo(0, 20), libretas, '', concepto, [a.idCorrelativo]);
    expect(sinError).toEqual({ destinos: [{ destino: b.idCorrelativo, importe: 20 }], errores: [] });
  });

  it('en Asignación, un destino sin saldo se carga', async () => {
    expect((await leerPlantillaAsignacion(await archivo(10, 20), libretas, '', concepto)).destinos.length).toBe(2);
  });
});

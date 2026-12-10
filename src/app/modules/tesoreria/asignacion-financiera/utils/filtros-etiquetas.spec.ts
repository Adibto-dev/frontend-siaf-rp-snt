import { FILTROS_VACIOS, etiquetasDeFiltros, quitarFiltro } from './clasificacion-cuentas.util';

describe('etiquetas de filtros aplicados', () => {
  const filtros = { ...FILTROS_VACIOS, fuente: '00 - RO', subfuente: '00 - RO', concepto: '001 - Canon', beneficiario: 'A|B' };

  it('arma una etiqueta por filtro con valor, en el orden del formulario', () => {
    expect(etiquetasDeFiltros(filtros)).toEqual([
      { key: 'fuente', label: 'Fuente', values: ['00 - RO'] },
      { key: 'subfuente', label: 'Sub fuente', values: ['00 - RO'] },
      { key: 'concepto', label: 'Concepto', values: ['Canon'] },
      { key: 'beneficiario', label: 'Entidad', values: ['A', 'B'] },
    ]);
  });

  it('quitar Fuente quita también Sub fuente y Concepto', () => {
    expect(quitarFiltro(filtros, 'fuente')).toEqual({ ...FILTROS_VACIOS, beneficiario: 'A|B' });
  });

  it('Distrito es de selección múltiple: una etiqueta con cada distrito elegido', () => {
    const conDistritos = { ...FILTROS_VACIOS, distrito: 'CUSCO|WANCHAQ' };
    expect(etiquetasDeFiltros(conDistritos)).toEqual([{ key: 'distrito', label: 'Distrito', values: ['CUSCO', 'WANCHAQ'] }]);
  });
});

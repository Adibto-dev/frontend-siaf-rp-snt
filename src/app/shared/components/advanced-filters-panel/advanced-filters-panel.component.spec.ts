import { ComponentFixture, TestBed } from '@angular/core/testing';

import type { ReportTableColumn } from '../../ui/report-table/report-table.component';
import type { FiltroAvanzado } from '../query-report-page/query-report-filtros';
import { AdvancedFiltersPanelComponent } from './advanced-filters-panel.component';

const COLUMNAS: ReportTableColumn[] = [
  { key: 'entidad', label: 'Entidad' },
  { key: 'ue', label: 'Unidad ejecutora' },
  { key: 'fuente', label: 'Fuente de financiamiento' },
  { key: 'importe', label: 'Importe', align: 'right' },
];

describe('AdvancedFiltersPanelComponent', () => {
  let fixture: ComponentFixture<AdvancedFiltersPanelComponent>;
  let c: AdvancedFiltersPanelComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AdvancedFiltersPanelComponent] });
    fixture = TestBed.createComponent(AdvancedFiltersPanelComponent);
    c = fixture.componentInstance;
    fixture.componentRef.setInput('columns', COLUMNAS);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('vacío: avisos de condiciones y del tipo agrupado, y nada que limpiar ni aplicar', () => {
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('Agrega una o más condiciones para refinar los resultados.');
    expect(texto).toContain('Organiza los registros en grupos');
    expect(c.hayAlgo()).toBeFalse();
    expect(c.aplicable()).toBeFalse();
  });

  it('una condición se aplica solo completa; los operadores dependen del tipo de campo', () => {
    c.agregarCondicion();
    expect(c.aplicable()).toBeFalse();
    c.cambiarCondicion(0, 'campo', 'importe');
    expect(c.operadores('importe').map((o) => o.value)).toEqual(['igual', 'mayor', 'menor', 'entre']);
    expect(c.operadores('entidad').map((o) => o.value)).toEqual(['contiene', 'no-contiene', 'igual', 'empieza']);
    c.cambiarCondicion(0, 'operador', 'mayor');
    c.cambiarCondicion(0, 'valor', '100');
    expect(c.aplicable()).toBeTrue();

    let aplicado: FiltroAvanzado | undefined;
    c.applied.subscribe((f) => (aplicado = f));
    c.aplicar();
    expect(aplicado?.condiciones).toEqual([{ campo: 'importe', operador: 'mayor', valor: '100', valorHasta: undefined }]);
  });

  it('hasta 3 niveles de campos de texto sin repetir, que se reordenan con las flechas o arrastrando', () => {
    c.agregarNivel();
    c.agregarNivel();
    c.agregarNivel();
    c.agregarNivel();
    expect(c.borrador().niveles.length).toBe(3);
    ['fuente', 'entidad', 'ue'].forEach((k, i) => c.cambiarNivel(i, k));
    expect(c.camposNivel(0).map((o) => o.value)).toEqual(['fuente']);

    c.mover(0, 1);
    expect(c.borrador().niveles).toEqual(['entidad', 'fuente', 'ue']);
    c.arrastrando.set(2);
    c.soltar(0);
    expect(c.borrador().niveles).toEqual(['ue', 'entidad', 'fuente']);

    c.cambiarTipo('agregado');
    expect(c.aplicable()).toBeTrue();
    c.limpiar();
    expect(c.borrador()).toEqual({ tipo: 'agregado', condiciones: [], niveles: [] });
  });
});

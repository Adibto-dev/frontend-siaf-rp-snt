import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { FavoritoConsulta, FavoritosApiService } from '../../../core/api/favoritos-api.service';
import { FavoritosPanelComponent, resumenFavorito } from './favoritos-panel.component';

const favorito = (id: string, predeterminado = false): FavoritoConsulta => ({
  id,
  reporte: 'r',
  descripcion: `Favorito ${id}`,
  predeterminado,
  parametros: { desde: '2026-06-28', hasta: '2026-06-29' },
  filtros: { entidad: 'MEF' },
  createdAt: '2026-06-29T10:00:00Z',
});

describe('FavoritosPanelComponent', () => {
  let fixture: ComponentFixture<FavoritosPanelComponent>;
  let api: jasmine.SpyObj<FavoritosApiService>;
  const el = () => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    api = jasmine.createSpyObj<FavoritosApiService>('FavoritosApiService', ['crear', 'cambiarPredeterminado', 'eliminar', 'listar']);
    TestBed.configureTestingModule({ imports: [FavoritosPanelComponent], providers: [{ provide: FavoritosApiService, useValue: api }] });
    fixture = TestBed.createComponent(FavoritosPanelComponent);
    fixture.componentRef.setInput('reporte', 'r');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('resume parámetros y condiciones', () => {
    expect(resumenFavorito(favorito('1'))).toBe('2 parámetros · 1 condición');
    expect(resumenFavorito({ parametros: { a: 'x' }, filtros: {} })).toBe('1 parámetro');
  });

  it('sin favoritos muestra el aviso y «Agregar favorito» se habilita solo con parámetros aplicados', () => {
    expect(el().querySelector('[data-favoritos-vacio]')).not.toBeNull();
    const agregar = () => el().querySelector<HTMLButtonElement>('[data-agregar-favorito] button')!;
    expect(agregar().disabled).toBeTrue();
    fixture.componentRef.setInput('valores', { desde: '2026-06-28' });
    fixture.detectChanges();
    expect(agregar().disabled).toBeFalse();
  });

  it('lista los favoritos, marca el predeterminado y emite el elegido', () => {
    fixture.componentRef.setInput('favoritos', [favorito('1', true), favorito('2')]);
    fixture.detectChanges();
    const estrellas = el().querySelectorAll('[data-predeterminado]');
    expect(estrellas[0].getAttribute('aria-pressed')).toBe('true');
    expect(estrellas[1].getAttribute('aria-pressed')).toBe('false');
    let elegido: FavoritoConsulta | undefined;
    fixture.componentInstance.selected.subscribe((f) => (elegido = f));
    el().querySelectorAll<HTMLButtonElement>('[data-aplicar]')[1].click();
    expect(elegido?.id).toBe('2');
  });

  it('guarda la configuración aplicada como favorito nuevo', () => {
    const nuevo = favorito('3', true);
    api.crear.and.returnValue(of(nuevo));
    fixture.componentRef.setInput('favoritos', [favorito('1', true)]);
    fixture.componentRef.setInput('valores', nuevo.parametros);
    fixture.componentRef.setInput('valoresFiltros', nuevo.filtros);
    fixture.detectChanges();
    let lista: FavoritoConsulta[] = [];
    fixture.componentInstance.favoritosChange.subscribe((l) => (lista = l));

    const c = fixture.componentInstance;
    c.abrirAgregar();
    c.cambiarDescripcion('  Favorito 3 ');
    c.predeterminado.set(true);
    c.guardar();

    expect(api.crear).toHaveBeenCalledWith({ reporte: 'r', descripcion: 'Favorito 3', predeterminado: true, parametros: nuevo.parametros, filtros: nuevo.filtros, avanzado: undefined });
    expect(lista.map((f) => [f.id, f.predeterminado])).toEqual([['1', false], ['3', true]]);
    expect(c.vista()).toBe('lista');
  });
});

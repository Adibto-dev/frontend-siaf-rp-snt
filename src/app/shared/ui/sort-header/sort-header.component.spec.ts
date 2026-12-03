import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { OrdenTabla } from '../../utils/orden-tabla.util';
import { SortHeaderComponent } from './sort-header.component';

@Component({
  standalone: true,
  imports: [SortHeaderComponent],
  template: `<table><thead><tr>
    <th siafOrdenable="numero" [orden]="orden()" (ordenChange)="orden.set($event)">Número</th>
    <th siafOrdenable="" [sinOrden]="true">Grupo</th>
  </tr></thead></table>`,
})
class AnfitrionComponent {
  readonly orden = signal<OrdenTabla | null>(null);
}

describe('SortHeaderComponent (th[siafOrdenable])', () => {
  it('el título es un botón que cambia el orden y aria-sort lo anuncia', () => {
    const fixture = TestBed.createComponent(AnfitrionComponent);
    fixture.detectChanges();
    const th = fixture.nativeElement.querySelector('th') as HTMLElement;
    const boton = th.querySelector('button') as HTMLButtonElement;
    expect(th.getAttribute('aria-sort')).toBe('none');

    boton.click();
    fixture.detectChanges();
    expect(th.getAttribute('aria-sort')).toBe('ascending');
    expect(th.querySelector('siaf-icon')?.getAttribute('ng-reflect-name') ?? th.innerHTML).toContain('arrow_upward');

    boton.click();
    fixture.detectChanges();
    expect(th.getAttribute('aria-sort')).toBe('descending');

    boton.click();
    fixture.detectChanges();
    expect(th.getAttribute('aria-sort')).toBe('none');
    expect(fixture.componentInstance.orden()).toBeNull();
  });

  it('con sinOrden queda como cabecera normal, sin botón ni aria-sort', () => {
    const fixture = TestBed.createComponent(AnfitrionComponent);
    fixture.detectChanges();
    const grupo = fixture.nativeElement.querySelectorAll('th')[1] as HTMLElement;
    expect(grupo.querySelector('button')).toBeNull();
    expect(grupo.getAttribute('aria-sort')).toBeNull();
    expect(grupo.textContent?.trim()).toBe('Grupo');
  });

  it('sin orden, al pasar el mouse muestra la flecha deshabilitada y al salir la quita', () => {
    const fixture = TestBed.createComponent(AnfitrionComponent);
    fixture.detectChanges();
    const th = fixture.nativeElement.querySelector('th') as HTMLElement;
    expect(th.querySelector('[data-orden-disponible]')).toBeNull();
    th.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    expect(th.querySelector('[data-orden-disponible]')).not.toBeNull();
    th.dispatchEvent(new MouseEvent('mouseleave'));
    fixture.detectChanges();
    expect(th.querySelector('[data-orden-disponible]')).toBeNull();
  });
});

import { TestBed } from '@angular/core/testing';

import { BreadcrumbComponent } from './breadcrumb.component';

describe('BreadcrumbComponent — ocultar al desplazar', () => {
  it('se pliega al desplazar el contenido y vuelve al regresar al inicio', () => {
    TestBed.configureTestingModule({ imports: [BreadcrumbComponent] });
    const fixture = TestBed.createComponent(BreadcrumbComponent);
    fixture.componentRef.setInput('items', [{ label: 'Tesorería' }]);
    fixture.componentRef.setInput('ocultarAlDesplazar', true);
    fixture.detectChanges();
    // Como en las plantillas: las migas van dentro de su cabecera y el contenido que se desplaza, fuera de ella.
    const cabecera = document.createElement('section');
    document.body.appendChild(cabecera);
    cabecera.appendChild(fixture.nativeElement);
    const contenido = document.createElement('div');
    contenido.style.cssText = 'height: 100px; overflow-y: auto';
    contenido.innerHTML = '<div style="height: 500px"></div>';
    document.body.appendChild(contenido);
    contenido.scrollTop = 50;
    contenido.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(fixture.nativeElement.hasAttribute('data-oculta')).toBeTrue();
    contenido.scrollTop = 0;
    contenido.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(fixture.nativeElement.hasAttribute('data-oculta')).toBeFalse();
    contenido.remove();
    cabecera.remove();
  });
});

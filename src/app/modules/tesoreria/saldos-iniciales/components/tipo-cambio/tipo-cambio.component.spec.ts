import { TestBed } from '@angular/core/testing';

import { tipoCambio } from '../../models/saldo-inicial.model';
import { TipoCambioComponent } from './tipo-cambio.component';

describe('TipoCambioComponent', () => {
  function crear(entradas: Record<string, unknown>) {
    const f = TestBed.createComponent(TipoCambioComponent);
    for (const [k, v] of Object.entries(entradas)) f.componentRef.setInput(k, v);
    f.detectChanges();
    return f;
  }

  it('usa el valor de la fecha del documento', () => {
    const c = crear({ fecha: '2026-07-14T12:00:00', proceso: 'traslado' }).componentInstance;
    expect(c.compra()).toBe(tipoCambio('USD', '2026-07-14').toFixed(2));
    expect(c.ayuda()).toBe('Tipo de cambio correspondiente a la fecha de traslado.');
  });

  it('sin fecha avisa que es el valor del día', () => {
    expect(crear({}).componentInstance.ayuda()).toBe('Tipo de cambio del día. Quedará fijo al grabar la solicitud.');
  });

  it('en lectura muestra texto, no campos', () => {
    const el = crear({ lectura: true }).nativeElement as HTMLElement;
    expect(el.querySelectorAll('siaf-input').length).toBe(0);
    expect(el.querySelectorAll('readonly-field').length).toBe(2);
  });
});

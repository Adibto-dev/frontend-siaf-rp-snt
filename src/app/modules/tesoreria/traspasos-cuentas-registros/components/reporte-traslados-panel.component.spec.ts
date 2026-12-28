import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CuentaTrasladoDetalle, ReporteTrasladosPanelComponent, TrasladoDetalle } from './reporte-traslados-panel.component';

const cuenta = (id: string, importe: string, consultada = false): CuentaTrasladoDetalle => ({
  id, descripcion: `Cuenta ${id}`, numero: `N-${id}`, saldoAnterior: 'S/ 0.00', importe, saldoFinal: 'S/ 0.00', consultada,
});
const comun = { fecha: '22/12/2026', secuencia: '000004', movimiento: 'TRL001', cuentaBancaria: 'CUT · 110 · PEN' };
const TRASLADOS: TrasladoDetalle[] = [
  { ...comun, id: 'a', numero: 'TR-006', rol: 'Destino', importe: '+ S/ 10.00',
    origen: { filas: [cuenta('1', 'S/ 6.00'), cuenta('2', 'S/ 4.00')], total: 'S/ 10.00' }, destino: { filas: [cuenta('9', 'S/ 10.00', true)], total: 'S/ 10.00' } },
  { ...comun, id: 'b', numero: 'TR-007', rol: 'Origen', importe: '− S/ 3.00',
    origen: { filas: [cuenta('9', 'S/ 3.00', true)], total: 'S/ 3.00' }, destino: { filas: [cuenta('5', 'S/ 3.00')], total: 'S/ 3.00' } },
];

describe('ReporteTrasladosPanelComponent', () => {
  let fixture: ComponentFixture<ReporteTrasladosPanelComponent>;
  const el = (): HTMLElement => fixture.nativeElement;
  const abrir = (traslados: TrasladoDetalle[]) => {
    fixture.componentRef.setInput('detalle', { cuenta: 'FONCOMUN', traslados });
    fixture.detectChanges();
  };

  beforeEach(() => { fixture = TestBed.createComponent(ReporteTrasladosPanelComponent); });

  it('muestra un traslado: cuenta consultada, origen antes que destino y total solo con más de una cuenta', () => {
    abrir(TRASLADOS);
    expect(el().querySelector('[data-cuenta-consultada]')!.textContent).toContain('Destino (crédito)');
    expect(el().querySelector('[data-importe-consultado]')!.textContent).toBe('+ S/ 10.00');
    const tablas = Array.from(el().querySelectorAll('[data-tabla]'));
    expect(tablas.map((t) => t.querySelector('h3')!.textContent)).toEqual(['Origen · Débito · 2', 'Destino · Crédito · 1']);
    expect(tablas.map((t) => t.querySelector('[data-total]')?.textContent)).toEqual(['S/ 10.00', undefined]);
    expect(el().querySelectorAll('[data-consultada]').length).toBe(1);
  });

  it('al elegir otro traslado cambia toda la ventana; al abrir otra fila vuelve al primero', () => {
    abrir(TRASLADOS);
    expect(fixture.componentInstance.opciones()[1].label).toBe('2 de 2 · TR-007 · 22/12/2026 · Origen');
    fixture.componentInstance.elegido.set('b');
    fixture.detectChanges();
    expect(el().querySelector('[data-importe-consultado]')!.textContent).toBe('− S/ 3.00');
    expect(el().querySelector('dl')!.textContent).toContain('TR-007');
    abrir([...TRASLADOS]);
    expect(el().querySelector('dl')!.textContent).toContain('TR-006');
  });

  it('con un solo traslado no hay selector, y «Volver al reporte» cierra', () => {
    let cerrado = false;
    fixture.componentInstance.closed.subscribe(() => (cerrado = true));
    abrir([TRASLADOS[0]]);
    const pie = el().querySelector('[data-side-panel-pie]')!;
    expect(pie.querySelector('siaf-input')).toBeNull();
    pie.querySelector('button')!.click();
    expect(cerrado).toBeTrue();
  });
});

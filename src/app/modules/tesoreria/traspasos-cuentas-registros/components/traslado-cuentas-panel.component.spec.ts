import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { TrasladosApiService } from '../api/traslados-api.service';
import { type OpcionesPanelCuentas, type RegistroConCuentas, TrasladoCuentasPanelComponent } from './traslado-cuentas-panel.component';

type Mov = RegistroConCuentas['movimientos'][number];
const mov = (n: number, naturaleza: 'Débito' | 'Crédito', importe: number): Mov =>
  ({ idCorrelativo: String(n).padStart(10, '0'), naturaleza, importe }) as Mov;
const registro = (movimientos: Mov[]): RegistroConCuentas => ({
  id: 'tr-prueba', secuencia: '000001', fechaRegistro: '2026-12-10T10:00:00', cuentaBancaria: '00000000000', moneda: 'PEN', total: 100, movimientos,
});

describe('TrasladoCuentasPanelComponent', () => {
  let fixture: ComponentFixture<TrasladoCuentasPanelComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TrasladoCuentasPanelComponent],
      providers: [{ provide: TrasladosApiService, useValue: { saldosAntes: () => of([{ idCorrelativo: '0000000001', saldoAntes: 500 }]) } }],
    });
    fixture = TestBed.createComponent(TrasladoCuentasPanelComponent);
  });

  const abrir = (movimientos: Mov[], opciones: Partial<OpcionesPanelCuentas> = {}) => {
    fixture.componentRef.setInput('opciones', opciones);
    fixture.componentRef.setInput('registro', registro(movimientos));
    fixture.detectChanges();
    return fixture.componentInstance.vista()!;
  };
  const desplegar = () => {
    document.querySelector<HTMLButtonElement>('[data-cuenta-principal] [aria-expanded="false"]')?.click();
    fixture.detectChanges();
  };

  it('un origen y varios destinos: el origen va en el desplegable y los destinos en el listado', () => {
    const v = abrir([mov(1, 'Débito', 100), mov(2, 'Crédito', 60), mov(3, 'Crédito', 40)]);
    expect(v.principal.rol).toBe('origen');
    expect(v.principal.saldoFinal).toBe('400.00');
    expect(v.lista.map((x) => x.id)).toEqual(['0000000002', '0000000003']);
  });

  it('varios orígenes y un destino: el destino va en el desplegable', () => {
    const v = abrir([mov(2, 'Débito', 60), mov(3, 'Débito', 40), mov(1, 'Crédito', 100)]);
    expect(v.principal.rol).toBe('destino');
    expect(v.principal.saldoFinal).toBe('600.00');
    expect(v.lista.length).toBe(2);
  });

  it('uno a uno: el origen en el desplegable; en Deducción, el destino', () => {
    const uno = [mov(2, 'Débito', 100), mov(1, 'Crédito', 100)];
    expect(abrir(uno).principal.rol).toBe('origen');
    expect(abrir(uno, { principalDestino: true }).principal.rol).toBe('destino');
  });

  it('procesamiento rechazado: el saldo final es igual al saldo de la cuenta', () => {
    const v = abrir([mov(1, 'Débito', 100), mov(2, 'Crédito', 100)], { procesamiento: { estado: 'Rechazado' } });
    expect(v.principal.saldoFinal).toBe('500.00');
  });

  it('el desplegable viene cerrado y el buscador se ve aunque haya una sola cuenta', () => {
    abrir([mov(1, 'Débito', 100), mov(2, 'Crédito', 100)]);
    expect(document.querySelector('[data-cuenta-principal] [aria-expanded]')?.getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector('siaf-form-table-search')).not.toBeNull();
  });

  it('muestra el motivo solo si el procesamiento fue rechazado', () => {
    const uno = [mov(1, 'Débito', 100), mov(2, 'Crédito', 100)];
    abrir(uno, { procesamiento: { estado: 'Procesado' } });
    desplegar();
    expect(document.querySelector('[data-procesamiento]')?.textContent).toContain('Procesado');
    expect(document.querySelector('[data-motivo-rechazo]')).toBeNull();
    abrir(uno, { procesamiento: { estado: 'Rechazado', motivo: 'MA-ERR-021 - Sin saldo' } });
    desplegar();
    expect(document.querySelector('[data-motivo-rechazo]')?.textContent).toContain('MA-ERR-021');
  });
});

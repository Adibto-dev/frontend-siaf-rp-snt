import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DateTimePickerComponent } from './date-time-picker.component';

describe('DateTimePickerComponent — elegir mes y año', () => {
  let fixture: ComponentFixture<DateTimePickerComponent>;
  const el = (): HTMLElement => fixture.nativeElement;
  const calendario = (): HTMLElement => el().querySelector<HTMLElement>('[role="dialog"]')!;
  const cabecera = (cual: 'mes' | 'anio'): HTMLButtonElement => calendario().querySelector<HTMLButtonElement>(`[data-cabecera="${cual}"]`)!;
  const opciones = (): HTMLButtonElement[] => Array.from(calendario().querySelectorAll<HTMLButtonElement>('[role="option"]'));
  const pulsar = (b: HTMLElement): void => {
    b.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [DateTimePickerComponent] }).compileComponents();
    fixture = TestBed.createComponent(DateTimePickerComponent);
    fixture.componentRef.setInput('label', 'Fecha');
    fixture.componentRef.setInput('value', '2026-03-15');
    fixture.detectChanges();
    pulsar(el().querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!);
  });

  it('abre en los días con mes y año como botones', () => {
    expect(cabecera('mes').textContent?.trim()).toBe('Marzo');
    expect(cabecera('anio').textContent?.trim()).toBe('2026');
    expect(opciones().length).toBe(0);
  });

  it('el mes muestra los 12 meses con el actual marcado y al elegir vuelve a los días de ese mes', () => {
    pulsar(cabecera('mes'));
    expect(opciones().map((o) => o.textContent?.trim())).toEqual([
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
    ]);
    expect(opciones()[2].getAttribute('aria-selected')).toBe('true');

    pulsar(opciones()[9]);
    expect(opciones().length).toBe(0);
    expect(cabecera('mes').textContent?.trim()).toBe('Octubre');
    expect(cabecera('anio').textContent?.trim()).toBe('2026');
  });

  it('el año muestra 12 años, las flechas dobles pasan de página y al elegir vuelve a los días', () => {
    pulsar(cabecera('anio'));
    const anios = (): string[] => opciones().map((o) => o.textContent!.trim());
    expect(anios()).toEqual(['2022', '2023', '2024', '2025', '2026', '2027', '2028', '2029', '2030', '2031', '2032', '2033']);
    expect(opciones()[4].getAttribute('aria-selected')).toBe('true');

    pulsar(calendario().querySelector<HTMLButtonElement>('[aria-label="Años siguientes"]')!);
    expect(anios()[0]).toBe('2034');

    pulsar(opciones().find((o) => o.textContent?.trim() === '2040')!);
    expect(opciones().length).toBe(0);
    expect(cabecera('anio').textContent?.trim()).toBe('2040');
    expect(cabecera('mes').textContent?.trim()).toBe('Marzo');
  });

  it('con minDate deshabilita los meses y años que terminan antes', () => {
    fixture.componentRef.setInput('minDate', '2026-03-10');
    fixture.detectChanges();

    pulsar(cabecera('mes'));
    expect(opciones().slice(0, 3).map((o) => o.disabled)).toEqual([true, true, false]);

    pulsar(calendario().querySelector<HTMLButtonElement>('[aria-label="Año anterior"]')!);
    expect(opciones().every((o) => o.disabled)).toBeTrue();
  });

  it('elegir un día sigue funcionando después de cambiar de mes', () => {
    let valor = '';
    fixture.componentInstance.valueChange.subscribe((v) => (valor = v));
    pulsar(cabecera('mes'));
    pulsar(opciones()[6]);
    const dia = Array.from(calendario().querySelectorAll<HTMLButtonElement>('.grid-cols-7 button')).find((b) => b.textContent?.trim() === '20' && !b.disabled)!;
    pulsar(dia);
    expect(valor).toBe('2026-07-20');
  });

  it('solo muestra los días del mes, en 6 semanas fijas con casillas vacías', () => {
    const casillas = calendario().querySelectorAll('.grid-cols-7:last-of-type > *');
    const dias = Array.from(calendario().querySelectorAll<HTMLButtonElement>('.grid-cols-7 button')).map((b) => b.textContent?.trim());
    expect(casillas.length).toBe(42);
    expect(dias[0]).toBe('01');
    expect(dias.length).toBe(31);
  });

  it('con maxDate deshabilita los días, meses y años posteriores', () => {
    fixture.componentRef.setInput('maxDate', '2026-03-20');
    fixture.detectChanges();
    const dia = (n: string) => Array.from(calendario().querySelectorAll<HTMLButtonElement>('.grid-cols-7 button')).find((b) => b.textContent?.trim() === n)!;
    expect(dia('20').disabled).toBeFalse();
    expect(dia('21').disabled).toBeTrue();
    pulsar(cabecera('mes'));
    expect(opciones()[2].disabled).toBeFalse();
    expect(opciones()[3].disabled).toBeTrue();
  });
});

@Component({
  standalone: true,
  imports: [DateTimePickerComponent],
  template: `<siaf-date-time-picker label="Fecha desde" [defaultToToday]="false" [minDate]="min()" maxDate="2026-12-31" [value]="valor()" (valueChange)="recibir($event)" />`,
})
class FormularioComponent {
  readonly valor = signal('');
  readonly min = signal('2026-01-10');
  readonly emitidos: string[] = [];
  recibir(v: string): void {
    this.emitidos.push(v);
    this.valor.set(v);
  }
}

describe('DateTimePickerComponent — escribir la fecha', () => {
  let fixture: ComponentFixture<FormularioComponent>;
  const campo = (): HTMLInputElement => fixture.nativeElement.querySelector('input');
  const boton = (): HTMLButtonElement => fixture.nativeElement.querySelector('button[aria-haspopup="dialog"]');
  const error = (): string => (campo().getAttribute('aria-invalid') ? fixture.nativeElement.querySelector('#' + campo().getAttribute('aria-describedby')).textContent.trim() : '');
  const evento = (e: Event, destino: HTMLElement = campo()): void => {
    destino.dispatchEvent(e);
    fixture.detectChanges();
  };
  const escribir = (texto: string, inputType = 'insertText'): void => {
    campo().value = texto;
    evento(new InputEvent('input', { inputType, bubbles: true }));
  };
  const salir = (): void => evento(new FocusEvent('blur'));

  beforeEach(() => {
    fixture = TestBed.createComponent(FormularioComponent);
    fixture.detectChanges();
  });

  it('al enfocar muestra el formato con la etiqueta arriba y no abre el calendario', () => {
    expect(campo().placeholder).toBe('');
    evento(new FocusEvent('focus'));
    campo().click();
    fixture.detectChanges();
    expect(campo().placeholder).toBe('DD/MM/AAAA');
    expect(campo().labels![0].textContent!.trim()).toBe('Fecha desde');
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    salir();
    expect(campo().placeholder).toBe('');
  });

  it('el botón abre el calendario y el día elegido se ve en el campo', () => {
    escribir('15032026');
    boton().click();
    fixture.detectChanges();
    const dias = Array.from(fixture.nativeElement.querySelectorAll('.grid-cols-7 button')) as HTMLButtonElement[];
    dias.find((d) => d.textContent!.trim() === '20')!.click();
    fixture.detectChanges();
    expect(campo().value).toBe('20/03/2026');
    expect(fixture.componentInstance.valor()).toBe('2026-03-20');
  });

  it('emite al completar una fecha válida, no antes', () => {
    escribir('1503');
    expect(campo().value).toBe('15/03/');
    expect(fixture.componentInstance.emitidos).toEqual([]);
    escribir('15/03/2026');
    expect(fixture.componentInstance.emitidos).toEqual(['2026-03-15']);
  });

  it('una fecha que no existe se conserva con su error al salir y deja el valor vacío', () => {
    escribir('15/03/2026');
    escribir('31/02/2026');
    expect(error()).toBe('');
    salir();
    expect(campo().value).toBe('31/02/2026');
    expect(error()).toContain('DD/MM/AAAA');
    expect(fixture.componentInstance.valor()).toBe('');
  });

  it('fuera de rango avisa el límite y se corrige sola si el rango cambia', async () => {
    escribir('05/01/2026');
    salir();
    expect(error()).toContain('desde el 10/01/2026');
    fixture.componentInstance.min.set('2026-01-01');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(error()).toBe('');
    expect(fixture.componentInstance.valor()).toBe('2026-01-05');
  });

  it('borrar todo deja el valor vacío sin error', () => {
    escribir('15/03/2026');
    escribir('', 'deleteContentBackward');
    salir();
    expect(fixture.componentInstance.valor()).toBe('');
    expect(error()).toBe('');
  });

  it('una fecha guardada fuera de rango no da error si no se toca', () => {
    fixture.componentInstance.valor.set('2025-05-05');
    fixture.detectChanges();
    salir();
    expect(campo().value).toBe('05/05/2025');
    expect(error()).toBe('');
  });
});

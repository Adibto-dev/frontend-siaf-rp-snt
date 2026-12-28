import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { TextFieldComponent } from './text-field.component';

describe('TextFieldComponent — type="decimal"', () => {
  let fixture: ComponentFixture<TextFieldComponent>;
  let component: TextFieldComponent;
  let emitido: (string | number | string[])[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TextFieldComponent] }).compileComponents();
    fixture = TestBed.createComponent(TextFieldComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('type', 'decimal');
    fixture.componentRef.setInput('label', 'Importe');
    fixture.detectChanges();

    emitido = [];
    component.valueChange.subscribe((v) => emitido.push(v));
  });

  function input(): HTMLInputElement {
    return fixture.debugElement.query(By.css('input')).nativeElement as HTMLInputElement;
  }

  /** Simula una pulsación: el navegador ya escribió el carácter en el DOM. */
  function teclear(texto: string): void {
    const el = input();
    el.value = texto;
    el.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  /** Reproduce el eco del padre: guarda el número y lo devuelve por [value]. */
  function ecoDelPadre(): void {
    const guardado = parseFloat(String(component.internalValue)) || 0;
    fixture.componentRef.setInput('value', guardado || '');
    fixture.detectChanges();
  }

  it('usa un input de texto con teclado numérico, no type=number', () => {
    // El type=number nativo devuelve "" en "10." y con coma: por eso no se usa.
    expect(input().type).toBe('text');
    expect(input().getAttribute('inputmode')).toBe('decimal');
  });

  it('ejemplo: sin etiqueta se ve en gris y no nombra al campo; con etiqueta no se usa', () => {
    fixture.componentRef.setInput('label', '');
    fixture.componentRef.setInput('ariaLabel', 'Importe 000062');
    fixture.componentRef.setInput('ejemplo', '0.00');
    fixture.detectChanges();
    expect(input().placeholder).toBe('0.00');
    expect(input().getAttribute('aria-label')).toBe('Importe 000062');

    fixture.componentRef.setInput('label', 'Importe');
    fixture.detectChanges();
    expect(input().placeholder).toBe('Importe');
  });

  it('deja escribir un importe con decimales de punta a punta', () => {
    input().dispatchEvent(new Event('focus'));

    for (const paso of ['1', '10', '10.', '10.5', '10.50']) {
      teclear(paso);
      // El eco del padre en cada tecla es justo lo que borraba el campo antes.
      ecoDelPadre();
      expect(input().value).toBe(paso);
    }

    expect(emitido[emitido.length - 1]).toBe('10.50');
  });

  it('el punto no vacía el campo (el bug original)', () => {
    input().dispatchEvent(new Event('focus'));
    teclear('10');
    ecoDelPadre();
    teclear('10.');
    ecoDelPadre();

    expect(input().value).toBe('10.');
  });

  it('acepta la coma del teclado numérico y la guarda como punto', () => {
    input().dispatchEvent(new Event('focus'));
    teclear('10,');

    expect(input().value).toBe('10.');

    teclear('10.5');
    expect(component.internalValue).toBe('10.5');
  });

  it('descarta letras y símbolos', () => {
    input().dispatchEvent(new Event('focus'));
    teclear('10a');
    expect(input().value).toBe('10');

    teclear('10-5');
    expect(input().value).toBe('105');
  });

  it('admite un solo separador decimal', () => {
    teclear('10.5.3');
    expect(input().value).toBe('10.53');
  });

  it('recorta a 2 decimales', () => {
    teclear('10.567');
    expect(input().value).toBe('10.56');
  });

  it('respeta un máximo de decimales distinto', () => {
    fixture.componentRef.setInput('decimals', 4);
    fixture.detectChanges();
    teclear('10.56789');

    expect(input().value).toBe('10.5678');
  });

  it('completa los decimales al salir del campo', () => {
    input().dispatchEvent(new Event('focus'));
    teclear('10');
    input().dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(component.internalValue).toBe('10.00');
    expect(emitido[emitido.length - 1]).toBe('10.00');
  });

  it('fuera del campo muestra el separador de miles y emite sin comas', () => {
    input().dispatchEvent(new Event('focus'));
    teclear('125000');
    input().dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(input().value).toBe('125,000.00');
    expect(emitido[emitido.length - 1]).toBe('125000.00');

    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(input().value).toBe('125000.00');
  });

  it('acepta un importe pegado con separador de miles', () => {
    input().dispatchEvent(new Event('focus'));
    teclear('1,250,000.50');
    expect(component.internalValue).toBe('1250000.50');
  });

  it('cierra un decimal a medio escribir', () => {
    input().dispatchEvent(new Event('focus'));
    teclear('10.5');
    input().dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(component.internalValue).toBe('10.50');
  });

  it('limpia un separador suelto', () => {
    input().dispatchEvent(new Event('focus'));
    teclear('.');
    input().dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(component.internalValue).toBe('');
  });

  it('conserva los decimales escritos aunque el padre devuelva el número redondo', () => {
    input().dispatchEvent(new Event('focus'));
    teclear('10.00');
    input().dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    // El padre guarda 10 (parseFloat) y lo devuelve: no debe borrar el ".00".
    fixture.componentRef.setInput('value', 10);
    fixture.detectChanges();

    expect(component.internalValue).toBe('10.00');
  });

  it('sí acepta un valor distinto que llega del padre', () => {
    fixture.componentRef.setInput('value', 250.75);
    fixture.detectChanges();

    expect(component.internalValue).toBe(250.75);
  });
});

describe('TextFieldComponent — otros tipos', () => {
  let fixture: ComponentFixture<TextFieldComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TextFieldComponent] }).compileComponents();
    fixture = TestBed.createComponent(TextFieldComponent);
  });

  it('text no filtra nada ni pone inputmode', () => {
    fixture.componentRef.setInput('type', 'text');
    fixture.detectChanges();

    const el = fixture.debugElement.query(By.css('input')).nativeElement as HTMLInputElement;
    el.value = 'abc.5,';
    el.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(el.value).toBe('abc.5,');
    expect(el.getAttribute('inputmode')).toBeNull();
  });

  it('number sigue siendo el input nativo (campos enteros)', () => {
    fixture.componentRef.setInput('type', 'number');
    fixture.detectChanges();

    const el = fixture.debugElement.query(By.css('input')).nativeElement as HTMLInputElement;
    expect(el.type).toBe('number');
  });

  it('correo se traduce a email', () => {
    fixture.componentRef.setInput('type', 'correo');
    fixture.detectChanges();

    const el = fixture.debugElement.query(By.css('input')).nativeElement as HTMLInputElement;
    expect(el.type).toBe('email');
  });

  it('select-multiple con selectAllLabel: valor en una línea, lista con casillas y «Seleccionar todo» marca las habilitadas', () => {
    const emitidos: unknown[] = [];
    fixture.componentInstance.valueChange.subscribe((v) => emitidos.push(v));
    fixture.componentRef.setInput('type', 'select-multiple');
    fixture.componentRef.setInput('label', 'Entidades');
    fixture.componentRef.setInput('selectAllLabel', 'Seleccionar todo');
    fixture.componentRef.setInput('options', [
      { label: 'MINCETUR', value: 'mincetur' },
      { label: 'IPD', value: 'ipd' },
    ]);
    fixture.componentRef.setInput('value', ['ipd']);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-resumen-multiple]')?.textContent?.trim()).toBe('IPD');
    expect(el.querySelector('[aria-label^="Quitar"]')).withContext('sin chips').toBeNull();

    el.querySelector<HTMLButtonElement>('button[aria-haspopup="listbox"]')!.click();
    fixture.detectChanges();
    const todo = el.querySelector<HTMLElement>('[data-seleccionar-todo]')!;
    expect(todo.textContent?.trim()).toBe('Seleccionar todo');
    todo.click();
    fixture.detectChanges();

    expect(emitidos.at(-1)).toEqual(['mincetur', 'ipd']);
    expect(el.querySelector('[data-resumen-multiple]')?.textContent?.trim()).toBe('MINCETUR, IPD');
    el.querySelector<HTMLElement>('[data-seleccionar-todo]')!.click();
    expect(emitidos.at(-1)).toEqual([]);
  });
});

describe('TextFieldComponent — deshabilitado (Figma «Input text, State=Disabled»)', () => {
  let fixture: ComponentFixture<TextFieldComponent>;
  const color = (variable: string): string => {
    const muestra = document.createElement('span');
    muestra.style.color = `var(${variable})`;
    document.body.appendChild(muestra);
    const valor = getComputedStyle(muestra).color;
    muestra.remove();
    return valor;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TextFieldComponent] }).compileComponents();
    fixture = TestBed.createComponent(TextFieldComponent);
    fixture.componentRef.setInput('label', 'Periodo');
    fixture.componentRef.setInput('disabled', true);
    document.body.appendChild(fixture.nativeElement);
  });

  afterEach(() => (fixture.nativeElement as HTMLElement).remove());

  it('con valor: el valor en neutral-medium y la etiqueta en neutral-low, no en gris disabled', () => {
    fixture.componentRef.setInput('value', '2026');
    fixture.detectChanges();
    const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
    expect(getComputedStyle(input).color).toBe(color('--sys-color-text-neutral-medium'));
    expect(fixture.componentInstance.labelClass).toContain('--sys-color-text-neutral-low');
  });

  it('select con valor: el valor en neutral-medium; sin valor, el placeholder sigue en gris disabled', () => {
    fixture.componentRef.setInput('type', 'select');
    fixture.componentRef.setInput('options', [{ value: '1', label: '1 - Saldos iniciales' }]);
    fixture.componentRef.setInput('value', '1');
    fixture.detectChanges();
    const texto = (): HTMLElement => (fixture.nativeElement as HTMLElement).querySelector('button > span')!;
    expect(getComputedStyle(texto()).color).toBe(color('--sys-color-text-neutral-medium'));

    fixture.componentRef.setInput('value', '');
    fixture.detectChanges();
    expect(getComputedStyle(texto()).color).toBe(color('--sys-color-text-neutral-disabled'));
  });
});

describe('TextFieldComponent — [readonly] (Figma «Readonly forms»)', () => {
  let fixture: ComponentFixture<TextFieldComponent>;
  const el = (): HTMLElement => fixture.nativeElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TextFieldComponent] }).compileComponents();
    fixture = TestBed.createComponent(TextFieldComponent);
    fixture.componentRef.setInput('readonly', true);
  });

  it('pinta readonly-field sin input ni contenedor de edición', () => {
    fixture.componentRef.setInput('label', 'Periodo');
    fixture.componentRef.setInput('value', '2026');
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect(el().querySelector('input')).toBeNull();
    expect(el().querySelector('readonly-field')!.textContent).toContain('2026');
  });

  it('select: muestra la etiqueta de la opción; select múltiple: chips', () => {
    fixture.componentRef.setInput('type', 'select');
    fixture.componentRef.setInput('options', [{ value: '1', label: '1 - Saldos iniciales' }]);
    fixture.componentRef.setInput('value', '1');
    fixture.detectChanges();
    expect(el().querySelector('[data-valor]')!.textContent!.trim()).toBe('1 - Saldos iniciales');

    fixture.componentRef.setInput('type', 'select-multiple');
    fixture.componentRef.setInput('options', [{ value: 'GN', label: 'Nacional' }, { value: 'GR', label: 'Regional' }]);
    fixture.componentRef.setInput('value', ['GN', 'GR']);
    fixture.detectChanges();
    expect(Array.from(el().querySelectorAll('li')).map((li) => li.textContent!.trim())).toEqual(['Nacional', 'Regional']);
  });

  it('importe (decimal) alineado a la derecha', () => {
    fixture.componentRef.setInput('type', 'decimal');
    fixture.componentRef.setInput('value', '1250.50');
    fixture.detectChanges();
    expect(el().querySelector('[data-valor]')!.classList).toContain('text-right');
  });
});

describe('TextFieldComponent — en una celda de tabla (sin label)', () => {
  it('no muestra etiqueta ni placeholder y se nombra con ariaLabel', async () => {
    await TestBed.configureTestingModule({ imports: [TextFieldComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TextFieldComponent);
    fixture.componentRef.setInput('type', 'decimal');
    fixture.componentRef.setInput('ariaLabel', 'Importe 000001');
    fixture.componentRef.setInput('value', 150);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input')!;
    expect(input.getAttribute('aria-label')).toBe('Importe 000001');
    expect(input.placeholder).toBe('');
    expect(el.querySelector('.siaf-text-caption-1-medium')).toBeNull();
  });
});

describe('TextFieldComponent — lista del select flotante', () => {
  it('se ubica con position fixed bajo el campo y abre hacia arriba si abajo no hay espacio', async () => {
    await TestBed.configureTestingModule({ imports: [TextFieldComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TextFieldComponent);
    fixture.componentRef.setInput('type', 'select');
    fixture.componentRef.setInput('label', 'Naturaleza');
    fixture.componentRef.setInput('options', [{ label: 'Crédito', value: 'Crédito' }]);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();

    const campo = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[aria-haspopup="listbox"]')!;
    const caja = (top: number) => spyOn(campo, 'getBoundingClientRect').and.returnValue(
      { top, bottom: top + 40, left: 10, width: 200, right: 210, height: 40, x: 10, y: top, toJSON: () => ({}) } as DOMRect);

    const espia = caja(100);
    fixture.componentInstance.toggleSelect();
    expect(fixture.componentInstance.menuPos?.top).toBe(144);
    fixture.componentInstance.closeSelect();
    expect(fixture.componentInstance.menuPos).toBeNull();

    espia.and.returnValue({ top: window.innerHeight - 50, bottom: window.innerHeight - 10, left: 10, width: 200 } as DOMRect);
    fixture.componentInstance.toggleSelect();
    expect(fixture.componentInstance.menuPos?.bottom).toBe(54);
    fixture.componentInstance.closeSelect();
    fixture.nativeElement.remove();
  });
});

describe('TextFieldComponent — foco del select', () => {
  it('cerrado, el borde azul solo sale con teclado (focus-visible); abierto, queda marcado', async () => {
    await TestBed.configureTestingModule({ imports: [TextFieldComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TextFieldComponent);
    fixture.componentRef.setInput('type', 'select');
    fixture.componentRef.setInput('autoSuccess', false);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    expect(c.controlClass).not.toMatch(/(^| )focus(-within)?:/);
    expect(c.controlClass).toContain('focus-visible:border-2');
    c.selectOpen = true;
    expect(c.controlClass).toContain('border-2 border-[var(--sys-color-border-states-focus)]');
    c.selectOpen = false;
  });
});

describe('TextFieldComponent — select con buscador (searchable)', () => {
  let fixture: ComponentFixture<TextFieldComponent>;
  let component: TextFieldComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TextFieldComponent] }).compileComponents();
    fixture = TestBed.createComponent(TextFieldComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('type', 'select');
    fixture.componentRef.setInput('label', 'Beneficiario');
    fixture.componentRef.setInput('searchable', true);
    fixture.componentRef.setInput('options', [
      { label: '0009 - M. de Economía y Finanzas', value: '0009' },
      { label: '0447 - Gobierno Regional de Cusco', value: '0447' },
    ]);
    fixture.detectChanges();
    component.toggleSelect();
    fixture.detectChanges();
  });

  function buscar(texto: string): void {
    const el = fixture.debugElement.query(By.css('[data-buscador-select]')).nativeElement as HTMLInputElement;
    el.value = texto;
    el.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('filtra las opciones sin tildes ni mayúsculas', () => {
    buscar('ECONOMIA');
    const opciones = fixture.debugElement.queryAll(By.css('[role="option"]'));
    expect(opciones.length).toBe(1);
    expect(opciones[0].nativeElement.textContent).toContain('Economía');
  });

  it('sin coincidencias muestra «Sin resultados» y al cerrar se limpia la búsqueda', () => {
    buscar('zzz');
    expect(fixture.debugElement.query(By.css('[data-sin-resultados]'))).toBeTruthy();
    component.closeSelect();
    expect(component.busqueda).toBe('');
  });
});

describe('TextFieldComponent — select-multiple con buscador (searchable)', () => {
  it('filtra las opciones y conserva las etiquetas elegidas', () => {
    TestBed.configureTestingModule({ imports: [TextFieldComponent] });
    const fixture = TestBed.createComponent(TextFieldComponent);
    fixture.componentRef.setInput('type', 'select-multiple');
    fixture.componentRef.setInput('label', 'Entidad');
    fixture.componentRef.setInput('searchable', true);
    fixture.componentRef.setInput('value', ['0057']);
    fixture.componentRef.setInput('options', [
      { label: '0009 - M. de Economía y Finanzas', value: '0009' },
      { label: '0057 - SUNAT', value: '0057' },
    ]);
    fixture.detectChanges();
    fixture.componentInstance.toggleSelect();
    fixture.detectChanges();
    const el = fixture.debugElement.query(By.css('[data-buscador-select]')).nativeElement as HTMLInputElement;
    el.value = 'economia';
    el.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.debugElement.queryAll(By.css('[role="option"]')).length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('0057 - SUNAT');
  });
});

describe('TextFieldComponent — lineamiento del buscador (más de 6 opciones)', () => {
  function abrir(cantidad: number, elegido = ''): ComponentFixture<TextFieldComponent> {
    TestBed.configureTestingModule({ imports: [TextFieldComponent] });
    const fixture = TestBed.createComponent(TextFieldComponent);
    fixture.componentRef.setInput('type', 'select');
    fixture.componentRef.setInput('label', 'Ámbito');
    fixture.componentRef.setInput('options', Array.from({ length: cantidad }, (_, i) => ({ label: `Opción ${i + 1}`, value: `${i + 1}` })));
    fixture.componentRef.setInput('value', elegido);
    fixture.detectChanges();
    fixture.componentInstance.toggleSelect();
    fixture.detectChanges();
    return fixture;
  }

  it('con 6 opciones no hay buscador; con 7 aparece en un solo panel con la lista', () => {
    expect(abrir(6).debugElement.query(By.css('[data-buscador-select]'))).toBeNull();
    TestBed.resetTestingModule();
    const conSiete = abrir(7);
    const panel = conSiete.debugElement.query(By.css('[data-panel-select]')).nativeElement as HTMLElement;
    expect(panel.querySelector('[data-buscador-select]')).toBeTruthy();
    expect(panel.querySelector('[role="listbox"]')?.className).not.toContain('shadow');
  });

  it('la opción elegida queda marcada en la lista y sigue marcada al buscarla', () => {
    const fixture = abrir(8, '5');
    const buscador = fixture.debugElement.query(By.css('[data-buscador-select]')).nativeElement as HTMLInputElement;
    buscador.value = 'opción 5';
    buscador.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const opcion = fixture.debugElement.query(By.css('[role="option"]')).nativeElement as HTMLElement;
    expect(opcion.getAttribute('aria-selected')).toBe('true');
  });
});

describe('TextFieldComponent — maxDigitos', () => {
  it('admite solo dígitos hasta el máximo y no separa los miles', () => {
    TestBed.configureTestingModule({ imports: [TextFieldComponent] });
    const fixture = TestBed.createComponent(TextFieldComponent);
    fixture.componentRef.setInput('label', 'Año');
    fixture.componentRef.setInput('maxDigitos', 4);
    fixture.detectChanges();
    const emitido: unknown[] = [];
    fixture.componentInstance.valueChange.subscribe((v) => emitido.push(v));
    const input = fixture.debugElement.query(By.css('input')).nativeElement as HTMLInputElement;
    input.value = '20a2-75';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(input.value).toBe('2027');
    expect(emitido).toEqual(['2027']);
    expect(input.getAttribute('inputmode')).toBe('numeric');
  });
});

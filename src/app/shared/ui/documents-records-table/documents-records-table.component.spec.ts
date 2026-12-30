import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ESPERA_AL_SALIR_MS } from '../tooltip/tooltip.directive';
import { DocumentsRecordsTableComponent } from './documents-records-table.component';
import type { DocumentsRecordsColumn, DocumentsRecordsRow } from '../../types/documents-records.types';

/** N° de documento largo: el formato real del sistema, que se corta en la columna. */
const NUMERO_LARGO = 'SCMPC-SPC-0001-2026-MEF-DGCP-UNIDAD-EJECUTORA-DE-PRUEBA-MUY-LARGA';

describe('DocumentsRecordsTableComponent — tooltip de textos truncados', () => {
  let fixture: ComponentFixture<DocumentsRecordsTableComponent>;

  const columns: DocumentsRecordsColumn[] = [
    { key: 'document', label: 'N° Documento', visibility: 'visible', group: 'default', widthClass: 'w-[440px]', kind: 'document-link' },
    { key: 'entidad', label: 'Entidad', visibility: 'visible', group: 'default' }
  ];

  const rows: DocumentsRecordsRow[] = [{ number: '1', document: NUMERO_LARGO, entidad: NUMERO_LARGO }];

  beforeEach(async () => {
    // El tooltip por hover solo actúa en dispositivos con hover real, y un
    // Chrome headless sin puntero (el del CI en Linux) reporta `hover: none`.
    // Forzamos la consulta para que estos specs no dependan del entorno.
    spyOn(window, 'matchMedia').and.returnValue({ matches: true } as MediaQueryList);

    await TestBed.configureTestingModule({
      imports: [DocumentsRecordsTableComponent],
      providers: [provideRouter([]), provideHttpClient()]
    }).compileComponents();

    fixture = TestBed.createComponent(DocumentsRecordsTableComponent);
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('rows', rows);
    fixture.componentRef.setInput('documentRoute', () => '/');
    // El host debe estar en el layout real para que scrollWidth/clientWidth midan.
    fixture.nativeElement.style.width = '320px';
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    document.querySelectorAll('[role="tooltip"]').forEach((t) => t.remove());
    fixture.nativeElement.remove();
  });

  function tooltipVisible(): HTMLElement | null {
    return document.body.querySelector('[role="tooltip"]');
  }

  it('una descripción larga se corta en la tercera línea y se lee entera en el tooltip', () => {
    const larga = 'Fondo de Compensación Regional – GOBIERNO REGIONAL DEL DEPARTAMENTO DE CUSCO '.repeat(4).trim();
    fixture.componentRef.setInput('columns', [
      { key: 'descripcion', label: 'Descripción', visibility: 'visible', group: 'default', widthClass: 'w-[200px] min-w-[200px]' },
      { key: 'estado', label: 'Estado de procesamiento', visibility: 'visible', group: 'default' },
    ]);
    fixture.componentRef.setInput('rows', [{ number: '1', descripcion: larga, estado: 'Activo' }]);
    fixture.detectChanges();
    const [texto, unaLinea]: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('tbody td > span'));
    expect(texto.clientHeight).toBeGreaterThan(unaLinea.clientHeight * 2);
    expect(texto.clientHeight).toBeLessThanOrEqual(unaLinea.clientHeight * 3 + 1);
    expect(texto.scrollHeight).toBeGreaterThan(texto.clientHeight);

    texto.dispatchEvent(new MouseEvent('mouseenter'));
    expect(tooltipVisible()?.textContent).toBe(larga);

    const titulos: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('th button > span'));
    expect(titulos.map((t) => t.classList.contains('truncate'))).toEqual([true, true]);
  });

  it('muestra el N° de documento completo al pasar el mouse sobre el enlace truncado', () => {
    const enlace: HTMLElement = fixture.nativeElement.querySelector('a');
    expect(enlace.scrollWidth).toBeGreaterThan(enlace.clientWidth);

    enlace.dispatchEvent(new MouseEvent('mouseenter'));

    expect(tooltipVisible()?.textContent).toBe(NUMERO_LARGO);
  });

  it('muestra el contenido completo de una celda de texto truncada', () => {
    // La tabla usa table-layout automático: la celda solo se trunca si algo
    // le pone tope de ancho (como el max-w del enlace de documento).
    const celda: HTMLElement = fixture.nativeElement.querySelector('tbody span.truncate');
    (celda.closest('td') as HTMLElement).style.maxWidth = '80px';

    celda.dispatchEvent(new MouseEvent('mouseenter'));

    expect(tooltipVisible()?.textContent).toBe(NUMERO_LARGO);
  });

  it('no muestra tooltip cuando el texto entra completo', () => {
    fixture.componentRef.setInput('rows', [{ number: '1', document: 'A-1', entidad: 'B' }]);
    fixture.detectChanges();

    fixture.nativeElement.querySelector('a').dispatchEvent(new MouseEvent('mouseenter'));

    expect(tooltipVisible()).toBeNull();
  });

  it('oculta el tooltip al salir el mouse, tras la espera que permite llevar el puntero al globo', fakeAsync(() => {
    const enlace: HTMLElement = fixture.nativeElement.querySelector('a');

    enlace.dispatchEvent(new MouseEvent('mouseenter'));
    enlace.dispatchEvent(new MouseEvent('mouseleave'));
    tick(ESPERA_AL_SALIR_MS);

    expect(tooltipVisible()).toBeNull();
  }));
});

describe('DocumentsRecordsTableComponent — cabecera agrupada', () => {
  it('con headerGroup arma dos filas: el grupo con colspan y las columnas sueltas con rowspan', async () => {
    await TestBed.configureTestingModule({ imports: [DocumentsRecordsTableComponent], providers: [provideRouter([]), provideHttpClient()] }).compileComponents();
    const fixture = TestBed.createComponent(DocumentsRecordsTableComponent);
    fixture.componentRef.setInput('activeTab', 'records');
    fixture.componentRef.setInput('columns', [
      { key: 'sec', label: 'Sec.', visibility: 'visible', group: 'default' },
      { key: 'numero', label: 'Número', visibility: 'visible', group: 'default', headerGroup: 'Cuenta bancaria' },
      { key: 'moneda', label: 'Moneda', visibility: 'visible', group: 'default', headerGroup: 'Cuenta bancaria' },
    ] as DocumentsRecordsColumn[]);
    fixture.componentRef.setInput('rows', [{ sec: '000001', numero: '11040103570200000000', moneda: 'PEN' }]);
    fixture.detectChanges();

    const filas = fixture.nativeElement.querySelectorAll('thead tr') as NodeListOf<HTMLTableRowElement>;
    expect(filas.length).toBe(2);
    const arriba = Array.from(filas[0].cells).map((c) => [c.textContent!.trim(), c.rowSpan, c.colSpan]);
    expect(arriba).toEqual([['', 2, 1], ['Sec.', 2, 1], ['Cuenta bancaria', 1, 2], ['', 2, 1]]);
    expect(Array.from(filas[1].cells).map((c) => c.textContent!.trim())).toEqual(['Número', 'Moneda']);
    expect(filas[0].cells[2].getAttribute('scope')).toBe('colgroup');
    // Líneas del grupo, solo en la cabecera: abajo y a los lados del título, y a los lados de sus columnas.
    const grupo = filas[0].cells[2];
    expect(grupo.classList).toContain('siaf-table-th--grupo');
    const [numero, moneda] = Array.from(filas[1].cells);
    expect(numero.classList).toContain('siaf-table-th--grupo-inicio');
    expect(numero.classList).not.toContain('siaf-table-th--grupo-fin');
    expect(moneda.classList).toContain('siaf-table-th--grupo-fin');
    expect(filas[0].cells[1].className).not.toContain('siaf-table-th--grupo');
    expect(fixture.nativeElement.querySelectorAll('tbody td').length).withContext('checkbox + 3 columnas + historial').toBe(5);
  });

  it('en Registros cada fila tiene su checkbox y lo marca (para exportar)', async () => {
    await TestBed.configureTestingModule({ imports: [DocumentsRecordsTableComponent], providers: [provideRouter([]), provideHttpClient()] }).compileComponents();
    const fixture = TestBed.createComponent(DocumentsRecordsTableComponent);
    fixture.componentRef.setInput('activeTab', 'records');
    fixture.componentRef.setInput('columns', [{ key: 'a', label: 'A', visibility: 'visible', group: 'default' }] as DocumentsRecordsColumn[]);
    const fila = { a: '1' };
    fixture.componentRef.setInput('rows', [fila]);
    fixture.detectChanges();
    const cambios: unknown[] = [];
    fixture.componentInstance.selectionChanged.subscribe((c) => cambios.push(c));
    const checkbox = fixture.nativeElement.querySelector('tbody input[type="checkbox"]') as HTMLInputElement;
    expect(checkbox.disabled).toBeFalse();
    checkbox.click();
    expect(cambios).toEqual([jasmine.objectContaining({ row: fila, selected: true })]);
  });

  it('sin headerGroup la cabecera sigue en una fila', async () => {
    await TestBed.configureTestingModule({ imports: [DocumentsRecordsTableComponent], providers: [provideRouter([]), provideHttpClient()] }).compileComponents();
    const fixture = TestBed.createComponent(DocumentsRecordsTableComponent);
    fixture.componentRef.setInput('columns', [{ key: 'a', label: 'A', visibility: 'visible', group: 'default' }] as DocumentsRecordsColumn[]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('thead tr').length).toBe(1);
    expect(fixture.nativeElement.querySelector('thead th').hasAttribute('rowspan')).toBeFalse();
  });
});

describe('DocumentsRecordsTableComponent — acciones por fila', () => {
  async function crear(tab: 'records' | 'documents') {
    await TestBed.configureTestingModule({ imports: [DocumentsRecordsTableComponent], providers: [provideRouter([]), provideHttpClient()] }).compileComponents();
    const fixture = TestBed.createComponent(DocumentsRecordsTableComponent);
    fixture.componentRef.setInput('activeTab', tab);
    fixture.componentRef.setInput('columns', [{ key: 'sec', label: 'Sec.', visibility: 'visible', group: 'default' }] as DocumentsRecordsColumn[]);
    fixture.componentRef.setInput('rows', [{ sec: '1', sustento: 'a.pdf' }, { sec: '2' }]);
    fixture.componentRef.setInput('rowActions', [
      { id: 'sustento', icon: 'description', label: 'Ver documento de sustento', disabled: (r: DocumentsRecordsRow) => !r['sustento'] },
      { id: 'cuentas', icon: 'table_view', label: 'Ver saldos iniciales libretas' },
    ]);
    fixture.detectChanges();
    return fixture;
  }

  it('en Registros pinta las acciones antes del historial y deshabilita la que corresponde', async () => {
    const fixture = await crear('records');
    const emitidas: string[] = [];
    fixture.componentInstance.rowActionTriggered.subscribe((e) => emitidas.push(`${e.actionId}:${e.row['sec']}`));
    const filas = fixture.nativeElement.querySelectorAll('tbody tr') as NodeListOf<HTMLTableRowElement>;
    const botones = (i: number) => Array.from(filas[i].querySelectorAll('button')) as HTMLButtonElement[];
    expect(botones(0).map((b) => b.getAttribute('aria-label'))).toEqual(['Ver documento de sustento', 'Ver saldos iniciales libretas', 'Ver historial del registro']);
    expect(botones(0)[0].disabled).toBeFalse();
    expect(botones(1)[0].disabled).withContext('sin sustento').toBeTrue();
    expect(getComputedStyle(botones(1)[0]).cursor).toBe('not-allowed');
    botones(0)[0].click();
    botones(1)[1].click();
    botones(1)[0].click();
    expect(emitidas).toEqual(['sustento:1', 'cuentas:2']);
  });

  it('en Documentos no pinta las acciones de Registros', async () => {
    const fixture = await crear('documents');
    const fila = fixture.nativeElement.querySelector('tbody tr') as HTMLElement;
    expect(fila.querySelectorAll('td:last-child button').length).toBe(1);
  });
});

describe('DocumentsRecordsTableComponent — columnas fijas (stickyRight)', () => {
  it('fija las últimas columnas a la derecha de las acciones y su cabecera de grupo', () => {
    TestBed.configureTestingModule({ imports: [DocumentsRecordsTableComponent], providers: [provideRouter([]), provideHttpClient()] });
    const fixture = TestBed.createComponent(DocumentsRecordsTableComponent);
    fixture.componentRef.setInput('activeTab', 'records');
    fixture.componentRef.setInput('rowActions', [{ id: 'cuentas', icon: 'account_tree', label: 'Ver cuentas' }]);
    fixture.componentRef.setInput('columns', [
      { key: 'a', label: 'A', visibility: 'visible', group: 'default', widthClass: 'w-[200px]' },
      { key: 'b', label: 'B', visibility: 'visible', group: 'default', widthClass: 'w-[150px]', headerGroup: 'Importe', stickyRight: true },
      { key: 'c', label: 'C', visibility: 'visible', group: 'default', widthClass: 'w-[160px]', headerGroup: 'Importe', stickyRight: true },
    ]);
    fixture.componentRef.setInput('rows', [{ a: '1', b: '2', c: '3' }]);
    fixture.detectChanges();
    const celdas = fixture.nativeElement.querySelectorAll('tbody td') as NodeListOf<HTMLElement>;
    // Acciones: 24 + 2 íconos × 32 + 8 = 96 px.
    expect(celdas[3].style.right).toBe('96px');
    expect(celdas[2].style.right).toBe('256px');
    expect(celdas[2].classList).toContain('siaf-table-sticky-cell--borde');
    expect(celdas[1].style.right).toBe('');
    const grupo = fixture.nativeElement.querySelector('th[scope="colgroup"]') as HTMLElement;
    expect(grupo.style.right).toBe('96px');
  });
});

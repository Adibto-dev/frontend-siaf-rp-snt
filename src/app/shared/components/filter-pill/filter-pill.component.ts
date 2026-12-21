import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Injector, Input, Output, afterNextRender, inject, signal } from '@angular/core';

import { FocoDirective } from '../../ui/foco/foco.directive';
import { MenuComponent, MenuItem } from '../../ui/menu/menu.component';
import { TagComponent } from '../../ui/tag/tag.component';
import { TooltipDirective } from '../../ui/tooltip/tooltip.directive';
import { IconComponent } from '../../ui/icon/icon.component';

/** Con más opciones que esto, la píldora muestra un buscador sobre el menú. */
/** Mismo lineamiento que los select (`UMBRAL_BUSCADOR_SELECT`): con más de 6 opciones aparece el buscador. */
export const UMBRAL_BUSCADOR = 6;

const sinTildes = (t: string): string => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface FilterPillOption {
  label: string;
  value: string;
  /** Segunda línea de la opción (p. ej. el código debajo del nombre); también se busca por ella. */
  descripcion?: string;
}

/**
 * Píldora dropdown de filtro, dibujada con `siaf-tag` en variante `filter` (Figma «Filter tags»), con dos estados:
 *
 * 1. **Sin valor** — tag sin elegir con `Label ▾`. Al pulsarlo abre el menú.
 * 2. **Con valor** — tag elegido con `✓ Label: valor ✕`. La × limpia; pulsar el tag vuelve a abrir el menú.
 *
 * La × es un botón al lado del tag, dentro del mismo borde (no un control dentro del botón).
 *
 * Reemplaza el patrón inline repetido 4 veces en
 * `siaf-documents-records-page` (filtros Estado, Tipo de acción,
 * Es imputable, Naturaleza) y es el que vamos a usar en las
 * próximas pantallas de "Consultas y reportes …".
 *
 * Las opciones se muestran con `siaf-menu` compact (320 px; 400 px con buscador, para leer código y nombre) con alto máximo (`maxHeight`, 280 px: la lista se
 * desplaza). Con más de 6 opciones (o `searchable`), arriba del menú va solo un buscador (lupa, sin etiqueta) que
 * filtra sin tildes ni mayúsculas, con «Sin resultados» si nada coincide. Abierto con el teclado, el foco entra en el
 * primer control (el buscador o la primera opción); Escape o pulsar fuera cierra.
 *
 * @usar
 * - Para filtros rápidos de un campo con pocas opciones sobre una grilla: Estado y Tipo de acción en la bandeja y en
 *   la pestaña Documentos, y los filtros que configura cada módulo en Registros.
 * - En los resultados de Consultas y reportes: Naturaleza y Es imputable (plan de cuentas), Tipo de acción (asiento
 *   de ajuste), Estados y Vigencia (catálogo de tipos de asiento).
 * - Cuando el valor elegido debe verse en la propia píldora («Estado: Aprobado») y limpiarse con su ×.
 * @evitar
 * - Para condiciones compuestas (campo, condición y valor): `siaf-custom-filter`.
 * - Para elegir varias opciones en un formulario: `siaf-input` con `type="select-multiple"`. En una barra de filtros
 *   rápidos, la píldora con `multiple` (menú con casillas, «Concepto: 2 seleccionados»).
 * - Para esconder un filtro que todavía no aplica: dejarlo visible con `disabled` y explicarlo con `disabledHint` (la
 *   barra no cambia de tamaño).
 * - Como campo de formulario con etiqueta y error: `siaf-input` con `type="select"`.
 * @teclado
 * - **Tab**: enfoca la píldora; con un valor elegido, también su × («Quitar filtro …»).
 * - **Enter / Espacio**: abren o cierran el menú; al abrir, el foco pasa a la primera opción. Sobre la ×, limpian
 *   el filtro y el foco queda en la píldora.
 * - **Escape**: cierra el menú y el foco vuelve a la píldora; salir del menú con Tab también lo cierra. Dentro del
 *   menú, flechas, Inicio, Fin, Enter y Espacio siguen `siaf-menu`.
 * @accesibilidad
 * - **4.1.2 Nombre, función y valor (A)**: el tag es un `<button>` con `aria-haspopup="menu"` y `aria-expanded`, con y
 *   sin valor, y el menú toma `label` como nombre; con valor, la × es otro `<button>` a su lado, «Quitar filtro …».
 * - **2.4.3 Orden del foco (A)**: con `siafFoco`, al abrir el foco entra en la primera opción (con o sin valor) y al
 *   elegir, limpiar, cerrar con Escape o salir con Tab vuelve a la píldora.
 * - **1.4.1 Uso del color (A)**: con valor no depende del color: suma el ícono check y el texto «Etiqueta: valor».
 * - **1.4.3 Contraste mínimo (AA)**: sin valor, `text-neutral-medium` sobre la superficie (14.53:1 / 12.87:1); con
 *   valor, `text-neutral-activated` sobre la capa `bg-states-light-selected` (7.69:1 / 17.15:1).
 * - **Pendiente · 1.4.11 Contraste no textual (AA)**: el borde sin valor es `border-states-enabled` (2.44:1 / 2.59:1)
 *   y el borde con valor, `border-states-active`, baja a 2.02:1 en oscuro.
 * - **2.4.7 Foco visible (AA)**: el tag y la × muestran el anillo del kit de `siaf-tag` (2 px `border-states-focus`);
 *   las opciones, el contorno interior azul de `siaf-menu`.
 * - **Pendiente · 2.5.8 Tamaño del objetivo (AA)**: la píldora mide 32 px de alto, pero la × mide 20 × 20 px, pegada
 *   al botón del tag, sin el espacio libre que pide la excepción.
 */
@Component({
  selector: 'siaf-filter-pill',
  standalone: true,
  imports: [FocoDirective, IconComponent, MenuComponent, TagComponent, TooltipDirective],
  template: `
    <div class="relative inline-flex">
      <!-- Deshabilitada: el botón no recibe el cursor; una capa encima muestra por qué. -->
      @if (disabled && disabledHint) {
        <span class="absolute inset-0 z-10 cursor-not-allowed" [siafTooltip]="disabledHint" tooltipMode="always"></span>
      }
      <!-- Figma «Filter tags»: siaf-tag filter. Con valor, la × (botón aparte) reemplaza a la flecha. -->
      <siaf-tag
        variant="filter"
        [selected]="tieneValor"
        [disabled]="disabled"
        [expanded]="menuOpen()"
        [removable]="tieneValor && !disabled"
        [removeLabel]="'Quitar filtro ' + label"
        (clicked)="toggleMenu()"
        (removed)="clear($event)"
      >{{ tieneValor ? label + ': ' + selectedLabel : label }}</siaf-tag>

      @if (menuOpen()) {
        <button
          class="fixed inset-0 z-20 cursor-default bg-transparent"
          type="button"
          data-capa-cierre tabindex="-1" aria-hidden="true" (mousedown)="$event.preventDefault()"
          (click)="closeMenu()"
        ></button>
        <!-- Las opciones son siaf-menu compact: su diseño (Figma UI KIT «menus») se cambia en un solo lugar. -->
        <div class="absolute left-0 top-10 z-30" siafFoco [siafFocoAtrapar]="false" (siafFocoSalida)="closeMenu()" (click)="$event.stopPropagation()">
          @if (conBuscador) {
            <!-- Listas largas: un solo panel con el buscador fijo arriba, una línea y el menú que se desplaza debajo. -->
            <div class="w-[400px] max-w-[calc(100vw-32px)] overflow-hidden rounded-siaf-md bg-[var(--sys-color-bg-surfaces-surface-highest)] shadow-siaf-elevation-8" data-panel-filtro>
              <div class="border-b border-[var(--sys-color-divider-default)] p-siaf-xs">
              <!-- Solo el buscador (sin etiqueta): lupa, texto de ayuda y «Limpiar búsqueda». -->
              <div class="flex items-center gap-siaf-xs rounded-siaf-sm border border-[var(--sys-color-border-states-enabled)] px-siaf-xs focus-within:border-[var(--sys-color-border-states-focus)]">
                <siaf-icon class="shrink-0 text-[var(--sys-color-text-neutral-medium)]" name="search" [size]="20" />
                <input
                  class="siaf-text-body-2 h-10 min-w-0 flex-1 bg-transparent text-text outline-none placeholder:text-[var(--sys-color-text-neutral-low)]"
                  type="text"
                  data-buscador-filtro
                  [placeholder]="'Buscar ' + label.toLowerCase()"
                  [attr.aria-label]="'Buscar ' + label.toLowerCase()"
                  [value]="busqueda()"
                  (input)="busqueda.set($any($event.target).value)"
                />
                @if (busqueda()) {
                  <button class="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--sys-color-icon-states-enabled)] hover:bg-[var(--sys-color-bg-states-light-hover)]" type="button" aria-label="Limpiar búsqueda" (click)="busqueda.set('')">
                    <siaf-icon name="highlight_off" [size]="20" />
                  </button>
                }
              </div>
              </div>
              @if (menuItems.length) {
                <div>
                  <siaf-menu density="compact" [integrado]="true" [width]="400" [maxHeight]="maxHeight" [ariaLabel]="label" [items]="menuItems" [leading]="multiple ? 'checkbox' : 'none'" [selectedValue]="selectedValue || null" [selectedValues]="selectedValues" (selected)="select($event)" (closed)="closeMenu()" />
                </div>
              } @else {
                <p class="siaf-text-body-2 m-0 px-siaf-md py-siaf-sm text-[var(--sys-color-text-neutral-medium)]" role="status">Sin resultados</p>
              }
            </div>
          } @else {
            <siaf-menu density="compact" [width]="320" [maxHeight]="maxHeight" [ariaLabel]="label" [items]="menuItems" [leading]="multiple ? 'checkbox' : 'none'" [selectedValue]="selectedValue || null" [selectedValues]="selectedValues" (selected)="select($event)" (closed)="closeMenu()" />
          }
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterPillComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Etiqueta visible en el chip (p.ej. "Estado"). */
  @Input() label = '';
  /** Valor actualmente seleccionado (string vacío = sin selección). */
  @Input() selectedValue = '';
  /**
   * Opciones del menú. Puede ser string[] (label === value) u objetos
   * FilterPillOption con label y value distintos.
   */
  @Input() options: ReadonlyArray<string | FilterPillOption> = [];

  /**
   * Buscador sobre las opciones. `null` (por defecto): se muestra solo cuando hay más de `UMBRAL_BUSCADOR` opciones.
   */
  @Input() searchable: boolean | null = null;
  /** Varias opciones a la vez: menú con casillas; el valor va en `selectedValues` y el menú sigue abierto al marcar. */
  @Input() multiple = false;
  /** Valores marcados con `multiple`. */
  @Input() selectedValues: string[] = [];
  /** Emite los valores marcados con `multiple` ([] al limpiar). */
  @Output() selectedValuesChange = new EventEmitter<string[]>();
  /** Deshabilitada pero visible: no abre el menú y muestra `disabledHint` al pasar el cursor. */
  @Input() disabled = false;
  /** Por qué está deshabilitada (tooltip). */
  @Input() disabledHint = '';
  /** Alto máximo del menú en px: con más opciones, la lista se desplaza. */
  @Input() maxHeight = 280;

  readonly busqueda = signal('');

  get conBuscador(): boolean {
    return this.searchable ?? this.options.length > UMBRAL_BUSCADOR;
  }

  /** Emite el nuevo valor seleccionado, o '' al limpiar. */
  @Output() selectedValueChange = new EventEmitter<string>();

  readonly menuOpen = signal(false);

  get resolvedOptions(): FilterPillOption[] {
    return this.options.map(o => (typeof o === 'string' ? { label: o, value: o } : o));
  }

  get tieneValor(): boolean {
    return this.multiple ? this.selectedValues.length > 0 : !!this.selectedValue;
  }

  /** Devuelve la `label` de la opción seleccionada (o el value si no se encuentra). Con varias, «N seleccionados». */
  get selectedLabel(): string {
    if (this.multiple) {
      if (this.selectedValues.length !== 1) return this.selectedValues.length ? `${this.selectedValues.length} seleccionados` : '';
      const uno = this.resolvedOptions.find(o => o.value === this.selectedValues[0]);
      return uno?.label ?? this.selectedValues[0];
    }
    if (!this.selectedValue) return '';
    const found = this.resolvedOptions.find(o => o.value === this.selectedValue);
    return found?.label ?? this.selectedValue;
  }

  /** Opciones en el formato de `siaf-menu`. */
  get menuItems(): MenuItem[] {
    const q = sinTildes(this.busqueda().trim());
    return this.resolvedOptions
      .filter(o => !q || sinTildes(`${o.label} ${o.descripcion ?? ''}`).includes(q))
      .map(o => ({ label: o.label, value: o.value, descripcion: o.descripcion }));
  }

  /** Abre o cierra. Al abrir, siafFoco lleva el foco a la primera opción; al cerrar, lo devuelve a la píldora. */
  toggleMenu(): void {
    if (this.disabled) return;
    this.busqueda.set('');
    this.menuOpen.update(v => !v);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
    this.busqueda.set('');
  }

  select(value: string): void {
    if (this.multiple) {
      const marcados = this.selectedValues.includes(value) ? this.selectedValues.filter(v => v !== value) : [...this.selectedValues, value];
      this.selectedValuesChange.emit(marcados);
      return;
    }
    this.selectedValueChange.emit(value);
    this.closeMenu();
    this.enfocarPildora();
  }

  clear(event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();
    if (this.multiple) this.selectedValuesChange.emit([]);
    else this.selectedValueChange.emit('');
    this.closeMenu();
    this.enfocarPildora();
  }

  /** Al elegir o limpiar, el foco queda en el botón del tag (al limpiar, la × desaparece con el foco adentro). */
  private enfocarPildora(): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('[data-tag-boton]')?.focus(), { injector: this.injector });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.menuOpen()) this.closeMenu();
  }
}

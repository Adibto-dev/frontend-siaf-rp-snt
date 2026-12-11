import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject, signal } from '@angular/core';

import { TextFieldComponent } from '../../ui/text-field/text-field.component';

/**
 * Variante de `siaf-form-table-search` para Documentos y registros: el mismo campo con lupa a todo el ancho, pero sin
 * los botones fijos Filtrar y Más opciones; las acciones de la derecha se proyectan con el atributo `actions`. En
 * Documentos y registros son los menús Campos, Favorito y Más opciones (`siaf-icon-dropdown-menu`). Siempre lleva sus
 * acciones: no hay variante sin ellas. En pantallas angostas las acciones bajan debajo del campo.
 *
 * ```html
 * <siaf-records-search-toolbar [value]="busqueda" placeholder="Buscar" (searchSubmit)="buscar($event)">
 *   <ng-container actions>
 *     <siaf-icon-dropdown-menu icon="layers" ariaLabel="Campos" [items]="campos" />
 *     <siaf-icon-dropdown-menu icon="star_border" ariaLabel="Favorito" [items]="favoritos" />
 *     <siaf-icon-dropdown-menu icon="more_vert" ariaLabel="Más opciones" [items]="masOpciones" />
 *   </ng-container>
 * </siaf-records-search-toolbar>
 * ```
 *
 * @usar
 * - En la barra de las pestañas Documentos / Registros (`siaf-documents-records-page`) y en la Bandeja de Documentos
 *   (`siaf-tray-documents-view`), con Campos, Favorito y Más opciones proyectados con el atributo `actions`.
 * - Cuando las acciones de la derecha cambian según la pantalla: se proyectan, no vienen fijas.
 * @evitar
 * - Sin acciones propias, sobre las tablas de las solicitudes o en Apertura contable: `siaf-form-table-search`, el
 *   buscador del resto de las pantallas.
 * - Para un campo de formulario con etiqueta y validación: `siaf-input`.
 * - Para filtros por opciones o por condiciones: `siaf-filter-pill` y `siaf-custom-filter` debajo de la barra, no
 *   como acciones.
 * - Rehacer el campo con la lupa y los menús a mano: la bandeja lo hacía hasta 2026-09 y quedaba distinta.
 * @teclado
 * - **Tab**: recorre el campo, «Limpiar búsqueda» (con texto) y después las acciones proyectadas.
 * - Escribir busca en vivo desde 3 letras, tras una pausa corta (emite `searchSubmit`); con menos no
 *   busca, sin aviso.
 * - **Enter**: en el campo, busca de inmediato lo escrito.
 * - **Enter / Espacio**: en «Limpiar búsqueda» (aparece al escribir) borran el texto y quitan la búsqueda. Las acciones siguen su componente (p. ej.
 *   `siaf-icon-dropdown-menu`).
 * @accesibilidad
 * - **Pendiente · 4.1.2 Nombre, función y valor (A)**: el input `ariaLabel` no se usa en la plantilla, pese a lo que
 *   dice su comentario: el nombre del campo sale de `placeholder`, hoy «Buscar» en todas las pantallas. Cada acción
 *   proyectada necesita su propio `ariaLabel`.
 * - **Pendiente · 4.1.3 Mensajes de estado (AA)**: el resultado de la búsqueda no se anuncia; la pantalla debe
 *   anunciar el total (p. ej. con `role="status"`).
 * - **Pendiente · 1.4.11 Contraste no textual (AA)**: el borde del campo sin foco es `border-states-enabled` (2.44:1 /
 *   2.59:1). El anillo de foco de la lupa ya es el azul del kit (`border-states-focus`, 5.35:1 / 10.15:1).
 * - **2.4.7 Foco visible (AA)**: el campo pasa a un borde de 2 px `border-states-focus` (5.35:1 / 10.15:1) y la lupa
 *   muestra un anillo de 2 px.
 * - **2.5.8 Tamaño del objetivo (AA)**: la lupa mide 24 px; las acciones, lo que defina su componente.
 */
@Component({
  selector: 'siaf-records-search-toolbar',
  standalone: true,
  imports: [TextFieldComponent],
  template: `
    <div class="flex flex-col gap-siaf-sm lg:flex-row lg:items-start">
      <!-- Búsqueda en vivo, como siaf-form-table-search: lupa al inicio, «Limpiar búsqueda» al escribir y búsqueda
           desde 3 letras (con una pausa corta: cada búsqueda es una consulta al servidor). Enter busca de inmediato. -->
      <div class="flex min-w-0 flex-1 flex-col">
        <siaf-input
          class="block w-full"
          [label]="placeholder"
          [value]="texto()"
          [disabled]="disabled"
          leadingIcon="search"
          [trailingIcon]="texto() ? 'highlight_off' : ''"
          trailingButtonLabel="Limpiar búsqueda"
          (valueChange)="onTyped($event)"
          (keydown.enter)="onSubmit($event)"
          (trailingAction)="limpiar()"
        />
      </div>
      <div class="flex shrink-0 items-center justify-end gap-siaf-xs">
        <ng-content select="[actions]" />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecordsSearchToolbarComponent implements OnChanges {
  ngOnChanges(changes: SimpleChanges): void {
    // Si el padre reescribe `value` (p. ej. quitar la búsqueda desde el chip),
    // lo tecleado pendiente deja de valer: un Enter posterior no debe
    // resucitar el texto viejo.
    if (changes['value']) {
      this.texto.set(this.value ?? '');
    }
  }

  /** Valor actual del input. */
  @Input() value = '';
  /** Placeholder visible. */
  @Input() placeholder = 'Buscar';
  /** aria-label (también se usa como sr-only para lectores de pantalla). */
  @Input() ariaLabel = 'Buscar';
  /** Deshabilita el input. */
  @Input() disabled = false;

  /**
   * Emite al confirmar la búsqueda (Enter o clic en la lupa). La búsqueda ya
   * no se dispara por tecleo: con la búsqueda en el servidor, cada consulta
   * es un viaje HTTP y disparar una por letra sería puro desperdicio.
   *
   * OJO con el nombre: los inputs `type="search"` disparan un evento DOM
   * nativo llamado `search` (Enter y la ✕ de limpiar). Un output llamado
   * igual recibe también ese evento burbujeado, y el handler que espera un
   * string termina pintando "[object Event]". Por eso `searchSubmit`.
   */
  @Output() searchSubmit = new EventEmitter<string>();
  /** Emite lo mismo que `searchSubmit`, para los consumidores que escuchan `valueChange`. */
  @Output() valueChange = new EventEmitter<string>();


  /** Letras mínimas para buscar, como el buscador del menú de procesos y de los paneles. */
  readonly minLetras = 3;
  readonly texto = signal('');
  private pausa: ReturnType<typeof setTimeout> | null = null;
  private ultimaEmitida = '';
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.destroyRef.onDestroy(() => this.cancelarPausa());
  }

  /** Enter: busca de inmediato lo escrito (vacío o desde 3 letras). */
  onSubmit(event: Event): void {
    event.preventDefault();
    this.cancelarPausa();
    const texto = this.texto().trim();
    if (!texto || texto.length >= this.minLetras) this.emitir(texto);
  }

  /** «Limpiar búsqueda»: borra el texto y quita la búsqueda. */
  limpiar(): void {
    this.cancelarPausa();
    this.texto.set('');
    this.emitir('');
  }

  /** Al escribir: busca tras una pausa corta desde 3 letras; al bajar del mínimo o vaciar, quita la búsqueda. */
  onTyped(value: string | number | string[]): void {
    const texto = String(value ?? '');
    this.texto.set(texto);
    this.cancelarPausa();
    const limpio = texto.trim();
    if (limpio.length >= this.minLetras) this.pausa = setTimeout(() => this.emitir(limpio), 300);
    else if (this.ultimaEmitida) this.emitir('');
  }

  private emitir(texto: string): void {
    this.ultimaEmitida = texto;
    this.valueChange.emit(texto);
    this.searchSubmit.emit(texto);
  }

  private cancelarPausa(): void {
    if (this.pausa) clearTimeout(this.pausa);
    this.pausa = null;
  }
}

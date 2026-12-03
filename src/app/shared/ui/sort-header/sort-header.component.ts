import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, signal } from '@angular/core';

import { OrdenTabla, siguienteOrden } from '../../utils/orden-tabla.util';
import { IconComponent } from '../icon/icon.component';

/**
 * Cabecera de columna ordenable (Figma «Traspasos entre cuentas de registros», nodo 640:88697): el título es un botón
 * y, cuando la columna está ordenada, lleva la flecha `arrow_upward` (ascendente) o `arrow_downward` (descendente);
 * sin orden, al pasar el mouse o enfocar el título se ve la flecha en gris deshabilitado (`text-neutral-disabled`), que
 * avisa que la columna ordena, y al salir desaparece. Cada clic sigue el ciclo ascendente → descendente → sin orden
 * (`siguienteOrden`), y el padre ordena las filas con `ordenarFilas` antes de paginar.
 *
 * @usar
 * - En el `th` de las columnas de datos (texto, números, importes y fechas):
 *   `<th siafOrdenable="numero" [orden]="orden()" (ordenChange)="orden.set($event)">Número</th>`.
 * - Dentro de las tablas del kit (`siaf-documents-records-table`, `siaf-data-table`, `siaf-report-table`,
 *   `siaf-selection-side-nav`), que ya lo traen en sus cabeceras.
 * @evitar
 * - En columnas de checkbox, acciones, historial o estado con ícono: su `th` queda normal.
 * - Para filtrar: usar el buscador o los filtros de la tabla.
 * @teclado
 * - **Tab**: llega al título de la columna.
 * - **Enter / Espacio**: pasan al siguiente orden.
 * @accesibilidad
 * - **4.1.2 Nombre, función y valor (A)**: el `th` lleva `aria-sort` (`ascending`, `descending` o `none`) y el título
 *   es un `button` cuyo nombre es el de la columna.
 * - **1.4.1 Uso del color (A)**: el orden se ve por la flecha, no por el color.
 * - **2.4.7 Foco visible (AA)**: contorno de 2 px `border-states-focus`.
 */
@Component({
  selector: 'th[siafOrdenable]',
  standalone: true,
  imports: [IconComponent, NgTemplateOutlet],
  host: {
    '[attr.aria-sort]': 'sinOrden ? null : ariaSort',
    '(mouseenter)': 'resaltada.set(true)',
    '(mouseleave)': 'resaltada.set(false)',
  },
  template: `
    @if (sinOrden) {
      <ng-container [ngTemplateOutlet]="contenido" />
    } @else {
    <button
      type="button"
      class="inline-flex max-w-full items-center gap-siaf-xxs rounded-siaf-sm text-inherit uppercase [font:inherit] [letter-spacing:inherit] focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sys-color-border-states-focus)]"
      (click)="alternar()"
      (focus)="resaltada.set(true)"
      (blur)="resaltada.set(false)"
    >
      <span class="min-w-0 truncate"><ng-container [ngTemplateOutlet]="contenido" /></span>
      @if (activa) {
        <siaf-icon class="shrink-0" [name]="orden?.direccion === 'desc' ? 'arrow_downward' : 'arrow_upward'" [size]="16" />
      } @else if (resaltada()) {
        <!-- Sin orden aplicado: al pasar el mouse o enfocar, la flecha en gris deshabilitado avisa que la columna ordena. -->
        <siaf-icon class="shrink-0 text-[var(--sys-color-text-neutral-disabled)]" name="arrow_upward" [size]="16" data-orden-disponible />
      }
    </button>
    }
    <ng-template #contenido><ng-content /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SortHeaderComponent {
  /** Clave de la columna. */
  @Input({ alias: 'siafOrdenable', required: true }) clave = '';
  /** Orden actual de la tabla. */
  @Input() orden: OrdenTabla | null = null;
  /** Cabecera que no ordena (grupo de columnas, checkbox o acciones) en una fila armada con `@for`. */
  @Input() sinOrden = false;
  @Output() ordenChange = new EventEmitter<OrdenTabla | null>();

  /** Mouse encima o foco en el título: sin orden aplicado muestra la flecha deshabilitada. */
  readonly resaltada = signal(false);

  get activa(): boolean {
    return !!this.orden && this.orden.clave === this.clave;
  }

  get ariaSort(): string {
    if (!this.activa) return 'none';
    return this.orden!.direccion === 'asc' ? 'ascending' : 'descending';
  }

  alternar(): void {
    this.ordenChange.emit(siguienteOrden(this.orden, this.clave));
  }
}

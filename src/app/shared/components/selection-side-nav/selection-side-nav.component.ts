import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, signal } from '@angular/core';

import { ButtonComponent } from '../../ui/button/button.component';
import { IconComponent } from '../../ui/icon/icon.component';
import { SidePanelAnimacion } from '../../ui/side-panel-animacion';
import { ConsultasFiltrosChipsComponent, FiltroChip } from '../consultas-filtros-chips/consultas-filtros-chips.component';
import { FormTableSearchComponent } from '../form-table-search/form-table-search.component';
import { SortHeaderComponent } from '../../ui/sort-header/sort-header.component';
import { OrdenTabla, ordenarFilas } from '../../utils/orden-tabla.util';
import { PaginationComponent, FILAS_POR_PAGINA_OPCIONES } from '../pagination/pagination.component';
import { TableControlsComponent } from '../table-controls/table-controls.component';
import { FocoDirective } from '../../ui/foco/foco.directive';
import { TooltipDirective } from '../../ui/tooltip/tooltip.directive';

export interface SelectionColumn<T = Record<string, unknown>> {
  /** Llave de la propiedad en la fila (también se usa para el track). */
  key: string;
  /** Texto del header. */
  label: string;
  /** Clase Tailwind para el ancho (`w-[120px]`, `w-20`, etc.). */
  widthClass?: string;
  /** Clase Tailwind extra para las celdas (p.ej. `text-right`). */
  cellClass?: string;
  /** Renderer opcional. Si no se da, se usa `row[key]` como string. */
  render?: (row: T) => string;
  /** Tooltip de la cabecera: el término completo cuando `label` es una abreviatura del glosario. */
  headerTooltip?: string;
  /** Tooltip opcional de la celda, p. ej. el nombre completo cuando la celda muestra solo el código. */
  tooltip?: (row: T) => string;
  /**
   * Título de grupo: las columnas seguidas con el mismo `group` comparten una cabecera encima (p. ej. «Documento» sobre
   * Tipo y Número). Las columnas sin grupo ocupan las dos filas de la cabecera.
   */
  group?: string;
  /**
   * Columna fija a la derecha: no se mueve al desplazar la tabla en horizontal (p. ej. el saldo, Imp. M. Cuenta). Solo la
   * última columna; si tiene `group`, la cabecera del grupo también queda fija.
   */
  stickyRight?: boolean;
}

/** Tramo de la primera fila de una cabecera agrupada: un grupo o una columna suelta. */
/** Ordena las filas de un panel de selección como se ven sus celdas (`render` o el valor de la fila). */
export function ordenarSegunColumnas<T>(filas: readonly T[], columnas: readonly SelectionColumn<T>[], orden: OrdenTabla | null): T[] {
  return ordenarFilas(filas, orden, (fila, clave) => {
    const columna = columnas.find((c) => c.key === clave);
    return columna?.render ? columna.render(fila) : (fila as Record<string, unknown>)[clave];
  });
}

interface TramoCabecera<T> {
  group?: string;
  columns: SelectionColumn<T>[];
}

export type SelectionMode = 'single' | 'multiple';

/**
 * Side-nav genérico para seleccionar uno o varios elementos de un
 * catálogo. Reemplaza los 15 paneles inline repetidos en los
 * formularios de solicitud.
 *
 * Variantes:
 * - **single** — radio buttons, emite `accepted` con un único id.
 * - **multiple** — checkboxes, emite `accepted` con los ids seleccionados.
 *
 * Comportamiento:
 * - Click en la fila marca/desmarca la selección (igual que click en
 *   el control).
 * - Backdrop (click afuera) cierra sin emitir.
 * - X del header cierra sin emitir.
 * - Cancelar cierra sin emitir.
 * - Aceptar emite y cierra (el padre cierra explícitamente via
 *   `(accepted)`).
 * - Una columna con `tooltip` muestra en la celda un tooltip por fila (p. ej. el nombre completo de un código), y con
 *   `headerTooltip`, uno en la cabecera (el término completo de una abreviatura).
 * - Una columna con `stickyRight` (la última) queda fija a la derecha al desplazar la tabla en horizontal, como Imp. M.
 *   Cuenta en los paneles de cuentas de destino.
 *
 * Ejemplo single:
 *
 *   <siaf-selection-side-nav
 *     [open]="clasePanelOpen()"
 *     title="Buscar clase de ajuste"
 *     mode="single"
 *     [rows]="filteredClases()"
 *     [columns]="claseColumns"
 *     [searchValue]="claseSearch()"
 *     [selectedIds]="tempClaseId() ? [tempClaseId()] : []"
 *     (searchChange)="claseSearch.set($event)"
 *     (selectionChange)="onClaseTempChange($event)"
 *     (closed)="clasePanelOpen.set(false)"
 *     (accepted)="confirmClaseExistente()"
 *   />
 *
 * @usar
 * - Para elegir uno (`single`) o varios (`multiple`) registros de un catálogo desde un formulario de solicitud: cuentas
 *   contables, entidades, planes de cuentas, clases y detalles de ajuste, ámbitos, periodos o eventos.
 * - En `multiple` la casilla «Seleccionar filas» sale sola sobre la tabla (Figma 792:68152): marca o desmarca las filas
 *   visibles que se pueden elegir. Con `showSelectAll` el padre decide su estado y qué es «todo».
 * - Con `paginated` y `showSelectAll` cuando el catálogo es largo (cuentas del plan, cuentas del tipo de asiento): el
 *   padre pagina y decide qué cuenta como «todo seleccionado».
 * - Con `disabledIds` para mostrar registros que no se pueden elegir, como las clases de ajuste ya usadas por un tipo de
 *   asiento (RN-012).
 * - Con `customTable` cuando la tabla no es plana: periodos del asiento de ajuste y de la apertura contable, eventos
 *   del catálogo de eventos contables.
 * - Con `group` en las columnas para agrupar la cabecera en dos filas: «Documento» sobre Tipo y Número en el panel del
 *   responsable de la autorización excepcional.
 * - Con `showFilters` cuando el catálogo se filtra por más campos que el buscador: el botón `filter_list` abre a la
 *   derecha el panel «Filtros» con los campos proyectados (`<div filtros>…</div>`) y Limpiar / Aplicar
 *   (`filtersCleared` vacía los campos sin cerrar el panel / `filtersApplied`); con `filterChips` los aplicados se ven bajo
 *   el buscador como etiquetas con su × (`filterRemoved`) y «Limpiar todos» (`filtersClearedAll`); mientras está abierto, Cancelar y Aceptar del panel quedan deshabilitados. Cuentas de registros de la asignación financiera (grupo, subgrupo y
 *   ubicación geográfica).
 * - Con un aviso encima del buscador (`<div aviso>…</div>`, una nota `message-box`) cuando la lista viene acotada
 *   por una regla que el usuario debe entender antes de buscar: destinos de la asignación financiera vinculados a la
 *   cuenta de origen.
 * @evitar
 * - Para elegir entre pocas opciones fijas: usar `siaf-input` tipo select, `siaf-select-options` o `siaf-radio-group`.
 * - Para adjuntar archivos: usar `siaf-upload-side-nav`; para mostrar u ocultar columnas, `siaf-column-visibility-panel`.
 * - Maquetar otro panel de búsqueda con overlay, tabla y botones: este reemplazó los 15 que había en los formularios.
 * - Para filtrar la grilla de la página: usar `siaf-custom-filter` o `siaf-filter-pill`.
 * @teclado
 * - **Tab**: al abrir, el foco entra en la X; recorre el buscador, la barra de la grilla, los controles de selección, la
 *   paginación y Cancelar / Aceptar, y da la vuelta sin salir del panel. En `single` todo el grupo de radios es una sola
 *   parada. Con `customTable`, la tabla proyectada trae su propio teclado.
 * - **Escape**: cierra el panel (emite `closed`) y el foco vuelve al control que lo abrió.
 * - **Espacio**: en `multiple` marca o desmarca la casilla enfocada; en `single` elige el radio.
 * - **Flechas**: en `single` pasan al radio anterior o siguiente y lo eligen (grupo nativo por `name`); saltan los
 *   deshabilitados.
 * - Escribir en el buscador filtra en vivo desde 3 letras; la X «Limpiar búsqueda» lo borra (`siaf-form-table-search`
 *   con `live`).
 * - **Enter / Espacio**: activan la X y Cancelar (emiten `closed`) y Aceptar (emite `accepted` con los ids).
 * @accesibilidad
 * - **4.1.2 Nombre, función y valor (A)**: `role="dialog"` con `aria-modal="true"` y `aria-label` igual al `title`; la
 *   X se llama «Cerrar» más el título, y las casillas y los radios nativos exponen marcado y deshabilitado.
 * - **2.4.3 Orden del foco (A)**: con `siafFoco`, al abrir lleva el foco a la X y al cerrar lo devuelve al campo que lo
 *   abrió; Tab no sale a la página de atrás.
 * - **2.1.2 Sin trampas de teclado (A)**: Tab queda dentro mientras está abierto, pero Escape siempre lo cierra.
 * - **1.3.1 Información y relaciones (A)**: título `h2` y tabla real con `thead` y un `th` por columna.
 * - **Pendiente · 2.4.6 Encabezados y etiquetas (AA)**: todas las casillas y radios se llaman «Seleccionar fila» (su
 *   columna lleva un `th` vacío), y el buscador siempre se rotula «Buscar»: `searchPlaceholder` llega al `ariaLabel` de
 *   `siaf-form-table-search`, que no lo usa.
 * - **1.4.1 Uso del color (A)**: la fila elegida lleva la casilla o el radio marcado además del fondo
 *   `bg-states-light-selected`; la no elegible, el control deshabilitado además de la opacidad.
 * - **Pendiente · 4.1.3 Mensajes de estado (AA)**: «No se encontraron resultados.» aparece dentro de la tabla sin
 *   `role="status"`: el resultado de la búsqueda no se anuncia.
 * - **2.4.7 Foco visible (AA)**: la X, las casillas y los radios muestran el anillo nativo del navegador (sin
 *   `outline-none`); el buscador, la barra, la paginación y los botones del pie siguen su componente.
 */
@Component({
  selector: 'siaf-selection-side-nav',
  // Quita el atributo nativo title del elemento: si no, el navegador lo muestra como tooltip en todo el componente.
  host: { '[attr.title]': 'null' },
  standalone: true,
  imports: [FocoDirective, ButtonComponent, ConsultasFiltrosChipsComponent, FormTableSearchComponent, SortHeaderComponent, IconComponent, NgClass, PaginationComponent, TableControlsComponent, TooltipDirective],
  template: `
    @if (anim.visible()) {
      <section
        class="siaf-sidepanel-overlay fixed inset-y-0 left-0 right-0 z-50 bg-black/55 pl-0 lg:pl-[65px]"
        [class.cerrando]="anim.cerrando()"
        aria-modal="true"
        role="dialog"
        [attr.aria-label]="title"
        (click)="onCloseRequested()"
      >
        <aside
          class="flex h-screen w-full overflow-hidden bg-surface shadow-siaf-lg lg:rounded-l-siaf-md"
          [siafFoco]="open"
          (siafFocoEscape)="onCloseRequested()"
          (click)="$event.stopPropagation()"
        >
          <div class="flex min-w-0 flex-1 flex-col">
          <header class="flex h-14 shrink-0 items-center gap-siaf-xs px-siaf-md">
            <h2 class="siaf-text-heading-6-bold-caps m-0 flex-1 text-text">
              {{ title }}
            </h2>
            @if (!filtrosVisibles()) {
            <button
              class="inline-flex size-10 items-center justify-center rounded-siaf-md text-text transition hover:bg-surface-muted"
              type="button"
              [attr.aria-label]="'Cerrar ' + title"
              (click)="onCloseRequested()"
            >
              <siaf-icon name="close" [size]="24" />
            </button>
            }
          </header>

          <!-- Buscador y etiquetas fijos arriba, paginador fijo abajo: solo la tabla se desplaza (cabecera fija). -->
          <div class="flex min-h-0 flex-1 flex-col px-siaf-md py-siaf-md">
            <div class="shrink-0"><ng-content select="[aviso]" /></div>
            <siaf-form-table-search
              class="shrink-0"
              [value]="searchValue"
              [ariaLabel]="searchPlaceholder"
              [showFilter]="showFilters"
              [filterActive]="filtrosVisibles()"
              [filterCount]="filterCount ?? filterChips.length"
              [showMore]="false"
              [live]="true"
              (valueChange)="searchChange.emit($event)"
              (filter)="filtrosAbiertos.set(!filtrosAbiertos())"
            />
            <!-- Filtros rápidos (p. ej. siaf-filter-pill) y, a su costado, los filtros aplicados (sin título, 2026-12-18). -->
            <div class="mt-siaf-sm flex shrink-0 flex-wrap items-center gap-siaf-xs empty:hidden"><ng-content select="[filtrosRapidos]" />@if (filterChips.length > 0 && !filtrosVisibles()) {<siaf-consultas-filtros-chips
                class="contents"
                [chips]="filterChips"
                [compact]="true"
                [enLinea]="true"
                [removable]="true"
                (removed)="filterRemoved.emit($event)"
                (cleared)="filtersClearedAll.emit()"
              />}</div>

            @if (mode === 'multiple' && (showSelectAll || !customTable)) {
              <div class="mt-siaf-md shrink-0">
                <siaf-table-controls
                  [selectAllLabel]="selectAllLabel"
                  [checked]="showSelectAll ? selectAllChecked : todasMarcadas()"
                  [indeterminate]="showSelectAll ? selectAllIndeterminate : algunasMarcadas()"
                  [selectedCount]="selectedIds.length"
                  [showEditAction]="false"
                  [showDeleteAction]="false"
                  [showMenuAction]="false"
                  (selectionChange)="onSelectAll($event)"
                />
              </div>
            }

            @if (avisoTodas(); as aviso) {
              <!-- Selección de todas las páginas (patrón Gmail): la casilla marca la página; este aviso amplía a todas. -->
              <p class="siaf-text-body-2 m-0 mt-siaf-sm flex shrink-0 flex-wrap items-center justify-center gap-x-siaf-sm text-center text-[var(--sys-color-text-neutral-medium)]" aria-live="polite">
                @if (aviso.todas) {
                  <span>Las <strong>{{ aviso.total }}</strong> {{ itemsLabel }} están seleccionadas.</span>
                  <siaf-button variant="text" size="sm" (click)="deseleccionarTodas()">Deseleccionar todo</siaf-button>
                } @else {
                  <span>Las <strong>{{ aviso.pagina }}</strong> {{ itemsLabel }} de esta página están seleccionadas.</span>
                  <siaf-button variant="text" size="sm" (click)="seleccionarTodas()">Seleccionar las {{ aviso.total }} {{ itemsLabel }}</siaf-button>
                }
              </p>
            }

            @if (customTable) {
              <div class="mt-siaf-md min-h-0 flex-1 overflow-auto">
                <ng-content />
              </div>
            } @else {
            <div class="mt-siaf-md siaf-sidepanel-table-scroll min-h-0 flex-1">
              <table class="siaf-text-body-2 w-full border-collapse text-left" [ngClass]="tableMinWidthClass">
                <thead>
                  @if (tieneGrupos()) {
                    <tr class="siaf-text-caption-1-bold-caps h-10 bg-[var(--sys-color-bg-surfaces-surface-high)] text-text" style="--siaf-fila-capa: var(--sys-color-bg-surfaces-surface-high)">
                      <th class="w-12 rounded-l-siaf-sm px-siaf-sm" rowspan="2"></th>
                      @for (tramo of tramosCabecera(); track $index; let last = $last) {
                        @if (tramo.group) {
                          <th class="siaf-table-th--grupo px-siaf-md py-siaf-sm" [class.rounded-r-siaf-sm]="last" [attr.colspan]="tramo.columns.length" [class.siaf-table-sticky-cell]="tramo.columns[0].stickyRight" [class.siaf-table-sticky-cell--borde]="tramo.columns[0].stickyRight" [style.right.px]="tramo.columns[0].stickyRight ? 0 : null">{{ tramo.group }}</th>
                        } @else {
                          <th class="px-siaf-md py-siaf-sm" rowspan="2" [siafOrdenable]="tramo.columns[0].key" [orden]="orden()" (ordenChange)="cambiarOrden($event)" [class.rounded-r-siaf-sm]="last" [ngClass]="tramo.columns[0].widthClass || ''" [class.siaf-table-sticky-cell]="tramo.columns[0].stickyRight" [class.siaf-table-sticky-cell--borde]="tramo.columns[0].stickyRight" [style.right.px]="tramo.columns[0].stickyRight ? 0 : null">
                            @if (tramo.columns[0].headerTooltip) {
                              <span [siafTooltip]="tramo.columns[0].headerTooltip">{{ tramo.columns[0].label }}</span>
                            } @else {
                              {{ tramo.columns[0].label }}
                            }
                          </th>
                        }
                      }
                    </tr>
                    <tr class="siaf-text-caption-1-bold-caps h-10 bg-[var(--sys-color-bg-surfaces-surface-high)] text-text" style="--siaf-fila-capa: var(--sys-color-bg-surfaces-surface-high)">
                      @for (tramo of tramosCabecera(); track $index) {
                        @if (tramo.group) {
                          @for (col of tramo.columns; track col.key; let primera = $first, ultima = $last) {
                            <th
                              class="px-siaf-md py-siaf-sm"
                              [siafOrdenable]="col.key" [orden]="orden()" (ordenChange)="cambiarOrden($event)"
                              [class.siaf-table-th--grupo-inicio]="primera"
                              [class.siaf-table-th--grupo-fin]="ultima"
                              [class.siaf-table-sticky-cell]="col.stickyRight"
                              [class.siaf-table-sticky-cell--borde]="col.stickyRight"
                              [style.right.px]="col.stickyRight ? 0 : null"
                              [ngClass]="col.widthClass || ''"
                            >
                              @if (col.headerTooltip) {
                                <span [siafTooltip]="col.headerTooltip">{{ col.label }}</span>
                              } @else {
                                {{ col.label }}
                              }
                            </th>
                          }
                        }
                      }
                    </tr>
                  } @else {
                    <tr class="siaf-text-caption-1-bold-caps h-10 bg-[var(--sys-color-bg-surfaces-surface-high)] text-text" style="--siaf-fila-capa: var(--sys-color-bg-surfaces-surface-high)">
                      <th class="w-12 rounded-l-siaf-sm px-siaf-sm"></th>
                      @for (col of columns; track col.key; let last = $last) {
                        <th
                          class="px-siaf-md py-siaf-sm"
                          [siafOrdenable]="col.key" [orden]="orden()" (ordenChange)="cambiarOrden($event)"
                          [class.rounded-r-siaf-sm]="last"
                          [ngClass]="col.widthClass || ''"
                          [class.siaf-table-sticky-cell]="col.stickyRight"
                          [class.siaf-table-sticky-cell--borde]="col.stickyRight"
                          [style.right.px]="col.stickyRight ? 0 : null"
                        >
                          @if (col.headerTooltip) {
                            <span [siafTooltip]="col.headerTooltip">{{ col.label }}</span>
                          } @else {
                            {{ col.label }}
                          }
                        </th>
                      }
                    </tr>
                  }
                </thead>
                <tbody>
                  @for (row of filasVisibles(); track rowId(row)) {
                    <tr
                      class="h-12 border-b border-[var(--sys-color-divider-default)] text-[var(--sys-color-text-neutral-medium)]"
                      [class.cursor-pointer]="!isDisabled(rowId(row))"
                      [class.hover:bg-surface-muted]="!isDisabled(rowId(row))"
                      [class.cursor-not-allowed]="isDisabled(rowId(row))"
                      [class.opacity-50]="isDisabled(rowId(row))"
                      [class.bg-[var(--sys-color-bg-states-light-selected)]]="isSelected(rowId(row))"
                      [style.--siaf-fila-capa]="isSelected(rowId(row)) ? 'var(--sys-color-bg-states-light-selected)' : null"
                      (click)="onRowClick(rowId(row))"
                    >
                      <td class="px-siaf-sm" (click)="$event.stopPropagation()">
                        @if (mode === 'single') {
                          <input
                            class="size-4 accent-brand-primary disabled:cursor-not-allowed"
                            type="radio"
                            name="selection-side-nav-radio"
                            [checked]="isSelected(rowId(row))"
                            [disabled]="isDisabled(rowId(row))"
                            [attr.aria-label]="'Seleccionar fila'"
                            (change)="selectSingle(rowId(row))"
                          />
                        } @else {
                          <input
                            class="size-4 accent-brand-primary disabled:cursor-not-allowed"
                            type="checkbox"
                            [checked]="isSelected(rowId(row))"
                            [disabled]="isDisabled(rowId(row))"
                            [attr.aria-label]="'Seleccionar fila'"
                            (change)="toggleMultiple(rowId(row))"
                          />
                        }
                      </td>
                      @for (col of columns; track col.key) {
                        <td class="px-siaf-md py-siaf-sm" [ngClass]="col.cellClass || ''" [class.siaf-table-sticky-cell]="col.stickyRight" [class.siaf-table-sticky-cell--borde]="col.stickyRight" [style.right.px]="col.stickyRight ? 0 : null">
                          @if (col.tooltip) {
                            <span [siafTooltip]="col.tooltip(row)">{{ cellValue(row, col) }}</span>
                          } @else {
                            {{ cellValue(row, col) }}
                          }
                        </td>
                      }
                    </tr>
                  } @empty {
                    <tr>
                      <td [attr.colspan]="columns.length + 1" class="px-siaf-md py-siaf-lg text-center text-text-muted">
                        {{ emptyMessage }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            }

            @if (paginated) {
              <div class="mt-siaf-md shrink-0">
                <siaf-pagination
                  navigation="Activate"
                  position="Bottom"
                  [rowPage]="showRowsPerPage"
                  [page]="page"
                  [pageSize]="pageSize"
                  [totalItems]="totalItems"
                  [totalPages]="totalPages"
                  [rowsPerPage]="rowsPerPage"
                  [rowsPerPageOptions]="rowsPerPageOptions"
                  (previous)="previousPage.emit()"
                  (next)="nextPage.emit()"
                  (rowsPerPageChange)="rowsPerPageChange.emit($event)"
                />
              </div>
            }
          </div>

          <footer class="flex shrink-0 items-center justify-end gap-siaf-xs px-siaf-md py-siaf-sm">
            <siaf-button variant="secondary" [disabled]="filtrosVisibles()" (click)="onCancel()">{{ cancelLabel }}</siaf-button>
            <siaf-button
              variant="primary"
              [disabled]="acceptDisabled() || filtrosVisibles()"
              (click)="onAccept()"
            >
              {{ acceptLabel }}
            </siaf-button>
          </footer>
          </div>

          @if (filtrosVisibles()) {
            <section class="flex w-[400px] max-w-[50%] shrink-0 flex-col border-l border-[var(--sys-color-divider-default)]" aria-label="Filtros">
              <header class="flex h-14 shrink-0 items-center gap-siaf-xs px-siaf-md">
                <h3 class="siaf-text-heading-6-bold-caps m-0 flex-1 text-text">Filtros</h3>
                <button
                  class="inline-flex size-10 items-center justify-center rounded-siaf-md text-text transition hover:bg-surface-muted"
                  type="button"
                  [attr.aria-label]="'Cerrar ' + title"
                  (click)="onCloseRequested()"
                >
                  <siaf-icon name="close" [size]="24" />
                </button>
              </header>
              <div class="grid min-h-0 flex-1 content-start gap-siaf-md overflow-y-auto px-siaf-md py-siaf-md">
                <ng-content select="[filtros]" />
              </div>
              <footer class="flex shrink-0 items-center justify-end gap-siaf-xs px-siaf-md py-siaf-sm">
                <siaf-button variant="outline" (click)="limpiarFiltros()">Limpiar</siaf-button>
                <siaf-button variant="filled" (click)="aplicarFiltros()">Aplicar</siaf-button>
              </footer>
            </section>
          }
        </aside>
      </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectionSideNavComponent<T = Record<string, unknown>> implements OnChanges {
  /** Render animado del panel (entrada/salida por la derecha, 300ms). */
  readonly anim = new SidePanelAnimacion();

  ngOnChanges(changes: SimpleChanges): void {
    if ('open' in changes) {
      this.anim.actualizar(this.open);
      if (!this.open) this.filtrosAbiertos.set(false);
      if (this.open) this.orden.set(null);
    }
  }

  /** Panel lateral de filtros abierto (botón junto al buscador). */
  readonly filtrosAbiertos = signal(false);
  /** El panel de filtros solo existe con `showFilters`. */
  filtrosVisibles(): boolean {
    return this.showFilters && this.filtrosAbiertos();
  }

  /** Muestra el botón de filtros y su panel; los campos se proyectan con el atributo `filtros`. */
  @Input() showFilters = false;
  /** Aplicar del panel de filtros: el padre filtra las filas con los valores proyectados. */
  @Output() filtersApplied = new EventEmitter<void>();
  /** Limpiar del panel de filtros: el padre vacía todos los campos; el panel sigue abierto para aplicar. */
  @Output() filtersCleared = new EventEmitter<void>();
  /** Filtros aplicados: bajo el buscador, como etiquetas con su × y «Limpiar todos» (`siaf-consultas-filtros-chips`). */
  @Input() filterChips: FiltroChip[] = [];
  /** Contador del ícono del embudo; por defecto, la cantidad de etiquetas de filtros aplicados. */
  @Input() filterCount: number | null = null;
  /** × de una etiqueta: el `key` del filtro que se quita. */
  @Output() filterRemoved = new EventEmitter<string>();
  /** «Limpiar todos» de las etiquetas: quita los filtros aplicados (no el texto del buscador). */
  @Output() filtersClearedAll = new EventEmitter<void>();

  aplicarFiltros(): void {
    this.filtersApplied.emit();
    this.filtrosAbiertos.set(false);
  }

  limpiarFiltros(): void {
    this.filtersCleared.emit();
  }

  /** Si está abierto. Cuando se pasa a false el componente no renderiza nada. */
  @Input() open = false;
  /** Título mostrado en el header (también usado para aria-labels). */
  @Input() title = '';
  /** 'single' (radio) o 'multiple' (checkbox). */
  @Input() mode: SelectionMode = 'single';
  /** Filas a renderizar. Ya filtradas por el padre. */
  @Input() rows: T[] = [];
  /** Columnas a mostrar. */
  @Input() columns: SelectionColumn<T>[] = [];
  /** Propiedad de cada fila que la identifica unívocamente. Default: 'id'. */
  @Input() idKey = 'id';
  /** Valor actual del buscador (controlado por el padre). */
  @Input() searchValue = '';
  /** Placeholder/aria del buscador. */
  @Input() searchPlaceholder = 'Buscar';
  /** Ids actualmente seleccionados (temporal — todavía no se aplicó). */
  @Input() selectedIds: string[] = [];
  /** Ids no seleccionables (fila atenuada, checkbox/radio deshabilitado). */
  @Input() disabledIds: string[] = [];
  /** Texto en la tabla cuando no hay filas. */
  @Input() emptyMessage = 'No se encontraron resultados.';
  /** Clase de ancho mínimo para la tabla (p.ej. `min-w-[1700px]`) para habilitar scroll horizontal. */
  @Input() tableMinWidthClass = '';
  /**
   * Escape hatch para casos que no encajan en la tabla declarativa (p.ej.
   * estructuras jerárquicas con grupos expandibles). Cuando es true, en vez
   * de la tabla auto-generada se proyecta el contenido del componente
   * (`<ng-content>`). El shell (overlay, header, búsqueda, paginación,
   * footer) se mantiene; `columns`/`rows` se ignoran. La selección la maneja
   * el padre; usa `selectedIds` para controlar el disabled de Aceptar.
   */
  @Input() customTable = false;
  /** Si Aceptar exige al menos 1 selección. Default: true. */
  @Input() requireSelection = true;
  /** Etiquetas de botones (i18n-friendly). */
  @Input() cancelLabel = 'Cancelar';
  @Input() acceptLabel = 'Aceptar';

  /**
   * Activa la paginación. Cuando es true, las `rows` que recibe ya están
   * paginadas por el padre; el componente solo renderiza los controles
   * `siaf-pagination` y emite los eventos de navegación.
   */
  @Input() paginated = false;

  /** Columna ordenada desde la cabecera. Sin `paginated` ordena aquí; paginado, el padre ordena antes de paginar. */
  readonly orden = signal<OrdenTabla | null>(null);
  /** Cambio de orden de la cabecera: con `paginated`, el padre ordena todas las filas con `ordenarSegunColumnas`. */
  @Output() sortChange = new EventEmitter<OrdenTabla | null>();

  cambiarOrden(orden: OrdenTabla | null): void {
    this.orden.set(orden);
    this.sortChange.emit(orden);
  }

  filasVisibles(): T[] {
    return this.paginated ? this.rows : ordenarSegunColumnas(this.rows, this.columns, this.orden());
  }
  /** Muestra el selector de filas por página en la barra inferior. */
  @Input() showRowsPerPage = true;
  /** Página actual (1-based). */
  @Input() page = 1;
  /** Total de páginas. */
  @Input() totalPages = 1;
  /** Tamaño de página. */
  @Input() pageSize = 10;
  /** Total de items (sin paginar). */
  @Input() totalItems = 0;
  /** Filas por página seleccionadas. */
  @Input() rowsPerPage = 10;
  /** Opciones del selector de filas por página. */
  @Input() rowsPerPageOptions: number[] = FILAS_POR_PAGINA_OPCIONES;

  /**
   * Solo en `mode='multiple'`. Renderiza `siaf-table-controls` arriba de la
   * tabla con un checkbox de
   * "seleccionar todo", estado indeterminado y contador de seleccionados.
   * La lógica de qué se considera "todo seleccionado" la decide el padre.
   */
  @Input() showSelectAll = false;
  /** Estado del checkbox "seleccionar todo" (lo controla el padre). */
  @Input() selectAllChecked = false;
  /** Estado indeterminado del checkbox "seleccionar todo". */
  @Input() selectAllIndeterminate = false;
  /** Etiqueta del checkbox "seleccionar todo". */
  @Input() selectAllLabel = 'Seleccionar filas';

  /** El padre actualiza el `searchValue`. */
  @Output() searchChange = new EventEmitter<string>();
  /** Emite cada vez que cambia la selección temporal (radio o check). */
  @Output() selectionChange = new EventEmitter<string[]>();
  /** Click en X / backdrop / Cancelar. */
  @Output() closed = new EventEmitter<void>();
  /** Click en Aceptar. Emite los ids seleccionados — el padre decide si cierra. */
  @Output() accepted = new EventEmitter<string[]>();

  /** Navegación de paginación: página anterior. */
  @Output() previousPage = new EventEmitter<void>();
  /** Navegación de paginación: página siguiente. */
  @Output() nextPage = new EventEmitter<void>();
  /** Cambio de filas por página. */
  @Output() rowsPerPageChange = new EventEmitter<number>();

  /**
   * Ids de todas las filas filtradas (todas las páginas). Con `paginated`, activa el aviso «Seleccionar las N …» cuando
   * la página visible está marcada entera (patrón Gmail). Sin él, solo se marca la página.
   */
  @Input() allIds: string[] | null = null;
  /** Sustantivo del aviso: «Las 25 cuentas de registro de esta página…». */
  @Input() itemsLabel = 'filas';

  /** Datos del aviso de selección de todas las páginas, o null si no corresponde mostrarlo. */
  avisoTodas(): { pagina: number; total: number; todas: boolean } | null {
    if (this.mode !== 'multiple' || !this.allIds) return null;
    const total = this.allIds.filter((id) => !this.isDisabled(id));
    const pagina = this.elegibles();
    if (total.length <= pagina.length || !this.todasMarcadas()) return null;
    const todas = total.every((id) => this.isSelected(id));
    return { pagina: pagina.length, total: total.length, todas };
  }

  seleccionarTodas(): void {
    const ids = (this.allIds ?? []).filter((id) => !this.isDisabled(id));
    this.selectionChange.emit([...new Set([...this.selectedIds, ...ids])]);
  }

  deseleccionarTodas(): void {
    const ids = new Set(this.allIds ?? []);
    this.selectionChange.emit(this.selectedIds.filter((id) => !ids.has(id)));
  }

  /** Toggle del checkbox "seleccionar todo" (true = marcar, false = desmarcar). */
  @Output() selectAllChange = new EventEmitter<boolean>();

  /** Filas visibles que se pueden elegir (para «Seleccionar filas» sin `showSelectAll`). */
  private elegibles(): string[] {
    return this.rows.map((r) => this.rowId(r)).filter((id) => !this.isDisabled(id));
  }

  todasMarcadas(): boolean {
    const ids = this.elegibles();
    return ids.length > 0 && ids.every((id) => this.isSelected(id));
  }

  algunasMarcadas(): boolean {
    return !this.todasMarcadas() && this.elegibles().some((id) => this.isSelected(id));
  }

  /** Con `showSelectAll` decide el padre; si no, marca o desmarca las filas visibles elegibles. */
  onSelectAll(marcar: boolean): void {
    if (this.showSelectAll) {
      this.selectAllChange.emit(marcar);
      return;
    }
    const visibles = new Set(this.elegibles());
    const resto = this.selectedIds.filter((id) => !visibles.has(id));
    this.selectionChange.emit(marcar ? [...resto, ...visibles] : resto);
  }

  isSelected(id: string): boolean {
    return this.selectedIds.includes(id);
  }

  isDisabled(id: string): boolean {
    return this.disabledIds.includes(id);
  }

  rowId(row: T): string {
    return String((row as Record<string, unknown>)[this.idKey] ?? '');
  }

  /** Hay alguna columna con `group`: la cabecera va en dos filas. */
  tieneGrupos(): boolean {
    return this.columns.some((c) => !!c.group);
  }

  /** Primera fila de la cabecera agrupada: junta las columnas seguidas del mismo grupo. */
  tramosCabecera(): TramoCabecera<T>[] {
    const tramos: TramoCabecera<T>[] = [];
    for (const col of this.columns) {
      const ultimo = tramos[tramos.length - 1];
      if (col.group && ultimo?.group === col.group) ultimo.columns.push(col);
      else tramos.push({ group: col.group, columns: [col] });
    }
    return tramos;
  }

  cellValue(row: T, col: SelectionColumn<T>): string {
    if (col.render) return col.render(row);
    const v = (row as Record<string, unknown>)[col.key];
    return v == null ? '' : String(v);
  }

  acceptDisabled = (): boolean => this.requireSelection && this.selectedIds.length === 0;

  onRowClick(id: string): void {
    if (this.isDisabled(id)) return;
    if (this.mode === 'single') {
      this.selectSingle(id);
    } else {
      this.toggleMultiple(id);
    }
  }

  selectSingle(id: string): void {
    if (this.isDisabled(id)) return;
    this.selectionChange.emit([id]);
  }

  toggleMultiple(id: string): void {
    if (this.isDisabled(id)) return;
    const next = this.selectedIds.includes(id)
      ? this.selectedIds.filter(x => x !== id)
      : [...this.selectedIds, id];
    this.selectionChange.emit(next);
  }

  onCancel(): void {
    this.closed.emit();
  }

  onCloseRequested(): void {
    this.closed.emit();
  }

  onAccept(): void {
    this.accepted.emit(this.selectedIds);
  }
}

import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, computed, inject, signal } from '@angular/core';

import { FavoritoConsulta, FavoritosApiService } from '../../../core/api/favoritos-api.service';
import { ButtonComponent } from '../../ui/button/button.component';
import { CheckboxComponent } from '../../ui/checkbox/checkbox.component';
import { ExpansionPanelComponent } from '../../ui/expansion-panel/expansion-panel.component';
import { FocoDirective } from '../../ui/foco/foco.directive';
import { IconComponent } from '../../ui/icon/icon.component';
import { ModalComponent } from '../../ui/modal/modal.component';
import { SidePanelAnimacion } from '../../ui/side-panel-animacion';
import { TextFieldComponent } from '../../ui/text-field/text-field.component';
import type { ParametroAplicado } from '../parametros-aplicados/parametros-aplicados.component';

/** Un filtro rápido elegido, para mostrarlo al guardar («Entidad: MEF»). */
export interface FiltroAplicado {
  label: string;
  value: string;
}

let siguienteId = 0;

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Resumen de un favorito: «7 parámetros · 2 condiciones». */
export function resumenFavorito(f: Pick<FavoritoConsulta, 'parametros' | 'filtros' | 'avanzado'>): string {
  const parametros = Object.keys(f.parametros).length;
  // Condiciones: los filtros rápidos más las condiciones completas de los filtros avanzados.
  const condiciones = Object.values(f.filtros).filter(Boolean).length + (f.avanzado?.condiciones.filter((c) => c.campo && c.operador && c.valor).length ?? 0);
  const niveles = f.avanzado?.niveles.filter(Boolean).length ?? 0;
  const agregado = f.avanzado?.tipo === 'agregado';
  return [
    plural(parametros, 'parámetro', 'parámetros'),
    condiciones ? plural(condiciones, 'condición', 'condiciones') : '',
    niveles ? plural(niveles, agregado ? 'agregado' : 'agrupado', agregado ? 'agregados' : 'agrupados') : '',
  ].filter(Boolean).join(' · ');
}

/**
 * Panel lateral «Favoritos» de las consultas (Figma 5326:72389, 5651:70562, 5651:70248 y 4152:41872): lista los
 * favoritos del usuario para la consulta, permite marcar el predeterminado (★), eliminarlos y guardar la configuración
 * aplicada (parámetros y filtros rápidos) como uno nuevo. Guarda en el backend con `FavoritosApiService`.
 *
 * @usar
 * - Dentro de `siaf-query-report-page`, que lo abre con su botón «Favoritos» y aplica el favorito elegido.
 * @evitar
 * - Para elegir parámetros: usar `siaf-query-parameters-panel`.
 * @teclado
 * - **Tab**: recorre los favoritos (y su ★ y papelera), «Agregar favorito» y, al agregar, la descripción, la casilla,
 *   los paneles «Parámetros» y «Filtros», «Cancelar» y «Guardar».
 * - **Enter / Espacio** en un favorito: lo aplica. **Escape**: cierra el panel.
 * @accesibilidad
 * - **4.1.2 Nombre, función y valor (A)**: la ★ es un `button` con `aria-pressed` y nombre «Marcar … como
 *   predeterminado»; la papelera, «Eliminar favorito …».
 * - **2.4.3 Orden del foco (A)**: el foco queda atrapado en el panel mientras está abierto (`siafFoco`).
 */
@Component({
  selector: 'siaf-favoritos-panel',
  host: { '[attr.title]': 'null' },
  standalone: true,
  imports: [ButtonComponent, CheckboxComponent, ExpansionPanelComponent, FocoDirective, IconComponent, ModalComponent, TextFieldComponent],
  template: `
    @if (anim.visible()) {
      <section
        class="siaf-sidepanel-overlay fixed inset-y-0 left-0 right-0 z-50 bg-black/55 pl-0 lg:pl-[65px]"
        [class.cerrando]="anim.cerrando()"
        aria-modal="true"
        role="dialog"
        [attr.aria-labelledby]="idTitulo"
        (click)="cerrar()"
      >
        <aside
          class="absolute bottom-0 right-0 top-0 flex w-full max-w-[420px] flex-col overflow-hidden border-l border-[var(--sys-color-divider-default)] bg-surface shadow-siaf-elevation-8"
          [siafFoco]="open"
          (siafFocoEscape)="cerrar()"
          (click)="$event.stopPropagation()"
        >
          <header class="flex h-14 shrink-0 items-center gap-siaf-xs px-siaf-md">
            <h2 class="siaf-text-heading-6-bold-caps m-0 flex-1 text-text" [id]="idTitulo">{{ vista() === 'agregar' ? 'Agregar favorito' : 'Favoritos' }}</h2>
            <button
              class="inline-flex size-10 items-center justify-center rounded-siaf-md text-text transition hover:bg-surface-muted active:bg-[var(--sys-color-bg-states-light-pressed)] focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sys-color-border-states-focus)]"
              type="button"
              aria-label="Cerrar Favoritos"
              (click)="cerrar()"
            >
              <siaf-icon name="close" [size]="24" />
            </button>
          </header>

          @if (vista() === 'lista') {
            <div class="flex min-h-0 flex-1 flex-col gap-siaf-md overflow-y-auto px-siaf-md pb-siaf-md pt-siaf-sm" data-favoritos-lista>
              @if (!favoritos.length) {
                <p class="siaf-text-caption-1 m-0 rounded-siaf-md bg-surface-muted p-siaf-md text-text" data-favoritos-vacio>
                  Aún no tienes favoritos. Guarda tu configuración de parámetros y filtros para reutilizarla después.
                </p>
              } @else {
                <ul class="m-0 flex list-none flex-col gap-siaf-xs p-0">
                  @for (f of favoritos; track f.id) {
                    <li
                      class="flex items-center gap-siaf-xs rounded-siaf-sm border px-siaf-xs py-siaf-xxs transition"
                      [class.border-[var(--sys-color-border-states-active)]]="f.id === activoId"
                      [class.bg-[var(--sys-color-bg-states-light-selected)]]="f.id === activoId"
                      [class.border-[var(--sys-color-divider-strong)]]="f.id !== activoId"
                      [attr.data-favorito]="f.id"
                    >
                      <button
                        class="inline-flex size-10 shrink-0 items-center justify-center rounded-siaf-md transition hover:bg-surface-muted focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sys-color-border-states-focus)]"
                        [class.text-[var(--sys-color-text-neutral-activated)]]="f.predeterminado"
                        [class.text-[var(--sys-color-text-neutral-medium)]]="!f.predeterminado"
                        type="button"
                        [attr.aria-pressed]="f.predeterminado"
                        [attr.aria-label]="(f.predeterminado ? 'Quitar predeterminado de ' : 'Marcar como predeterminado ') + f.descripcion"
                        (click)="alternarPredeterminado(f)"
                        data-predeterminado
                      >
                        <siaf-icon [name]="f.predeterminado ? 'star' : 'star_border'" [size]="24" />
                      </button>
                      <button
                        class="flex min-w-0 flex-1 flex-col items-start rounded-siaf-sm py-siaf-xs text-left focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sys-color-border-states-focus)]"
                        type="button"
                        [attr.aria-label]="'Aplicar favorito ' + f.descripcion"
                        (click)="selected.emit(f)"
                        data-aplicar
                      >
                        <span class="siaf-text-body-2-bold block w-full truncate text-text">{{ f.descripcion }}</span>
                        <span class="siaf-text-caption-1 text-[var(--sys-color-text-neutral-medium)]">{{ resumen(f) }}</span>
                      </button>
                      <siaf-button variant="text" size="sm" icon="delete" [iconOnly]="true" [ariaLabel]="'Eliminar favorito ' + f.descripcion" (click)="porEliminar.set(f)" />
                    </li>
                  }
                </ul>
              }
              <div>
                <siaf-button variant="outline" icon="add" [disabled]="!valores" (click)="abrirAgregar()" data-agregar-favorito>Agregar favorito</siaf-button>
              </div>
            </div>
          } @else {
            <div class="flex min-h-0 flex-1 flex-col gap-siaf-md overflow-y-auto px-siaf-md pb-siaf-md pt-siaf-sm" data-favorito-nuevo>
              <siaf-input
                label="Descripción"
                [required]="true"
                [autoSuccess]="false"
                [value]="descripcion()"
                [error]="errorDescripcion()"
                (valueChange)="cambiarDescripcion($event)"
              />
              <div class="flex flex-col gap-siaf-xxs">
                <siaf-checkbox label="Favorito predeterminado" [checked]="predeterminado()" (checkedChange)="predeterminado.set($event)" />
                <p class="siaf-text-caption-1 m-0 text-text">Se aplicará automáticamente la próxima vez que ingreses a este reporte.</p>
              </div>
              <siaf-expansion-panel title="Parámetros" [subtitle]="plural(parametros.length, 'campo', 'campos')">
                <ul class="m-0 flex list-none flex-col gap-siaf-md p-0">
                  @for (p of parametros; track p.label) {
                    <li class="flex items-start gap-siaf-md">
                      <siaf-icon class="text-text" [name]="p.icon" [size]="24" />
                      <div class="flex min-w-0 flex-col">
                        <span class="siaf-text-body-2 text-text">{{ p.label }}</span>
                        <span class="siaf-text-caption-1 break-words text-[var(--sys-color-text-neutral-medium)]">{{ p.value }}</span>
                      </div>
                    </li>
                  }
                </ul>
              </siaf-expansion-panel>
              @if (filtros.length || resumenAvanzado.length) {
                <siaf-expansion-panel title="Filtros" [subtitle]="subtituloFiltros()">
                  <ul class="m-0 flex list-none flex-col gap-siaf-md p-0">
                    @for (f of filtros.concat(resumenAvanzado); track $index) {
                      <li class="flex items-start gap-siaf-md">
                        <siaf-icon class="text-text" name="filter_list" [size]="24" />
                        <div class="flex min-w-0 flex-col">
                          <span class="siaf-text-body-2 text-text">{{ f.label }}</span>
                          <span class="siaf-text-caption-1 break-words text-[var(--sys-color-text-neutral-medium)]">{{ f.value }}</span>
                        </div>
                      </li>
                    }
                  </ul>
                </siaf-expansion-panel>
              }
            </div>
            <footer class="flex shrink-0 items-center justify-end gap-siaf-xs px-siaf-md py-siaf-sm">
              <siaf-button variant="outline" (click)="vista.set('lista')">Cancelar</siaf-button>
              <siaf-button variant="filled" [disabled]="!descripcion().trim() || guardando()" (click)="guardar()">Guardar</siaf-button>
            </footer>
          }
        </aside>
      </section>
    }

    <siaf-modal
      [open]="!!porEliminar()"
      variant="custom"
      title="¿Eliminar favorito?"
      [description]="'Se eliminará «' + (porEliminar()?.descripcion ?? '') + '». Esta acción no se puede deshacer.'"
      confirmVariant="primary"
      confirmLabel="Eliminar"
      (canceled)="porEliminar.set(null)"
      (closed)="porEliminar.set(null)"
      (confirmed)="eliminar()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FavoritosPanelComponent implements OnChanges {
  private readonly api = inject(FavoritosApiService);

  @Input() open = false;
  /** Clave de la consulta: separa los favoritos de cada pantalla. */
  @Input() reporte = '';
  @Input() favoritos: FavoritoConsulta[] = [];
  /** Favorito aplicado ahora (se resalta). */
  @Input() activoId: string | null = null;
  /** Parámetros aplicados: los que se guardan. Sin ellos, «Agregar favorito» queda deshabilitado. */
  @Input() valores: Record<string, string | string[]> | null = null;
  /** Filtros rápidos elegidos: los que se guardan. */
  @Input() valoresFiltros: Record<string, string> = {};
  /** Los parámetros aplicados, como se ven en sus tarjetas. */
  @Input() parametros: ParametroAplicado[] = [];
  /** Los filtros rápidos elegidos, con su etiqueta. */
  @Input() filtros: FiltroAplicado[] = [];
  /** Filtros avanzados aplicados: se guardan con el favorito. */
  @Input() avanzado: FavoritoConsulta['avanzado'] | null = null;
  /** Resumen de los filtros avanzados («2 condiciones · 3 agrupados») para la sección «Filtros». */
  @Input() resumenAvanzado: FiltroAplicado[] = [];

  @Output() closed = new EventEmitter<void>();
  @Output() selected = new EventEmitter<FavoritoConsulta>();
  /** La lista cambió (al agregar, eliminar o cambiar el predeterminado). */
  @Output() favoritosChange = new EventEmitter<FavoritoConsulta[]>();

  readonly anim = new SidePanelAnimacion();
  readonly idTitulo = `siaf-favoritos-${++siguienteId}`;
  readonly vista = signal<'lista' | 'agregar'>('lista');
  readonly descripcion = signal('');
  readonly predeterminado = signal(false);
  readonly guardando = signal(false);
  readonly errorServidor = signal('');
  readonly porEliminar = signal<FavoritoConsulta | null>(null);
  readonly plural = plural;
  readonly resumen = resumenFavorito;

  readonly errorDescripcion = computed(() => this.errorServidor());

  /** «2 condiciones, 3 agrupados»: filtros rápidos más los avanzados. */
  subtituloFiltros(): string {
    const resumen = resumenFavorito({ parametros: {}, filtros: this.valoresFiltros, avanzado: this.avanzado ?? undefined });
    return resumen.split(' · ').slice(1).join(', ');
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ('open' in changes) {
      if (this.open) this.vista.set('lista');
      this.anim.actualizar(this.open);
    }
  }

  abrirAgregar(): void {
    this.descripcion.set('');
    this.predeterminado.set(false);
    this.errorServidor.set('');
    this.vista.set('agregar');
  }

  cambiarDescripcion(valor: string | number | string[]): void {
    this.descripcion.set(String(valor));
    this.errorServidor.set('');
  }

  guardar(): void {
    if (!this.valores || !this.descripcion().trim()) return;
    this.guardando.set(true);
    this.api
      .crear({ reporte: this.reporte, descripcion: this.descripcion().trim(), predeterminado: this.predeterminado(), parametros: this.valores, filtros: this.valoresFiltros, avanzado: this.avanzado ?? undefined })
      .subscribe({
        next: (nuevo) => {
          this.guardando.set(false);
          const resto = nuevo.predeterminado ? this.favoritos.map((f) => ({ ...f, predeterminado: false })) : this.favoritos;
          this.favoritosChange.emit([...resto, nuevo]);
          this.vista.set('lista');
        },
        error: (e: { error?: { message?: string } }) => {
          this.guardando.set(false);
          this.errorServidor.set(e.error?.message ?? 'No se pudo guardar el favorito.');
        },
      });
  }

  alternarPredeterminado(f: FavoritoConsulta): void {
    this.api.cambiarPredeterminado(f.id, !f.predeterminado).subscribe((lista) => this.favoritosChange.emit(lista));
  }

  eliminar(): void {
    const f = this.porEliminar();
    this.porEliminar.set(null);
    if (!f) return;
    this.api.eliminar(f.id).subscribe(() => this.favoritosChange.emit(this.favoritos.filter((x) => x.id !== f.id)));
  }

  cerrar(): void {
    this.closed.emit();
  }
}

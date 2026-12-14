import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, computed, signal } from '@angular/core';

import { ButtonComponent } from '../../ui/button/button.component';
import { FocoDirective } from '../../ui/foco/foco.directive';
import { IconComponent } from '../../ui/icon/icon.component';
import { RadioComponent, RadioOption } from '../../ui/radio/radio.component';
import type { ReportTableColumn } from '../../ui/report-table/report-table.component';
import { SidePanelAnimacion } from '../../ui/side-panel-animacion';
import { TextFieldComponent, TextFieldOption } from '../../ui/text-field/text-field.component';
import {
  CondicionFiltro,
  FILTRO_AVANZADO_VACIO,
  FiltroAvanzado,
  MAX_NIVELES,
  OperadorCondicion,
  TipoResultado,
  condicionCompleta,
  esImporte,
  operadoresDe,
  opcionesCampos,
} from '../query-report-page/query-report-filtros';

let siguienteId = 0;

const TIPOS: RadioOption[] = [
  { value: 'agrupado', label: 'Agrupado' },
  { value: 'agregado', label: 'Agregado' },
];

const AYUDA_TIPO: Record<TipoResultado, string> = {
  agrupado: 'Organiza los registros en grupos de uno o más campos, manteniendo el detalle de cada registro.',
  agregado: 'Resume los registros en una fila por combinación de campos, con la cantidad y la suma de los importes.',
};

const copiar = (f: FiltroAvanzado): FiltroAvanzado => ({ tipo: f.tipo, condiciones: f.condiciones.map((c) => ({ ...c })), niveles: [...f.niveles] });

/**
 * Panel lateral «Filtros avanzados» de las consultas (Figma 1172:51233, 1172:51326, 2435:49242, 2435:49302,
 * 2435:49212 y 4741:62115): condiciones sobre las columnas (todas se cumplen a la vez) y el tipo de resultado,
 * agrupado (grupos plegables con el detalle) o agregado (una fila por combinación con totales), con hasta 3 niveles
 * que se reordenan arrastrando el ⠿ o con las flechas.
 *
 * @usar
 * - Dentro de `siaf-query-report-page`, que lo abre con el botón de filtros de su buscador.
 * @evitar
 * - Para los parámetros de la consulta (los que van al backend): usar `siaf-query-parameters-panel`.
 * - Para un filtro rápido de un valor: usar las píldoras `presetFilters` de la consulta.
 * @teclado
 * - **Tab**: recorre «Agregar condición», cada condición (campo, operador, valor y papelera), el tipo de resultado,
 *   cada nivel (⠿, campo y papelera), «Agregar nivel», «Limpiar todo» y «Aplicar».
 * - **↑ / ↓** en el ⠿ de un nivel: lo suben o bajan de orden. **Escape**: cierra el panel.
 * @accesibilidad
 * - **2.5.7 Movimientos de arrastre (AA)**: el orden de los niveles también cambia con las flechas en el ⠿, sin arrastrar.
 * - **4.1.2 Nombre, función y valor (A)**: el ⠿ se llama «Mover nivel N» y anuncia su posición; las papeleras,
 *   «Quitar condición N» y «Quitar nivel N».
 */
@Component({
  selector: 'siaf-advanced-filters-panel',
  host: { '[attr.title]': 'null' },
  standalone: true,
  imports: [ButtonComponent, FocoDirective, IconComponent, RadioComponent, TextFieldComponent],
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
            <h2 class="siaf-text-heading-6-bold-caps m-0 flex-1 text-text" [id]="idTitulo">Filtros avanzados</h2>
            <button
              class="inline-flex size-10 items-center justify-center rounded-siaf-md text-text transition hover:bg-surface-muted active:bg-[var(--sys-color-bg-states-light-pressed)] focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sys-color-border-states-focus)]"
              type="button"
              aria-label="Cerrar Filtros avanzados"
              (click)="cerrar()"
            >
              <siaf-icon name="close" [size]="24" />
            </button>
          </header>

          <div class="flex min-h-0 flex-1 flex-col gap-siaf-lg overflow-y-auto px-siaf-md pb-siaf-md pt-siaf-sm">
            <section class="flex flex-col gap-siaf-md" data-condiciones>
              <h3 class="siaf-text-body-2-bold m-0 uppercase text-text">Condiciones</h3>
              @if (!borrador().condiciones.length) {
                <p class="siaf-text-caption-1 m-0 rounded-siaf-md bg-surface-muted p-siaf-md text-text">Agrega una o más condiciones para refinar los resultados.</p>
              }
              @for (c of borrador().condiciones; track $index; let i = $index) {
                <div class="flex flex-col gap-siaf-md" data-condicion>
                  <div class="flex items-center justify-between">
                    <span class="siaf-text-caption-1-medium-caps text-text">Condición {{ i + 1 }}</span>
                    <siaf-button variant="text" size="sm" icon="delete" [iconOnly]="true" [ariaLabel]="'Quitar condición ' + (i + 1)" (click)="quitarCondicion(i)" />
                  </div>
                  <div class="grid grid-cols-2 gap-siaf-xs">
                    <siaf-input type="select" label="Campo" [autoSuccess]="false" [options]="campos()" [value]="c.campo" (valueChange)="cambiarCondicion(i, 'campo', $event)" />
                    <siaf-input type="select" label="Condición" [autoSuccess]="false" [disabled]="!c.campo" [options]="operadores(c.campo)" [value]="c.operador" (valueChange)="cambiarCondicion(i, 'operador', $event)" />
                  </div>
                  @if (c.operador === 'entre') {
                    <div class="grid grid-cols-2 gap-siaf-xs">
                      <siaf-input [type]="tipoValor(c.campo)" label="Desde" [autoSuccess]="false" [value]="c.valor" (valueChange)="cambiarCondicion(i, 'valor', $event)" />
                      <siaf-input [type]="tipoValor(c.campo)" label="Hasta" [autoSuccess]="false" [value]="c.valorHasta ?? ''" (valueChange)="cambiarCondicion(i, 'valorHasta', $event)" />
                    </div>
                  } @else {
                    <siaf-input [type]="tipoValor(c.campo)" label="Valor" [autoSuccess]="false" [disabled]="!c.operador" [value]="c.valor" (valueChange)="cambiarCondicion(i, 'valor', $event)" />
                  }
                </div>
              }
              <div>
                <siaf-button variant="outline" icon="add" (click)="agregarCondicion()" data-agregar-condicion>Agregar condición</siaf-button>
              </div>
            </section>

            <hr class="m-0 border-0 border-t border-[var(--sys-color-divider-default)]" />

            <section class="flex flex-col gap-siaf-md" data-tipo-resultado>
              <h3 class="siaf-text-body-2-bold m-0 uppercase text-text">Tipo de resultado</h3>
              <siaf-radio-group name="tipo-resultado" [cards]="true" [options]="tipos" [value]="borrador().tipo" (valueChange)="cambiarTipo($event)" />
              @if (!borrador().niveles.length) {
                <p class="siaf-text-caption-1 m-0 rounded-siaf-md bg-surface-muted p-siaf-md text-text">{{ ayudaTipo() }}</p>
              }
              @if (borrador().niveles.length) {
                <ol class="m-0 flex list-none flex-col gap-siaf-md p-0" data-niveles>
                  @for (nivel of borrador().niveles; track $index; let i = $index) {
                    <li
                      class="flex items-center gap-siaf-xs rounded-siaf-sm"
                      [class.opacity-50]="arrastrando() === i"
                      draggable="true"
                      (dragstart)="arrastrando.set(i)"
                      (dragend)="arrastrando.set(null)"
                      (dragover)="$event.preventDefault()"
                      (drop)="soltar(i)"
                      data-nivel
                    >
                      <button
                        class="inline-flex size-10 shrink-0 cursor-grab items-center justify-center rounded-siaf-md text-[var(--sys-color-text-neutral-medium)] hover:bg-surface-muted focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sys-color-border-states-focus)]"
                        type="button"
                        [attr.aria-label]="'Mover nivel ' + (i + 1) + ' de ' + borrador().niveles.length + '. Usa las flechas arriba y abajo.'"
                        (keydown.arrowup)="$event.preventDefault(); mover(i, -1)"
                        (keydown.arrowdown)="$event.preventDefault(); mover(i, 1)"
                        data-mover-nivel
                      >
                        <siaf-icon name="drag_indicator" [size]="24" />
                      </button>
                      <siaf-input class="min-w-0 flex-1" type="select" label="Campo" [autoSuccess]="false" [options]="camposNivel(i)" [value]="nivel" (valueChange)="cambiarNivel(i, $event)" />
                      <siaf-button variant="text" size="sm" icon="delete" [iconOnly]="true" [ariaLabel]="'Quitar nivel ' + (i + 1)" (click)="quitarNivel(i)" />
                    </li>
                  }
                </ol>
              }
              @if (borrador().niveles.length < maxNiveles) {
                <div>
                  <siaf-button variant="outline" icon="add" (click)="agregarNivel()" data-agregar-nivel>Agregar nivel</siaf-button>
                </div>
              }
            </section>
          </div>

          <footer class="flex shrink-0 items-center justify-end gap-siaf-xs px-siaf-md py-siaf-sm">
            <siaf-button variant="outline" [disabled]="!hayAlgo()" (click)="limpiar()">Limpiar todo</siaf-button>
            <siaf-button variant="filled" [disabled]="!aplicable()" (click)="aplicar()">Aplicar</siaf-button>
          </footer>
        </aside>
      </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdvancedFiltersPanelComponent implements OnChanges {
  @Input() open = false;
  /** Columnas del resultado: dan los campos de condiciones y niveles. */
  @Input() set columns(valor: readonly ReportTableColumn[]) {
    this.columnas.set(valor);
  }
  /** Filtro aplicado: el borrador parte de él cada vez que se abre. */
  @Input() value: FiltroAvanzado | null = null;

  @Output() closed = new EventEmitter<void>();
  @Output() applied = new EventEmitter<FiltroAvanzado>();

  readonly anim = new SidePanelAnimacion();
  readonly idTitulo = `siaf-filtros-avanzados-${++siguienteId}`;
  readonly tipos = TIPOS;
  readonly maxNiveles = MAX_NIVELES;
  readonly columnas = signal<readonly ReportTableColumn[]>([]);
  readonly borrador = signal<FiltroAvanzado>(copiar(FILTRO_AVANZADO_VACIO));
  readonly arrastrando = signal<number | null>(null);
  private readonly inicial = signal('');

  readonly campos = computed(() => opcionesCampos(this.columnas()));
  /** Los niveles agrupan por campos de texto (no por importes). */
  private readonly camposTexto = computed(() => opcionesCampos(this.columnas().filter((c) => !esImporte(c))));
  readonly ayudaTipo = computed(() => AYUDA_TIPO[this.borrador().tipo]);
  readonly hayAlgo = computed(() => this.borrador().condiciones.length > 0 || this.borrador().niveles.length > 0);
  /** Todo completo y distinto de lo aplicado. */
  readonly aplicable = computed(() => {
    const b = this.borrador();
    return b.condiciones.every(condicionCompleta) && b.niveles.every(Boolean) && JSON.stringify(b) !== this.inicial();
  });

  ngOnChanges(changes: SimpleChanges): void {
    if ('open' in changes) {
      if (this.open) {
        const base = copiar(this.value ?? FILTRO_AVANZADO_VACIO);
        this.borrador.set(base);
        this.inicial.set(JSON.stringify(base));
      }
      this.anim.actualizar(this.open);
    }
  }

  operadores(campo: string): TextFieldOption[] {
    return operadoresDe(this.columnas().find((c) => c.key === campo));
  }

  tipoValor(campo: string): 'text' | 'decimal' {
    return esImporte(this.columnas().find((c) => c.key === campo)) ? 'decimal' : 'text';
  }

  /** Cada nivel ofrece los campos que no usan los otros niveles. */
  camposNivel(i: number): TextFieldOption[] {
    const usados = this.borrador().niveles.filter((_, j) => j !== i);
    return this.camposTexto().filter((o) => !usados.includes(String(o.value)));
  }

  agregarCondicion(): void {
    this.borrador.update((b) => ({ ...b, condiciones: [...b.condiciones, { campo: '', operador: '', valor: '' }] }));
  }

  cambiarCondicion(i: number, clave: keyof CondicionFiltro, valor: string | number | string[]): void {
    const texto = String(valor);
    this.borrador.update((b) => ({
      ...b,
      condiciones: b.condiciones.map((c, j) => {
        if (j !== i) return c;
        // Otro campo puede cambiar de texto a importe: el operador y el valor ya no sirven.
        if (clave === 'campo') return { campo: texto, operador: '', valor: '' };
        if (clave === 'operador') return { ...c, operador: texto as OperadorCondicion, valorHasta: texto === 'entre' ? c.valorHasta ?? '' : undefined };
        return { ...c, [clave]: texto };
      }),
    }));
  }

  quitarCondicion(i: number): void {
    this.borrador.update((b) => ({ ...b, condiciones: b.condiciones.filter((_, j) => j !== i) }));
  }

  cambiarTipo(tipo: string): void {
    this.borrador.update((b) => ({ ...b, tipo: tipo === 'agregado' ? 'agregado' : 'agrupado' }));
  }

  agregarNivel(): void {
    this.borrador.update((b) => (b.niveles.length >= MAX_NIVELES ? b : { ...b, niveles: [...b.niveles, ''] }));
  }

  cambiarNivel(i: number, valor: string | number | string[]): void {
    this.borrador.update((b) => ({ ...b, niveles: b.niveles.map((n, j) => (j === i ? String(valor) : n)) }));
  }

  quitarNivel(i: number): void {
    this.borrador.update((b) => ({ ...b, niveles: b.niveles.filter((_, j) => j !== i) }));
  }

  /** Mueve el nivel `i` una posición (−1 arriba, +1 abajo). */
  mover(i: number, delta: -1 | 1): void {
    const destino = i + delta;
    this.borrador.update((b) => {
      if (destino < 0 || destino >= b.niveles.length) return b;
      const niveles = [...b.niveles];
      [niveles[i], niveles[destino]] = [niveles[destino], niveles[i]];
      return { ...b, niveles };
    });
  }

  soltar(destino: number): void {
    const origen = this.arrastrando();
    this.arrastrando.set(null);
    if (origen === null || origen === destino) return;
    this.borrador.update((b) => {
      const niveles = [...b.niveles];
      const [movido] = niveles.splice(origen, 1);
      niveles.splice(destino, 0, movido);
      return { ...b, niveles };
    });
  }

  limpiar(): void {
    this.borrador.update((b) => ({ ...b, condiciones: [], niveles: [] }));
  }

  aplicar(): void {
    if (!this.aplicable()) return;
    this.applied.emit(copiar(this.borrador()));
  }

  cerrar(): void {
    this.closed.emit();
  }
}

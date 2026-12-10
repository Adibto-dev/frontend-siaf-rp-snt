import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, computed, signal } from '@angular/core';

import { AlertComponent } from '../../../../shared/ui/alert/alert.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { SideNavComponent } from '../../../../shared/ui/side-nav/side-nav.component';
import { TextFieldComponent, type TextFieldOption } from '../../../../shared/ui/text-field/text-field.component';
import { TooltipDirective } from '../../../../shared/ui/tooltip/tooltip.directive';
import { UploaderComponent } from '../../../../shared/ui/uploader/uploader.component';
import type { LibretaSaldo } from '../../traspasos-cuentas-registros/models/traslado.model';
import { DestinoCargado, descargarPlantillaAsignacion, leerPlantillaAsignacion } from '../utils/asignacion-carga-masiva.util';
import { DEPENDIENTES, FILTROS_VACIOS, FiltrosCuenta, SUBGRUPO_GOBIERNOS_LOCALES, cumpleFiltros, opcionesFiltro } from '../utils/clasificacion-cuentas.util';

/**
 * «Carga masiva» de las cuentas de destino de la asignación financiera: descarga la plantilla precargada con las
 * cuentas de registros elegidas (de la cuenta bancaria, sin la de origen) y sube el Excel con el importe de cada una.
 * Los filtros del panel de destinos (Fuente, Sub fuente y Concepto; Grupo y Sub grupo; y, en gobiernos locales,
 * Departamento, Provincia y Distrito) acotan las cuentas y las marcan todas; se puede desmarcar alguna antes de descargar.
 */
@Component({
  selector: 'siaf-asignacion-carga-masiva',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AlertComponent, ButtonComponent, SideNavComponent, TextFieldComponent, TooltipDirective, UploaderComponent],
  template: `
    <siaf-side-nav
      [open]="open"
      title="Carga masiva"
      confirmLabel="Aceptar"
      [confirmDisabled]="!archivo() || procesando()"
      (closed)="cerrar()"
      (confirmed)="cargar()"
    >
      @if (open) {
        <div class="grid gap-siaf-lg">
          <section class="grid gap-siaf-sm">
            <h3 class="m-0 text-sm font-medium uppercase text-text">Descargar plantilla</h3>
            <!-- Mismos filtros y orden que el panel de destinos: fuente, Clasificador institucional y, en gobiernos
                 locales, ubicación geográfica. Acotan y marcan las cuentas de la plantilla. -->
            <h4 class="m-0 text-sm font-medium uppercase text-text">Fuente de financiamiento</h4>
            <div class="grid gap-siaf-sm sm:grid-cols-2">
              <siaf-input label="Fuente" type="select" placeholder="Todos" [options]="opciones('fuente')" [value]="filtros().fuente" (valueChange)="editar('fuente', $event)" />
              <siaf-input label="Sub fuente" type="select" placeholder="Todos" [options]="opciones('subfuente')" [value]="filtros().subfuente" [disabled]="!filtros().fuente || !opciones('subfuente').length" (valueChange)="editar('subfuente', $event)" />
              @if (filtros().subfuente && opcionesConcepto().length) {
                <siaf-input class="sm:col-span-2" label="Concepto" type="select" placeholder="Todos" [options]="opcionesConcepto()" [value]="filtros().concepto" (valueChange)="editar('concepto', $event)" />
              }
            </div>
            <h4 class="m-0 text-sm font-medium uppercase text-text">Clasificador institucional</h4>
            <div class="grid gap-siaf-sm sm:grid-cols-2">
              <siaf-input label="Grupo" type="select" placeholder="Todos" [options]="opciones('grupo')" [value]="filtros().grupo" (valueChange)="editar('grupo', $event)" />
              <siaf-input label="Sub grupo" type="select" placeholder="Todos" [options]="opciones('subgrupo')" [value]="filtros().subgrupo" [disabled]="!filtros().grupo" (valueChange)="editar('subgrupo', $event)" />
            </div>
            @if (filtros().subgrupo === subgrupoGobiernosLocales) {
              <h4 class="m-0 text-sm font-medium uppercase text-text">Ubicación geográfica</h4>
              <div class="grid gap-siaf-sm sm:grid-cols-3">
                <siaf-input label="Departamento" type="select" placeholder="Todos" [options]="opciones('departamento')" [value]="filtros().departamento" (valueChange)="editar('departamento', $event)" />
                <siaf-input label="Provincia" type="select" placeholder="Todos" [options]="opciones('provincia')" [value]="filtros().provincia" [disabled]="!filtros().departamento" (valueChange)="editar('provincia', $event)" />
                <siaf-input label="Distrito" type="select" placeholder="Todos" [options]="opciones('distrito')" [value]="filtros().distrito" [disabled]="!filtros().provincia" (valueChange)="editar('distrito', $event)" />
              </div>
            }
            <div class="flex items-start gap-siaf-sm">
              <div class="min-w-0 flex-1">
                <siaf-input
                  label="Cuentas de registros"
                  type="select-multiple"
                  placeholder="Seleccionar opciones"
                  [options]="opcionesCuentas()"
                  [value]="cuentas()"
                  (valueChange)="cuentas.set(asLista($event))"
                />
              </div>
              <siaf-button
                variant="outline"
                size="md"
                icon="download"
                [iconOnly]="true"
                ariaLabel="Descargar plantilla"
                siafTooltip="Descargar plantilla"
                [disabled]="cuentas().length === 0"
                (click)="descargar()"
              />
            </div>
          </section>

          <section class="grid gap-siaf-sm">
            <h3 class="m-0 text-sm font-medium uppercase text-text">Cargar archivo</h3>
            <siaf-uploader accept=".xlsx" (fileSelected)="elegirArchivo($event)" (fileRemoved)="quitarArchivo()" />
            <p class="m-0 text-sm text-text">Solo se admiten archivos XLSX. Las cuentas cargadas reemplazan a los destinos actuales.</p>
          </section>

          @if (errores().length) {
            <siaf-alert tone="error" title="No se cargó el archivo" [description]="errores().join(' ')" />
          }
        </div>
      }
    </siaf-side-nav>
  `,
})
export class AsignacionCargaMasivaComponent {
  @Input() open = false;
  /** Cuentas de registro de la cuenta bancaria. */
  @Input() set libretas(valor: LibretaSaldo[]) { this.todas.set(valor); }
  get libretas(): LibretaSaldo[] { return this.todas(); }
  /** Cuenta de origen: no puede ser destino ni va en la plantilla. */
  @Input() set origen(valor: string) { this.idOrigen.set(valor); }
  get origen(): string { return this.idOrigen(); }

  @Output() closed = new EventEmitter<void>();
  @Output() loaded = new EventEmitter<DestinoCargado[]>();
  /** Plantilla descargada (nombre del archivo): el panel se cierra y el padre avisa con un snackbar. */
  @Output() templateDownloaded = new EventEmitter<string>();

  private readonly todas = signal<LibretaSaldo[]>([]);
  private readonly idOrigen = signal('');
  /** Cuentas de registros que pueden ser destino: «000033 - Descripción». */
  /** Todas menos la de origen (PROPUESTA 03/12/2026: el destino ya no se limita a la fuente del origen). */
  private readonly destinosPosibles = computed(() => this.todas().filter((l) => l.idCorrelativo !== this.idOrigen()));
  /** Filtros de la plantilla (vacío = todos), los mismos que el panel de destinos. */
  readonly filtros = signal<FiltrosCuenta>(FILTROS_VACIOS);
  readonly subgrupoGobiernosLocales = SUBGRUPO_GOBIERNOS_LOCALES;
  private readonly idsPosibles = computed(() => this.destinosPosibles().map((l) => l.idCorrelativo));
  opciones(campo: 'fuente' | 'subfuente' | 'grupo' | 'subgrupo' | 'departamento' | 'provincia' | 'distrito'): TextFieldOption[] {
    return opcionesFiltro(this.idsPosibles(), this.filtros(), campo);
  }
  /** Concepto: solo el nombre en la lista (el valor sigue siendo «1 - Canon Minero»). */
  readonly opcionesConcepto = computed(() =>
    opcionesFiltro(this.idsPosibles(), this.filtros(), 'concepto').map((o) => ({ ...o, label: String(o.value).split(' - ').slice(1).join(' - ') })));
  /** Cuentas que cumplen los filtros. */
  private readonly filtradas = computed(() => this.destinosPosibles().filter((l) => cumpleFiltros(l.idCorrelativo, this.filtros())));
  readonly opcionesCuentas = computed(() => this.filtradas().map((l) => ({ label: `${l.idCorrelativo} - ${l.descripcion}`, value: l.idCorrelativo })));
  readonly cuentas = signal<string[]>([]);
  readonly asLista = (v: string | number | string[]): string[] => (Array.isArray(v) ? v : v ? [String(v)] : []);
  readonly archivo = signal<File | null>(null);
  readonly errores = signal<string[]>([]);
  readonly procesando = signal(false);

  /**
   * Cambiar un filtro limpia los que dependen de él (Fuente → Sub fuente → Concepto; Grupo → Sub grupo → ubicación) y
   * deja marcadas todas las cuentas que cumplen; sin ningún filtro, ninguna.
   */
  editar(campo: keyof FiltrosCuenta, valor: string | number | string[]): void {
    const v = this.asLista(valor)[0] ?? '';
    const limpiar = Object.fromEntries((DEPENDIENTES[campo] ?? []).map((k) => [k, '']));
    this.filtros.update((f) => ({ ...f, ...limpiar, [campo]: v }));
    const hayFiltro = Object.values(this.filtros()).some(Boolean);
    this.cuentas.set(hayFiltro ? this.filtradas().map((l) => l.idCorrelativo) : []);
  }

  /** Descarga la plantilla y cierra el panel: el archivo se sube al volver a abrir «Carga masiva». */
  async descargar(): Promise<void> {
    const elegidas = new Set(this.cuentas());
    const nombre = await descargarPlantillaAsignacion(this.destinosPosibles().filter((l) => elegidas.has(l.idCorrelativo)));
    this.cerrar();
    this.templateDownloaded.emit(nombre);
  }

  elegirArchivo(archivo: File): void {
    this.archivo.set(archivo);
    this.errores.set([]);
  }

  quitarArchivo(): void {
    this.archivo.set(null);
    this.errores.set([]);
  }

  async cargar(): Promise<void> {
    const archivo = this.archivo();
    if (!archivo) return;
    this.procesando.set(true);
    const { destinos, errores } = await leerPlantillaAsignacion(archivo, this.libretas, this.origen);
    this.procesando.set(false);
    if (errores.length) { this.errores.set(errores); return; }
    this.loaded.emit(destinos);
    this.reiniciar();
  }

  cerrar(): void {
    this.reiniciar();
    this.closed.emit();
  }

  private reiniciar(): void {
    this.filtros.set(FILTROS_VACIOS);
    this.cuentas.set([]);
    this.archivo.set(null);
    this.errores.set([]);
  }
}

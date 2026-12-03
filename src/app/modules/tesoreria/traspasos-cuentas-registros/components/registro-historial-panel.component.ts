import { FILAS_POR_PAGINA, PaginationComponent } from '../../../../shared/components/pagination/pagination.component';
import { TextFieldComponent } from '../../../../shared/ui/text-field/text-field.component';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { SortHeaderComponent } from '../../../../shared/ui/sort-header/sort-header.component';
import { OrdenTabla, ordenarFilas } from '../../../../shared/utils/orden-tabla.util';

import { SolicitudResponse, SolicitudesApiService } from '../../../../core/api/solicitudes-api.service';
import { SolicitudeFormCardComponent } from '../../../../shared/components/solicitude-form-card/solicitude-form-card.component';
import { FocoDirective } from '../../../../shared/ui/foco/foco.directive';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { ReadonlyFieldComponent } from '../../../../shared/ui/readonly-field/readonly-field.component';
import { SidePanelAnimacion } from '../../../../shared/ui/side-panel-animacion';
import { StepItem, StepsComponent } from '../../../../shared/ui/steps/steps.component';
import { TooltipDirective } from '../../../../shared/ui/tooltip/tooltip.directive';
import { ABREVIATURAS } from '../../../../shared/utils/abreviaturas.util';
import { cuentasRegistroDe, formatoImporte } from '../../saldos-iniciales/models/saldo-inicial.model';
import type { MovimientoTraslado } from '../models/traslado.model';

/** Lo que el panel muestra de un registro de traslado o de asignación financiera. */
export interface RegistroHistorial {
  documentoId: string;
  numeroDocumento: string;
  /** «Solicitud de Traslado de Recursos…» o «Solicitud de Asignación Financiera». */
  nombreDocumento: string;
  estado: 'Activo' | 'Inactivo';
  cuentaBancaria: string;
  /** Datos del registro: cuenta bancaria, moneda, modalidad o periodicidad, total… */
  campos: { caption: string; value: string }[];
  movimientos: MovimientoTraslado[];
}

/** Minúsculas y sin tildes, para buscar. */
function normalizarTexto(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** dd/mm/aa hh:mm:ss para la tarjeta de la línea de tiempo. */
function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return '-';
  const f = new Date(iso);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(f.getDate())}/${dos(f.getMonth() + 1)}/${String(f.getFullYear()).slice(-2)}   ${dos(f.getHours())}:${dos(f.getMinutes())}:${dos(f.getSeconds())}`;
}

/** dd/mm/aaaa hh:mm:ss para las firmas. */
function fechaHora(iso: string | null | undefined): string {
  if (!iso) return '';
  const f = new Date(iso);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(f.getDate())}/${dos(f.getMonth() + 1)}/${f.getFullYear()}   ${dos(f.getHours())}:${dos(f.getMinutes())}:${dos(f.getSeconds())}`;
}

/**
 * Historial de un registro de traslado entre cuentas de registros o de asignación financiera, a pantalla completa, como
 * el de saldos iniciales (`siaf-saldo-historial-panel`). Se abre con el ícono de historial de la pestaña Registros.
 *
 * A la izquierda, la línea de tiempo con el documento que creó el registro (los registros no se modifican: una sola
 * tarjeta). A la derecha, el documento, los datos del registro, sus movimientos (débito y crédito por cuenta de
 * registro: un resumen y dos tablas, con búsqueda y paginación en los destinos, que pueden ser cientos) y quién lo
 * elaboró, verificó y aprobó.
 *
 * @teclado
 * - **Escape** o la X: cierran el panel (emite `closed`).
 * - **Tab**: el foco queda dentro del panel (`siafFoco`).
 */
@Component({
  selector: 'siaf-registro-historial-panel',
  standalone: true,
  imports: [SortHeaderComponent, FocoDirective, IconComponent, PaginationComponent, ReadonlyFieldComponent, SolicitudeFormCardComponent, StepsComponent, TextFieldComponent, TooltipDirective],
  template: `
    @if (anim.visible()) {
      <section
        class="siaf-sidepanel-overlay fixed inset-y-0 left-0 right-0 z-50 bg-black/55 pl-0 lg:pl-[65px]"
        [class.cerrando]="anim.cerrando()"
        aria-modal="true"
        role="dialog"
        aria-labelledby="registro-historial-titulo"
        (click)="closed.emit()"
      >
        <aside
          class="flex h-screen w-full flex-col overflow-hidden bg-surface text-text shadow-siaf-lg lg:rounded-l-siaf-md"
          [siafFoco]="!!actual()"
          (siafFocoEscape)="closed.emit()"
          (click)="$event.stopPropagation()"
        >
          <header class="flex h-14 shrink-0 items-center gap-siaf-xs px-siaf-md">
            <h2 id="registro-historial-titulo" class="siaf-text-heading-6-bold-caps m-0 min-w-0 flex-1 text-text">Historial de registro</h2>
            <button
              class="inline-flex size-10 items-center justify-center rounded-siaf-md text-text transition hover:bg-surface-muted active:bg-[var(--sys-color-bg-states-light-pressed)] focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sys-color-border-states-focus)]"
              type="button"
              aria-label="Cerrar historial del registro"
              (click)="closed.emit()"
            >
              <siaf-icon name="close" [size]="24" />
            </button>
          </header>

          <div class="min-h-0 flex-1 overflow-y-auto bg-surface">
            <div class="grid w-full grid-cols-1 gap-siaf-xl px-siaf-md py-siaf-md sm:px-siaf-xl lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-siaf-xl">
              <aside>
                <siaf-steps class="block lg:sticky lg:top-siaf-md" variant="cards" [steps]="pasos()" [activeStep]="1" />
              </aside>

              @if (actual(); as r) {
                <section class="flex min-w-0 flex-col gap-siaf-md">
                  <siaf-solicitude-form-card [bordered]="true">
                    <div>
                      <p class="siaf-text-overline-medium m-0 text-text-muted">Documento</p>
                      <p class="m-0 text-sm">{{ r.nombreDocumento }}</p>
                      <div class="mt-siaf-lg grid gap-x-siaf-lg gap-y-siaf-md md:grid-cols-3">
                        <readonly-field caption="N° documento" [value]="r.numeroDocumento" />
                        <readonly-field caption="Tipo de acción" value="Creación" />
                        <readonly-field caption="Estado de registro" [status]="r.estado" />
                      </div>
                    </div>
                  </siaf-solicitude-form-card>

                  <siaf-solicitude-form-card [bordered]="true">
                    <div class="grid gap-x-siaf-lg gap-y-siaf-md md:grid-cols-3">
                      @for (c of r.campos; track c.caption) {
                        <readonly-field [caption]="c.caption" [value]="c.value" />
                      }
                    </div>
                  </siaf-solicitude-form-card>

                  <!-- Resumen: los destinos pueden ser cientos; se ven por separado, con búsqueda y paginación. -->
                  <dl class="m-0 grid gap-siaf-lg rounded-siaf-md bg-[var(--sys-color-bg-surfaces-surface-low)] p-siaf-lg text-[var(--sys-color-text-neutral-medium)] md:grid-cols-3" data-resumen-movimientos>
                    <div class="flex flex-col gap-siaf-xs">
                      <dt class="siaf-text-body-2-medium">Cuentas de origen</dt>
                      <dd class="siaf-text-heading-5-bold m-0">{{ origenes().length }}</dd>
                    </div>
                    <div class="flex flex-col gap-siaf-xs">
                      <dt class="siaf-text-body-2-medium">Cuentas de destino</dt>
                      <dd class="siaf-text-heading-5-bold m-0">{{ destinos().length }}</dd>
                    </div>
                    <div class="flex flex-col gap-siaf-xs">
                      <dt class="siaf-text-body-2-medium">Importe total</dt>
                      <dd class="siaf-text-heading-5-bold m-0">{{ totalOrigenes() }}</dd>
                    </div>
                  </dl>

                  <section class="flex flex-col gap-siaf-sm" aria-labelledby="historial-origenes">
                    <h3 id="historial-origenes" class="m-0 text-sm font-bold uppercase text-text">Cuentas de origen - Débito</h3>
                    <div class="siaf-table-shell">
                      <table class="siaf-table min-w-[720px]">
                        <caption class="sr-only">Cuentas de origen - Débito</caption>
                        <thead>
                          <tr class="siaf-table-head-row">
                            <th siafOrdenable="idCorrelativo" [orden]="ordenOrigen()" (ordenChange)="ordenOrigen.set($event)" class="siaf-table-th w-[100px]" [siafTooltip]="abrev.idCorrelativo.termino">{{ abrev.idCorrelativo.abreviatura }}</th>
                            <th siafOrdenable="numero" [orden]="ordenOrigen()" (ordenChange)="ordenOrigen.set($event)" class="siaf-table-th w-[300px]">Número</th>
                            <th siafOrdenable="descripcion" [orden]="ordenOrigen()" (ordenChange)="ordenOrigen.set($event)" class="siaf-table-th">Descripción</th>
                            <th siafOrdenable="valor" [orden]="ordenOrigen()" (ordenChange)="ordenOrigen.set($event)" class="siaf-table-th w-[170px] text-right">Importe</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (m of origenesOrdenados(); track m.idCorrelativo) {
                            <tr class="siaf-table-row">
                              <td class="siaf-table-td">{{ m.idCorrelativo }}</td>
                              <td class="siaf-table-td">{{ m.numero }}</td>
                              <td class="siaf-table-td">{{ m.descripcion }}</td>
                              <td class="siaf-table-td text-right">{{ m.importe }}</td>
                            </tr>
                          } @empty {
                            <tr class="siaf-table-row"><td class="siaf-table-td text-center" colspan="4">Sin cuentas de origen.</td></tr>
                          }
                        </tbody>
                        <tfoot>
                          <tr class="siaf-table-row">
                            <td class="siaf-table-td font-bold" colspan="3">Total</td>
                            <td class="siaf-table-td text-right font-bold">{{ totalOrigenes() }}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </section>

                  <section class="flex flex-col gap-siaf-sm" aria-labelledby="historial-destinos">
                    <div class="flex flex-wrap items-center justify-between gap-siaf-md">
                      <h3 id="historial-destinos" class="m-0 text-sm font-bold uppercase text-text">Cuentas de destino - Crédito</h3>
                      <div class="w-full sm:w-[320px]">
                        <siaf-input ariaLabel="Buscar cuenta de destino" placeholder="Buscar por ID, número o descripción" leadingIcon="search" [clearable]="true" [value]="busquedaDestino()" (valueChange)="buscarDestino($event)" />
                      </div>
                    </div>
                    <div class="siaf-table-shell">
                      <table class="siaf-table min-w-[720px]">
                        <caption class="sr-only">Cuentas de destino - Crédito</caption>
                        <thead>
                          <tr class="siaf-table-head-row">
                            <th siafOrdenable="idCorrelativo" [orden]="ordenDestino()" (ordenChange)="ordenDestino.set($event); paginaDestino.set(1)" class="siaf-table-th w-[100px]" [siafTooltip]="abrev.idCorrelativo.termino">{{ abrev.idCorrelativo.abreviatura }}</th>
                            <th siafOrdenable="numero" [orden]="ordenDestino()" (ordenChange)="ordenDestino.set($event); paginaDestino.set(1)" class="siaf-table-th w-[300px]">Número</th>
                            <th siafOrdenable="descripcion" [orden]="ordenDestino()" (ordenChange)="ordenDestino.set($event); paginaDestino.set(1)" class="siaf-table-th">Descripción</th>
                            <th siafOrdenable="valor" [orden]="ordenDestino()" (ordenChange)="ordenDestino.set($event); paginaDestino.set(1)" class="siaf-table-th w-[170px] text-right">Importe</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (m of destinosPagina(); track m.idCorrelativo) {
                            <tr class="siaf-table-row">
                              <td class="siaf-table-td">{{ m.idCorrelativo }}</td>
                              <td class="siaf-table-td">{{ m.numero }}</td>
                              <td class="siaf-table-td">{{ m.descripcion }}</td>
                              <td class="siaf-table-td text-right">{{ m.importe }}</td>
                            </tr>
                          } @empty {
                            <tr class="siaf-table-row"><td class="siaf-table-td text-center" colspan="4">No se encontraron cuentas de destino.</td></tr>
                          }
                        </tbody>
                        <tfoot>
                          <tr class="siaf-table-row">
                            <td class="siaf-table-td font-bold" colspan="3">Total</td>
                            <td class="siaf-table-td text-right font-bold">{{ totalDestinos() }}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                    <siaf-pagination
                      navigation="Activate"
                      position="Bottom"
                      [rowPage]="true"
                      [page]="paginaDestino()"
                      [pageSize]="filasDestino()"
                      [totalItems]="destinosFiltrados().length"
                      [totalPages]="totalPaginasDestino()"
                      [rowsPerPage]="filasDestino()"
                      (previous)="paginaDestino.set(paginaDestino() - 1)"
                      (next)="paginaDestino.set(paginaDestino() + 1)"
                      (rowsPerPageChange)="filasDestino.set($event); paginaDestino.set(1)"
                    />
                  </section>

                  <siaf-solicitude-form-card [bordered]="true">
                    <dl class="m-0 grid gap-siaf-md sm:grid-cols-3">
                      @for (firma of firmas(); track firma.etiqueta) {
                        <div class="grid gap-siaf-xs">
                          <div>
                            <dt class="siaf-text-overline-medium text-text-muted">{{ firma.etiqueta }}</dt>
                            <dd class="m-0 text-sm font-bold">{{ firma.usuario || '-' }}</dd>
                          </div>
                          <div>
                            <dt class="siaf-text-overline-medium text-text-muted">Fecha</dt>
                            <dd class="m-0 whitespace-pre text-sm font-bold">{{ firma.fecha || '-' }}</dd>
                          </div>
                        </div>
                      }
                    </dl>
                  </siaf-solicitude-form-card>
                </section>
              }
            </div>
          </div>
        </aside>
      </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegistroHistorialPanelComponent {
  private readonly solicitudesApi = inject(SolicitudesApiService);
  readonly anim = new SidePanelAnimacion();
  readonly abrev = ABREVIATURAS;

  readonly actual = signal<RegistroHistorial | null>(null);
  /** Solicitudes ya pedidas (por id de documento), para la fecha y las firmas. */
  private readonly solicitudes = signal<Record<string, SolicitudResponse>>({});

  /** Registro pulsado; con `null` el panel se cierra. */
  @Input() set registro(valor: RegistroHistorial | null) {
    this.actual.set(valor);
    this.busquedaDestino.set('');
    this.paginaDestino.set(1);
    this.anim.actualizar(!!valor);
    if (valor && !this.solicitudes()[valor.documentoId]) {
      this.solicitudesApi.obtenerDetalle(valor.documentoId).subscribe((s) => this.solicitudes.update((m) => ({ ...m, [valor.documentoId]: s })));
    }
  }

  @Output() closed = new EventEmitter<void>();

  private historial() {
    const r = this.actual();
    return (r && this.solicitudes()[r.documentoId]?.historialEstados) || [];
  }

  /** Una sola tarjeta: el documento que creó el registro. */
  readonly pasos = computed((): StepItem[] => {
    const r = this.actual();
    if (!r) return [];
    const creado = this.historial().find((h) => h.estadoNuevo === 'ELABORADO')?.createdAt;
    return [
      {
        label: r.numeroDocumento,
        fields: [
          { label: 'N° documento', value: r.numeroDocumento, weight: 'bold' },
          { label: 'Tipo de acción', value: 'Creación', weight: 'bold' },
          { label: 'Fecha', value: fechaCorta(creado), weight: 'bold' },
        ],
      },
    ];
  });

  /** Movimientos con el número y la descripción de cada cuenta de registro: primero los débitos. */
  /** Movimientos con su número y descripción, ordenados por ID. */
  private readonly movimientos = computed(() => {
    const r = this.actual();
    if (!r) return [];
    const cuentas = new Map(cuentasRegistroDe(r.cuentaBancaria).map((c) => [c.idCorrelativo, c]));
    return [...r.movimientos]
      .sort((a, b) => a.idCorrelativo.localeCompare(b.idCorrelativo))
      .map((m) => ({
        idCorrelativo: m.idCorrelativo,
        numero: cuentas.get(m.idCorrelativo)?.numero ?? '—',
        descripcion: cuentas.get(m.idCorrelativo)?.descripcion ?? '—',
        naturaleza: m.naturaleza,
        valor: m.importe,
        importe: formatoImporte(m.importe),
      }));
  });
  readonly origenes = computed(() => this.movimientos().filter((m) => m.naturaleza === 'Débito'));
  readonly destinos = computed(() => this.movimientos().filter((m) => m.naturaleza === 'Crédito'));
  readonly totalOrigenes = computed(() => formatoImporte(this.origenes().reduce((t, m) => t + m.valor, 0)));
  readonly totalDestinos = computed(() => formatoImporte(this.destinos().reduce((t, m) => t + m.valor, 0)));

  /** Destinos (pueden ser cientos): búsqueda por ID, número o descripción y paginación. */
  readonly busquedaDestino = signal('');
  readonly paginaDestino = signal(1);
  /** Columnas ordenadas en las cabeceras de orígenes y destinos (el importe ordena por su valor). */
  readonly ordenOrigen = signal<OrdenTabla | null>(null);
  readonly ordenDestino = signal<OrdenTabla | null>(null);
  readonly origenesOrdenados = computed(() => ordenarFilas(this.origenes(), this.ordenOrigen()));
  readonly filasDestino = signal(FILAS_POR_PAGINA);
  readonly destinosFiltrados = computed(() => {
    const q = normalizarTexto(this.busquedaDestino());
    if (!q) return this.destinos();
    return this.destinos().filter((m) => normalizarTexto(`${m.idCorrelativo} ${m.numero} ${m.descripcion}`).includes(q));
  });
  readonly totalPaginasDestino = computed(() => Math.max(1, Math.ceil(this.destinosFiltrados().length / this.filasDestino())));
  readonly destinosPagina = computed(() => {
    const desde = (Math.min(this.paginaDestino(), this.totalPaginasDestino()) - 1) * this.filasDestino();
    return ordenarFilas(this.destinosFiltrados(), this.ordenDestino()).slice(desde, desde + this.filasDestino());
  });

  buscarDestino(valor: string | number | string[]): void {
    this.busquedaDestino.set(String(Array.isArray(valor) ? valor[0] ?? '' : valor ?? ''));
    this.paginaDestino.set(1);
  }

  /** Elaborado, verificado y aprobado por. */
  readonly firmas = computed(() => {
    const historial = this.historial();
    const paso = (etiqueta: string, estado: string) => {
      const h = [...historial].reverse().find((x) => x.estadoNuevo === estado);
      const c = h?.creador;
      return {
        etiqueta,
        usuario: c ? [c.nombres, c.apellidoPaterno, c.apellidoMaterno].filter(Boolean).join(' ').toUpperCase() : '',
        fecha: fechaHora(h?.createdAt),
      };
    };
    return [paso('Elaborado por', 'ELABORADO'), paso('Verificado por', 'VERIFICADO'), paso('Aprobado por', 'APROBADO')];
  });
}

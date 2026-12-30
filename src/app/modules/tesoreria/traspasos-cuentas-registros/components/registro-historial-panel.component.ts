import { FILAS_POR_PAGINA, PaginationComponent } from '../../../../shared/components/pagination/pagination.component';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';

import { SolicitudResponse, SolicitudesApiService } from '../../../../core/api/solicitudes-api.service';
import { SolicitudeFormCardComponent } from '../../../../shared/components/solicitude-form-card/solicitude-form-card.component';
import { FocoDirective } from '../../../../shared/ui/foco/foco.directive';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { ReadonlyFieldComponent } from '../../../../shared/ui/readonly-field/readonly-field.component';
import { SidePanelAnimacion } from '../../../../shared/ui/side-panel-animacion';
import { StepItem, StepsComponent } from '../../../../shared/ui/steps/steps.component';
import { TooltipDirective } from '../../../../shared/ui/tooltip/tooltip.directive';
import { ABREVIATURAS } from '../../../../shared/utils/abreviaturas.util';
import { cuentaPorNumero, cuentasRegistroDe, entidadPorCodigo, formatoImporte } from '../../saldos-iniciales/models/saldo-inicial.model';
import type { AsignacionTraslado, MovimientoTraslado } from '../models/traslado.model';
import { Observable } from 'rxjs';
import { StatusTagComponent, type StatusTagTone } from '../../../../shared/ui/status-tag/status-tag.component';
import { CollapsibleCardComponent } from '../../../../shared/ui/collapsible-card/collapsible-card.component';
import { SummaryCardComponent, SummaryCardField } from '../../../../shared/ui/summary-card/summary-card.component';
import { FormTableSearchComponent } from '../../../../shared/components/form-table-search/form-table-search.component';

/** Lo que el panel muestra de un registro de traslado o de asignación financiera. */
export interface RegistroHistorial {
  registroId: string;
  documentoId: string;
  numeroDocumento: string;
  /** «Solicitud de Traslado de Recursos…» o «Solicitud de Asignación Financiera». */
  nombreDocumento: string;
  estado: 'Activo' | 'Inactivo';
  cuentaBancaria: string;
  moneda: string;
  /** Fecha de operación (ISO): la de la aprobación, cuando se movieron los saldos. */
  fechaOperacion: string;
  movimientoInterno: { codigo: string; denominacion: string; naturaleza: string; sigla: string };
  /** Textos propios de cada proceso. */
  textos: {
    /** «Traslado entre cuentas de registro» o «Asignación financiera». */
    seccion: string;
    /** «Total a trasladar» o «Total a asignar». */
    total: string;
    /** Abreviatura del importe de cada origen («Imp. a trasladar» / «Imp. a asignar»). */
    importeOrigen: { abreviatura: string; termino: string };
    /** «Motivo del traslado» o «Motivo de la asignación». */
    motivo: string;
  };
  /** Datos de la sección (tipo de traslado, periodicidad). */
  campos: { caption: string; value: string }[];
  /** Fecha y estado de procesamiento, al final de la sección como en el documento (2026-12-18). */
  procesamiento?: { fechaCaption: string; fecha: string; estado: string; motivo?: string };
  movimientos: MovimientoTraslado[];
  /** Pares origen → destino con su importe. */
  asignaciones: AsignacionTraslado[];
  /** Saldo de cada cuenta justo antes del registro («Saldo m. cuenta»). */
  saldosAntes: () => Observable<{ idCorrelativo: string; saldoAntes: number }[]>;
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
  imports: [StatusTagComponent, CollapsibleCardComponent, FocoDirective, FormTableSearchComponent, IconComponent, PaginationComponent, ReadonlyFieldComponent, SolicitudeFormCardComponent, StepsComponent, SummaryCardComponent, TooltipDirective],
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
            <h2 id="registro-historial-titulo" class="siaf-text-heading-6-bold-caps m-0 min-w-0 flex-1 text-text">Historial del registro</h2>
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

                  <siaf-solicitude-form-card title="Movimiento interno" [bordered]="true">
                    <siaf-summary-card [fields]="camposMovimiento()" [bordered]="true" [showClose]="false" />
                  </siaf-solicitude-form-card>

                  <siaf-solicitude-form-card title="Cuenta bancaria" [bordered]="true">
                    <siaf-summary-card [fields]="camposCuenta()" [bordered]="true" [showClose]="false" />
                  </siaf-solicitude-form-card>

                  <siaf-solicitude-form-card [title]="r.textos.seccion" [bordered]="true">
                    <div class="grid gap-x-siaf-lg gap-y-siaf-md md:grid-cols-3">
                      @for (c of r.campos; track c.caption) {
                        <readonly-field [caption]="c.caption" [value]="c.value" />
                      }
                    </div>

                    <h3 class="m-0 text-sm font-bold uppercase text-text">Cuentas de origen - Débito</h3>
                    @for (t of tarjetas(); track t.id) {
                      <siaf-collapsible-card class="block min-w-0" [expanded]="abiertas().has(t.id)" [closable]="false" (expandedChange)="alternar(t.id, $event)">
                        <div card-info class="grid items-center gap-x-siaf-xl gap-y-siaf-sm md:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
                          <div class="contents">
                            <div class="min-w-0">
                              <p class="siaf-text-body-2-bold m-0 truncate text-text" siafTooltip>{{ t.descripcion }}</p>
                              <p class="siaf-text-caption-1 m-0 truncate" siafTooltip>ID {{ t.id }} · N.° {{ t.numero }}</p>
                            </div>
                            <span class="siaf-text-body-2 inline-flex shrink-0 justify-self-end items-center gap-siaf-xs" tabindex="0" role="img" [attr.aria-label]="t.destinos.length + (t.destinos.length === 1 ? ' cuenta de destino' : ' cuentas de destino')" [siafTooltip]="t.destinos.length + (t.destinos.length === 1 ? ' cuenta de destino' : ' cuentas de destino')" data-contador><siaf-icon name="account_tree" [size]="20" />{{ t.destinos.length }}</span>
                          </div>
                          <div class="flex min-w-[140px] flex-col items-end gap-0.5 border-l border-[var(--sys-color-divider-default)] pl-siaf-lg text-right">
                            <span class="siaf-text-caption-1 uppercase text-[var(--sys-color-text-neutral-low)]" [siafTooltip]="abrev.saldoCuenta.termino">{{ abrev.saldoCuenta.abreviatura }}</span>
                            <span class="siaf-text-body-2-bold whitespace-nowrap text-[var(--sys-color-text-neutral-high)]">{{ t.saldo }}</span>
                          </div>
                          <div class="flex min-w-[140px] flex-col items-end gap-0.5 border-l border-[var(--sys-color-divider-default)] pl-siaf-lg text-right">
                            <span class="siaf-text-caption-1 uppercase text-[var(--sys-color-text-neutral-low)]">Saldo final</span>
                            <span class="siaf-text-body-2-bold whitespace-nowrap" [class.text-[var(--sys-color-text-feedback-danger)]]="t.saldoFinalNegativo" [class.text-[var(--sys-color-text-neutral-high)]]="!t.saldoFinalNegativo">{{ t.saldoFinal }}</span>
                          </div>
                        </div>

                        <div class="flex min-w-0 flex-col gap-siaf-md p-siaf-md">
                          <div class="flex min-h-10 flex-wrap items-center justify-between gap-siaf-md">
                            <h4 class="m-0 text-sm font-bold uppercase text-text">Cuentas de destino - Crédito</h4>
                            @if (t.destinos.length > filasMinimasBusqueda) {
                              <siaf-form-table-search placeholder="Buscar" [value]="busqueda(t.id)" (valueChange)="buscar(t.id, $event)" />
                            }
                          </div>
                          <div class="siaf-table-shell">
                            <table class="siaf-table w-full min-w-[720px]">
                              <caption class="sr-only">Cuentas de destino - Crédito de {{ t.id }}</caption>
                              <thead>
                                <tr class="siaf-table-head-row">
                                  <th class="siaf-table-th w-[48px]"><span class="sr-only">Asignada</span></th>
                                  <th class="siaf-table-th">Cuenta</th>
                                  <th class="siaf-table-th w-[150px] text-right" [siafTooltip]="abrev.saldoCuenta.termino">{{ abrev.saldoCuenta.abreviatura }}</th>
                                  <th class="siaf-table-th w-[150px] text-right" [siafTooltip]="abrev.importeAcreditar.termino">{{ abrev.importeAcreditar.abreviatura }}</th>
                                </tr>
                              </thead>
                              <tbody>
                                @for (d of paginaDe(t); track d.id) {
                                  <tr class="siaf-table-row">
                                    <td class="siaf-table-td"><siaf-icon name="subdirectory_arrow_right" [size]="20" /></td>
                                    <td class="siaf-table-td">
                                      <p class="siaf-text-body-2-bold m-0 text-text">{{ d.descripcion }}</p>
                                      <p class="siaf-text-caption-1 m-0 text-[var(--sys-color-text-neutral-medium)]">ID {{ d.id }} · N.° {{ d.numero }}</p>
                                    </td>
                                    <td class="siaf-table-td whitespace-nowrap text-right">{{ d.saldo }}</td>
                                    <td class="siaf-table-td whitespace-nowrap text-right">{{ d.importe }}</td>
                                  </tr>
                                } @empty {
                                  <tr class="siaf-table-row"><td class="siaf-table-td text-center" colspan="4">No se encontraron cuentas de destino.</td></tr>
                                }
                              </tbody>
                              <!-- Total de la tarjeta (todas las páginas), como en el formulario (2026-12-18). -->
                              <tfoot>
                                <tr class="siaf-table-row">
                                  <td class="siaf-table-td siaf-text-body-2-bold text-text" colspan="3">Total</td>
                                  <td class="siaf-table-td siaf-text-body-2-bold whitespace-nowrap text-right text-text">{{ t.importe }}</td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                          <siaf-pagination
                            navigation="Activate"
                            position="Bottom"
                            [rowPage]="true"
                            [page]="pagina(t.id)"
                            [pageSize]="filas(t.id)"
                            [totalItems]="filtrados(t).length"
                            [totalPages]="totalPaginas(t)"
                            [rowsPerPage]="filas(t.id)"
                            (previous)="irA(t.id, pagina(t.id) - 1)"
                            (next)="irA(t.id, pagina(t.id) + 1)"
                            (rowsPerPageChange)="cambiarFilas(t.id, $event)"
                          />
                        </div>
                      </siaf-collapsible-card>
                    } @empty {
                      <p class="m-0 text-sm">Sin cuentas de origen.</p>
                    }
                    <!-- Procesamiento, como en el documento aprobado: separado con una línea (2026-12-18). -->
                    @if (r.procesamiento; as pr) {
                      <div class="grid gap-x-siaf-lg gap-y-siaf-md border-t border-[var(--sys-color-divider-default)] pt-siaf-lg md:grid-cols-3" data-procesamiento>
                        <readonly-field [caption]="pr.fechaCaption" [value]="pr.fecha" />
                        <div class="relative flex min-h-10 min-w-0 items-center px-siaf-md">
                          <span class="siaf-text-caption-1-medium absolute -top-2.5 left-siaf-md text-[var(--sys-color-text-neutral-low)]">Estado de procesamiento</span>
                          <siaf-status-tag appearance="solid" size="small" [tone]="tonos[pr.estado]">{{ pr.estado }}</siaf-status-tag>
                        </div>
                        @if (pr.motivo; as rechazo) {
                          <readonly-field class="md:col-span-3" caption="Motivo del rechazo del procesamiento" [value]="rechazo" [multiline]="true" data-motivo-rechazo />
                        }
                      </div>
                    }
                  </siaf-solicitude-form-card>

                  <siaf-solicitude-form-card [title]="r.textos.motivo" [bordered]="true">
                    <readonly-field caption="Descripción" [value]="motivo() || '-'" />
                  </siaf-solicitude-form-card>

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
    this.busquedas.set({});
    this.paginas.set({});
    this.saldos.set(new Map());
    this.anim.actualizar(!!valor);
    if (valor) {
      const primero = valor.movimientos.filter((m) => m.naturaleza === 'Débito').map((m) => m.idCorrelativo).sort()[0];
      this.abiertas.set(new Set(primero ? [primero] : []));
      valor.saldosAntes().subscribe((lista) => {
        if (this.actual() === valor) this.saldos.set(new Map(lista.map((x) => [x.idCorrelativo, x.saldoAntes])));
      });
    }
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

  /** Saldo de cada cuenta justo antes del registro, por ID. */
  private readonly saldos = signal(new Map<string, number>());

  readonly camposMovimiento = computed((): SummaryCardField[] => {
    const m = this.actual()?.movimientoInterno;
    return m
      ? [
          { label: 'Código', value: m.codigo },
          { label: 'Denominación', value: m.denominacion },
          { label: 'Naturaleza del movimiento', value: m.naturaleza },
          { label: 'Sigla', value: m.sigla },
        ]
      : [];
  });

  readonly camposCuenta = computed((): SummaryCardField[] => {
    const r = this.actual();
    if (!r) return [];
    const c = cuentaPorNumero(r.cuentaBancaria);
    return [
      { label: 'Número de cuenta', value: r.cuentaBancaria },
      { label: 'Denominación', value: c?.denominacion ?? '—' },
      { label: 'Moneda', value: r.moneda },
      { label: 'Entidad', value: entidadPorCodigo(c?.entidadCodigo)?.denominacion ?? '—' },
    ];
  });

  /** Fecha de operación: la aprobación, cuando se movieron los saldos. */
  readonly tonos: Record<string, StatusTagTone> = { Pendiente: 'warning', Registrado: 'default', Procesado: 'success', Rechazado: 'danger' };
  readonly simbolo = computed(() => (this.actual()?.moneda === 'USD' ? 'US$' : 'S/'));

  /** Motivo del documento, sin el prefijo del ente rector («[DGTP] …»). */
  readonly motivo = computed(() => {
    const r = this.actual();
    return ((r && this.solicitudes()[r.documentoId]?.asuntoMotivo) || '').replace(/^\[[^\]]*\]\s*/, '');
  });

  /** Una tarjeta por cuenta de origen, con sus destinos, el saldo antes del registro y los importes. */
  readonly tarjetas = computed(() => {
    const r = this.actual();
    if (!r) return [];
    const cuentas = new Map(cuentasRegistroDe(r.cuentaBancaria).map((c) => [c.idCorrelativo, c]));
    const saldos = this.saldos();
    const saldo = (id: string) => (saldos.has(id) ? formatoImporte(saldos.get(id)!) : '—');
    // Procesamiento rechazado: el importe no se movió (2026-12-29).
    const rechazado = r.procesamiento?.estado === 'Rechazado';
    const final = (id: string, importe: number) => (saldos.has(id) ? saldos.get(id)! - (rechazado ? 0 : importe) : null);
    const origenes = r.movimientos.filter((m) => m.naturaleza === 'Débito').sort((a, b) => a.idCorrelativo.localeCompare(b.idCorrelativo));
    return origenes.map((o) => ({
      id: o.idCorrelativo,
      descripcion: cuentas.get(o.idCorrelativo)?.descripcion ?? '—',
      numero: cuentas.get(o.idCorrelativo)?.numero ?? '—',
      saldo: saldo(o.idCorrelativo),
      importe: formatoImporte(o.importe),
      saldoFinal: final(o.idCorrelativo, o.importe) === null ? '—' : formatoImporte(final(o.idCorrelativo, o.importe)!),
      saldoFinalNegativo: (final(o.idCorrelativo, o.importe) ?? 0) < 0,
      destinos: r.asignaciones
        .filter((a) => a.origen === o.idCorrelativo)
        .map((a) => ({
          id: a.destino,
          descripcion: cuentas.get(a.destino)?.descripcion ?? '—',
          numero: cuentas.get(a.destino)?.numero ?? '—',
          saldo: saldo(a.destino),
          importe: formatoImporte(a.importe),
        })),
    }));
  });
  readonly total = computed(() =>
    formatoImporte((this.actual()?.movimientos ?? []).filter((m) => m.naturaleza === 'Débito').reduce((t, m) => t + m.importe, 0)),
  );

  /** Tarjetas abiertas (por ID de origen): la primera, al abrir el panel. */
  readonly abiertas = signal<Set<string>>(new Set());
  alternar(id: string, abierta: boolean): void {
    this.abiertas.update((s) => {
      const n = new Set(s);
      if (abierta) n.add(id);
      else n.delete(id);
      return n;
    });
  }

  /** Búsqueda y paginación de los destinos de cada origen (pueden ser cientos). */
  readonly filasMinimasBusqueda = 5;
  private readonly busquedas = signal<Record<string, string>>({});
  private readonly paginas = signal<Record<string, number>>({});
  private readonly filasPorOrigen = signal<Record<string, number>>({});
  busqueda(id: string): string { return this.busquedas()[id] ?? ''; }
  pagina(id: string): number { return this.paginas()[id] ?? 1; }
  filas(id: string): number { return this.filasPorOrigen()[id] ?? FILAS_POR_PAGINA; }
  buscar(id: string, valor: string): void {
    this.busquedas.update((m) => ({ ...m, [id]: valor }));
    this.irA(id, 1);
  }
  irA(id: string, pagina: number): void { this.paginas.update((m) => ({ ...m, [id]: pagina })); }
  cambiarFilas(id: string, filas: number): void {
    this.filasPorOrigen.update((m) => ({ ...m, [id]: filas }));
    this.irA(id, 1);
  }
  filtrados<T extends { id: string; numero: string; descripcion: string }>(t: { id: string; destinos: T[] }): T[] {
    const q = normalizarTexto(this.busqueda(t.id));
    return q ? t.destinos.filter((d) => normalizarTexto(`${d.id} ${d.numero} ${d.descripcion}`).includes(q)) : t.destinos;
  }
  totalPaginas(t: { id: string; destinos: { id: string; numero: string; descripcion: string }[] }): number {
    return Math.max(1, Math.ceil(this.filtrados(t).length / this.filas(t.id)));
  }
  paginaDe<T extends { id: string; numero: string; descripcion: string }>(t: { id: string; destinos: T[] }): T[] {
    const desde = (Math.min(this.pagina(t.id), this.totalPaginas(t)) - 1) * this.filas(t.id);
    return this.filtrados(t).slice(desde, desde + this.filas(t.id));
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

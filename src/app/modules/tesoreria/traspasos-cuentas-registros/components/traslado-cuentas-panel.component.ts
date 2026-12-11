import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import type { Observable } from 'rxjs';

import { FormTableSearchComponent } from '../../../../shared/components/form-table-search/form-table-search.component';
import { FILAS_POR_PAGINA, PaginationComponent } from '../../../../shared/components/pagination/pagination.component';
import { CollapsibleCardComponent } from '../../../../shared/ui/collapsible-card/collapsible-card.component';
import { ExpansionPanelComponent } from '../../../../shared/ui/expansion-panel/expansion-panel.component';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { ReadonlyFieldComponent } from '../../../../shared/ui/readonly-field/readonly-field.component';
import { SidePanelComponent } from '../../../../shared/ui/side-panel/side-panel.component';
import { SummaryCardComponent, SummaryCardField } from '../../../../shared/ui/summary-card/summary-card.component';
import { TooltipDirective } from '../../../../shared/ui/tooltip/tooltip.directive';
import { ABREVIATURAS } from '../../../../shared/utils/abreviaturas.util';
import { cuentaPorNumero, cuentasRegistroDe, formatoFecha, formatoImporte } from '../../saldos-iniciales/models/saldo-inicial.model';
import { TrasladosApiService } from '../api/traslados-api.service';
import { NOMBRE_TIPO_TRASLADO, asignacionesDe, tipoTrasladoDe, type TrasladoRegistro } from '../models/traslado.model';

/** Lo que el panel necesita de un registro: sirve para el traslado y para la asignación financiera. */
export type RegistroConCuentas = Pick<TrasladoRegistro, 'id' | 'secuencia' | 'fechaRegistro' | 'cuentaBancaria' | 'moneda' | 'total' | 'movimientos'>;
/** Textos y datos propios de cada proceso (por defecto, los del traslado). */
export interface OpcionesPanelCuentas {
  titulo: string;
  campo: { caption: string; value: string } | null;
  total: string;
  importeOrigen: { abreviatura: string; termino: string };
  saldosAntes: ((id: string) => Observable<{ idCorrelativo: string; saldoAntes: number }[]>) | null;
}

type Destino = { id: string; descripcion: string; numero: string; saldo: string; importe: string };
type Tarjeta = { id: string; descripcion: string; numero: string; saldo: string; importe: string; destinos: Destino[] };

const normalizar = (texto: string): string => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Panel lateral «Detalle del traslado» de la pestaña Registros: la cuenta bancaria del registro (plegable), el resumen
 * y una tarjeta plegable por cuenta de origen con sus destinos, como en el documento de traslado. «Saldo m. cuenta» es
 * el saldo de cada cuenta justo antes del traslado. Cada origen tiene su buscador (con más de 5 destinos) y paginación.
 *
 * Lo abre «Ver detalle del traslado»: con `registro` en `null` queda cerrado.
 */
const OPCIONES_TRASLADO: OpcionesPanelCuentas = {
  titulo: 'Detalle del traslado',
  campo: null,
  total: 'Total a trasladar',
  importeOrigen: ABREVIATURAS.importeDebitar,
  saldosAntes: null,
};

@Component({
  selector: 'siaf-traslado-cuentas-panel',
  standalone: true,
  imports: [CollapsibleCardComponent, ExpansionPanelComponent, FormTableSearchComponent, IconComponent, PaginationComponent, ReadonlyFieldComponent, SidePanelComponent, SummaryCardComponent, TooltipDirective],
  template: `
    <siaf-side-panel [title]="opc().titulo" [open]="!!actual()" [showFooter]="false" (closed)="closed.emit()">
      @if (actual(); as r) {
        <div class="grid min-w-0 gap-siaf-md">
          <siaf-expansion-panel title="Cuenta bancaria" [expanded]="false">
            <div class="grid gap-siaf-lg">
              <div class="grid gap-x-siaf-lg gap-y-siaf-md sm:grid-cols-3">
                <readonly-field caption="Secuencia" [value]="r.secuencia" />
                <readonly-field caption="Fecha de operación" [value]="formatoFecha(r.fechaRegistro)" />
                <readonly-field [caption]="opc().campo?.caption ?? 'Tipo de traslado'" [value]="opc().campo?.value ?? tipo(r)" />
              </div>
              <siaf-summary-card [fields]="camposCuenta()" [bordered]="true" [showClose]="false" />
            </div>
          </siaf-expansion-panel>

          <dl class="m-0 grid gap-siaf-lg rounded-siaf-md bg-[var(--sys-color-bg-surfaces-surface-low)] p-siaf-lg text-[var(--sys-color-text-neutral-medium)] md:grid-cols-3">
            <div class="flex flex-col gap-siaf-xs">
              <dt class="siaf-text-body-2-medium">Cuentas de origen</dt>
              <dd class="siaf-text-heading-5-bold m-0">{{ tarjetas().length }}</dd>
            </div>
            <div class="flex flex-col gap-siaf-xs">
              <dt class="siaf-text-body-2-medium">Cuentas de destino</dt>
              <dd class="siaf-text-heading-5-bold m-0">{{ totalDestinos() }}</dd>
            </div>
            <div class="flex flex-col gap-siaf-xs">
              <dt class="siaf-text-body-2-medium">{{ opc().total }}</dt>
              <dd class="siaf-text-heading-5-bold m-0">{{ r.moneda === 'USD' ? 'US$' : 'S/' }} {{ formatoImporte(r.total) }}</dd>
            </div>
          </dl>

          <h3 class="m-0 text-sm font-bold uppercase text-text">Cuentas de origen - Débito</h3>
          @for (t of tarjetas(); track t.id) {
            <siaf-collapsible-card class="block min-w-0" [expanded]="abiertas().has(t.id)" [closable]="false" (expandedChange)="alternar(t.id, $event)">
              <div card-info class="grid items-center gap-siaf-md md:grid-cols-[minmax(0,1fr)_120px_140px_140px]">
                <div class="min-w-0">
                  <p class="siaf-text-body-2-bold m-0 truncate text-text" siafTooltip>{{ t.descripcion }}</p>
                  <p class="siaf-text-caption-1 m-0 truncate" siafTooltip>ID {{ t.id }} · N.° {{ t.numero }}</p>
                </div>
                <span class="siaf-text-body-2 inline-flex items-center gap-siaf-xs">
                  <siaf-icon name="account_tree" [size]="20" />{{ t.destinos.length }} {{ t.destinos.length === 1 ? 'destino' : 'destinos' }}
                </span>
                <div class="flex min-w-0 flex-col items-end gap-0.5 text-right">
                  <span class="siaf-text-caption-1 uppercase text-[var(--sys-color-text-neutral-low)]" [siafTooltip]="abrev.saldoCuenta.termino">{{ abrev.saldoCuenta.abreviatura }}</span>
                  <span class="siaf-text-body-2-bold whitespace-nowrap text-[var(--sys-color-text-neutral-high)]">{{ t.saldo }}</span>
                </div>
                <div class="flex min-w-0 flex-col items-end gap-0.5 text-right">
                  <span class="siaf-text-caption-1 uppercase text-[var(--sys-color-text-neutral-low)]" [siafTooltip]="opc().importeOrigen.termino">{{ opc().importeOrigen.abreviatura }}</span>
                  <span class="siaf-text-body-2-bold whitespace-nowrap text-[var(--sys-color-text-neutral-high)]">{{ t.importe }}</span>
                </div>
              </div>

              <div class="flex min-w-0 flex-col gap-siaf-md p-siaf-md">
                <div class="flex min-h-10 flex-wrap items-center justify-between gap-siaf-md">
                  <h4 class="m-0 text-sm font-bold uppercase text-text">Cuentas de destino - Crédito</h4>
                  @if (t.destinos.length > filasMinimasBusqueda) {
                    <siaf-form-table-search placeholder="Buscar" [live]="true" [value]="busqueda(t.id)" (valueChange)="buscar(t.id, $event)" />
                  }
                </div>
                <div class="siaf-table-shell">
                  <table class="siaf-table w-full min-w-[640px] table-fixed">
                    <caption class="sr-only">Cuentas de destino - Crédito de {{ t.id }}</caption>
                    <thead>
                      <tr class="siaf-table-head-row">
                        <th class="siaf-table-th w-[48px]"><span class="sr-only">Asignada</span></th>
                        <th class="siaf-table-th">Descripción</th>
                        <th class="siaf-table-th w-[30%]">Número</th>
                        <th class="siaf-table-th w-[140px] text-right" [siafTooltip]="abrev.saldoCuenta.termino">{{ abrev.saldoCuenta.abreviatura }}</th>
                        <th class="siaf-table-th w-[140px] text-right" [siafTooltip]="abrev.importeAcreditar.termino">{{ abrev.importeAcreditar.abreviatura }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (d of paginaDe(t); track d.id) {
                        <tr class="siaf-table-row">
                          <td class="siaf-table-td"><siaf-icon name="subdirectory_arrow_right" [size]="20" /></td>
                          <td class="siaf-table-td truncate" siafTooltip>{{ d.id }} - {{ d.descripcion }}</td>
                          <td class="siaf-table-td truncate" siafTooltip>{{ d.numero }}</td>
                          <td class="siaf-table-td whitespace-nowrap text-right">{{ d.saldo }}</td>
                          <td class="siaf-table-td whitespace-nowrap text-right">{{ d.importe }}</td>
                        </tr>
                      } @empty {
                        <tr class="siaf-table-row"><td class="siaf-table-td text-center" colspan="5">No se encontraron cuentas de destino.</td></tr>
                      }
                    </tbody>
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
        </div>
      }
    </siaf-side-panel>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrasladoCuentasPanelComponent {
  tipo(r: RegistroConCuentas): string {
    return NOMBRE_TIPO_TRASLADO[tipoTrasladoDe(r as TrasladoRegistro) ?? 'origen'];
  }

  private readonly trasladosApi = inject(TrasladosApiService);
  readonly abrev = ABREVIATURAS;
  readonly formatoFecha = formatoFecha;
  readonly formatoImporte = formatoImporte;

  /** Textos y saldos de otro proceso (asignación); sin ellos, los del traslado. Va antes de `registro`. */
  @Input() set opciones(valor: Partial<OpcionesPanelCuentas> | null | undefined) {
    this.opc.set({ ...OPCIONES_TRASLADO, ...(valor ?? {}) });
  }
  readonly opc = signal<OpcionesPanelCuentas>(OPCIONES_TRASLADO);

  /** Registro a mostrar; `null` cierra el panel. Abre el primer origen y pide los saldos antes del traslado. */
  @Input() set registro(valor: RegistroConCuentas | null | undefined) {
    this.actual.set(valor ?? null);
    this.busquedas.set({});
    this.paginas.set({});
    this.saldos.set(new Map());
    if (!valor) return;
    const primero = valor.movimientos.filter((m) => m.naturaleza === 'Débito').map((m) => m.idCorrelativo).sort()[0];
    this.abiertas.set(new Set(primero ? [primero] : []));
    (this.opc().saldosAntes ?? ((id: string) => this.trasladosApi.saldosAntes(id)))(valor.id).subscribe((lista) => {
      if (this.actual() === valor) this.saldos.set(new Map(lista.map((x) => [x.idCorrelativo, x.saldoAntes])));
    });
  }

  @Output() closed = new EventEmitter<void>();

  readonly actual = signal<RegistroConCuentas | null>(null);
  private readonly saldos = signal(new Map<string, number>());

  readonly camposCuenta = computed((): SummaryCardField[] => {
    const r = this.actual();
    if (!r) return [];
    return [
      { label: 'Número de cuenta', value: r.cuentaBancaria },
      { label: 'Denominación', value: cuentaPorNumero(r.cuentaBancaria)?.denominacion ?? '' },
      { label: 'Moneda', value: r.moneda },
    ];
  });

  /** Una tarjeta por cuenta de origen con sus destinos, el saldo antes del traslado y los importes. */
  readonly tarjetas = computed((): Tarjeta[] => {
    const r = this.actual();
    if (!r) return [];
    const cuentas = new Map(cuentasRegistroDe(r.cuentaBancaria).map((c) => [c.idCorrelativo, c]));
    const saldos = this.saldos();
    const saldo = (id: string) => (saldos.has(id) ? formatoImporte(saldos.get(id)!) : '—');
    const pares = asignacionesDe(r as TrasladoRegistro);
    return r.movimientos
      .filter((m) => m.naturaleza === 'Débito')
      .sort((a, b) => a.idCorrelativo.localeCompare(b.idCorrelativo))
      .map((o) => ({
        id: o.idCorrelativo,
        descripcion: cuentas.get(o.idCorrelativo)?.descripcion ?? '—',
        numero: cuentas.get(o.idCorrelativo)?.numero ?? '—',
        saldo: saldo(o.idCorrelativo),
        importe: formatoImporte(o.importe),
        destinos: pares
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
  readonly totalDestinos = computed(() => this.actual()?.movimientos.filter((m) => m.naturaleza === 'Crédito').length ?? 0);

  readonly abiertas = signal<Set<string>>(new Set());
  alternar(id: string, abierta: boolean): void {
    this.abiertas.update((s) => {
      const n = new Set(s);
      if (abierta) n.add(id);
      else n.delete(id);
      return n;
    });
  }

  /** Búsqueda y paginación de los destinos de cada origen. */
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
  filtrados(t: Tarjeta): Destino[] {
    const q = normalizar(this.busqueda(t.id));
    return q ? t.destinos.filter((d) => normalizar(`${d.id} ${d.numero} ${d.descripcion}`).includes(q)) : t.destinos;
  }
  totalPaginas(t: Tarjeta): number {
    return Math.max(1, Math.ceil(this.filtrados(t).length / this.filas(t.id)));
  }
  paginaDe(t: Tarjeta): Destino[] {
    const desde = (Math.min(this.pagina(t.id), this.totalPaginas(t)) - 1) * this.filas(t.id);
    return this.filtrados(t).slice(desde, desde + this.filas(t.id));
  }
}

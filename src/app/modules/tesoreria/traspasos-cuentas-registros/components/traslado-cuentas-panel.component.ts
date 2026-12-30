import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import type { Observable } from 'rxjs';

import { FormTableSearchComponent } from '../../../../shared/components/form-table-search/form-table-search.component';
import { FILAS_POR_PAGINA, PaginationComponent } from '../../../../shared/components/pagination/pagination.component';
import { ExpansionPanelComponent } from '../../../../shared/ui/expansion-panel/expansion-panel.component';
import { ReadonlyFieldComponent } from '../../../../shared/ui/readonly-field/readonly-field.component';
import { SidePanelComponent } from '../../../../shared/ui/side-panel/side-panel.component';
import { StatusTagComponent, type StatusTagTone } from '../../../../shared/ui/status-tag/status-tag.component';
import { SummaryCardComponent, type SummaryCardField } from '../../../../shared/ui/summary-card/summary-card.component';
import { TooltipDirective } from '../../../../shared/ui/tooltip/tooltip.directive';
import { ABREVIATURAS } from '../../../../shared/utils/abreviaturas.util';
import { cuentasRegistroDe, formatoFecha, formatoImporte } from '../../saldos-iniciales/models/saldo-inicial.model';
import { TrasladosApiService } from '../api/traslados-api.service';
import { NOMBRE_TIPO_TRASLADO, anioMesDePeriodo, tipoTrasladoDe, type EstadoProcesamientoTraslado, type TrasladoRegistro } from '../models/traslado.model';

/** Lo que el panel necesita de un registro: sirve para el traslado y para la asignación financiera. */
export type RegistroConCuentas = Pick<TrasladoRegistro, 'id' | 'secuencia' | 'fechaRegistro' | 'cuentaBancaria' | 'moneda' | 'total' | 'movimientos'> & { periodo?: string };
/** Textos y datos propios de cada proceso (por defecto, los del traslado). */
export interface OpcionesPanelCuentas {
  titulo: string;
  campo: { caption: string; value: string } | null;
  /** Fecha que reemplaza a «Fecha de operación» (el traslado muestra la de traslado, 2026-12-28). */
  fecha: { caption: string; value: string } | null;
  /** Fecha en que el Motor procesó el traslado; `null` no la muestra. */
  fechaProcesamiento: { caption: string; value: string } | null;
  total: string;
  importeOrigen: { abreviatura: string; termino: string };
  saldosAntes: ((id: string) => Observable<{ idCorrelativo: string; saldoAntes: number }[]>) | null;
  /** Estado de procesamiento y, si el Motor lo rechazó, su motivo (2026-12-29). */
  procesamiento: { estado: EstadoProcesamientoTraslado; motivo?: string } | null;
  /** Número a mostrar cuando el usuario no puede ver la cuenta completa; `null` usa el del registro. */
  cuentaBancaria: string | null;
  /** Deducción: la cuenta única es la de destino aunque haya un solo origen. */
  principalDestino: boolean;
  /** Asignación: los destinos como la plantilla (Entidad / UE, FF/SUB FF y Concepto, sin saldo; 2026-12-17). */
  clasificacion: ((id: string) => { fuente: string; concepto: string }) | null;
}

type Fila = { id: string; descripcion: string; numero: string; saldo: string; importe: string };
type Principal = Fila & { rol: 'origen' | 'destino'; saldoFinal: string };

const normalizar = (texto: string): string => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Panel lateral «Detalle del traslado» de la pestaña Registros (2026-12-29): la cuenta única (origen o, en «Por
 * cuenta de destino», destino) en un desplegable cerrado con los datos del registro, su saldo m. cuenta, importe y saldo
 * final, y debajo las demás cuentas en una tabla simple con buscador (más de 5), paginación y fila Total, como en Saldos iniciales. «Saldo m. cuenta» es el
 * saldo de cada cuenta justo antes del traslado.
 *
 * Lo abre «Ver detalle del traslado»: con `registro` en `null` queda cerrado.
 */
const OPCIONES_TRASLADO: OpcionesPanelCuentas = {
  titulo: 'Detalle del traslado',
  campo: null,
  fecha: null,
  fechaProcesamiento: null,
  total: 'Total a trasladar',
  importeOrigen: ABREVIATURAS.importeDebitar,
  saldosAntes: null,
  clasificacion: null,
  procesamiento: null,
  cuentaBancaria: null,
  principalDestino: false,
};

@Component({
  selector: 'siaf-traslado-cuentas-panel',
  standalone: true,
  imports: [ExpansionPanelComponent, StatusTagComponent, SummaryCardComponent, FormTableSearchComponent, PaginationComponent, ReadonlyFieldComponent, SidePanelComponent, TooltipDirective],
  template: `
    <siaf-side-panel [title]="opc().titulo" [open]="!!actual()" [showFooter]="false" (closed)="closed.emit()">
      @if (actual(); as r) {
        @if (vista(); as v) {
        <div class="grid min-w-0 gap-siaf-lg">
          <!-- La cuenta única va en el desplegable, como en «Saldos iniciales libretas» (Figma 23870:87948, 2026-12-29). -->
          <siaf-expansion-panel [title]="v.principal.rol === 'origen' ? 'Cuenta de origen - Débito' : 'Cuenta de destino - Crédito'" [expanded]="false" data-cuenta-principal>
            <div class="grid min-w-0 gap-siaf-lg pt-siaf-xs">
              <div class="grid gap-x-siaf-lg gap-y-siaf-md sm:grid-cols-3">
                <readonly-field caption="Secuencia" [value]="r.secuencia" />
                <readonly-field [caption]="opc().fecha?.caption ?? 'Fecha de operación'" [value]="opc().fecha?.value ?? formatoFecha(r.fechaRegistro)" />
                @if (opc().fechaProcesamiento; as fp) {
                  <readonly-field [caption]="fp.caption" [value]="fp.value" />
                }
                @if (opc().campo; as c) {
                  <readonly-field [caption]="c.caption" [value]="c.value" />
                } @else {
                  @let pm = anioMes(r);
                  <readonly-field caption="Año del período" [value]="pm.anio" />
                  <readonly-field caption="Mes del período" [value]="pm.mes" />
                }
                <readonly-field caption="Cuenta bancaria" [value]="opc().cuentaBancaria ?? r.cuentaBancaria" />
                <readonly-field caption="Moneda" [value]="r.moneda" />
                @if (opc().procesamiento; as pr) {
                  <div class="relative flex min-h-10 min-w-0 items-center px-siaf-md" data-procesamiento>
                    <span class="siaf-text-caption-1-medium absolute -top-2.5 left-siaf-md text-[var(--sys-color-text-neutral-low)]">Estado de procesamiento</span>
                    <siaf-status-tag appearance="solid" size="small" [tone]="tonos[pr.estado]">{{ pr.estado }}</siaf-status-tag>
                  </div>
                  @if (pr.motivo; as rechazo) {
                    <readonly-field class="sm:col-span-3" caption="Motivo del rechazo del procesamiento" [value]="rechazo" [multiline]="true" data-motivo-rechazo />
                  }
                }
              </div>
              <section class="grid gap-siaf-md">
                <h4 class="m-0 text-sm font-bold uppercase text-text">Cuenta de registro</h4>
                <siaf-summary-card [fields]="camposCuenta()" [bordered]="true" [showClose]="false" />
              </section>
              <section class="grid gap-siaf-md">
                <h4 class="m-0 text-sm font-bold uppercase text-text">Importes</h4>
                <div class="grid gap-x-siaf-lg gap-y-siaf-md sm:grid-cols-3">
                  <readonly-field [caption]="abrev.saldoCuenta.abreviatura" [siafTooltip]="abrev.saldoCuenta.termino" [value]="v.principal.saldo" [bold]="true" [highlight]="true" />
                  <readonly-field [caption]="v.principal.rol === 'origen' ? opc().total : 'Total a recibir'" [value]="v.principal.importe" [bold]="true" [highlight]="true" />
                  <readonly-field caption="Saldo final" [value]="v.principal.saldoFinal" [bold]="true" [highlight]="true" />
                </div>
              </section>
            </div>
          </siaf-expansion-panel>

          <!-- Cuentas asignadas en una tabla simple, como en Saldos iniciales (sin tarjeta plegable). -->
          <section class="grid min-w-0 gap-siaf-md">
            <h3 class="m-0 text-sm font-bold uppercase text-text">{{ v.principal.rol === 'origen' ? 'Cuentas de destino - Crédito' : 'Cuentas de origen - Débito' }}</h3>
            <siaf-form-table-search placeholder="Buscar" ariaLabel="Buscar cuentas" [showFilter]="false" [showMore]="false" [live]="true" [value]="busqueda()" (valueChange)="buscar($event)" />
            <div class="siaf-table-shell">
              <table class="siaf-table w-full" [class]="opc().clasificacion ? 'min-w-[700px]' : 'min-w-[640px]'">
                <caption class="sr-only">{{ v.principal.rol === 'origen' ? 'Cuentas de destino - Crédito' : 'Cuentas de origen - Débito' }}</caption>
                <thead>
                  <tr class="siaf-table-head-row">
                    @if (opc().clasificacion) {
                      <th class="siaf-table-th">Cuenta</th>
                      <th class="siaf-table-th w-[100px]" [siafTooltip]="abrev.fuenteFinanciamiento.termino">{{ abrev.fuenteFinanciamiento.abreviatura }}</th>
                      <th class="siaf-table-th w-[160px]">Concepto</th>
                      <th class="siaf-table-th w-[140px] text-right" [siafTooltip]="opc().importeOrigen.termino">{{ opc().importeOrigen.abreviatura }}</th>
                    } @else {
                      <th class="siaf-table-th">Cuenta</th>
                      <th class="siaf-table-th w-[140px] text-right" [siafTooltip]="abrev.saldoCuenta.termino">{{ abrev.saldoCuenta.abreviatura }}</th>
                      <th class="siaf-table-th w-[140px] text-right">Importe</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (d of paginaLista(); track d.id) {
                    <tr class="siaf-table-row">
                      <td class="siaf-table-td">
                        <p class="siaf-text-body-2-bold m-0 text-text">{{ d.descripcion }}</p>
                        <p class="siaf-text-caption-1 m-0">ID {{ d.id }} · N.° {{ d.numero }}</p>
                      </td>
                      @if (opc().clasificacion; as cl) {
                        @let c = cl(d.id);
                        <td class="siaf-table-td">{{ c.fuente }}</td>
                        <td class="siaf-table-td">{{ c.concepto }}</td>
                      } @else {
                        <td class="siaf-table-td whitespace-nowrap text-right">{{ d.saldo }}</td>
                      }
                      <td class="siaf-table-td whitespace-nowrap text-right">{{ d.importe }}</td>
                    </tr>
                  } @empty {
                    <tr class="siaf-table-row"><td class="siaf-table-td text-center" [attr.colspan]="opc().clasificacion ? 4 : 3">No se encontraron cuentas.</td></tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="siaf-table-row">
                    <td class="siaf-table-td siaf-text-body-2-bold text-text" [attr.colspan]="opc().clasificacion ? 3 : 2">Total</td>
                    <td class="siaf-table-td siaf-text-body-2-bold whitespace-nowrap text-right text-text">{{ v.principal.importe }}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <siaf-pagination
              navigation="Activate"
              position="Bottom"
              [rowPage]="true"
              [page]="pagina()"
              [pageSize]="filas()"
              [totalItems]="filtrados().length"
              [totalPages]="totalPaginas()"
              [rowsPerPage]="filas()"
              (previous)="pagina.set(pagina() - 1)"
              (next)="pagina.set(pagina() + 1)"
              (rowsPerPageChange)="filas.set($event); pagina.set(1)"
            />
          </section>
        </div>
        }
      }
    </siaf-side-panel>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrasladoCuentasPanelComponent {
  anioMes(r: RegistroConCuentas): { anio: string; mes: string } {
    return anioMesDePeriodo(r.periodo, r.fechaRegistro);
  }

  tipo(r: RegistroConCuentas): string {
    return NOMBRE_TIPO_TRASLADO[tipoTrasladoDe(r as TrasladoRegistro) ?? 'origen'];
  }

  private readonly trasladosApi = inject(TrasladosApiService);
  readonly abrev = ABREVIATURAS;
  readonly tonos: Record<EstadoProcesamientoTraslado, StatusTagTone> = { Pendiente: 'warning', Registrado: 'default', Procesado: 'success', Rechazado: 'danger' };
  readonly formatoFecha = formatoFecha;
  readonly formatoImporte = formatoImporte;

  /** Textos y saldos de otro proceso (asignación); sin ellos, los del traslado. Va antes de `registro`. */
  @Input() set opciones(valor: Partial<OpcionesPanelCuentas> | null | undefined) {
    this.opc.set({ ...OPCIONES_TRASLADO, ...(valor ?? {}) });
  }
  readonly opc = signal<OpcionesPanelCuentas>(OPCIONES_TRASLADO);

  /** Registro a mostrar; `null` cierra el panel. Pide los saldos antes del traslado. */
  @Input() set registro(valor: RegistroConCuentas | null | undefined) {
    this.actual.set(valor ?? null);
    this.busqueda.set('');
    this.pagina.set(1);
    this.saldos.set(new Map());
    if (!valor) return;
    (this.opc().saldosAntes ?? ((id: string) => this.trasladosApi.saldosAntes(id)))(valor.id).subscribe((lista) => {
      if (this.actual() === valor) this.saldos.set(new Map(lista.map((x) => [x.idCorrelativo, x.saldoAntes])));
    });
  }

  @Output() closed = new EventEmitter<void>();

  readonly actual = signal<RegistroConCuentas | null>(null);
  private readonly saldos = signal(new Map<string, number>());

  /**
   * Cuenta principal y cuentas asignadas (2026-12-18): con un solo crédito y varios débitos («Por cuenta de destino»)
   * la principal es el destino; si no, el origen.
   */
  readonly vista = computed((): { principal: Principal; lista: Fila[] } | null => {
    const r = this.actual();
    if (!r) return null;
    const cuentas = new Map(cuentasRegistroDe(r.cuentaBancaria).map((c) => [c.idCorrelativo, c]));
    const saldos = this.saldos();
    const fila = (id: string, importe: number): Fila => ({
      id,
      descripcion: cuentas.get(id)?.descripcion ?? '—',
      numero: cuentas.get(id)?.numero ?? '—',
      saldo: saldos.has(id) ? formatoImporte(saldos.get(id)!) : '—',
      importe: formatoImporte(importe),
    });
    const debitos = r.movimientos.filter((m) => m.naturaleza === 'Débito');
    const creditos = r.movimientos.filter((m) => m.naturaleza === 'Crédito');
    const porDestino = creditos.length === 1 && (debitos.length > 1 || this.opc().principalDestino);
    const p = porDestino ? creditos[0] : debitos[0];
    if (!p) return null;
    const otros = (porDestino ? debitos : creditos).slice().sort((a, b) => a.idCorrelativo.localeCompare(b.idCorrelativo));
    const total = otros.reduce((t, m) => t + m.importe, 0);
    // Procesamiento rechazado: el importe no se movió, la cuenta conserva su saldo (2026-12-29).
    const movido = this.opc().procesamiento?.estado === 'Rechazado' ? 0 : total;
    const final = saldos.has(p.idCorrelativo) ? saldos.get(p.idCorrelativo)! + (porDestino ? movido : -movido) : null;
    return {
      principal: {
        ...fila(p.idCorrelativo, total),
        rol: porDestino ? 'destino' : 'origen',
        saldoFinal: final === null ? '—' : formatoImporte(final),
      },
      lista: otros.map((m) => fila(m.idCorrelativo, m.importe)),
    };
  });

  /** Tarjeta de la cuenta única; la descripción toma el espacio que dejan los códigos. */
  readonly camposCuenta = computed((): SummaryCardField[] => {
    const p = this.vista()?.principal;
    if (!p) return [];
    return [
      { label: 'ID correlativo', value: p.id, compact: true },
      { label: 'Número', value: p.numero, compact: true },
      { label: 'Descripción', value: p.descripcion },
    ];
  });

  /** Búsqueda y paginación de la tabla. */
  readonly busqueda = signal('');
  readonly pagina = signal(1);
  readonly filas = signal(FILAS_POR_PAGINA);
  buscar(valor: string): void {
    this.busqueda.set(valor);
    this.pagina.set(1);
  }
  readonly filtrados = computed((): Fila[] => {
    const lista = this.vista()?.lista ?? [];
    const q = normalizar(this.busqueda());
    return q ? lista.filter((d) => normalizar(`${d.id} ${d.numero} ${d.descripcion}`).includes(q)) : lista;
  });
  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.filtrados().length / this.filas())));
  readonly paginaLista = computed((): Fila[] => {
    const desde = (Math.min(this.pagina(), this.totalPaginas()) - 1) * this.filas();
    return this.filtrados().slice(desde, desde + this.filas());
  });
}

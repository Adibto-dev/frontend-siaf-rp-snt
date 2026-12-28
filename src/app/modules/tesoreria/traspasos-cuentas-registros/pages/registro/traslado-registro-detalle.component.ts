import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';

import { FormTableSearchComponent } from '../../../../../shared/components/form-table-search/form-table-search.component';
import { FILAS_POR_PAGINA, PaginationComponent } from '../../../../../shared/components/pagination/pagination.component';
import { SolicitudeFormCardComponent } from '../../../../../shared/components/solicitude-form-card/solicitude-form-card.component';
import { SolicitudePageLayoutComponent } from '../../../../../shared/components/solicitude-page-layout/solicitude-page-layout.component';
import { CollapsibleCardComponent } from '../../../../../shared/ui/collapsible-card/collapsible-card.component';
import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { MessageBoxComponent } from '../../../../../shared/ui/message-box/message-box.component';
import { ReadonlyFieldComponent } from '../../../../../shared/ui/readonly-field/readonly-field.component';
import { RecordStatusTagComponent } from '../../../../../shared/ui/record-status-tag/record-status-tag.component';
import { StatusTagComponent, type StatusTagTone } from '../../../../../shared/ui/status-tag/status-tag.component';
import { TooltipDirective } from '../../../../../shared/ui/tooltip/tooltip.directive';
import { ABREVIATURAS } from '../../../../../shared/utils/abreviaturas.util';
import { buildProcessBreadcrumbs } from '../../../../../shared/utils/breadcrumbs.util';
import { cuentaPorNumero, cuentasRegistroDe, formatoImporte } from '../../../saldos-iniciales/models/saldo-inicial.model';
import { TrasladosApiService } from '../../api/traslados-api.service';
import { PROCESS_ID, PROCESS_ROUTE } from '../../config/traslados.rutas';
import { MOVIMIENTO_INTERNO, NOMBRE_DOCUMENTO, anioMesDePeriodo, asignacionesDe, NOMBRE_TIPO_TRASLADO, tipoTrasladoDe, type EstadoProcesamientoTraslado, type TrasladoRegistro } from '../../models/traslado.model';

/** Una cuenta de registro del traslado con su importe y su saldo antes y después. */
interface CuentaDetalle {
  idCorrelativo: string;
  numero: string;
  descripcion: string;
  importe: number;
  saldoAntes: number;
  saldoDespues: number;
}

/** Colores del UI Kit (Flow tags): Pendiente amarillo, Registrado gris, Procesado verde, Rechazado rojo. */
const TONO_PROCESAMIENTO: Record<EstadoProcesamientoTraslado, StatusTagTone> = {
  Pendiente: 'warning',
  Registrado: 'default',
  Procesado: 'success',
  Rechazado: 'danger',
};

function fechaHora(iso: string | null | undefined, conHora = true): string {
  if (!iso) return '—';
  const f = new Date(iso);
  const dos = (n: number) => String(n).padStart(2, '0');
  const fecha = `${dos(f.getDate())}/${dos(f.getMonth() + 1)}/${f.getFullYear()}`;
  return conHora ? `${fecha} ${dos(f.getHours())}:${dos(f.getMinutes())}:${dos(f.getSeconds())}` : fecha;
}

/** Minúsculas y sin tildes, para buscar. */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * «Detalle del traslado entre cuentas de registros»: la información de un registro de la pestaña Registros, como el
 * Detalle del saldo inicial pero sin la cabecera del documento (ni etiqueta ni botones, solo «Regresar»). Muestra los
 * datos del registro con su estado de procesamiento, la cuenta de origen (débito) y las de destino (crédito) con el
 * saldo de cada una antes y después del traslado (siempre calculado, esté o no procesado), y el documento que lo creó.
 */
@Component({
  selector: 'siaf-traslado-registro-detalle',
  standalone: true,
  imports: [
    CollapsibleCardComponent,
    IconComponent,
    FormTableSearchComponent,
    MessageBoxComponent,
    NgTemplateOutlet,
    PaginationComponent,
    ReadonlyFieldComponent,
    RecordStatusTagComponent,
    SolicitudeFormCardComponent,
    SolicitudePageLayoutComponent,
    StatusTagComponent,
    TooltipDirective,
  ],
  template: `
    <div class="min-h-[calc(100vh-56px)] bg-[var(--sys-color-bg-surfaces-surface-lowest)] text-text">
      <siaf-solicitude-page-layout
        [breadcrumbs]="breadcrumbs"
        heading="Detalle del traslado entre cuentas de registros"
        [showReturn]="true"
        [showTag]="false"
        [customActions]="true"
        [showButtonGroup]="false"
        [loading]="cargando()"
        (returned)="regresar()"
      >
        @if (cargando()) {
          <div class="rounded-siaf-md bg-surface p-siaf-xl">
            <div class="grid grid-cols-3 gap-siaf-md">
              @for (i of [1, 2, 3]; track i) {
                <div class="siaf-skeleton-pulse h-4 w-32 rounded bg-[var(--sys-color-bg-surfaces-surface-low)]"></div>
              }
            </div>
          </div>
        } @else if (registro(); as r) {
          <siaf-solicitude-form-card title="Datos del registro">
            <div class="grid gap-x-siaf-lg gap-y-siaf-md sm:grid-cols-3">
              <readonly-field [caption]="abrev.secuencia.termino" [value]="r.secuencia" />
              <readonly-field [caption]="abrev.fechaTraslado.termino" [value]="fecha(r.fechaTraslado, false)" />
              @let pm = anioMes(r);
              <readonly-field caption="Año" [value]="pm.anio" />
              <readonly-field caption="Mes" [value]="pm.mes" />
              <readonly-field caption="Movimiento interno" [value]="movimientoInterno(r)" />
              <readonly-field caption="Cuenta bancaria" [value]="r.cuentaBancaria" />
              <readonly-field caption="Denominación" [value]="denominacion()" />
              <readonly-field caption="Moneda" [value]="r.moneda" />
              <div class="grid gap-siaf-xs">
                <span class="text-xs text-text-subtle">Estado de registro</span>
                <span><siaf-record-status-tag [status]="r.estado" /></span>
              </div>
              <div class="grid gap-siaf-xs">
                <span class="text-xs text-text-subtle">Estado de procesamiento</span>
                <span><siaf-status-tag appearance="solid" size="small" [tone]="tono(r.procesamiento)">{{ r.procesamiento }}</siaf-status-tag></span>
              </div>
              <readonly-field caption="Fecha de procesamiento" [value]="r.solicitudProcesamiento?.fechaProcesamiento ? fecha(r.solicitudProcesamiento?.fechaProcesamiento) : '—'" />
              <readonly-field [caption]="abrev.importeDebitar.termino" [value]="importe(r.total)" [bold]="true" [highlight]="true" />
            </div>
          </siaf-solicitude-form-card>

          <!-- MFD v1.12, 4.6 Sección J: la única solicitud enviada al Motor Automático al aprobar. -->
          @if (r.solicitudProcesamiento; as sp) {
            <siaf-solicitude-form-card title="Solicitud de procesamiento">
              <div class="grid gap-x-siaf-lg gap-y-siaf-md sm:grid-cols-3">
                <readonly-field caption="Identificador de la solicitud" [value]="sp.identificador" />
                <readonly-field caption="Estado de procesamiento" [value]="r.procesamiento" />
                <readonly-field caption="N.° de documento de procesamiento" [value]="sp.numeroDocumento || '—'" />
                <readonly-field caption="Fecha y hora de envío" [value]="fecha(sp.fechaEnvio)" />
                <readonly-field caption="Fecha de procesamiento" [value]="sp.fechaProcesamiento ? fecha(sp.fechaProcesamiento) : '—'" />
                <readonly-field caption="Importe pendiente de liberación" [value]="importe(sp.pendienteLiberacion)" />
                <readonly-field caption="Código de error" [value]="sp.codigoError || '—'" />
                <readonly-field class="sm:col-span-2" caption="Descripción de error" [value]="sp.descripcionError || '—'" />
                @for (x of sp.reservado; track x.idCorrelativo) {
                  <readonly-field [caption]="'Importe reservado · ' + x.idCorrelativo" [value]="importe(x.importe)" />
                }
              </div>
            </siaf-solicitude-form-card>
          }

          <!-- Como el formulario y el panel «Detalle del traslado»: indicadores y una tarjeta por cuenta de origen con sus destinos. -->
          <siaf-solicitude-form-card title="Cuentas de origen - Débito">
            <div class="grid min-w-0 gap-siaf-md">
              @for (t of tarjetas(); track t.cuenta.idCorrelativo) {
                <siaf-collapsible-card class="block min-w-0" [expanded]="abiertas().has(t.cuenta.idCorrelativo)" [closable]="false" (expandedChange)="alternar(t.cuenta.idCorrelativo, $event)">
                  <div card-info class="grid items-center gap-x-siaf-xl gap-y-siaf-sm md:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
                    <div class="contents">
                      <div class="min-w-0">
                        <p class="siaf-text-body-2-bold m-0 truncate text-text" siafTooltip>{{ t.cuenta.descripcion }}</p>
                        <p class="siaf-text-caption-1 m-0 truncate" siafTooltip>ID {{ t.cuenta.idCorrelativo }} · N.° {{ t.cuenta.numero }}</p>
                      </div>
                      <span class="siaf-text-body-2 inline-flex shrink-0 justify-self-end items-center gap-siaf-xs" tabindex="0" role="img" [attr.aria-label]="t.destinos.length + (t.destinos.length === 1 ? ' cuenta de destino' : ' cuentas de destino')" [siafTooltip]="t.destinos.length + (t.destinos.length === 1 ? ' cuenta de destino' : ' cuentas de destino')" data-contador><siaf-icon name="account_tree" [size]="20" />{{ t.destinos.length }}</span>
                    </div>
                    <!-- Saldo actual → Saldo final de la cuenta principal (2026-12-18, reemplazan a los indicadores). -->
                    <div class="flex min-w-[140px] flex-col items-end gap-0.5 border-l border-[var(--sys-color-divider-default)] pl-siaf-lg text-right">
                      <span class="siaf-text-caption-1 uppercase text-[var(--sys-color-text-neutral-low)]" [siafTooltip]="abrev.saldoCuenta.termino">{{ abrev.saldoCuenta.abreviatura }}</span>
                      <span class="siaf-text-body-2-bold whitespace-nowrap text-[var(--sys-color-text-neutral-high)]">{{ importe(t.cuenta.saldoAntes) }}</span>
                    </div>
                    <div class="flex min-w-[140px] flex-col items-end gap-0.5 border-l border-[var(--sys-color-divider-default)] pl-siaf-lg text-right">
                      <span class="siaf-text-caption-1 uppercase text-[var(--sys-color-text-neutral-low)]">Saldo final</span>
                      <span class="siaf-text-body-2-bold whitespace-nowrap text-[var(--sys-color-text-neutral-high)]">{{ importe(t.cuenta.saldoDespues) }}</span>
                    </div>
                  </div>

                  <div class="flex min-w-0 flex-col gap-siaf-md p-siaf-md">
                    <div class="flex min-h-10 flex-wrap items-center justify-between gap-siaf-md">
                      <h4 class="m-0 text-sm font-bold uppercase text-text">Cuentas de destino - Crédito</h4>
                      @if (t.destinos.length > filasMinimasBusqueda) {
                        <siaf-form-table-search placeholder="Buscar" [value]="busquedaDe(t.cuenta.idCorrelativo)" (valueChange)="buscar(t.cuenta.idCorrelativo, $event)" />
                      }
                    </div>
                    <ng-container *ngTemplateOutlet="tablaCuentas; context: { $implicit: paginaDe(t), titulo: 'Cuentas de destino de ' + t.cuenta.idCorrelativo, total: t.cuenta.importe }" />
                    <siaf-pagination
                      navigation="Activate"
                      position="Bottom"
                      [rowPage]="true"
                      [page]="paginaActual(t.cuenta.idCorrelativo)"
                      [pageSize]="tamano()"
                      [totalItems]="filtrados(t).length"
                      [totalPages]="paginasDe(t)"
                      [rowsPerPage]="tamano()"
                      (previous)="irA(t.cuenta.idCorrelativo, paginaActual(t.cuenta.idCorrelativo) - 1)"
                      (next)="irA(t.cuenta.idCorrelativo, paginaActual(t.cuenta.idCorrelativo) + 1)"
                      (rowsPerPageChange)="cambiarTamano($event)"
                    />
                  </div>
                </siaf-collapsible-card>
              }
            </div>
          </siaf-solicitude-form-card>

          <siaf-solicitude-form-card title="Documento">
            <div class="grid gap-x-siaf-lg gap-y-siaf-md sm:grid-cols-3">
              <readonly-field caption="Número" [value]="r.numeroDocumento" />
              <readonly-field caption="Denominación" [value]="nombreDocumento" />
              <readonly-field caption="Tipo de acción" value="Creación" />
            </div>
          </siaf-solicitude-form-card>
        } @else {
          <siaf-solicitude-form-card>
            <message-box text="No se encontró el registro de traslado. Vuelva a la lista de registros." />
          </siaf-solicitude-form-card>
        }
      </siaf-solicitude-page-layout>
    </div>

    <ng-template #tablaCuentas let-cuentas let-titulo="titulo" let-total="total">
      <div class="siaf-table-shell">
        <table class="siaf-table min-w-[960px]">
          <caption class="sr-only">{{ titulo }}</caption>
          <thead>
            <tr class="siaf-table-head-row">
              <th class="siaf-table-th min-w-[360px]">Cuenta</th>
              <th class="siaf-table-th w-[160px] text-right">Saldo antes</th>
              <th class="siaf-table-th w-[160px] text-right">Importe</th>
              <th class="siaf-table-th w-[160px] text-right">Saldo después</th>
            </tr>
          </thead>
          <tbody>
            @for (c of cuentas; track c.idCorrelativo) {
              <tr class="siaf-table-row">
                <td class="siaf-table-td">
                  <p class="siaf-text-body-2-bold m-0 text-text">{{ c.descripcion }}</p>
                  <p class="siaf-text-caption-1 m-0">ID {{ c.idCorrelativo }} · N.° {{ c.numero }}</p>
                </td>
                <td class="siaf-table-td text-right">{{ importe(c.saldoAntes) }}</td>
                <td class="siaf-table-td text-right">{{ importe(c.importe) }}</td>
                <td class="siaf-table-td text-right">{{ importe(c.saldoDespues) }}</td>
              </tr>
            } @empty {
              <tr class="siaf-table-row">
                <td class="siaf-table-td text-center" colspan="4">No se encontraron cuentas de registro.</td>
              </tr>
            }
          </tbody>
          <!-- Total de los importes de la tarjeta (2026-12-18): de todas las cuentas, no solo de la página. -->
          @if (total !== undefined && cuentas.length) {
            <tfoot>
              <tr class="siaf-table-row">
                <th class="siaf-table-td siaf-text-body-2-bold text-left" scope="row" colspan="2">Total</th>
                <td class="siaf-table-td siaf-text-body-2-bold text-right">{{ importe(total) }}</td>
                <td class="siaf-table-td"></td>
              </tr>
            </tfoot>
          }
        </table>
      </div>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrasladoRegistroDetalleComponent {
  movimientoInterno(r: TrasladoRegistro): string {
    const m = MOVIMIENTO_INTERNO[r.tipoMovimiento ?? 'traslado'];
    return `${m.codigo} · ${m.denominacion}`;
  }
  anioMes(r: TrasladoRegistro): { anio: string; mes: string } {
    return anioMesDePeriodo(r.periodo, r.fechaRegistro);
  }

  tipo(r: TrasladoRegistro): string {
    const t = tipoTrasladoDe(r);
    return t ? NOMBRE_TIPO_TRASLADO[t] : '--';
  }

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly trasladosApi = inject(TrasladosApiService);

  readonly abrev = ABREVIATURAS;
  readonly nombreDocumento = NOMBRE_DOCUMENTO;
  readonly breadcrumbs = buildProcessBreadcrumbs(PROCESS_ID, PROCESS_ROUTE);
  readonly cargando = signal(true);
  readonly registro = signal<TrasladoRegistro | null>(null);
  private readonly saldosAntes = signal(new Map<string, number>());

  readonly tamano = signal(FILAS_POR_PAGINA);

  readonly denominacion = computed(() => cuentaPorNumero(this.registro()?.cuentaBancaria ?? '')?.denominacion ?? '—');

  private readonly cuentas = computed((): (CuentaDetalle & { naturaleza: string })[] => {
    const r = this.registro();
    if (!r) return [];
    const libretas = new Map(cuentasRegistroDe(r.cuentaBancaria).map((c) => [c.idCorrelativo, c]));
    const saldos = this.saldosAntes();
    return r.movimientos.map((m) => {
      const saldoAntes = saldos.get(m.idCorrelativo) ?? 0;
      const signo = m.naturaleza === 'Débito' ? -1 : 1;
      return {
        idCorrelativo: m.idCorrelativo,
        numero: libretas.get(m.idCorrelativo)?.numero ?? '—',
        descripcion: libretas.get(m.idCorrelativo)?.descripcion ?? '—',
        importe: m.importe,
        saldoAntes,
        saldoDespues: Math.round((saldoAntes + signo * m.importe) * 100) / 100,
        naturaleza: m.naturaleza,
      };
    });
  });

  /** Una tarjeta por cuenta de origen con sus destinos (importe del par; saldos de la cuenta antes y después). */
  readonly tarjetas = computed(() => {
    const r = this.registro();
    if (!r) return [];
    const porId = new Map(this.cuentas().map((c) => [c.idCorrelativo, c]));
    const pares = asignacionesDe(r);
    return this.cuentas()
      .filter((c) => c.naturaleza === 'Débito')
      .map((cuenta) => ({
        cuenta,
        destinos: pares
          .filter((a) => a.origen === cuenta.idCorrelativo)
          .map((a) => ({ ...porId.get(a.destino)!, importe: a.importe }))
          .filter((d) => !!d.idCorrelativo),
      }));
  });
  readonly totalDestinos = computed(() => this.cuentas().filter((c) => c.naturaleza === 'Crédito').length);

  /**
   * Indicadores de la cuenta principal, como en el formulario y en Asignación (2026-12-17): por origen, el saldo del
   * origen antes, lo trasladado y cómo quedó; por destino (varias a 1), lo mismo desde la cuenta que recibe.
   */
  /** Con más destinos que estos, la tarjeta muestra el buscador. */
  readonly filasMinimasBusqueda = 5;
  readonly abiertas = signal<Set<string>>(new Set());
  readonly busquedas = signal(new Map<string, string>());
  readonly paginas = signal(new Map<string, number>());

  alternar(id: string, abierta: boolean): void {
    this.abiertas.update((a) => { const n = new Set(a); if (abierta) n.add(id); else n.delete(id); return n; });
  }
  busquedaDe(id: string): string {
    return this.busquedas().get(id) ?? '';
  }
  buscar(id: string, texto: string): void {
    this.busquedas.update((m) => new Map(m).set(id, texto));
    this.irA(id, 1);
  }
  filtrados(t: { cuenta: CuentaDetalle; destinos: CuentaDetalle[] }): CuentaDetalle[] {
    const texto = normalizar(this.busquedaDe(t.cuenta.idCorrelativo));
    return t.destinos.filter((d) => !texto || normalizar(`${d.idCorrelativo} ${d.numero} ${d.descripcion}`).includes(texto));
  }
  paginasDe(t: { cuenta: CuentaDetalle; destinos: CuentaDetalle[] }): number {
    return Math.max(1, Math.ceil(this.filtrados(t).length / this.tamano()));
  }
  paginaActual(id: string): number {
    return this.paginas().get(id) ?? 1;
  }
  cambiarTamano(tamano: number): void {
    this.tamano.set(tamano);
    this.paginas.set(new Map());
  }
  irA(id: string, pagina: number): void {
    this.paginas.update((m) => new Map(m).set(id, pagina));
  }
  paginaDe(t: { cuenta: CuentaDetalle; destinos: CuentaDetalle[] }): CuentaDetalle[] {
    const inicio = (Math.min(this.paginaActual(t.cuenta.idCorrelativo), this.paginasDe(t)) - 1) * this.tamano();
    return this.filtrados(t).slice(inicio, inicio + this.tamano());
  }

  constructor() {
    const id = this.route.snapshot.paramMap.get('registroId') ?? '';
    forkJoin([this.trasladosApi.listarRegistros(), this.trasladosApi.saldosAntes(id)]).subscribe({
      next: ([registros, saldos]) => {
        this.registro.set(registros.find((r) => r.id === id) ?? null);
        this.saldosAntes.set(new Map(saldos.map((s) => [s.idCorrelativo, s.saldoAntes])));
        // La primera cuenta de origen empieza abierta.
        const primera = this.registro()?.movimientos.find((m) => m.naturaleza === 'Débito');
        if (primera) this.abiertas.set(new Set([primera.idCorrelativo]));
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false),
    });
  }

  tono(estado: EstadoProcesamientoTraslado | undefined): StatusTagTone {
    return estado ? TONO_PROCESAMIENTO[estado] : 'default';
  }

  fecha(iso: string | null | undefined, conHora = true): string {
    return fechaHora(iso, conHora);
  }

  importe(valor: number): string {
    return formatoImporte(valor);
  }

  regresar(): void {
    this.router.navigate([PROCESS_ROUTE], { queryParams: { tab: 'records' } });
  }
}

import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { SolicitudesApiService } from '../../../../../core/api/solicitudes-api.service';
import { FormTableSearchComponent } from '../../../../../shared/components/form-table-search/form-table-search.component';
import { FILAS_POR_PAGINA, PaginationComponent } from '../../../../../shared/components/pagination/pagination.component';
import { SolicitudeFormCardComponent } from '../../../../../shared/components/solicitude-form-card/solicitude-form-card.component';
import { SolicitudePageLayoutComponent } from '../../../../../shared/components/solicitude-page-layout/solicitude-page-layout.component';
import { CollapsibleCardComponent } from '../../../../../shared/ui/collapsible-card/collapsible-card.component';
import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { MessageBoxComponent } from '../../../../../shared/ui/message-box/message-box.component';
import { ReadonlyFieldComponent } from '../../../../../shared/ui/readonly-field/readonly-field.component';
import { StatusTagComponent, type StatusTagTone } from '../../../../../shared/ui/status-tag/status-tag.component';
import { TooltipDirective } from '../../../../../shared/ui/tooltip/tooltip.directive';
import { ABREVIATURAS } from '../../../../../shared/utils/abreviaturas.util';
import { buildProcessBreadcrumbs } from '../../../../../shared/utils/breadcrumbs.util';
import { TipoCambioComponent } from '../../../saldos-iniciales/components/tipo-cambio/tipo-cambio.component';
import { cuentaPorNumero, cuentasRegistroDe, entidadPorCodigo, formatoImporte, redondear, tipoCambioDeDocumento } from '../../../saldos-iniciales/models/saldo-inicial.model';
import { TrasladosApiService } from '../../api/traslados-api.service';
import { PROCESS_ID, PROCESS_ROUTE, REQUEST_ROUTE } from '../../config/traslados.rutas';
import { MOVIMIENTO_INTERNO, NOMBRE_DOCUMENTO, anioMesDePeriodo, asignacionesDe, NOMBRE_TIPO_MOVIMIENTO, tipoTrasladoDe, type EstadoProcesamientoTraslado, type TrasladoRegistro } from '../../models/traslado.model';

/** Una cuenta de registro del traslado con su importe y su saldo antes y después. */
interface CuentaDetalle {
  idCorrelativo: string;
  numero: string;
  descripcion: string;
  importe: number;
  saldoAntes: number;
  saldoDespues: number;
}

/** Títulos y cabecera del importe según la cuenta principal, iguales a los de la solicitud. */
const TEXTOS = {
  origen: { principales: 'Cuentas de origen - Débito', secundarias: 'Cuentas de destino - Crédito', importePrincipal: ABREVIATURAS.importeDebito, importe: ABREVIATURAS.importeCredito },
  destino: { principales: 'Cuentas de destino - Crédito', secundarias: 'Cuentas de origen - Débito', importePrincipal: ABREVIATURAS.importeCredito, importe: ABREVIATURAS.importeDebito },
} as const;

const SIMBOLO: Record<string, string> = { PEN: 'S/', USD: 'US$' };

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
 * Detalle del saldo inicial pero sin la cabecera del documento (ni etiqueta ni botones, solo «Regresar»). Con las
 * secciones de la solicitud y en su orden (2026-12-29): tipo y período, movimiento interno, cuenta bancaria y traslado
 * (secuencia, fecha y sus cuentas de origen y de destino en dos subsecciones, igual que en ella), con el
 * saldo de cada una antes y después (siempre calculado, esté o no procesado) y el estado del procesamiento y del registro
 * al final, el motivo y el documento que lo creó.
 */
@Component({
  selector: 'siaf-traslado-registro-detalle',
  standalone: true,
  imports: [
    TipoCambioComponent,
    CollapsibleCardComponent,
    IconComponent,
    FormTableSearchComponent,
    MessageBoxComponent,
    NgTemplateOutlet,
    PaginationComponent,
    ReadonlyFieldComponent,
    RouterLink,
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
          <siaf-solicitude-form-card title="Tipo y período del traslado">
            <div class="grid gap-x-siaf-lg gap-y-siaf-md sm:grid-cols-3">
              @let pm = anioMes(r);
              <readonly-field caption="Tipo de traslado" [value]="tipoMovimiento(r)" />
              <readonly-field caption="Año del período" [value]="pm.anio" />
              <readonly-field caption="Mes del período" [value]="pm.mes" />
            </div>
          </siaf-solicitude-form-card>

          <siaf-solicitude-form-card title="Movimiento interno">
            <!-- Misma cuadrícula que «Cuenta bancaria», para que las columnas queden alineadas (2026-12-29). -->
            @let mi = movimientoInterno();
            <div [class]="filaCuatro" data-movimiento-interno>
              <readonly-field caption="Código" [value]="mi.codigo" />
              <readonly-field caption="Denominación" [value]="mi.denominacion" />
              <readonly-field caption="Naturaleza del movimiento" [value]="mi.naturaleza" />
              <readonly-field caption="Sigla" [value]="mi.sigla" />
            </div>
          </siaf-solicitude-form-card>

          <siaf-solicitude-form-card title="Cuenta bancaria">
            <!-- Los cuatro datos de la tarjeta de la solicitud, de solo lectura (2026-12-29). -->
            <div [class]="filaCuatro" data-cuenta-bancaria>
              <readonly-field caption="Número de cuenta" [value]="r.cuentaBancaria" />
              <readonly-field caption="Denominación" [value]="cuentaBancaria()?.denominacion ?? '—'" />
              <readonly-field caption="Moneda" [value]="r.moneda" />
              <readonly-field caption="Entidad" [value]="entidadFinanciera()" />
            </div>
            @if (r.moneda === 'USD') {
              <siaf-tipo-cambio [fecha]="r.fechaTraslado" [lectura]="true" [cuadricula]="filaCuatro" />
            }
          </siaf-solicitude-form-card>

          <!-- Como la solicitud: la cuenta principal (origen o destino, según la modalidad) y, aparte, sus cuentas. -->
          <siaf-solicitude-form-card title="Traslado entre cuentas de registro">
            <div class="grid gap-x-siaf-lg gap-y-siaf-md sm:grid-cols-3">
              <readonly-field [caption]="abrev.secuencia.termino" [value]="r.secuencia" />
              <readonly-field [caption]="abrev.fechaTraslado.termino" [value]="fecha(r.fechaTraslado, false)" />
            </div>
            <h3 class="m-0 text-sm font-bold uppercase text-text">{{ textos().principales }}</h3>
            <div class="grid min-w-0 gap-siaf-md">
              @for (t of tarjetas(); track t.cuenta.idCorrelativo) {
                <siaf-collapsible-card class="block min-w-0" [collapsible]="false" [closable]="false">
                  <div card-info class="grid items-center gap-x-siaf-md gap-y-siaf-sm md:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto]">
                    <div class="contents">
                      <div class="min-w-0">
                        <p class="siaf-text-body-2-bold m-0 truncate text-text" siafTooltip>{{ t.cuenta.descripcion }}</p>
                        <p class="siaf-text-caption-1 m-0 truncate" siafTooltip>ID {{ t.cuenta.idCorrelativo }} · N.° {{ t.cuenta.numero }}</p>
                      </div>
                      <span class="siaf-text-body-2 inline-flex shrink-0 justify-self-end items-center gap-siaf-xs" tabindex="0" role="img" [attr.aria-label]="textoContador(t.secundarias.length)" [siafTooltip]="textoContador(t.secundarias.length)" data-contador><siaf-icon name="account_tree" [size]="20" />{{ t.secundarias.length }}</span>
                    </div>
                    <!-- Saldo actual → Saldo final de la cuenta principal (2026-12-18, reemplazan a los indicadores). -->
                    <div class="flex min-w-[120px] flex-col items-end gap-0.5 border-l border-[var(--sys-color-divider-default)] pl-siaf-md text-right">
                    <span class="siaf-text-caption-1 text-[var(--sys-color-text-neutral-medium)]" [siafTooltip]="abrev.saldoCuenta.termino">{{ abrev.saldoCuenta.abreviatura }}</span>
                    <span class="siaf-text-body-2-bold whitespace-nowrap text-[var(--sys-color-text-neutral-high)]">{{ conMoneda(t.cuenta.saldoAntes) }}</span>
                    @if (nacionalDe(t); as n) {
                      <span class="siaf-text-caption-1 whitespace-nowrap" [siafTooltip]="abrev.importeNacional.termino" data-nacional>S/ {{ importe(n.saldo) }}</span>
                    }
                  </div>
                    <div class="flex min-w-[120px] flex-col items-end gap-0.5 border-l border-[var(--sys-color-divider-default)] pl-siaf-md text-right">
                    <span class="siaf-text-caption-1 text-[var(--sys-color-text-neutral-medium)]" [siafTooltip]="textos().importePrincipal.termino">{{ textos().importePrincipal.abreviatura }}</span>
                    <span class="siaf-text-body-2-bold whitespace-nowrap text-[var(--sys-color-text-neutral-high)]">{{ conMoneda(t.cuenta.importe) }}</span>
                    @if (nacionalDe(t); as n) {
                      <span class="siaf-text-caption-1 whitespace-nowrap" [siafTooltip]="abrev.importeNacional.termino" data-nacional>S/ {{ importe(n.importe) }}</span>
                    }
                  </div>
                    <div class="flex min-w-[120px] flex-col items-end gap-0.5 border-l border-[var(--sys-color-divider-default)] pl-siaf-md text-right">
                    <span class="siaf-text-caption-1 text-[var(--sys-color-text-neutral-medium)]">Saldo final</span>
                    <span class="siaf-text-body-2-bold whitespace-nowrap text-[var(--sys-color-text-neutral-high)]">{{ conMoneda(t.cuenta.saldoDespues) }}</span>
                    @if (nacionalDe(t); as n) {
                      <span class="siaf-text-caption-1 whitespace-nowrap" [siafTooltip]="abrev.importeNacional.termino" data-nacional>S/ {{ importe(n.final) }}</span>
                    }
                  </div>
                  </div>

                </siaf-collapsible-card>
              }
            </div>
            <!-- La otra parte, en su propia subsección, como en la solicitud (2026-12-30). -->
            @for (t of tarjetas(); track t.cuenta.idCorrelativo) {
              <div class="flex min-w-0 flex-col gap-siaf-md" data-secundarias>
                <div class="flex min-h-10 flex-wrap items-center justify-between gap-siaf-md">
                  <h3 class="m-0 text-sm font-bold uppercase text-text">{{ textos().secundarias }}{{ tarjetas().length > 1 ? ' de ' + t.cuenta.idCorrelativo : '' }}</h3>
                  @if (t.secundarias.length > filasMinimasBusqueda) {
                    <siaf-form-table-search placeholder="Buscar" [value]="busquedaDe(t.cuenta.idCorrelativo)" (valueChange)="buscar(t.cuenta.idCorrelativo, $event)" />
                  }
                </div>
                <ng-container *ngTemplateOutlet="tablaCuentas; context: { $implicit: paginaDe(t), titulo: textos().secundarias + ' de ' + t.cuenta.idCorrelativo, total: t.cuenta.importe, totalNacional: totalNacional(t.secundarias) }" />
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
            }
            <!-- Al final, tras una línea, como en la solicitud (2026-12-29). El motivo, solo si el Motor lo rechazó. -->
            <div class="grid gap-x-siaf-lg gap-y-siaf-md border-t border-[var(--sys-color-divider-default)] pt-siaf-lg sm:grid-cols-3" data-procesamiento>
              <div class="relative flex min-h-10 min-w-0 items-center px-siaf-md">
                <span class="siaf-text-caption-1-medium absolute -top-2.5 left-siaf-md text-[var(--sys-color-text-neutral-low)]">Estado de procesamiento</span>
                <siaf-status-tag appearance="solid" size="small" [tone]="tono(r.procesamiento)">{{ r.procesamiento }}</siaf-status-tag>
              </div>
              <readonly-field caption="Fecha de procesamiento" [value]="fecha(r.solicitudProcesamiento?.fechaProcesamiento)" />
              <readonly-field caption="Estado de registro" [status]="r.estado" />
              @if (motivoRechazo(r); as rechazo) {
                <readonly-field class="sm:col-span-3" caption="Motivo del rechazo del procesamiento" [value]="rechazo" [multiline]="true" data-motivo-rechazo />
              }
            </div>
          </siaf-solicitude-form-card>

          <siaf-solicitude-form-card title="Motivo del traslado">
            <readonly-field caption="Descripción" [value]="motivo() || '—'" [multiline]="true" />
          </siaf-solicitude-form-card>

          <siaf-solicitude-form-card title="Información del documento">
            <div class="grid gap-x-siaf-lg gap-y-siaf-md sm:grid-cols-3">
              <div class="relative flex min-h-10 min-w-0 items-center px-siaf-md">
                <span class="siaf-text-caption-1-medium absolute -top-2.5 left-siaf-md text-[var(--sys-color-text-neutral-low)]">Número</span>
                <a class="siaf-text-body-2 text-brand-primary underline-offset-2 hover:underline" [routerLink]="rutaSolicitud(r)" data-enlace-documento>{{ r.numeroDocumento }}</a>
              </div>
              <readonly-field class="sm:col-span-2" caption="Denominación" [value]="nombreDocumento" />
            </div>
          </siaf-solicitude-form-card>
        } @else {
          <siaf-solicitude-form-card>
            <message-box text="No se encontró el registro de traslado. Vuelva a la lista de registros." />
          </siaf-solicitude-form-card>
        }
      </siaf-solicitude-page-layout>
    </div>

    <ng-template #tablaCuentas let-cuentas let-titulo="titulo" let-total="total" let-totalNacional="totalNacional">
      <div class="siaf-table-shell">
        <table class="siaf-table" [class.min-w-[780px]]="!enDolares()" [class.min-w-[850px]]="enDolares()">
          <caption class="sr-only">{{ titulo }}</caption>
          <thead>
            <tr class="siaf-table-head-row">
              <th class="siaf-table-th" [class.min-w-[280px]]="!enDolares()" [class.min-w-[210px]]="enDolares()" [attr.rowspan]="enDolares() ? 2 : null">Cuenta</th>
              @if (enDolares()) {
                <th class="siaf-table-th siaf-table-th--grupo" colspan="2">Saldo</th>
                <th class="siaf-table-th siaf-table-th--grupo" colspan="2">{{ textos().importe.termino }}</th>
              } @else {
                <th class="siaf-table-th w-[140px] text-right" [siafTooltip]="abrev.saldoCuenta.termino">{{ abrev.saldoCuenta.abreviatura }}</th>
                <th class="siaf-table-th w-[140px] text-right" [siafTooltip]="textos().importe.termino">{{ textos().importe.abreviatura }}</th>
              }
              <th class="siaf-table-th w-[130px] text-right" [attr.rowspan]="enDolares() ? 2 : null">Saldo final</th>
            </tr>
            @if (enDolares()) {
              <tr class="siaf-table-head-row">
                <th class="siaf-table-th siaf-table-th--grupo-inicio w-[125px] text-right" [siafTooltip]="abrev.saldoCuenta.termino">{{ abrev.importeCuenta.abreviatura }}</th>
                <th class="siaf-table-th siaf-table-th--grupo-fin w-[125px] text-right" siafTooltip="Saldo en moneda nacional">{{ abrev.importeNacional.abreviatura }}</th>
                <th class="siaf-table-th siaf-table-th--grupo-inicio w-[125px] text-right" [siafTooltip]="abrev.importeCuenta.termino">{{ abrev.importeCuenta.abreviatura }}</th>
                <th class="siaf-table-th siaf-table-th--grupo-fin w-[125px] text-right" [siafTooltip]="abrev.importeNacional.termino">{{ abrev.importeNacional.abreviatura }}</th>
              </tr>
            }
          </thead>
          <tbody>
            @for (c of cuentas; track c.idCorrelativo) {
              <tr class="siaf-table-row">
                <td class="siaf-table-td">
                  <p class="siaf-text-body-2-bold m-0 text-text">{{ c.descripcion }}</p>
                  <p class="siaf-text-caption-1 m-0">ID {{ c.idCorrelativo }} · N.° {{ c.numero }}</p>
                </td>
                <td class="siaf-table-td text-right">{{ importe(c.saldoAntes) }}</td>
                @if (enDolares()) {
                  <td class="siaf-table-td text-right" data-nacional>{{ importe(nacional(c.saldoAntes)) }}</td>
                }
                <td class="siaf-table-td text-right">{{ importe(c.importe) }}</td>
                @if (enDolares()) {
                  <td class="siaf-table-td text-right" data-nacional>{{ importe(nacional(c.importe)) }}</td>
                }
                <td class="siaf-table-td text-right">{{ importe(c.saldoDespues) }}</td>
              </tr>
            } @empty {
              <tr class="siaf-table-row">
                <td class="siaf-table-td text-center" [attr.colspan]="enDolares() ? 6 : 4">No se encontraron cuentas de registro.</td>
              </tr>
            }
          </tbody>
          <!-- Total de los importes de la tarjeta (2026-12-18): de todas las cuentas, no solo de la página. -->
          @if (total !== undefined && cuentas.length) {
            <tfoot>
              <tr class="siaf-table-row">
                <th class="siaf-table-td siaf-text-body-2-bold text-left" scope="row" [attr.colspan]="enDolares() ? 3 : 2">Total</th>
                <td class="siaf-table-td siaf-text-body-2-bold text-right">{{ importe(total) }}</td>
                @if (enDolares()) {
                  <td class="siaf-table-td siaf-text-body-2-bold text-right" data-nacional>{{ importe(totalNacional) }}</td>
                }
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
  /**
   * Fila de cuatro campos que comparten «Movimiento interno» y «Cuenta bancaria»: cada columna mide lo que pide el dato
   * más largo de las dos. Desde 1280 px todo entra en una línea; entre 1024 y 1280 los textos largos usan dos.
   */
  readonly filaCuatro = 'grid gap-x-siaf-sm gap-y-siaf-md sm:grid-cols-2 lg:grid-cols-[12.5rem_minmax(0,1fr)_11.75rem_10rem] xl:grid-cols-[minmax(12.5rem,1fr)_minmax(26.5rem,2fr)_minmax(11.75rem,1fr)_minmax(16.5rem,1.25fr)]';
  readonly movimientoInterno = computed(() => MOVIMIENTO_INTERNO[this.registro()?.tipoMovimiento ?? 'traslado']);
  tipoMovimiento(r: TrasladoRegistro): string {
    return NOMBRE_TIPO_MOVIMIENTO[r.tipoMovimiento ?? 'traslado'];
  }
  anioMes(r: TrasladoRegistro): { anio: string; mes: string } {
    return anioMesDePeriodo(r.periodo, r.fechaRegistro);
  }

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly solicitudesApi = inject(SolicitudesApiService);
  private readonly trasladosApi = inject(TrasladosApiService);

  readonly abrev = ABREVIATURAS;
  readonly nombreDocumento = NOMBRE_DOCUMENTO;
  readonly breadcrumbs = buildProcessBreadcrumbs(PROCESS_ID, PROCESS_ROUTE);
  readonly cargando = signal(true);
  readonly registro = signal<TrasladoRegistro | null>(null);
  private readonly saldosAntes = signal(new Map<string, number>());

  readonly tamano = signal(FILAS_POR_PAGINA);

  readonly cuentaBancaria = computed(() => cuentaPorNumero(this.registro()?.cuentaBancaria ?? ''));
  readonly entidadFinanciera = computed(() => entidadPorCodigo(this.cuentaBancaria()?.entidadCodigo)?.denominacion ?? '—');
  /** Motivo del documento, sin el área solicitante que va delante entre corchetes. */
  readonly motivo = signal('');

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
        saldoDespues: Math.round((saldoAntes + (r.procesamiento === 'Rechazado' ? 0 : signo * m.importe)) * 100) / 100,
        naturaleza: m.naturaleza,
      };
    });
  });

  /** Cuenta principal del traslado, como en la solicitud: el origen o, en «Por cuenta de destino», el destino. */
  private readonly forma = computed(() => tipoTrasladoDe(this.registro()) ?? 'origen');
  readonly textos = computed(() => TEXTOS[this.forma()]);
  textoContador(n: number): string {
    return `${n} ${n === 1 ? 'cuenta' : 'cuentas'} de ${this.forma() === 'destino' ? 'origen' : 'destino'}`;
  }

  /** Una tarjeta por cuenta principal con sus cuentas (importe del par; saldos de la cuenta antes y después). */
  readonly tarjetas = computed(() => {
    const r = this.registro();
    if (!r) return [];
    const porDestino = this.forma() === 'destino';
    const porId = new Map(this.cuentas().map((c) => [c.idCorrelativo, c]));
    const pares = asignacionesDe(r);
    return this.cuentas()
      .filter((c) => c.naturaleza === (porDestino ? 'Crédito' : 'Débito'))
      .map((cuenta) => ({
        cuenta,
        secundarias: pares
          .filter((a) => (porDestino ? a.destino : a.origen) === cuenta.idCorrelativo)
          .map((a) => ({ ...porId.get(porDestino ? a.origen : a.destino)!, importe: a.importe }))
          .filter((c) => !!c.idCorrelativo),
      }));
  });

  /** Con más cuentas que estas, la tarjeta muestra el buscador. */
  readonly filasMinimasBusqueda = 5;
  readonly busquedas = signal(new Map<string, string>());
  readonly paginas = signal(new Map<string, number>());

  busquedaDe(id: string): string {
    return this.busquedas().get(id) ?? '';
  }
  buscar(id: string, texto: string): void {
    this.busquedas.update((m) => new Map(m).set(id, texto));
    this.irA(id, 1);
  }
  filtrados(t: { cuenta: CuentaDetalle; secundarias: CuentaDetalle[] }): CuentaDetalle[] {
    const texto = normalizar(this.busquedaDe(t.cuenta.idCorrelativo));
    return t.secundarias.filter((d) => !texto || normalizar(`${d.idCorrelativo} ${d.numero} ${d.descripcion}`).includes(texto));
  }
  paginasDe(t: { cuenta: CuentaDetalle; secundarias: CuentaDetalle[] }): number {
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
  paginaDe(t: { cuenta: CuentaDetalle; secundarias: CuentaDetalle[] }): CuentaDetalle[] {
    const inicio = (Math.min(this.paginaActual(t.cuenta.idCorrelativo), this.paginasDe(t)) - 1) * this.tamano();
    return this.filtrados(t).slice(inicio, inicio + this.tamano());
  }

  constructor() {
    const id = this.route.snapshot.paramMap.get('registroId') ?? '';
    forkJoin([this.trasladosApi.listarRegistros(), this.trasladosApi.saldosAntes(id)]).subscribe({
      next: ([registros, saldos]) => {
        const registro = registros.find((r) => r.id === id) ?? null;
        this.registro.set(registro);
        this.saldosAntes.set(new Map(saldos.map((s) => [s.idCorrelativo, s.saldoAntes])));
        this.cargando.set(false);
        if (registro) {
          this.solicitudesApi.obtenerDetalle(registro.documentoId).subscribe({
            next: (s) => this.motivo.set((s.asuntoMotivo ?? '').replace(/^\[[^\]]*\]\s*/, '')),
            error: () => this.motivo.set(''),
          });
        }
      },
      error: () => this.cargando.set(false),
    });
  }

  /** Código y descripción del error cuando el Motor rechaza el procesamiento. */
  motivoRechazo(r: TrasladoRegistro): string {
    if (r.procesamiento !== 'Rechazado') return '';
    const sp = r.solicitudProcesamiento;
    return [sp?.codigoError, sp?.descripcionError].filter(Boolean).join(' - ') || 'El Motor Automático no informó el motivo.';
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

  /** Moneda nacional (2026-12-30): solo en dólares y solo referencial, con el tipo de cambio de la fecha de traslado. */
  readonly enDolares = computed(() => this.registro()?.moneda === 'USD');
  private readonly cambio = computed(() => (this.enDolares() ? tipoCambioDeDocumento(this.registro()?.fechaTraslado) : 1));
  nacional(valor: number): number {
    return redondear(valor * this.cambio());
  }
  totalNacional(cuentas: CuentaDetalle[]): number {
    return redondear(cuentas.reduce((t, c) => t + this.nacional(c.importe), 0));
  }
  nacionalDe(t: { cuenta: CuentaDetalle; secundarias: CuentaDetalle[] }): { saldo: number; importe: number; final: number } | null {
    if (!this.enDolares()) return null;
    const saldo = this.nacional(t.cuenta.saldoAntes);
    const importe = this.totalNacional(t.secundarias);
    const signo = this.registro()?.procesamiento === 'Rechazado' ? 0 : this.forma() === 'destino' ? 1 : -1;
    return { saldo, importe, final: redondear(saldo + signo * importe) };
  }

  conMoneda(valor: number): string {
    return `${SIMBOLO[this.registro()?.moneda ?? 'PEN'] ?? ''} ${formatoImporte(valor)}`.trim();
  }

  rutaSolicitud(r: TrasladoRegistro): string {
    return `${REQUEST_ROUTE}/${r.documentoId}`;
  }

  regresar(): void {
    this.router.navigate([PROCESS_ROUTE], { queryParams: { tab: 'records' } });
  }
}

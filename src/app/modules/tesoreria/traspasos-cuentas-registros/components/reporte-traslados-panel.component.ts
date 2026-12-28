import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, computed, signal } from '@angular/core';

import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { SidePanelComponent } from '../../../../shared/ui/side-panel/side-panel.component';
import { StatusTagComponent } from '../../../../shared/ui/status-tag/status-tag.component';
import { TextFieldComponent, type TextFieldOption } from '../../../../shared/ui/text-field/text-field.component';

/** Una cuenta de un traslado, con sus importes ya con formato. */
export interface CuentaTrasladoDetalle {
  id: string;
  descripcion: string;
  numero: string;
  saldoAnterior: string;
  importe: string;
  saldoFinal: string;
  consultada: boolean;
}

/** Las cuentas de un lado del traslado (origen o destino) y la suma de sus importes. */
export interface CuentasTraslado {
  filas: CuentaTrasladoDetalle[];
  total: string;
}

export interface TrasladoDetalle {
  id: string;
  numero: string;
  fecha: string;
  secuencia: string;
  movimiento: string;
  /** Nombre · número · moneda. */
  cuentaBancaria: string;
  /** Papel de la cuenta consultada en este traslado y su importe con signo. */
  rol: 'Origen' | 'Destino';
  importe: string;
  origen: CuentasTraslado;
  destino: CuentasTraslado;
}

/** Los traslados que componen una fila del reporte consolidado. */
export interface DetalleReporte {
  cuenta: string;
  traslados: TrasladoDetalle[];
}

/**
 * Panel «Detalle del traslado» del reporte consolidado de traslados (opción 03). Muestra un traslado a la vez: la cuenta
 * consultada con su importe, los datos del traslado y dos tablas, origen y destino. Con más de un traslado en la fila,
 * el selector del pie cambia toda la ventana. Es de solo lectura; con `detalle` en `null` queda cerrado.
 */
@Component({
  selector: 'siaf-reporte-traslados-panel',
  standalone: true,
  imports: [ButtonComponent, NgTemplateOutlet, SidePanelComponent, StatusTagComponent, TextFieldComponent],
  template: `
    <siaf-side-panel title="Detalle del traslado" [open]="!!datos()" [customFooter]="true" (closed)="closed.emit()">
      @if (actual(); as t) {
        <div class="grid min-w-0 gap-siaf-md">
          <section
            class="flex flex-wrap items-end justify-between gap-siaf-sm rounded-siaf-md border-l-4 border-solid border-[var(--sys-color-border-states-focus)] bg-[var(--sys-color-bg-states-light-selected)] p-siaf-md"
            aria-label="Cuenta consultada"
            data-cuenta-consultada
          >
            <div class="min-w-0">
              <p class="siaf-text-caption-1 m-0">Cuenta consultada · {{ t.rol === 'Origen' ? 'Origen (débito)' : 'Destino (crédito)' }}</p>
              <p class="m-0 text-lg font-bold text-text">{{ datos()?.cuenta }}</p>
            </div>
            <p class="m-0 whitespace-nowrap text-lg font-bold text-text" data-importe-consultado>{{ t.importe }}</p>
          </section>

          <div class="grid gap-siaf-xs">
            <dl class="m-0 grid grid-cols-2 gap-siaf-md md:grid-cols-4">
              @for (d of datosTraslado(); track d.etiqueta) {
                <div class="min-w-0">
                  <dt class="siaf-text-caption-1">{{ d.etiqueta }}</dt>
                  <dd class="siaf-text-body-2-bold m-0 break-words text-text">{{ d.valor }}</dd>
                </div>
              }
            </dl>
            <p class="siaf-text-caption-1 m-0">{{ t.cuentaBancaria }}</p>
          </div>

          <ng-container [ngTemplateOutlet]="tabla" [ngTemplateOutletContext]="{ titulo: 'Origen · Débito', cuentas: t.origen }" />
          <ng-container [ngTemplateOutlet]="tabla" [ngTemplateOutletContext]="{ titulo: 'Destino · Crédito', cuentas: t.destino }" />
        </div>
      }

      <div sidePanelFooter class="flex flex-wrap items-end justify-between gap-siaf-sm">
        <div class="w-full min-w-0 md:w-[540px]">
          @if (actual(); as t) {
            @if (opciones().length > 1) {
              <siaf-input label="Traslados de la cuenta" type="select" [options]="opciones()" [value]="t.id" (valueChange)="elegido.set('' + $event)" />
            }
          }
        </div>
        <siaf-button variant="filled" (click)="closed.emit()">Volver al reporte</siaf-button>
      </div>
    </siaf-side-panel>

    <!-- Las dos tablas comparten columnas y anchos, para que los importes queden alineados entre sí. -->
    <ng-template #tabla let-titulo="titulo" let-cuentas="cuentas">
      <section class="grid min-w-0 gap-siaf-xs" [attr.data-tabla]="titulo">
        <h3 class="siaf-text-body-2-bold m-0 text-text">{{ titulo }} · {{ cuentas.filas.length }}</h3>
        <div class="siaf-table-shell overflow-x-auto">
          <table class="siaf-table w-full min-w-[820px] table-fixed">
            <caption class="sr-only">{{ titulo }}</caption>
            <thead>
              <tr class="siaf-table-head-row">
                <th class="siaf-table-th">Cuenta de registro</th>
                <th class="siaf-table-th w-[170px] text-right">Saldo anterior</th>
                <th class="siaf-table-th w-[170px] text-right">Importe</th>
                <th class="siaf-table-th w-[170px] text-right">Saldo final</th>
              </tr>
            </thead>
            <tbody>
              @for (c of cuentas.filas; track c.id) {
                <tr class="siaf-table-row" [style.background-color]="c.consultada ? 'var(--sys-color-bg-states-light-selected)' : null" [attr.data-consultada]="c.consultada || null">
                  <td class="siaf-table-td" [style.box-shadow]="c.consultada ? 'inset 4px 0 0 var(--sys-color-border-states-focus)' : null">
                    <div class="flex flex-wrap items-center gap-siaf-xs">
                      <span class="siaf-text-body-2-bold text-text">{{ c.descripcion }}</span>
                      @if (c.consultada) { <siaf-status-tag appearance="solid" tone="info" size="small">Cuenta consultada</siaf-status-tag> }
                    </div>
                    <p class="siaf-text-caption-1 m-0">{{ c.numero }}</p>
                  </td>
                  <td class="siaf-table-td whitespace-nowrap text-right">{{ c.saldoAnterior }}</td>
                  <td class="siaf-table-td siaf-text-body-2-bold whitespace-nowrap text-right">{{ c.importe }}</td>
                  <td class="siaf-table-td siaf-text-body-2-bold whitespace-nowrap text-right">{{ c.saldoFinal }}</td>
                </tr>
              }
            </tbody>
            @if (cuentas.filas.length > 1) {
              <tfoot>
                <tr class="siaf-table-row">
                  <th class="siaf-table-td siaf-text-body-2-bold text-left" scope="row">Total</th>
                  <td class="siaf-table-td"></td>
                  <td class="siaf-table-td siaf-text-body-2-bold whitespace-nowrap text-right" data-total>{{ cuentas.total }}</td>
                  <td class="siaf-table-td"></td>
                </tr>
              </tfoot>
            }
          </table>
        </div>
      </section>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReporteTrasladosPanelComponent {
  readonly datos = signal<DetalleReporte | null>(null);
  /** Id del traslado elegido en el pie; vacío, el primero. */
  readonly elegido = signal('');

  @Input() set detalle(v: DetalleReporte | null) {
    this.datos.set(v);
    this.elegido.set('');
  }
  @Output() closed = new EventEmitter<void>();

  readonly actual = computed(() => {
    const traslados = this.datos()?.traslados ?? [];
    return traslados.find((t) => t.id === this.elegido()) ?? traslados[0] ?? null;
  });

  readonly datosTraslado = computed(() => {
    const t = this.actual();
    return t ? [
      { etiqueta: 'N.º de traslado', valor: t.numero },
      { etiqueta: 'Fecha de procesamiento', valor: t.fecha },
      { etiqueta: 'Secuencia en libreta', valor: t.secuencia },
      { etiqueta: 'Movimiento interno', valor: t.movimiento },
    ] : [];
  });

  readonly opciones = computed<TextFieldOption[]>(() => {
    const traslados = this.datos()?.traslados ?? [];
    return traslados.map((t, i) => ({ value: t.id, label: `${i + 1} de ${traslados.length} · ${t.numero} · ${t.fecha} · ${t.rol}` }));
  });
}

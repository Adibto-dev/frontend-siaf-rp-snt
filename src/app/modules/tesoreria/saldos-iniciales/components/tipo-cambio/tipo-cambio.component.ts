import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { ReadonlyFieldComponent } from '../../../../../shared/ui/readonly-field/readonly-field.component';
import { TextFieldComponent } from '../../../../../shared/ui/text-field/text-field.component';
import { TooltipDirective } from '../../../../../shared/ui/tooltip/tooltip.directive';
import { TIPO_COTIZACION, tipoCambioDeDocumento } from '../../models/saldo-inicial.model';

/**
 * Subsección «Tipo de cambio» de una cuenta bancaria en dólares, con los mismos datos que Saldos iniciales. Es solo
 * informativa: en Traslado sirve para mostrar los montos en moneda nacional; no interviene en la verificación. El valor es el de `fecha` (cuando el documento pasó a Elaborado); sin
 * fecha, el del día.
 */
@Component({
  selector: 'siaf-tipo-cambio',
  standalone: true,
  imports: [IconComponent, ReadonlyFieldComponent, TextFieldComponent, TooltipDirective],
  template: `
    <section class="mt-siaf-md grid gap-siaf-md" data-tipo-cambio>
      <h3 class="m-0 text-sm font-bold uppercase text-text">Tipo de cambio</h3>
      <div [class]="cuadricula()">
        @if (lectura()) {
          <readonly-field caption="Tipo de cotización" [value]="cotizacion" />
          <readonly-field caption="Compra" [value]="compra()" />
        } @else {
          <siaf-input label="Tipo de cotización" [value]="cotizacion" [disabled]="true" />
          <div class="relative">
            <siaf-input label="Compra" [value]="compra()" [disabled]="true" />
            <span
              class="absolute right-siaf-sm top-1/2 inline-flex -translate-y-1/2 rounded-full text-[var(--sys-color-text-neutral-medium)] focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sys-color-border-states-focus)]"
              tabindex="0"
              role="img"
              [attr.aria-label]="ayuda()"
              [siafTooltip]="ayuda()"
            >
              <siaf-icon name="info" [size]="24" />
            </span>
          </div>
        }
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TipoCambioComponent {
  /** Fecha ISO del documento; vacía mientras no se graba. */
  readonly fecha = input<string | null | undefined>(null);
  /** «asignación» o «traslado», para el texto de ayuda. */
  readonly proceso = input('');
  readonly lectura = input(false);
  readonly cuadricula = input('grid gap-siaf-md md:grid-cols-3');

  readonly cotizacion = TIPO_COTIZACION;
  readonly compra = computed(() => tipoCambioDeDocumento(this.fecha()).toFixed(2));
  readonly ayuda = computed(() => (this.fecha() ? `Tipo de cambio correspondiente a la fecha de ${this.proceso()}.` : 'Tipo de cambio del día. Quedará fijo al grabar la solicitud.'));
}

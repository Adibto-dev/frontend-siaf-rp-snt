import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Recuadro informativo: fondo de superficie baja y un texto secundario. El texto va en `text` o, si necesita
 * negritas o varias partes, como contenido proyectado (`<message-box>Texto con <strong>código</strong></message-box>`).
 *
 * Úsalo para avisos o notas breves dentro de un formulario o sección. Ya existe en el kit y se
 * reinventó a mano alguna vez: no vuelvas a maquetar este bloque. Para el estado vacío con título y
 * lupa, el componente canónico es `empty-section`.
 *
 * @usar
 * - Como marcador gris de una sección que aún no tiene contenido: «No se han adjuntado archivos…» en el
 *   documento de sustento de la carga masiva del Plan de Cuentas.
 * - Para una nota breve y fija dentro de un formulario, sin tono de éxito, advertencia ni error.
 * - Para explicar el alcance de una lista acotada por una regla, encima del buscador: «Solo se muestran cuentas con el
 *   mismo recurso que la cuenta de origen…» en el panel de destinos de la asignación financiera, con los códigos en
 *   negrita (contenido proyectado).
 * - Ya va dentro de `empty-section`, donde muestra el mensaje inicial o el valor elegido.
 * @evitar
 * - Para el patrón título + lupa + recuadro: usar `empty-section`.
 * - Para avisos con tono (información, advertencia, error) o que deben anunciarse: usar `siaf-alert`.
 * - Para confirmar una acción que acaba de terminar: usar `siaf-snackbar`.
 * - Para una pantalla de consulta sin resultados: usar `siaf-empty-state`.
 * @teclado
 * - No recibe foco: no es interactivo.
 * @accesibilidad
 * - **1.3.1 Información y relaciones (A)**: es un párrafo dentro de un recuadro, sin rol ni encabezado propio:
 *   el título lo pone la sección que lo contiene.
 * - **1.4.3 Contraste mínimo (AA)**: `text-neutral-medium` sobre `bg-surfaces-surface-low`, 13.46:1 en claro y
 *   12.09:1 en oscuro.
 * - **4.1.3 Mensajes de estado (AA)**: no es región viva: si el texto cambia tras una acción, no se anuncia.
 */
@Component({
  selector: 'message-box',
  standalone: true,
  template: `
    <div class="flex min-h-[49px] items-center rounded-siaf-md bg-[var(--sys-color-bg-surfaces-surface-low)] px-siaf-md py-siaf-sm">
      <p class="siaf-text-body-2 m-0 text-[var(--sys-color-text-neutral-medium)]">{{ text }}<ng-content /></p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MessageBoxComponent {
  @Input() text = '';
}


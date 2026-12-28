import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, inject, OnChanges, OnInit, Output, SimpleChanges } from '@angular/core';

import { ButtonComponent } from '../button/button.component';
import { IconComponent } from '../icon/icon.component';
import { ReadonlyFieldComponent } from '../readonly-field/readonly-field.component';
import { TooltipDirective } from '../tooltip/tooltip.directive';
import { FocoDirective } from '../foco/foco.directive';
import { aplicarFormatoFecha, fechaEscritaAIso, isoToDdmmyyyy } from '../../utils/fecha.util';

export type DatePickerVariant = 'date' | 'datetime';
export type DatePickerState = 'enabled' | 'error' | 'success';

type CalendarDay = {
  label: string;
  value: string;
  disabled?: boolean;
  /** Casilla vacía antes del día 1 o después del último: los días de otros meses no se muestran. */
  vacio?: boolean;
};

/** Alto aproximado del calendario abierto (cabecera, días de la semana y 6 semanas): decide si abre arriba. */
const ALTO_CALENDARIO = 330;

/** Formato que se muestra dentro del campo al enfocarlo. */
const FORMATO_FECHA = 'DD/MM/AAAA';

let siguienteId = 0;

/**
 * Campo de fecha que se escribe (`DD/MM/AAAA`) o se elige en un calendario propio, con label flotante,
 * estados de error/éxito, `[minDate]` para deshabilitar días anteriores y `[maxDate]` para los posteriores.
 *
 * Al hacer clic en el campo la etiqueta sube, aparece el formato `DD/MM/AAAA` como ayuda y las barras se ponen solas
 * al escribir; el calendario se abre solo con el botón del ícono. Una fecha completa y válida se emite al instante. Una
 * incompleta, inexistente o fuera de `minDate`/`maxDate` se conserva escrita, muestra su error al salir del campo y
 * emite vacío. `variant="datetime"` no se escribe: todo el campo abre el calendario.
 *
 * La grilla muestra solo los días del mes (6 semanas fijas, con casillas vacías), y el calendario abre hacia arriba
 * cuando no cabe debajo del campo.
 *
 * Es el control canónico de fecha del design system: úsalo en vez de un `input type="date"`
 * nativo para que el campo respete tokens, textos en español y el formato dd/mm/aaaa.
 *
 * En la cabecera del calendario, el mes y el año son botones: el mes abre los 12 meses y el año una
 * grilla de 12 años (las flechas dobles pasan de página). Al elegir, vuelve a los días de ese mes o año.
 * Con `minDate`, los meses y años que terminan antes quedan deshabilitados.
 *
 * @usar
 * - Con `[maxDate]` cuando la fecha no puede ser futura: la fecha de operación de saldos iniciales, hasta hoy.
 * - Para las fechas de vigencia de una solicitud («Fecha inicio desde» y «Fecha fin hasta» en clase de ajuste, tipo de
 *   asiento, evento y evento contable), con `[minDate]` para que el fin no quede antes del inicio.
 * - Para los rangos «Fecha desde» / «Fecha hasta» de los paneles de búsqueda de las consultas y de libros contables.
 * - Para una fecha puntual de un formulario: la fecha del asiento de ajuste o las fechas de contrato del usuario en Admin.
 * @evitar
 * - Un `input type="date"` nativo o un `siaf-input` con `trailingIcon="calendar_today"` (como la vigencia del
 *   formulario de cuenta contable): usar este componente.
 * - Dejar `defaultToToday` en `true` en filtros o fechas opcionales: pinta la fecha de hoy sin emitirla, así que el
 *   padre sigue vacío. Pasar `[defaultToToday]="false"`.
 * - `variant="datetime"` para capturar una hora: los campos de hora no están conectados; emite solo la fecha y la
 *   muestra con 00:00:00.
 * - Para mostrar una fecha que no se edita: en modo lectura va `readonly-field`, no el selector `[disabled]`.
 * @teclado
 * - **Tab**: enfoca el campo para escribir y luego el botón «Abrir calendario». Al abrirlo el foco entra en el día
 *   elegido (o en hoy); desde ahí recorre las flechas de la cabecera, el mes, el año y cada día habilitado, y salir con
 *   Tab cierra el calendario.
 * - **Enter**: en el campo valida lo escrito.
 * - **Enter / Espacio**: en el botón abren o cierran el calendario; dentro, activan la flecha o eligen el día, mes o
 *   año enfocado (botones nativos). Cancelar y Aceptar de `datetime` siguen `siaf-button`.
 * - **Escape**: cierra el calendario y el foco vuelve al botón que lo abrió.
 * - **Flechas**: no están implementadas entre los días; el calendario también se cierra al elegir un día (variante
 *   `date`) o con Cancelar o Aceptar.
 * @accesibilidad
 * - **1.3.1 Información y relaciones (A)**: la etiqueta es un `<label for>` del campo de texto. En `datetime` el botón
 *   se nombra con `aria-label` (etiqueta y valor) y los tres campos de hora siguen sin etiqueta (pendiente).
 * - **3.3.1 Identificación de errores (A)**: con error el campo publica `aria-invalid` y une el texto con
 *   `aria-describedby`. **Pendiente**: no se anuncia al aparecer, solo al volver al campo.
 * - **3.3.2 Etiquetas o instrucciones (A)**: el campo publica `aria-required` y, al enfocarlo, el formato
 *   `DD/MM/AAAA` como `placeholder`.
 * - **4.1.2 Nombre, función y valor (A)**: el botón «Abrir calendario» publica `aria-haspopup="dialog"` y `aria-expanded`; el calendario
 *   es `role="dialog"` con `aria-label`, y las grillas de meses y años, `role="listbox"` con `aria-selected`.
 * - **Pendiente · 4.1.2 Nombre, función y valor (A)**: cada día se lee solo como número («05») y el día elegido no
 *   publica estado (`aria-selected` o `aria-pressed`); las grillas `listbox` no responden a flechas.
 * - **2.4.3 Orden del foco (A)**: con `siafFoco`, al abrir el foco entra en el día elegido (o en hoy) y al cerrarse
 *   (un día, Cancelar, Aceptar, Escape o salir con Tab) vuelve al botón que lo abrió.
 * - **2.4.7 Foco visible (AA)**: el campo pasa al borde azul de 2 px (`border-states-focus`, 5.35:1 claro /
 *   10.15:1 oscuro) al recibir el foco, también con valor (éxito); con error, el borde sigue rojo y el foco se ve en un
 *   contorno azul por fuera. Los botones del calendario conservan el anillo nativo.
 * - **Pendiente · 1.4.11 Contraste no textual (AA)**: el borde del campo vacío es `border-states-enabled` (2.44:1
 *   claro, 2.59:1 oscuro).
 * - **1.4.3 Contraste mínimo (AA)**: valor `text-neutral-high` 16.29:1, etiqueta `text-neutral-low` 5.01:1, días
 *   `text-neutral-medium` 14.53:1 y día elegido en blanco sobre `bg-brand-primary` 8.79:1 (6.67:1 oscuro). Con valor,
 *   la ayuda pasa a `text-feedback-success`, par que la tabla no mide.
 * - **Pendiente · 2.5.8 Tamaño del objetivo (AA)**: las flechas de la cabecera miden 20 px (`size-5`) con 4 px entre
 *   ellas; los días miden 36 px y el campo, 40 px.
 */
@Component({
  selector: 'siaf-date-time-picker',
  standalone: true,
  imports: [FocoDirective, ButtonComponent, IconComponent, ReadonlyFieldComponent, TooltipDirective],
  template: `
    @if (readonly) {
      <readonly-field [caption]="labelText" [value]="hasValue ? displayValue : ''" [required]="required" [help]="help" [hint]="hint" />
    } @else {
    <div class="grid gap-1.5">
      <span class="relative block w-full" [class.max-w-[300px]]="!fullWidth">
        @if (variant === 'date') {
          <label
            class="absolute z-[1] truncate"
            [attr.for]="idCampo"
            [class]="floatingLabel
              ? 'siaf-text-caption-1-medium -top-2.5 left-3 rounded-siaf-sm bg-surface px-siaf-xxs ' + labelClass
              : 'siaf-text-body-2 pointer-events-none left-siaf-md right-10 top-1/2 -translate-y-1/2 ' + (disabled ? 'text-[var(--sys-color-text-neutral-disabled)]' : 'text-[var(--sys-color-text-neutral-low)]')"
          >{{ labelText }}@if (required) { <span class="text-[var(--sys-color-text-feedback-danger)]">*</span> }</label>

          <input
            class="siaf-text-body-2 h-10 w-full rounded-siaf-md border bg-surface pl-siaf-md pr-10 text-left text-text outline-none transition placeholder:text-[var(--sys-color-text-neutral-low)] disabled:cursor-not-allowed disabled:border-[var(--sys-color-border-states-disabled)] disabled:bg-[var(--sys-color-bg-surfaces-disabled)] disabled:text-[var(--sys-color-text-neutral-medium)]"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            maxlength="10"
            data-campo-fecha
            [id]="idCampo"
            [class]="controlClass"
            [disabled]="disabled"
            [placeholder]="enfocado ? formato : ''"
            [value]="texto"
            [attr.aria-required]="required || null"
            [attr.aria-invalid]="mensajeError ? 'true' : null"
            [attr.aria-describedby]="mensajeError || hint ? idCampo + '-ayuda' : null"
            (focus)="enfocado = true"
            (blur)="enfocado = false; alSalir($event)"
            (input)="escribir($event)"
            (keydown.enter)="confirmarTexto()"
          />
          <button
            class="absolute right-1 top-1 z-[1] inline-flex size-8 items-center justify-center rounded-full text-text-muted transition hover:bg-surface-muted disabled:cursor-not-allowed disabled:text-[var(--sys-color-text-neutral-disabled)] disabled:hover:bg-transparent"
            type="button"
            aria-haspopup="dialog"
            [disabled]="disabled"
            [attr.aria-expanded]="pickerOpen"
            [attr.aria-label]="'Abrir calendario' + (labelText ? ', ' + labelText : '')"
            (blur)="alSalir($event)"
            (click)="togglePicker()"
          >
            <siaf-icon name="calendar_today" [size]="20" />
          </button>
        } @else {
        @if (floatingLabel) {
          <span class="siaf-text-caption-1-medium absolute -top-2.5 left-3 z-[1] rounded-siaf-sm bg-surface px-siaf-xxs" [class]="labelClass">
            {{ labelText }}@if (required) { <span class="text-[var(--sys-color-text-feedback-danger)]">*</span> }
          </span>
        }

        <button
          class="siaf-text-body-2 flex h-10 w-full items-center rounded-siaf-md border bg-surface px-siaf-md text-left text-text outline-none transition disabled:cursor-not-allowed disabled:border-[var(--sys-color-border-states-disabled)] disabled:bg-[var(--sys-color-bg-surfaces-disabled)] disabled:text-[var(--sys-color-text-neutral-medium)]"
          type="button"
          data-campo-fecha
          [class]="controlClass"
          [disabled]="disabled"
          [attr.aria-expanded]="pickerOpen"
          [attr.aria-label]="labelText + (displayValue ? ', ' + displayValue : '')"
          aria-haspopup="dialog"
          (click)="togglePicker()"
        >
          <span class="min-w-0 flex-1 truncate" siafTooltip [class.text-[var(--sys-color-text-neutral-low)]]="!hasValue && !disabled" [class.text-[var(--sys-color-text-neutral-disabled)]]="!hasValue && disabled">
            {{ displayValue || labelText }}@if (!hasValue && required) { <span class="text-[var(--sys-color-text-feedback-danger)]">*</span> }
          </span>
          <siaf-icon class="shrink-0 text-text-muted" name="calendar_today" [size]="20" />
        </button>
        }

        @if (pickerOpen) {
          <button class="fixed inset-0 z-30 cursor-default bg-transparent" type="button" data-capa-cierre tabindex="-1" aria-hidden="true" (mousedown)="$event.preventDefault()" (click)="closePicker()"></button>
          <section
            class="absolute left-0 z-40 w-[268px] rounded-siaf-md bg-surface p-siaf-xs shadow-siaf-elevation-2"
            [style.top]="abreArriba ? null : 'calc(100% + 4px)'"
            [style.bottom]="abreArriba ? 'calc(100% + 4px)' : null"
            role="dialog"
            aria-label="Seleccionar fecha"
            siafFoco
            [siafFocoAtrapar]="false"
            (siafFocoEscape)="closePicker()"
            (siafFocoSalida)="closePicker()"
            (click)="$event.stopPropagation()"
          >
            <header class="flex w-full items-center justify-between py-siaf-xs">
              <div class="flex w-11 items-center gap-siaf-xxs">
                <button class="inline-flex size-5 items-center justify-center rounded-siaf-sm hover:bg-surface-muted" type="button" [attr.aria-label]="vista === 'anios' ? 'Años anteriores' : 'Año anterior'" (click)="moveYear(vista === 'anios' ? -12 : -1, $event)">
                  <siaf-icon name="keyboard_double_arrow_left" [size]="20" />
                </button>
                @if (vista === 'dias') {
                  <button class="inline-flex size-5 items-center justify-center rounded-siaf-sm hover:bg-surface-muted" type="button" aria-label="Mes anterior" (click)="moveMonth(-1, $event)">
                    <siaf-icon name="keyboard_arrow_left" [size]="20" />
                  </button>
                }
              </div>

              <!-- Mes y año son botones: abren la grilla de meses o de años. -->
              <div class="siaf-text-body-2-bold flex items-center gap-siaf-xxs text-[var(--sys-color-text-neutral-medium)]">
                @if (vista === 'anios') {
                  <button
                    class="rounded-siaf-sm bg-surface-muted px-siaf-xs py-siaf-xxs transition hover:bg-surface-muted"
                    type="button"
                    data-cabecera="anio"
                    [attr.aria-expanded]="true"
                    aria-label="Volver a los días"
                    (click)="alternarVista('anios', $event)"
                  >{{ rangoAnios[0] }} – {{ rangoAnios[rangoAnios.length - 1] }}</button>
                } @else {
                  <button
                    class="rounded-siaf-sm px-siaf-xs py-siaf-xxs transition hover:bg-surface-muted"
                    type="button"
                    data-cabecera="mes"
                    [class.bg-surface-muted]="vista === 'meses'"
                    [attr.aria-expanded]="vista === 'meses'"
                    [attr.aria-label]="'Elegir mes, ' + monthName"
                    (click)="alternarVista('meses', $event)"
                  >{{ monthName }}</button>
                  <button
                    class="rounded-siaf-sm px-siaf-xs py-siaf-xxs transition hover:bg-surface-muted"
                    type="button"
                    data-cabecera="anio"
                    [attr.aria-expanded]="false"
                    [attr.aria-label]="'Elegir año, ' + viewYear"
                    (click)="alternarVista('anios', $event)"
                  >{{ viewYear }}</button>
                }
              </div>

              <div class="flex w-11 items-center justify-end gap-siaf-xxs">
                @if (vista === 'dias') {
                  <button class="inline-flex size-5 items-center justify-center rounded-siaf-sm hover:bg-surface-muted" type="button" aria-label="Mes siguiente" (click)="moveMonth(1, $event)">
                    <siaf-icon name="keyboard_arrow_right" [size]="20" />
                  </button>
                }
                <button class="inline-flex size-5 items-center justify-center rounded-siaf-sm hover:bg-surface-muted" type="button" [attr.aria-label]="vista === 'anios' ? 'Años siguientes' : 'Año siguiente'" (click)="moveYear(vista === 'anios' ? 12 : 1, $event)">
                  <siaf-icon name="keyboard_double_arrow_right" [size]="20" />
                </button>
              </div>
            </header>

            @if (vista === 'meses') {
              <div class="grid grid-cols-3 gap-siaf-xxs py-siaf-xs" role="listbox" aria-label="Meses">
                @for (mes of monthNames; track mes; let indice = $index) {
                  <button
                    class="siaf-text-body-2 flex h-10 items-center justify-center rounded-siaf-md border border-transparent transition hover:border-[var(--sys-color-border-states-hover)] disabled:cursor-not-allowed disabled:text-[var(--sys-color-text-neutral-disabled)] disabled:hover:border-transparent"
                    type="button"
                    role="option"
                    [attr.aria-selected]="indice === viewMonth"
                    [disabled]="mesDeshabilitado(indice)"
                    [class.bg-brand-primary]="indice === viewMonth"
                    [class.text-[var(--sys-color-text-brand-white)]]="indice === viewMonth"
                    [class.text-[var(--sys-color-text-neutral-medium)]]="indice !== viewMonth && !mesDeshabilitado(indice)"
                    [class.border-[var(--sys-color-border-states-hover)]]="esMesActual(indice)"
                    (click)="elegirMes(indice, $event)"
                  >{{ mes }}</button>
                }
              </div>
            } @else if (vista === 'anios') {
              <div class="grid grid-cols-3 gap-siaf-xxs py-siaf-xs" role="listbox" aria-label="Años">
                @for (anio of rangoAnios; track anio) {
                  <button
                    class="siaf-text-body-2 flex h-10 items-center justify-center rounded-siaf-md border border-transparent transition hover:border-[var(--sys-color-border-states-hover)] disabled:cursor-not-allowed disabled:text-[var(--sys-color-text-neutral-disabled)] disabled:hover:border-transparent"
                    type="button"
                    role="option"
                    [attr.aria-selected]="anio === viewYear"
                    [disabled]="anioDeshabilitado(anio)"
                    [class.bg-brand-primary]="anio === viewYear"
                    [class.text-[var(--sys-color-text-brand-white)]]="anio === viewYear"
                    [class.text-[var(--sys-color-text-neutral-medium)]]="anio !== viewYear && !anioDeshabilitado(anio)"
                    [class.border-[var(--sys-color-border-states-hover)]]="anio === anioActual"
                    (click)="elegirAnio(anio, $event)"
                  >{{ anio }}</button>
                }
              </div>
            } @else {
            <div class="grid grid-cols-7">
              @for (weekday of weekdays; track weekday) {
                <span class="siaf-text-body-2-bold flex h-7 items-center justify-center text-[var(--sys-color-text-neutral-medium)]">{{ weekday }}</span>
              }
            </div>

            <div class="grid grid-cols-7">
              @for (day of days; track day.value) {
                @if (day.vacio) {
                  <span class="size-9" aria-hidden="true"></span>
                } @else {
                <button
                  class="siaf-text-body-2 flex size-9 items-center justify-center rounded-full px-siaf-xs py-siaf-xxs transition hover:border hover:border-[var(--sys-color-border-states-hover)] disabled:cursor-not-allowed disabled:text-[var(--sys-color-text-neutral-disabled)]"
                  type="button"
                  [disabled]="day.disabled"
                  [attr.data-foco-inicial]="day.value === diaInicial ? '' : null"
                  [class.bg-brand-primary]="day.value === selectedDate"
                  [class.text-[var(--sys-color-text-brand-white)]]="day.value === selectedDate"
                  [class.text-[var(--sys-color-text-neutral-medium)]]="day.value !== selectedDate && !day.disabled"
                  [class.border]="day.value === todayDate"
                  [class.border-[var(--sys-color-border-states-hover)]]="day.value === todayDate"
                  (click)="selectDate(day.value, $event)"
                >
                  {{ day.label }}
                </button>
                }
              }
            </div>
            }

            @if (variant === 'datetime') {
              <div class="mt-siaf-xs border-t border-[var(--sys-color-divider-default)] pt-siaf-xs">
                <div class="flex items-center gap-siaf-xs py-siaf-xs">
                  <span class="siaf-text-caption-1-medium text-text">Hora</span>
                  <input class="siaf-text-body-2 h-8 w-[50px] rounded-siaf-md border border-[var(--sys-color-border-states-enabled)] bg-surface px-siaf-md text-center outline-none focus:border-2 focus:border-[var(--sys-color-border-states-focus)]" maxlength="2" value="00" />
                  <span class="siaf-text-caption-1-medium text-text">:</span>
                  <input class="siaf-text-body-2 h-8 w-[50px] rounded-siaf-md border border-[var(--sys-color-border-states-enabled)] bg-surface px-siaf-md text-center outline-none focus:border-2 focus:border-[var(--sys-color-border-states-focus)]" maxlength="2" value="00" />
                  <span class="siaf-text-caption-1-medium text-text">:</span>
                  <input class="siaf-text-body-2 h-8 w-[50px] rounded-siaf-md border border-[var(--sys-color-border-states-enabled)] bg-surface px-siaf-md text-center outline-none focus:border-2 focus:border-[var(--sys-color-border-states-focus)]" maxlength="2" value="00" />
                </div>

                <div class="flex justify-end gap-siaf-xs py-siaf-xs">
                  <siaf-button variant="secondary" size="sm" (click)="closePicker($event)">Cancelar</siaf-button>
                  <siaf-button variant="accent" size="sm" (click)="acceptDate($event)">Aceptar</siaf-button>
                </div>
              </div>
            }
          </section>
        }
      </span>

      @if (mensajeError) {
        <span class="siaf-text-caption-1 text-[var(--sys-color-text-feedback-danger)]" [id]="idCampo + '-ayuda'">{{ mensajeError }}</span>
      } @else if (hint) {
        <span class="siaf-text-caption-1" [class]="supportingClass" [id]="idCampo + '-ayuda'">{{ hint }}</span>
      }
    </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DateTimePickerComponent implements OnChanges, OnInit {
  @Input() label = '';
  @Input() placeholder = '';
  @Input() hint = '';
  @Input() error = '';
  @Input() state: DatePickerState = 'enabled';
  /** Con fecha elegida, pinta el borde de éxito. Apagado por defecto, como en `siaf-input`. */
  @Input() autoSuccess = false;
  @Input() value = '';
  @Input() disabled = false;
  /** Modo lectura (Figma «Readonly forms»): pinta `readonly-field` con la fecha, sin el selector. */
  @Input() readonly = false;
  /** En lectura: explicación del ícono info (sin texto no se muestra). */
  @Input() help = '';
  @Input() variant: DatePickerVariant = 'date';
  @Input() defaultToToday = true;
  @Input() required = false;
  @Input() fullWidth = false;
  /** Fecha mínima seleccionable en formato ISO (YYYY-MM-DD). Los días anteriores quedan deshabilitados. */
  @Input() minDate = '';
  /** Fecha máxima seleccionable en formato ISO (YYYY-MM-DD). Los días posteriores quedan deshabilitados. */
  @Input() maxDate = '';

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly cdr = inject(ChangeDetectorRef);
  /** El calendario abre arriba del campo cuando debajo no hay espacio en la ventana. */
  abreArriba = false;

  @Output() valueChange = new EventEmitter<string>();

  pickerOpen = false;
  /** Qué muestra el calendario: los días del mes, la grilla de meses o la de años. */
  vista: 'dias' | 'meses' | 'anios' = 'dias';
  selectedDate = '';
  readonly formato = FORMATO_FECHA;
  readonly idCampo = `siaf-fecha-${(siguienteId += 1)}`;
  /** Lo que se ve en el campo de texto: puede estar incompleto o no ser una fecha válida. */
  texto = '';
  /** Error de lo escrito; el `error` del padre tiene prioridad. */
  errorTexto = '';
  enfocado = false;
  /** Último valor emitido, hasta que el padre lo devuelve: ese regreso no debe borrar lo que se está escribiendo. */
  private emitido: string | null = null;
  viewYear = this.currentDate.getFullYear();
  viewMonth = this.currentDate.getMonth();

  readonly weekdays = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa'];
  readonly monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

  ngOnInit(): void {
    this.setSelectedDate(this.value || (this.defaultToToday ? this.todayValue : ''));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['value']) {
      if (!changes['value'].firstChange && this.value === this.emitido) {
        this.selectedDate = this.value;
        this.syncViewToSelection();
      } else {
        this.setSelectedDate(this.value || (this.defaultToToday ? this.todayValue : ''));
      }
      this.emitido = null;
    }
    // Si cambió el rango, lo escrito con error se vuelve a validar (fuera del ciclo de detección, porque emite).
    if ((changes['minDate'] || changes['maxDate']) && this.errorTexto) {
      queueMicrotask(() => {
        this.confirmarTexto();
        this.cdr.markForCheck();
      });
    }
  }

  get mensajeError(): string {
    return this.error || this.errorTexto;
  }

  get labelText(): string {
    return this.label || this.placeholder;
  }

  get hasValue(): boolean {
    return Boolean(this.selectedDate);
  }

  get floatingLabel(): boolean {
    return this.pickerOpen || this.enfocado || Boolean(this.texto) || (this.variant === 'datetime' && this.hasValue);
  }

  get displayValue(): string {
    if (!this.selectedDate) {
      return '';
    }

    const [year, month, day] = this.selectedDate.split('-');
    return this.variant === 'datetime' ? `${day}/${month}/${year} 00:00:00` : `${day}/${month}/${year}`;
  }

  get monthName(): string {
    return this.monthNames[this.viewMonth];
  }

  get todayDate(): string {
    return this.todayValue;
  }

  get days(): CalendarDay[] {
    const firstDay = new Date(this.viewYear, this.viewMonth, 1);
    const startOffset = firstDay.getDay();
    const daysInMonth = new Date(this.viewYear, this.viewMonth + 1, 0).getDate();
    const calendarDays: CalendarDay[] = [];

    for (let index = 0; index < startOffset; index += 1) {
      calendarDays.push({ label: '', value: `vacio-inicio-${index}`, disabled: true, vacio: true });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateValue = this.toDateValue(this.viewYear, this.viewMonth, day);
      const fueraDeRango = (this.minDate ? dateValue < this.minDate : false) || (this.maxDate ? dateValue > this.maxDate : false);
      calendarDays.push({
        label: this.pad(day),
        value: dateValue,
        ...(fueraDeRango ? { disabled: true } : {})
      });
    }

    // Siempre 6 semanas: el calendario no cambia de alto al pasar de mes.
    for (let index = calendarDays.length; index < 42; index += 1) {
      calendarDays.push({ label: '', value: `vacio-fin-${index}`, disabled: true, vacio: true });
    }

    return calendarDays;
  }

  get effectiveState(): DatePickerState {
    if (this.mensajeError) {
      return 'error';
    }

    if (this.state === 'success' || (this.autoSuccess && this.hasValue && !this.pickerOpen)) {
      return 'success';
    }

    return this.state;
  }

  get controlClass(): string {
    if (this.disabled) {
      return '';
    }

    // Con error, el borde sigue rojo al enfocar y el foco se ve en un contorno azul por fuera (WCAG 2.4.7).
    if (this.effectiveState === 'error') {
      return 'border-2 border-[var(--sys-color-border-feedback-danger)] hover:border-[var(--sys-color-border-feedback-danger)] focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sys-color-border-states-focus)]';
    }

    if (this.effectiveState === 'success') {
      return 'border-2 border-[var(--sys-color-border-feedback-success)] hover:border-[var(--sys-color-border-feedback-success)] focus-visible:border-[var(--sys-color-border-states-focus)]';
    }

    return this.pickerOpen
      ? 'border-2 border-[var(--sys-color-border-states-focus)]'
      : 'border-[var(--sys-color-border-states-enabled)] hover:border-2 hover:border-[var(--sys-color-border-states-hover)] focus-visible:border-2 focus-visible:border-[var(--sys-color-border-states-focus)]';
  }

  get labelClass(): string {
    if (this.disabled) {
      return 'text-[var(--sys-color-text-neutral-low)]';
    }

    if (this.effectiveState === 'error') {
      return 'text-[var(--sys-color-text-feedback-danger)]';
    }

    return this.pickerOpen || this.enfocado ? 'text-[var(--sys-color-text-neutral-activated)]' : 'text-[var(--sys-color-text-neutral-low)]';
  }

  get supportingClass(): string {
    return this.effectiveState === 'success' ? 'text-[var(--sys-color-text-feedback-success)]' : 'text-text-muted';
  }

  /** Aplica el formato mientras se escribe y emite apenas la fecha queda completa y válida. */
  escribir(event: Event): void {
    const campo = event.target as HTMLInputElement;
    const escrito = campo.value;
    const borrando = ((event as InputEvent).inputType ?? '').startsWith('delete');
    const conFormato = aplicarFormatoFecha(escrito, borrando);
    if (conFormato !== escrito) {
      const cursor = campo.selectionStart ?? escrito.length;
      const digitosAntes = escrito.slice(0, cursor).replace(/\D/g, '').length;
      campo.value = conFormato;
      let posicion = conFormato.length;
      if (cursor < escrito.length) {
        posicion = 0;
        for (let vistos = 0; posicion < conFormato.length && vistos < digitosAntes; posicion += 1) {
          if (/\d/.test(conFormato[posicion])) vistos += 1;
        }
      }
      campo.setSelectionRange(posicion, posicion);
    }
    this.texto = conFormato;
    this.errorTexto = '';

    const iso = fechaEscritaAIso(conFormato);
    if (iso && !this.errorDeRango(iso)) this.emitirFecha(iso);
  }

  /** Al salir del campo o de su botón se valida lo escrito; pasar al calendario no cuenta como salir. */
  alSalir(event: FocusEvent): void {
    const destino = event.relatedTarget as Node | null;
    if (destino && (this.host.nativeElement as HTMLElement).contains(destino)) return;
    this.confirmarTexto();
  }

  /** Completa la fecha («1/2/2026» → «01/02/2026») o muestra por qué no es válida y deja el valor vacío. */
  confirmarTexto(): void {
    // Una fecha que no se tocó no se valida: puede venir guardada de antes y estar fuera del rango de hoy.
    if (this.variant !== 'date' || this.texto === this.displayValue) return;
    if (!this.texto) {
      this.emitirFecha('');
      return;
    }

    const iso = fechaEscritaAIso(this.texto);
    this.errorTexto = iso ? this.errorDeRango(iso) : `Ingresa una fecha válida: ${FORMATO_FECHA}.`;
    if (this.errorTexto) {
      this.emitirFecha('');
      return;
    }
    this.emitirFecha(iso);
    this.texto = this.displayValue;
  }

  /** Descarta lo escrito que no llegó a ser una fecha: para los «Limpiar» del padre, cuyo valor ya estaba vacío. */
  descartarTexto(): void {
    this.texto = this.displayValue;
    this.errorTexto = '';
    this.cdr.markForCheck();
  }

  private errorDeRango(iso: string): string {
    if (this.minDate && iso < this.minDate) return `La fecha debe ser desde el ${isoToDdmmyyyy(this.minDate)}.`;
    if (this.maxDate && iso > this.maxDate) return `La fecha debe ser hasta el ${isoToDdmmyyyy(this.maxDate)}.`;
    return '';
  }

  private emitirFecha(iso: string): void {
    if (iso === this.selectedDate) return;
    this.selectedDate = iso;
    this.syncViewToSelection();
    this.emitido = iso;
    this.valueChange.emit(iso);
  }

  togglePicker(): void {
    if (this.disabled) {
      return;
    }

    this.pickerOpen = !this.pickerOpen;
    if (this.pickerOpen) {
      const campo = ((this.host.nativeElement as HTMLElement).querySelector('[data-campo-fecha]') ?? this.host.nativeElement).getBoundingClientRect();
      const abajo = window.innerHeight - campo.bottom;
      this.abreArriba = abajo < ALTO_CALENDARIO && campo.top > abajo;
      this.vista = 'dias';
      this.syncViewToSelection();
    }
  }

  /** Doce años con el que se está viendo en la segunda fila: 2026 → 2022…2033. */
  get rangoAnios(): number[] {
    const inicio = this.viewYear - 4;
    return Array.from({ length: 12 }, (_, i) => inicio + i);
  }

  get anioActual(): number {
    return this.currentDate.getFullYear();
  }

  esMesActual(mes: number): boolean {
    const hoy = this.currentDate;
    return this.viewYear === hoy.getFullYear() && mes === hoy.getMonth();
  }

  /** Un mes queda deshabilitado si termina antes de `minDate`. */
  mesDeshabilitado(mes: number): boolean {
    const antes = this.minDate ? this.toDateValue(this.viewYear, mes + 1, 0) < this.minDate : false;
    const despues = this.maxDate ? this.toDateValue(this.viewYear, mes, 1) > this.maxDate : false;
    return antes || despues;
  }

  /** Un año queda deshabilitado si termina antes de `minDate`. */
  anioDeshabilitado(anio: number): boolean {
    return (this.minDate ? `${anio}-12-31` < this.minDate : false) || (this.maxDate ? `${anio}-01-01` > this.maxDate : false);
  }

  /** El mes o el año de la cabecera abren su grilla; pulsarlos otra vez vuelve a los días. */
  alternarVista(vista: 'meses' | 'anios', event?: Event): void {
    event?.stopPropagation();
    this.vista = this.vista === vista ? 'dias' : vista;
  }

  elegirMes(mes: number, event?: Event): void {
    event?.stopPropagation();
    this.viewMonth = mes;
    this.vista = 'dias';
  }

  elegirAnio(anio: number, event?: Event): void {
    event?.stopPropagation();
    this.viewYear = anio;
    this.vista = 'dias';
  }

  /** Día que recibe el foco al abrir el calendario: el elegido o, si no hay, hoy. */
  get diaInicial(): string {
    return this.selectedDate || this.todayDate;
  }

  closePicker(event?: Event): void {
    event?.stopPropagation();
    this.pickerOpen = false;
  }

  selectDate(value: string, event?: Event): void {
    event?.stopPropagation();
    this.selectedDate = value;
    this.descartarTexto();
    this.valueChange.emit(value);

    if (this.variant === 'date') {
      this.closePicker();
    }
  }

  acceptDate(event?: Event): void {
    event?.stopPropagation();
    if (!this.selectedDate) {
      this.selectedDate = this.toDateValue(this.viewYear, this.viewMonth, 1);
      this.valueChange.emit(this.selectedDate);
    }

    this.closePicker();
  }

  moveMonth(offset: number, event?: Event): void {
    event?.stopPropagation();
    const nextDate = new Date(this.viewYear, this.viewMonth + offset, 1);
    this.viewYear = nextDate.getFullYear();
    this.viewMonth = nextDate.getMonth();
  }

  moveYear(offset: number, event?: Event): void {
    event?.stopPropagation();
    this.viewYear += offset;
  }

  private setSelectedDate(value: string): void {
    this.selectedDate = value;
    this.texto = this.displayValue;
    this.errorTexto = '';
    this.syncViewToSelection();
  }

  private syncViewToSelection(): void {
    const selected = this.parseDateValue(this.selectedDate) || this.currentDate;
    this.viewYear = selected.getFullYear();
    this.viewMonth = selected.getMonth();
  }

  private get currentDate(): Date {
    return new Date();
  }

  private get todayValue(): string {
    const today = this.currentDate;
    return this.toDateValue(today.getFullYear(), today.getMonth(), today.getDate());
  }

  private parseDateValue(value: string): Date | null {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) {
      return null;
    }

    const [, year, month, day] = match;
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    return Number.isNaN(date.getTime()) ? null : date;
  }

  private toDateValue(year: number, month: number, day: number): string {
    const date = new Date(year, month, day);
    return `${date.getFullYear()}-${this.pad(date.getMonth() + 1)}-${this.pad(date.getDate())}`;
  }

  private pad(value: number): string {
    return String(value).padStart(2, '0');
  }
}

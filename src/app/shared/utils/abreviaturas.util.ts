/**
 * Glosario de abreviaturas de las cabeceras de tabla. En pantalla la columna muestra la abreviatura y el tooltip el
 * término completo; en un Excel exportado va el término completo (no hay tooltip).
 *
 * Un término nuevo se agrega aquí y las tablas lo toman de este glosario: nunca escribir la abreviatura a mano.
 */
export interface Abreviatura {
  /** Texto de la cabecera en la tabla. */
  readonly abreviatura: string;
  /** Término completo: tooltip en pantalla y cabecera del Excel. */
  readonly termino: string;
}

export const ABREVIATURAS = {
  secuencia: { abreviatura: 'Sec.', termino: 'Secuencia' },
  fechaOperacion: { abreviatura: 'F. Operación', termino: 'Fecha de operación' },
  fechaTraslado: { abreviatura: 'F. Traslado', termino: 'Fecha de traslado' },
  fechaProcesamiento: { abreviatura: 'F. Procesamiento', termino: 'Fecha de procesamiento' },
  importeCuenta: { abreviatura: 'Imp. M. Cuenta', termino: 'Importe en moneda de la cuenta' },
  importeNacional: { abreviatura: 'Imp. M. Nacional', termino: 'Importe en moneda nacional' },
  idCorrelativo: { abreviatura: 'ID Corr.', termino: 'ID correlativo' },
  saldoActualizado: { abreviatura: 'Saldo act.', termino: 'Saldo actualizado' },
  /** Subcolumnas del grupo «Saldo» (ajuste de saldo inicial): Inicial y Act. */
  saldoInicial: { abreviatura: 'Inicial', termino: 'Saldo inicial' },
  saldoActualizadoEnGrupo: { abreviatura: 'Act.', termino: 'Saldo actualizado' },
  /** Traslado entre cuentas de registros. */
  saldoCuenta: { abreviatura: 'Saldo m. cuenta', termino: 'Saldo en moneda de la cuenta' },
  importeDebitar: { abreviatura: 'Imp. a trasladar', termino: 'Importe a trasladar' },
  /** Según la cuenta sea de origen o de destino, no según su posición en la pantalla (2026-12-30). */
  importeDebito: { abreviatura: 'Imp. débito a trasladar', termino: 'Importe débito a trasladar' },
  importeCredito: { abreviatura: 'Imp. crédito a trasladar', termino: 'Importe crédito a trasladar' },
  importeAcreditar: { abreviatura: 'Importe', termino: 'Importe' },
  /** Asignación financiera. */
  importeAsignar: { abreviatura: 'Imp. a asignar', termino: 'Importe a asignar' },
  importeDeducir: { abreviatura: 'Imp. a deducir', termino: 'Importe a deducir' },
  fechaAsignacion: { abreviatura: 'F. Asignación', termino: 'Fecha de asignación' },
  fuenteFinanciamiento: { abreviatura: 'FF/SUB FF', termino: 'Fuente de financiamiento / Sub fuente de financiamiento' },
} as const satisfies Record<string, Abreviatura>;

export type TerminoAbreviado = keyof typeof ABREVIATURAS;

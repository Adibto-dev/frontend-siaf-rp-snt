import { CUENTA_DOLARES, cuentaPorNumero, cuentasRegistroDe, redondear, type MonedaSaldo } from '../../saldos-iniciales/models/saldo-inicial.model';

/**
 * «Traslado de recursos entre cuentas de registros» (MFD 2.10.6.6, en construcción).
 *
 * Mueve saldo de una o varias Cuentas de Registro (libretas) a otras de la MISMA cuenta bancaria. El dinero no sale
 * del banco: cambia la cuenta interna en la que está registrado. Cada origen es un débito y cada destino un crédito;
 * el total de débitos debe ser igual al de créditos.
 *
 * Las cuentas bancarias y las libretas son las de Saldos iniciales; el saldo disponible de una libreta es lo que dejó
 * Saldos iniciales más lo que le movieron los traslados ya procesados.
 */

/** Código del documento en el catálogo de documentos. */
export const CODIGO_DOCUMENTO = 'RTCR';
export const NOMBRE_DOCUMENTO = 'Solicitud de Traslado entre Cuentas de Registro';
/** Prefijo del número: TR-DTCR-<correlativo>-<año>-<entidad>-<unidad>. */
export const PREFIJO_NUMERO = 'TR-DTCR';
/**
 * Límite de cuentas de registro por documento (RN-1040): parámetro configurable en el MFD v1.12. En el demo es esta
 * constante de configuración; el valor real está por definir (duda 32).
 */
export const LIMITE_CUENTAS = 3800;

/**
 * Tipo de traslado (propuesta 2026-12-26): Traslado o Devolución. Solo define el movimiento interno; las cuentas y los
 * saldos funcionan igual en los dos.
 */
export type TipoMovimiento = 'traslado' | 'devolucion';
export const NOMBRE_TIPO_MOVIMIENTO: Record<TipoMovimiento, string> = { traslado: 'Traslado', devolucion: 'Devolución' };
/** Movimiento interno de cada tipo (RN-1047, que solo contempla TRL001): automático y no editable. Naturaleza Crédito/Débito en los dos (2026-12-28). */
export const MOVIMIENTO_INTERNO: Record<TipoMovimiento, { codigo: string; denominacion: string; naturaleza: string; sigla: string }> = {
  traslado: { codigo: 'TRL001', denominacion: 'TRASLADO ENTRE CUENTA DE REGISTRO', naturaleza: 'CRÉDITO/DÉBITO', sigla: 'TRL' },
  devolucion: { codigo: 'TRL002', denominacion: 'TRASLADO ENTRE CUENTA DE REGISTRO - DEVOLUCIÓN', naturaleza: 'CRÉDITO/DÉBITO', sigla: 'TRD' },
};

export type Naturaleza = 'Débito' | 'Crédito';
export type Modalidad = '1 a 1' | '1 a N' | 'N a 1' | 'N a N';
export const MODALIDADES: Modalidad[] = ['1 a 1', '1 a N', 'N a 1', 'N a N'];
/**
 * «Modalidad» en pantalla (2026-12-26; lista TTR01 «Tipo de traslado», RN-1045): por cuenta de registro de origen (1 a 1 y 1 a N) o por cuenta de registro
 * de destino (1 a 1 y N a 1). N a N no existe. El origen siempre debita y el destino siempre acredita (RN-1022).
 */
export type FormaSeleccion = 'origen' | 'destino';
export type TipoTraslado = FormaSeleccion;
export const TIPOS_TRASLADO: { valor: TipoTraslado; codigo: string; nombre: string; corto: string; combinaciones: Modalidad[] }[] = [
  { valor: 'origen', codigo: '01', nombre: 'Por cuenta de registro de origen', corto: 'ORIGEN', combinaciones: ['1 a 1', '1 a N'] },
  { valor: 'destino', codigo: '02', nombre: 'Por cuenta de registro de destino', corto: 'DESTINO', combinaciones: ['1 a 1', 'N a 1'] },
];
export const NOMBRE_TIPO_TRASLADO: Record<TipoTraslado, string> = { origen: TIPOS_TRASLADO[0].nombre, destino: TIPOS_TRASLADO[1].nombre };

/** Tipo de un documento: el grabado o, en los antiguos, el que corresponde a sus cuentas (N a 1 → destino). */
export function tipoTrasladoDe(d: Pick<TrasladoDatos, 'forma' | 'movimientos'> | null | undefined): TipoTraslado | null {
  if (!d) return null;
  if (d.forma) return d.forma;
  return modalidad(d.movimientos) === 'N a 1' ? 'destino' : 'origen';
}

/** Período AAAA-MM (definición del usuario; obligatorio). */
export const PATRON_PERIODO = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;
/** Año escrito a mano (2026-12-28): cuatro dígitos. */
export const PATRON_ANIO = /^[1-9]\d{3}$/;
export const ERROR_ANIO = 'Ingrese un año de 4 dígitos.';

/** Una línea del traslado: una cuenta de registro que da (débito) o recibe (crédito). */
export interface MovimientoTraslado {
  idCorrelativo: string;
  naturaleza: Naturaleza;
  importe: number;
}

/** Un par del traslado: cuánto pasa de una cuenta de origen a una de destino. */
export interface AsignacionTraslado {
  origen: string;
  destino: string;
  importe: number;
}

/** Lo que el creador registra en el documento. `movimientos` es el resumen por cuenta (lo que mueve el saldo). */
export interface TrasladoDatos {
  cuentaBancaria: string;
  movimientos: MovimientoTraslado[];
  /** Pares origen → destino con su importe (los documentos antiguos no los traen: ver `asignacionesDe`). */
  asignaciones?: AsignacionTraslado[];
  /** Tipo de traslado; los documentos antiguos no lo traen: Traslado. */
  tipoMovimiento?: TipoMovimiento | null;
  forma?: FormaSeleccion;
  /** Período AAAA-MM. */
  periodo?: string;
}

/** Una cuenta de registro de la cuenta bancaria con su saldo disponible. */
export interface LibretaSaldo {
  idCorrelativo: string;
  numero: string;
  descripcion: string;
  saldoDisponible: number;
}

/**
 * La cuenta no puede ser origen: su saldo es cero o negativo (2026-12-29). Un saldo que no se obtuvo no es un saldo cero.
 * Solo aplica al origen; una cuenta de destino sin saldo sí puede recibir.
 */
export function sinSaldo(l: Pick<LibretaSaldo, 'saldoDisponible'>): boolean {
  return Number.isFinite(l.saldoDisponible) && l.saldoDisponible <= 0;
}

/** Orígenes que el panel no deja elegir: los que no tienen saldo, salvo los que el documento ya usa (se pueden quitar). */
export function origenesSinSaldo(libretas: LibretaSaldo[], enUso: string[]): string[] {
  return libretas.filter((l) => sinSaldo(l) && !enUso.includes(l.idCorrelativo)).map((l) => l.idCorrelativo);
}

/** Un traslado aprobado: la pestaña Registros y la consulta. */
export interface TrasladoRegistro extends TrasladoDatos {
  id: string;
  /** Secuencia del registro (000001). */
  secuencia: string;
  estado: 'Activo' | 'Inactivo';
  moneda: MonedaSaldo;
  modalidad: Modalidad;
  total: number;
  entidadSiglas: string;
  documentoId: string;
  numeroDocumento: string;
  /** Fecha de traslado: cuándo el documento pasó por primera vez a Elaborado (ISO, 2026-12-28). */
  fechaTraslado?: string;
  /** Fecha en que quedó aprobado (ISO). */
  fechaRegistro: string;
  /** Estado de la solicitud enviada al Motor Automático (MFD v1.11, act. 05–08). */
  procesamiento: EstadoProcesamientoTraslado;
  /** Última vez que cambió el estado de procesamiento (ISO). */
  procesamientoEn: string;
  /** Solo las aprobaciones nuevas avanzan solas en el demo; las semillas quedan fijas. */
  procesamientoAutomatico?: boolean;
  /** Solicitud al Motor Automático (MFD v1.12, 4.6 Sección J). */
  solicitudProcesamiento?: SolicitudProcesamiento;
}

/** Datos de la única solicitud que genera la aprobación (Sección J). */
export interface SolicitudProcesamiento {
  identificador: string;
  /** Número de documento de procesamiento que asigna el Motor (al registrar). */
  numeroDocumento: string | null;
  fechaEnvio: string;
  fechaProcesamiento: string | null;
  codigoError: string | null;
  descripcionError: string | null;
  /** Importe reservado por cada cuenta de origen. */
  reservado: { idCorrelativo: string; importe: number }[];
  /** Lo que falta liberar si el Motor rechaza y la liberación no culmina. */
  pendienteLiberacion: number;
}

/** Pendiente → Registrado → Procesado | Rechazado. */
export type EstadoProcesamientoTraslado = 'Pendiente' | 'Registrado' | 'Procesado' | 'Rechazado';

/** Un error de la verificación: el panel muestra el campo, el valor, el motivo y la regla. */
export interface ErrorTraslado {
  campo: string;
  valor: string;
  motivo: string;
  regla: string;
}

export const sumar = (movimientos: MovimientoTraslado[], naturaleza: Naturaleza): number =>
  redondear(movimientos.filter((m) => m.naturaleza === naturaleza).reduce((total, m) => total + m.importe, 0));

/** 1 a 1, 1 a N, N a 1 o N a N según cuántos orígenes y destinos tenga; sin origen o sin destino, ninguna. */
export function modalidad(movimientos: MovimientoTraslado[]): Modalidad | null {
  const origenes = movimientos.filter((m) => m.naturaleza === 'Débito').length;
  const destinos = movimientos.filter((m) => m.naturaleza === 'Crédito').length;
  if (origenes === 0 || destinos === 0) return null;
  if (origenes === 1 && destinos === 1) return '1 a 1';
  if (origenes === 1) return '1 a N';
  if (destinos === 1) return 'N a 1';
  return 'N a N';
}

/** Resumen por cuenta de los pares: cada origen debita la suma de lo que da y cada destino acredita lo que recibe. */
export function movimientosDe(asignaciones: AsignacionTraslado[]): MovimientoTraslado[] {
  const total = new Map<string, MovimientoTraslado>();
  const sumarA = (id: string, naturaleza: Naturaleza, importe: number) => {
    const actual = total.get(`${naturaleza}|${id}`);
    total.set(`${naturaleza}|${id}`, { idCorrelativo: id, naturaleza, importe: redondear((actual?.importe ?? 0) + importe) });
  };
  for (const a of asignaciones) {
    sumarA(a.origen, 'Débito', a.importe);
    sumarA(a.destino, 'Crédito', a.importe);
  }
  return [...total.values()];
}

/**
 * Los pares del documento. Si no los trae (documentos sembrados con solo movimientos), se deducen cuando hay un único
 * origen o un único destino; con varios a varios no se pueden deducir y se devuelve vacío.
 */
export function asignacionesDe(d: TrasladoDatos | null | undefined): AsignacionTraslado[] {
  if (!d) return [];
  if (d.asignaciones?.length) return d.asignaciones;
  const origenes = d.movimientos.filter((m) => m.naturaleza === 'Débito');
  const destinos = d.movimientos.filter((m) => m.naturaleza === 'Crédito');
  if (origenes.length === 1) return destinos.map((m) => ({ origen: origenes[0].idCorrelativo, destino: m.idCorrelativo, importe: m.importe }));
  if (destinos.length === 1) return origenes.map((m) => ({ origen: m.idCorrelativo, destino: destinos[0].idCorrelativo, importe: m.importe }));
  return [];
}

const formato = (valor: number): string => valor.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Reglas que revisa el sistema al verificar (y de nuevo al aprobar, con el saldo de ese momento). Devuelve todos los
 * errores a la vez; sin errores, la lista está vacía.
 */
export function validarTraslado(d: TrasladoDatos | null | undefined, libretas: LibretaSaldo[]): ErrorTraslado[] {
  const errores: ErrorTraslado[] = [];
  if (!d || !cuentaPorNumero(d.cuentaBancaria)) {
    return [{ campo: 'Cuenta bancaria', valor: d?.cuentaBancaria || '--', motivo: 'Seleccione una cuenta bancaria vigente.', regla: 'La cuenta bancaria está activa, vigente y admite cuentas de registro.' }];
  }
  const propias = new Set(cuentasRegistroDe(d.cuentaBancaria).map((c) => c.idCorrelativo));
  const saldo = new Map(libretas.map((l) => [l.idCorrelativo, l.saldoDisponible]));

  for (const m of d.movimientos) {
    if (!propias.has(m.idCorrelativo)) {
      errores.push({ campo: `Cuenta de registro ${m.idCorrelativo}`, valor: m.idCorrelativo, motivo: 'No pertenece a la cuenta bancaria.', regla: 'Las cuentas de registro pertenecen a la cuenta bancaria del documento.' });
    } else if (!cuentaPermitidaEnTraslado(m.idCorrelativo)) {
      errores.push({ campo: `Cuenta de registro ${m.idCorrelativo}`, valor: m.idCorrelativo, motivo: `En soles, solo se trasladan cuentas con ID correlativo del 1 al ${ID_MAXIMO_TRASLADO}.`, regla: `El traslado en soles usa las cuentas de registro con ID correlativo hasta el ${ID_MAXIMO_TRASLADO}.` });
    }
    if (!(m.importe > 0)) {
      errores.push({ campo: `Importe de ${m.idCorrelativo}`, valor: formato(m.importe || 0), motivo: 'El importe debe ser mayor que cero.', regla: 'Los importes son mayores que cero.' });
    }
    if (m.naturaleza === 'Débito' && m.importe > (saldo.get(m.idCorrelativo) ?? 0)) {
      errores.push({
        campo: `Débito de ${m.idCorrelativo}`,
        valor: formato(m.importe),
        motivo: `Supera el saldo contable (${formato(saldo.get(m.idCorrelativo) ?? 0)}).`,
        regla: 'El débito de cada origen no supera su saldo contable.',
      });
    }
  }
  const debitos = sumar(d.movimientos, 'Débito');
  const creditos = sumar(d.movimientos, 'Crédito');
  if (debitos !== creditos) {
    errores.push({ campo: 'Totales', valor: `${formato(debitos)} / ${formato(creditos)}`, motivo: 'El total de débitos no es igual al de créditos.', regla: 'El total de débitos es igual al total de créditos.' });
  }
  const combinacion = modalidad(d.movimientos);
  const tipo = d.forma ?? null;
  if (!d.tipoMovimiento) {
    errores.push({ campo: 'Tipo de traslado', valor: '--', motivo: 'Seleccione el tipo de traslado.', regla: 'El documento indica su tipo de traslado: Traslado o Devolución (propuesta).' });
  }
  if (!tipo) {
    errores.push({ campo: 'Modalidad', valor: '--', motivo: 'Seleccione la modalidad.', regla: 'El documento indica su modalidad.' });
  } else if (combinacion) {
    const t = TIPOS_TRASLADO.find((x) => x.valor === tipo)!;
    if (!t.combinaciones.includes(combinacion)) {
      errores.push({
        campo: 'Modalidad',
        valor: `${t.nombre} (${combinacion})`,
        motivo: tipo === 'origen' ? 'Por cuenta de origen solo admite un origen (1 a 1 o 1 a N).' : 'Por cuenta de destino solo admite un destino (1 a 1 o N a 1).',
        regla: 'Las cuentas corresponden a la modalidad; N a N no está permitido (RN-1045).',
      });
    }
  }
  if (!d.periodo || !PATRON_PERIODO.test(d.periodo)) {
    errores.push({ campo: 'Período', valor: d.periodo || '--', motivo: 'Indique el año (4 dígitos) y el mes.', regla: 'El período es obligatorio: año y mes.' });
  }
  if (!combinacion) {
    errores.push({ campo: 'Cuentas de origen y destino', valor: `${d.movimientos.filter((m) => m.naturaleza === 'Débito').length} origen(es), ${d.movimientos.filter((m) => m.naturaleza === 'Crédito').length} destino(s)`, motivo: 'Elija al menos una cuenta de origen y una de destino.', regla: 'El traslado tiene al menos un origen y un destino.' });
  }
  const debitan = new Set(d.movimientos.filter((m) => m.naturaleza === 'Débito').map((m) => m.idCorrelativo));
  for (const m of d.movimientos) {
    if (m.naturaleza === 'Crédito' && debitan.has(m.idCorrelativo)) {
      errores.push({ campo: `Cuenta de registro ${m.idCorrelativo}`, valor: m.idCorrelativo, motivo: 'Es origen y destino a la vez.', regla: 'Una cuenta de registro es origen o destino, no las dos.' });
    }
  }
  if (d.movimientos.length > LIMITE_CUENTAS) {
    errores.push({ campo: 'Cuentas de registro', valor: String(d.movimientos.length), motivo: `Supera el límite de ${LIMITE_CUENTAS} cuentas de registro por documento.`, regla: `No supera el límite configurado de ${LIMITE_CUENTAS} cuentas por documento (RN-1040).` });
  }
  return errores;
}

const MESES_PERIODO = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
/**
 * Año y mes del período del traslado (AAAA-MM, duda 73), fijado al crear el documento (2026-12-21). Sin período (datos
 * antiguos), los toma de la fecha de respaldo.
 */
export function anioMesDePeriodo(periodo: string | undefined | null, respaldoIso = ''): { anio: string; mes: string } {
  const [a, m] = (periodo || respaldoIso.slice(0, 7)).split('-');
  return { anio: a || '—', mes: MESES_PERIODO[Number(m) - 1] ?? '—' };
}

/** Traslado (2026-12-21): solo las cuentas de registro con ID correlativo del 1 al 81 (poblado de beneficiarios).
 * Excepción (2026-12-29): las de la cuenta bancaria en dólares del BCRP, que el poblado no trae, se admiten con cualquier ID.
 */
export const ID_MAXIMO_TRASLADO = 81;
export function cuentaPermitidaEnTraslado(idCorrelativo: string): boolean {
  const n = Number(idCorrelativo);
  return (n >= 1 && n <= ID_MAXIMO_TRASLADO) || cuentasRegistroDe(CUENTA_DOLARES).some((c) => c.idCorrelativo === idCorrelativo);
}

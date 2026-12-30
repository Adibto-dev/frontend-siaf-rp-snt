import type { NotificacionResponse } from '../core/api/notificaciones-api.service';
import type { FavoritoConsulta } from '../core/api/favoritos-api.service';
import type { HistorialItem, SolicitudResponse } from '../core/api/solicitudes-api.service';
import { borrarArchivos } from './archivos-demo';
import type { EstadoDocumento } from '../core/models/documento.model';
import {
  CODIGO_DOCUMENTO,
  LibretaSaldo,
  MovimientoTraslado,
  NOMBRE_DOCUMENTO,
  PREFIJO_NUMERO as PREFIJO_TRASLADO,
  TrasladoRegistro,
  modalidad,
  tipoTrasladoDe,
  sumar,
} from '../modules/tesoreria/traspasos-cuentas-registros/models/traslado.model';
import {
  CODIGO_AUTOMATICO,
  CODIGO_DOCUMENTO as CODIGO_SALDOS,
  MOVIMIENTO_AJUSTE,
  MOVIMIENTO_APERTURA,
  MOVIMIENTO_SALDO_INICIAL,
  NaturalezaAjuste,
  NOMBRE_AUTOMATICO,
  NOMBRE_DOCUMENTO as NOMBRE_SALDOS,
  SaldoInicial,
  SaldoInicialRegistro,
  CUENTA_BN_DOLARES,
  CUENTA_BN_SOLES,
  CUENTA_DOLARES,
  CUENTA_SOLES,
  calcularSaldo,
  cuentaPorNumero,
  cuentasRegistroDe,
  esCuentaDeDemostracion,
  esCuentaDeRecaudacion,
  importeFirmado,
  redondear,
} from '../modules/tesoreria/saldos-iniciales/models/saldo-inicial.model';
import {
  AutorizacionDatos,
  AutorizacionRegistro,
  CODIGO_DOCUMENTO as CODIGO_AUTORIZACION,
  NOMBRE_DOCUMENTO as NOMBRE_AUTORIZACION,
  TipoAccionAutorizacion,
  USUARIO_AJUSTE_SALDO,
  mensajeAutorizacionVigente,
} from '../modules/tesoreria/autorizaciones/models/autorizacion.model';
import {
  AsignacionRegistro,
  CODIGO_DOCUMENTO as CODIGO_ASIGNACION,
  NOMBRE_DOCUMENTO as NOMBRE_ASIGNACION,
  PREFIJO_NUMERO as PREFIJO_ASIGNACION,
  Periodicidad,
  movimientosAsignacion,
} from '../modules/tesoreria/asignacion-financiera/models/asignacion.model';
import { NOMBRES_ANTERIORES, USUARIOS_DEMO, UsuarioDemo } from './usuarios-demo';

/**
 * «Base de datos» del backend simulado: vive en el `localStorage` del navegador, así lo que hace un usuario lo ve
 * otro al iniciar sesión (en el mismo navegador). `reiniciarDatosDemo()` vuelve a los datos iniciales.
 */

const CLAVE = 'taller-siaf-rp:datos';
const VERSION = 82;

export interface NotificacionMock extends NotificacionResponse {
  /** Destinatario: un usuario puntual o, si no hay, todos los perfiles con este rol. */
  paraUsuarioId?: string;
  paraRolCodigo?: 'CREADOR' | 'APROBADOR';
  /** Con rol: solo los perfiles de esta entidad (el validador de la entidad o la DGTP). */
  paraEntidadId?: string;
}

/** Favorito de una consulta con su dueño. */
export interface FavoritoMock extends FavoritoConsulta {
  usuarioId: string;
}

export interface DatosTaller {
  version: number;
  solicitudes: SolicitudResponse[];
  /** Traslados entre cuentas de registros aprobados (documentos RTCR). */
  registrosTraslado: TrasladoRegistro[];
  /** Asignaciones financieras aprobadas (documentos RAFI). */
  registrosAsignacion: AsignacionRegistro[];
  /** Saldos iniciales aprobados (documentos RSIN). */
  registrosSaldos: SaldoInicialRegistro[];
  /** Autorizaciones aprobadas (documentos RAUT). */
  registrosAutorizacion: AutorizacionRegistro[];
  notificaciones: NotificacionMock[];
  /** Favoritos de las consultas, por usuario. Opcional: los datos guardados antes no lo traen (no obliga a subir VERSION). */
  favoritos?: FavoritoMock[];
  /** Correlativo del número de documento, por código de documento (RTCR, RSIN). */
  correlativos: Record<string, number>;
  /** Secuencia que se asigna a cada saldo inicial al aprobarse. */
  secuenciaSaldo: number;
  /** Secuencia que se asigna a cada traslado al procesarse. */
  secuenciaTraslado: number;
  /** Secuencia que se asigna a cada asignación financiera al aprobarse. */
  secuenciaAsignacion: number;
  secuencia: number;
  /** Concurrencia (RN-1039): documento en edición → quién lo tiene tomado. Se libera al grabar o cancelar. */
  bloqueos?: Record<string, { usuarioId: string; nombre: string; desde: string }>;
}

export const TIPO_DOCUMENTO = { id: 'td-rtcr', codigo: CODIGO_DOCUMENTO, nombre: NOMBRE_DOCUMENTO };
export const TIPO_SALDOS = { id: 'td-rsin', codigo: CODIGO_SALDOS, nombre: NOMBRE_SALDOS };
/** Registro automático de saldos de apertura: lo crea el sistema; no aparece en «Crear documento». */
export const TIPO_AUTOMATICO = { id: 'td-rasa', codigo: CODIGO_AUTOMATICO, nombre: NOMBRE_AUTOMATICO };
export const TIPO_AUTORIZACION = { id: 'td-raut', codigo: CODIGO_AUTORIZACION, nombre: NOMBRE_AUTORIZACION };
export const TIPO_ASIGNACION = { id: 'td-rafi', codigo: CODIGO_ASIGNACION, nombre: NOMBRE_ASIGNACION };
export const TIPOS_DOCUMENTO = [TIPO_DOCUMENTO, TIPO_SALDOS, TIPO_AUTOMATICO, TIPO_AUTORIZACION, TIPO_ASIGNACION];
export const ENTIDAD_CREADORA = { id: 'ent-mef', codMef: '0001', siglas: 'MEF', nombre: 'Ministerio de Economía y Finanzas' };
export const UNIDAD_CREADORA = { id: 'uo-dgtp', sigla: 'DGTP', nombre: 'Dirección General del Tesoro Público' };

/** Cambios de nombre de un usuario: el anterior y el actual, completos y por partes. */
const RENOMBRES = Object.entries(NOMBRES_ANTERIORES).flatMap(([id, antes]) => {
  const ahora = USUARIOS_DEMO.find((u) => u.id === id);
  if (!ahora) return [];
  const completo = (n: typeof antes) => [n.nombres, n.apellidoPaterno, n.apellidoMaterno].join(' ');
  return [{ antes, ahora, textoAntes: completo(antes), textoAhora: completo(ahora) }];
});

/**
 * Cambia los nombres anteriores de los usuarios por los actuales en los datos guardados (firmas, historial, avisos,
 * textos), sin tocar lo demás. Si no hay nombres anteriores, devuelve lo mismo.
 */
export function renombrarUsuarios<T>(valor: T): T {
  if (typeof valor === 'string') {
    let texto: string = valor;
    for (const r of RENOMBRES) {
      texto = texto.split(r.textoAntes).join(r.textoAhora).split(r.textoAntes.toUpperCase()).join(r.textoAhora.toUpperCase());
    }
    return texto as T;
  }
  if (Array.isArray(valor)) return valor.map((v) => renombrarUsuarios(v)) as T;
  if (valor && typeof valor === 'object') {
    const objeto = valor as Record<string, unknown>;
    const r = RENOMBRES.find(
      (x) => objeto['nombres'] === x.antes.nombres && objeto['apellidoPaterno'] === x.antes.apellidoPaterno,
    );
    const copia: Record<string, unknown> = {};
    for (const [clave, v] of Object.entries(objeto)) copia[clave] = renombrarUsuarios(v);
    if (r) {
      copia['nombres'] = r.ahora.nombres;
      copia['apellidoPaterno'] = r.ahora.apellidoPaterno;
      copia['apellidoMaterno'] = r.ahora.apellidoMaterno;
      if ('email' in copia) copia['email'] = r.ahora.email;
    }
    return copia as T;
  }
  return valor;
}

export function leerDatos(): DatosTaller {
  try {
    const guardados = localStorage.getItem(CLAVE);
    if (guardados) {
      const datos = renombrarUsuarios(JSON.parse(guardados)) as DatosTaller;
      if (datos.version === VERSION) {
        guardarDatos(datos);
        return datos;
      }
    }
  } catch {
    // Datos corruptos o sin acceso al almacenamiento: se empieza de nuevo.
  }
  const iniciales = crearDatosIniciales();
  guardarDatos(iniciales);
  return iniciales;
}

export function guardarDatos(datos: DatosTaller): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(datos));
  } catch {
    // Sin almacenamiento (modo privado estricto): los cambios duran lo que dure la pestaña.
  }
}

/** Vuelve a los datos iniciales de la demo. */
export function reiniciarDatosDemo(): void {
  guardarDatos(crearDatosIniciales());
  void borrarArchivos();
}

export function nuevoId(datos: DatosTaller, prefijo: string): string {
  datos.secuencia += 1;
  return `${prefijo}-${datos.secuencia}`;
}

/** Saldos iniciales, ajustes y saldos de apertura comparten numeración: SI-DRSI-<correlativo>-<año>-<entidad>-<unidad>. */
export const PREFIJO_SALDOS = 'SI-DRSI';

/**
 * Siguiente número de documento: PCB-<código>-<correlativo>-<año>-<entidad>-<unidad>. Los de saldos (RSIN y RASA)
 * usan el prefijo SI-DRSI y un solo correlativo; los traslados (RTCR), TR-DTCR y las asignaciones (RAFI), AF-DAF, cada uno con su correlativo.
 */
export function numeroDocumento(datos: DatosTaller, codigo: string, fecha: Date, entidad = ENTIDAD_CREADORA.siglas, unidad = UNIDAD_CREADORA.sigla): string {
  const prefijo = codigo === CODIGO_SALDOS || codigo === CODIGO_AUTOMATICO ? PREFIJO_SALDOS : codigo === CODIGO_DOCUMENTO ? PREFIJO_TRASLADO : codigo === CODIGO_ASIGNACION ? PREFIJO_ASIGNACION : `PCB-${codigo}`;
  const correlativo = (datos.correlativos[prefijo] ?? 0) + 1;
  datos.correlativos[prefijo] = correlativo;
  return `${prefijo}-${String(correlativo).padStart(5, '0')}-${fecha.getFullYear()}-${entidad}-${unidad}`;
}

/** Al aprobar un RSIN (o al procesarse un RASA): cada saldo recibe su secuencia y pasa a los registros. */
export function registrarSaldos(datos: DatosTaller, s: SolicitudResponse, fecha: string): void {
  const detalle = s.detalleSaldosIniciales;
  if (!detalle || datos.registrosSaldos.some((r) => r.documentoId === s.id)) return;
  const automatico = s.catDocumento?.codigo === CODIGO_AUTOMATICO;
  for (const saldo of detalle.saldos) {
    datos.secuenciaSaldo += 1;
    saldo.secuencia = String(datos.secuenciaSaldo).padStart(6, '0');
    datos.registrosSaldos.push({
      ...saldo,
      registroId: nuevoId(datos, 'si'),
      estado: 'Activo',
      movimiento: saldo.ajuste ? MOVIMIENTO_AJUSTE : automatico ? MOVIMIENTO_APERTURA : MOVIMIENTO_SALDO_INICIAL,
      entidadFinanciera: detalle.entidadFinanciera,
      entidadSiglas: s.entidadCreadora?.siglas ?? '',
      documentoId: s.id,
      numeroDocumento: s.numero ?? '',
      fechaRegistro: fecha,
      automatico,
    });
  }
}

/**
 * Al aprobar un RAUT: la creación agrega la autorización a los registros; la modificación cambia el responsable o el
 * estado de la autorización elegida. En los dos casos el documento se suma al historial del registro.
 */
export function registrarAutorizacion(datos: DatosTaller, s: SolicitudResponse, fecha: string): void {
  const d = s.detalleAutorizacion;
  if (!d || datos.registrosAutorizacion.some((r) => r.documentos.some((x) => x.documentoId === s.id))) return;
  const documento = { documentoId: s.id, numero: s.numero ?? '', tipoAccion: (s.tipoAccion === 'modificacion' ? 'modificacion' : 'creacion') as TipoAccionAutorizacion, fecha };
  const existente = d.registroId ? datos.registrosAutorizacion.find((r) => r.id === d.registroId) : undefined;
  if (documento.tipoAccion === 'modificacion' && existente) {
    // La modificación es de vigencia: SÍ cambia la fecha hasta; NO da de baja (Inactivo) y conserva las fechas.
    existente.estado = d.estado;
    // RN-3010: si aún no empezaba, también cambia la fecha desde.
    if (d.estado === 'Activo') { existente.fechaHasta = d.fechaHasta; existente.fechaDesde = d.fechaDesde ?? existente.fechaDesde; }
    existente.documentoId = s.id;
    existente.numeroDocumento = documento.numero;
    existente.fechaRegistro = fecha;
    existente.documentos.push(documento);
    return;
  }
  datos.registrosAutorizacion.push({
    id: nuevoId(datos, 'aut'),
    procedimiento: d.procedimiento,
    responsable: d.responsable,
    cuentaBancaria: d.cuentaBancaria,
    estado: 'Activo',
    fechaDesde: d.fechaDesde,
    fechaHasta: d.fechaHasta,
    motivo: (s.asuntoMotivo ?? '').replace(/^\[[^\]]*\]\s*/, ''),
    entidadSiglas: s.entidadCreadora?.siglas ?? '',
    documentoId: s.id,
    numeroDocumento: documento.numero,
    fechaRegistro: fecha,
    documentos: [documento],
  });
}

/**
 * Al aprobarse una autorización excepcional activa, se avisa al creador que hará el ajuste del saldo inicial (Victoria):
 * la notificación abre el documento de autorización.
 */
export function avisarAutorizacionAjuste(datos: DatosTaller, s: SolicitudResponse, fecha: string, leida = false): void {
  const d = s.detalleAutorizacion;
  if (!d || d.estado !== 'Activo') return;
  datos.notificaciones.push({
    id: nuevoId(datos, 'not'),
    tipo: 'AUTORIZACION_AJUSTE_SALDO',
    titulo: 'Autorización para ajustar el saldo inicial',
    mensaje: mensajeAutorizacionVigente(d.cuentaBancaria, d.fechaHasta),
    leida,
    leidaEn: leida ? fecha : null,
    createdAt: fecha,
    documento: { id: s.id, numero: s.numero, catDocumento: TIPO_AUTORIZACION },
    paraUsuarioId: USUARIO_AJUSTE_SALDO,
  });
}

/** Cuentas bancarias con saldo inicial registrado: las únicas que se pueden autorizar para ajuste. */
export function cuentasConSaldoInicial(datos: DatosTaller): Set<string> {
  return new Set(datos.registrosSaldos.filter((r) => r.estado === 'Activo').map((r) => r.cuentaBancaria));
}

export function filaHistorial(
  datos: DatosTaller,
  anterior: EstadoDocumento | null,
  nuevo: EstadoDocumento,
  fecha: string,
  usuario: UsuarioDemo,
  rol: { codigo: string; nombre: string },
  comentario: string | null = null,
): HistorialItem {
  return {
    id: nuevoId(datos, 'hist'),
    estadoAnterior: anterior,
    estadoNuevo: nuevo,
    comentario,
    createdAt: fecha,
    creador: { nombres: usuario.nombres, apellidoPaterno: usuario.apellidoPaterno, apellidoMaterno: usuario.apellidoMaterno },
    perfil: { cfgPerfil: { rol } },
  };
}

/** El sistema «SIAF RP»: registra y procesa los documentos automáticos y verifica las autorizaciones excepcionales. */
export const USUARIO_SISTEMA: UsuarioDemo = { ...USUARIOS_DEMO[0], id: 'sistema', nombres: 'SIAF RP', apellidoPaterno: '', apellidoMaterno: '' };
export const ROL_SISTEMA = { codigo: 'SISTEMA', nombre: 'Sistema' };

// ─── Datos iniciales ───────────────────────────────────────────────

const ROL_CREADOR = { codigo: 'CREADOR', nombre: 'Creador' };
const ROL_APROBADOR = { codigo: 'APROBADOR', nombre: 'Aprobador' };
const ROL_VALIDADOR = { codigo: 'APROBADOR', nombre: 'Evaluador' };

function enFecha(dia: string, horas: number, dias = 0): string {
  const fecha = new Date(`${dia}T00:00:00`);
  fecha.setDate(fecha.getDate() + dias);
  fecha.setHours(horas, 15 + dias * 7, 0, 0);
  return fecha.toISOString();
}

function crearDatosIniciales(): DatosTaller {
  const datos: DatosTaller = {
    version: VERSION,
    solicitudes: [],
    registrosTraslado: [],
    registrosAsignacion: [],
    registrosSaldos: [],
    registrosAutorizacion: [],
    notificaciones: [],
    correlativos: {},
    secuenciaSaldo: 0,
    secuenciaTraslado: 0,
    secuenciaAsignacion: 0,
    secuencia: 0,
  };
  const ana = USUARIOS_DEMO[0];
  const luis = USUARIOS_DEMO[1];

  crearSaldosIniciales(datos, SEMILLAS_SALDOS);
  crearAjustesSaldo(datos);
  crearSaldosIniciales(datos, SEMILLAS_SALDOS_DOLARES);
  crearAutorizaciones(datos);
  crearSaldosApertura(datos);
  crearTraslados(datos);
  crearAsignaciones(datos);

  // Notificaciones: el aprobador tiene una solicitud por aprobar; el creador, una observada y otras ya leídas.
  const aviso = (s: SolicitudResponse, tipo: string, titulo: string, mensaje: string, leida: boolean, destino: Pick<NotificacionMock, 'paraUsuarioId' | 'paraRolCodigo'>): NotificacionMock => ({
    id: nuevoId(datos, 'not'),
    tipo,
    titulo,
    mensaje,
    leida,
    leidaEn: leida ? s.updatedAt ?? null : null,
    createdAt: s.updatedAt ?? s.createdAt,
    documento: { id: s.id, numero: s.numero, catDocumento: TIPOS_DOCUMENTO.find((t) => t.codigo === s.catDocumento?.codigo) ?? TIPO_DOCUMENTO },
    ...destino,
  });
  const porEstado = (estado: string) => datos.solicitudes.filter((s) => s.estado === estado);
  for (const s of porEstado('VERIFICADO')) {
    datos.notificaciones.push(aviso(s, 'DOCUMENTO_VERIFICADO', 'Solicitud por aprobar', `La solicitud ${s.numero} fue verificada y espera su aprobación.`, false, { paraRolCodigo: 'APROBADOR' }));
  }
  for (const s of porEstado('OBSERVADO')) {
    datos.notificaciones.push(aviso(s, 'DOCUMENTO_OBSERVADO', 'Solicitud observada', `La solicitud ${s.numero} fue observada: revise el comentario y subsane.`, false, { paraUsuarioId: ana.id }));
  }
  for (const s of porEstado('RECHAZADO')) {
    datos.notificaciones.push(aviso(s, 'DOCUMENTO_RECHAZADO', 'Solicitud rechazada', `La solicitud ${s.numero} fue rechazada.`, true, { paraUsuarioId: ana.id }));
  }
  const ultimaAprobada = porEstado('APROBADO').at(-1);
  if (ultimaAprobada) {
    datos.notificaciones.push(aviso(ultimaAprobada, 'DOCUMENTO_APROBADO', 'Solicitud aprobada', `La solicitud ${ultimaAprobada.numero} fue aprobada.`, true, { paraUsuarioId: ana.id }));
  }

  return datos;
}

// ─── Saldos iniciales (RSIN) ───────────────────────────────────────

interface SemillaSaldos {
  creada: string;
  estado: 'ELABORADO' | 'VERIFICADO' | 'APROBADO';
  entidad: string;
  /** Cuenta bancaria, fecha de operación y el total, que se reparte entre sus libretas. */
  saldos: { cuenta: string; fecha: string; total: number }[];
}

/**
 * Un saldo inicial aprobado en la cuenta en soles del BCRP y otro en las dos cuentas del Banco de la Nación.
 */
const SEMILLAS_SALDOS: SemillaSaldos[] = [
  { creada: '2026-02-11', estado: 'APROBADO', entidad: '0001', saldos: [{ cuenta: CUENTA_SOLES, fecha: '2026-02-02', total: 2500000 }] },
  // Banco de la Nación (poblado base 2026-12-28): saldo de ejemplo en sus cuentas de la DGTP, origen de la asignación.
  { creada: '2026-02-11', estado: 'APROBADO', entidad: '0002', saldos: [{ cuenta: CUENTA_BN_SOLES, fecha: '2026-02-02', total: 1800000 }, { cuenta: CUENTA_BN_DOLARES, fecha: '2026-02-02', total: 350000 }] },
];

/**
 * Reparte el total entre las libretas de la cuenta (la última se lleva el resto). Las cuentas de demostración empiezan
 * sin saldo: así los saldos de ejemplo y los traslados semilla no cambian.
 */
/**
 * Saldo de una semilla: `total` se reparte entre las cuentas de registro de siempre. Las cuentas de demostración de la
 * Cuenta Única (el resto de la muestra del poblado, `esCuentaDeDemostracion`) suman además un importe propio (de 50 000 a 470 000), para tener orígenes con saldo en
 * Traslados y Asignación; el saldo inicial queda con el total de todas. Solo en el saldo inicial, no en los ajustes.
 */
function saldoSemilla(datos: DatosTaller, cuenta: string, fecha: string, total: number, conDemostracion = false): SaldoInicial {
  const todas = cuentasRegistroDe(cuenta);
  // Las de demostración y las del poblado de beneficiarios no entran al reparto: si no, el total se diluye entre más
  // de 80 cuentas y los traslados semilla (TR-DTCR-00002) quedan con saldo insuficiente.
  const libretas = todas.filter((l) => !esCuentaDeDemostracion(l.idCorrelativo) && !esCuentaDeRecaudacion(l.idCorrelativo));
  const parte = Math.floor(total / libretas.length);
  const importes: Record<string, number> = Object.fromEntries(
    libretas.map((l, i) => [l.idCorrelativo, i === libretas.length - 1 ? total - parte * (libretas.length - 1) : parte]),
  );
  if (conDemostracion) todas.filter((l) => esCuentaDeDemostracion(l.idCorrelativo)).forEach((l, k) => (importes[l.idCorrelativo] = 50000 + ((k * 11) % 15) * 30000));
  // Poblado de beneficiarios (Recursos Ordinarios): un importe propio de 20 000 a 200 000 cada una.
  if (conDemostracion) todas.filter((l) => esCuentaDeRecaudacion(l.idCorrelativo)).forEach((l, k) => (importes[l.idCorrelativo] = 20000 + ((k * 7) % 13) * 15000));
  return calcularSaldo(nuevoId(datos, 'sal'), fecha, cuenta, importes);
}

/**
 * Saldo inicial de la cuenta en dólares del BCRP (2026-12-29), para probar traslados en dólares: 100 000 en cada una de
 * sus 5 cuentas de registro. Se crea después de los ajustes para no cambiar su numeración. Con él, las cuatro cuentas
 * bancarias tienen saldo inicial de 2026 (RN-1022: uno por año): para registrar uno en clase, quitar esta semilla.
 */
const SEMILLAS_SALDOS_DOLARES: SemillaSaldos[] = [
  { creada: '2026-11-03', estado: 'APROBADO', entidad: '0001', saldos: [{ cuenta: CUENTA_DOLARES, fecha: '2026-11-02', total: 500000 }] },
];

function crearSaldosIniciales(datos: DatosTaller, semillas: SemillaSaldos[]): void {
  const ana = USUARIOS_DEMO[0];
  const luis = USUARIOS_DEMO[1];
  for (const semilla of semillas) {
    const id = nuevoId(datos, 'sol');
    const creada = enFecha(semilla.creada, 9);
    const historial: HistorialItem[] = [
      filaHistorial(datos, null, 'NUEVO', creada, ana, ROL_CREADOR),
      filaHistorial(datos, 'NUEVO', 'ELABORADO', creada, ana, ROL_CREADOR),
    ];
    if (semilla.estado !== 'ELABORADO') historial.push(filaHistorial(datos, 'ELABORADO', 'VERIFICADO', enFecha(semilla.creada, 10, 1), ana, ROL_CREADOR));
    if (semilla.estado === 'APROBADO') historial.push(filaHistorial(datos, 'VERIFICADO', 'APROBADO', enFecha(semilla.creada, 11, 2), luis, ROL_APROBADOR));
    const ultima = historial[historial.length - 1].createdAt;
    const solicitud: SolicitudResponse = {
      id,
      numero: numeroDocumento(datos, CODIGO_SALDOS, new Date(creada)),
      catDocumento: TIPO_SALDOS,
      tipoAccion: 'creacion',
      estado: semilla.estado,
      asuntoMotivo: '[OFICINA GENERAL DE ADMINISTRACIÓN] Registro de saldos iniciales en libro bancos.',
      entidadCreadora: ENTIDAD_CREADORA,
      unidadCreadora: UNIDAD_CREADORA,
      creador: { id: ana.id, nombres: ana.nombres, apellidoPaterno: ana.apellidoPaterno, apellidoMaterno: ana.apellidoMaterno },
      fechaRegistro: creada,
      createdAt: creada,
      updatedAt: ultima,
      itemsCuenta: [],
      detalleSaldosIniciales: {
        documentoId: id,
        entidadFinanciera: semilla.entidad,
        saldos: semilla.saldos.map((s) => saldoSemilla(datos, s.cuenta, s.fecha, s.total, true)),
      },
      sustentos: [],
      historialEstados: historial,
    };
    datos.solicitudes.push(solicitud);
    if (semilla.estado === 'APROBADO') registrarSaldos(datos, solicitud, ultima);
  }
}

// ─── Ajustes de saldo inicial (RSIN, tipo de operación 2) ──────────

interface SemillaAjuste {
  creada: string;
  estado: 'VERIFICADO' | 'APROBADO';
  /** Cuenta del saldo inicial registrado que se ajusta. */
  cuenta: string;
  fecha: string;
  naturaleza: NaturalezaAjuste;
  total: number;
  sustento: string;
}

const SEMILLAS_AJUSTE: SemillaAjuste[] = [
  { creada: '2026-03-17', estado: 'APROBADO', cuenta: CUENTA_SOLES, fecha: '2026-03-16', naturaleza: 'Crédito', total: 5000, sustento: 'Autorización de ajuste 001-2026.pdf' },
  { creada: '2026-05-06', estado: 'APROBADO', cuenta: CUENTA_SOLES, fecha: '2026-05-05', naturaleza: 'Débito', total: 150000, sustento: 'Autorización de ajuste 002-2026.pdf' },
  { creada: '2026-10-20', estado: 'APROBADO', cuenta: CUENTA_SOLES, fecha: '2026-10-19', naturaleza: 'Crédito', total: 20000, sustento: 'Autorización de ajuste 003-2026.pdf' },
];

/** Ajustes sobre saldos ya registrados: cada uno ajusta una sola cuenta bancaria; el saldo original no cambia. */
function crearAjustesSaldo(datos: DatosTaller): void {
  const ana = USUARIOS_DEMO[0];
  const luis = USUARIOS_DEMO[1];
  for (const semilla of SEMILLAS_AJUSTE) {
    const original = datos.registrosSaldos.find((r) => r.cuentaBancaria === semilla.cuenta && !r.ajuste);
    if (!original) continue;
    const id = nuevoId(datos, 'sol');
    const creada = enFecha(semilla.creada, 9);
    const historial: HistorialItem[] = [
      filaHistorial(datos, null, 'NUEVO', creada, ana, ROL_CREADOR),
      filaHistorial(datos, 'NUEVO', 'ELABORADO', creada, ana, ROL_CREADOR),
      filaHistorial(datos, 'ELABORADO', 'VERIFICADO', enFecha(semilla.creada, 10, 1), ana, ROL_CREADOR),
    ];
    if (semilla.estado === 'APROBADO') historial.push(filaHistorial(datos, 'VERIFICADO', 'APROBADO', enFecha(semilla.creada, 11, 2), luis, ROL_APROBADOR));
    const ultima = historial[historial.length - 1].createdAt;
    const saldo: SaldoInicial = {
      ...saldoSemilla(datos, semilla.cuenta, semilla.fecha, semilla.total),
      sustento: semilla.sustento,
      ajuste: {
        naturaleza: semilla.naturaleza,
        secuenciaReferencia: original.secuencia ?? '',
        saldoInicial: redondear(original.importeCuenta),
        libretasIniciales: original.libretas.map((l) => ({ ...l })),
      },
    };
    const solicitud: SolicitudResponse = {
      id,
      numero: numeroDocumento(datos, CODIGO_SALDOS, new Date(creada)),
      catDocumento: TIPO_SALDOS,
      tipoAccion: 'creacion',
      estado: semilla.estado,
      asuntoMotivo: `[OFICINA GENERAL DE ADMINISTRACIÓN] Ajuste de saldo inicial (${semilla.naturaleza.toLowerCase()}) autorizado.`,
      entidadCreadora: ENTIDAD_CREADORA,
      unidadCreadora: UNIDAD_CREADORA,
      creador: { id: ana.id, nombres: ana.nombres, apellidoPaterno: ana.apellidoPaterno, apellidoMaterno: ana.apellidoMaterno },
      fechaRegistro: creada,
      createdAt: creada,
      updatedAt: ultima,
      itemsCuenta: [],
      detalleSaldosIniciales: { documentoId: id, entidadFinanciera: original.entidadFinanciera, saldos: [saldo] },
      sustentos: [],
      historialEstados: historial,
    };
    datos.solicitudes.push(solicitud);
    if (semilla.estado === 'APROBADO') registrarSaldos(datos, solicitud, ultima);
  }
}

// ─── Documentos de autorización (RAUT) ─────────────────────────────

interface SemillaAutorizacion {
  creada: string;
  /** Grabado (ELABORADO) o autorizado: elaborado y aprobado por el creador autorizador, verificado por el sistema. */
  estado: 'ELABORADO' | 'APROBADO';
  tipoAccion: TipoAccionAutorizacion;
  /** En una creación, la autorización; en una modificación, el procedimiento y la cuenta del registro y la vigencia nueva. */
  datos: Omit<AutorizacionDatos, 'registroId' | 'tipoModificacion'>;
  justificacion: string;
}

/**
 * Cinco autorizaciones, sin superponerse (responsable, procedimiento y cuenta): en soles, una vigente y otra creada y
 * luego desactivada; en dólares, una vigente (para registrar el saldo inicial en clase) y otra grabada.
 */
const SEMILLAS_AUTORIZACION: SemillaAutorizacion[] = [
  { creada: '2026-02-05', estado: 'APROBADO', tipoAccion: 'creacion', justificacion: 'Autorización para registrar los saldos iniciales de la cuenta MEF - DGTP - CUT.',
    datos: { procedimiento: 'saldos-iniciales', responsable: 'RU15846', cuentaBancaria: CUENTA_SOLES, estado: 'Activo', fechaDesde: '2026-02-05', fechaHasta: '2026-12-31' } },
  { creada: '2026-04-20', estado: 'APROBADO', tipoAccion: 'creacion', justificacion: 'Autorización para registrar los saldos iniciales de la cuenta MEF - DGTP - CUT.',
    datos: { procedimiento: 'saldos-iniciales', responsable: 'RU38192', cuentaBancaria: CUENTA_SOLES, estado: 'Activo', fechaDesde: '2026-04-20', fechaHasta: '2026-09-30' } },
  { creada: '2026-08-18', estado: 'APROBADO', tipoAccion: 'modificacion', justificacion: 'Se desactiva la autorización: la cuenta pasó a otra unidad ejecutora.',
    datos: { procedimiento: 'saldos-iniciales', responsable: 'RU38192', cuentaBancaria: CUENTA_SOLES, estado: 'Inactivo', fechaDesde: '2026-04-20', fechaHasta: '2026-09-30' } },
  { creada: '2026-11-02', estado: 'APROBADO', tipoAccion: 'creacion', justificacion: 'Autorización para registrar los saldos iniciales de la cuenta en dólares MEF - DGTP.',
    datos: { procedimiento: 'saldos-iniciales', responsable: 'RU10538', cuentaBancaria: CUENTA_DOLARES, estado: 'Activo', fechaDesde: '2026-11-02', fechaHasta: '2026-12-31' } },
  { creada: '2026-11-20', estado: 'ELABORADO', tipoAccion: 'creacion', justificacion: 'Autorización para registrar los saldos iniciales de la cuenta en dólares MEF - DGTP en 2027.',
    datos: { procedimiento: 'saldos-iniciales', responsable: 'RU21568', cuentaBancaria: CUENTA_DOLARES, estado: 'Activo', fechaDesde: '2027-01-01', fechaHasta: '2027-03-31' } },
];

function crearAutorizaciones(datos: DatosTaller): void {
  const rosa = USUARIOS_DEMO.find((u) => u.id === 'usr-rosa') ?? USUARIOS_DEMO[0];
  for (const semilla of SEMILLAS_AUTORIZACION) {
    const id = nuevoId(datos, 'sol');
    const creada = enFecha(semilla.creada, 9);
    const historial: HistorialItem[] = [
      filaHistorial(datos, null, 'NUEVO', creada, rosa, ROL_CREADOR),
      filaHistorial(datos, 'NUEVO', 'ELABORADO', enFecha(semilla.creada, 10), rosa, ROL_CREADOR),
    ];
    if (semilla.estado === 'APROBADO') {
      historial.push(filaHistorial(datos, 'ELABORADO', 'VERIFICADO', enFecha(semilla.creada, 10), USUARIO_SISTEMA, ROL_SISTEMA));
      historial.push(filaHistorial(datos, 'VERIFICADO', 'APROBADO', enFecha(semilla.creada, 10), rosa, ROL_CREADOR));
    }
    const ultima = historial[historial.length - 1].createdAt;
    // La modificación apunta a la autorización registrada del mismo procedimiento, cuenta y responsable.
    const registro = semilla.tipoAccion === 'modificacion'
      ? datos.registrosAutorizacion.find((r) => r.procedimiento === semilla.datos.procedimiento && r.cuentaBancaria === semilla.datos.cuentaBancaria && r.responsable === semilla.datos.responsable)
      : undefined;
    const solicitud: SolicitudResponse = {
      id,
      numero: numeroDocumento(datos, CODIGO_AUTORIZACION, new Date(creada)),
      catDocumento: TIPO_AUTORIZACION,
      tipoAccion: semilla.tipoAccion,
      estado: semilla.estado,
      // La modificación lleva la justificación de la creación.
      asuntoMotivo: `[OFICINA GENERAL DE ADMINISTRACIÓN] ${registro?.motivo || semilla.justificacion}`,
      entidadCreadora: ENTIDAD_CREADORA,
      unidadCreadora: UNIDAD_CREADORA,
      creador: { id: rosa.id, nombres: rosa.nombres, apellidoPaterno: rosa.apellidoPaterno, apellidoMaterno: rosa.apellidoMaterno },
      fechaRegistro: creada,
      createdAt: creada,
      updatedAt: ultima,
      itemsCuenta: [],
      detalleAutorizacion: {
        documentoId: id,
        ...semilla.datos,
        responsable: registro?.responsable ?? semilla.datos.responsable,
        registroId: registro?.id ?? null,
        tipoModificacion: semilla.tipoAccion === 'modificacion' ? 'vigencia' : null,
      },
      sustentos: [],
      historialEstados: historial,
    };
    datos.solicitudes.push(solicitud);
    if (semilla.estado === 'APROBADO') registrarAutorizacion(datos, solicitud, ultima);
  }
  // Demo: los registros de ejemplo quedan inactivos, sin alertas de ajuste al empezar. La autorización que se crea en
  // la clase es la única activa (y la que se puede modificar).
  for (const r of datos.registrosAutorizacion) r.estado = 'Inactivo';
}

// ─── Registro automático de saldos de apertura (RASA) ──────────────

const SISTEMA = USUARIO_SISTEMA;

interface SemillaApertura {
  /** Día del registro (yyyy-mm-dd), a las 00:00:00. */
  dia: string;
  estado: 'REGISTRADO' | 'PROCESADO' | 'RECHAZADO';
  entidad: string;
  saldos: { cuenta: string; total: number }[];
  /** RN-2004 / RN-2012: motivo del rechazo (campo Comentario). */
  comentario?: string;
}

const SEMILLAS_APERTURA: SemillaApertura[] = [
  { dia: '2026-01-01', estado: 'PROCESADO', entidad: '0001', saldos: [{ cuenta: CUENTA_SOLES, total: 1250000 }] },
  { dia: '2026-10-27', estado: 'REGISTRADO', entidad: '0001', saldos: [{ cuenta: CUENTA_SOLES, total: 420000 }] },
  // Rechazado: la cuenta en dólares no tiene saldo de cierre; sin secuencia ni registro consolidado.
  { dia: '2026-01-01', estado: 'RECHAZADO', entidad: '0001', saldos: [{ cuenta: CUENTA_DOLARES, total: 20000 }],
    comentario: `Cuenta bancaria ${CUENTA_DOLARES}: no se pudo recuperar el saldo de cierre de Registro de Operaciones Bancarias en Libro Bancos (fuente no disponible) tras 3 intentos. Incidencia: 01/01/2026 00:00:02.` },
];

function crearSaldosApertura(datos: DatosTaller): void {
  for (const semilla of SEMILLAS_APERTURA) {
    const id = nuevoId(datos, 'sol');
    const registrado = new Date(`${semilla.dia}T00:00:00`).toISOString();
    const procesado = new Date(`${semilla.dia}T00:00:02`).toISOString();
    const historial: HistorialItem[] = [filaHistorial(datos, null, 'REGISTRADO', registrado, SISTEMA, ROL_SISTEMA)];
    if (semilla.estado !== 'REGISTRADO') historial.push(filaHistorial(datos, 'REGISTRADO', semilla.estado, procesado, SISTEMA, ROL_SISTEMA, semilla.comentario ?? null));
    const ultima = historial[historial.length - 1].createdAt;
    const solicitud: SolicitudResponse = {
      id,
      numero: numeroDocumento(datos, CODIGO_AUTOMATICO, new Date(registrado)),
      catDocumento: TIPO_AUTOMATICO,
      tipoAccion: 'creacion',
      estado: semilla.estado,
      asuntoMotivo: 'Registro automático de saldos de apertura.',
      entidadCreadora: ENTIDAD_CREADORA,
      unidadCreadora: UNIDAD_CREADORA,
      creador: { id: SISTEMA.id, nombres: SISTEMA.nombres, apellidoPaterno: '', apellidoMaterno: '' },
      fechaRegistro: registrado,
      createdAt: registrado,
      updatedAt: ultima,
      itemsCuenta: [],
      detalleSaldosIniciales: {
        documentoId: id,
        entidadFinanciera: semilla.entidad,
        saldos: semilla.saldos.map((s) => saldoSemilla(datos, s.cuenta, semilla.dia, s.total)),
      },
      sustentos: [],
      historialEstados: historial,
    };
    datos.solicitudes.push(solicitud);
    if (semilla.estado === 'PROCESADO') registrarSaldos(datos, solicitud, ultima);
  }
}

// ─── Traslados entre cuentas de registros (RTCR) ───────────────────

/**
 * Cuentas de registro de una cuenta bancaria con su saldo disponible: lo que dejaron los saldos iniciales activos
 * (los ajustes con su signo) más lo que movieron los traslados y las asignaciones aprobados (el crédito suma y el débito resta).
 */
export function libretasConSaldo(datos: DatosTaller, cuentaBancaria: string): LibretaSaldo[] {
  const saldo = new Map<string, number>();
  const sumarA = (id: string, importe: number) => saldo.set(id, (saldo.get(id) ?? 0) + importe);
  for (const r of datos.registrosSaldos) {
    if (r.estado !== 'Activo' || r.cuentaBancaria !== cuentaBancaria) continue;
    for (const l of r.libretas) sumarA(l.idCorrelativo, importeFirmado(l));
  }
  for (const t of datos.registrosTraslado) {
    if (t.estado !== 'Activo' || t.cuentaBancaria !== cuentaBancaria) continue;
    for (const m of t.movimientos) sumarA(m.idCorrelativo, m.naturaleza === 'Débito' ? -m.importe : m.importe);
  }
  for (const a of datos.registrosAsignacion ?? []) {
    if (a.estado !== 'Activo' || a.cuentaBancaria !== cuentaBancaria) continue;
    for (const m of a.movimientos) sumarA(m.idCorrelativo, m.naturaleza === 'Débito' ? -m.importe : m.importe);
  }
  return cuentasRegistroDe(cuentaBancaria).map((c) => ({
    idCorrelativo: c.idCorrelativo,
    numero: c.numero,
    descripcion: c.descripcion,
    saldoDisponible: redondear(saldo.get(c.idCorrelativo) ?? 0),
  }));
}

/**
 * Saldo de cada cuenta de registro que mueve un traslado justo antes de él: los saldos iniciales activos más los
 * traslados y asignaciones activos registrados antes (por fecha y, a igual fecha, por secuencia). El traslado mismo no
 * cuenta, esté activo o no.
 */
/** Saldo de cada cuenta de un registro (traslado o asignación) justo antes de él. */
export function saldosAntesDeTraslado(
  datos: DatosTaller,
  registro: Pick<TrasladoRegistro, 'id' | 'movimientos' | 'cuentaBancaria' | 'fechaRegistro' | 'secuencia'>,
): { idCorrelativo: string; saldoAntes: number }[] {
  const ids = new Set(registro.movimientos.map((m) => m.idCorrelativo));
  const saldo = new Map<string, number>();
  const sumarA = (id: string, importe: number) => { if (ids.has(id)) saldo.set(id, (saldo.get(id) ?? 0) + importe); };
  const firmado = (m: MovimientoTraslado) => (m.naturaleza === 'Débito' ? -m.importe : m.importe);
  for (const r of datos.registrosSaldos) {
    if (r.estado !== 'Activo' || r.cuentaBancaria !== registro.cuentaBancaria) continue;
    for (const l of r.libretas) sumarA(l.idCorrelativo, importeFirmado(l));
  }
  const antes = (fecha: string) => fecha < registro.fechaRegistro;
  for (const t of datos.registrosTraslado) {
    if (t.id === registro.id || t.estado !== 'Activo' || t.cuentaBancaria !== registro.cuentaBancaria) continue;
    if (antes(t.fechaRegistro) || (t.fechaRegistro === registro.fechaRegistro && t.secuencia < registro.secuencia)) t.movimientos.forEach((m) => sumarA(m.idCorrelativo, firmado(m)));
  }
  for (const a of datos.registrosAsignacion ?? []) {
    if (a.id === registro.id || a.estado !== 'Activo' || a.cuentaBancaria !== registro.cuentaBancaria || !antes(a.fechaRegistro)) continue;
    a.movimientos.forEach((m) => sumarA(m.idCorrelativo, firmado(m)));
  }
  return [...ids].map((id) => ({ idCorrelativo: id, saldoAntes: redondear(saldo.get(id) ?? 0) }));
}

/** Al procesarse un RTCR: el traslado pasa a los registros con su secuencia y mueve el saldo de las libretas. */
export function registrarTraslado(datos: DatosTaller, s: SolicitudResponse, fecha: string): void {
  const d = s.detalleTraslado;
  if (!d || datos.registrosTraslado.some((r) => r.documentoId === s.id)) return;
  datos.secuenciaTraslado += 1;
  datos.registrosTraslado.push({
    id: nuevoId(datos, 'tr'),
    secuencia: String(datos.secuenciaTraslado).padStart(6, '0'),
    estado: 'Activo',
    cuentaBancaria: d.cuentaBancaria,
    movimientos: d.movimientos,
    moneda: cuentaPorNumero(d.cuentaBancaria)?.moneda ?? 'PEN',
    modalidad: modalidad(d.movimientos) ?? '1 a 1',
    tipoMovimiento: d.tipoMovimiento ?? 'traslado',
    forma: d.forma ?? tipoTrasladoDe(d) ?? 'origen',
    periodo: d.periodo,
    total: sumar(d.movimientos, 'Débito'),
    entidadSiglas: s.entidadCreadora?.siglas ?? '',
    documentoId: s.id,
    numeroDocumento: s.numero ?? '',
    fechaTraslado: s.historialEstados?.find((h) => h.estadoNuevo === 'ELABORADO')?.createdAt,
    fechaRegistro: fecha,
    procesamiento: 'Pendiente',
    procesamientoEn: fecha,
    procesamientoAutomatico: true,
    // Sección J: una única solicitud al Motor, con lo reservado por cada origen.
    solicitudProcesamiento: {
      identificador: `SOL-TRL-${String(datos.secuenciaTraslado).padStart(6, '0')}`,
      numeroDocumento: null,
      fechaEnvio: fecha,
      fechaProcesamiento: null,
      codigoError: null,
      descripcionError: null,
      reservado: d.movimientos.filter((m) => m.naturaleza === 'Débito').map((m) => ({ idCorrelativo: m.idCorrelativo, importe: m.importe })),
      pendienteLiberacion: 0,
    },
  });
}

/** Completa los datos de la solicitud según el estado que asignó el Motor (Registrado, Procesado o Rechazado). */
export function anotarRespuestaMotor(r: TrasladoRegistro, fecha: string): void {
  const sp = r.solicitudProcesamiento;
  if (!sp) return;
  if (r.procesamiento !== 'Pendiente' && !sp.numeroDocumento) sp.numeroDocumento = `MA-${r.secuencia}-${r.fechaRegistro.slice(0, 4)}`;
  if (r.procesamiento === 'Procesado' || r.procesamiento === 'Rechazado') sp.fechaProcesamiento = fecha;
  if (r.procesamiento === 'Rechazado') {
    sp.codigoError = 'MA-ERR-021';
    sp.descripcionError = 'El Motor Automático no culminó el registro en las Libretas de Cuentas de Registro.';
  }
}

/** Segundos que el demo espera en cada estado en curso antes de avanzar (simulación del Motor; no es una regla). */
// Espera corta (2026-12-18): unos 5 s en total entre Pendiente, Registrado y Procesado.
export const SEGUNDOS_PROCESAMIENTO = { Pendiente: 2, Registrado: 3 } as const;

/**
 * Simula al Motor Automático: los traslados recién aprobados pasan de Pendiente a Registrado y luego a Procesado según
 * el tiempo transcurrido. Devuelve los registros que llegaron a Procesado (para notificar).
 */
export function avanzarProcesamientoTraslados(datos: DatosTaller, ahora = new Date()): TrasladoRegistro[] {
  const procesados: TrasladoRegistro[] = [];
  for (const r of datos.registrosTraslado) {
    if (!r.procesamientoAutomatico) continue;
    let cambio = true;
    while (cambio) {
      cambio = false;
      const espera = r.procesamiento === 'Pendiente' || r.procesamiento === 'Registrado' ? SEGUNDOS_PROCESAMIENTO[r.procesamiento] : null;
      if (espera === null) break;
      const desde = new Date(r.procesamientoEn).getTime();
      if (ahora.getTime() - desde < espera * 1000) break;
      r.procesamiento = r.procesamiento === 'Pendiente' ? 'Registrado' : 'Procesado';
      r.procesamientoEn = new Date(desde + espera * 1000).toISOString();
      anotarRespuestaMotor(r, r.procesamientoEn);
      cambio = true;
      if (r.procesamiento === 'Procesado') procesados.push(r);
    }
  }
  return procesados;
}

/** Avisa al Creador el resultado final del Motor (Procesado o Rechazado); el aprobador ya terminó su tarea (2026-12-18). */
export function notificarProcesamientoTraslado(datos: DatosTaller, r: TrasladoRegistro, creadorId: string | undefined, fecha: string): void {
  const procesado = r.procesamiento === 'Procesado';
  const base = {
    tipo: procesado ? 'TRASLADO_PROCESADO' : 'TRASLADO_RECHAZADO',
    titulo: procesado ? 'Traslado procesado' : 'Traslado rechazado',
    mensaje: procesado
      ? `El Documento de Traslado N° ${r.numeroDocumento} fue procesado y registrado en las Libretas de Cuentas de Registro.`
      : `El Documento de Traslado N° ${r.numeroDocumento} fue rechazado. Motivo: ${MOTIVO_PROCESAMIENTO_NO_CULMINADO}.`,
    leida: false,
    leidaEn: null,
    createdAt: fecha,
    documento: { id: r.documentoId, numero: r.numeroDocumento, catDocumento: TIPO_DOCUMENTO },
  };
  datos.notificaciones.push({ id: nuevoId(datos, 'not'), ...base, paraUsuarioId: creadorId });
}

/** Resultado del procesamiento de la asignación, solo para su Creador (DGTP o Entidad / UE) (2026-12-18). */
function notificarProcesamientoAsignacion(datos: DatosTaller, r: AsignacionRegistro): void {
  const procesado = r.procesamiento === 'Procesado';
  const creadorId = datos.solicitudes.find((s) => s.id === r.documentoId)?.creador?.id;
  datos.notificaciones.push({
    id: nuevoId(datos, 'not'),
    tipo: procesado ? 'ASIGNACION_PROCESADA' : 'ASIGNACION_RECHAZADA',
    titulo: procesado ? 'Asignación procesada' : 'Asignación rechazada',
    mensaje: procesado
      ? `La Asignación Financiera N° ${r.numeroDocumento} fue procesada.`
      : `La Asignación Financiera N° ${r.numeroDocumento} fue rechazada por el Motor Automático.`,
    leida: false,
    leidaEn: null,
    createdAt: r.procesamientoEn ?? new Date().toISOString(),
    documento: { id: r.documentoId, numero: r.numeroDocumento, catDocumento: TIPO_ASIGNACION },
    paraUsuarioId: creadorId,
  });
}

interface SemillaTraslado {
  creada: string;
  estado: 'ELABORADO' | 'VERIFICADO' | 'OBSERVADO' | 'RECHAZADO' | 'APROBADO';
  cuenta: string;
  /** Movimiento interno; si falta, es un traslado (TRL001). */
  tipo?: 'traslado' | 'devolucion';
  /** [idCorrelativo, naturaleza, importe] */
  movimientos: [string, 'Débito' | 'Crédito', number][];
  justificacion: string;
  comentario?: string;
  /** Solo aprobados: estado de procesamiento fijo de la semilla. */
  procesamiento?: 'Pendiente' | 'Registrado' | 'Procesado' | 'Rechazado';
}

/** Motivo con que el documento pasa a Rechazado cuando el Motor no culmina el procesamiento. */
export const MOTIVO_PROCESAMIENTO_NO_CULMINADO = 'Procesamiento no culminado';

/** Todos los traslados y asignaciones van sobre la cuenta en soles: es la única con saldo inicial aprobado. */
const CUT = CUENTA_SOLES;
const RO = CUENTA_SOLES;

const SEMILLAS_TRASLADO: SemillaTraslado[] = [
  // Solo cuentas con ID correlativo del 1 al 81 (poblado de beneficiarios, 2026-12-21). Los importes quedan por debajo
  // del saldo inicial de cada cuenta (20 000 o más) para que los saldos cuadren.
  { creada: '2026-02-16', estado: 'APROBADO', cuenta: CUT, justificacion: 'Trasladar lo recaudado en enero.', procesamiento: 'Procesado',
    movimientos: [['0000000021', 'Débito', 12000], ['0000000022', 'Crédito', 12000]] },
  { creada: '2026-03-03', estado: 'APROBADO', cuenta: CUT, justificacion: 'Trasladar lo recaudado en febrero.', procesamiento: 'Procesado',
    movimientos: [['0000000023', 'Débito', 11000], ['0000000022', 'Crédito', 11000]] },
  { creada: '2026-03-20', estado: 'APROBADO', cuenta: CUT, justificacion: 'Devolver un exceso trasladado.', procesamiento: 'Procesado',
    movimientos: [['0000000022', 'Débito', 3000], ['0000000024', 'Crédito', 3000]] },
  // Abr 2026, procesados: un traslado 1 a varias y uno varias a 1, para la Consulta de Documentos de Traslado.
  { creada: '2026-04-15', estado: 'APROBADO', cuenta: CUT, justificacion: 'Repartir recursos entre cinco cuentas de registro.', procesamiento: 'Procesado',
    movimientos: [['0000000022', 'Débito', 15000], ['0000000025', 'Crédito', 3000], ['0000000026', 'Crédito', 3000],
      ['0000000027', 'Crédito', 3000], ['0000000028', 'Crédito', 3000], ['0000000029', 'Crédito', 3000]] },
  { creada: '2026-04-28', estado: 'APROBADO', cuenta: CUT, justificacion: 'Consolidar lo recaudado por tres cuentas de registro.', procesamiento: 'Procesado',
    movimientos: [['0000000030', 'Débito', 4000], ['0000000024', 'Débito', 2500], ['0000000031', 'Débito', 3500], ['0000000022', 'Crédito', 10000]] },
  { creada: '2026-09-14', estado: 'APROBADO', cuenta: CUT, justificacion: 'Consolidar lo recaudado por dos cuentas de registro.',
    procesamiento: 'Procesado',
    movimientos: [['0000000031', 'Débito', 10000], ['0000000030', 'Débito', 5000], ['0000000032', 'Crédito', 15000]] },
  { creada: '2026-09-22', estado: 'APROBADO', cuenta: RO, justificacion: 'Distribuir recursos entre dos cuentas de registro.',
    procesamiento: 'Procesado',
    movimientos: [['0000000024', 'Débito', 1000], ['0000000033', 'Crédito', 600], ['0000000022', 'Crédito', 400]] },
  { creada: '2026-11-10', estado: 'APROBADO', cuenta: CUT, justificacion: 'Trasladar recursos entre dos cuentas de registro.', procesamiento: 'Procesado',
    movimientos: [['0000000030', 'Débito', 500], ['0000000032', 'Crédito', 500]] },
  { creada: '2026-11-12', estado: 'APROBADO', cuenta: CUT, justificacion: 'Trasladar recursos entre dos cuentas de registro.', procesamiento: 'Rechazado',
    movimientos: [['0000000031', 'Débito', 700], ['0000000032', 'Crédito', 700]] },
  { creada: '2026-10-06', estado: 'RECHAZADO', cuenta: CUT, justificacion: 'Trasladar parte del saldo a otra cuenta de registro.',
    movimientos: [['0000000033', 'Débito', 3000], ['0000000034', 'Crédito', 3000]], comentario: '[Información incorrecta] La cuenta de destino no corresponde al recurso.' },
  { creada: '2026-10-20', estado: 'OBSERVADO', cuenta: RO, justificacion: 'Reasignar recursos a otra cuenta de registro.',
    movimientos: [['0000000035', 'Débito', 300], ['0000000036', 'Crédito', 300]], comentario: 'Indique en la justificación el recurso de destino.' },
  { creada: '2026-10-28', estado: 'VERIFICADO', cuenta: CUT, justificacion: 'Trasladar recursos entre dos cuentas de registro.',
    movimientos: [['0000000037', 'Débito', 8000], ['0000000033', 'Crédito', 8000]] },
  { creada: '2026-11-03', estado: 'ELABORADO', cuenta: CUT, justificacion: 'Repartir el saldo de una cuenta de registro entre otras dos.',
    movimientos: [['0000000034', 'Débito', 2000], ['0000000031', 'Crédito', 1200], ['0000000030', 'Crédito', 800]] },
  // Más días y meses para el reporte consolidado de traslados, opción 03 (2026-12-27).
  { creada: '2026-02-24', estado: 'APROBADO', cuenta: CUT, justificacion: 'Trasladar parte de lo recibido a otra cuenta de registro.', procesamiento: 'Procesado',
    movimientos: [['0000000022', 'Débito', 4000], ['0000000024', 'Crédito', 4000]] },
  { creada: '2026-03-27', estado: 'APROBADO', cuenta: CUT, justificacion: 'Consolidar recursos de dos cuentas de registro.', procesamiento: 'Procesado',
    movimientos: [['0000000024', 'Débito', 2000], ['0000000025', 'Débito', 1500], ['0000000023', 'Crédito', 3500]] },
  { creada: '2026-04-22', estado: 'APROBADO', cuenta: CUT, justificacion: 'Trasladar recursos entre dos cuentas de registro.', procesamiento: 'Procesado',
    movimientos: [['0000000026', 'Débito', 1000], ['0000000022', 'Crédito', 1000]] },
  { creada: '2026-09-28', estado: 'APROBADO', cuenta: CUT, justificacion: 'Distribuir recursos entre dos cuentas de registro.', procesamiento: 'Procesado',
    movimientos: [['0000000032', 'Débito', 4000], ['0000000021', 'Crédito', 2500], ['0000000023', 'Crédito', 1500]] },
  { creada: '2026-11-17', estado: 'APROBADO', cuenta: CUT, justificacion: 'Trasladar recursos entre dos cuentas de registro.', procesamiento: 'Procesado',
    movimientos: [['0000000032', 'Débito', 2000], ['0000000022', 'Crédito', 2000]] },
  { creada: '2026-11-24', estado: 'APROBADO', cuenta: CUT, justificacion: 'Trasladar parte de lo recibido a otra cuenta de registro.', procesamiento: 'Procesado',
    movimientos: [['0000000022', 'Débito', 1200], ['0000000030', 'Crédito', 1200]] },
  // Devoluciones (TRL002): cada una revierte, en todo o en parte, un traslado anterior.
  { creada: '2026-04-08', estado: 'APROBADO', cuenta: CUT, tipo: 'devolucion', justificacion: 'Devolver parte del traslado del 24/02/2026.', procesamiento: 'Procesado',
    movimientos: [['0000000024', 'Débito', 1000], ['0000000022', 'Crédito', 1000]] },
  { creada: '2026-10-14', estado: 'APROBADO', cuenta: CUT, tipo: 'devolucion', justificacion: 'Devolver parte del traslado del 28/09/2026.', procesamiento: 'Procesado',
    movimientos: [['0000000021', 'Débito', 500], ['0000000023', 'Débito', 500], ['0000000032', 'Crédito', 1000]] },
  { creada: '2026-12-02', estado: 'APROBADO', cuenta: CUT, tipo: 'devolucion', justificacion: 'Devolver el total del traslado del 17/11/2026.', procesamiento: 'Procesado',
    movimientos: [['0000000022', 'Débito', 2000], ['0000000032', 'Crédito', 2000]] },
  { creada: '2026-12-10', estado: 'APROBADO', cuenta: CUT, tipo: 'devolucion', justificacion: 'Devolver parte del traslado del 24/11/2026.', procesamiento: 'Procesado',
    movimientos: [['0000000030', 'Débito', 400], ['0000000022', 'Crédito', 400]] },
];

function crearTraslados(datos: DatosTaller): void {
  const ana = USUARIOS_DEMO[0];
  const luis = USUARIOS_DEMO[1];
  for (const semilla of SEMILLAS_TRASLADO) {
    const id = nuevoId(datos, 'sol');
    const creada = enFecha(semilla.creada, 9);
    const historial: HistorialItem[] = [
      filaHistorial(datos, null, 'NUEVO', creada, ana, ROL_CREADOR),
      filaHistorial(datos, 'NUEVO', 'ELABORADO', creada, ana, ROL_CREADOR),
    ];
    if (semilla.estado !== 'ELABORADO') historial.push(filaHistorial(datos, 'ELABORADO', 'VERIFICADO', enFecha(semilla.creada, 10, 1), ana, ROL_CREADOR));
    if (semilla.estado === 'OBSERVADO' || semilla.estado === 'RECHAZADO') {
      historial.push(filaHistorial(datos, 'VERIFICADO', semilla.estado, enFecha(semilla.creada, 11, 2), luis, ROL_APROBADOR, semilla.comentario ?? null));
    }
    // Flujo manual: termina en APROBADO (PROCESADO es solo de los documentos automáticos).
    if (semilla.estado === 'APROBADO') {
      historial.push(filaHistorial(datos, 'VERIFICADO', 'APROBADO', enFecha(semilla.creada, 11, 2), luis, ROL_APROBADOR));
    }
    const ultima = historial[historial.length - 1].createdAt;
    const movimientos: MovimientoTraslado[] = semilla.movimientos.map(([idCorrelativo, naturaleza, importe]) => ({ idCorrelativo, naturaleza, importe }));
    const solicitud: SolicitudResponse = {
      id,
      numero: numeroDocumento(datos, CODIGO_DOCUMENTO, new Date(creada)),
      catDocumento: TIPO_DOCUMENTO,
      tipoAccion: 'creacion',
      estado: semilla.estado,
      asuntoMotivo: `[OFICINA GENERAL DE ADMINISTRACIÓN] ${semilla.justificacion}`,
      entidadCreadora: ENTIDAD_CREADORA,
      unidadCreadora: UNIDAD_CREADORA,
      creador: { id: ana.id, nombres: ana.nombres, apellidoPaterno: ana.apellidoPaterno, apellidoMaterno: ana.apellidoMaterno },
      fechaRegistro: creada,
      createdAt: creada,
      updatedAt: ultima,
      itemsCuenta: [],
      detalleTraslado: { documentoId: id, cuentaBancaria: semilla.cuenta, movimientos, tipoMovimiento: semilla.tipo ?? 'traslado', forma: tipoTrasladoDe({ movimientos }) ?? 'origen', periodo: semilla.creada.slice(0, 7) },
      sustentos: [],
      historialEstados: historial,
    };
    if (semilla.estado === 'APROBADO') solicitud.fechaAprobacion = ultima;
    datos.solicitudes.push(solicitud);
    if (semilla.estado !== 'APROBADO') continue;
    registrarTraslado(datos, solicitud, ultima);
    const registro = datos.registrosTraslado[datos.registrosTraslado.length - 1];
    registro.procesamiento = semilla.procesamiento ?? 'Procesado';
    registro.procesamientoAutomatico = false;
    anotarRespuestaMotor(registro, enFecha(semilla.creada, 12, 3));
    // El Motor no pudo registrarlo: se libera el saldo (registro Inactivo) y el documento pasa a Rechazado.
    if (registro.procesamiento === 'Rechazado') {
      registro.estado = 'Inactivo';
      const fin = enFecha(semilla.creada, 12, 3);
      registro.procesamientoEn = fin;
      historial.push(filaHistorial(datos, 'APROBADO', 'RECHAZADO', fin, USUARIO_SISTEMA, ROL_SISTEMA, MOTIVO_PROCESAMIENTO_NO_CULMINADO));
      solicitud.estado = 'RECHAZADO';
      solicitud.updatedAt = fin;
      notificarProcesamientoTraslado(datos, registro, ana.id, fin);
    }
  }
}

// ─── Asignación financiera (RAFI) ──────────────────────────────────

/** Al aprobarse un RAFI: la asignación pasa a los registros con su secuencia y mueve el saldo de las libretas. */
export function registrarAsignacion(datos: DatosTaller, s: SolicitudResponse, fecha: string): void {
  const d = s.detalleAsignacion;
  if (!d || datos.registrosAsignacion.some((r) => r.documentoId === s.id)) return;
  datos.secuenciaAsignacion += 1;
  datos.registrosAsignacion.push({
    id: nuevoId(datos, 'af'),
    secuencia: String(datos.secuenciaAsignacion).padStart(6, '0'),
    estado: 'Activo',
    cuentaBancaria: d.cuentaBancaria,
    tipoDestino: d.tipoDestino ?? 'AF',
    periodicidad: d.periodicidad,
    movimientos: d.movimientos,
    moneda: cuentaPorNumero(d.cuentaBancaria)?.moneda ?? 'PEN',
    total: sumar(d.movimientos, 'Débito'),
    entidadSiglas: s.entidadCreadora?.siglas ?? '',
    documentoId: s.id,
    numeroDocumento: s.numero ?? '',
    fechaRegistro: fecha,
    fechaAsignacion: s.historialEstados?.find((h) => h.estadoNuevo === 'ELABORADO')?.createdAt,
    // Procesamiento simulado como en Traslado (propuesta 2026-12-18).
    procesamiento: 'Pendiente',
    procesamientoEn: fecha,
    procesamientoAutomatico: true,
    fechaProcesamiento: null,
    codigoError: null,
    descripcionError: null,
  });
}

/** Simula al Motor en las asignaciones aprobadas: Pendiente → Registrado → Procesado, con los mismos tiempos que Traslado. */
export function avanzarProcesamientoAsignaciones(datos: DatosTaller, ahora = new Date()): boolean {
  let hubo = false;
  for (const r of datos.registrosAsignacion ?? []) {
    if (!r.procesamientoAutomatico) continue;
    while (r.procesamiento === 'Pendiente' || r.procesamiento === 'Registrado') {
      const espera = SEGUNDOS_PROCESAMIENTO[r.procesamiento];
      const desde = new Date(r.procesamientoEn ?? r.fechaRegistro).getTime();
      if (ahora.getTime() - desde < espera * 1000) break;
      r.procesamiento = r.procesamiento === 'Pendiente' ? 'Registrado' : 'Procesado';
      r.procesamientoEn = new Date(desde + espera * 1000).toISOString();
      if (r.procesamiento === 'Procesado') { r.fechaProcesamiento = r.procesamientoEn; notificarProcesamientoAsignacion(datos, r); }
      hubo = true;
    }
  }
  return hubo;
}

interface SemillaAsignacion {
  /** ID del catálogo de conceptos. Sin él, el documento lo pide al verificar. */
  concepto?: string;
  creada: string;
  estado: 'ELABORADO' | 'VERIFICADO' | 'VALIDADO' | 'OBSERVADO' | 'RECHAZADO' | 'APROBADO';
  /** Formato de la entidad (PCM): lo crea Lucía y lo valida Renato (DGTP) antes del aprobador. */
  entidad?: boolean;
  cuenta: string;
  periodicidad: Periodicidad;
  origen: string;
  /** [destino, importe] */
  destinos: [string, number][];
  justificacion: string;
  comentario?: string;
}

/** Seis documentos de ejemplo: dos aprobados (mueven saldo) y uno en cada estado del flujo. */
const SEMILLAS_ASIGNACION: SemillaAsignacion[] = [
  { creada: '2026-08-04', estado: 'APROBADO', cuenta: CUT, periodicidad: { tipo: 'mensual', anio: 2026, mesAsignacion: 8 },
    origen: '0000017715', destinos: [['0000004026', 20000], ['0000017721', 15000]], concepto: '15', justificacion: 'Asignar lo recaudado en julio a las cuentas de registro 4 y 5.' },
  { creada: '2026-07-10', estado: 'APROBADO', cuenta: RO, periodicidad: { tipo: 'mensual', anio: 2026, mesAsignacion: 7 },
    origen: '0000090216', destinos: [['0000090264', 1500], ['0000090252', 1000]], concepto: '25', justificacion: 'Asignación del primer semestre del FONCOR.' },
  { creada: '2026-10-08', estado: 'RECHAZADO', cuenta: CUT, periodicidad: { tipo: 'mensual', anio: 2025, mesAsignacion: 10 },
    origen: '0000017729', destinos: [['0000000313', 40000]], concepto: '15', justificacion: 'Asignar lo recaudado en 2025 por recursos determinados.',
    comentario: '[Información incorrecta] El período no corresponde al recurso de la cuenta de origen.' },
  { creada: '2026-10-21', estado: 'OBSERVADO', cuenta: RO, periodicidad: { tipo: 'mensual', anio: 2026, mesAsignacion: 10 },
    origen: '0000004344', destinos: [['0000018204', 2000], ['0000007996', 1000]], concepto: '2', justificacion: 'Asignar lo recaudado del FONCOMUN en septiembre a dos cuentas de registro.',
    comentario: 'Detalle en el motivo el destino de los recursos asignados.' },
  { creada: '2026-11-02', estado: 'VERIFICADO', cuenta: CUT, periodicidad: { tipo: 'mensual', anio: 2026, mesAsignacion: 11 },
    origen: '0000090233', destinos: [['0000004026', 10000], ['0000017721', 5000], ['0000000313', 5000]], concepto: '15', justificacion: 'Asignar lo recaudado en octubre a tres cuentas de registro.' },
  { creada: '2026-11-12', estado: 'ELABORADO', cuenta: CUT, periodicidad: { tipo: 'mensual', anio: 2026, mesAsignacion: 11 },
    origen: '0000017729', destinos: [['0000017715', 12000]], concepto: '20', justificacion: 'Asignar lo recaudado del canon y sobrecanon petrolero en octubre.' },
  // PCM: uno verificado que espera la validación de Renato (sin origen: lo completa él, 2026-12-16) y uno validado
  // con el origen ya completado que espera al aprobador.
  { creada: '2026-11-20', estado: 'VERIFICADO', entidad: true, cuenta: CUT, periodicidad: { tipo: 'mensual', anio: 2026, mesAsignacion: 11 },
    origen: '', destinos: [['0000017721', 3000]], concepto: '15', justificacion: 'Asignar lo recaudado por la entidad en octubre a su cuenta de registro.' },
  { creada: '2026-11-24', estado: 'VALIDADO', entidad: true, cuenta: CUT, periodicidad: { tipo: 'mensual', anio: 2026, mesAsignacion: 11 },
    origen: '0000017715', destinos: [['0000004026', 2500]], concepto: '15', justificacion: 'Asignar lo recaudado por la entidad en noviembre a su cuenta de registro.' },
];

/** Entidad, unidad, creador y validador de los formatos de entidad de ejemplo (Lucía y Renato, de la DGTP). */
function contextoEntidad() {
  const lucia = USUARIOS_DEMO.find((u) => u.id === 'usr-lucia')!;
  const validador = USUARIOS_DEMO.find((u) => u.id === 'usr-renato')!;
  const p = lucia.perfiles[0];
  return {
    lucia,
    validador,
    entidadCreadora: { id: p.entidadId ?? '', codMef: p.entidadCodigo ?? '', siglas: p.entidadSiglas ?? '', nombre: p.entidad ?? '' },
    unidadCreadora: { id: p.unidadId ?? '', sigla: p.unidadSigla ?? '', nombre: p.unidad ?? '' },
  };
}

function crearAsignaciones(datos: DatosTaller): void {
  const ana = USUARIOS_DEMO[0];
  const luis = USUARIOS_DEMO[1];
  const ent = contextoEntidad();
  for (const semilla of SEMILLAS_ASIGNACION) {
    const id = nuevoId(datos, 'sol');
    const creada = enFecha(semilla.creada, 9);
    const creador = semilla.entidad ? ent.lucia : ana;
    const historial: HistorialItem[] = [
      filaHistorial(datos, null, 'NUEVO', creada, creador, ROL_CREADOR),
      filaHistorial(datos, 'NUEVO', 'ELABORADO', creada, creador, ROL_CREADOR),
    ];
    if (semilla.estado !== 'ELABORADO') historial.push(filaHistorial(datos, 'ELABORADO', 'VERIFICADO', enFecha(semilla.creada, 10, 1), creador, ROL_CREADOR));
    if (semilla.estado === 'VALIDADO') {
      historial.push(filaHistorial(datos, 'VERIFICADO', 'VALIDADO', enFecha(semilla.creada, 11, 2), ent.validador, ROL_VALIDADOR));
    } else if (semilla.estado !== 'ELABORADO' && semilla.estado !== 'VERIFICADO') {
      historial.push(filaHistorial(datos, 'VERIFICADO', semilla.estado, enFecha(semilla.creada, 11, 2), luis, ROL_APROBADOR, semilla.comentario ?? null));
    }
    const ultima = historial[historial.length - 1].createdAt;
    const asignaciones = semilla.destinos.map(([destino, importe]) => ({ origen: semilla.origen, destino, importe }));
    const solicitud: SolicitudResponse = {
      id,
      numero: semilla.entidad
        ? numeroDocumento(datos, CODIGO_ASIGNACION, new Date(creada), ent.entidadCreadora.siglas, ent.unidadCreadora.sigla)
        : numeroDocumento(datos, CODIGO_ASIGNACION, new Date(creada)),
      catDocumento: TIPO_ASIGNACION,
      tipoAccion: 'creacion',
      estado: semilla.estado,
      asuntoMotivo: `[OFICINA GENERAL DE ADMINISTRACIÓN] ${semilla.justificacion}`,
      entidadCreadora: semilla.entidad ? ent.entidadCreadora : ENTIDAD_CREADORA,
      unidadCreadora: semilla.entidad ? ent.unidadCreadora : UNIDAD_CREADORA,
      creador: { id: creador.id, nombres: creador.nombres, apellidoPaterno: creador.apellidoPaterno, apellidoMaterno: creador.apellidoMaterno },
      fechaRegistro: creada,
      createdAt: creada,
      updatedAt: ultima,
      itemsCuenta: [],
      detalleAsignacion: {
        documentoId: id,
        cuentaBancaria: semilla.cuenta,
        tipoDestino: 'AF',
        concepto: semilla.concepto ?? null,
        periodicidad: semilla.periodicidad,
        movimientos: movimientosAsignacion(semilla.origen, asignaciones),
        asignaciones,
        // PROPUESTA: clasificador de ingresos de ejemplo según el recurso de la semilla.
        clasificadoresIngreso: [/FONCOR/.test(semilla.justificacion) ? '1.4.1.4.2.1' : /FONCOMUN/.test(semilla.justificacion) ? '1.4.1.4.1.1' : '1.1.5.1.2.1'],
      },
      sustentos: [],
      historialEstados: historial,
    };
    if (semilla.estado === 'APROBADO') solicitud.fechaAprobacion = ultima;
    datos.solicitudes.push(solicitud);
    if (semilla.estado === 'APROBADO') {
      registrarAsignacion(datos, solicitud, ultima);
      // Semilla: ya procesada por el Motor.
      const r = datos.registrosAsignacion[datos.registrosAsignacion.length - 1];
      Object.assign(r, { procesamiento: 'Procesado', procesamientoAutomatico: false, fechaProcesamiento: ultima });
    }
  }
}

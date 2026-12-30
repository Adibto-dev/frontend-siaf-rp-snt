import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import type { FavoritoConsulta, NuevoFavorito } from '../core/api/favoritos-api.service';
import { Observable, of, throwError, timer } from 'rxjs';
import { delay, mergeMap } from 'rxjs/operators';

import type { CambiarPerfilResponse, LoginResponse, PerfilItem } from '../core/api/auth-api.service';
import type { SolicitudResponse } from '../core/api/solicitudes-api.service';
import { APP_CONFIG } from '../core/config/app.config';
import type { EstadoDocumento } from '../core/models/documento.model';
import { CODIGO_DOCUMENTO as CODIGO_TRASLADO, TrasladoDatos, validarTraslado } from '../modules/tesoreria/traspasos-cuentas-registros/models/traslado.model';
import { entidadOrigenSunat } from '../modules/tesoreria/asignacion-financiera/utils/clasificacion-cuentas.util';
import { AsignacionDatos, CODIGO_DOCUMENTO as CODIGO_ASIGNACION, Periodicidad, movimientosAsignacion, erroresOrigenSunat, textoPeriodo, validarAsignacion } from '../modules/tesoreria/asignacion-financiera/models/asignacion.model';
import { AutorizacionDatos, AutorizacionVigente, CODIGO_DOCUMENTO as CODIGO_AUTORIZACION, PERMISO_AUTORIZAR, PROCEDIMIENTOS, USUARIO_AJUSTE_SALDO, autorizacionSuperpuesta, cuentaDeAutorizacion, errorAmpliacion, errorVigencia, estaVigente, responsablePorUsuario } from '../modules/tesoreria/autorizaciones/models/autorizacion.model';
import { CODIGO_DOCUMENTO as CODIGO_SALDOS, SaldoInicial, SaldosInicialesDatos, calcularAjuste, calcularSaldo, cuentaPorNumero, entidadPorCodigo, erroresSaldoSuficiente, saldoOrigen, saldoVigente } from '../modules/tesoreria/saldos-iniciales/models/saldo-inicial.model';
import {
  DatosTaller,
  FavoritoMock,
  ENTIDAD_CREADORA,
  NotificacionMock,
  TIPO_DOCUMENTO,
  TIPOS_DOCUMENTO,
  UNIDAD_CREADORA,
  filaHistorial,
  libretasConSaldo,
  registrarTraslado,
  registrarAsignacion,
  TIPO_ASIGNACION,
  guardarDatos,
  leerDatos,
  nuevoId,
  numeroDocumento,
  registrarAutorizacion,
  registrarSaldos, ROL_SISTEMA, avanzarProcesamientoTraslados, avanzarProcesamientoAsignaciones, notificarProcesamientoTraslado, saldosAntesDeTraslado, USUARIO_SISTEMA, avisarAutorizacionAjuste, cuentasConSaldoInicial } from './mock-db';
import { CONTRASENA_DEMO, USUARIOS_DEMO, UsuarioDemo, buscarUsuarioPorPerfil } from './usuarios-demo';

/**
 * Backend simulado del taller.
 *
 * Responde las llamadas a `APP_CONFIG.api.baseUrl` como lo haría el backend de SIAF-RP, con los datos de `mock-db.ts`,
 * y deja pasar todo lo demás (assets). Respeta las reglas del flujo de una solicitud: quién puede hacer cada
 * transición, comentario obligatorio al observar o rechazar, sustento obligatorio para elaborar, número al elaborar y
 * registro al aprobar. Para sumar un endpoint: una entrada en `RUTAS` con su manejador.
 */

interface Sesion {
  usuario: UsuarioDemo;
  perfil: PerfilItem;
}

interface Contexto {
  req: HttpRequest<unknown>;
  params: string[];
  query: URLSearchParams;
  sesion: Sesion | null;
  datos: DatosTaller;
}

interface Respuesta {
  status: number;
  body?: unknown;
}

type Manejador = (ctx: Contexto) => Respuesta;

const LATENCIA_MS = 250;

// ─── Token (JWT sin firma: la app solo lee `exp`) ──────────────────

function base64Url(objeto: object): string {
  return btoa(JSON.stringify(objeto)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function firmarToken(usuario: UsuarioDemo, perfil: PerfilItem): string {
  const ahora = Math.floor(Date.now() / 1000);
  const payload = { sub: usuario.id, perfilId: perfil.id, sesionId: 'taller', iat: ahora, exp: ahora + 8 * 3600 };
  return `${base64Url({ alg: 'none', typ: 'JWT' })}.${base64Url(payload)}.taller`;
}

function sesionDelToken(token: string | null | undefined): Sesion | null {
  if (!token) return null;
  try {
    const segmento = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(segmento)) as { perfilId?: string };
    return payload.perfilId ? buscarUsuarioPorPerfil(payload.perfilId) : null;
  } catch {
    return null;
  }
}

// ─── Respuestas ────────────────────────────────────────────────────

const ok = (body: unknown = null, status = 200): Respuesta => ({ status, body });
const error = (status: number, message: string, extra: Record<string, unknown> = {}): Respuesta => ({ status, body: { message, ...extra } });

function nombreCompleto(u: { nombres: string; apellidoPaterno: string; apellidoMaterno: string }): string {
  return `${u.nombres} ${u.apellidoPaterno} ${u.apellidoMaterno}`;
}

function rolDe(perfil: PerfilItem): { codigo: string; nombre: string } {
  return { codigo: perfil.rolCodigo, nombre: perfil.rol };
}

/** Entidad y unidad que crean el documento: las del perfil (la DGTP o la entidad del usuario). */
function creadoraDelPerfil(p: PerfilItem): Pick<SolicitudResponse, 'entidadCreadora' | 'unidadCreadora' | 'ueCreadora'> {
  if (p.entidadId === ENTIDAD_CREADORA.id || !p.entidadId) return { entidadCreadora: ENTIDAD_CREADORA, unidadCreadora: UNIDAD_CREADORA };
  return {
    entidadCreadora: { id: p.entidadId, codMef: p.entidadCodigo ?? '', siglas: p.entidadSiglas ?? '', nombre: p.entidad ?? '' },
    unidadCreadora: { id: p.unidadId ?? '', sigla: p.unidadSigla ?? '', nombre: p.unidad ?? '' },
    ueCreadora: p.ueId && p.ue ? { id: p.ueId, nombre: p.ue } : null,
  };
}

/**
 * Todos ven todos los documentos (DGTP y entidades), pero solo la entidad que lo creó lo edita, verifica o elimina, y
 * solo la DGTP aprueba, observa o rechaza. Devuelve el error, o null si puede.
 */
function bloqueoEntidad(s: SolicitudResponse, sesion: Sesion | null, aprobar = false): Respuesta | null {
  if (!sesion) return null;
  if (aprobar) {
    return sesion.perfil.entidadId === ENTIDAD_CREADORA.id ? null : error(403, 'Solo la DGTP aprueba, observa o rechaza el documento.');
  }
  return s.entidadCreadora?.id === sesion.perfil.entidadId ? null : error(403, 'El documento es de otra entidad: solo se puede consultar.');
}

/** Validador de la DGTP (Renato): perfil con permiso de validar los formatos de Asignación financiera de entidades y UE. */
/**
 * Asignación financiera (2026-12-17): una entidad o UE solo ve los formatos que creó; no ve los de la DGTP ni los de
 * otras entidades. La DGTP ve todos.
 */
function ocultaParaEntidad(s: SolicitudResponse, sesion: Sesion | null): boolean {
  // El Validador DGTP solo ve los formatos de entidades y UE, no los que crea la DGTP (2026-12-21).
  if (esValidadorEntidad(sesion) && s.catDocumento?.codigo === CODIGO_ASIGNACION) return !requiereValidacion(s);
  if (!sesion || sesion.perfil.entidadId === ENTIDAD_CREADORA.id) return false;
  return s.catDocumento?.codigo === CODIGO_ASIGNACION && s.entidadCreadora?.id !== sesion.perfil.entidadId;
}

function esValidadorEntidad(sesion: Sesion | null): boolean {
  return !!sesion?.perfil.permisos?.includes('document.validate');
}

/** Formato de Asignación financiera creado por una entidad o UE: lo valida el validador de la DGTP antes del aprobador. */
function requiereValidacion(s: SolicitudResponse): boolean {
  return s.catDocumento?.codigo === CODIGO_ASIGNACION && !!s.entidadCreadora?.id && s.entidadCreadora.id !== ENTIDAD_CREADORA.id;
}

/** Asignación de una entidad que usa como origen sus cuentas SUNAT (UE MINCETUR, 2026-12-30): su código; vacío si no. */
function entidadSunat(s: SolicitudResponse): string {
  return entidadOrigenSunat(s.entidadCreadora?.codMef, s.detalleAsignacion?.tipoDestino);
}

/** Transiciones del validador de entidad y de la DGTP sobre un formato de entidad que requiere validación. */
const TRANSICIONES_VALIDACION: Record<'VALIDADOR' | 'APROBADOR', Partial<Record<EstadoDocumento, EstadoDocumento[]>>> = {
  VALIDADOR: { VERIFICADO: ['VALIDADO', 'OBSERVADO', 'RECHAZADO'] },
  APROBADOR: { VALIDADO: ['APROBADO', 'OBSERVADO', 'RECHAZADO'] },
};

// ─── Autenticación ─────────────────────────────────────────────────

function respuestaLogin(usuario: UsuarioDemo): LoginResponse {
  const perfilActivo = usuario.perfiles[0];
  const { nombres, apellidoPaterno, apellidoMaterno, email } = usuario;
  return {
    accessToken: firmarToken(usuario, perfilActivo),
    debeCambiarPassword: false,
    perfilActivo,
    perfilesDisponibles: usuario.perfiles,
    usuario: { nombres, apellidoPaterno, apellidoMaterno, email },
  };
}

const login: Manejador = ({ req }) => {
  const { email, password } = (req.body ?? {}) as { email?: string; password?: string };
  const correo = email?.trim().toLowerCase();
  const usuario = USUARIOS_DEMO.find((u) => u.email.toLowerCase() === correo);
  if (!usuario || password !== CONTRASENA_DEMO) return error(401, 'Usuario o contraseña incorrectos.');
  return ok(respuestaLogin(usuario));
};

const refresh: Manejador = ({ sesion }) => {
  const actual = sesion ?? sesionDelToken(sessionStorage.getItem('siaf_access_token'));
  if (!actual) return error(401, 'Sesión expirada.');
  return ok({ accessToken: firmarToken(actual.usuario, actual.perfil) });
};

const cambiarPerfil: Manejador = ({ req, sesion }) => {
  if (!sesion) return error(401, 'Sesión expirada.');
  const { perfilId } = (req.body ?? {}) as { perfilId?: string };
  const perfil = sesion.usuario.perfiles.find((p) => p.id === perfilId);
  if (!perfil) return error(404, 'El perfil no pertenece al usuario.');
  const respuesta: CambiarPerfilResponse = { accessToken: firmarToken(sesion.usuario, perfil), perfilActivo: perfil };
  return ok(respuesta);
};

const solicitarOtp: Manejador = ({ req }) => {
  const { email } = (req.body ?? {}) as { email?: string };
  return USUARIOS_DEMO.some((u) => u.email === email?.trim()) ? ok(null, 204) : error(404, 'El correo no está registrado.');
};

const verificarOtp: Manejador = ({ req }) => {
  const { email, codigo } = (req.body ?? {}) as { email?: string; codigo?: string };
  const usuario = USUARIOS_DEMO.find((u) => u.email === email?.trim());
  if (!usuario) return error(404, 'El correo no está registrado.');
  if (codigo !== '123456') return error(400, 'El código no es válido. En el taller es 123456.');
  return ok(respuestaLogin(usuario));
};

// ─── Catálogos ─────────────────────────────────────────────────────

const tiposDocumento: Manejador = () => ok([
  {
    ...TIPO_DOCUMENTO,
    modulo: 'tesoreria',
    esActivo: true,
    accionesPermitidas: [{ tipoAccion: 'creacion' }],
    proceso: { codigo: 'traslado-cuentas-registros', nombre: 'Traslado de recursos entre cuentas de registros', modulo: 'tesoreria' },
  },
  {
    ...TIPOS_DOCUMENTO[1],
    modulo: 'tesoreria',
    esActivo: true,
    accionesPermitidas: [{ tipoAccion: 'creacion' }],
    proceso: { codigo: 'saldos-iniciales', nombre: 'Registro de saldos iniciales en libro bancos y libretas', modulo: 'tesoreria' },
  },
  {
    ...TIPOS_DOCUMENTO.find((t) => t.codigo === CODIGO_AUTORIZACION)!,
    modulo: 'tesoreria',
    esActivo: true,
    accionesPermitidas: [{ tipoAccion: 'creacion' }, { tipoAccion: 'modificacion' }],
    proceso: { codigo: 'autorizaciones', nombre: 'Documentos de autorización', modulo: 'tesoreria' },
  },
  {
    ...TIPO_ASIGNACION,
    modulo: 'tesoreria',
    esActivo: true,
    accionesPermitidas: [{ tipoAccion: 'creacion' }],
    proceso: { codigo: 'asignacion-financiera', nombre: 'Asignación financiera', modulo: 'tesoreria' },
  },
]);

// ─── Notificaciones ────────────────────────────────────────────────

/** Validador de la DGTP: recibe solo los avisos dirigidos a él (los formatos por validar), no los del aprobador. */
const ID_VALIDADOR_DGTP = 'usr-renato';

function visibles(datos: DatosTaller, sesion: Sesion): NotificacionMock[] {
  const validador = esValidadorEntidad(sesion);
  return datos.notificaciones
    .filter((n) => (n.paraUsuarioId ? n.paraUsuarioId === sesion.usuario.id : !validador && n.paraRolCodigo === sesion.perfil.rolCodigo))
    .filter((n) => !n.paraEntidadId || n.paraEntidadId === sesion.perfil.entidadId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const notificaciones: Manejador = ({ datos, sesion }) => ok(sesion ? visibles(datos, sesion).slice(0, 20) : []);
const historialNotificaciones: Manejador = ({ datos, sesion }) => ok(sesion ? visibles(datos, sesion) : []);
const contadorNotificaciones: Manejador = ({ datos, sesion }) => ok({ total: sesion ? visibles(datos, sesion).filter((n) => !n.leida).length : 0 });

const marcarLeidas: Manejador = ({ datos, sesion }) => {
  if (sesion) {
    const ahora = new Date().toISOString();
    visibles(datos, sesion).forEach((n) => { n.leida = true; n.leidaEn = n.leidaEn ?? ahora; });
    guardarDatos(datos);
  }
  return ok(null, 204);
};

const marcarLeidaDocumento: Manejador = ({ datos, sesion, params }) => {
  if (sesion) {
    const ahora = new Date().toISOString();
    visibles(datos, sesion).filter((n) => n.documento?.id === params[0]).forEach((n) => { n.leida = true; n.leidaEn = n.leidaEn ?? ahora; });
    guardarDatos(datos);
  }
  return ok(null, 204);
};

function notificar(datos: DatosTaller, s: SolicitudResponse, estado: EstadoDocumento, comentario: string | null): void {
  const textos: Partial<Record<EstadoDocumento, { titulo: string; mensaje: string }>> = {
    VERIFICADO: requiereValidacion(s)
      ? { titulo: 'Formato por validar', mensaje: `El formato de Asignación Financiera N° ${s.numero} fue verificado y espera su validación.` }
      : s.catDocumento?.codigo === CODIGO_ASIGNACION
        ? { titulo: 'Asignación por aprobar', mensaje: `La Asignación Financiera N° ${s.numero} fue verificada y espera su aprobación.` }
        : { titulo: 'Solicitud por aprobar', mensaje: `La solicitud ${s.numero} fue verificada y espera su aprobación.` },
    // MSG-101
    VALIDADO: { titulo: 'Formato validado', mensaje: `El formato de Asignación Financiera N° ${s.numero} ha sido validado y espera su aprobación.` },
    // Asignación: solo el botón dice «Autorizar»; los textos hablan del estado Aprobado (2026-12-15).
    APROBADO: s.catDocumento?.codigo === CODIGO_ASIGNACION
      ? { titulo: 'Asignación aprobada', mensaje: `La Asignación Financiera N° ${s.numero} fue aprobada.` }
      : { titulo: 'Solicitud aprobada', mensaje: `La solicitud ${s.numero} fue aprobada.` },
    OBSERVADO: { titulo: 'Solicitud observada', mensaje: `La solicitud ${s.numero} fue observada: ${comentario ?? 'revise el comentario'}.` },
    RECHAZADO: { titulo: 'Solicitud rechazada', mensaje: `La solicitud ${s.numero} fue rechazada.` },
  };
  const texto = textos[estado];
  if (!texto) return;
  // RAUT no tiene aprobador: lo verificado vuelve al mismo creador autorizador.
  // Lo verificado de una entidad o UE va al validador de la DGTP; el resto de lo verificado y lo validado, al aprobador.
  const destino = estado === 'VALIDADO'
    ? { paraRolCodigo: 'APROBADOR' as const, paraEntidadId: ENTIDAD_CREADORA.id }
    : estado === 'VERIFICADO' && requiereValidacion(s)
      ? { paraUsuarioId: ID_VALIDADOR_DGTP }
      : estado === 'VERIFICADO' && s.catDocumento?.codigo !== CODIGO_AUTORIZACION
        ? { paraRolCodigo: 'APROBADOR' as const, paraEntidadId: ENTIDAD_CREADORA.id }
        : { paraUsuarioId: s.creador?.id };
  datos.notificaciones.push({
    id: nuevoId(datos, 'not'),
    tipo: `DOCUMENTO_${estado}`,
    ...texto,
    leida: false,
    leidaEn: null,
    createdAt: new Date().toISOString(),
    documento: { id: s.id, numero: s.numero, catDocumento: TIPOS_DOCUMENTO.find((t) => t.codigo === s.catDocumento?.codigo) ?? TIPO_DOCUMENTO },
    ...destino,
  });
}

// ─── Solicitudes ───────────────────────────────────────────────────

function buscarSolicitud(datos: DatosTaller, id: string): SolicitudResponse | undefined {
  return datos.solicitudes.find((s) => s.id === id);
}

function bandeja(ctx: Contexto, estados?: EstadoDocumento[]): Respuesta {
  const { datos, sesion, query } = ctx;
  if (!sesion) return error(401, 'Sesión expirada.');
  const tipos = (query.get('tipos') ?? '').split(',').filter(Boolean);
  const busqueda = (query.get('search') ?? '').trim().toLowerCase();

  // Los documentos automáticos (RASA) en REGISTRADO también se listan (en consulta), como pide CP18.
  // Todos ven los documentos de la DGTP y de las entidades; solo la entidad que lo creó lo trabaja (bloqueoEntidad).
  let lista = datos.solicitudes.filter((s) => s.estado !== 'NUEVO' && !ocultaParaEntidad(s, sesion));
  if (estados) lista = lista.filter((s) => estados.includes(s.estado));
  if (tipos.length) lista = lista.filter((s) => tipos.includes(s.catDocumento?.codigo ?? ''));
  if (busqueda) {
    // RN-1045: también por cuenta bancaria de los saldos del documento.
    lista = lista.filter((s) =>
      [s.numero, s.asuntoMotivo, s.catDocumento?.nombre, s.creador ? nombreCompleto(s.creador) : '', ...(s.detalleSaldosIniciales?.saldos.map((x) => x.cuentaBancaria) ?? [])]
        .some((valor) => (valor ?? '').toLowerCase().includes(busqueda)),
    );
  }
  lista = [...lista].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const pagina = Number(query.get('page'));
  const limite = Number(query.get('limit'));
  if (pagina && limite) {
    return ok({ data: lista.slice((pagina - 1) * limite, pagina * limite), total: lista.length, page: pagina, limit: limite });
  }
  return ok(lista);
}

const bandejaCreador: Manejador = (ctx) => bandeja(ctx);
const bandejaAprobador: Manejador = (ctx) => {
  // El validador de la DGTP ve todos los formatos (solo trabaja los Verificados de entidades y UE).
  if (esValidadorEntidad(ctx.sesion)) return bandeja(ctx);
  const respuesta = bandeja(ctx, ['VERIFICADO', 'VALIDADO', 'OBSERVADO', 'APROBADO', 'RECHAZADO', 'PROCESADO', 'REGISTRADO']);
  // La DGTP no ve los formatos de entidad que aún esperan la validación de su entidad.
  if (respuesta.status !== 200) return respuesta;
  const pendiente = (s: SolicitudResponse) => s.estado === 'VERIFICADO' && requiereValidacion(s);
  const cuerpo = respuesta.body as SolicitudResponse[] | { data: SolicitudResponse[]; total: number };
  if (Array.isArray(cuerpo)) return ok(cuerpo.filter((s) => !pendiente(s)));
  const data = cuerpo.data.filter((s) => !pendiente(s));
  return ok({ ...cuerpo, data, total: cuerpo.total - (cuerpo.data.length - data.length) });
};

const detalleSolicitud: Manejador = ({ datos, params, sesion }) => {
  const s = buscarSolicitud(datos, params[0]);
  if (s && ocultaParaEntidad(s, sesion)) return error(403, 'El documento no es de su entidad.');
  return s ? ok(s) : error(404, 'La solicitud no existe.');
};

const crearSolicitud: Manejador = ({ req, datos, sesion }) => {
  if (!sesion) return error(401, 'Sesión expirada.');
  if (sesion.perfil.rolCodigo !== 'CREADOR') return error(403, 'Solo un creador puede registrar solicitudes.');
  const dto = (req.body ?? {}) as { tipoDocumentoId?: string; tipoAccion?: string; organoLinea?: string; justificacion?: string };
  const tipo = TIPOS_DOCUMENTO.find((t) => t.id === dto.tipoDocumentoId) ?? TIPO_DOCUMENTO;
  if (tipo.codigo === CODIGO_AUTORIZACION && !puedeAutorizar(sesion)) return error(403, 'Su perfil no puede registrar autorizaciones excepcionales.');
  // Traslado y Saldos iniciales los registra solo la DGTP: una entidad solo los consulta.
  if ((tipo.codigo === CODIGO_TRASLADO || tipo.codigo === CODIGO_SALDOS) && sesion.perfil.entidadId && sesion.perfil.entidadId !== ENTIDAD_CREADORA.id) {
    return error(403, 'Solo la DGTP registra este documento: su entidad puede consultarlo.');
  }
  const ahora = new Date().toISOString();
  const id = nuevoId(datos, 'sol');
  const s: SolicitudResponse = {
    id,
    numero: null,
    catDocumento: tipo,
    tipoAccion: dto.tipoAccion ?? 'creacion',
    estado: 'NUEVO',
    asuntoMotivo: `[${dto.organoLinea ?? ''}] ${dto.justificacion ?? ''}`,
    ...creadoraDelPerfil(sesion.perfil),
    creador: { id: sesion.usuario.id, nombres: sesion.usuario.nombres, apellidoPaterno: sesion.usuario.apellidoPaterno, apellidoMaterno: sesion.usuario.apellidoMaterno },
    fechaRegistro: ahora,
    createdAt: ahora,
    updatedAt: ahora,
    itemsCuenta: [],
    detalleTraslado: null,
    detalleAsignacion: null,
    sustentos: [],
    historialEstados: [filaHistorial(datos, null, 'NUEVO', ahora, sesion.usuario, rolDe(sesion.perfil))],
  };
  datos.solicitudes.push(s);
  guardarDatos(datos);
  return ok(s, 201);
};

const actualizarSolicitud: Manejador = ({ req, datos, params, sesion }) => {
  const s = buscarSolicitud(datos, params[0]);
  if (!s) return error(404, 'La solicitud no existe.');
  if (sesion?.perfil.rolCodigo !== 'CREADOR') return error(403, 'Solo el creador puede editar la solicitud.');
  const bloqueo = bloqueoEntidad(s, sesion);
  if (bloqueo) return bloqueo;
  if (!['ELABORADO', 'OBSERVADO'].includes(s.estado)) return error(409, 'Solo se edita una solicitud elaborada u observada.');
  const dto = (req.body ?? {}) as { justificacion?: string; organoLinea?: string };
  s.asuntoMotivo = `[${dto.organoLinea ?? ''}] ${dto.justificacion ?? ''}`;
  s.updatedAt = new Date().toISOString();
  guardarDatos(datos);
  return ok(s);
};

// ─── Concurrencia del traslado (RN-1039) ───────────────────────────

export const MENSAJE_EN_USO = 'El documento se encuentra en uso por otro usuario';

/** Otro usuario tiene el documento en edición: 409 con el mensaje del MFD. */
function enUsoPorOtro(datos: DatosTaller, id: string, sesion: Sesion | null): Respuesta | null {
  const b = datos.bloqueos?.[id];
  return b && b.usuarioId !== sesion?.usuario.id ? error(409, MENSAJE_EN_USO) : null;
}

function liberarBloqueo(datos: DatosTaller, id: string, sesion: Sesion | null): void {
  if (datos.bloqueos?.[id]?.usuarioId === sesion?.usuario.id) delete datos.bloqueos![id];
}

/** Editar: el Creador toma el documento; si otro lo tiene, 409 «El documento se encuentra en uso por otro usuario». */
const bloquearTraslado: Manejador = ({ datos, params, sesion }) => {
  const s = buscarSolicitud(datos, params[0]);
  if (!s) return error(404, 'La solicitud no existe.');
  const enUso = enUsoPorOtro(datos, s.id, sesion);
  if (enUso) return enUso;
  if (!sesion) return error(401, 'Inicie sesión.');
  datos.bloqueos = { ...(datos.bloqueos ?? {}), [s.id]: { usuarioId: sesion.usuario.id, nombre: sesion.usuario.nombres, desde: new Date().toISOString() } };
  guardarDatos(datos);
  return ok(null, 204);
};

/** Cancelar o terminar la edición: libera el documento. */
const desbloquearTraslado: Manejador = ({ datos, params, sesion }) => {
  liberarBloqueo(datos, params[0], sesion);
  guardarDatos(datos);
  return ok(null, 204);
};

const guardarTraslado: Manejador = ({ req, datos, params, sesion }) => {
  const s = buscarSolicitud(datos, params[0]);
  if (!s) return error(404, 'La solicitud no existe.');
  const bloqueo = bloqueoEntidad(s, sesion);
  if (bloqueo) return bloqueo;
  if (s.catDocumento?.codigo !== CODIGO_TRASLADO) return error(409, 'La solicitud no es un traslado entre cuentas de registros.');
  const enUso = enUsoPorOtro(datos, s.id, sesion);
  if (enUso) return enUso;
  if (!['NUEVO', 'ELABORADO', 'OBSERVADO'].includes(s.estado)) return error(409, 'La solicitud ya no admite cambios.');
  const dto = req.body as TrasladoDatos;
  if (!cuentaPorNumero(dto?.cuentaBancaria)) return error(400, 'Seleccione la cuenta bancaria.');
  // Grabar guarda el borrador (regla transversal 2026-12-17): las cuentas faltantes las exige Verificar.
  s.detalleTraslado = { documentoId: s.id, cuentaBancaria: dto.cuentaBancaria, movimientos: dto.movimientos ?? [], asignaciones: dto.asignaciones ?? [], tipoMovimiento: dto.tipoMovimiento ?? null, forma: dto.forma, periodo: dto.periodo };
  s.updatedAt = new Date().toISOString();
  guardarDatos(datos);
  return ok({ message: 'Traslado guardado' });
};

const guardarAsignacion: Manejador = ({ req, datos, params, sesion }) => {
  const s = buscarSolicitud(datos, params[0]);
  if (!s) return error(404, 'La solicitud no existe.');
  const bloqueo = bloqueoEntidad(s, sesion);
  if (bloqueo) return bloqueo;
  if (s.catDocumento?.codigo !== CODIGO_ASIGNACION) return error(409, 'La solicitud no es una asignación financiera.');
  if (!['NUEVO', 'ELABORADO', 'OBSERVADO'].includes(s.estado)) return error(409, 'La solicitud ya no admite cambios.');
  const dto = req.body as AsignacionDatos;
  if (!cuentaPorNumero(dto?.cuentaBancaria)) return error(400, 'Seleccione la cuenta bancaria.');
  // Grabar guarda el borrador (regla transversal 2026-12-17): las cuentas faltantes las exige Verificar.
  s.detalleAsignacion = {
    documentoId: s.id,
    cuentaBancaria: dto.cuentaBancaria,
    tipoDestino: dto.tipoDestino ?? null,
    concepto: dto.concepto ?? null,
    periodicidad: dto.periodicidad,
    origen: dto.origen,
    movimientos: dto.movimientos,
    asignaciones: dto.asignaciones,
    clasificadoresIngreso: dto.clasificadoresIngreso,
  };
  s.updatedAt = new Date().toISOString();
  guardarDatos(datos);
  return ok({ message: 'Asignación guardada' });
};

/** Cuentas de registro de una cuenta bancaria con su saldo disponible (Saldos iniciales + traslados procesados). */
const libretasTraslado: Manejador = ({ datos, query }) => ok(libretasConSaldo(datos, query.get('cuenta') ?? ''));

/** RN-1004 / RN-1022: un saldo inicial por cuenta bancaria y periodo fiscal (año de la fecha de operación). */
function erroresDuplicidad(datos: DatosTaller, saldos: SaldoInicial[]): string[] {
  return saldos.filter((x) => !x.ajuste).flatMap((x) => {
    const periodo = x.fechaOperacion.slice(0, 4);
    const previo = datos.registrosSaldos.find((r) => r.estado === 'Activo' && !r.ajuste && !r.automatico
      && r.cuentaBancaria === x.cuentaBancaria && r.fechaOperacion.slice(0, 4) === periodo);
    return previo ? [`La cuenta ${x.cuentaBancaria} ya tiene un saldo inicial aprobado para el periodo ${periodo} (secuencia ${previo.secuencia}).`] : [];
  });
}

/**
 * RN-1032: reglas que revisa «Verificar» (y otra vez «Aprobar») en un documento de saldos iniciales o de ajuste.
 * Saldo inicial: duplicidad por cuenta y periodo. Ajuste: autorización vigente de la cuenta (RN-1049), saldo de
 * origen activo (RN-1024) y saldo suficiente para el débito (RN-1029 / RN-1039).
 */
function validarSaldos(datos: DatosTaller, s: SolicitudResponse): string[] {
  const saldos = s.detalleSaldosIniciales?.saldos ?? [];
  if (!saldos.length) return ['Agregue al menos un saldo inicial.'];
  const errores = erroresDuplicidad(datos, saldos);
  const hoy = new Date().toISOString().slice(0, 10);
  for (const x of saldos.filter((y) => y.ajuste)) {
    const vigente = saldoVigente(datos.registrosSaldos, x.cuentaBancaria);
    if (!vigente) { errores.push(`La cuenta ${x.cuentaBancaria} ya no tiene un saldo inicial activo para ajustar.`); continue; }
    if (!datos.registrosAutorizacion.some((r) => r.cuentaBancaria === x.cuentaBancaria && estaVigente(r, hoy))) {
      errores.push(`No hay una autorización excepcional vigente para ajustar la cuenta ${x.cuentaBancaria}.`);
    }
    errores.push(...erroresSaldoSuficiente(x, vigente));
  }
  return errores;
}

const guardarSaldosIniciales: Manejador = ({ req, datos, params, sesion }) => {
  const s = buscarSolicitud(datos, params[0]);
  if (!s) return error(404, 'La solicitud no existe.');
  const bloqueo = bloqueoEntidad(s, sesion);
  if (bloqueo) return bloqueo;
  if (s.catDocumento?.codigo !== CODIGO_SALDOS) return error(409, 'La solicitud no es de saldos iniciales.');
  if (!['NUEVO', 'ELABORADO', 'OBSERVADO'].includes(s.estado)) return error(409, 'La solicitud ya no admite cambios.');
  const dto = req.body as SaldosInicialesDatos;
  if (dto?.saldos?.some((x) => x.ajuste)) return guardarAjusteSaldo(datos, s, dto);
  if (!entidadPorCodigo(dto?.entidadFinanciera)) return error(400, 'Seleccione la entidad financiera.');
  // Grabar guarda el borrador (regla transversal 2026-12-17): el saldo faltante lo exige Verificar.
  const cuentas = dto.saldos.map((x) => x.cuentaBancaria);
  if (new Set(cuentas).size !== cuentas.length) return error(400, 'Una cuenta bancaria no puede repetirse en el documento.');
  for (const saldo of dto.saldos) {
    if (cuentaPorNumero(saldo.cuentaBancaria)?.entidadCodigo !== dto.entidadFinanciera) return error(400, `La cuenta ${saldo.cuentaBancaria} no pertenece a la entidad financiera.`);
    if (!saldo.fechaOperacion) return error(400, 'Indique la fecha de operación de cada saldo.');
  }
  // Los importes y el tipo de cambio se recalculan aquí: el backend no confía en los totales que manda la pantalla.
  const saldos = dto.saldos.map((x) => calcularSaldo(x.id, x.fechaOperacion, x.cuentaBancaria,
    Object.fromEntries(x.libretas.map((l) => [l.idCorrelativo, l.importe]))))
    .map((x, i) => ({ ...x, sustento: dto.saldos[i].sustento || null, sustentoId: dto.saldos[i].sustento ? dto.saldos[i].sustentoId || null : null }));
  // RN-1030: el saldo inicial admite importes mayores o iguales a cero.
  if (saldos.some((x) => x.importeCuenta < 0)) return error(400, 'Los importes del saldo inicial deben ser mayores o iguales a cero.');
  const duplicado = erroresDuplicidad(datos, saldos)[0];
  if (duplicado) return error(400, duplicado);
  s.detalleSaldosIniciales = { documentoId: s.id, entidadFinanciera: dto.entidadFinanciera, saldos };
  s.updatedAt = new Date().toISOString();
  guardarDatos(datos);
  return ok({ message: 'Saldos guardados' });
};

/** Estados de un documento de ajuste que todavía no termina (la autorización sigue activa). */
const AJUSTE_EN_CURSO = ['NUEVO', 'ELABORADO', 'VERIFICADO', 'OBSERVADO'];

/** Documento de ajuste sin aprobar de una cuenta (otro distinto de `excepto`). */
function ajusteEnCurso(datos: DatosTaller, cuenta: string, excepto?: string): SolicitudResponse | undefined {
  return datos.solicitudes.find((d) => d.id !== excepto && AJUSTE_EN_CURSO.includes(d.estado)
    && !!d.detalleSaldosIniciales?.saldos.some((x) => x.ajuste && x.cuentaBancaria === cuenta));
}

/**
 * Ajuste de saldo inicial (tipo de operación 2): una sola cuenta, con saldo inicial registrado y una autorización
 * vigente, y un solo documento de ajuste en curso por cuenta. La autorización queda Inactivo al aprobarse el ajuste.
 */
function guardarAjusteSaldo(datos: DatosTaller, s: SolicitudResponse, dto: SaldosInicialesDatos) {
  if (dto.saldos.length !== 1) return error(400, 'Un ajuste se hace sobre una sola cuenta bancaria.');
  const [x] = dto.saldos;
  if (!x.fechaOperacion) return error(400, 'Indique la fecha de operación.');
  const original = saldoOrigen(datos.registrosSaldos, x.cuentaBancaria);
  // RN-1039: el ajuste parte del saldo vigente (origen más ajustes aprobados).
  const vigente = saldoVigente(datos.registrosSaldos, x.cuentaBancaria);
  if (!original || !vigente) return error(400, 'La cuenta bancaria no tiene saldo inicial registrado.');
  const yaGrabado = s.detalleSaldosIniciales?.saldos.some((y) => y.ajuste && y.cuentaBancaria === x.cuentaBancaria);
  const hoy = new Date().toISOString().slice(0, 10);
  const autorizacion = datos.registrosAutorizacion.find((r) => r.cuentaBancaria === x.cuentaBancaria && estaVigente(r, hoy));
  if (!yaGrabado && !autorizacion) return error(400, 'No tiene una autorización vigente para ajustar el saldo inicial de esta cuenta.');
  if (ajusteEnCurso(datos, x.cuentaBancaria, s.id)) return error(400, 'Ya existe un documento de ajuste en curso para esta cuenta bancaria.');
  const ajuste = calcularAjuste(x.id, x.fechaOperacion, x.cuentaBancaria,
    Object.fromEntries(x.libretas.map((l) => [l.idCorrelativo, { importe: l.importe, naturaleza: l.naturaleza ?? 'Crédito' }])), vigente);
  // RN-1030 / RN-1026: cada libreta del ajuste es mayor a cero; el consolidado puede ser 0.00 si se compensan.
  if (!ajuste.libretas.length) return error(400, 'Registre al menos un importe de ajuste mayor a cero.');
  s.detalleSaldosIniciales = { documentoId: s.id, entidadFinanciera: original.entidadFinanciera, saldos: [{ ...ajuste, sustento: x.sustento || null, sustentoId: x.sustento ? x.sustentoId || null : null }] };
  s.updatedAt = new Date().toISOString();
  guardarDatos(datos);
  return ok({ message: 'Ajuste guardado' });
}

/** Solo un perfil con `authorization.create` (creador autorizador) crea, graba y autoriza documentos RAUT. */
const puedeAutorizar = (sesion: { perfil: { permisos?: string[] } } | null): boolean =>
  !!sesion?.perfil.permisos?.includes(PERMISO_AUTORIZAR);

const guardarAutorizacion: Manejador = ({ req, datos, params, sesion }) => {
  const s = buscarSolicitud(datos, params[0]);
  if (!s) return error(404, 'La solicitud no existe.');
  const bloqueo = bloqueoEntidad(s, sesion);
  if (bloqueo) return bloqueo;
  if (s.catDocumento?.codigo !== CODIGO_AUTORIZACION) return error(409, 'La solicitud no es un documento de autorización.');
  if (!puedeAutorizar(sesion)) return error(403, 'Su perfil no puede registrar autorizaciones excepcionales.');
  if (!['NUEVO', 'ELABORADO'].includes(s.estado)) return error(409, 'La solicitud ya no admite cambios.');
  const dto = req.body as AutorizacionDatos;
  if (s.tipoAccion === 'modificacion') {
    if (dto?.tipoModificacion !== 'vigencia') return error(400, 'Seleccione el tipo de modificación.');
    const registro = datos.registrosAutorizacion.find((r) => r.id === dto.registroId);
    if (!registro) return error(400, 'Seleccione la autorización a modificar.');
    if (registro.estado !== 'Activo') return error(400, 'Solo se modifican autorizaciones activas.');
    // Solo cambia la vigencia: la fecha desde es la de la creación; SÍ exige una fecha hasta nueva; NO da de baja.
    const activo = dto.estado === 'Activo';
    const hoy = new Date().toISOString().slice(0, 10);
    // RN-3010: antes de que empiece, también se cambia la fecha desde; ya iniciada, solo la fecha hasta.
    const noEmpezo = !!registro.fechaDesde && hoy < registro.fechaDesde;
    const fechaDesde = activo && noEmpezo && dto.fechaDesde ? dto.fechaDesde : registro.fechaDesde;
    if (activo) {
      if (noEmpezo && fechaDesde && fechaDesde < hoy) return error(400, 'La fecha desde no puede ser anterior a la fecha actual.');
      if (fechaDesde && dto.fechaHasta && dto.fechaHasta < fechaDesde) return error(400, 'La fecha hasta no puede ser anterior a la fecha desde.');
      const problema = errorAmpliacion(registro.fechaHasta, dto.fechaHasta);
      if (problema) return error(400, problema);
      // RN-3008: sin superponerse con otra autorización de la misma combinación (sin contar la que se modifica).
      if (autorizacionSuperpuesta(datos.registrosAutorizacion, { ...registro, fechaDesde: fechaDesde ?? '', fechaHasta: dto.fechaHasta ?? '' }, hoy, registro.id)) {
        return error(400, 'El periodo se superpone con otra autorización del mismo responsable, procedimiento y cuenta bancaria.');
      }
    }
    s.detalleAutorizacion = {
      documentoId: s.id, registroId: registro.id, tipoModificacion: 'vigencia',
      procedimiento: registro.procedimiento, responsable: registro.responsable, cuentaBancaria: registro.cuentaBancaria,
      estado: activo ? 'Activo' : 'Inactivo', fechaDesde, fechaHasta: activo ? dto.fechaHasta : registro.fechaHasta,
    };
  } else {
    if (!PROCEDIMIENTOS.some((p) => p.value === dto?.procedimiento)) return error(400, 'Seleccione el procedimiento.');
    if (!responsablePorUsuario(dto.responsable)) return error(400, 'Seleccione el responsable.');
    if (!cuentaDeAutorizacion(dto.cuentaBancaria)) return error(400, 'Seleccione la cuenta bancaria.');
    // Solo se autoriza el ajuste de una cuenta que ya tiene saldo inicial.
    if (!cuentasConSaldoInicial(datos).has(dto.cuentaBancaria)) return error(400, 'La cuenta bancaria no tiene saldo inicial registrado.');
    const hoy = new Date().toISOString().slice(0, 10);
    const problema = errorVigencia(dto.fechaDesde, dto.fechaHasta, hoy);
    if (problema) return error(400, problema);
    // RN-3008: no se superpone con otra autorización de la misma combinación responsable + procedimiento + cuenta.
    if (autorizacionSuperpuesta(datos.registrosAutorizacion, { ...dto, fechaDesde: dto.fechaDesde ?? '', fechaHasta: dto.fechaHasta ?? '' }, hoy)) {
      return error(400, 'El periodo se superpone con otra autorización del mismo responsable, procedimiento y cuenta bancaria.');
    }
    s.detalleAutorizacion = { documentoId: s.id, ...dto, estado: 'Activo', registroId: null, tipoModificacion: null };
  }
  s.updatedAt = new Date().toISOString();
  guardarDatos(datos);
  return ok({ message: 'Autorización guardada' });
};

const subirSustento: Manejador = ({ req, datos, params, sesion }) => {
  const s = buscarSolicitud(datos, params[0]);
  if (!s) return error(404, 'La solicitud no existe.');
  const bloqueo = bloqueoEntidad(s, sesion);
  if (bloqueo) return bloqueo;
  const formulario = req.body instanceof FormData ? req.body : null;
  const archivo = formulario?.get('archivo');
  if (!(archivo instanceof File)) return error(400, 'Adjunte un archivo.');
  const sustento = {
    id: nuevoId(datos, 'sus'),
    tipoSustento: String(formulario?.get('tipoSustento') ?? 'sustento'),
    createdAt: new Date().toISOString(),
    archivo: {
      id: nuevoId(datos, 'arc'),
      nombreOriginal: archivo.name,
      extension: archivo.name.split('.').pop() ?? '',
      mimeType: archivo.type,
      sizeBytes: String(archivo.size),
      storagePath: 'taller',
    },
  };
  // El taller guarda solo el nombre del archivo (no su contenido) y un único sustento por solicitud.
  s.sustentos = [sustento];
  guardarDatos(datos);
  return ok(sustento, 201);
};

const listarSustentos: Manejador = ({ datos, params }) => ok(buscarSolicitud(datos, params[0])?.sustentos ?? []);

const eliminarSustento: Manejador = ({ datos, params, sesion }) => {
  const s = buscarSolicitud(datos, params[0]);
  const bloqueo = s ? bloqueoEntidad(s, sesion) : null;
  if (bloqueo) return bloqueo;
  if (s) {
    s.sustentos = (s.sustentos ?? []).filter((x) => x.id !== params[1]);
    guardarDatos(datos);
  }
  return ok(null, 204);
};

const TRANSICIONES: Record<'CREADOR' | 'APROBADOR', Partial<Record<EstadoDocumento, EstadoDocumento[]>>> = {
  CREADOR: {
    NUEVO: ['ELABORADO'],
    ELABORADO: ['ELABORADO', 'VERIFICADO', 'ELIMINADO'],
    OBSERVADO: ['ELABORADO', 'VERIFICADO', 'ELIMINADO'],
  },
  APROBADOR: {
    VERIFICADO: ['APROBADO', 'OBSERVADO', 'RECHAZADO'],
  },
};

/**
 * Saldos iniciales (RSIN): desde Observado se corrige y graba (→ Elaborado, RN-1002) o se elimina (RN-1042); se
 * verifica solo desde Elaborado.
 */
const TRANSICIONES_SALDOS: Record<'CREADOR' | 'APROBADOR', Partial<Record<EstadoDocumento, EstadoDocumento[]>>> = {
  CREADOR: {
    NUEVO: ['ELABORADO'],
    ELABORADO: ['ELABORADO', 'VERIFICADO', 'ELIMINADO'],
    OBSERVADO: ['ELABORADO', 'ELIMINADO'],
  },
  APROBADOR: TRANSICIONES.APROBADOR,
};

/**
 * RAUT (autorización excepcional, sin aprobador): Grabar → ELABORADO; Autorizar (desde NUEVO o ELABORADO) → APROBADO
 * en un solo paso, dejando en el historial elaborado (creador), verificado (sistema SIAF RP) y aprobado (creador).
 */
const TRANSICIONES_AUTORIZACION: Partial<Record<EstadoDocumento, EstadoDocumento[]>> = {
  NUEVO: ['ELABORADO', 'APROBADO'],
  ELABORADO: ['ELABORADO', 'APROBADO', 'ELIMINADO'],
};

const cambiarEstado: Manejador = ({ req, datos, params, sesion }) => {
  if (!sesion) return error(401, 'Sesión expirada.');
  const s = buscarSolicitud(datos, params[0]);
  if (!s) return error(404, 'La solicitud no existe.');
  const dto = (req.body ?? {}) as { estadoNuevo?: EstadoDocumento; comentario?: string; motivo?: string; origenAsignacion?: string; periodicidad?: Periodicidad | null; importesAsignacion?: { destino: string; importe: number }[] };
  const nuevo = dto.estadoNuevo;
  const rol = sesion.perfil.rolCodigo as 'CREADOR' | 'APROBADOR';
  const validador = esValidadorEntidad(sesion);
  if (validador) {
    // El validador de la DGTP solo valida, observa o rechaza los formatos de Asignación financiera de entidades y UE.
    if (!requiereValidacion(s)) {
      return error(403, 'Solo puede validar los formatos de Asignación financiera de las entidades y UE.');
    }
  } else {
    const bloqueo = bloqueoEntidad(s, sesion, rol === 'APROBADOR');
    if (bloqueo) return bloqueo;
  }
  const esAutorizacion = s.catDocumento?.codigo === CODIGO_AUTORIZACION;
  if (esAutorizacion && !puedeAutorizar(sesion)) return error(403, 'Su perfil no puede registrar autorizaciones excepcionales.');
  const esSaldos = s.catDocumento?.codigo === CODIGO_SALDOS;
  const tabla = validador
    ? TRANSICIONES_VALIDACION.VALIDADOR
    : rol === 'APROBADOR' && requiereValidacion(s)
      ? TRANSICIONES_VALIDACION.APROBADOR
      : esAutorizacion ? TRANSICIONES_AUTORIZACION : esSaldos ? TRANSICIONES_SALDOS[rol] : TRANSICIONES[rol];
  // RN-1039: un traslado tomado por otro usuario no cambia de estado hasta que lo libere.
  if (s.catDocumento?.codigo === CODIGO_TRASLADO) {
    const enUso = enUsoPorOtro(datos, s.id, sesion);
    if (enUso) return enUso;
  }
  const permitidos = tabla?.[s.estado] ?? [];
  if (!nuevo || !permitidos.includes(nuevo)) {
    return error(409, `No se puede pasar de ${s.estado} a ${nuevo ?? '—'} con el perfil ${sesion.perfil.rol}.`);
  }
  const comentario = dto.comentario?.trim() ?? '';
  if ((nuevo === 'OBSERVADO' || nuevo === 'RECHAZADO') && !comentario) return error(400, 'Escriba el comentario.');
  if (esAutorizacion && (nuevo === 'ELABORADO' || nuevo === 'APROBADO')) {
    // Sin sustento: basta con los datos de la autorización.
    if (!s.detalleAutorizacion) return error(400, 'Registre los datos de la autorización.');
  } else if (nuevo === 'ELABORADO') {
    // Regla transversal (2026-12-17): Grabar deja Elaborado el borrador con su dato inicial (entidad o cuenta
    // bancaria); los saldos y las cuentas que falten los exige Verificar.
    if (s.catDocumento?.codigo === CODIGO_SALDOS) {
      if (!s.detalleSaldosIniciales) return error(400, 'Seleccione la entidad financiera.');
    } else if (s.catDocumento?.codigo === CODIGO_TRASLADO) {
      if (!s.detalleTraslado) return error(400, 'Seleccione la cuenta bancaria.');
    } else if (s.catDocumento?.codigo === CODIGO_ASIGNACION) {
      if (!s.detalleAsignacion) return error(400, 'Seleccione la cuenta bancaria.');
    }
  } else if (nuevo === 'VERIFICADO' && s.catDocumento?.codigo === CODIGO_SALDOS && !s.detalleSaldosIniciales?.saldos.length) {
    return error(400, 'Agregue al menos un saldo inicial.', { errores: ['Agregue al menos un saldo inicial.'] });
  }
  // Traslado: el sistema revisa todas las reglas al verificar y revalida el saldo al aprobar.
  if (s.catDocumento?.codigo === CODIGO_TRASLADO && (nuevo === 'VERIFICADO' || nuevo === 'APROBADO')) {
    const errores = validarTraslado(s.detalleTraslado, libretasConSaldo(datos, s.detalleTraslado?.cuentaBancaria ?? ''));
    if (errores.length) {
      const mensaje = nuevo === 'APROBADO' ? 'El saldo disponible cambió y ya no alcanza: no se puede aprobar.' : 'El documento tiene errores de verificación.';
      return error(nuevo === 'APROBADO' ? 409 : 400, mensaje, { errores });
    }
  }

  // Formato de entidad o UE: el Validador de la DGTP completa la cuenta de origen al validar (definición del usuario,
  // 2026-12-16) y confirma o corrige la periodicidad referencial de la entidad (2026-12-17). Destinos e importes quedan
  // como los registró la entidad.
  let origenCompletado = '';
  let periodicidadAjustada = '';
  if (validador && nuevo === 'VALIDADO' && s.catDocumento?.codigo === CODIGO_ASIGNACION) {
    const origen = dto.origenAsignacion?.trim() ?? '';
    if (!origen || !s.detalleAsignacion) {
      return error(400, 'Seleccione la cuenta de origen.', {
        errores: [{ campo: 'Cuenta de origen', valor: '--', motivo: 'Seleccione la cuenta de origen.', regla: 'El Evaluador de la DGTP completa la cuenta de origen al validar.' }],
      });
    }
    // El validador también corrige los importes de los destinos (2026-12-21); no agrega ni quita destinos.
    const importes = new Map((dto.importesAsignacion ?? []).map((i) => [i.destino, i.importe]));
    const origenAntes = s.detalleAsignacion.asignaciones[0]?.origen ?? '';
    const asignaciones = s.detalleAsignacion.asignaciones.map((a) => ({ ...a, origen, importe: importes.get(a.destino) ?? a.importe }));
    const importesCambiados = asignaciones.filter((a, i) => a.importe !== s.detalleAsignacion!.asignaciones[i].importe).length;
    const periodicidad = dto.periodicidad ?? s.detalleAsignacion.periodicidad;
    const antes = textoPeriodo(s.detalleAsignacion.periodicidad);
    const despues = textoPeriodo(periodicidad);
    const detalle = { ...s.detalleAsignacion, periodicidad, origen, asignaciones, movimientos: movimientosAsignacion(origen, asignaciones, s.detalleAsignacion.tipoDestino ?? 'AF') };
    const errores = validarAsignacion(detalle, libretasConSaldo(datos, detalle.cuentaBancaria), false, !!entidadSunat(s));
    if (errores.length) return error(400, 'La cuenta de origen no permite validar el formato.', { errores });
    s.detalleAsignacion = detalle;
    origenCompletado = !origenAntes ? `Cuenta de origen completada: ${origen}` : origenAntes !== origen ? `Cuenta de origen cambiada: ${origenAntes} → ${origen}` : '';
    if (antes !== despues) periodicidadAjustada = `Período ajustado: ${antes} → ${despues}`;
    if (importesCambiados) periodicidadAjustada = [periodicidadAjustada, `Importes ajustados: ${importesCambiados} ${importesCambiados === 1 ? 'cuenta' : 'cuentas'} de destino`].filter(Boolean).join('. ');
  }

  // Asignación financiera: mismas reglas que el traslado más un solo origen y la periodicidad completa.
  if (s.catDocumento?.codigo === CODIGO_ASIGNACION && (nuevo === 'VERIFICADO' || nuevo === 'APROBADO')) {
    // Formato de entidad o UE sin origen todavía (al verificar): solo destinos, sin control de saldo. Con el origen que
    // completó el validador, todas las reglas, saldo incluido.
    const sinOrigen = !s.detalleAsignacion?.movimientos.some((m) => m.naturaleza === 'Débito');
    const errores = [
      ...validarAsignacion(s.detalleAsignacion, libretasConSaldo(datos, s.detalleAsignacion?.cuentaBancaria ?? ''), sinOrigen, !!entidadSunat(s)),
      ...(nuevo === 'VERIFICADO' ? erroresOrigenSunat(s.detalleAsignacion, entidadSunat(s)) : []),
    ];
    if (errores.length) {
      const mensaje = nuevo === 'APROBADO' ? 'El saldo disponible cambió y ya no alcanza: no se puede aprobar.' : 'El documento tiene errores de verificación.';
      return error(nuevo === 'APROBADO' ? 409 : 400, mensaje, { errores });
    }
  }

  // Saldos iniciales y ajustes: el sistema revisa las reglas al verificar y otra vez al aprobar (RN-1032, RN-1029).
  if (esSaldos && (nuevo === 'VERIFICADO' || nuevo === 'APROBADO')) {
    const errores = validarSaldos(datos, s);
    if (errores.length) {
      const mensaje = nuevo === 'APROBADO' ? 'El documento ya no cumple las reglas: no se puede aprobar.' : 'El documento tiene errores de verificación.';
      return error(nuevo === 'APROBADO' ? 409 : 400, mensaje, { errores });
    }
  }

  const ahora = new Date().toISOString();
  const anterior = s.estado;
  if ((nuevo === 'ELABORADO' || (esAutorizacion && nuevo === 'APROBADO')) && !s.numero) {
    s.numero = numeroDocumento(datos, s.catDocumento?.codigo ?? TIPO_DOCUMENTO.codigo, new Date(), s.entidadCreadora?.siglas, s.unidadCreadora?.sigla);
  }
  if (esAutorizacion && nuevo === 'APROBADO') {
    // Autorizar: elabora (si hace falta), el sistema verifica y el creador autorizador aprueba.
    const rol = rolDe(sesion.perfil);
    const filas = [
      ...(anterior === 'NUEVO' ? [filaHistorial(datos, 'NUEVO', 'ELABORADO', ahora, sesion.usuario, rol)] : []),
      filaHistorial(datos, 'ELABORADO', 'VERIFICADO', ahora, USUARIO_SISTEMA, ROL_SISTEMA),
      filaHistorial(datos, 'VERIFICADO', 'APROBADO', ahora, sesion.usuario, rol),
    ];
    s.historialEstados = [...(s.historialEstados ?? []), ...filas];
    s.fechaEvaluacion = ahora;
  } else if (!(anterior === 'ELABORADO' && nuevo === 'ELABORADO')) {
    // Volver a grabar un ELABORADO no deja fila en el historial.
    const texto = nuevo === 'RECHAZADO' && dto.motivo
      ? `[${dto.motivo}] ${comentario}`
      : origenCompletado || periodicidadAjustada ? [origenCompletado, periodicidadAjustada].filter(Boolean).join('. ') : comentario || null;
    s.historialEstados = [...(s.historialEstados ?? []), filaHistorial(datos, anterior, nuevo, ahora, sesion.usuario, rolDe(sesion.perfil), texto)];
  }
  s.estado = nuevo;
  // Terminar la acción libera el documento (RN-1039).
  liberarBloqueo(datos, s.id, sesion);
  s.updatedAt = ahora;
  // Traslado y Asignación (definición del usuario, 2026-12-15; reemplaza el retorno automático a Elaborado del MFD v1.9):
  // al observar, el documento queda en Observado; el creador lo corrige y lo vuelve a verificar.
  if (nuevo === 'VERIFICADO') s.fechaEvaluacion = ahora;
  if (nuevo === 'APROBADO') s.fechaAprobacion = ahora;

  // Traslado aprobado: flujo manual, el documento termina en APROBADO (PROCESADO es solo de los automáticos). Al
  // aprobar se mueven las libretas y se crea el registro del traslado.
  if (nuevo === 'APROBADO' && s.catDocumento?.codigo === CODIGO_TRASLADO) registrarTraslado(datos, s, ahora);
  // Asignación aprobada: igual, mueve las libretas y crea su registro.
  if (nuevo === 'APROBADO' && s.catDocumento?.codigo === CODIGO_ASIGNACION) registrarAsignacion(datos, s, ahora);

  // Al aprobar saldos iniciales, cada saldo recibe su secuencia y pasa a los registros.
  if (nuevo === 'APROBADO') registrarSaldos(datos, s, ahora);
  // Al aprobar un ajuste de saldo inicial, la autorización de esa cuenta termina (queda Inactivo).
  if (nuevo === 'APROBADO' && s.catDocumento?.codigo === CODIGO_SALDOS) {
    for (const x of s.detalleSaldosIniciales?.saldos.filter((y) => y.ajuste) ?? []) {
      for (const r of datos.registrosAutorizacion) if (r.estado === 'Activo' && r.cuentaBancaria === x.cuentaBancaria) r.estado = 'Inactivo';
    }
  }
  // Al aprobar una autorización, se crea o se modifica su registro y, si queda activa, se avisa a quien hará el ajuste.
  if (nuevo === 'APROBADO') registrarAutorizacion(datos, s, ahora);
  if (nuevo === 'APROBADO' && esAutorizacion) avisarAutorizacionAjuste(datos, s, ahora);

  notificar(datos, s, nuevo, comentario || null);
  guardarDatos(datos);
  return ok({ message: 'Estado actualizado', numero: s.numero });
};

// ─── Proceso de ejemplo ────────────────────────────────────────────

const registrosTraslado: Manejador = ({ datos, sesion }) =>
  ok(sesion ? datos.registrosTraslado : []);

/** Consulta de Documentos de Traslado (act. 11, opción 01): todos los documentos con su registro, si lo tienen. */
const documentosTraslado: Manejador = ({ datos, sesion }) =>
  ok(sesion
    ? datos.solicitudes
      .filter((s) => s.catDocumento?.codigo === CODIGO_TRASLADO && s.estado !== 'NUEVO')
      .map((s) => {
        const registro = datos.registrosTraslado.find((r) => r.documentoId === s.id) ?? null;
        const d = s.detalleTraslado;
        // Saldo de cada cuenta justo antes del traslado: el del registro o, sin registro, a la fecha de registro.
        const saldosAntes = registro
          ? saldosAntesDeTraslado(datos, registro)
          : d ? saldosAntesDeTraslado(datos, { id: s.id, movimientos: d.movimientos, cuentaBancaria: d.cuentaBancaria, fechaRegistro: s.fechaRegistro ?? s.createdAt, secuencia: '999999' }) : [];
        return { solicitud: s, registro, saldosAntes };
      })
    : []);

const saldosDeTraslado: Manejador = ({ datos, sesion, params }) => {
  const r = datos.registrosTraslado.find((x) => x.id === params[0]);
  return r ? ok(saldosAntesDeTraslado(datos, r)) : error(404, 'No se encontró el registro de traslado.');
};

const saldosDeAsignacion: Manejador = ({ datos, params }) => {
  const r = datos.registrosAsignacion.find((x) => x.id === params[0]);
  return r ? ok(saldosAntesDeTraslado(datos, r)) : error(404, 'No se encontró el registro de asignación.');
};

const registrosAsignacion: Manejador = ({ datos, sesion }) => {
  if (!sesion) return ok([]);
  // La DGTP ve todos los registros; una entidad o UE, solo los de sus formatos (2026-12-17).
  return ok(datos.registrosAsignacion.filter((r) => {
    const s = buscarSolicitud(datos, r.documentoId);
    return !s || !ocultaParaEntidad(s, sesion);
  }));
};

const registrosSaldos: Manejador = ({ datos, sesion }) =>
  ok(sesion ? datos.registrosSaldos : []);

const registrosAutorizacion: Manejador = ({ datos, sesion }) =>
  ok(sesion ? datos.registrosAutorizacion : []);

/**
 * Autorizaciones vigentes para ajustar el saldo inicial: solo para el creador que hace el ajuste (Victoria). Una por cuenta
 * con saldo inicial (la de mayor fecha hasta).
 */
const autorizacionesVigentes: Manejador = ({ datos, sesion }) => {
  if (sesion?.usuario.id !== USUARIO_AJUSTE_SALDO || sesion.perfil.rolCodigo !== 'CREADOR') return ok([]);
  const hoy = new Date().toISOString().slice(0, 10);
  const conSaldo = cuentasConSaldoInicial(datos);
  const porCuenta = new Map<string, AutorizacionVigente>();
  for (const r of datos.registrosAutorizacion) {
    if (!estaVigente(r, hoy) || !conSaldo.has(r.cuentaBancaria)) continue;
    const actual = porCuenta.get(r.cuentaBancaria);
    if (!actual || r.fechaHasta! > actual.fechaHasta) {
      porCuenta.set(r.cuentaBancaria, {
        registroId: r.id, cuentaBancaria: r.cuentaBancaria, fechaDesde: r.fechaDesde!, fechaHasta: r.fechaHasta!,
        documentoEnCurso: ajusteEnCurso(datos, r.cuentaBancaria)?.id ?? null,
      });
    }
  }
  return ok([...porCuenta.values()]);
};

// ─── Enrutador ─────────────────────────────────────────────────────

// ─── Favoritos de las consultas (por usuario y por consulta) ───────

const favoritosDe = (datos: DatosTaller, usuarioId: string, reporte: string): FavoritoMock[] =>
  (datos.favoritos ?? []).filter((f) => f.usuarioId === usuarioId && f.reporte === reporte);

const sinDueno = ({ usuarioId: _u, ...f }: FavoritoMock): FavoritoConsulta => f;

const listarFavoritos: Manejador = ({ datos, sesion, query }) => {
  if (!sesion) return error(401, 'Sesión no válida.');
  return ok(favoritosDe(datos, sesion.usuario.id, query.get('reporte') ?? '').map(sinDueno));
};

const crearFavorito: Manejador = ({ datos, sesion, req }) => {
  if (!sesion) return error(401, 'Sesión no válida.');
  const body = req.body as NuevoFavorito;
  const descripcion = (body.descripcion ?? '').trim();
  if (!descripcion) return error(400, 'Ingrese la descripción del favorito.');
  const propios = favoritosDe(datos, sesion.usuario.id, body.reporte);
  if (propios.some((f) => f.descripcion.toLowerCase() === descripcion.toLowerCase())) return error(409, 'Ya tiene un favorito con esa descripción.');
  if (body.predeterminado) propios.forEach((f) => (f.predeterminado = false));
  const favorito: FavoritoMock = {
    id: nuevoId(datos, 'fav'),
    usuarioId: sesion.usuario.id,
    reporte: body.reporte,
    descripcion,
    predeterminado: !!body.predeterminado,
    parametros: body.parametros ?? {},
    filtros: body.filtros ?? {},
    avanzado: body.avanzado,
    createdAt: new Date().toISOString(),
  };
  datos.favoritos = [...(datos.favoritos ?? []), favorito];
  guardarDatos(datos);
  return ok(sinDueno(favorito), 201);
};

const cambiarFavorito: Manejador = ({ datos, sesion, params, req }) => {
  if (!sesion) return error(401, 'Sesión no válida.');
  const favorito = (datos.favoritos ?? []).find((f) => f.id === params[0] && f.usuarioId === sesion.usuario.id);
  if (!favorito) return error(404, 'Favorito no encontrado.');
  const predeterminado = !!(req.body as { predeterminado?: boolean }).predeterminado;
  const propios = favoritosDe(datos, sesion.usuario.id, favorito.reporte);
  if (predeterminado) propios.forEach((f) => (f.predeterminado = false));
  favorito.predeterminado = predeterminado;
  guardarDatos(datos);
  return ok(propios.map(sinDueno));
};

const eliminarFavorito: Manejador = ({ datos, sesion, params }) => {
  if (!sesion) return error(401, 'Sesión no válida.');
  datos.favoritos = (datos.favoritos ?? []).filter((f) => !(f.id === params[0] && f.usuarioId === sesion.usuario.id));
  guardarDatos(datos);
  return ok(null, 204);
};

const RUTAS: [string, RegExp, Manejador][] = [
  ['POST', /^\/auth\/login$/, login],
  ['POST', /^\/auth\/logout$/, () => ok(null, 204)],
  ['POST', /^\/auth\/refresh$/, refresh],
  ['PATCH', /^\/auth\/cambiar-perfil$/, cambiarPerfil],
  ['POST', /^\/auth\/cambiar-password$/, () => ok(null, 204)],
  ['POST', /^\/auth\/solicitar-otp$/, solicitarOtp],
  ['POST', /^\/auth\/verificar-otp$/, verificarOtp],
  ['POST', /^\/auth\/reenviar-otp-whatsapp$/, () => ok(null, 204)],
  ['GET', /^\/tipos-documento$/, tiposDocumento],
  ['GET', /^\/favoritos$/, listarFavoritos],
  ['POST', /^\/favoritos$/, crearFavorito],
  ['PATCH', /^\/favoritos\/([^/]+)$/, cambiarFavorito],
  ['DELETE', /^\/favoritos\/([^/]+)$/, eliminarFavorito],
  ['GET', /^\/notificaciones$/, notificaciones],
  ['GET', /^\/notificaciones\/historial$/, historialNotificaciones],
  ['GET', /^\/notificaciones\/contador$/, contadorNotificaciones],
  ['PATCH', /^\/notificaciones\/marcar-leidas$/, marcarLeidas],
  ['PATCH', /^\/notificaciones\/marcar-leida-documento\/([^/]+)$/, marcarLeidaDocumento],
  ['GET', /^\/solicitudes\/bandeja-creador$/, bandejaCreador],
  ['GET', /^\/solicitudes\/bandeja-aprobador$/, bandejaAprobador],
  ['POST', /^\/solicitudes$/, crearSolicitud],
  ['PATCH', /^\/solicitudes\/([^/]+)\/estado$/, cambiarEstado],
  ['POST', /^\/solicitudes\/([^/]+)\/traslado$/, guardarTraslado],
  ['POST', /^\/solicitudes\/([^/]+)\/asignacion$/, guardarAsignacion],
  ['POST', /^\/solicitudes\/([^/]+)\/saldos-iniciales$/, guardarSaldosIniciales],
  ['POST', /^\/solicitudes\/([^/]+)\/autorizacion$/, guardarAutorizacion],
  ['GET', /^\/autorizaciones\/vigentes$/, autorizacionesVigentes],
  ['GET', /^\/autorizaciones$/, registrosAutorizacion],
  ['POST', /^\/solicitudes\/([^/]+)\/sustentos$/, subirSustento],
  ['GET', /^\/solicitudes\/([^/]+)\/sustentos$/, listarSustentos],
  ['DELETE', /^\/solicitudes\/([^/]+)\/sustentos\/([^/]+)$/, eliminarSustento],
  ['GET', /^\/solicitudes\/([^/]+)$/, detalleSolicitud],
  ['PATCH', /^\/solicitudes\/([^/]+)$/, actualizarSolicitud],
  ['POST', /^\/traslados\/([^/]+)\/bloqueo$/, bloquearTraslado],
  ['DELETE', /^\/traslados\/([^/]+)\/bloqueo$/, desbloquearTraslado],
  ['GET', /^\/traslados\/libretas$/, libretasTraslado],
  ['GET', /^\/traslados$/, registrosTraslado],
  ['GET', /^\/traslados\/documentos$/, documentosTraslado],
  ['GET', /^\/traslados\/([^/]+)\/saldos$/, saldosDeTraslado],
  ['GET', /^\/asignaciones$/, registrosAsignacion],
  ['GET', /^\/asignaciones\/([^/]+)\/saldos$/, saldosDeAsignacion],
  ['GET', /^\/saldos-iniciales$/, registrosSaldos],
];

export const mockBackendInterceptor: HttpInterceptorFn = (req, next): Observable<HttpEvent<unknown>> => {
  const base = APP_CONFIG.api.baseUrl;
  const url = new URL(req.url, window.location.origin);
  if (!url.pathname.startsWith(base)) return next(req);

  const ruta = url.pathname.slice(base.length) || '/';
  // Los parámetros pueden venir en la URL o en HttpParams.
  const query = new URLSearchParams(url.search);
  req.params.keys().forEach((clave) => query.set(clave, req.params.get(clave) ?? ''));

  for (const [metodo, patron, manejador] of RUTAS) {
    const coincidencia = req.method === metodo ? patron.exec(ruta) : null;
    if (!coincidencia) continue;
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    const datos = leerDatos();
    // Motor Automático simulado: avanza los traslados aprobados según el tiempo transcurrido y avisa los procesados.
    const procesados = avanzarProcesamientoTraslados(datos);
    if (procesados.length) {
      procesados.forEach((r) => notificarProcesamientoTraslado(datos, r, buscarSolicitud(datos, r.documentoId)?.creador?.id, r.procesamientoEn));
      guardarDatos(datos);
    }
    if (avanzarProcesamientoAsignaciones(datos)) guardarDatos(datos);
    const respuesta = manejador({ req, params: coincidencia.slice(1), query, sesion: sesionDelToken(token), datos });
    return responder(req, respuesta);
  }

  console.warn(`[mock] Endpoint no simulado: ${req.method} ${ruta}`);
  return responder(req, error(404, `El backend simulado no responde ${req.method} ${ruta}.`));
};

function responder(req: HttpRequest<unknown>, respuesta: Respuesta): Observable<HttpEvent<unknown>> {
  if (respuesta.status < 400) {
    return of(new HttpResponse({ status: respuesta.status, body: respuesta.body ?? null, url: req.url })).pipe(delay(LATENCIA_MS));
  }
  return timer(LATENCIA_MS).pipe(
    mergeMap(() => throwError(() => new HttpErrorResponse({ status: respuesta.status, error: respuesta.body, url: req.url }))),
  );
}

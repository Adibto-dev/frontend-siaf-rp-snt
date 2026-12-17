import type { SolicitudeInfoField } from '../components/solicitude-info-card/solicitude-info-card.component';

/** Id de la entidad de la DGTP (MEF): sus documentos solo muestran el ente rector en la cabecera. */
export const ENTIDAD_DGTP_ID = 'ent-mef';

/**
 * Campo «Entidad» de la cabecera de una solicitud: la entidad del documento grabado o, al crearlo, la del usuario.
 * Vacío cuando es la DGTP (MEF): ahí la cabecera solo lleva Fecha y Ente rector. Si el documento es de una unidad
 * ejecutora, debajo va «UE» (la del documento grabado o, al crearlo, la del usuario).
 */
export function entidadDeCabecera(
  creadora: { id: string; nombre: string } | null | undefined,
  usuario: { entidadId?: string | null; entidad?: string | null; ue?: string | null },
  ueCreadora?: { nombre: string } | null,
): SolicitudeInfoField[] {
  const id = creadora?.id ?? usuario.entidadId;
  const nombre = creadora?.nombre ?? usuario.entidad;
  if (!nombre || id === ENTIDAD_DGTP_ID) return [];
  const ue = creadora ? ueCreadora?.nombre : usuario.ue;
  return [
    { label: 'Entidad', value: nombre.toUpperCase() },
    ...(ue ? [{ label: 'UE', value: ue.toUpperCase() }] : []),
  ];
}

/** Etiqueta de la columna «Entidad» de las listas: la DGTP como «DGTP» (no «MEF»); una entidad, con su nombre o siglas. */
export function etiquetaEntidad(siglasOCodigo: string | null | undefined, nombre?: string | null): string {
  if (siglasOCodigo === 'MEF' || siglasOCodigo === '0001') return 'DGTP';
  return nombre || siglasOCodigo || '—';
}

/**
 * Solo consulta en una solicitud: todos ven todos los documentos, pero solo la entidad que lo creó lo trabaja, y solo
 * la DGTP aprueba, observa o rechaza. El visualizador siempre consulta.
 */
export function soloConsulta(
  rol: string,
  usuario: { entidadId?: string | null },
  creadoraId: string | null | undefined,
): boolean {
  if (rol === 'viewer') return true;
  if (creadoraId && creadoraId !== usuario.entidadId) return true;
  return rol === 'approver' && usuario.entidadId !== ENTIDAD_DGTP_ID;
}

/** El usuario es de la DGTP (MEF): ve las cuentas bancarias completas. */
export function esUsuarioDgtp(usuario: { entidadId?: string | null }): boolean {
  return usuario.entidadId === ENTIDAD_DGTP_ID;
}

/** Número de cuenta bancaria oculto para entidades y UE: solo los últimos 4 dígitos («•••• 0003»). */
export function cuentaOculta(numero: string | null | undefined): string {
  const digitos = (numero ?? '').replace(/\D/g, '');
  return digitos ? `•••• ${digitos.slice(-4)}` : '—';
}

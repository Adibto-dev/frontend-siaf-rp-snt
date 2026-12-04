import type { PerfilItem } from '../core/api/auth-api.service';

/**
 * Usuarios de demostración del taller. Entran con su correo y la contraseña común.
 *
 * - Victoria (creador) registra y verifica solicitudes.
 * - Mateo (aprobador) aprueba, observa o rechaza lo verificado.
 * - Santiago (creador autorizador) es el único que crea y autoriza documentos de autorización excepcional (RAUT).
 * - Valentina (visualizador de documentos) solo consulta: ve los documentos y registros, sin ninguna acción.
 * - Lucía (creador de entidad) y Diego (validador) son de una entidad (Gobierno Regional del Cusco, UE 001): registran y
 *   validan el formato de asignación financiera antes de remitirlo a la DGTP. Sus flujos se arman después; mientras
 *   tanto Lucía tiene los permisos del creador y Diego solo consulta.
 *
 * Son datos de ejemplo: no hay contraseñas reales ni se validan contra un servidor.
 */
export const CONTRASENA_DEMO = 'Demo-DGTP2026';

export type AmbitoUsuario = 'DGTP' | 'ENTIDAD';

export interface UsuarioDemo {
  id: string;
  dni: string;
  email: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  /** Qué muestra en el panel de usuarios del login. */
  descripcion: string;
  /** Rol que se ve en las cuentas guardadas del login. */
  rol: string;
  /** Grupo en las cuentas guardadas del login: DGTP (MEF) o una entidad del Estado. */
  ambito: AmbitoUsuario;
  /** Entidad y unidad ejecutora que se ven en las cuentas guardadas (solo usuarios de entidad). */
  entidadCorta?: string;
  perfiles: PerfilItem[];
  /** Oculto en el panel de usuarios del login (sigue pudiendo entrar con su correo). Quitarlo para volver a mostrarlo. */
  oculto?: boolean;
}

const ENTIDAD = {
  entidad: 'Ministerio de Economía y Finanzas',
  entidadId: 'ent-mef',
  entidadCodigo: '0001',
  entidadSiglas: 'MEF',
  ue: null,
  ueId: null,
  ueSiglas: null,
  unidad: 'Dirección General del Tesoro Público',
  unidadSigla: 'DGTP',
  unidadId: 'uo-dgtp',
  procedimiento: 'Registro de cuentas bancarias',
  procedimientoCodigo: 'RCB',
  nivelAmbito: 'PLIEGO' as const,
  entidadAmbitoId: 'amb-gn',
  entidadAmbitoCodigo: 'GN',
};

/** Entidad de los usuarios de entidad: un gobierno regional con su unidad ejecutora. */
const ENTIDAD_REGIONAL = {
  entidad: 'Gobierno Regional del Cusco',
  entidadId: 'ent-gr-cusco',
  entidadCodigo: '0446',
  entidadSiglas: 'GR-CUS',
  ue: 'Sede Central',
  ueId: 'ue-gr-cusco-001',
  ueSiglas: 'UE 001',
  unidad: 'Oficina de Tesorería',
  unidadSigla: 'OT',
  unidadId: 'uo-gr-cusco-ot',
  procedimiento: 'Asignación financiera',
  procedimientoCodigo: 'AF',
  nivelAmbito: 'UE' as const,
  entidadAmbitoId: 'amb-gr',
  entidadAmbitoCodigo: 'GR',
};

function perfil(
  id: string,
  rolCodigo: 'CREADOR' | 'APROBADOR' | 'VISUALIZADOR',
  rol: string,
  perfilFuncional: string,
  contexto: typeof ENTIDAD | typeof ENTIDAD_REGIONAL = ENTIDAD,
): PerfilItem {
  return { id, ...contexto, rol, rolCodigo, perfilFuncional };
}

/** Permisos del creador autorizador: los del creador más `authorization.create` (RAUT). */
export const PERMISOS_CREADOR_AUTORIZADOR = [
  'document.create', 'document.edit', 'document.delete', 'document.verify', 'document.read',
  'chart_account.read', 'chart_account.create', 'authorization.create',
];

/**
 * Nombres anteriores de los usuarios de la demo (mismo id). Los datos ya guardados en el navegador los tienen copiados
 * (firmas, historial, avisos): `mock-db.ts` los cambia por los actuales al leerlos, sin perder lo creado.
 */
export const NOMBRES_ANTERIORES: Record<string, { nombres: string; apellidoPaterno: string; apellidoMaterno: string }> = {
  'usr-ana': { nombres: 'Ana', apellidoPaterno: 'Torres', apellidoMaterno: 'Díaz' },
  'usr-luis': { nombres: 'Luis', apellidoPaterno: 'Ramírez', apellidoMaterno: 'Soto' },
  'usr-jorge': { nombres: 'Jorge', apellidoPaterno: 'Salas', apellidoMaterno: 'Vega' },
  'usr-rosa': { nombres: 'Rosa', apellidoPaterno: 'Quispe', apellidoMaterno: 'Huamán' },
};

export const USUARIOS_DEMO: UsuarioDemo[] = [
  {
    id: 'usr-ana',
    dni: '45872163',
    email: 'dgtp-creador@mef.gob.pe',
    nombres: 'Victoria',
    apellidoPaterno: 'Mendoza',
    apellidoMaterno: 'Paredes',
    rol: 'Creador',
    ambito: 'DGTP',
    descripcion: 'Creador: registra y verifica solicitudes',
    perfiles: [perfil('perfil-ana-creador', 'CREADOR', 'Creador', 'Operador de cuentas bancarias')],
  },
  {
    id: 'usr-luis',
    dni: '70318246',
    email: 'dgtp-aprobador@mef.gob.pe',
    nombres: 'Mateo',
    apellidoPaterno: 'Flores',
    apellidoMaterno: 'Gutiérrez',
    rol: 'Aprobador',
    ambito: 'DGTP',
    descripcion: 'Aprobador: aprueba, observa o rechaza',
    perfiles: [perfil('perfil-luis-aprobador', 'APROBADOR', 'Aprobador', 'Aprobador de cuentas bancarias')],
  },
  {
    id: 'usr-jorge',
    dni: '48219635',
    email: 'dgtp-visualizador@mef.gob.pe',
    nombres: 'Valentina',
    apellidoPaterno: 'Espinoza',
    apellidoMaterno: 'Rojas',
    rol: 'Visualizador de documentos',
    ambito: 'DGTP',
    descripcion: 'Visualizador de documentos: solo consulta, sin acciones',
    perfiles: [
      {
        ...perfil('perfil-jorge-visualizador', 'VISUALIZADOR', 'Visualizador de documentos', 'Visualizador de documentos'),
        permisos: ['document.read', 'chart_account.read'],
      },
    ],
  },
  {
    id: 'usr-rosa',
    dni: '46153928',
    email: 'dgtp-autorizador@mef.gob.pe',
    nombres: 'Santiago',
    apellidoPaterno: 'Castillo',
    apellidoMaterno: 'Vargas',
    rol: 'Creador - Autorizador',
    ambito: 'DGTP',
    descripcion: 'Creador autorizador: crea y autoriza autorizaciones excepcionales',
    perfiles: [
      {
        ...perfil('perfil-rosa-autorizador', 'CREADOR', 'Creador', 'Creador autorizador'),
        permisos: PERMISOS_CREADOR_AUTORIZADOR,
      },
    ],
  },
  {
    id: 'usr-lucia',
    dni: '43718520',
    email: 'entidad-creador@mef.gob.pe',
    nombres: 'Lucía',
    apellidoPaterno: 'Huamán',
    apellidoMaterno: 'Quispe',
    rol: 'Creador',
    ambito: 'ENTIDAD',
    entidadCorta: 'GR Cusco – UE 001',
    descripcion: 'Creador de entidad: registra el formato de asignación financiera',
    perfiles: [perfil('perfil-lucia-creador', 'CREADOR', 'Creador', 'Creador de entidad', ENTIDAD_REGIONAL)],
  },
  {
    id: 'usr-diego',
    dni: '47205319',
    email: 'entidad-validador@mef.gob.pe',
    nombres: 'Diego',
    apellidoPaterno: 'Paredes',
    apellidoMaterno: 'Salazar',
    rol: 'Validador',
    ambito: 'ENTIDAD',
    entidadCorta: 'GR Cusco – UE 001',
    descripcion: 'Validador: revisa y remite el formato a la DGTP',
    perfiles: [
      {
        ...perfil('perfil-diego-validador', 'APROBADOR', 'Validador', 'Validador de entidad', ENTIDAD_REGIONAL),
        // Valida, observa o rechaza los formatos de Asignación financiera de su entidad (ve todos los demás).
        permisos: ['document.validate', 'document.observe', 'document.reject', 'document.read', 'chart_account.read'],
      },
    ],
  },
];

export function buscarUsuarioPorPerfil(perfilId: string): { usuario: UsuarioDemo; perfil: PerfilItem } | null {
  for (const usuario of USUARIOS_DEMO) {
    const encontrado = usuario.perfiles.find((p) => p.id === perfilId);
    if (encontrado) return { usuario, perfil: encontrado };
  }
  return null;
}

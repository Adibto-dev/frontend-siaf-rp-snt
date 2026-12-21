import type { PerfilItem } from '../core/api/auth-api.service';

/**
 * Usuarios de demostración del taller. Entran con su correo y la contraseña común.
 *
 * - Victoria (creador) registra y verifica solicitudes.
 * - Mateo (aprobador) aprueba, observa o rechaza lo verificado.
 * - Santiago (creador autorizador) es el único que crea y autoriza documentos de autorización excepcional (RAUT).
 * - Valentina (visualizador de documentos) solo consulta: ve los documentos y registros, sin ninguna acción.
 * - Renato (evaluador de la DGTP) valida, observa o rechaza los formatos de Asignación financiera Verificados de las
 *   entidades y UE; los Validados los aprueba Mateo. Los formatos de la DGTP van directo del creador al aprobador.
 * - Sofía (super usuario de la DGTP) tiene los perfiles Creador, Evaluador y Aprobador y cambia entre ellos desde el
 *   menú de usuario; con cada uno tiene los permisos de ese rol.
 * - Lucía (creador) y Diego (visualizador) son de una entidad (Presidencia del Consejo de Ministros).
 * - Camila (creador) y Andrés (visualizador) son de una unidad ejecutora, la UE MINCETUR. Sus cuentas de registro son
 *   las de MINCETUR en el poblado (hoja «Cuentas SUNAT»).
 *
 * Son datos de ejemplo: no hay contraseñas reales ni se validan contra un servidor.
 */
export const CONTRASENA_DEMO = 'Demo-DGTP2026';

/**
 * Tag de las cuentas guardadas del login. PERSONALIZADO agrupa los usuarios armados solo para simular el proceso, que no
 * siguen la regla de un rol por usuario (hoy, el super usuario). Solo cambia dónde se ve en el login, no sus datos.
 */
export type AmbitoUsuario = 'DGTP' | 'ENTIDAD' | 'UE' | 'PERSONALIZADO';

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

/** Entidad de los usuarios de entidad: la Presidencia del Consejo de Ministros (PCM). El ámbito es solo la entidad, sin unidad ejecutora. */
const ENTIDAD_PCM = {
  entidad: 'Presidencia del Consejo de Ministros',
  entidadId: 'ent-pcm',
  entidadCodigo: '001',
  entidadSiglas: 'PCM',
  ue: null,
  ueId: null,
  ueSiglas: null,
  unidad: 'Oficina General de Administración',
  unidadSigla: 'OGA',
  unidadId: 'uo-pcm-oga',
  procedimiento: 'Asignación financiera',
  procedimientoCodigo: 'AF',
  nivelAmbito: 'PLIEGO' as const,
  entidadAmbitoId: 'amb-gn',
  entidadAmbitoCodigo: 'GN',
};

/**
 * Unidad ejecutora de los usuarios de UE: Ministerio de Comercio Exterior y Turismo (pliego 0035, UE SIAF-SP 1070),
 * con las cuentas de registro de MINCETUR del poblado (hoja «Cuentas SUNAT»: casinos y tragamonedas, VUCE).
 */
const UE_MINCETUR = {
  entidad: 'Ministerio de Comercio Exterior y Turismo',
  entidadId: 'ent-mincetur',
  entidadCodigo: '0035',
  entidadSiglas: 'MINCETUR',
  ue: '1070 - Dirección General de Administración',
  ueId: 'ue-mincetur-1070',
  ueSiglas: 'UE 1070',
  unidad: 'Oficina General de Administración',
  unidadSigla: 'OGA',
  unidadId: 'uo-mincetur-oga',
  procedimiento: 'Asignación financiera',
  procedimientoCodigo: 'AF',
  nivelAmbito: 'UE' as const,
  entidadAmbitoId: 'amb-gn',
  entidadAmbitoCodigo: 'GN',
};

function perfil(
  id: string,
  rolCodigo: 'CREADOR' | 'APROBADOR' | 'VISUALIZADOR',
  rol: string,
  perfilFuncional: string,
  contexto: typeof ENTIDAD | typeof ENTIDAD_PCM | typeof UE_MINCETUR = ENTIDAD,
): PerfilItem {
  return { id, ...contexto, rol, rolCodigo, perfilFuncional };
}

/** Permisos del creador autorizador: los del creador más `authorization.create` (RAUT). */
export const PERMISOS_CREADOR_AUTORIZADOR = [
  'document.create', 'document.edit', 'document.delete', 'document.verify', 'document.read',
  'chart_account.read', 'chart_account.create', 'authorization.create',
];

/** Permisos del validador de la DGTP: valida, observa o rechaza los formatos de entidad y UE; consulta el resto. */
export const PERMISOS_VALIDADOR = ['document.validate', 'document.observe', 'document.reject', 'document.read', 'chart_account.read'];

/** Permisos del visualizador: solo consulta. */
const PERMISOS_VISUALIZADOR = ['document.read', 'chart_account.read'];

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
    oculto: true,
    descripcion: 'Creador autorizador: crea y autoriza autorizaciones excepcionales',
    perfiles: [
      {
        ...perfil('perfil-rosa-autorizador', 'CREADOR', 'Creador', 'Creador autorizador'),
        permisos: PERMISOS_CREADOR_AUTORIZADOR,
      },
    ],
  },
  {
    id: 'usr-renato',
    dni: '42617385',
    email: 'dgtp-evaluador@mef.gob.pe',
    nombres: 'Renato',
    apellidoPaterno: 'Salinas',
    apellidoMaterno: 'Cárdenas',
    rol: 'Evaluador',
    ambito: 'DGTP',
    descripcion: 'Evaluador: valida los formatos de asignación financiera de las entidades y UE',
    perfiles: [
      {
        ...perfil('perfil-renato-validador', 'APROBADOR', 'Evaluador', 'Evaluador de asignación financiera'),
        // Valida, observa o rechaza los formatos de Asignación financiera Verificados de las entidades y UE.
        permisos: PERMISOS_VALIDADOR,
      },
    ],
  },
  {
    id: 'usr-sofia',
    dni: '46193827',
    email: 'dgtp-superusuario@mef.gob.pe',
    nombres: 'Sofía',
    apellidoPaterno: 'Ramírez',
    apellidoMaterno: 'Castillo',
    rol: 'Super usuario',
    ambito: 'PERSONALIZADO',
    descripcion: 'Super usuario: creador, evaluador y aprobador; cambia de perfil desde el menú de usuario',
    // Entra con el primer perfil (Creador).
    perfiles: [
      perfil('perfil-sofia-creador', 'CREADOR', 'Creador', 'Operador de cuentas bancarias'),
      {
        ...perfil('perfil-sofia-validador', 'APROBADOR', 'Evaluador', 'Evaluador de asignación financiera'),
        permisos: PERMISOS_VALIDADOR,
      },
      perfil('perfil-sofia-aprobador', 'APROBADOR', 'Aprobador', 'Aprobador de cuentas bancarias'),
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
    entidadCorta: 'Presidencia del Consejo de Ministros',
    descripcion: 'Creador de entidad: registra el formato de asignación financiera',
    perfiles: [perfil('perfil-lucia-creador', 'CREADOR', 'Creador', 'Creador de entidad', ENTIDAD_PCM)],
  },
  {
    id: 'usr-diego',
    dni: '47205319',
    email: 'entidad-visualizador@mef.gob.pe',
    nombres: 'Diego',
    apellidoPaterno: 'Paredes',
    apellidoMaterno: 'Salazar',
    rol: 'Visualizador',
    ambito: 'ENTIDAD',
    entidadCorta: 'Presidencia del Consejo de Ministros',
    descripcion: 'Visualizador de entidad: solo consulta, sin acciones',
    perfiles: [
      {
        ...perfil('perfil-diego-visualizador', 'VISUALIZADOR', 'Visualizador', 'Visualizador de entidad', ENTIDAD_PCM),
        permisos: PERMISOS_VISUALIZADOR,
      },
    ],
  },
  {
    id: 'usr-camila',
    dni: '44926317',
    email: 'ue-creador@mef.gob.pe',
    nombres: 'Camila',
    apellidoPaterno: 'Rojas',
    apellidoMaterno: 'Medina',
    rol: 'Creador',
    ambito: 'UE',
    entidadCorta: 'MINCETUR',
    descripcion: 'Creador de UE: registra el formato de asignación financiera',
    perfiles: [perfil('perfil-camila-creador', 'CREADOR', 'Creador', 'Creador de UE', UE_MINCETUR)],
  },
  {
    id: 'usr-andres',
    dni: '46581702',
    email: 'ue-visualizador@mef.gob.pe',
    nombres: 'Andrés',
    apellidoPaterno: 'Chávez',
    apellidoMaterno: 'Torres',
    rol: 'Visualizador',
    ambito: 'UE',
    entidadCorta: 'MINCETUR',
    descripcion: 'Visualizador de UE: solo consulta, sin acciones',
    perfiles: [
      {
        ...perfil('perfil-andres-visualizador', 'VISUALIZADOR', 'Visualizador', 'Visualizador de UE', UE_MINCETUR),
        permisos: PERMISOS_VISUALIZADOR,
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

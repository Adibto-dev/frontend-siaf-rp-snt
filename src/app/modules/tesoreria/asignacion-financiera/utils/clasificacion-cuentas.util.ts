import { CODIGOS_ANTERIORES_DGTP } from './codigos-anteriores-dgtp.data';
import type { TextFieldOption } from '../../../../shared/ui/text-field/text-field.component';
import { BENEFICIARIOS_RECAUDACION, BeneficiarioRecaudacion } from './beneficiarios-recaudacion.data';
import { conceptoPorId } from '../models/catalogo-conceptos.data';
import { CUENTAS_POBLADO, CuentaPoblado } from './cuentas-poblado.data';

/**
 * Datos de prueba para filtrar las cuentas de registros en el panel de selección (Figma 789:67652): fuente y subfuente
 * (panel de origen), grupo, subgrupo y ubicación geográfica (panel de destino). Se derivan del ID correlativo, así siempre dan lo mismo y no cambian la forma de `mock-db`.
 */
export interface ClasificacionCuenta {
  fuente: string;
  /** Vacía en las fuentes 1 a 4. */
  subfuente: string;
  /** Solo bajo la subfuente 18. */
  concepto: string;
  grupo: string;
  subgrupo: string;
  /** Área: quinto dígito del Clasificador Institucional, bajo el sub grupo («1 - Entidades Captadoras»). */
  area: string;
  departamento: string;
  provincia: string;
  distrito: string;
  /** Nombre de la entidad (pliego) del Clasificador Institucional: «Gobierno Regional de Cusco». */
  entidad: string;
  /** Beneficiario para filtrar: código de la entidad (4 dígitos) y nombre, «0447 - Gobierno Regional de Cusco». */
  beneficiario: string;
}

const POR_ID_RECAUDACION = new Map(BENEFICIARIOS_RECAUDACION.map((b) => [b.id, b]));

/** Beneficiario de la recaudación de la cuenta (ID 1 a 81 del poblado), o `undefined` si es una cuenta generada. */
export function beneficiarioRecaudacion(idCorrelativo: string): BeneficiarioRecaudacion | undefined {
  const n = Number(idCorrelativo) || 0;
  return n < 100 ? POR_ID_RECAUDACION.get(n) : undefined;
}

/**
 * Grupo, subgrupo y área de cada ámbito (5 primeros dígitos del Clasificador Institucional,
 * `PRY-000-data-demos/data/01-clasificador-institucional/jerarquia.json`).
 */
const AMBITOS: Record<string, [string, string, string]> = {
  '11111': ['1 - Gobierno Central', '1 - Gobierno Nacional', '1 - Poder Ejecutivo'],
  '11114': ['1 - Gobierno Central', '1 - Gobierno Nacional', '4 - Organismos Autónomos'],
  '11121': ['1 - Gobierno Central', '2 - Fondo de Seguridad Social', '1 - Seguro Social'],
  '11131': ['1 - Gobierno Central', '3 - Extrapresupuestario', '1 - Entidades Captadoras'],
  '11211': ['2 - Instancias Descentralizadas', '1 - Gobierno Regional', '1 - Gobiernos Regionales'],
  '11221': ['2 - Instancias Descentralizadas', '2 - Gobierno Local', '1 - Gobiernos Locales'],
};

/**
 * Clasificación de una cuenta de la hoja SUNAT. Poblado base (2026-12-28, duda 13 abierta): manda el poblado. El código
 * del Clasificador Institucional es el de la entidad y UE en la hoja DATA, y de él salen grupo, subgrupo y área. Ya no
 * se aplica el Clasificador Institucional preliminar a ZOFRATACNA, SUNAT, las DIRESA ni el Ministerio Público.
 * Sin fuente de financiamiento ni concepto.
 */
function clasificacionRecaudacion(b: BeneficiarioRecaudacion): ClasificacionCuenta {
  const [grupo, subgrupo, area] = AMBITOS[b.codigoClasificador.slice(0, 5)] ?? AMBITOS['11111'];
  return {
    fuente: '', subfuente: '', concepto: '', grupo, subgrupo, area, departamento: b.departamento, provincia: '', distrito: '',
    entidad: b.entidad, beneficiario: entidadClasificador(b.codigoClasificador, b.entidad),
  };
}

/** Cuentas de registro de la muestra del poblado (hoja DATA) y las sintéticas, por ID correlativo. */
const POR_ID_POBLADO = new Map(CUENTAS_POBLADO.map((c) => [c.id, c]));

/** Cuenta de la muestra del poblado (o sintética) con ese ID, o `undefined`. */
export function cuentaPoblado(idCorrelativo: string): CuentaPoblado | undefined {
  return POR_ID_POBLADO.get(idCorrelativo);
}

const SIN_CLASIFICACION: ClasificacionCuenta = {
  fuente: '', subfuente: '', concepto: '', grupo: '', subgrupo: '', area: '', departamento: '', provincia: '', distrito: '', entidad: '', beneficiario: '',
};

/**
 * Un solo nombre por código de entidad (2026-12-18): el poblado y los beneficiarios de recaudación escriben distinto la
 * misma entidad («M. DE CULTURA» / «MINISTERIO DE CULTURA»). Vale el nombre más frecuente en el poblado.
 */
let nombresPorCodigo: Map<string, string> | null = null;
function unaEntidadPorCodigo(valor: string): string {
  if (!nombresPorCodigo) {
    // El nombre más frecuente de cada código: el de la entidad, no el de una dependencia suya (CONABI → PCM).
    const cuentas = new Map<string, Map<string, number>>();
    for (const c of CUENTAS_POBLADO) {
      const [codigo, ...nombre] = (c.beneficiario ?? '').split(' - ');
      if (!codigo || !nombre.length) continue;
      const porNombre = cuentas.get(codigo) ?? new Map<string, number>();
      porNombre.set(nombre.join(' - '), (porNombre.get(nombre.join(' - ')) ?? 0) + 1);
      cuentas.set(codigo, porNombre);
    }
    nombresPorCodigo = new Map([...cuentas].map(([codigo, porNombre]) => [codigo, [...porNombre].sort((x, y) => y[1] - x[1])[0][0]]));
  }
  const [codigo, ...nombre] = valor.split(' - ');
  const oficial = nombresPorCodigo.get(codigo);
  return oficial ? `${codigo} - ${oficial}` : valor;
}

/** Clasificación de la cuenta: la del poblado (hoja DATA o SUNAT); vacía si el ID no existe. */
export function clasificacionDe(idCorrelativo: string): ClasificacionCuenta {
  const recaudacion = beneficiarioRecaudacion(idCorrelativo);
  if (recaudacion) return clasificacionRecaudacion(recaudacion);
  const c = cuentaPoblado(idCorrelativo);
  if (!c) return SIN_CLASIFICACION;
  const { fuente, subfuente, concepto, grupo, subgrupo, area, departamento, provincia, distrito, entidad, beneficiario } = c;
  return { fuente, subfuente, concepto, grupo, subgrupo, area, departamento, provincia, distrito, entidad, beneficiario: unaEntidadPorCodigo(beneficiario) };
}

/**
 * Nombre (descripción) de la cuenta de registro: el recurso (concepto, sub fuente o fuente) y la entidad, p. ej.
 * «Canon Minero – MUNICIPALIDAD PROVINCIAL DE AREQUIPA». El poblado no trae descripción: se arma con sus datos.
 */
export function nombreCuentaRegistro(idCorrelativo: string): string {
  const c = clasificacionDe(idCorrelativo);
  const recurso = (c.concepto || c.subfuente || c.fuente).split(' - ').slice(1).join(' - ');
  return recurso ? `${recurso} – ${c.entidad}` : c.entidad;
}

/**
 * Sector, Subsector, Grupo, Subgrupo y Área del Clasificador Institucional (5 dígitos): 11111 Poder Ejecutivo,
 * 11121 Seguro Social, 11211 Gobiernos Regionales y 11221 Gobiernos Locales.
 */
const AMBITO: Record<string, string> = {
  '1 - Gobierno Nacional': '11111',
  '2 - Fondo de Seguridad Social': '11121',
  '1 - Gobierno Regional': '11211',
  '2 - Gobierno Local': '11221',
};

/**
 * Sector, subsector, grupo, subgrupo y área (5 dígitos) de cada área del Clasificador Institucional preliminar
 * (2026-09-25): 11111 Poder Ejecutivo, 11114 Organismos Autónomos, 11131 Entidades Captadoras, etc.
 */
const AMBITO_POR_AREA: Record<string, string> = {
  '1 - Poder Ejecutivo': '11111',
  '4 - Organismos Autónomos': '11114',
  '1 - Seguro Social': '11121',
  '1 - Entidades Captadoras': '11131',
  '1 - Gobiernos Regionales': '11211',
  '1 - Gobiernos Locales': '11221',
  '2 - Organismos Públicos de los Gobiernos Regionales': '11232',
};

/**
 * Código de la entidad en el Clasificador Institucional (12 dígitos): ámbito (5) · entidad (4) · «000» (el pliego).
 * SUNAT: 11131 · 0057 · 000 → 111310057000.
 */
/**
 * Nombre de las entidades del poblado en el Clasificador Institucional preliminar (2026-09-25), por su código. SUNAT
 * (111310057000) no figura en Entidades Captadoras: se toma su nombre de 111110057000.
 */
const NOMBRE_CLASIFICADOR: Record<string, string> = {
  '111110001000': 'PRESIDENCIA DEL CONSEJO DE MINISTROS',
  '111110003000': 'M. DE CULTURA',
  '111110005000': 'M. DEL AMBIENTE',
  '111110007000': 'M. DEL INTERIOR',
  '111110008000': 'M. DE RELACIONES EXTERIORES',
  '111110009000': 'M. DE ECONOMIA Y FINANZAS',
  '111110011000': 'M. DE SALUD',
  '111110012000': 'M. DE TRABAJO Y PROMOCION DEL EMPLEO',
  '111110016000': 'M. DE ENERGIA Y MINAS',
  '111110026000': 'M. DE DEFENSA',
  '111110035000': 'MINISTERIO DE COMERCIO EXTERIOR Y TURISMO',
  '111110036000': 'MINISTERIO DE TRANSPORTES Y COMUNICACIONES',
  '111110038000': 'MINISTERIO DE LA PRODUCCION',
  '111110072000': 'SUPERINTENDENCIA NACIONAL DE CONTROL DE SERVICIOS DE SEGURIDAD, ARMAS, MUNICIONES Y EXPLOSIVOS DE USO CIVIL',
  '111110073000': 'SUPERINTENDENCIA NACIONAL DE MIGRACIONES',
  '111110135000': 'SEGURO INTEGRAL DE SALUD',
  '111110160000': 'SERVICIO NACIONAL DE SANIDAD AGRARIA - SENASA',
  '111110165000': 'SERVICIO NACIONAL FORESTAL Y DE FAUNA SILVESTRE - SERFOR',
  '111110183000': 'INSTITUTO NACIONAL DE DEFENSA DE LA COMPETENCIA Y DE LA PROTECCION DE LA PROPIEDAD INTELECTUAL',
  '111110205000': 'SERVICIO NACIONAL DE CAPACITACION PARA LA INDUSTRIA DE LA CONSTRUCCION',
  '111110214000': 'AUTORIDAD PORTUARIA NACIONAL',
  '111110220000': 'INSTITUTO PERUANO DE ENERGIA NUCLEAR',
  '111110243000': 'AUTORIDAD NACIONAL DE SANIDAD E INOCUIDAD EN PESCA Y ACUICULTURA - SANIPES',
  '111110342000': 'INSTITUTO PERUANO DEL DEPORTE',
  '111140022000': 'MINISTERIO PUBLICO',
  '111310057000': 'SUPERINTENDENCIA NACIONAL DE ADUANAS Y DE ADMINISTRACION TRIBUTARIA',
  '112110443000': 'GOBIERNO REGIONAL DEL DEPARTAMENTO DE AREQUIPA',
  '112110457000': 'GOBIERNO REGIONAL DEL DEPARTAMENTO DE PIURA',
  '112110464000': 'GOBIERNO REGIONAL DE LA PROVINCIA CONSTITUCIONAL DEL CALLAO',
  '112320001000': 'COMITE DE ADMINISTRACION DE LA ZONA FRANCA DE TACNA - ZOFRATACNA',
};

export function codigoClasificador(subgrupo: string, area: string, pliego: string): string {
  return `${AMBITO_POR_AREA[area] ?? AMBITO[subgrupo] ?? '11111'}${pliego.padStart(4, '0')}000`;
}

/** Entidad para el filtro: «111310057000 - SUPERINTENDENCIA NACIONAL DE ADUANAS…», con el nombre del clasificador. */
function entidadClasificador(codigo: string, respaldo: string): string {
  return unaEntidadPorCodigo(`${codigo} - ${NOMBRE_CLASIFICADOR[codigo] ?? respaldo}`);
}

/**
 * Código del beneficiario (titular de la cuenta en el Clasificador Institucional): la entidad, 4 dígitos, el segundo
 * segmento del número de cuenta. Ej.: «0443» (Gobierno Regional de Arequipa).
 */
export function codigoBeneficiario(idCorrelativo: string): string {
  const recaudacion = beneficiarioRecaudacion(idCorrelativo);
  if (recaudacion) return recaudacion.codigoEntidad;
  return cuentaPoblado(idCorrelativo)?.pliego ?? '';
}

/**
 * Número de la cuenta de registro sin el secuencial, con sus segmentos separados por espacio y solo un punto entre
 * fuente y subfuente: ámbito (5) · entidad (4) · UE (3) · fuente.subfuente · acreedor (3) · convenio (6).
 * Ej.: «11211 0443 001 5.18 000 000000». Las del poblado traen su número; aquí solo se quita el secuencial.
 */
export function prefijoCuentaRegistro(idCorrelativo: string): string {
  const recaudacion = beneficiarioRecaudacion(idCorrelativo);
  if (recaudacion) {
    const cod = recaudacion.codigoClasificador;
    return [cod.slice(0, 5), cod.slice(5, 9), cod.slice(9, 12), '0.00', '000', '000000'].join(' ');
  }
  return (cuentaPoblado(idCorrelativo)?.numero ?? '').split(' ').slice(0, 6).join(' ');
}

/**
 * Pone el número completo a cada cuenta. Las del poblado llevan su número tal cual (el secuencial es el del poblado);
 * las de la recaudación, su prefijo más un secuencial de 2 dígitos correlativo (01, 02…) entre las que comparten
 * prefijo, en el orden de su ID. Así ningún número se repite.
 */
export function numerarCuentasRegistro<T extends { idCorrelativo: string }>(cuentas: T[]): (T & { numero: string })[] {
  const usados = new Map<string, number>();
  const numeros = new Map<string, string>();
  for (const c of [...cuentas].sort((a, b) => a.idCorrelativo.localeCompare(b.idCorrelativo))) {
    const propio = cuentaPoblado(c.idCorrelativo)?.numero;
    if (propio) {
      numeros.set(c.idCorrelativo, propio);
      continue;
    }
    const prefijo = prefijoCuentaRegistro(c.idCorrelativo);
    const sec = (usados.get(prefijo) ?? 0) + 1;
    usados.set(prefijo, sec);
    numeros.set(c.idCorrelativo, `${prefijo} ${String(sec).padStart(2, '0')}`);
  }
  return cuentas.map((c) => ({ ...c, numero: numeros.get(c.idCorrelativo)! }));
}

/** Código de un valor «2 - Instancias Descentralizadas» → «2». */
export function codigo(valor: string): string {
  return valor.split(' - ')[0];
}

/**
 * Un destino de la asignación debe tener la misma Fuente y Sub fuente que la cuenta de origen y, si el origen tiene
 * Concepto, el mismo Concepto (propuesta, duda 66 para la DGTP). Un origen sin concepto no restringe por concepto.
 * Sin origen, toda cuenta es compatible.
 */
export function mismaFuente(origen: string, destino: string): boolean {
  if (!origen) return true;
  const o = clasificacionDe(origen);
  const d = clasificacionDe(destino);
  return o.fuente === d.fuente && o.subfuente === d.subfuente && (!o.concepto || o.concepto === d.concepto);
}

/**
 * Conceptos del catálogo (por ID) que corresponden a cada cuenta (2026-12-30). El poblado usa otros códigos en la 5.18, por
 * eso la equivalencia es por nombre: 7 Regalía Minera es el 208. No están en el catálogo: 5 Canon Forestal. FONCOMUN no
 * distingue RPIF de PF MML en el poblado: sus cuentas valen para los dos. Las demás sub fuentes no traen concepto.
 */
const CATALOGO_POR_CONCEPTO_518: Record<string, string[]> = {
  '1': ['15'], '2': ['16'], '3': ['17'], '4': ['18'], '6': ['20'], '7': ['14'], '8': ['24'], '9': ['22'], '10': ['23'],
};
const CATALOGO_POR_SUBFUENTE: Record<string, string[]> = { '5.07': ['2', '4'], '5.15': ['25'] };

/** La cuenta es del concepto financiero (definición del usuario, 2026-12-30). Una cuenta sin concepto no es de ninguno. */
export function esDelConcepto(idCorrelativo: string, conceptoId: string | null | undefined): boolean {
  if (!conceptoPorId(conceptoId)) return false;
  const { concepto } = clasificacionDe(idCorrelativo);
  const fuente = codigoFuente(idCorrelativo);
  const ids = fuente === '5.18' ? CATALOGO_POR_CONCEPTO_518[codigo(concepto)] : CATALOGO_POR_SUBFUENTE[fuente];
  return !!ids?.includes(conceptoId!);
}

/**
 * Entidades (código de 4 dígitos) cuya UE pide lo que la SUNAT recaudó para ella (definición del usuario, 2026-12-30): el
 * origen es una de sus cuentas del poblado SUNAT, sin fuente de financiamiento, y el destino, sus cuentas con fuente.
 * Hoy solo MINCETUR.
 */
const ENTIDADES_ORIGEN_SUNAT = ['0035'];

/** Código de la entidad si su Asignación sale de sus cuentas SUNAT; vacío si no. En Deducción no aplica. */
export function entidadOrigenSunat(codigoEntidad: string | null | undefined, tipoDestino: string | null | undefined): string {
  return codigoEntidad && tipoDestino !== 'DD' && ENTIDADES_ORIGEN_SUNAT.includes(codigoEntidad) ? codigoEntidad : '';
}

/** Cuenta del poblado SUNAT (sin fuente de financiamiento) de esa entidad. */
export function esCuentaSunatDe(idCorrelativo: string, codigoEntidad: string): boolean {
  return beneficiarioRecaudacion(idCorrelativo)?.codigoEntidad === codigoEntidad;
}

/**
 * La cuenta puede ir en la lista de la solicitud: la del concepto financiero o, si la entidad usa sus cuentas SUNAT
 * (`entidadSunat`), una cuenta suya con fuente de financiamiento; ahí el concepto es opcional y, si se elige, también filtra.
 */
export function admiteEnLista(idCorrelativo: string, conceptoId: string | null | undefined, entidadSunat = ''): boolean {
  if (!entidadSunat) return esDelConcepto(idCorrelativo, conceptoId);
  const c = cuentaPoblado(idCorrelativo);
  return !!c?.fuente && c.pliego === entidadSunat && (!conceptoId || esDelConcepto(idCorrelativo, conceptoId));
}

/** El concepto tiene cuentas de registro en la demo, en alguna moneda. */
export function conceptoTieneCuentas(conceptoId: string): boolean {
  return [...Object.values(CATALOGO_POR_CONCEPTO_518), ...Object.values(CATALOGO_POR_SUBFUENTE)].some((ids) => ids.includes(conceptoId));
}

/** Código de fuente y subfuente separados por punto: «5.18»; las fuentes sin subfuente, solo «1». */
export function codigoFuente(idCorrelativo: string): string {
  const c = clasificacionDe(idCorrelativo);
  return [c.fuente, c.subfuente].filter(Boolean).map(codigo).join('.');
}

/** «0443 - Gobierno Regional de … / UE 001»: entidad titular y unidad ejecutora de la cuenta (código del Clasificador). */
export function entidadUe(id: string): string {
  const [, entidad = '', ue = ''] = prefijoCuentaRegistro(id).split(' ');
  return `${entidad} - ${clasificacionDe(id).entidad} / UE ${ue}`;
}

/**
 * Concepto de las sub fuentes cuyas cuentas no traen código de concepto (2026-12-30): 5.07 con el nombre del poblado y
 * 5.15 con su único concepto del catálogo reducido. Solo se muestra: no cambia los filtros ni las reglas.
 */
const CONCEPTO_POR_SUBFUENTE: Record<string, string> = {
  '5.07': 'Fondo de Compensación Municipal',
  '5.15': 'FONCOR',
};

/** Concepto de la cuenta, solo el nombre («Canon Minero»); «—» si no tiene. Es un dato de la cuenta, no un filtro. */
export function nombreConcepto(idCorrelativo: string): string {
  const concepto = clasificacionDe(idCorrelativo).concepto;
  return concepto ? concepto.split(' - ').slice(1).join(' - ') : (CONCEPTO_POR_SUBFUENTE[codigoFuente(idCorrelativo)] ?? '—');
}

/** «5 - Recursos Determinados / 15 - Fondo de Compensación Regional – FONCOR»: fuente y subfuente de una cuenta. */
export function textoFuenteSubfuente(idCorrelativo: string): string {
  const c = clasificacionDe(idCorrelativo);
  return [c.fuente, c.subfuente].filter(Boolean).join(' / ');
}

/** Una parte del recurso como etiqueta codificada: «Concepto» · «1» · «Canon Minero». */
export interface ParteRecurso {
  rotulo: 'Fuente' | 'Sub fuente' | 'Concepto';
  codigo: string;
  nombre: string;
}

/** Fuente, sub fuente y concepto de la cuenta (los que tenga), para explicar por qué un destino es compatible. */
export function partesRecurso(idCorrelativo: string): ParteRecurso[] {
  const c = clasificacionDe(idCorrelativo);
  const parte = (rotulo: ParteRecurso['rotulo'], valor: string): ParteRecurso[] =>
    valor ? [{ rotulo, codigo: codigo(valor), nombre: valor.split(' - ').slice(1).join(' - ') }] : [];
  return [...parte('Fuente', c.fuente), ...parte('Sub fuente', c.subfuente), ...parte('Concepto', c.concepto)];
}

/** Recurso completo de la cuenta, con el concepto si lo tiene: «5 - … / 18 - … / 1 - Canon Minero». */
export function textoRecurso(idCorrelativo: string): string {
  const c = clasificacionDe(idCorrelativo);
  return [c.fuente, c.subfuente, c.concepto].filter(Boolean).join(' / ');
}



/** Valores del panel «Filtros»: vacío = sin filtrar. */
export interface FiltrosCuenta {
  /**
   * Búsqueda por texto en el nombre (descripción) de la cuenta de registro: «canon», «FONCOR». Es la alternativa
   * sugerida al Concepto; depende de cómo se escribió el nombre (genérico o abreviado, la cuenta no aparece).
   */
  descripcionFuente: string;
  /**
   * Búsqueda por texto en el nombre de la entidad (beneficiario): campo abierto, porque una entidad puede tener varios
   * beneficiarios. «salud» encuentra el Ministerio de Salud y las DIRESA.
   */
  descripcionEntidad: string;
  fuente: string;
  subfuente: string;
  concepto: string;
  grupo: string;
  subgrupo: string;
  area: string;
  departamento: string;
  provincia: string;
  /** Distrito: selección múltiple, unidos con `SEPARADOR_FILTRO` como la Entidad. */
  distrito: string;
  /**
   * Entidad (beneficiario: código y nombre): selección múltiple; las elegidas van unidas con `SEPARADOR_FILTRO` y la
   * cuenta cumple si es de cualquiera de ellas.
   */
  beneficiario: string;
}

export const FILTROS_VACIOS: FiltrosCuenta = { beneficiario: '', descripcionFuente: '', descripcionEntidad: '', fuente: '', subfuente: '', concepto: '', grupo: '', subgrupo: '', area: '', departamento: '', provincia: '', distrito: '' };

/** Texto en minúsculas y sin tildes, para comparar búsquedas. */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Cumple los filtros elegidos (vacío = sin filtrar). La descripción se busca en el nombre de la cuenta de registro
 * (`nombre`; por defecto, el de prueba de su ID).
 */
export function cumpleFiltros(idCorrelativo: string, f: FiltrosCuenta, nombre = nombreCuentaRegistro(idCorrelativo)): boolean {
  const c = clasificacionDe(idCorrelativo);
  const texto = normalizar(f.descripcionFuente);
  if (texto && !normalizar(nombre).includes(texto)) return false;
  const entidad = normalizar(f.descripcionEntidad);
  if (entidad && !normalizar(c.beneficiario).includes(entidad)) return false;
  return (Object.keys(f) as (keyof FiltrosCuenta)[])
    .filter((campo) => campo !== 'descripcionFuente' && campo !== 'descripcionEntidad')
    .every((campo) =>
      !f[campo] || (FILTROS_MULTIPLES.includes(campo) ? valoresFiltro(f[campo]).includes(c[campo as keyof ClasificacionCuenta]) : c[campo as keyof ClasificacionCuenta] === f[campo]),
    );
}

/** Filtros de selección múltiple (con casillas): la cuenta cumple si coincide con cualquiera de los elegidos. */
export const FILTROS_MULTIPLES: (keyof FiltrosCuenta)[] = ['beneficiario', 'distrito', 'concepto'];

/** Separador de los valores de un filtro de selección múltiple (Entidad, Distrito, Concepto). */
export const SEPARADOR_FILTRO = '|';

/** Valores elegidos en un filtro de selección múltiple. */
export function valoresFiltro(valor: string): string[] {
  return valor ? valor.split(SEPARADOR_FILTRO) : [];
}

/** Campo que, al cambiar, limpia los que dependen de él. */
/** Sub grupo con el que se habilita la ubicación geográfica en los filtros de destino. */
export const SUBGRUPO_GOBIERNOS_LOCALES = '2 - Gobierno Local';

export const DEPENDIENTES: Partial<Record<keyof FiltrosCuenta, (keyof FiltrosCuenta)[]>> = {
  fuente: ['subfuente', 'concepto'],
  subfuente: ['concepto'],
  grupo: ['subgrupo', 'area', 'departamento', 'provincia', 'distrito'],
  subgrupo: ['area', 'departamento', 'provincia', 'distrito'],
  departamento: ['provincia', 'distrito'],
  provincia: ['distrito'],
};

/**
 * Opciones de un filtro: los valores de las cuentas del panel que cumplen **todos los demás filtros** elegidos (búsqueda
 * por facetas, 2026-12-10): al elegir una Fuente, Grupo y Ubicación muestran solo valores con cuentas de esa fuente, y
 * así con cada filtro. No cuentan el propio campo ni los que dependen de él (si no, una lista se reduciría a su propio
 * valor). El buscador de la tabla no acota las opciones. Beneficiario lo arma quien lo usa (ver traslado).
 */
export function opcionesFiltro(ids: string[], f: FiltrosCuenta, campo: keyof ClasificacionCuenta & keyof FiltrosCuenta): TextFieldOption[] {
  const otros: FiltrosCuenta = { ...f, [campo]: '' };
  for (const dep of DEPENDIENTES[campo] ?? []) otros[dep] = '';
  const valores = new Set(ids.filter((id) => cumpleFiltros(id, otros)).map((id) => clasificacionDe(id)[campo]).filter(Boolean));
  return [...valores].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })).map((v) => ({ label: v, value: v }));
}

const MINUSCULAS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'para', 'por', 'a']);

/**
 * Nombre en tipo título para leerlo mejor en pantalla (el poblado viene en MAYÚSCULAS): «M. DE ECONOMIA Y FINANZAS» →
 * «M. de Economia y Finanzas». Solo cambia cómo se ve; el dato se guarda tal cual. Un nombre que ya trae minúsculas no
 * se toca.
 */
export function nombreLegible(nombre: string): string {
  if (nombre !== nombre.toUpperCase()) return nombre;
  return nombre
    .toLowerCase()
    .split(' ')
    .map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(' ');
}

/** Nombre de cada filtro en las etiquetas de «Filtros aplicados» del panel (el mismo rótulo que su campo). */
const ETIQUETAS_FILTRO: Record<keyof FiltrosCuenta, string> = {
  descripcionFuente: 'Descripción',
  descripcionEntidad: 'Nombre de entidad',
  fuente: 'Fuente',
  subfuente: 'Sub fuente',
  concepto: 'Concepto',
  grupo: 'Grupo',
  subgrupo: 'Sub grupo',
  area: 'Área',
  beneficiario: 'Entidad',
  departamento: 'Departamento',
  provincia: 'Provincia',
  distrito: 'Distrito',
};

/** Orden de las etiquetas: el del formulario de filtros. */
const ORDEN_ETIQUETAS: (keyof FiltrosCuenta)[] = [
  'descripcionFuente', 'fuente', 'subfuente', 'concepto', 'grupo', 'subgrupo', 'area', 'beneficiario', 'descripcionEntidad',
  'departamento', 'provincia', 'distrito',
];

/** Etiquetas de los filtros aplicados (`siaf-consultas-filtros-chips`): una por campo con valor, con su `key`. */
export function etiquetasDeFiltros(f: FiltrosCuenta): { key: keyof FiltrosCuenta; label: string; values: string[] }[] {
  return ORDEN_ETIQUETAS.filter((campo) => !!f[campo].trim()).map((campo) => ({
    key: campo,
    label: ETIQUETAS_FILTRO[campo],
    // El concepto se muestra sin su código, como en su lista.
    values: valoresEtiqueta(campo, f[campo]),
  }));
}

function valoresEtiqueta(campo: keyof FiltrosCuenta, valor: string): string[] {
  const valores = FILTROS_MULTIPLES.includes(campo) ? valoresFiltro(valor) : [valor];
  return campo === 'concepto' ? valores.map((v) => v.split(' - ').slice(1).join(' - ') || v) : valores;
}

/** Quita un filtro y los que dependen de él (Fuente → Sub fuente → Concepto…), como al cambiarlo en el formulario. */
export function quitarFiltro(f: FiltrosCuenta, campo: keyof FiltrosCuenta): FiltrosCuenta {
  return { ...f, [campo]: '', ...Object.fromEntries((DEPENDIENTES[campo] ?? []).map((d) => [d, ''])) };
}

/**
 * Código anterior DGTP (Sec. ejecutora del SIAF-SP) de la cuenta; '' si no tiene (dato opcional). Es un dato de cada
 * cuenta, no de la entidad: el MEF tiene cuentas en las UE 5000, 1439 y 47. Sale de la fila del poblado (hoja SUNAT o
 * DATA); si la cuenta no lo trae, se usa el de su entidad (`CODIGOS_ANTERIORES_DGTP`).
 */
export function codigoAnteriorDgtp(idCorrelativo: string): string {
  const propio = beneficiarioRecaudacion(idCorrelativo)?.codigoUeSiafSp ?? cuentaPoblado(idCorrelativo)?.ueSiafSp;
  if (propio) return propio;
  const [ambito, entidad, ue] = prefijoCuentaRegistro(idCorrelativo).split(' ');
  return CODIGOS_ANTERIORES_DGTP[`${ambito ?? ''}${entidad ?? ''}${ue ?? ''}`] ?? '';
}

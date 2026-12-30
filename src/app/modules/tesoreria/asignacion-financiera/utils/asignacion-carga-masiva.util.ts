import { ABREVIATURAS } from '../../../../shared/utils/abreviaturas.util';
import { redondear } from '../../saldos-iniciales/models/saldo-inicial.model';
import { libroExcel } from '../../saldos-iniciales/utils/saldos-carga-masiva.util';
import { EXCEL_COLORES, estilarCabecera, estilarCuerpo } from '../../../../shared/utils/excel-siaf.util';
import type { LibretaSaldo } from '../../traspasos-cuentas-registros/models/traslado.model';
import { conceptoPorId } from '../models/catalogo-conceptos.data';
import { codigoFuente, entidadUe, admiteEnLista, nombreConcepto } from './clasificacion-cuentas.util';

/**
 * Carga masiva de la asignación financiera: un Excel con una fila por cuenta de destino (ID correlativo e importe a
 * asignar). La plantilla precargada trae las cuentas de registro elegidas, en el mismo orden que la tabla de destinos:
 * la cuenta de registro con su fuente de financiamiento y concepto (sin el Clasificador Institucional, 2026-12-10).
 */

/**
 * Cabecera en dos filas. Columnas: Cuenta de registro (A ID correlativo · B Número · C Descripción) · D Entidad / UE ·
 * E FF/SUB FF (p. ej. 5.18) · F Concepto · G Importe a asignar (amarillo: lo llena el usuario).
 */
const COLUMNAS = { idCorrelativo: 1, importe: 7 } as const;
const TOTAL_COLUMNAS = 7;
const PRIMERA_FILA = 3;
const MAX_ERRORES = 10;
export const MAX_FILAS_ASIGNACION = 500;

/** Hoja «Instrucciones» de la plantilla: breve; solo se llenan las celdas amarillas. */
const INSTRUCCIONES = [
  'Carga masiva de cuentas de destino · Asignación Financiera',
  '',
  '1. Llene solo las celdas en amarillo (Importe a asignar): número mayor a 0, hasta 2 decimales.',
  '2. Las filas con importe 0 o vacío se ignoran. No modifique las demás columnas.',
  '3. La suma no debe superar el saldo de la cuenta de origen.',
  `4. Máximo ${MAX_FILAS_ASIGNACION} filas. Guarde en XLSX y súbalo desde «Carga masiva»; reemplaza los destinos actuales.`,
];

const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function descargar(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}

/** Plantilla vacía (solo cabecera) o precargada con las cuentas de destino posibles e importe 0. */
export async function descargarPlantillaAsignacion(destinos: LibretaSaldo[]): Promise<string> {
  const Workbook = await libroExcel();
  const libro = new Workbook();
  const hoja = libro.addWorksheet('Plantilla');
  const importeTitulo = ABREVIATURAS.importeAsignar.termino;
  // «Cuenta de registro» agrupa ID, Número y Descripción; las demás columnas ocupan las dos filas de la cabecera.
  hoja.addRow(['Cuenta de registro', '', '', 'Entidad / UE', ABREVIATURAS.fuenteFinanciamiento.abreviatura, 'Concepto', importeTitulo]);
  hoja.addRow([ABREVIATURAS.idCorrelativo.termino, 'Número', 'Descripción', '', '', '', '']);
  hoja.mergeCells('A1:C1');
  ['D', 'E', 'F', 'G'].forEach((c) => hoja.mergeCells(`${c}1:${c}2`));
  // Formato SIAF (excel-siaf.util): cabecera azul de un solo color y cuerpo con bordes grises.
  estilarCabecera(hoja, [1, 2], TOTAL_COLUMNAS);
  [16, 32, 40, 48, 26, 36, 22].forEach((ancho, i) => (hoja.getColumn(i + 1).width = ancho));
  for (const l of destinos) {
    hoja.addRow([l.idCorrelativo, l.numero, l.descripcion, entidadUe(l.idCorrelativo), codigoFuente(l.idCorrelativo), nombreConcepto(l.idCorrelativo), 0]);
  }
  // El ID como texto: Excel no le quita los ceros a la izquierda.
  hoja.getColumn(COLUMNAS.idCorrelativo).numFmt = '@';
  hoja.getColumn(COLUMNAS.importe).numFmt = '#,##0.00';
  estilarCuerpo(hoja, 3, hoja.rowCount, TOTAL_COLUMNAS);
  // Lo único que llena el usuario: Importe a asignar, en amarillo.
  for (let n = PRIMERA_FILA; n <= hoja.rowCount; n++) {
    hoja.getCell(n, COLUMNAS.importe).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORES.editable } };
  }
  hoja.views = [{ state: 'frozen', ySplit: 2 }];

  // La carga lee solo la primera hoja: las instrucciones van en la segunda.
  const instrucciones = libro.addWorksheet('Instrucciones');
  instrucciones.getColumn(1).width = 110;
  INSTRUCCIONES.forEach((t) => instrucciones.addRow([t]));
  instrucciones.getRow(1).font = { bold: true, size: 12 };
  const buffer = await libro.xlsx.writeBuffer();
  const nombre = destinos.length ? 'Plantilla_asignacion_financiera_precargada.xlsx' : 'Plantilla_asignacion_financiera.xlsx';
  descargar(new Blob([buffer], { type: TIPO_XLSX }), nombre);
  return nombre;
}

export interface DestinoCargado {
  destino: string;
  importe: number;
}

export interface ResultadoCargaAsignacion {
  destinos: DestinoCargado[];
  errores: string[];
}

function texto(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'object') {
    const v = valor as { richText?: { text: string }[]; result?: unknown; text?: string };
    if (v.richText) return v.richText.map((t) => t.text).join('').trim();
    if ('result' in v) return texto(v.result);
    if (v.text) return String(v.text).trim();
  }
  return String(valor).trim();
}

function importe(valor: unknown): number | null {
  if (typeof valor === 'number') return valor;
  const t = texto(valor).replace(/,/g, '');
  if (!t) return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/**
 * Lee el Excel: cada fila con importe mayor a cero es un destino. Revisa que la cuenta exista en la cuenta bancaria,
 * que no sea la de origen, que sea del concepto financiero, que no se repita y que el importe sea un número positivo.
 * Con `entidadSunat`, en lugar del concepto se exige una cuenta de esa entidad con fuente de financiamiento.
 * En Deducción, `sinSaldo` trae las cuentas de origen sin saldo: no admiten importe. Con un error no carga nada.
 */
export async function leerPlantillaAsignacion(archivo: File, libretas: LibretaSaldo[], origen: string, concepto: string, sinSaldo: string[] = [], entidadSunat = ''): Promise<ResultadoCargaAsignacion> {
  const errores: string[] = [];
  const destinos: DestinoCargado[] = [];
  try {
    const Workbook = await libroExcel();
    const libro = new Workbook();
    await libro.xlsx.load(await archivo.arrayBuffer());
    const hoja = libro.worksheets[0];
    if (!hoja) return { destinos, errores: ['El archivo no tiene hojas.'] };
    if (hoja.rowCount - (PRIMERA_FILA - 1) > MAX_FILAS_ASIGNACION) return { destinos, errores: [`El archivo supera las ${MAX_FILAS_ASIGNACION} filas.`] };
    const ids = new Set(libretas.map((l) => l.idCorrelativo));
    const elegido = conceptoPorId(concepto);
    const nombre = elegido ? `${elegido.codigo} - ${elegido.nombre}` : '--';
    const vistos = new Set<string>();
    for (let n = PRIMERA_FILA; n <= hoja.rowCount; n++) {
      const fila = hoja.getRow(n);
      const id = texto(fila.getCell(COLUMNAS.idCorrelativo).value);
      const valor = importe(fila.getCell(COLUMNAS.importe).value);
      if (!id && !valor) continue;
      if (!ids.has(id)) errores.push(`Fila ${n}: la cuenta de registro «${id || '--'}» no pertenece a la cuenta bancaria.`);
      else if (id === origen) errores.push(`Fila ${n}: la cuenta ${id} es la de origen.`);
      else if (!admiteEnLista(id, concepto, entidadSunat)) errores.push(`Fila ${n}: la cuenta ${id} no es ${entidadSunat && !concepto ? 'de su entidad con fuente de financiamiento' : `del concepto financiero «${nombre}»`}.`);
      else if (vistos.has(id)) errores.push(`Fila ${n}: la cuenta ${id} está repetida.`);
      else if (valor === null || valor < 0) errores.push(`Fila ${n}: el importe a asignar no es válido.`);
      else if (valor > 0 && sinSaldo.includes(id)) errores.push(`Fila ${n}: la cuenta de origen ${id} no tiene saldo.`);
      else if (valor > 0) destinos.push({ destino: id, importe: redondear(valor) });
      vistos.add(id);
    }
    if (!errores.length && !destinos.length) errores.push('El archivo no tiene importes a asignar.');
  } catch {
    return { destinos: [], errores: ['No se pudo leer el archivo. Use la plantilla en formato XLSX.'] };
  }
  return errores.length ? { destinos: [], errores: errores.slice(0, MAX_ERRORES) } : { destinos, errores };
}

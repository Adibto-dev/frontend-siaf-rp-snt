import type { QueryReportColumn, QueryReportExportFormat, QueryReportRow } from '../../../../shared/types/query-report.types';

/** Descarga un Blob como archivo. */
function descargar(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}

/** Encabezado del reporte (institución, parámetros, fecha y usuario), fila de total y nombres del archivo y de la hoja. */
export interface OpcionesExportacion {
  encabezado?: string[];
  total?: QueryReportRow | null;
  nombre?: string;
  hoja?: string;
  /** Notas al pie, después de la tabla. */
  notas?: string[];
}

/**
 * Genera el archivo de «Exportar» de la consulta con las filas que muestra la tabla (tras buscar y filtrar).
 * La plantilla solo avisa el formato; el archivo lo arma la pantalla. Las librerías se cargan al exportar, así no pesan
 * en la pantalla hasta que se usan.
 */
export async function exportarTraslados(
  formato: QueryReportExportFormat,
  columnas: QueryReportColumn[],
  filas: QueryReportRow[],
  opciones: OpcionesExportacion = {},
): Promise<void> {
  const fecha = new Date().toISOString().slice(0, 10);
  const nombre = `${opciones.nombre ?? 'traslados-cuentas-registro'}-${fecha}`;
  const encabezado = opciones.encabezado ?? [];
  const notas = opciones.notas ?? [];
  const encabezados = columnas.map((c) => c.label);
  const conTotal = opciones.total ? [...filas, opciones.total] : filas;
  const valores = conTotal.map((fila) => columnas.map((c) => fila[c.key] ?? ''));

  if (formato === 'csv') {
    const escapar = (valor: string) => (/[",\n;]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor);
    const contenido = [...encabezado.map((l) => [l]), ...(encabezado.length ? [[]] : []), encabezados, ...valores, ...(notas.length ? [[]] : []), ...notas.map((l) => [l])].map((linea) => linea.map(escapar).join(',')).join('\n');
    // BOM para que Excel abra bien las tildes.
    descargar(new Blob(['\ufeff' + contenido], { type: 'text/csv;charset=utf-8' }), `${nombre}.csv`);
    return;
  }

  if (formato === 'excel') {
    const { Workbook } = await import('exceljs');
    const libro = new Workbook();
    const hoja = libro.addWorksheet(opciones.hoja ?? 'Traslados');
    encabezado.forEach((linea, i) => {
      hoja.addRow([linea]).font = { bold: i === 0 };
    });
    if (encabezado.length) hoja.addRow([]);
    const filaCabecera = hoja.addRow(encabezados);
    filaCabecera.font = { bold: true };
    columnas.forEach((c, i) => {
      hoja.getColumn(i + 1).width = Math.max(14, Math.round((c.width ?? 140) / 7));
      if (c.align === 'right') hoja.getColumn(i + 1).alignment = { horizontal: 'right' };
    });
    valores.forEach((linea, i) => {
      const fila = hoja.addRow(linea);
      if (opciones.total && i === valores.length - 1) fila.font = { bold: true };
    });
    if (notas.length) hoja.addRow([]);
    notas.forEach((nota) => { hoja.addRow([nota]).font = { italic: true }; });
    const buffer = await libro.xlsx.writeBuffer();
    descargar(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${nombre}.xlsx`);
    return;
  }

  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const pdf = new jsPDF({ orientation: 'landscape' });
  const lineas = encabezado.length ? encabezado : ['Consulta de traslados entre cuentas de registros'];
  lineas.forEach((linea, i) => {
    pdf.setFontSize(i === 0 ? 12 : 9);
    pdf.text(linea, 14, 14 + i * 6);
  });
  autoTable(pdf, {
    head: [encabezados],
    body: valores.slice(0, opciones.total ? -1 : undefined),
    foot: opciones.total ? [valores[valores.length - 1]] : undefined,
    startY: 16 + lineas.length * 6,
    styles: { fontSize: 8 },
  });
  const finTabla = (pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0;
  pdf.setFontSize(8);
  notas.forEach((nota, i) => pdf.text(nota, 14, finTabla + 8 + i * 5));
  pdf.save(`${nombre}.pdf`);
}

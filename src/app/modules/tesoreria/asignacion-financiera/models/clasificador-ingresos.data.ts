/**
 * Clasificador de Ingresos (PROPUESTA, datos simulados): una muestra del Clasificador de Ingresos del MEF para el
 * demo de Asignación Financiera. Solo se eligen clasificadores de último nivel (específica de detalle). El catálogo
 * real y su vínculo con la asignación están por definir con la DGTP.
 */
export interface ClasificadorIngreso {
  /** Código de la específica de detalle: «1.1.5.1.1.1». */
  codigo: string;
  descripcion: string;
  /** Genérica de ingreso (primer y segundo nivel): «1.1 Impuestos y contribuciones obligatorias». */
  generica: string;
}

const IMPUESTOS = '1.1 Impuestos y contribuciones obligatorias';
const TASAS = '1.3 Venta de bienes y servicios y derechos administrativos';
const DONACIONES = '1.4 Donaciones y transferencias';
const OTROS = '1.5 Otros ingresos';

export const CLASIFICADORES_INGRESO: ClasificadorIngreso[] = [
  { codigo: '1.1.1.1.1.1', descripcion: 'Impuesto a la renta de personas naturales - Primera categoría', generica: IMPUESTOS },
  { codigo: '1.1.1.2.1.1', descripcion: 'Impuesto a la renta de personas jurídicas - Domiciliadas', generica: IMPUESTOS },
  { codigo: '1.1.2.1.1.1', descripcion: 'Impuesto predial', generica: IMPUESTOS },
  { codigo: '1.1.2.1.2.1', descripcion: 'Impuesto de alcabala', generica: IMPUESTOS },
  { codigo: '1.1.2.1.3.1', descripcion: 'Impuesto al patrimonio vehicular', generica: IMPUESTOS },
  { codigo: '1.1.3.2.1.1', descripcion: 'Impuesto a las embarcaciones de recreo', generica: IMPUESTOS },
  { codigo: '1.1.5.1.1.1', descripcion: 'Impuesto general a las ventas', generica: IMPUESTOS },
  { codigo: '1.1.5.1.2.1', descripcion: 'Impuesto de promoción municipal', generica: IMPUESTOS },
  { codigo: '1.1.5.2.1.1', descripcion: 'Impuesto selectivo al consumo - Combustibles', generica: IMPUESTOS },
  { codigo: '1.1.5.3.2.1', descripcion: 'Impuesto al rodaje', generica: IMPUESTOS },
  { codigo: '1.1.5.4.1.1', descripcion: 'Impuesto a los juegos de casino y máquinas tragamonedas', generica: IMPUESTOS },
  { codigo: '1.1.8.1.1.1', descripcion: 'Canon minero', generica: IMPUESTOS },
  { codigo: '1.1.8.1.2.1', descripcion: 'Canon y sobrecanon petrolero', generica: IMPUESTOS },
  { codigo: '1.1.8.1.3.1', descripcion: 'Canon gasífero - Regalías', generica: IMPUESTOS },
  { codigo: '1.1.8.1.4.1', descripcion: 'Canon hidroenergético', generica: IMPUESTOS },
  { codigo: '1.1.8.1.5.1', descripcion: 'Canon pesquero', generica: IMPUESTOS },
  { codigo: '1.1.8.1.6.1', descripcion: 'Canon forestal', generica: IMPUESTOS },
  { codigo: '1.1.8.2.1.1', descripcion: 'Regalías mineras', generica: IMPUESTOS },
  { codigo: '1.3.2.1.1.1', descripcion: 'Derechos administrativos - Registro civil', generica: TASAS },
  { codigo: '1.3.3.1.1.1', descripcion: 'Tasas - Servicios de limpieza pública', generica: TASAS },
  { codigo: '1.3.3.5.1.1', descripcion: 'Tasas - Licencias de funcionamiento', generica: TASAS },
  { codigo: '1.4.1.1.1.1', descripcion: 'Donaciones de gobiernos extranjeros', generica: DONACIONES },
  { codigo: '1.4.1.4.1.1', descripcion: 'Transferencias del Fondo de Compensación Municipal (FONCOMUN)', generica: DONACIONES },
  { codigo: '1.4.1.4.2.1', descripcion: 'Transferencias del Fondo de Compensación Regional (FONCOR)', generica: DONACIONES },
  { codigo: '1.5.2.1.1.1', descripcion: 'Multas por infracciones de tránsito', generica: OTROS },
  { codigo: '1.5.5.1.1.1', descripcion: 'Ingresos diversos', generica: OTROS },
];

export const clasificadorIngresoPorCodigo = (codigo: string | null | undefined): ClasificadorIngreso | undefined =>
  CLASIFICADORES_INGRESO.find((c) => c.codigo === codigo);

/** «1.1.5.3.2.1 - Impuesto al rodaje». */
export const textoClasificadorIngreso = (codigo: string | null | undefined): string => {
  const c = clasificadorIngresoPorCodigo(codigo);
  return c ? `${c.codigo} - ${c.descripcion}` : '--';
};

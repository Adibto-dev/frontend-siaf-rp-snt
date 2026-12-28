/**
 * Catálogo de conceptos financieros (`Catalogo_de_Conceptos_Financieros(1).xlsx`, recibido el 2026-12-27): 25 conceptos,
 * cada uno con su fuente y sub fuente. Se identifican por el ID, no por el código: el 011 es FONCOMUN RPIF en 5.07 y
 * FOCAM en 5.18. Los nombres de las fuentes salen del Anexo 4 (MEF, 2026). No cambia el concepto de las cuentas.
 */
export interface ConceptoAsignacion {
  /** ID del catálogo: lo que guarda el documento. */
  id: string;
  /** Código del concepto: «001». Puede repetirse en otra sub fuente. */
  codigo: string;
  nombre: string;
  /** Código y nombre: «5 - Recursos Determinados». */
  fuente: string;
  subfuente: string;
  /** Vigencia, en formato AAAA-MM-DD; sin `hasta`, no tiene fin. */
  desde: string;
  hasta?: string;
}

const RO = { fuente: '1 - Recursos Ordinarios', subfuente: '00 - Recursos Ordinarios' };
const RDR = { fuente: '2 - Recursos Directamente Recaudados', subfuente: '09 - Recursos Directamente Recaudados' };
const ROOC = { fuente: '3 - Recursos por Operaciones Oficiales de Crédito', subfuente: '19 - Recursos por Operaciones Oficiales de Crédito' };
const DYT = { fuente: '4 - Donaciones y Transferencias', subfuente: '13 - Donaciones y Transferencias' };
const DETERMINADOS = '5 - Recursos Determinados';
const FONCOMUN = { fuente: DETERMINADOS, subfuente: '07 - Fondo de Compensación Municipal' };
const IMPUESTOS = { fuente: DETERMINADOS, subfuente: '08 - Impuestos Municipales' };
const FONCOR = { fuente: DETERMINADOS, subfuente: '15 - Fondo de Compensación Regional - FONCOR' };
const CANON = { fuente: DETERMINADOS, subfuente: '18 - Canon y Sobrecanon, Regalías, Renta de Aduanas y Participaciones' };

export const CONCEPTOS_ASIGNACION: ConceptoAsignacion[] = [
  { id: '1', codigo: '009', nombre: 'SUB-CUENTA "PARTICIPACIONES - UTILIDADES MINERAS"', ...CANON, desde: '2026-12-27' },
  { id: '2', codigo: '011', nombre: 'FONCOMUN RPIF LEY 32387', ...FONCOMUN, desde: '2026-12-27' },
  { id: '3', codigo: '033', nombre: 'PF MML IMPUESTO CASINOS', ...IMPUESTOS, desde: '2026-12-27' },
  { id: '4', codigo: '042', nombre: 'PF MML FONCOMUN', ...FONCOMUN, desde: '2026-12-27' },
  { id: '5', codigo: '061', nombre: 'PF MML IMPUESTO TRAGAMONEDAS', ...IMPUESTOS, desde: '2026-12-27' },
  { id: '6', codigo: '062', nombre: 'PF MML IMPUESTO PREDIAL', ...IMPUESTOS, desde: '2026-12-27' },
  { id: '7', codigo: '090', nombre: 'TRANSF. POR CANON MINERO RENTA - DS 088-95-EF', ...CANON, desde: '2026-12-27' },
  { id: '8', codigo: '105', nombre: 'LEY 32185 (CUADRAGESIMA SEGUNDA DISPOSICION COMPLEMENTARIA FINAL)', ...ROOC, desde: '2026-12-27' },
  { id: '9', codigo: '106', nombre: 'RR.DD. (EX RO)', ...CANON, desde: '2026-12-27' },
  { id: '10', codigo: '112', nombre: 'FONDO ROTATORIO - ACTIVIDAD PESQUERA - FONDEPES', ...CANON, desde: '2026-12-27' },
  { id: '11', codigo: '144', nombre: 'PAGO REPRO AFP III LEY N° 31888', ...RO, desde: '2026-12-27' },
  { id: '12', codigo: '196', nombre: 'VIGENCIA DE MINAS', ...RDR, desde: '2026-12-27' },
  { id: '13', codigo: '197', nombre: 'SUBVENCIONES (Art. 73- Ley N° 31953)', ...DYT, desde: '2026-12-27' },
  { id: '14', codigo: '208', nombre: 'REGALIAS MINERAS', ...CANON, desde: '2026-12-27' },
  { id: '15', codigo: '001', nombre: 'CANON MINERO', ...CANON, desde: '2026-12-27' },
  { id: '16', codigo: '002', nombre: 'CANON HIDROENERGÉTICO', ...CANON, desde: '2026-12-27' },
  { id: '17', codigo: '003', nombre: 'CANON GASÍFERO', ...CANON, desde: '2026-12-27' },
  { id: '18', codigo: '004', nombre: 'CANON PESQUERO', ...CANON, desde: '2026-12-27' },
  { id: '19', codigo: '005', nombre: 'CANON GASÍFERO - REGALÍAS', ...CANON, desde: '2026-12-27' },
  { id: '20', codigo: '006', nombre: 'CANON Y SOBRECANON PETROLERO', ...CANON, desde: '2026-12-27' },
  { id: '21', codigo: '007', nombre: 'CANON PESQUERO - DERECHOS', ...CANON, desde: '2026-12-27' },
  { id: '22', codigo: '012', nombre: 'RENTA DE ADUANAS', ...CANON, desde: '2026-12-27' },
  { id: '23', codigo: '010', nombre: 'RENTA DE ADUANAS – LEY DEL CHIMBOTE', ...CANON, desde: '2026-12-27' },
  { id: '24', codigo: '011', nombre: 'FOCAM', ...CANON, desde: '2026-12-27' },
  { id: '25', codigo: '013', nombre: 'FONCOR', ...FONCOR, desde: '2026-12-27' },
];

export function conceptoPorId(id: string | null | undefined): ConceptoAsignacion | undefined {
  return CONCEPTOS_ASIGNACION.find((c) => c.id === id);
}

/** Conceptos que se pueden elegir en una fecha. Un documento conserva el suyo aunque deje de estar vigente. */
export function conceptosVigentes(fecha = new Date()): ConceptoAsignacion[] {
  const dos = (n: number): string => String(n).padStart(2, '0');
  const dia = `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
  return CONCEPTOS_ASIGNACION.filter((c) => c.desde <= dia && (!c.hasta || dia <= c.hasta));
}

/** FF/SUB FF del concepto: «5.18». */
export function fuenteDeConcepto(c: ConceptoAsignacion): string {
  return [c.fuente, c.subfuente].map((t) => t.split(' - ')[0]).join('.');
}

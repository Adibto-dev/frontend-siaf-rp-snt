/**
 * Conversiones y formatos de fecha compartidos por todos los módulos.
 *
 * Convenciones del proyecto:
 *  - El backend entrega fechas ISO (yyyy-MM-dd o datetime completo).
 *  - `siaf-date-time-picker` consume yyyy-MM-dd.
 *  - La UI y los MFD muestran dd/mm/yyyy (es-PE).
 */

/** dd/mm/yyyy → yyyy-MM-dd (formato del date-picker). '' si es inválida. */
export function ddmmyyyyToIso(fecha: string): string {
  const [dd, mm, yyyy] = fecha.split('/');
  if (!dd || !mm || !yyyy) return '';
  return `${yyyy}-${mm}-${dd}`;
}

/** yyyy-MM-dd o ISO datetime → dd/mm/yyyy. '' si es inválida. */
export function isoToDdmmyyyy(iso: string): string {
  const [yyyy, mm, dd] = iso.slice(0, 10).split('-');
  if (!dd || !mm || !yyyy) return '';
  return `${dd}/${mm}/${yyyy}`;
}

const dos = (n: number): string => String(n).padStart(2, '0');

/**
 * Estándar de fecha y hora del proyecto: "dd/mm/aaaa hh:mm:ss", reloj de 24 horas (sin a. m. ni p. m.) y la fecha
 * separada de la hora con un espacio (sin coma). '—' si viene vacía.
 */
export function formatFechaHora(valor?: string | number | Date | null): string {
  if (valor === null || valor === undefined || valor === '') return '—';
  const d = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(d.getTime())) return String(valor);
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} ${formatHora(d)}`;
}

/** Hora en el estándar del proyecto: "hh:mm:ss", reloj de 24 horas. */
export function formatHora(d: Date): string {
  return `${dos(d.getHours())}:${dos(d.getMinutes())}:${dos(d.getSeconds())}`;
}

/** ISO datetime → "dd/mm/yyyy" (es-PE). '—' si viene vacío. */
export function formatFechaCorta(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('es-PE', {
    day: '2-digit', month: '2-digit', year: 'numeric',
  });
}

/** Marcador de la fecha de un documento que todavía no se elabora. */
export const FECHA_SIN_ELABORAR = '--/--/----     --:--:--';

/**
 * Fecha y hora en que el documento se elaboró por primera vez (dd/mm/aaaa hh:mm:ss). Mientras no se elabora,
 * devuelve `FECHA_SIN_ELABORAR`.
 */
export function fechaElaboracion(historial: { estadoNuevo: string; createdAt: string }[] | null | undefined): string {
  const iso = historial?.find((h) => h.estadoNuevo === 'ELABORADO')?.createdAt;
  if (!iso) return FECHA_SIN_ELABORAR;
  const f = new Date(iso);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(f.getDate())}/${dos(f.getMonth() + 1)}/${f.getFullYear()}     ${dos(f.getHours())}:${dos(f.getMinutes())}:${dos(f.getSeconds())}`;
}

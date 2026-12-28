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
 * Da el formato dd/mm/aaaa a lo que se escribe o pega en un campo de fecha: descarta lo que no sea dígito y pone las
 * barras solas. Al borrar, o si ya tiene sus dos barras, respeta los grupos para no correr los dígitos de lugar.
 */
export function aplicarFormatoFecha(texto: string, borrando = false): string {
  const iso = /^\s*(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;

  const limpio = texto.replace(/[.-]/g, '/').replace(/[^\d/]/g, '');
  if (borrando) return limpio;
  const sinRepetir = limpio.replace(/\/{2,}$/, '/');
  if (/^\d{0,2}\/\d{0,2}\/\d{0,4}$/.test(sinRepetir)) return sinRepetir;
  if (/^\d\/$/.test(sinRepetir)) return `0${sinRepetir}`;

  const digitos = sinRepetir.replace(/\D/g, '').slice(0, 8);
  if (digitos.length < 2) return digitos;
  if (digitos.length < 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
}

/** Fecha escrita (d/m/aaaa o dd/mm/aaaa) → yyyy-MM-dd. '' si está incompleta o no existe (31/02/2026). */
export function fechaEscritaAIso(texto: string): string {
  const partes = /^(\d{1,2})\/(\d{1,2})\/([1-9]\d{3})$/.exec(texto.trim());
  if (!partes) return '';
  const [dia, mes, anio] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
  const fecha = new Date(anio, mes - 1, dia);
  return fecha.getMonth() === mes - 1 && fecha.getDate() === dia ? `${anio}-${dos(mes)}-${dos(dia)}` : '';
}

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

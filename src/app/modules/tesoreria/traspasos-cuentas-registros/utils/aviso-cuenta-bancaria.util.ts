/** Qué se pierde al cambiar o quitar la cuenta bancaria de una solicitud. */
export interface CuentasPorPerder {
  /** Lado de la cuenta principal; la lista es del otro. */
  ladoPrincipal: 'origen' | 'destino';
  principales: number;
  lista: number;
  /** Denominación de la cuenta actual; vacía si el usuario no la ve (entidad y UE). */
  cuentaActual: string;
  /** Lo que sigue en el formulario: «El tipo de traslado, el período y el motivo». */
  seConserva: string;
}

const cuentas = (n: number, lado: string, singular: string, plural: string): string =>
  n === 1 ? `${singular} cuenta de ${lado}` : `${plural} ${n} cuentas de ${lado}`;

/**
 * Texto del aviso «¿Cambiar / Quitar la cuenta bancaria?» de Traslado y Asignación financiera (2026-12-30): dice qué se
 * pierde con las cantidades reales, por qué y qué se conserva.
 */
export function descripcionPerderCuentas({ ladoPrincipal, principales, lista, cuentaActual, seConserva }: CuentasPorPerder): string {
  const ladoLista = ladoPrincipal === 'origen' ? 'destino' : 'origen';
  const partes = [
    principales ? cuentas(principales, ladoPrincipal, 'la', 'las') : '',
    lista ? cuentas(lista, ladoLista, principales ? 'su' : 'la', principales ? 'sus' : 'las') : '',
  ].filter(Boolean);
  const una = principales + lista === 1;
  const importes = !lista ? '' : lista === 1 ? ', con su importe,' : ', con sus importes,';
  return `Se ${una ? 'quitará' : 'quitarán'} ${partes.join(' y ')}${importes} porque ${una ? 'pertenece' : 'pertenecen'} a la cuenta bancaria actual${cuentaActual ? ` (${cuentaActual})` : ''}.
${seConserva} se conservan.`;
}

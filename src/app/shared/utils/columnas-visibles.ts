import { computed, signal } from '@angular/core';

import type { DocumentsRecordsColumn } from '../types/documents-records.types';

/**
 * Columnas visibles de una tabla de solicitud, con `siaf-column-visibility-panel`: lo que se marca en el panel es un
 * borrador y solo cambia la tabla con «Aplicar». No se recuerda: al volver a abrir la solicitud se ven todas.
 * `opciones` trae solo las columnas que se pueden ocultar; las fijas (Cuenta, Importe…) no van.
 */
export class ColumnasVisibles {
  private readonly ocultas = signal<ReadonlySet<string>>(new Set());
  private readonly borrador = signal<ReadonlySet<string>>(new Set());
  readonly abierto = signal(false);

  constructor(private readonly columnas: () => { key: string; label: string }[]) {}

  /** Con la forma que pide el panel. */
  readonly opciones = computed((): DocumentsRecordsColumn[] => this.columnas().map((c) => ({ ...c, visibility: 'visible', group: 'default' })));

  readonly todas = computed(() => this.opciones().every((c) => !this.borrador().has(c.key)));
  readonly conCambios = computed(() => this.opciones().some((c) => this.borrador().has(c.key) !== this.ocultas().has(c.key)));
  readonly enBorrador = (key: string): boolean => !this.borrador().has(key);

  ve(key: string): boolean {
    return !this.ocultas().has(key);
  }

  /** Cuántas de estas columnas se ven (para los `colspan`). */
  cuantas(...keys: string[]): number {
    return keys.filter((k) => this.ve(k)).length;
  }

  abrir(): void {
    this.borrador.set(new Set(this.ocultas()));
    this.abierto.set(true);
  }

  alternar(key: string): void {
    this.borrador.update((s) => {
      const n = new Set(s);
      if (!n.delete(key)) n.add(key);
      return n;
    });
  }

  alternarTodas(evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.borrador.set(new Set(marcado ? [] : this.opciones().map((c) => c.key)));
  }

  aplicar(): void {
    this.ocultas.set(new Set(this.borrador()));
    this.abierto.set(false);
  }
}

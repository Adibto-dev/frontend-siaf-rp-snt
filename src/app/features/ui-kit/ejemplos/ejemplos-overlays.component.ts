import { ChangeDetectionStrategy, Component, Input, computed, signal } from '@angular/core';

import { AdvancedFiltersPanelComponent } from '../../../shared/components/advanced-filters-panel/advanced-filters-panel.component';
import type { FiltroAvanzado } from '../../../shared/components/query-report-page/query-report-filtros';
import { FavoritosPanelComponent } from '../../../shared/components/favoritos-panel/favoritos-panel.component';
import type { FavoritoConsulta } from '../../../core/api/favoritos-api.service';
import { QueryParametersPanelComponent } from '../../../shared/components/query-parameters-panel/query-parameters-panel.component';
import type { QueryReportParameters } from '../../../shared/types/query-report.types';
import { CAMPOS_PARAMETROS_DE_MUESTRA } from './reporte-de-muestra';
import { RequestApprovalModalsComponent } from '../../../shared/components/request-approval-modals/request-approval-modals.component';
import { SelectionColumn, SelectionSideNavComponent } from '../../../shared/components/selection-side-nav/selection-side-nav.component';
import { TimelineDetailPanelComponent } from '../../../shared/components/timeline/timeline-detail-panel.component';
import { TimelineItem } from '../../../shared/components/timeline/timeline.model';
import { DocumentsRecordsColumn } from '../../../shared/types/documents-records.types';
import { AnnulmentModalComponent, AnnulmentRequest } from '../../../shared/ui/annulment-modal/annulment-modal.component';
import { ButtonComponent } from '../../../shared/ui/button/button.component';
import { ColumnVisibilityPanelComponent } from '../../../shared/ui/column-visibility-panel/column-visibility-panel.component';
import { AlAparecerDirective } from '../../../shared/ui/al-aparecer/al-aparecer.directive';
import { FocoDirective } from '../../../shared/ui/foco/foco.directive';
import { ModalComponent } from '../../../shared/ui/modal/modal.component';
import { PdfViewerComponent } from '../../../shared/ui/pdf-viewer/pdf-viewer.component';
import { SideNavComponent } from '../../../shared/ui/side-nav/side-nav.component';
import { SidePanelComponent } from '../../../shared/ui/side-panel/side-panel.component';
import { TextFieldComponent, TextFieldOption } from '../../../shared/ui/text-field/text-field.component';
import { UploadSideNavComponent } from '../../../shared/ui/upload-side-nav/upload-side-nav.component';

interface CuentaEjemplo {
  id: string;
  codigo: string;
  nombre: string;
}

/** Ejemplos en vivo de la categoría Overlays: cada uno se abre con un botón para no tapar el catálogo. */
@Component({
  selector: 'ui-kit-ejemplos-overlays',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlAparecerDirective, AnnulmentModalComponent, ButtonComponent, ColumnVisibilityPanelComponent, FocoDirective, ModalComponent, PdfViewerComponent, QueryParametersPanelComponent, FavoritosPanelComponent, AdvancedFiltersPanelComponent,
    RequestApprovalModalsComponent, SelectionSideNavComponent, SideNavComponent, SidePanelComponent, TextFieldComponent, TimelineDetailPanelComponent,
    UploadSideNavComponent,
  ],
  template: `
    @switch (selector) {
      @case ('siaf-modal') {
        <div class="flex flex-wrap gap-3">
          <siaf-button variant="secondary" (click)="modal.set('save')">Grabar</siaf-button>
          <siaf-button variant="filled" (click)="modal.set('delete-request')">Eliminar</siaf-button>
        </div>
        <siaf-modal
          [open]="modal() !== null"
          [variant]="modal() ?? 'save'"
          (confirmed)="modal.set(null)"
          (canceled)="modal.set(null)"
          (closed)="modal.set(null)"
        />
      }
      @case ('siaf-request-approval-modals') {
        <div class="flex flex-wrap gap-3">
          <siaf-button variant="secondary" (click)="verificar.set(true)">Verificar</siaf-button>
          <siaf-button (click)="aprobar.set(true)">Aprobar</siaf-button>
        </div>
        <siaf-request-approval-modals
          requestType="Solicitud de cuenta contable"
          requestNumber="0001"
          [verifyOpen]="verificar()"
          [approveOpen]="aprobar()"
          (verifyClosed)="verificar.set(false)"
          (verifyConfirmed)="verificar.set(false)"
          (approvalClosed)="aprobar.set(false)"
          (approveConfirmed)="aprobar.set(false)"
        />
      }
      @case ('siaf-annulment-modal') {
        <siaf-button variant="filled" (click)="anulacion.set(true)">Anular documento</siaf-button>
        <siaf-annulment-modal [open]="anulacion()" (closed)="anulacion.set(false)" (accepted)="anular($event)" />
        <p class="mt-2 text-xs text-text-muted" aria-live="polite">
          Escribe el detalle y carga un .pdf para habilitar «Aceptar».@if (anulacionEnviada()) { {{ anulacionEnviada() }} }
        </p>
      }
      @case ('[siafAlAparecer]') {
        @if (!formularioAparece()) {
          <div class="grid gap-siaf-sm rounded-siaf-md border border-[var(--sys-color-border-states-enabled)] p-siaf-md" [siafAlAparecer]="volviendoAlRecuadro()">
            <p class="m-0 text-sm font-bold uppercase text-text">Saldos iniciales libro bancos</p>
            <siaf-button variant="accent" icon="add" (click)="formularioAparece.set(true)">Agregar</siaf-button>
          </div>
        } @else {
          <div class="grid gap-siaf-md rounded-siaf-md border border-[var(--sys-color-border-states-enabled)] p-siaf-md" siafAlAparecer [siafAlAparecerFoco]="true">
            <p class="m-0 text-sm font-bold uppercase text-text">Agregar saldo inicial libro bancos</p>
            <siaf-input label="Importe" type="decimal" />
            <siaf-button variant="outline" (click)="volviendoAlRecuadro.set(true); formularioAparece.set(false)">Cancelar</siaf-button>
          </div>
        }
        <p class="mt-2 text-xs text-text-muted">El formulario reemplaza al recuadro y la página se desplaza hasta dejarlo bajo la barra superior, con el foco en el campo. Al cancelar vuelve al recuadro.</p>
      }
      @case ('[siafFoco]') {
        <siaf-button variant="secondary" icon="keyboard" (click)="dialogoFoco.set(true)">Abrir diálogo de prueba</siaf-button>
        <p class="mt-2 text-xs text-text-muted">Con teclado: el foco entra al campo, Tab da la vuelta entre los controles y Escape cierra y devuelve el foco a este botón.</p>
        @if (dialogoFoco()) {
          <div class="fixed inset-0 z-50 grid place-items-center bg-black/40 p-siaf-md" role="presentation" (click)="dialogoFoco.set(false)">
            <section
              class="flex w-full max-w-[420px] flex-col gap-siaf-md rounded-siaf-md bg-surface p-siaf-lg shadow-siaf-lg"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ejemplo-foco-titulo"
              siafFoco
              (siafFocoEscape)="dialogoFoco.set(false)"
              (click)="$event.stopPropagation()"
            >
              <h2 id="ejemplo-foco-titulo" class="m-0 text-base font-bold text-text">Renombrar documento</h2>
              <siaf-input label="Nombre" data-foco-inicial value="Solicitud de cuenta contable" />
              <div class="flex justify-end gap-siaf-xs">
                <siaf-button variant="secondary" (click)="dialogoFoco.set(false)">Cancelar</siaf-button>
                <siaf-button (click)="dialogoFoco.set(false)">Guardar</siaf-button>
              </div>
            </section>
          </div>
        }
      }
      @case ('siaf-side-nav') {
        <siaf-button variant="secondary" (click)="panel.set(true)">Abrir side nav</siaf-button>
        <siaf-side-nav title="Detalle del registro" [open]="panel()" (closed)="panel.set(false)" (confirmed)="panel.set(false)">
          <p class="m-0 text-sm text-[var(--sys-color-text-neutral-medium)]">Contenido proyectado en el side nav: un detalle breve o un formulario corto.</p>
        </siaf-side-nav>
      }
      @case ('siaf-side-panel') {
        <div class="flex flex-wrap gap-3">
          <siaf-button variant="secondary" (click)="abrirSidePanel(false)">Abrir side panel</siaf-button>
          <siaf-button variant="secondary" icon="filter_list" (click)="abrirSidePanel(true)">Con panel de filtros</siaf-button>
        </div>
        <siaf-side-panel
          title="Movimientos de la cuenta"
          [open]="sidePanel()"
          [showNav]="sidePanelFiltros()"
          (closed)="sidePanel.set(false)"
          (confirmed)="sidePanel.set(false)"
          (navCanceled)="eventoSidePanel.set('Emitió «navCanceled».')"
          (navConfirmed)="eventoSidePanel.set('Emitió «navConfirmed»: la pantalla filtra el contenido.')"
        >
          <p class="m-0 text-sm text-[var(--sys-color-text-neutral-medium)]">
            Contenido a todo el ancho: una tabla grande, la vista previa de un documento o un detalle con muchas columnas.
          </p>
          <div class="flex flex-col gap-siaf-lg" sidePanelNav>
            <siaf-input label="Tipo de operación" type="select" [options]="operacionesFiltro" />
            <siaf-input label="Documento" />
          </div>
        </siaf-side-panel>
        <p class="mt-2 text-xs text-text-muted" aria-live="polite">{{ eventoSidePanel() }}</p>
      }
      @case ('siaf-pdf-viewer') {
        <siaf-button variant="secondary" icon="picture_as_pdf" (click)="abrirPdf()">Ver documento PDF</siaf-button>
        <siaf-pdf-viewer [open]="pdfAbierto()" fileName="Documento de ejemplo.pdf" [source]="pdf()" (closed)="pdfAbierto.set(false)" />
      }
      @case ('siaf-selection-side-nav') {
        <siaf-button variant="secondary" icon="search" (click)="seleccion.set(true)">Seleccionar cuenta contable</siaf-button>
        <siaf-selection-side-nav
          title="Seleccionar cuenta contable"
          mode="single"
          idKey="id"
          [open]="seleccion()"
          [columns]="columnasCuenta"
          [rows]="cuentas"
          [selectedIds]="cuentasElegidas()"
          (selectionChange)="cuentasElegidas.set($event)"
          [showFilters]="true"
          (accepted)="seleccion.set(false)"
          (closed)="seleccion.set(false)"
        >
          <div filtros class="grid gap-siaf-md">
            <siaf-input label="Grupo" />
            <siaf-input label="Sub grupo" />
          </div>
        </siaf-selection-side-nav>
      }
      @case ('siaf-timeline-detail-panel') {
        <siaf-button variant="secondary" icon="timeline" (click)="detalleSeguimiento.set(true)">Ver detalle del seguimiento</siaf-button>
        <siaf-timeline-detail-panel
          [open]="detalleSeguimiento()"
          processName="Proceso de cierre contable 2025"
          itemLabel="etapa"
          itemsLabel="etapas"
          [items]="etapasCierre"
          [current]="2"
          (closed)="detalleSeguimiento.set(false)"
        />
        <p class="mt-2 text-xs text-text-muted">También lo abre «Ver detalle» de <code class="font-mono">siaf-timeline</code>.</p>
      }
      @case ('siaf-upload-side-nav') {
        <siaf-button variant="secondary" icon="upload_file" (click)="cargaAbierta.set(true)">Cargar documento</siaf-button>
        <siaf-upload-side-nav
          [open]="cargaAbierta()"
          title="Cargar documento de sustento"
          description="Sube un archivo .PDF en el formato correcto."
          acceptedLabel="Solo admite archivos .pdf"
          hint="Archivos de hasta 10 MB"
          (closed)="cargaAbierta.set(false)"
          (confirmed)="cargaAbierta.set(false)"
        />
      }
      @case ('siaf-column-visibility-panel') {
        <siaf-button variant="secondary" icon="view_column" (click)="columnasAbierto.set(true)">Configurar columnas</siaf-button>
        <siaf-column-visibility-panel
          [open]="columnasAbierto()"
          [defaultColumns]="columnasBase"
          [moreColumns]="columnasExtra"
          [isColumnVisible]="columnaVisible"
          (closed)="columnasAbierto.set(false)"
          (applied)="columnasAbierto.set(false)"
        />
      }
      @case ('siaf-query-parameters-panel') {
        <siaf-button variant="secondary" icon="manage_search" (click)="parametrosAbierto.set(true)">Parámetros de consulta</siaf-button>
        <siaf-query-parameters-panel
          [open]="parametrosAbierto()"
          [fields]="camposParametros"
          [values]="parametrosAplicados()"
          (closed)="parametrosAbierto.set(false)"
          (applied)="parametrosAplicados.set($event); parametrosAbierto.set(false)"
        />
        <p class="mt-2 text-xs text-text-muted" aria-live="polite">
          Las dos fechas son obligatorias.@if (parametrosAplicados()) { Emitió «applied» con {{ resumenParametros() }}. }
        </p>
      }
      @case ('siaf-advanced-filters-panel') {
        <siaf-button variant="secondary" icon="filter_list" (click)="filtrosAbierto.set(true)">Filtros avanzados</siaf-button>
        <siaf-advanced-filters-panel
          [open]="filtrosAbierto()"
          [columns]="[{ key: 'entidad', label: 'Entidad' }, { key: 'ue', label: 'Unidad ejecutora' }, { key: 'importe', label: 'Importe', align: 'right' }]"
          [value]="filtroAvanzado()"
          (closed)="filtrosAbierto.set(false)"
          (applied)="filtroAvanzado.set($event); filtrosAbierto.set(false)"
        />
        <p class="mt-2 text-xs text-text-muted" aria-live="polite">@if (filtroAvanzado()) { Emitió «applied» con {{ filtroAvanzado()!.condiciones.length }} condiciones y {{ filtroAvanzado()!.niveles.length }} niveles ({{ filtroAvanzado()!.tipo }}). }</p>
      }
      @case ('siaf-favoritos-panel') {
        <siaf-button variant="secondary" icon="bookmark_border" (click)="favoritosAbierto.set(true)">Favoritos</siaf-button>
        <siaf-favoritos-panel
          reporte="ui-kit/ejemplo"
          [open]="favoritosAbierto()"
          [favoritos]="favoritosEjemplo()"
          [valores]="{ desde: '2026-06-28', hasta: '2026-06-29' }"
          [parametros]="[{ label: 'Fecha desde', value: '28/06/2026', icon: 'calendar_today' }, { label: 'Fecha hasta', value: '29/06/2026', icon: 'event' }]"
          (closed)="favoritosAbierto.set(false)"
          (selected)="favoritosAbierto.set(false)"
          (favoritosChange)="favoritosEjemplo.set($event)"
        />
        <p class="mt-2 text-xs text-text-muted">Guarda en el backend simulado (por usuario y por consulta).</p>
      }
    }
  `,
})
export class EjemplosOverlaysComponent {
  static readonly selectores = [
    'siaf-modal', 'siaf-request-approval-modals', 'siaf-annulment-modal', 'siaf-side-nav', 'siaf-side-panel', 'siaf-pdf-viewer',
    'siaf-selection-side-nav', 'siaf-upload-side-nav', 'siaf-timeline-detail-panel', 'siaf-column-visibility-panel',
    'siaf-query-parameters-panel', 'siaf-favoritos-panel', 'siaf-advanced-filters-panel', '[siafFoco]', '[siafAlAparecer]',
  ];

  readonly camposParametros = CAMPOS_PARAMETROS_DE_MUESTRA;
  readonly parametrosAbierto = signal(false);
  readonly favoritosAbierto = signal(false);
  readonly filtrosAbierto = signal(false);
  readonly filtroAvanzado = signal<FiltroAvanzado | null>(null);
  readonly favoritosEjemplo = signal<FavoritoConsulta[]>([
    { id: 'fav-ej-1', reporte: 'ui-kit/ejemplo', descripcion: 'Operaciones MINCETUR', predeterminado: true, parametros: { desde: '2026-06-28', hasta: '2026-06-29' }, filtros: { entidad: 'MEF' }, createdAt: '2026-06-29T10:00:00Z' },
    { id: 'fav-ej-2', reporte: 'ui-kit/ejemplo', descripcion: 'Recaudación diaria', predeterminado: false, parametros: { desde: '2026-06-28' }, filtros: {}, createdAt: '2026-06-29T10:00:00Z' },
  ]);
  readonly parametrosAplicados = signal<QueryReportParameters | null>(null);
  readonly resumenParametros = computed(() =>
    Object.entries(this.parametrosAplicados() ?? {})
      .map(([clave, valor]) => `${clave}: ${Array.isArray(valor) ? valor.join(', ') : valor}`)
      .join(' · '),
  );

  readonly detalleSeguimiento = signal(false);
  readonly etapasCierre: TimelineItem[] = [
    { label: 'Registro de operaciones del periodo', date: '05/01/26', dateInfo: 'Aprobado', description: '1,240 asientos registrados.' },
    { label: 'Asientos de ajuste', date: '12/01/26', dateInfo: 'Aprobado', description: '36 asientos de ajuste aprobados.' },
    { label: 'Conciliación de cuentas' },
    { label: 'Estados financieros' },
  ];
  @Input({ required: true }) selector!: string;

  readonly modal = signal<'save' | 'delete-request' | null>(null);
  readonly anulacion = signal(false);
  readonly anulacionEnviada = signal('');
  readonly verificar = signal(false);
  readonly aprobar = signal(false);
  readonly panel = signal(false);
  readonly sidePanel = signal(false);
  readonly sidePanelFiltros = signal(false);
  readonly eventoSidePanel = signal('');
  readonly operacionesFiltro: TextFieldOption[] = [
    { label: '1 - Saldos Iniciales', value: '1' },
    { label: '2 - Reporte de Recaudación SUNAT', value: '2' },
  ];

  abrirSidePanel(conFiltros: boolean): void {
    this.sidePanelFiltros.set(conFiltros);
    this.eventoSidePanel.set('');
    this.sidePanel.set(true);
  }
  readonly pdfAbierto = signal(false);
  readonly pdf = signal<Blob | null>(null);

  /** Abre el visor con un PDF de dos páginas generado al momento. */
  async abrirPdf(): Promise<void> {
    this.pdfAbierto.set(true);
    if (this.pdf()) return;
    const { default: jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    doc.setFontSize(16).text('Documento de ejemplo', 20, 25);
    doc.setFontSize(10).text('Página 1: contenido de muestra del visor de PDF.', 20, 35);
    doc.addPage().setFontSize(10).text('Página 2: usa la barra inferior para navegar y hacer zoom.', 20, 25);
    this.pdf.set(doc.output('blob'));
  }
  readonly dialogoFoco = signal(false);
  readonly formularioAparece = signal(false);
  readonly volviendoAlRecuadro = signal(false);
  readonly seleccion = signal(false);
  readonly cuentasElegidas = signal<string[]>([]);
  readonly cargaAbierta = signal(false);
  readonly columnasAbierto = signal(false);

  readonly columnasCuenta: SelectionColumn<CuentaEjemplo>[] = [
    { key: 'codigo', label: 'Código', widthClass: 'w-[120px]', group: 'Cuenta contable' },
    { key: 'nombre', label: 'Denominación', group: 'Cuenta contable' },
  ];
  readonly cuentas: CuentaEjemplo[] = [
    { id: 'c1', codigo: '1101.01', nombre: 'Caja M/N' },
    { id: 'c2', codigo: '1101.02', nombre: 'Caja M/E' },
    { id: 'c3', codigo: '2101.01', nombre: 'Cuentas por pagar' },
  ];

  readonly columnasBase: DocumentsRecordsColumn[] = [
    { key: 'number', label: 'N° documento', visibility: 'visible', group: 'default' },
    { key: 'status', label: 'Estado', visibility: 'visible', group: 'default' },
  ];
  readonly columnasExtra: DocumentsRecordsColumn[] = [
    { key: 'creator', label: 'Elaborado por', visibility: 'hidden', group: 'more' },
    { key: 'entity', label: 'Entidad', visibility: 'hidden', group: 'more' },
  ];
  readonly columnaVisible = (clave: string): boolean => clave === 'number' || clave === 'status';

  anular(solicitud: AnnulmentRequest): void {
    this.anulacion.set(false);
    this.anulacionEnviada.set(`Emitió «accepted» con el detalle «${solicitud.detail}» y ${solicitud.file.name}.`);
  }
}

import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { APP_CONFIG } from '../../../../core/config/app.config';
import type { SolicitudResponse } from '../../../../core/api/solicitudes-api.service';
import { LibretaSaldo, TrasladoDatos, TrasladoRegistro } from '../models/traslado.model';

/**
 * Endpoints propios del traslado entre cuentas de registros. En el taller los responde el backend simulado
 * (`src/app/mock/mock-backend.interceptor.ts`); con un backend real serían las mismas URLs.
 */
/** Un documento para la consulta: su registro, si lo tiene, y el saldo de cada cuenta justo antes del traslado. */
export interface DocumentoTrasladoConsulta {
  solicitud: SolicitudResponse;
  registro: TrasladoRegistro | null;
  saldosAntes?: { idCorrelativo: string; saldoAntes: number }[];
}

@Injectable({ providedIn: 'root' })
export class TrasladosApiService {
  private readonly http = inject(HttpClient);
  private readonly base = APP_CONFIG.api.baseUrl;

  /** Guarda (o reemplaza) la cuenta bancaria y los movimientos del documento. */
  guardarDetalle(solicitudId: string, datos: TrasladoDatos): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.base}/solicitudes/${solicitudId}/traslado`, datos);
  }

  /** Concurrencia (RN-1039): toma el documento para editarlo; 409 si otro usuario lo tiene en uso. */
  bloquear(solicitudId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/traslados/${solicitudId}/bloqueo`, {});
  }

  /** Libera el documento al cancelar o terminar la edición. */
  desbloquear(solicitudId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/traslados/${solicitudId}/bloqueo`);
  }

  /** Cuentas de registro de una cuenta bancaria con su saldo disponible de hoy. */
  listarLibretas(cuentaBancaria: string): Observable<LibretaSaldo[]> {
    return this.http.get<LibretaSaldo[]>(`${this.base}/traslados/libretas`, { params: new HttpParams().set('cuenta', cuentaBancaria) });
  }

  /** Traslados aprobados: pestaña Registros y consulta. */
  listarRegistros(): Observable<TrasladoRegistro[]> {
    return this.http.get<TrasladoRegistro[]>(`${this.base}/traslados`);
  }

  /** Consulta de documentos (opción 01): cada documento de traslado con su registro, si fue aprobado. */
  listarDocumentos(): Observable<DocumentoTrasladoConsulta[]> {
    return this.http.get<DocumentoTrasladoConsulta[]>(`${this.base}/traslados/documentos`);
  }

  /** Saldo de cada cuenta de registro del traslado justo antes de él (el «después» se calcula con el importe). */
  saldosAntes(registroId: string): Observable<{ idCorrelativo: string; saldoAntes: number }[]> {
    return this.http.get<{ idCorrelativo: string; saldoAntes: number }[]>(`${this.base}/traslados/${registroId}/saldos`);
  }
}

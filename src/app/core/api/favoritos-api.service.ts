import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { APP_CONFIG } from '../config/app.config';

/** Configuración guardada de una consulta: parámetros aplicados y filtros rápidos elegidos. */
export interface FavoritoConsulta {
  id: string;
  /** Consulta a la que pertenece (clave de la pantalla). */
  reporte: string;
  descripcion: string;
  /** Se aplica solo al entrar a la consulta. Solo uno por consulta y usuario. */
  predeterminado: boolean;
  parametros: Record<string, string | string[]>;
  filtros: Record<string, string>;
  /** Filtros avanzados: condiciones y niveles agrupados o agregados (forma de `FiltroAvanzado`). */
  avanzado?: {
    condiciones: { campo: string; operador: string; valor: string; valorHasta?: string }[];
    tipo: 'agrupado' | 'agregado';
    niveles: string[];
  };
  createdAt: string;
}

export type NuevoFavorito = Pick<FavoritoConsulta, 'reporte' | 'descripcion' | 'predeterminado' | 'parametros' | 'filtros' | 'avanzado'>;

/** Favoritos de las consultas, por usuario. */
@Injectable({ providedIn: 'root' })
export class FavoritosApiService {
  private readonly http = inject(HttpClient);
  private readonly base = APP_CONFIG.api.baseUrl;

  listar(reporte: string): Observable<FavoritoConsulta[]> {
    return this.http.get<FavoritoConsulta[]>(`${this.base}/favoritos`, { params: new HttpParams().set('reporte', reporte) });
  }

  crear(favorito: NuevoFavorito): Observable<FavoritoConsulta> {
    return this.http.post<FavoritoConsulta>(`${this.base}/favoritos`, favorito);
  }

  /** Marca o quita el predeterminado (al marcar uno se desmarca el anterior). */
  cambiarPredeterminado(id: string, predeterminado: boolean): Observable<FavoritoConsulta[]> {
    return this.http.patch<FavoritoConsulta[]>(`${this.base}/favoritos/${id}`, { predeterminado });
  }

  eliminar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/favoritos/${id}`);
  }
}

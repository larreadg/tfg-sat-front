import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse } from '../models/api-response.model';
import {
  AnalisisFiltros,
  AnalisisResumen,
  Desempeno,
  Malestar,
  PerfilFuentes,
  Pico,
  Recurrencia
} from '../models/analisis.model';
import { environment } from '../../../environments/environment';

const ANALISIS_ADMIN_URL = `${environment.apiUrl}/api/v1/admin/analisis`;

@Injectable({ providedIn: 'root' })
export class AnalisisService {
  private readonly http = inject(HttpClient);

  /**
   * Métricas agregadas del panel en una sola llamada: el backend devuelve los
   * seis bloques juntos para no coordinar seis requests por pantalla.
   */
  obtenerResumen(filtros: AnalisisFiltros = {}): Observable<ApiResponse<AnalisisResumen>> {
    return this.http.get<ApiResponse<AnalisisResumen>>(`${ANALISIS_ADMIN_URL}/resumen`, { params: aParams(filtros) });
  }

  /** B4.1: señales por fuente del agua y por categoría JMP. */
  obtenerFuentes(filtros: AnalisisFiltros = {}): Observable<ApiResponse<PerfilFuentes>> {
    return this.http.get<ApiResponse<PerfilFuentes>>(`${ANALISIS_ADMIN_URL}/fuentes`, { params: aParams(filtros) });
  }

  /** B4.2: zonas recurrentes. Usa su propia ventana en meses, no el período. */
  obtenerZonas(meses: number): Observable<ApiResponse<Recurrencia>> {
    return this.http.get<ApiResponse<Recurrencia>>(`${ANALISIS_ADMIN_URL}/zonas`, { params: aParams({ meses }) });
  }

  /** B4.3: vigilancia de malestar. */
  obtenerMalestar(filtros: AnalisisFiltros = {}): Observable<ApiResponse<Malestar>> {
    return this.http.get<ApiResponse<Malestar>>(`${ANALISIS_ADMIN_URL}/malestar`, { params: aParams(filtros) });
  }

  /** B4.4: indicadores de desempeño del sistema. */
  obtenerDesempeno(filtros: AnalisisFiltros = {}): Observable<ApiResponse<Desempeno>> {
    return this.http.get<ApiResponse<Desempeno>>(`${ANALISIS_ADMIN_URL}/desempeno`, { params: aParams(filtros) });
  }

  /** B4.5: picos de reportes detectados en el período. */
  listarPicos(filtros: AnalisisFiltros = {}): Observable<ApiResponse<Pico[]>> {
    return this.http.get<ApiResponse<Pico[]>>(`${ANALISIS_ADMIN_URL}/picos`, { params: aParams(filtros) });
  }
}

function aParams(filtros: object): HttpParams {
  let params = new HttpParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor !== undefined && valor !== null && valor !== '') {
      params = params.set(clave, String(valor));
    }
  }
  return params;
}

import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse } from '../models/api-response.model';
import { ReporteDetalle, ReporteListItem, ReportesFiltros } from '../models/reporte.model';
import { environment } from '../../../environments/environment';

const REPORTES_ADMIN_URL = `${environment.apiUrl}/api/v1/admin/reportes`;

@Injectable({ providedIn: 'root' })
export class ReportesAdminService {
  private readonly http = inject(HttpClient);

  /** Listado paginado. La paginación viaja en `meta`; los ítems en `data`. */
  listar(filtros: ReportesFiltros): Observable<ApiResponse<ReporteListItem[]>> {
    let params = new HttpParams();
    for (const [clave, valor] of Object.entries(filtros)) {
      if (valor !== undefined && valor !== null && valor !== '') {
        params = params.set(clave, String(valor));
      }
    }
    return this.http.get<ApiResponse<ReporteListItem[]>>(REPORTES_ADMIN_URL, { params });
  }

  detalle(id: number): Observable<ApiResponse<ReporteDetalle>> {
    return this.http.get<ApiResponse<ReporteDetalle>>(`${REPORTES_ADMIN_URL}/${id}`);
  }

  /**
   * CSV anonimizado (B4.6, `reporte.exportar`). Se baja como blob por HttpClient
   * y no con un `<a href>`: el token va en una cabecera. Devuelve la respuesta
   * entera porque el nombre del archivo (con el período) viene en
   * `Content-Disposition`. Sin rango, el back exporta los últimos 30 días.
   */
  exportarCsv(filtros: { desde?: string; hasta?: string }): Observable<HttpResponse<Blob>> {
    let params = new HttpParams();
    if (filtros.desde) {
      params = params.set('desde', filtros.desde);
    }
    if (filtros.hasta) {
      params = params.set('hasta', filtros.hasta);
    }
    return this.http.get(`${REPORTES_ADMIN_URL}/exportacion`, { params, responseType: 'blob', observe: 'response' });
  }
}

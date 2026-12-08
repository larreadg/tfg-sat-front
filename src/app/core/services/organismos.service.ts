import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse } from '../models/api-response.model';
import { ActualizarOrganismoInput, CrearOrganismoInput, Organismo } from '../models/organismo.model';
import { environment } from '../../../environments/environment';

const ORGANISMOS_URL = `${environment.apiUrl}/api/v1/admin/organismos`;

@Injectable({ providedIn: 'root' })
export class OrganismosService {
  private readonly http = inject(HttpClient);

  listar(soloActivos?: boolean): Observable<ApiResponse<Organismo[]>> {
    let params = new HttpParams();
    if (soloActivos !== undefined) {
      params = params.set('activo', String(soloActivos));
    }
    return this.http.get<ApiResponse<Organismo[]>>(ORGANISMOS_URL, { params });
  }

  crear(input: CrearOrganismoInput): Observable<ApiResponse<Organismo>> {
    return this.http.post<ApiResponse<Organismo>>(ORGANISMOS_URL, input);
  }

  actualizar(id: number, input: ActualizarOrganismoInput): Observable<ApiResponse<Organismo>> {
    return this.http.patch<ApiResponse<Organismo>>(`${ORGANISMOS_URL}/${id}`, input);
  }

  eliminar(id: number): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${ORGANISMOS_URL}/${id}`);
  }
}

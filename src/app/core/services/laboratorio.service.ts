import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { ApiResponse } from '../models/api-response.model';
import {
  CatalogoParametros,
  CrearMuestraInput,
  MuestraLaboratorio,
  MuestrasAlerta
} from '../models/laboratorio.model';
import { environment } from '../../../environments/environment';

const ADMIN_URL = `${environment.apiUrl}/api/v1/admin`;

@Injectable({ providedIn: 'root' })
export class LaboratorioService {
  private readonly http = inject(HttpClient);

  /** El catálogo es fijo (sale de la migración): se pide una vez por sesión. */
  private catalogo$?: Observable<ApiResponse<CatalogoParametros>>;

  parametros(): Observable<ApiResponse<CatalogoParametros>> {
    this.catalogo$ ??= this.http
      .get<ApiResponse<CatalogoParametros>>(`${ADMIN_URL}/parametros-calidad`)
      .pipe(shareReplay({ bufferSize: 1, refCount: false }));
    return this.catalogo$;
  }

  listarMuestras(alertaId: number): Observable<ApiResponse<MuestrasAlerta>> {
    return this.http.get<ApiResponse<MuestrasAlerta>>(`${ADMIN_URL}/alertas/${alertaId}/muestras-laboratorio`);
  }

  crearMuestra(alertaId: number, input: CrearMuestraInput): Observable<ApiResponse<MuestraLaboratorio>> {
    return this.http.post<ApiResponse<MuestraLaboratorio>>(
      `${ADMIN_URL}/alertas/${alertaId}/muestras-laboratorio`,
      input
    );
  }

  eliminarMuestra(muestraId: number): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${ADMIN_URL}/muestras-laboratorio/${muestraId}`);
  }
}

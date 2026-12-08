import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CardModule } from 'primeng/card';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { LaboratorioService } from '../../core/services/laboratorio.service';
import {
  ParametroCalidad,
  SECCION_ANEXO_LABEL,
  SeccionAnexoCalidad
} from '../../core/models/laboratorio.model';

/**
 * Notas del SISTEMA (no del reglamento) sobre filas puntuales. Se muestran
 * aparte de la observación del reglamento para que nunca se confundan con la
 * norma citada.
 */
const NOTAS_DEL_SISTEMA: Record<string, string> = {
  ARSENICO:
    'Así figura en el reglamento. Las Guías de la OMS fijan un valor guía de 0,01 mg/l: un resultado puede cumplir esta norma y aun así superar la guía.'
};

/**
 * F5.2: referencia de consulta del Anexo III del Reglamento de Calidad del
 * ERSSAN. Solo lectura: los valores salen del catálogo fijo del back, transcripto
 * del texto oficial.
 */
@Component({
  selector: 'app-guia-parametros',
  imports: [CardModule, MessageModule, SkeletonModule, TableModule, TagModule],
  templateUrl: './guia-parametros.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GuiaParametros {
  private readonly service = inject(LaboratorioService);

  readonly loading = signal(true);
  readonly error = signal(false);
  readonly norma = signal('');
  readonly parametros = signal<ParametroCalidad[]>([]);

  readonly secciones = computed(() =>
    (['A', 'B', 'C'] as SeccionAnexoCalidad[])
      .map((seccion) => ({
        seccion,
        titulo: SECCION_ANEXO_LABEL[seccion],
        filas: this.parametros().filter((p) => p.seccion === seccion)
      }))
      .filter((s) => s.filas.length > 0)
  );

  constructor() {
    this.service.parametros().subscribe({
      next: (res) => {
        this.norma.set(res.data?.norma ?? '');
        this.parametros.set(res.data?.items ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set(true);
      }
    });
  }

  notaDelSistema(codigo: string): string | null {
    return NOTAS_DEL_SISTEMA[codigo] ?? null;
  }
}

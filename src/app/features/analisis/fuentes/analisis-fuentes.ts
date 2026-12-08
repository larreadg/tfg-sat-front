import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { CardModule } from 'primeng/card';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { AnalisisService } from '../../../core/services/analisis.service';
import { AnalisisFiltros, ConteoSenal, PerfilFuentes } from '../../../core/models/analisis.model';
import { SENALES, textoPorcentaje } from '../analisis-formato';

/**
 * B4.1: qué señales aparecen según de dónde sale el agua. Responde "¿los pozos
 * reportan más olor que la red?" comparando porcentajes sobre quienes
 * respondieron cada pregunta, no sobre el total de reportes.
 */
@Component({
  selector: 'app-analisis-fuentes',
  imports: [CardModule, SkeletonModule, TableModule, TooltipModule],
  templateUrl: './analisis-fuentes.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AnalisisFuentes {
  private readonly service = inject(AnalisisService);

  readonly filtros = input.required<AnalisisFiltros>();

  readonly datos = signal<PerfilFuentes | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);

  readonly senales = SENALES;

  constructor() {
    effect(() => {
      const filtros = this.filtros();
      untracked(() => this.cargar(filtros));
    });
  }

  porcentaje(conteo: ConteoSenal): string {
    return textoPorcentaje(conteo.porcentaje);
  }

  detalle(conteo: ConteoSenal): string {
    return `${conteo.con} de ${conteo.respondidas} que respondieron`;
  }

  decimal(valor: number | null): string {
    return valor == null ? '—' : valor.toFixed(2);
  }

  private cargar(filtros: AnalisisFiltros): void {
    this.loading.set(true);
    this.error.set(false);
    this.service.obtenerFuentes(filtros).subscribe({
      next: (res) => {
        this.datos.set(res.data ?? null);
        this.loading.set(false);
      },
      error: () => {
        this.datos.set(null);
        this.loading.set(false);
        this.error.set(true);
      }
    });
  }
}

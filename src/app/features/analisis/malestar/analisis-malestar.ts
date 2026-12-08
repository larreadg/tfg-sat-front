import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { CardModule } from 'primeng/card';
import { ChartModule } from 'primeng/chart';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { AnalisisService } from '../../../core/services/analisis.service';
import { TemaService } from '../../../core/services/tema.service';
import { AnalisisFiltros, Malestar } from '../../../core/models/analisis.model';
import { COLOR_NIVEL, COLOR_SIN_NIVEL } from '../../../shared/etiquetas/nivel-colores';
import { etiquetaDia, textoPorcentaje } from '../analisis-formato';

/**
 * B4.3: vigilancia de malestar. Es la señal sindrómica: un aumento de gente que
 * dice haberse sentido mal después de tomar el agua puede anticipar un brote
 * antes que cualquier análisis de laboratorio. No es un diagnóstico.
 */
@Component({
  selector: 'app-analisis-malestar',
  imports: [CardModule, ChartModule, SkeletonModule, TableModule],
  templateUrl: './analisis-malestar.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AnalisisMalestar {
  private readonly service = inject(AnalisisService);
  private readonly tema = inject(TemaService);

  readonly filtros = input.required<AnalisisFiltros>();

  readonly datos = signal<Malestar | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);

  readonly porcentajeGeneral = computed(() => {
    const d = this.datos();
    return d && d.respondieron > 0 ? textoPorcentaje((d.conMalestar / d.respondieron) * 100) : '—';
  });

  readonly serieData = computed(() => {
    const serie = this.datos()?.serie ?? [];
    return {
      labels: serie.map((dia) => etiquetaDia(dia.fecha)),
      datasets: [
        {
          type: 'line' as const,
          label: 'Con malestar',
          data: serie.map((dia) => dia.conMalestar),
          borderColor: COLOR_NIVEL[3],
          backgroundColor: COLOR_NIVEL[3],
          tension: 0.3,
          pointRadius: 2,
          order: 0
        },
        {
          type: 'bar' as const,
          label: 'Reportes',
          data: serie.map((dia) => dia.reportes),
          backgroundColor: COLOR_SIN_NIVEL,
          borderRadius: 4,
          maxBarThickness: 24,
          order: 1
        }
      ]
    };
  });

  readonly serieOpciones = computed(() => {
    const textoTenue = this.tema.token('--p-text-muted-color');
    const borde = this.tema.token('--p-content-border-color');
    return {
      maintainAspectRatio: false,
      interaction: { mode: 'index' as const, intersect: false },
      plugins: {
        legend: {
          position: 'bottom' as const,
          labels: { color: textoTenue, usePointStyle: true, boxWidth: 8, boxHeight: 8 }
        }
      },
      scales: {
        x: { ticks: { color: textoTenue, maxRotation: 0, autoSkipPadding: 16 }, grid: { display: false } },
        y: {
          beginAtZero: true,
          ticks: { color: textoTenue, precision: 0 },
          grid: { color: borde, drawTicks: false },
          border: { display: false }
        }
      }
    };
  });

  constructor() {
    // `onCleanup` cancela la request anterior: si se aplican dos períodos
    // seguidos y la primera respuesta llega última, no pisa a la nueva.
    effect((onCleanup) => {
      const filtros = this.filtros();
      const suscripcion = untracked(() => this.cargar(filtros));
      onCleanup(() => suscripcion.unsubscribe());
    });
  }

  porcentaje(valor: number | null): string {
    return textoPorcentaje(valor);
  }

  private cargar(filtros: AnalisisFiltros): Subscription {
    this.loading.set(true);
    this.error.set(false);
    return this.service.obtenerMalestar(filtros).subscribe({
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

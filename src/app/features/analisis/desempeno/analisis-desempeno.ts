import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { CardModule } from 'primeng/card';
import { ChartModule } from 'primeng/chart';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { AnalisisService } from '../../../core/services/analisis.service';
import { TemaService } from '../../../core/services/tema.service';
import { AnalisisFiltros, Desempeno, Tiempo } from '../../../core/models/analisis.model';
import { ResultadoVerificacion } from '../../../core/models/alerta.model';
import {
  resultadoVerificacionLabel,
  resultadoVerificacionSeveridad
} from '../../../shared/etiquetas/alerta-etiquetas';
import { COLOR_NIVEL, COLOR_SIN_NIVEL } from '../../../shared/etiquetas/nivel-colores';
import { duracionDesdeMinutos, etiquetaDia, textoPorcentaje } from '../analisis-formato';

/**
 * B4.4: ¿el sistema sirve? Los cuatro atributos con los que la EPA evalúa un
 * sistema de alerta temprana de agua: cobertura (llega a donde tiene que
 * llegar), oportunidad (avisa a tiempo), ocurrencia (lo que avisa se confirma)
 * y sostenibilidad (la gente sigue reportando).
 */
@Component({
  selector: 'app-analisis-desempeno',
  imports: [CardModule, ChartModule, SkeletonModule, TagModule],
  templateUrl: './analisis-desempeno.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AnalisisDesempeno {
  private readonly service = inject(AnalisisService);
  private readonly tema = inject(TemaService);

  readonly filtros = input.required<AnalisisFiltros>();

  readonly datos = signal<Desempeno | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);

  readonly tiempos = computed(() => {
    const o = this.datos()?.oportunidad;
    if (!o) {
      return [];
    }
    return [
      { etiqueta: 'Del reporte a la alerta', ayuda: 'Cuánto tarda el sistema en levantar la alerta', tiempo: o.reporteAAlerta },
      { etiqueta: 'De la alerta a la revisión', ayuda: 'Cuánto tarda un analista en tomarla', tiempo: o.alertaARevision },
      { etiqueta: 'De la alerta al cierre', ayuda: 'Ciclo completo, hasta cerrar o descartar', tiempo: o.alertaACierre }
    ];
  });

  readonly semanasData = computed(() => {
    const semanas = this.datos()?.sostenibilidad.semanas ?? [];
    return {
      labels: semanas.map((s) => etiquetaDia(s.semana)),
      datasets: [
        {
          label: 'Reportes',
          data: semanas.map((s) => s.reportes),
          backgroundColor: COLOR_SIN_NIVEL,
          borderRadius: 4,
          maxBarThickness: 28
        },
        {
          label: 'Personas',
          data: semanas.map((s) => s.reportantes),
          backgroundColor: COLOR_NIVEL[1],
          borderRadius: 4,
          maxBarThickness: 28
        }
      ]
    };
  });

  readonly semanasOpciones = computed(() => {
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
        x: { ticks: { color: textoTenue, maxRotation: 0 }, grid: { display: false } },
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

  duracion(minutos: number | null): string {
    return duracionDesdeMinutos(minutos);
  }

  casos(tiempo: Tiempo): string {
    return tiempo.casos === 1 ? '1 caso' : `${tiempo.casos} casos`;
  }

  porcentaje(valor: number | null): string {
    return textoPorcentaje(valor);
  }

  resultadoLabel(resultado: string): string {
    return resultadoVerificacionLabel(resultado as ResultadoVerificacion);
  }

  resultadoSeveridad(resultado: string) {
    return resultadoVerificacionSeveridad(resultado as ResultadoVerificacion);
  }

  private cargar(filtros: AnalisisFiltros): Subscription {
    this.loading.set(true);
    this.error.set(false);
    return this.service.obtenerDesempeno(filtros).subscribe({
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

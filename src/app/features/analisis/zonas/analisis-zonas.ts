import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { AnalisisService } from '../../../core/services/analisis.service';
import { AnalisisFiltros, Pico, Recurrencia } from '../../../core/models/analisis.model';
import { etiquetaDia } from '../analisis-formato';

/**
 * B4.2 + B4.5: dónde se repiten los reportes. Dos lecturas distintas:
 *   - Zonas recurrentes: barrios que vuelven a reportar mes tras mes. Mira su
 *     propia ventana en meses, porque "recurrente" en 30 días no dice nada.
 *   - Picos: distritos donde la última semana se disparó respecto de lo
 *     habitual. Sigue el período del filtro.
 */
@Component({
  selector: 'app-analisis-zonas',
  imports: [DatePipe, FormsModule, CardModule, SelectModule, SkeletonModule, TableModule, TagModule, TooltipModule],
  templateUrl: './analisis-zonas.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AnalisisZonas {
  private readonly service = inject(AnalisisService);

  readonly filtros = input.required<AnalisisFiltros>();

  readonly opcionesMeses = [
    { label: 'Últimos 3 meses', value: 3 },
    { label: 'Últimos 6 meses', value: 6 },
    { label: 'Últimos 12 meses', value: 12 },
    { label: 'Últimos 24 meses', value: 24 }
  ];
  readonly meses = signal(12);

  readonly zonas = signal<Recurrencia | null>(null);
  readonly loadingZonas = signal(false);
  readonly errorZonas = signal(false);

  readonly picos = signal<Pico[]>([]);
  readonly loadingPicos = signal(false);
  readonly errorPicos = signal(false);

  constructor() {
    // `onCleanup` cancela la request anterior: si se aplican dos períodos
    // seguidos y la primera respuesta llega última, no pisa a la nueva.
    effect((onCleanup) => {
      const meses = this.meses();
      const suscripcion = untracked(() => this.cargarZonas(meses));
      onCleanup(() => suscripcion.unsubscribe());
    });
    effect((onCleanup) => {
      const filtros = this.filtros();
      const suscripcion = untracked(() => this.cargarPicos(filtros));
      onCleanup(() => suscripcion.unsubscribe());
    });
  }

  cambiarMeses(meses: number): void {
    this.meses.set(meses);
  }

  semana(fecha: string): string {
    return etiquetaDia(fecha);
  }

  lugar(departamento: string | null, distrito: string): string {
    return departamento ? `${distrito} (${departamento})` : distrito;
  }

  private cargarZonas(meses: number): Subscription {
    this.loadingZonas.set(true);
    this.errorZonas.set(false);
    return this.service.obtenerZonas(meses).subscribe({
      next: (res) => {
        this.zonas.set(res.data ?? null);
        this.loadingZonas.set(false);
      },
      error: () => {
        this.zonas.set(null);
        this.loadingZonas.set(false);
        this.errorZonas.set(true);
      }
    });
  }

  private cargarPicos(filtros: AnalisisFiltros): Subscription {
    this.loadingPicos.set(true);
    this.errorPicos.set(false);
    return this.service.listarPicos(filtros).subscribe({
      next: (res) => {
        this.picos.set(res.data ?? []);
        this.loadingPicos.set(false);
      },
      error: () => {
        this.picos.set([]);
        this.loadingPicos.set(false);
        this.errorPicos.set(true);
      }
    });
  }
}

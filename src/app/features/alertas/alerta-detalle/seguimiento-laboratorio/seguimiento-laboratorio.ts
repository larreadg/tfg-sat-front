import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { forkJoin } from 'rxjs';
import { LaboratorioService } from '../../../../core/services/laboratorio.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ApiResponse } from '../../../../core/models/api-response.model';
import {
  CrearMuestraInput,
  MuestraLaboratorio,
  ParametroCalidad,
  ResultadoParametro,
  ResumenLaboratorio
} from '../../../../core/models/laboratorio.model';
import { RECURSO, permiso } from '../../../../core/models/permiso.model';
import { escaparHtml } from '../../../../shared/escapar-html';

interface FilaResultado {
  clave: number;
  parametroId: number | null;
  valor: number | null;
  aceptable: boolean | null;
}

interface OpcionParametro {
  label: string;
  value: number;
}

/**
 * Pestaña Laboratorio (Fase 5): muestras de agua analizadas para esta alerta,
 * evaluadas contra el Anexo III del Reglamento de Calidad del ERSSAN. El
 * "cumple / no cumple" lo calcula el back contra el catálogo; acá solo se pinta.
 */
@Component({
  selector: 'app-seguimiento-laboratorio',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    ConfirmDialogModule,
    DatePickerModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    SkeletonModule,
    TableModule,
    TagModule,
    TextareaModule,
    TooltipModule
  ],
  providers: [ConfirmationService],
  templateUrl: './seguimiento-laboratorio.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SeguimientoLaboratorio implements OnInit {
  private readonly service = inject(LaboratorioService);
  private readonly authService = inject(AuthService);
  private readonly messageService = inject(MessageService);
  private readonly confirmationService = inject(ConfirmationService);

  readonly alertaId = input.required<number>();

  /** Avisa al detalle para que actualice el contador de la pestaña. */
  readonly muestrasCambiaron = output<ResumenLaboratorio>();

  protected readonly puedeCargar = this.authService.tienePermiso(permiso(RECURSO.MUESTRA_LABORATORIO, 'crear'));
  protected readonly puedeEliminar = this.authService.tienePermiso(
    permiso(RECURSO.MUESTRA_LABORATORIO, 'eliminar')
  );

  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly muestras = signal<MuestraLaboratorio[]>([]);
  protected readonly resumen = signal<ResumenLaboratorio | null>(null);
  protected readonly parametros = signal<ParametroCalidad[]>([]);
  protected readonly norma = signal('');
  protected readonly eliminando = signal<number | null>(null);

  /** Solo los que se evalúan en una muestra (los criterios anuales quedan afuera). */
  protected readonly opcionesParametro = computed<OpcionParametro[]>(() =>
    this.parametros()
      .filter((p) => p.admiteResultado)
      .map((p) => ({
        label: `${p.nombre}${p.unidad ? ` (${p.unidad})` : ''} · ${p.grupo}`,
        value: p.id
      }))
  );

  protected readonly opcionesAceptable = [
    { label: 'Aceptable', value: true },
    { label: 'No aceptable', value: false }
  ];

  // --- Diálogo de carga ---
  protected readonly dialogVisible = signal(false);
  protected readonly guardando = signal(false);
  protected readonly hoy = new Date();
  protected fecha: Date | null = null;
  protected puntoMuestreo = '';
  protected laboratorio = '';
  protected observacion = '';
  protected readonly filas = signal<FilaResultado[]>([]);
  private siguienteClave = 0;

  ngOnInit(): void {
    this.cargar();
  }

  protected parametro(id: number | null): ParametroCalidad | undefined {
    return id === null ? undefined : this.parametros().find((p) => p.id === id);
  }

  protected severidadCumple(cumple: boolean | null): 'success' | 'danger' | 'secondary' {
    return cumple === null ? 'secondary' : cumple ? 'success' : 'danger';
  }

  protected textoCumple(cumple: boolean | null): string {
    return cumple === null ? 'Sin evaluar' : cumple ? 'Cumple' : 'Fuera de norma';
  }

  protected valorTexto(r: ResultadoParametro): string {
    if (r.aceptable !== null) {
      return r.aceptable ? 'Aceptable' : 'No aceptable';
    }
    return r.valor === null ? '—' : `${r.valor.toLocaleString('es-PY', { maximumFractionDigits: 4 })}${r.unidad ? ` ${r.unidad}` : ''}`;
  }

  /** `2026-12-08` -> `08/12/2026`: es fecha de calendario, no instante. */
  protected fechaTexto(fecha: string): string {
    const [anio, mes, dia] = fecha.split('-');
    return `${dia}/${mes}/${anio}`;
  }

  // --- Carga ---

  protected abrirCarga(): void {
    this.fecha = new Date();
    this.puntoMuestreo = '';
    this.laboratorio = '';
    this.observacion = '';
    this.filas.set([this.filaVacia()]);
    this.dialogVisible.set(true);
  }

  protected agregarFila(): void {
    this.filas.update((filas) => [...filas, this.filaVacia()]);
  }

  protected quitarFila(clave: number): void {
    this.filas.update((filas) => filas.filter((f) => f.clave !== clave));
  }

  /** Al cambiar el parámetro, el dato cargado puede ser del tipo equivocado. */
  protected alCambiarParametro(fila: FilaResultado): void {
    fila.valor = null;
    fila.aceptable = null;
  }

  protected puedeGuardar(): boolean {
    const filas = this.filas();
    return (
      !!this.fecha &&
      this.puntoMuestreo.trim().length > 0 &&
      this.laboratorio.trim().length > 0 &&
      filas.length > 0 &&
      filas.every((f) => {
        const p = this.parametro(f.parametroId);
        return !!p && (p.cualitativo ? f.aceptable !== null : f.valor !== null);
      }) &&
      new Set(filas.map((f) => f.parametroId)).size === filas.length
    );
  }

  protected guardar(): void {
    if (!this.puedeGuardar() || !this.fecha) {
      return;
    }
    const input: CrearMuestraInput = {
      fechaMuestra: fechaCalendario(this.fecha),
      puntoMuestreo: this.puntoMuestreo.trim(),
      laboratorio: this.laboratorio.trim(),
      observacion: this.observacion.trim() || undefined,
      resultados: this.filas().map((f) => {
        const p = this.parametro(f.parametroId)!;
        return p.cualitativo
          ? { parametroId: p.id, aceptable: f.aceptable! }
          : { parametroId: p.id, valor: f.valor! };
      })
    };
    this.guardando.set(true);
    this.service.crearMuestra(this.alertaId(), input).subscribe({
      next: () => {
        this.guardando.set(false);
        this.dialogVisible.set(false);
        this.messageService.add({ severity: 'success', summary: 'Muestra cargada', detail: 'Se evaluó contra el Anexo III.' });
        this.cargar(true);
      },
      error: (err) => {
        this.guardando.set(false);
        this.mostrarError(err, 'No se pudo cargar la muestra.');
      }
    });
  }

  protected confirmarEliminar(muestra: MuestraLaboratorio): void {
    this.confirmationService.confirm({
      header: 'Eliminar muestra',
      // `escaparHtml`: p-confirmdialog pinta el mensaje con innerHTML y el punto
      // de muestreo lo escribió una persona.
      message: `¿Eliminar la muestra del ${this.fechaTexto(muestra.fechaMuestra)} (${escaparHtml(muestra.puntoMuestreo)})? Queda registrado en la auditoría.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.eliminar(muestra)
    });
  }

  private eliminar(muestra: MuestraLaboratorio): void {
    this.eliminando.set(muestra.id);
    this.service.eliminarMuestra(muestra.id).subscribe({
      next: () => {
        this.eliminando.set(null);
        this.cargar(true);
      },
      error: (err) => {
        this.eliminando.set(null);
        this.mostrarError(err, 'No se pudo eliminar la muestra.');
      }
    });
  }

  private filaVacia(): FilaResultado {
    return { clave: this.siguienteClave++, parametroId: null, valor: null, aceptable: null };
  }

  private cargar(avisar = false): void {
    this.error.set(false);
    forkJoin({ catalogo: this.service.parametros(), muestras: this.service.listarMuestras(this.alertaId()) }).subscribe({
      next: ({ catalogo, muestras }) => {
        this.parametros.set(catalogo.data?.items ?? []);
        this.norma.set(catalogo.data?.norma ?? '');
        this.muestras.set(muestras.data?.items ?? []);
        this.resumen.set(muestras.data?.resumen ?? null);
        this.loading.set(false);
        if (avisar && muestras.data) {
          this.muestrasCambiaron.emit(muestras.data.resumen);
        }
      },
      error: () => {
        this.loading.set(false);
        this.error.set(true);
      }
    });
  }

  private mostrarError(err: { error?: unknown }, porDefecto: string): void {
    const mensaje = (err.error as ApiResponse<null> | undefined)?.message ?? porDefecto;
    this.messageService.add({ severity: 'error', summary: 'Error', detail: mensaje });
  }
}

/** Fecha de calendario local como `YYYY-MM-DD` (sin pasar por UTC). */
function fechaCalendario(fecha: Date): string {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

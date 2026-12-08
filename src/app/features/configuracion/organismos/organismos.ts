import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TooltipModule } from 'primeng/tooltip';
import { AuthService } from '../../../core/services/auth.service';
import { OrganismosService } from '../../../core/services/organismos.service';
import { ApiResponse } from '../../../core/models/api-response.model';
import { CrearOrganismoInput, Organismo } from '../../../core/models/organismo.model';
import { permiso, RECURSO } from '../../../core/models/permiso.model';
import { escaparHtml } from '../../../shared/escapar-html';

/**
 * ABM de organismos destinatarios (B3.1): a quién se deriva una alerta.
 *
 * La SIGLA es la clave estable: la derivación sugerida apunta a ERSSAN, DIGESA y
 * SENASA por sigla, así que cambiarla deja de sugerir ese organismo. Un organismo
 * con usuarios o alertas no se elimina: se desactiva.
 */
@Component({
  selector: 'app-configuracion-organismos',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    ConfirmDialogModule,
    DialogModule,
    InputTextModule,
    MessageModule,
    SkeletonModule,
    TableModule,
    TagModule,
    TextareaModule,
    ToggleSwitchModule,
    TooltipModule
  ],
  providers: [ConfirmationService],
  templateUrl: './organismos.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Organismos {
  private readonly service = inject(OrganismosService);
  private readonly authService = inject(AuthService);
  private readonly messageService = inject(MessageService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly fb = inject(FormBuilder);

  readonly organismos = signal<Organismo[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);

  readonly puedeCrear = this.authService.tienePermiso(permiso(RECURSO.ORGANISMO, 'crear'));
  readonly puedeEditar = this.authService.tienePermiso(permiso(RECURSO.ORGANISMO, 'editar'));
  readonly puedeEliminar = this.authService.tienePermiso(permiso(RECURSO.ORGANISMO, 'eliminar'));

  readonly formVisible = signal(false);
  readonly enEdicion = signal<Organismo | null>(null);
  readonly guardando = signal(false);
  readonly errorServidor = signal<string | null>(null);
  readonly titulo = computed(() => (this.enEdicion() ? 'Editar organismo' : 'Nuevo organismo'));

  readonly filasSkeleton = Array.from({ length: 3 });

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(150)]],
    sigla: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(20), Validators.pattern(/^[A-Za-z0-9_-]+$/)]],
    descripcion: ['', [Validators.maxLength(500)]],
    correoContacto: ['', [Validators.email, Validators.maxLength(200)]],
    activo: [true]
  });

  constructor() {
    this.cargar();
  }

  isFieldInvalid(nombre: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[nombre];
    return control.invalid && (control.dirty || control.touched);
  }

  nuevo(): void {
    this.enEdicion.set(null);
    this.errorServidor.set(null);
    this.form.reset({ nombre: '', sigla: '', descripcion: '', correoContacto: '', activo: true });
    this.formVisible.set(true);
  }

  editar(organismo: Organismo): void {
    this.enEdicion.set(organismo);
    this.errorServidor.set(null);
    this.form.reset({
      nombre: organismo.nombre,
      sigla: organismo.sigla,
      descripcion: organismo.descripcion ?? '',
      correoContacto: organismo.correoContacto ?? '',
      activo: organismo.activo
    });
    this.formVisible.set(true);
  }

  guardar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const valor = this.form.getRawValue();
    const input: CrearOrganismoInput = {
      nombre: valor.nombre.trim(),
      sigla: valor.sigla.trim().toUpperCase(),
      descripcion: valor.descripcion.trim() || null,
      correoContacto: valor.correoContacto.trim() || null,
      activo: valor.activo
    };

    const actual = this.enEdicion();
    this.guardando.set(true);
    this.errorServidor.set(null);
    const peticion = actual ? this.service.actualizar(actual.id, input) : this.service.crear(input);
    peticion.subscribe({
      next: () => {
        this.guardando.set(false);
        this.formVisible.set(false);
        this.messageService.add({
          severity: 'success',
          summary: actual ? 'Organismo actualizado' : 'Organismo creado',
          detail: `${input.sigla} quedó guardado.`
        });
        this.cargar();
      },
      error: (err: unknown) => {
        this.guardando.set(false);
        this.errorServidor.set(
          (err as { error?: ApiResponse<null> })?.error?.message ?? 'No se pudo guardar el organismo.'
        );
      }
    });
  }

  eliminar(organismo: Organismo): void {
    this.confirmationService.confirm({
      header: 'Eliminar organismo',
      message: `¿Eliminar ${escaparHtml(organismo.sigla)} (${escaparHtml(organismo.nombre)})? No se puede deshacer.`,
      icon: 'pi pi-exclamation-triangle',
      rejectButtonProps: { label: 'Cancelar', severity: 'secondary', text: true, rounded: true },
      acceptButtonProps: { label: 'Eliminar', severity: 'danger', rounded: true },
      accept: () =>
        this.service.eliminar(organismo.id).subscribe({
          next: () => {
            this.messageService.add({
              severity: 'success',
              summary: 'Organismo eliminado',
              detail: `Se eliminó ${organismo.sigla}.`
            });
            this.cargar();
          },
          error: (err: unknown) => {
            const mensaje =
              (err as { error?: ApiResponse<null> })?.error?.message ?? 'No se pudo eliminar el organismo.';
            this.messageService.add({ severity: 'error', summary: 'Error', detail: mensaje });
          }
        })
    });
  }

  /** Solo se puede borrar uno que nunca se usó (el back lo valida igual). */
  enUso(organismo: Organismo): boolean {
    return organismo.cantidadUsuarios > 0 || organismo.cantidadAlertas > 0;
  }

  cargar(): void {
    this.loading.set(true);
    this.error.set(false);
    this.service.listar().subscribe({
      next: (res) => {
        this.organismos.set(res.data ?? []);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(true);
        const mensaje = (err.error as ApiResponse<null>)?.message ?? 'No se pudieron cargar los organismos.';
        this.messageService.add({ severity: 'error', summary: 'Error', detail: mensaje });
      }
    });
  }
}

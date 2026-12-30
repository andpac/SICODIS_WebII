import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { ConfirmationService, MessageService } from 'primeng/api';

import { UserAuthService } from '../../../auth/user-auth.service';
import { FilaPresupuestoIac, PresupuestoIac } from '../../../models/sgr-iac.models';
import { D, sumar } from '../../../motor-sgr/decimal';
import { SgrIacService } from '../../../services/sgr-iac.service';
import { descargarPlantillaPresupuesto } from '../../../utils/iac-excel';
import { leerPresupuesto } from '../../../utils/iac-presupuesto';
import { NumberFormatPipe } from '../../../utils/numberFormatPipe';
import { SelectorArchivoComponent } from '../../shared/selector-archivo/selector-archivo.component';

/**
 * Presupuesto del bienio por beneficiario y concepto.
 *
 * SICODIS lo lee de su base de datos; el cálculo local necesita que se cargue.
 * Es uno por vigencia: lo comparten todas sus IAC.
 */
@Component({
  selector: 'app-paso-presupuesto',
  standalone: true,
  imports: [CommonModule, ButtonModule, NumberFormatPipe, SelectorArchivoComponent],
  templateUrl: './paso-presupuesto.component.html',
  styleUrl: './paso-determinaciones.component.scss',
})
export class PasoPresupuestoComponent implements OnInit {

  private iacService = inject(SgrIacService);
  private mensajes = inject(MessageService);
  private confirmacion = inject(ConfirmationService);
  private auth = inject(UserAuthService);

  @Input({ required: true }) idVigencia!: number;
  @Input({ required: true }) bienio!: string;
  @Input() soloLectura = false;

  @Output() cambio = new EventEmitter<void>();

  presupuesto: PresupuestoIac | null = null;
  total = 0;
  cargando = true;
  procesando = false;
  errores: string[] = [];
  archivoConErrores = '';

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.iacService.getPresupuesto(this.idVigencia).subscribe(p => {
      this.presupuesto = p;
      this.total = p ? sumar(p.filas.map(f => new D(f.valor))).toNumber() : 0;
      this.cargando = false;
    });
  }

  async onArchivoSeleccionado(archivo: File): Promise<void> {
    this.procesando = true;
    this.errores = [];
    try {
      const lectura = await leerPresupuesto(archivo);
      if (lectura.errores.length) {
        this.errores = lectura.errores;
        this.archivoConErrores = archivo.name;
        return;
      }
      this.confirmarYGuardar(archivo.name, lectura.filas);
    } catch (e) {
      console.error('Error al leer el presupuesto:', e);
      this.error('No fue posible leer el archivo. Verifique que sea un Excel .xlsx válido y no esté protegido.');
    } finally {
      this.procesando = false;
    }
  }

  private confirmarYGuardar(nombreArchivo: string, filas: FilaPresupuestoIac[]): void {
    if (!this.presupuesto) { this.guardar(nombreArchivo, filas); return; }
    this.confirmacion.confirm({
      header: 'Reemplazar el presupuesto',
      message: `El presupuesto ${this.bienio} lo comparten todas las IAC de la vigencia. Al reemplazarlo, `
             + 'las que estén calculadas y sin enviar volverán a borrador. ¿Desea continuar?',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Reemplazar',
      rejectLabel: 'Cancelar',
      accept: () => this.guardar(nombreArchivo, filas),
    });
  }

  private guardar(nombreArchivo: string, filas: FilaPresupuestoIac[]): void {
    this.iacService.guardarPresupuesto({
      idVigencia: this.idVigencia, bienio: this.bienio, nombreArchivo, filas,
      fechaCargue: new Date().toISOString(), usuarioCargue: this.auth.usuario() || 'anonimo',
    }).subscribe(respuesta => {
      this.mensajes.add({ severity: 'success', summary: 'Operación exitosa', detail: respuesta.mensaje });
      this.cargar();
      this.cambio.emit();
    });
  }

  descargarPlantilla(): void {
    descargarPlantillaPresupuesto().catch(() => this.error('No fue posible generar la plantilla.'));
  }

  error(mensaje: string): void {
    this.mensajes.add({ severity: 'error', summary: 'Operación no realizada', detail: mensaje });
  }
}

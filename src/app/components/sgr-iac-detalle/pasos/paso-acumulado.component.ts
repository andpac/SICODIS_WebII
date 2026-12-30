import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { MessageService } from 'primeng/api';

import { UserAuthService } from '../../../auth/user-auth.service';
import { AcumuladoFuncionamientoIac } from '../../../models/sgr-iac.models';
import { D, sumar } from '../../../motor-sgr/decimal';
import { SgrIacService } from '../../../services/sgr-iac.service';
import { leerAcumulado } from '../../../utils/iac-acumulado';
import { descargarPlantillaAcumulado } from '../../../utils/iac-excel';
import { NumberFormatPipe } from '../../../utils/numberFormatPipe';
import { SelectorArchivoComponent } from '../../shared/selector-archivo/selector-archivo.component';

/**
 * Funcionamiento distribuido en el bienio hasta el mes anterior.
 *
 * Permite limitar cada entidad al saldo de su presupuesto. Es propio de cada
 * IAC, porque el acumulado cambia todos los meses.
 */
@Component({
  selector: 'app-paso-acumulado',
  standalone: true,
  imports: [CommonModule, ButtonModule, NumberFormatPipe, SelectorArchivoComponent],
  templateUrl: './paso-acumulado.component.html',
  styleUrl: './paso-determinaciones.component.scss',
})
export class PasoAcumuladoComponent implements OnInit {

  private iacService = inject(SgrIacService);
  private mensajes = inject(MessageService);
  private auth = inject(UserAuthService);

  @Input({ required: true }) idIac!: number;
  @Input({ required: true }) idVigencia!: number;
  @Input() soloLectura = false;

  @Output() cambio = new EventEmitter<void>();

  acumulado: AcumuladoFuncionamientoIac | null = null;
  total = 0;
  cargando = true;
  procesando = false;
  errores: string[] = [];
  archivoConErrores = '';

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.iacService.getAcumulado(this.idIac).subscribe(a => {
      this.acumulado = a;
      this.total = a ? sumar(a.filas.map(f => new D(f.valor))).toNumber() : 0;
      this.cargando = false;
    });
  }

  async onArchivoSeleccionado(archivo: File): Promise<void> {
    this.procesando = true;
    this.errores = [];
    try {
      const { filas, errores } = await leerAcumulado(archivo);
      if (errores.length) {
        this.errores = errores;
        this.archivoConErrores = archivo.name;
        return;
      }
      this.iacService.guardarAcumulado(this.idIac, {
        nombreArchivo: archivo.name, filas,
        fechaCargue: new Date().toISOString(), usuarioCargue: this.auth.usuario() || 'anonimo',
      }).subscribe(respuesta => {
        if (!respuesta.ok) { this.error(respuesta.mensaje); return; }
        this.mensajes.add({ severity: 'success', summary: 'Operación exitosa', detail: respuesta.mensaje });
        this.cargar();
        this.cambio.emit();
      });
    } catch (e) {
      console.error('Error al leer el acumulado de Funcionamiento:', e);
      this.error('No fue posible leer el archivo. Verifique que sea un Excel .xlsx válido y no esté protegido.');
    } finally {
      this.procesando = false;
    }
  }

  /** La plantilla sale del presupuesto, para que no falte ninguna entidad. */
  descargarPlantilla(): void {
    this.iacService.getPresupuesto(this.idVigencia).subscribe(presupuesto => {
      if (!presupuesto) { this.error('Cargue primero el presupuesto: la plantilla se arma con sus entidades.'); return; }
      descargarPlantillaAcumulado(presupuesto).catch(() => this.error('No fue posible generar la plantilla.'));
    });
  }

  error(mensaje: string): void {
    this.mensajes.add({ severity: 'error', summary: 'Operación no realizada', detail: mensaje });
  }
}

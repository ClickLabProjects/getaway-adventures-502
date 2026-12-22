import { ApiProperty } from '@nestjs/swagger';

export class TourDto {
  @ApiProperty() id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() nombre!: string;
  @ApiProperty({ nullable: true, type: String }) nombre_en!: string | null;
  @ApiProperty() destino!: string;
  @ApiProperty({ nullable: true, type: String }) destino_en!: string | null;
  @ApiProperty() descripcion!: string;
  @ApiProperty({ nullable: true, type: String }) descripcion_en!: string | null;
  @ApiProperty() duracion!: string;
  @ApiProperty({ nullable: true, type: String }) duracion_en!: string | null;
  @ApiProperty({ type: [String] }) incluye!: string[];
  @ApiProperty({ type: [String] }) incluye_en!: string[];
  @ApiProperty() punto_salida!: string;
  @ApiProperty({ nullable: true, type: String }) punto_salida_en!: string | null;
  @ApiProperty({ nullable: true, type: String }) horario!: string | null;
  @ApiProperty({ nullable: true, type: String }) horario_en!: string | null;
  @ApiProperty({ nullable: true, type: String }) imagen_url!: string | null;
  @ApiProperty({ type: [String] }) galeria!: string[];
  @ApiProperty() precio_q!: number;
  @ApiProperty({ enum: ['personas', 'vehiculos'], description: 'Qué cuenta el cupo: personas o vehículos (ATV)' }) unidad_cupo!: 'personas' | 'vehiculos';
  @ApiProperty({ nullable: true, type: Number, description: 'Precio por acompañante; null si el tour no admite acompañantes' }) precio_acompanante_q!: number | null;
  @ApiProperty({ nullable: true, type: Number }) lat!: number | null;
  @ApiProperty({ nullable: true, type: Number }) lng!: number | null;
  @ApiProperty({ nullable: true, type: String, example: '08:00', description: 'HH:MM, hora de Guatemala' })
  hora_salida!: string | null;
  @ApiProperty({ description: 'Máximo de personas por reservación web (el del tour o el global)' }) max_personas_web!: number;
  @ApiProperty({ description: 'Porcentaje de anticipo (el del tour o el global; 0 = sin anticipo)' }) pct_anticipo!: number;
}

export class SalidaDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: '2030-06-15', description: 'Fecha de negocio (Guatemala)' }) fecha!: string;
  @ApiProperty({ example: '08:00', description: 'HH:MM Guatemala; hora efectiva de la salida' }) hora!: string;
  @ApiProperty() cupo!: number;
  @ApiProperty() disponibles!: number;
  @ApiProperty({ description: 'Precio especial de la salida o el del tour' }) precio_q!: number;
}

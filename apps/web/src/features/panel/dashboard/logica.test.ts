import { describe, expect, it } from 'vitest';
import { aPuntos, pct } from './logica';

describe('dashboard/logica', () => {
  it('formatea porcentajes', () => {
    expect(pct(50)).toBe('50%');
    expect(pct(33.3)).toBe('33.3%');
    expect(pct(120)).toBe('120%');
  });
  it('arma un punto por salida con detalle de cupo', () => {
    const p = aPuntos([
      { salida_id: '1', fecha: '2026-12-24', hora: '07:00:00', tour: 'Volcán', unidad_cupo: 'personas', cupo: 10, ocupados: 4, porcentaje: 40 },
      { salida_id: '2', fecha: '2026-12-25', hora: null, tour: 'ATV', unidad_cupo: 'vehiculos', cupo: 5, ocupados: 6, porcentaje: 120 },
    ]);
    expect(p[0].value).toBe(40);
    expect(p[0].label).toContain('7:00 am');
    expect(p[0].label).toContain('Volcán');
    expect(p[0].detalle).toBe('4 de 10 personas');
    expect(p[1].detalle).toBe('6 de 5 vehículos');
    expect(p[1].label).not.toContain('am');
  });
});

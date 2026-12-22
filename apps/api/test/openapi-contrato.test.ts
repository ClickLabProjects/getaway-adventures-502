import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CODIGOS_ERROR } from '../../../packages/contratos/src/codigos-error';

interface Op {
  requestBody?: { content?: Record<string, { schema?: { $ref?: string; type?: string } }> };
  responses?: Record<string, { content?: Record<string, { schema?: { $ref?: string } }> }>;
}
interface Doc {
  paths: Record<string, Record<string, Op>>;
  components: { schemas: Record<string, { type?: string; properties?: Record<string, { enum?: string[] }> }> };
}

const doc = JSON.parse(readFileSync(resolve(__dirname, '../../../packages/contratos/openapi.json'), 'utf8')) as Doc;
/** Acciones POST que por diseño no reciben cuerpo (el recurso va en la ruta). */
const SIN_CUERPO = ['POST /api/v1/panel/reservas/{id}/confirmar', 'POST /api/v1/panel/usuarios/{sub}/desactivar'];

const operaciones = Object.entries(doc.paths).flatMap(([ruta, metodos]) =>
  Object.entries(metodos).map(([metodo, op]) => ({ id: `${metodo.toUpperCase()} ${ruta}`, metodo, op })),
);

describe('openapi.json (contrato para el cliente tipado; regenerar con npm run api:openapi)', () => {
  it('Problema declara todos los códigos de error', () => {
    expect(doc.components.schemas['Problema']?.properties?.['code']?.enum).toEqual([...CODIGOS_ERROR]);
  });

  it('toda mutación POST/PUT/PATCH tiene requestBody con esquema de objeto', () => {
    const malas: string[] = [];
    for (const { id, op } of operaciones.filter((o) => ['post', 'put', 'patch'].includes(o.metodo) && !SIN_CUERPO.includes(o.id))) {
      const schema = op.requestBody?.content?.['application/json']?.schema;
      const nombre = schema?.$ref?.split('/').pop();
      const resuelto = nombre ? doc.components.schemas[nombre] : schema;
      if (resuelto?.type !== 'object') malas.push(id);
    }
    expect(malas).toEqual([]);
  });

  it('las acciones sin cuerpo permitidas existen (la lista no se queda vieja)', () => {
    const ids = operaciones.map((o) => o.id);
    expect(SIN_CUERPO.filter((i) => !ids.includes(i))).toEqual([]);
  });

  it('toda respuesta 4xx/5xx referencia Problema', () => {
    const malas: string[] = [];
    for (const { id, op } of operaciones) {
      for (const [codigo, r] of Object.entries(op.responses ?? {})) {
        if (Number(codigo) < 400) continue;
        if (r.content?.['application/problem+json']?.schema?.$ref !== '#/components/schemas/Problema') malas.push(`${id} ${codigo}`);
      }
    }
    expect(malas).toEqual([]);
  });

  it('cada operación declara al menos una respuesta 2xx', () => {
    const malas = operaciones.filter(({ op }) => !Object.keys(op.responses ?? {}).some((c) => c.startsWith('2'))).map((o) => o.id);
    expect(malas).toEqual([]);
  });
});

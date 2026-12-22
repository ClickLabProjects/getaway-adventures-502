import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CODIGOS_ERROR } from '../../../packages/contratos/src/codigos-error';

interface Op {
  parameters?: { name: string; in: string }[];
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

  it('todo {param} de la ruta está declarado en parameters', () => {
    const malas: string[] = [];
    for (const [ruta, metodos] of Object.entries(doc.paths)) {
      const nombres = [...ruta.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
      for (const [metodo, op] of Object.entries(metodos)) {
        const decl = (op.parameters ?? []).filter((p) => p.in === 'path').map((p) => p.name);
        for (const n of nombres) if (!decl.includes(n!)) malas.push(`${metodo.toUpperCase()} ${ruta} {${n}}`);
      }
    }
    expect(malas).toEqual([]);
  });

  it('los esquemas de respuesta 2xx no tienen propiedades objeto sin forma', () => {
    type Esq = { $ref?: string; type?: string; properties?: Record<string, Esq>; items?: Esq; additionalProperties?: unknown; allOf?: Esq[]; oneOf?: Esq[]; anyOf?: Esq[] };
    const esquemas = doc.components.schemas as unknown as Record<string, Esq>;
    const malas: string[] = [];
    const vistos = new Set<string>();
    const visitar = (e: Esq | undefined, ruta: string, raiz: boolean): void => {
      if (!e) return;
      if (e.$ref) {
        const n = e.$ref.split('/').pop()!;
        if (vistos.has(n)) return;
        vistos.add(n);
        visitar(esquemas[n], n, true);
        return;
      }
      for (const sub of [...(e.allOf ?? []), ...(e.oneOf ?? []), ...(e.anyOf ?? [])]) visitar(sub, ruta, raiz);
      if (e.type === 'array') visitar(e.items, `${ruta}[]`, false);
      if (e.type === 'object') {
        const compuesto = !!(e.allOf ?? e.oneOf ?? e.anyOf);
        if (!raiz && !compuesto && !e.properties && e.additionalProperties === undefined) malas.push(ruta);
        for (const [k, v] of Object.entries(e.properties ?? {})) visitar(v, `${ruta}.${k}`, false);
      }
    };
    for (const { op } of operaciones) {
      for (const [codigo, r] of Object.entries(op.responses ?? {})) {
        if (!codigo.startsWith('2')) continue;
        for (const c of Object.values(r.content ?? {})) visitar(c.schema as Esq, `${codigo}`, true);
      }
    }
    expect([...new Set(malas)]).toEqual([]);
  });
});

import { CODIGOS_ERROR } from './codigos';

/** Esquema OpenAPI de problem+json (RFC 9457). Se declara una vez y las respuestas de error lo referencian. */
export const ESQUEMA_PROBLEMA = {
  type: 'object',
  description: 'Error en formato application/problem+json. Pueden venir propiedades extra según el código.',
  required: ['type', 'title', 'status', 'code', 'detail'],
  additionalProperties: true,
  properties: {
    type: { type: 'string', example: 'urn:ga:problema:GA_VALIDACION' },
    title: { type: 'string', example: 'Bad Request' },
    status: { type: 'integer', example: 400 },
    code: { type: 'string', enum: [...CODIGOS_ERROR], description: 'Código estable para que el cliente decida qué mostrar' },
    detail: { type: 'string' },
  },
} as const;

export const REF_PROBLEMA = { $ref: '#/components/schemas/Problema' } as const;

const DESCRIPCION: Record<string, string> = {
  '400': 'Petición inválida (GA_VALIDACION | GA_PETICION_INVALIDA | GA_CAPTCHA)',
  '401': 'No autenticado (GA_NO_AUTENTICADO)',
  '403': 'Sin permiso para este rol (GA_SIN_PERMISO)',
  '404': 'No encontrado (GA_NO_ENCONTRADO)',
  '409': 'Conflicto con el estado actual',
  '422': 'Regla de negocio no cumplida',
  '428': 'Falta el header If-Match (GA_PRECONDICION_REQUERIDA)',
  '429': 'Demasiadas solicitudes (GA_DEMASIADAS_SOLICITUDES)',
  '500': 'Error interno (GA_ERROR_INTERNO)',
  '503': 'Servicio no disponible (GA_SERVICIO_NO_DISPONIBLE)',
};

interface Operacion {
  parameters?: Array<{ in: string; name: string }>;
  requestBody?: unknown;
  security?: unknown[];
  responses?: Record<string, { description?: string; content?: Record<string, unknown> }>;
}
interface Documento {
  paths?: Record<string, Record<string, Operacion>>;
  components?: { schemas?: Record<string, unknown> };
}

const METODOS = ['get', 'post', 'put', 'patch', 'delete'];

/** Agrega `Problema` a components y lo referencia en las respuestas de error de cada operación. */
export function completarErrores(doc: Documento): void {
  doc.components ??= {};
  doc.components.schemas ??= {};
  doc.components.schemas['Problema'] = ESQUEMA_PROBLEMA;

  for (const ruta of Object.values(doc.paths ?? {})) {
    for (const metodo of METODOS) {
      const op = ruta[metodo];
      if (!op) continue;
      const res = (op.responses ??= {});
      const params = op.parameters ?? [];
      const tieneEntrada = !!op.requestBody || params.some((p) => p.in === 'query' || p.in === 'path' || p.in === 'header');
      const necesarios = new Set<string>(['500']);
      if (tieneEntrada) necesarios.add('400');
      if (op.security?.length) {
        necesarios.add('401');
        necesarios.add('403');
      }
      if (params.some((p) => p.in === 'path')) necesarios.add('404');
      if (params.some((p) => p.in === 'header' && p.name.toLowerCase() === 'if-match')) necesarios.add('428');
      for (const c of necesarios) res[c] ??= { description: DESCRIPCION[c] ?? 'Error' };
      for (const [c, r] of Object.entries(res)) {
        if (Number(c) < 400) continue;
        r.description ||= DESCRIPCION[c] ?? 'Error';
        r.content = { 'application/problem+json': { schema: REF_PROBLEMA } };
      }
    }
  }
}

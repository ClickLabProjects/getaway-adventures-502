// Reglas de la Idempotency-Key: misma clave mientras los datos no cambien (reintentos por red, 5xx o timeout);
// clave nueva si el usuario cambia datos, tras un éxito o tras un conflicto de idempotencia.
export interface ClaveEnvio {
  clave: string;
  huella: string;
}

/** Huella estable de lo que el usuario puede cambiar. El token de Turnstile NO entra: cambia en cada intento. */
export function huellaEnvio(datos: Record<string, unknown>): string {
  const ordenado = Object.keys(datos).sort().reduce<Record<string, unknown>>((o, k) => { o[k] = datos[k]; return o; }, {});
  return JSON.stringify(ordenado);
}

/** Devuelve la clave a enviar: reutiliza la anterior si la huella es igual; si no, genera una nueva. */
export function claveParaEnvio(anterior: ClaveEnvio | null, huella: string, generar: () => string = () => crypto.randomUUID()): ClaveEnvio {
  if (anterior && anterior.huella === huella) return anterior;
  return { clave: generar(), huella };
}

/** ¿Se debe descartar la clave guardada tras esta respuesta? Éxito o conflicto de idempotencia. */
export function descartarClaveTras(resultado: { ok: true } | { ok: false; code: string }): boolean {
  return resultado.ok || resultado.code === 'GA_IDEMPOTENCIA_CONFLICTO';
}

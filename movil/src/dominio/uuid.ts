// Validacion de UUID v4 (clave de idempotencia de cada evento y de la sesion anonima).

const PATRON_UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function esUuidV4(valor: unknown): valor is string {
  return typeof valor === 'string' && PATRON_UUID_V4.test(valor);
}

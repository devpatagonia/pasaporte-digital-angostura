// Configuracion del servicio central. Logica pura.

/**
 * URL base valida (http o https, sin credenciales, consulta ni fragmento) sin barra final, o null
 * si falta o no es valida. null = "sin configurar": la app no llama a la red y se comporta como
 * sin conexion (los eventos quedan en la cola local).
 */
export function normalizarUrlBase(valor: string | null | undefined): string | null {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim().replace(/\/+$/, '');
  const coincide =
    /^(https?):\/\/([A-Za-z0-9.-]+|\[[0-9A-Fa-f:]+\])(:\d{1,5})?(\/[A-Za-z0-9._~\/-]*)?$/.exec(
      texto,
    );
  if (coincide === null) return null;
  const puerto = coincide[3] === undefined ? null : Number(coincide[3].slice(1));
  if (puerto !== null && (puerto < 1 || puerto > 65535)) return null;
  return texto;
}

/** Version de la app para el registro de la sesion: 1 a 20 caracteres (contrato del servidor). */
export function normalizarVersionApp(valor: string | null | undefined): string {
  const texto = typeof valor === 'string' ? valor.trim() : '';
  return texto.length === 0 ? '0.0.0' : texto.slice(0, 20);
}

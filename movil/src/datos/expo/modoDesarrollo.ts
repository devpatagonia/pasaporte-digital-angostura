// Guarda para herramientas que destruyen datos locales (reinicio de la base). Fuera de
// desarrollo lanzan: en la app publicada el avance del visitante nunca se borra por esta via
// (RNF01). El borrado o reinicio para el visitante es de la etapa 6 y sigue sus propias reglas.

export function exigirModoDesarrollo(operacion: string): void {
  if (typeof __DEV__ === 'undefined' || !__DEV__) {
    throw new Error(`${operacion} solo esta disponible en modo desarrollo`);
  }
}

import { Pantalla, Texto, Titulo } from '@/ui';

// [PRUEBA] Pantalla provisional: la colección de especies (HU06) llega en la etapa 4.
export default function Coleccion() {
  return (
    <Pantalla testID="pantalla-coleccion">
      <Titulo display="mediano">COLECCIÓN</Titulo>
      <Texto>Disponible en una próxima etapa</Texto>
      <Texto variante="pequeno" tono="suave">
        [PRUEBA]
      </Texto>
    </Pantalla>
  );
}

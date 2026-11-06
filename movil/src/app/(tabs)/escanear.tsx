import { Pantalla, Texto, Titulo } from '@/ui';

// [PRUEBA] Pantalla provisional: el lector QR con ingreso manual (HU04) llega en la etapa 2.
export default function Escanear() {
  return (
    <Pantalla testID="pantalla-escanear">
      <Titulo display="mediano">ESCANEAR</Titulo>
      <Texto>Disponible en una próxima etapa</Texto>
      <Texto variante="pequeno" tono="suave">
        [PRUEBA]
      </Texto>
    </Pantalla>
  );
}

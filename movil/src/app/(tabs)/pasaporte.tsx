import { Pantalla, Texto, Titulo } from '@/ui';

// [PRUEBA] Pantalla provisional: sellos y porcentaje (HU09) llegan en el paso 3b.
export default function Pasaporte() {
  return (
    <Pantalla testID="pantalla-pasaporte">
      <Titulo display="mediano">PASAPORTE</Titulo>
      <Texto>Disponible en una próxima etapa</Texto>
      <Texto variante="pequeno" tono="suave">
        [PRUEBA]
      </Texto>
    </Pantalla>
  );
}

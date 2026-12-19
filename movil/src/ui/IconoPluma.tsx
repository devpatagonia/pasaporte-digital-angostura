import Svg, { Path } from 'react-native-svg';
import { colores, tamanoIcono } from '@/tema';

export type PropsIconoPluma = {
  /** Ganada: rellena en naranja de marca con trazo oscuro · no ganada: solo contorno gris. */
  ganada: boolean;
  tamano?: number;
  testID?: string;
};

/**
 * Pluma de la ronda (por las aves del embalse). Decorativa: quien la usa dice con texto cuántas hay
 * («2 plumas de 3», RNF06). Trazo basado en el ícono «feather» de Feather Icons (licencia MIT).
 */
export function IconoPluma({ ganada, tamano = tamanoIcono.normal, testID }: PropsIconoPluma) {
  const trazo = ganada ? colores.texto : colores.textoSuave;
  return (
    <Svg
      testID={testID}
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"
        fill={ganada ? colores.acento : 'none'}
        stroke={trazo}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={ganada ? undefined : '3 2'}
      />
      <Path d="M16 8L2 22M17.5 15H9" stroke={trazo} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

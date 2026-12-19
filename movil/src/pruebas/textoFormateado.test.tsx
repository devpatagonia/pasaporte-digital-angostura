import { render, screen } from '@testing-library/react-native';
import { TextoFormateado, analizarFormato, textoSinFormato } from '@/ui/TextoFormateado';

const RESPUESTA = [
  'En Quilaco hay **varias opciones** de alojamiento.',
  '',
  '### Sector urbano',
  '- **Hostería Quilaco**: 971868911',
  '- Cabañas Quilaco',
  '',
  '1. Llama antes',
  '2. Confirma el precio',
].join('\n');

describe('TextoFormateado (Markdown simple del asistente)', () => {
  it('separa párrafos, subtítulos y listas con y sin número', () => {
    expect(analizarFormato(RESPUESTA)).toEqual([
      { tipo: 'parrafo', texto: 'En Quilaco hay **varias opciones** de alojamiento.' },
      { tipo: 'subtitulo', texto: 'Sector urbano' },
      {
        tipo: 'lista',
        ordenada: false,
        elementos: [
          { marca: '•', texto: '**Hostería Quilaco**: 971868911' },
          { marca: '•', texto: 'Cabañas Quilaco' },
        ],
      },
      {
        tipo: 'lista',
        ordenada: true,
        elementos: [
          { marca: '1.', texto: 'Llama antes' },
          { marca: '2.', texto: 'Confirma el precio' },
        ],
      },
    ]);
  });

  it('dibuja la negrita sin asteriscos y deja el texto plano para el lector', async () => {
    await render(<TextoFormateado texto={RESPUESTA} />);
    expect(screen.getByText('varias opciones')).toBeTruthy();
    expect(screen.getByText('Sector urbano')).toBeTruthy();
    expect(screen.queryByText(/\*\*/)).toBeNull();
    expect(screen.getByText('Confirma el precio')).toBeTruthy();
    expect(textoSinFormato(RESPUESTA)).not.toMatch(/[*#]/);
  });

  it('un texto sin formato queda como un solo párrafo igual al original', async () => {
    await render(<TextoFormateado texto="Tiene 8 estaciones." />);
    expect(screen.getByText('Tiene 8 estaciones.')).toBeTruthy();
    expect(textoSinFormato('Tiene 8 estaciones.')).toBe('Tiene 8 estaciones.');
  });
});

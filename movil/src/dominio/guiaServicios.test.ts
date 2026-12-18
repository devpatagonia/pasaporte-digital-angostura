import {
  CATEGORIAS_GUIA,
  GUIA_SERVICIOS,
  OFICINAS_INFORMACION,
  enlaceTelefono,
  filtrarGuia,
  normalizarBusqueda,
} from './guiaServicios';

describe('guía de servicios', () => {
  it('transcribe las 84 entradas del folleto, con ids únicos', () => {
    expect(GUIA_SERVICIOS).toHaveLength(84);
    expect(new Set(GUIA_SERVICIOS.map((e) => e.id)).size).toBe(84);
    expect(GUIA_SERVICIOS.filter((e) => e.comuna === 'Santa Bárbara')).toHaveLength(60);
    expect(GUIA_SERVICIOS.filter((e) => e.comuna === 'Quilaco')).toHaveLength(24);
  });

  it('cada entrada tiene nombre, rubro, categoría conocida y teléfono de 9 dígitos (o 10 en los tres que así trae el folleto)', () => {
    for (const e of GUIA_SERVICIOS) {
      expect(e.nombre.trim()).not.toBe('');
      expect(e.rubro.trim()).not.toBe('');
      expect(CATEGORIAS_GUIA).toContain(e.categoria);
      const digitos = e.telefono.replace(/\D/g, '').length;
      expect([9, 10]).toContain(digitos);
      if (digitos === 10) {
        expect(['El Medio Pollo', 'Juanita', 'Santa Sofía']).toContain(e.nombre);
      }
    }
  });

  it('conserva las marcas del folleto', () => {
    const sernatur = GUIA_SERVICIOS.filter((e) => e.registroSernatur);
    const sello = GUIA_SERVICIOS.filter((e) => e.selloCalidad);
    expect(sernatur).toHaveLength(18);
    expect(sello.map((e) => e.nombre).sort()).toEqual([
      'La Patagua de lo Nieve',
      'Los Notros',
      'Trompelhueno',
    ]);
  });

  it('trae las tres oficinas de información con teléfono, correo y web', () => {
    expect(OFICINAS_INFORMACION.map((o) => o.id)).toEqual([
      'santa-barbara',
      'quilaco',
      'centro-visitantes',
    ]);
    expect(OFICINAS_INFORMACION[2]?.correo).toBe('cdv@parqueangostura.cl');
  });

  it('arma enlaces de llamada con +56 para celulares y fijos regionales', () => {
    expect(enlaceTelefono('9 75702045')).toBe('tel:+56975702045');
    expect(enlaceTelefono('432 581 205')).toBe('tel:+56432581205');
    expect(enlaceTelefono('+569 56294857')).toBe('tel:+56956294857');
    // Con una cantidad de dígitos distinta de la usual se marca tal como está impreso: no se corrige a ciegas.
    expect(enlaceTelefono('43 2 2409 900')).toBe('tel:4322409900');
    expect(enlaceTelefono('9 442 883 890')).toBe('tel:9442883890');
  });

  it('busca sin tildes ni mayúsculas y combina filtros', () => {
    expect(normalizarBusqueda('  Aránguiz ')).toBe('aranguiz');
    const f = { comuna: null, categoria: null } as const;
    expect(filtrarGuia(GUIA_SERVICIOS, { ...f, texto: 'aranguiz' })).toHaveLength(1);
    expect(filtrarGuia(GUIA_SERVICIOS, { ...f, texto: 'CABAÑAS' }).length).toBeGreaterThan(5);
    const quilacoAloja = filtrarGuia(GUIA_SERVICIOS, {
      comuna: 'Quilaco',
      categoria: 'Alojamiento',
      texto: '',
    });
    expect(quilacoAloja.every((e) => e.comuna === 'Quilaco' && e.categoria === 'Alojamiento')).toBe(
      true,
    );
    expect(filtrarGuia(GUIA_SERVICIOS, { ...f, texto: 'zzzz' })).toEqual([]);
  });

  it('no tiene textos que digan «prueba»', () => {
    const todo = JSON.stringify([GUIA_SERVICIOS, OFICINAS_INFORMACION]).toLowerCase();
    expect(todo).not.toContain('prueba');
  });
});

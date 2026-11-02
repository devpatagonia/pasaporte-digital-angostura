import { crearBaseDePrueba, type BaseDePrueba } from './pruebas/utilidades';

describe('crearBaseDatos: transaccion exclusiva', () => {
  let base: BaseDePrueba;
  beforeEach(async () => {
    base = await crearBaseDePrueba();
  });
  afterEach(() => base.limpiar());

  const contar = async () =>
    (await base.db.primero<{ n: number }>('SELECT COUNT(*) AS n FROM ajuste'))?.n;

  it('confirma todo si la tarea termina bien', async () => {
    const resultado = await base.db.transaccion(async (tx) => {
      await tx.ejecutar("INSERT INTO ajuste VALUES ('a', '1')");
      await tx.ejecutar("INSERT INTO ajuste VALUES ('b', '2')");
      return 'ok';
    });
    expect(resultado).toBe('ok');
    expect(await contar()).toBe(2);
  });

  it('revierte todo si la tarea lanza a mitad de camino', async () => {
    await expect(
      base.db.transaccion(async (tx) => {
        await tx.ejecutar("INSERT INTO ajuste VALUES ('a', '1')");
        throw new Error('fallo');
      }),
    ).rejects.toThrow('fallo');
    expect(await contar()).toBe(0);
  });

  it('serializa: una escritura externa no se intercala en una transaccion en curso', async () => {
    const orden: string[] = [];
    let liberar!: () => void;
    const espera = new Promise<void>((r) => (liberar = r));

    const transaccion = base.db.transaccion(async (tx) => {
      orden.push('tx-inicio');
      await tx.ejecutar("INSERT INTO ajuste VALUES ('tx', '1')");
      await espera;
      orden.push('tx-fin');
      throw new Error('revertir');
    });
    const externa = base.db
      .ejecutar("INSERT INTO ajuste VALUES ('externa', '1')")
      .then(() => orden.push('externa'));

    await new Promise((r) => setTimeout(r, 10));
    liberar();
    await expect(transaccion).rejects.toThrow('revertir');
    await externa;

    expect(orden).toEqual(['tx-inicio', 'tx-fin', 'externa']);
    // La escritura externa sobrevive; la de la transaccion revertida no.
    expect(await base.db.consultar('SELECT clave FROM ajuste')).toEqual([{ clave: 'externa' }]);
  });

  it('un error de una operacion no bloquea la cola', async () => {
    await expect(base.db.ejecutar('INSERT INTO tabla_inexistente VALUES (1)')).rejects.toThrow();
    await base.db.ejecutar("INSERT INTO ajuste VALUES ('a', '1')");
    expect(await contar()).toBe(1);
  });

  it('el tx no puede usarse despues de terminar la transaccion', async () => {
    let fuga: Parameters<Parameters<typeof base.db.transaccion>[0]>[0] | null = null;
    await base.db.transaccion(async (tx) => {
      fuga = tx;
    });
    await expect(fuga!.ejecutar("INSERT INTO ajuste VALUES ('a', '1')")).rejects.toThrow(
      /despues de terminar/,
    );
    expect(await contar()).toBe(0);
  });

  it('las claves foraneas estan activas', async () => {
    await expect(
      base.db.ejecutar(
        `INSERT INTO sesion (uuid_sesion, id_version, creada_en)
         VALUES ('3b241101-e2bb-4255-8caf-4136c566a962', 999, '2026-11-02T10:00:00.000Z')`,
      ),
    ).rejects.toThrow(/FOREIGN KEY/);
  });

  it('una base cerrada rechaza operaciones', async () => {
    await base.db.cerrar();
    await expect(base.db.consultar('SELECT 1')).rejects.toThrow(/cerrada/);
  });
});

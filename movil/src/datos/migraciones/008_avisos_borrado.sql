-- HU14: avisos persistentes de borrado central pendientes de comunicar al visitante.
-- Sin uuid_sesion ni credenciales (RNF09). AUTOINCREMENT garantiza cotas monotónicas no reutilizables.
CREATE TABLE aviso_borrado (
  id_aviso INTEGER PRIMARY KEY AUTOINCREMENT,
  resultado TEXT NOT NULL CHECK (resultado IN ('confirmado', 'fallido'))
);

INSERT INTO aviso_borrado (resultado)
SELECT valor
  FROM ajuste
 WHERE clave = 'privacidad.resultado_borrado'
   AND valor IN ('confirmado', 'fallido');

DELETE FROM ajuste WHERE clave = 'privacidad.resultado_borrado';

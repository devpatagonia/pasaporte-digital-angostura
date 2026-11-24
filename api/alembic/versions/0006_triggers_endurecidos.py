"""Triggers de la 0005 endurecidos (revision de la parte 6b, decisiones del guia).

Cambios:
- tg_version_recorrido_inmutable: un BORRADOR tampoco cambia de origen ni de creador
  ((NEW.origen, NEW.id_creador) IS NOT DISTINCT FROM (OLD.origen, OLD.id_creador)). Antes la rama
  del borrador dejaba pasar cualquier UPDATE; asi un borrador del panel no se puede «convertir» en
  uno de archivo ni cambiar de dueno para esquivar la separacion de funciones (P11).
- SET search_path en las tres funciones de la 0005 (contenido_versiones,
  tg_contenido_solo_en_borrador y tg_version_recorrido_inmutable): el esquema donde estan las
  tablas y pg_temp al final. Asi una tabla o funcion temporal con el mismo nombre no las suplanta.

Por que una migracion nueva y no editar la 0005: la 0005 ya esta aplicada en la base de desarrollo
y publicada en la rama remota; Alembic no vuelve a correr una revision aplicada, y bajarla en esas
bases falla a proposito (hay auditoria con «eliminar»). Editarla dejaria esas bases con los
triggers viejos sin aviso.

Reversa (downgrade): vuelve al cuerpo de la 0005 y quita el search_path fijo. No toca datos.

Revision: 0006
Anterior: 0005
Creada: 2026-11-24
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

FUNCIONES = (
    "contenido_versiones(text, jsonb)",
    "tg_contenido_solo_en_borrador()",
    "tg_version_recorrido_inmutable()",
)

# Igual que en la 0005 salvo la rama del borrador (NEW.origen y NEW.id_creador fijos).
FUNCION_VERSION_INMUTABLE = """
CREATE OR REPLACE FUNCTION tg_version_recorrido_inmutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.estado = 'borrador' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    IF (NEW.origen, NEW.id_creador) IS DISTINCT FROM (OLD.origen, OLD.id_creador) THEN
      RAISE EXCEPTION 'El origen y el creador de un borrador no cambian.'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Solo se puede eliminar un borrador.'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
  END IF;
  IF NEW.estado = 'borrador' THEN
    RAISE EXCEPTION 'Una version publicada o retirada no vuelve a borrador.'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
  END IF;
  -- paquete no se compara: si huella y tamano no cambian, ck_version_recorrido_paquete obliga a
  -- que los bytes tampoco (y comparar 80 MB en cada retiro seria caro).
  IF (NEW.id_version, NEW.numero, NEW.origen, NEW.huella_sha256, NEW.tamano_bytes,
      NEW.id_creador, NEW.id_publicador, NEW.publicada_en)
     IS DISTINCT FROM
     (OLD.id_version, OLD.numero, OLD.origen, OLD.huella_sha256, OLD.tamano_bytes,
      OLD.id_creador, OLD.id_publicador, OLD.publicada_en) THEN
    RAISE EXCEPTION 'Una version publicada o retirada solo puede cambiar de estado.'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
  END IF;
  RETURN NEW;
END
$$
"""

# Cuerpo exacto de la 0005 (para la reversa).
FUNCION_VERSION_INMUTABLE_0005 = """
CREATE OR REPLACE FUNCTION tg_version_recorrido_inmutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.estado = 'borrador' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Solo se puede eliminar un borrador.'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
  END IF;
  IF NEW.estado = 'borrador' THEN
    RAISE EXCEPTION 'Una version publicada o retirada no vuelve a borrador.'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
  END IF;
  -- paquete no se compara: si huella y tamano no cambian, ck_version_recorrido_paquete obliga a
  -- que los bytes tampoco (y comparar 80 MB en cada retiro seria caro).
  IF (NEW.id_version, NEW.numero, NEW.origen, NEW.huella_sha256, NEW.tamano_bytes,
      NEW.id_creador, NEW.id_publicador, NEW.publicada_en)
     IS DISTINCT FROM
     (OLD.id_version, OLD.numero, OLD.origen, OLD.huella_sha256, OLD.tamano_bytes,
      OLD.id_creador, OLD.id_publicador, OLD.publicada_en) THEN
    RAISE EXCEPTION 'Una version publicada o retirada solo puede cambiar de estado.'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
  END IF;
  RETURN NEW;
END
$$
"""


def upgrade() -> None:
    conexion = op.get_bind()
    # El esquema de las tablas (el de la conexion de Alembic), entre comillas si hace falta.
    esquema = conexion.execute(sa.text("SELECT quote_ident(current_schema())")).scalar_one()
    op.execute(FUNCION_VERSION_INMUTABLE)
    for funcion in FUNCIONES:
        op.execute(f"ALTER FUNCTION {funcion} SET search_path = {esquema}, pg_temp")


def downgrade() -> None:
    # CREATE OR REPLACE sin SET deja la funcion sin search_path propio.
    op.execute(FUNCION_VERSION_INMUTABLE_0005)
    for funcion in FUNCIONES:
        op.execute(f"ALTER FUNCTION {funcion} RESET search_path")

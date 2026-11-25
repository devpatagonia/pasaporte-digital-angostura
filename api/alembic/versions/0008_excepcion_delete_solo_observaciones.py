"""Excepcion del DELETE sin version limitada a observacion_revision (M1, parte 6c).

Cambio: en tg_contenido_solo_en_borrador, la 0007 deja pasar un DELETE cuya version ya no existe
(`CONTINUE WHEN NOT FOUND AND TG_OP = 'DELETE'`) en cualquier tabla del contenido. Solo hace falta en
observacion_revision: la cascada del descarte de un borrador borra las observaciones despues de la
fila de la version. El resto del contenido (estacion, especie, estacion_especie, desafio, opcion,
insignia) no tiene cascada, asi que su version nunca desaparece antes que el; si alguna vez faltara
(datos huerfanos), el DELETE se rechaza como cualquier cambio fuera de un borrador. La excepcion
queda en `CONTINUE WHEN NOT FOUND AND TG_OP = 'DELETE' AND TG_TABLE_NAME = 'observacion_revision'`.

La funcion conserva SET search_path (esquema de las tablas y pg_temp al final), como en la 0006 y
la 0007. No cambia tablas, datos ni otras funciones.

Reversa (downgrade): devuelve la funcion al cuerpo de la 0007 (con su search_path). No pierde datos.

Revision: 0008
Anterior: 0007
Creada: 2026-11-24
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

FUNCION = "tg_contenido_solo_en_borrador()"

FUNCION_SOLO_EN_BORRADOR = """
CREATE OR REPLACE FUNCTION tg_contenido_solo_en_borrador() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  versiones integer[] := '{}';
  v integer;
  estado_v text;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    versiones := versiones || contenido_versiones(TG_TABLE_NAME, to_jsonb(OLD));
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    versiones := versiones || contenido_versiones(TG_TABLE_NAME, to_jsonb(NEW));
  END IF;
  FOREACH v IN ARRAY versiones LOOP
    CONTINUE WHEN v IS NULL;  -- padre inexistente: lo rechaza la clave foranea
    -- FOR SHARE: espera a una publicacion o un descarte en curso (FOR UPDATE) y ve su resultado.
    SELECT estado INTO estado_v FROM version_recorrido WHERE id_version = v FOR SHARE;
    -- La version ya no existe: solo se acepta en observacion_revision, en la cascada del descarte
    -- de un borrador (solo un borrador se puede borrar: tg_version_recorrido_inmutable). El resto
    -- del contenido no tiene cascada; sin su version, el DELETE se rechaza (0008).
    CONTINUE WHEN NOT FOUND AND TG_OP = 'DELETE' AND TG_TABLE_NAME = 'observacion_revision';
    IF estado_v IS DISTINCT FROM 'borrador' THEN
      RAISE EXCEPTION 'Solo se puede cambiar el contenido de un borrador.'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_contenido_solo_en_borrador',
              TABLE = TG_TABLE_NAME;
    END IF;
  END LOOP;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$
"""


# Cuerpo de la 0007 (para la reversa), copiado tal cual: una migracion no depende de otra.
FUNCION_SOLO_EN_BORRADOR_0007 = """
CREATE OR REPLACE FUNCTION tg_contenido_solo_en_borrador() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  versiones integer[] := '{}';
  v integer;
  estado_v text;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    versiones := versiones || contenido_versiones(TG_TABLE_NAME, to_jsonb(OLD));
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    versiones := versiones || contenido_versiones(TG_TABLE_NAME, to_jsonb(NEW));
  END IF;
  FOREACH v IN ARRAY versiones LOOP
    CONTINUE WHEN v IS NULL;  -- padre inexistente: lo rechaza la clave foranea
    -- FOR SHARE: espera a una publicacion o un descarte en curso (FOR UPDATE) y ve su resultado.
    SELECT estado INTO estado_v FROM version_recorrido WHERE id_version = v FOR SHARE;
    -- La version ya no existe: solo puede ser la cascada del descarte de un borrador
    -- (observacion_revision); solo un borrador se puede borrar (tg_version_recorrido_inmutable).
    CONTINUE WHEN NOT FOUND AND TG_OP = 'DELETE';
    IF estado_v IS DISTINCT FROM 'borrador' THEN
      RAISE EXCEPTION 'Solo se puede cambiar el contenido de un borrador.'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_contenido_solo_en_borrador',
              TABLE = TG_TABLE_NAME;
    END IF;
  END LOOP;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$
"""


def _fijar_search_path() -> None:
    """CREATE OR REPLACE sin SET quita el search_path propio: se vuelve a fijar (como la 0006)."""
    conexion = op.get_bind()
    esquema = conexion.execute(sa.text("SELECT quote_ident(current_schema())")).scalar_one()
    op.execute(f"ALTER FUNCTION {FUNCION} SET search_path = {esquema}, pg_temp")


def upgrade() -> None:
    op.execute(FUNCION_SOLO_EN_BORRADOR)
    _fijar_search_path()


def downgrade() -> None:
    op.execute(FUNCION_SOLO_EN_BORRADOR_0007)
    _fijar_search_path()

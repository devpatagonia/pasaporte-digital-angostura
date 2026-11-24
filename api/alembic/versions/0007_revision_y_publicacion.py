"""Revision y publicacion desde el panel (etapa 6, parte 6c: HU17, CU-15; decisiones del guia).

Cambios:
- observacion_revision: observaciones que el publicador deja al devolver un borrador (SP2.2).
  id_version con ON DELETE CASCADE (descartar el borrador las borra), id_autor, texto de 1 a 2000
  caracteres (ck_observacion_revision_texto: no vacio) y creada_en. Solo existen en un borrador:
  el trigger tg_observacion_revision_solo_en_borrador reutiliza tg_contenido_solo_en_borrador
  (contenido_versiones ahora tambien conoce observacion_revision). Publicar las borra en la misma
  transaccion, antes de cambiar el estado.
- tg_contenido_solo_en_borrador: un DELETE cuya version ya no existe se deja pasar. Solo ocurre en
  la cascada del descarte de un borrador (la clave foranea borra las observaciones despues de la
  fila de la version, y tg_version_recorrido_inmutable solo deja borrar borradores); el resto del
  contenido no tiene cascada, asi que su version nunca desaparece antes que el.
- ck_registro_auditoria_accion: 16 acciones (se agrega «devolver»: el publicador devuelve el
  borrador con observaciones; la auditoria no guarda el texto).
- tg_version_recorrido_inmutable endurecido (P3): las unicas transiciones de estado son
  borrador -> publicada y publicada -> retirada. Retirada es terminal y nada vuelve a borrador.
  Ademas, un borrador con observaciones no pasa a publicada (P2: publicar las borra antes, en la
  misma transaccion). Lo demas de la 0006 sigue igual (borrador con origen y creador fijos;
  publicada o retirada solo cambia de estado; solo se borra un borrador).
Las tres funciones conservan SET search_path (esquema de las tablas y pg_temp al final).

Reversa (downgrade): falla sin cambiar nada si hay filas de auditoria con accion «devolver» (el
CHECK de 15 acciones no las admite) u observaciones (se perderian); dice solo cuantas. Si no, quita
la tabla y su trigger, devuelve las tres funciones al cuerpo de la 0006 (con su search_path) y deja
el CHECK de 15 acciones.

Revision: 0007
Anterior: 0006
Creada: 2026-11-24
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ACCIONES_0006 = (
    "crear",
    "editar",
    "eliminar",
    "publicar",
    "retirar",
    "exportar",
    "acceder",
    "desactivar",
    "reactivar",
    "desbloquear",
    "asignar_rol",
    "quitar_rol",
    "restablecer_contrasena",
    "cambiar_contrasena",
    "cambiar_pin",
)
ACCIONES = (*ACCIONES_0006, "devolver")

FUNCIONES = (
    "contenido_versiones(text, jsonb)",
    "tg_contenido_solo_en_borrador()",
    "tg_version_recorrido_inmutable()",
)


def _condicion_accion(acciones: tuple[str, ...]) -> str:
    return "accion IN (" + ", ".join(f"'{a}'" for a in acciones) + ")"


# ---------------------------------------------------------------------------
# Cuerpos nuevos
# ---------------------------------------------------------------------------
FUNCION_VERSIONES = """
CREATE OR REPLACE FUNCTION contenido_versiones(tabla text, fila jsonb) RETURNS integer[]
LANGUAGE sql STABLE AS $$
  SELECT CASE tabla
    WHEN 'estacion' THEN ARRAY[(fila->>'id_version')::int]
    WHEN 'especie'  THEN ARRAY[(fila->>'id_version')::int]
    WHEN 'insignia' THEN ARRAY[(fila->>'id_version')::int]
    WHEN 'observacion_revision' THEN ARRAY[(fila->>'id_version')::int]
    WHEN 'desafio'  THEN ARRAY[(SELECT id_version FROM estacion
                                WHERE id_estacion = (fila->>'id_estacion')::int)]
    WHEN 'opcion'   THEN ARRAY[(SELECT e.id_version FROM desafio d
                                JOIN estacion e ON e.id_estacion = d.id_estacion
                                WHERE d.id_desafio = (fila->>'id_desafio')::int)]
    -- La relacion toca dos versiones: la de la estacion y la de la especie.
    WHEN 'estacion_especie' THEN ARRAY[
      (SELECT id_version FROM estacion WHERE id_estacion = (fila->>'id_estacion')::int),
      (SELECT id_version FROM especie  WHERE id_especie  = (fila->>'id_especie')::int)]
  END
$$
"""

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

FUNCION_VERSION_INMUTABLE = """
CREATE OR REPLACE FUNCTION tg_version_recorrido_inmutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.estado = 'borrador' THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'Solo se puede eliminar un borrador.'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
  END IF;
  -- Transiciones (P3): solo borrador -> publicada y publicada -> retirada.
  IF NEW.estado IS DISTINCT FROM OLD.estado
     AND NOT ((OLD.estado = 'borrador' AND NEW.estado = 'publicada')
              OR (OLD.estado = 'publicada' AND NEW.estado = 'retirada')) THEN
    RAISE EXCEPTION 'Cambio de estado no permitido: solo de borrador a publicada y de publicada a retirada.'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
  END IF;
  IF OLD.estado = 'borrador' THEN
    IF (NEW.origen, NEW.id_creador) IS DISTINCT FROM (OLD.origen, OLD.id_creador) THEN
      RAISE EXCEPTION 'El origen y el creador de un borrador no cambian.'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
    END IF;
    -- P2: las observaciones se borran al publicar, en la misma transaccion y antes de este cambio.
    IF NEW.estado = 'publicada'
       AND EXISTS (SELECT 1 FROM observacion_revision WHERE id_version = OLD.id_version) THEN
      RAISE EXCEPTION 'Un borrador con observaciones no se publica sin borrarlas antes.'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
    END IF;
    RETURN NEW;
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

# ---------------------------------------------------------------------------
# Cuerpos de la 0006 (para la reversa): los de la 0005 con la rama del borrador endurecida.
# ---------------------------------------------------------------------------
FUNCION_VERSIONES_0006 = """
CREATE OR REPLACE FUNCTION contenido_versiones(tabla text, fila jsonb) RETURNS integer[]
LANGUAGE sql STABLE AS $$
  SELECT CASE tabla
    WHEN 'estacion' THEN ARRAY[(fila->>'id_version')::int]
    WHEN 'especie'  THEN ARRAY[(fila->>'id_version')::int]
    WHEN 'insignia' THEN ARRAY[(fila->>'id_version')::int]
    WHEN 'desafio'  THEN ARRAY[(SELECT id_version FROM estacion
                                WHERE id_estacion = (fila->>'id_estacion')::int)]
    WHEN 'opcion'   THEN ARRAY[(SELECT e.id_version FROM desafio d
                                JOIN estacion e ON e.id_estacion = d.id_estacion
                                WHERE d.id_desafio = (fila->>'id_desafio')::int)]
    -- La relacion toca dos versiones: la de la estacion y la de la especie.
    WHEN 'estacion_especie' THEN ARRAY[
      (SELECT id_version FROM estacion WHERE id_estacion = (fila->>'id_estacion')::int),
      (SELECT id_version FROM especie  WHERE id_especie  = (fila->>'id_especie')::int)]
  END
$$
"""

FUNCION_SOLO_EN_BORRADOR_0006 = """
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

FUNCION_VERSION_INMUTABLE_0006 = """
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


def _fijar_search_path() -> None:
    """CREATE OR REPLACE sin SET quita el search_path propio: se vuelve a fijar (como la 0006)."""
    conexion = op.get_bind()
    esquema = conexion.execute(sa.text("SELECT quote_ident(current_schema())")).scalar_one()
    for funcion in FUNCIONES:
        op.execute(f"ALTER FUNCTION {funcion} SET search_path = {esquema}, pg_temp")


def upgrade() -> None:
    # (a) Auditoria: 16 acciones.
    op.drop_constraint(op.f("ck_registro_auditoria_accion"), "registro_auditoria", type_="check")
    op.create_check_constraint(
        op.f("ck_registro_auditoria_accion"), "registro_auditoria", _condicion_accion(ACCIONES)
    )
    # (b) Observaciones de revision.
    op.create_table(
        "observacion_revision",
        sa.Column("id_observacion", sa.Integer(), sa.Identity(always=False), nullable=False),
        sa.Column("id_version", sa.Integer(), nullable=False),
        sa.Column("id_autor", sa.Integer(), nullable=False),
        sa.Column("texto", sa.String(length=2000), nullable=False),
        sa.Column(
            "creada_en",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("btrim(texto) <> ''", name=op.f("ck_observacion_revision_texto")),
        sa.ForeignKeyConstraint(
            ["id_version"],
            ["version_recorrido.id_version"],
            name=op.f("fk_observacion_revision_id_version_version_recorrido"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["id_autor"],
            ["usuario_admin.id_usuario"],
            name=op.f("fk_observacion_revision_id_autor_usuario_admin"),
        ),
        sa.PrimaryKeyConstraint("id_observacion", name=op.f("pk_observacion_revision")),
    )
    op.create_index("ix_observacion_revision_id_version", "observacion_revision", ["id_version"])
    # (c) Funciones de los triggers.
    op.execute(FUNCION_VERSIONES)
    op.execute(FUNCION_SOLO_EN_BORRADOR)
    op.execute(FUNCION_VERSION_INMUTABLE)
    _fijar_search_path()
    op.execute(
        "CREATE TRIGGER tg_observacion_revision_solo_en_borrador BEFORE INSERT OR UPDATE OR "
        "DELETE ON observacion_revision FOR EACH ROW EXECUTE FUNCTION "
        "tg_contenido_solo_en_borrador()"
    )


def downgrade() -> None:
    conexion = op.get_bind()
    devolver = conexion.execute(
        sa.text("SELECT count(*) FROM registro_auditoria WHERE accion = 'devolver'")
    ).scalar_one()
    observaciones = conexion.execute(
        sa.text("SELECT count(*) FROM observacion_revision")
    ).scalar_one()
    problemas = []
    if devolver:
        problemas.append(f"{devolver} fila(s) de registro_auditoria con accion 'devolver'")
    if observaciones:
        problemas.append(f"{observaciones} observacion(es) de revision")
    if problemas:
        raise RuntimeError(
            "Reversa de la migracion 0007 no aplicada: hay "
            + " y ".join(problemas)
            + ". Bajar a 0006 borraria esa informacion. Resuelvala antes a proposito (ver el "
            "docstring de la migracion). No se cambio nada."
        )

    op.execute("DROP TRIGGER tg_observacion_revision_solo_en_borrador ON observacion_revision")
    op.drop_index("ix_observacion_revision_id_version", table_name="observacion_revision")
    op.drop_table("observacion_revision")
    op.execute(FUNCION_VERSIONES_0006)
    op.execute(FUNCION_SOLO_EN_BORRADOR_0006)
    op.execute(FUNCION_VERSION_INMUTABLE_0006)
    _fijar_search_path()
    op.drop_constraint(op.f("ck_registro_auditoria_accion"), "registro_auditoria", type_="check")
    op.create_check_constraint(
        op.f("ck_registro_auditoria_accion"),
        "registro_auditoria",
        _condicion_accion(ACCIONES_0006),
    )

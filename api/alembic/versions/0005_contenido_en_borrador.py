"""Contenido en borrador desde el panel (etapa 6, parte 6b: HU16, CU-14).

Cambios (decisiones del guia de la parte 6b):
- ck_registro_auditoria_accion: 15 acciones (se agrega «eliminar»: descartar el borrador y quitar
  estaciones, especies, relaciones o insignias dentro de el).
- uq_version_recorrido_borrador: indice unico parcial sobre estado WHERE estado = 'borrador'. A lo
  sumo un borrador a la vez.
- especie.codigo varchar(12) NOT NULL, unico por version (uq_especie_id_version_codigo): la clave
  estable de la especie (ESP-NN), como estacion.codigo e insignia.codigo. Las versiones que ya
  existen se rellenan con EXACTAMENTE las claves de especie de su paquete guardado (asi paquete y
  filas siguen coincidiendo); nunca se inventa una clave. El formato ESP-NN lo validan la carga por
  archivo y el panel (estacion.codigo e insignia.codigo tampoco tienen CHECK de formato en la base).
- Inmutabilidad del contenido publicado, en la base (triggers BEFORE ... FOR EACH ROW):
  * tg_contenido_solo_en_borrador en estacion, especie, insignia, desafio, opcion y
    estacion_especie (INSERT, UPDATE y DELETE): la fila solo se escribe si su version (o sus dos
    versiones, en estacion_especie) esta en borrador. Lee la version con FOR SHARE: espera a una
    publicacion o un descarte en curso (que toman FOR UPDATE) y ve su resultado.
  * tg_version_recorrido_inmutable en version_recorrido (UPDATE y DELETE): una version publicada o
    retirada solo cambia de estado (nunca vuelve a borrador) y no se borra; numero, origen, huella,
    tamano, creador, publicador y publicada_en no cambian. El paquete no se compara: con la huella y
    el tamano fijos, ck_version_recorrido_paquete ya obliga a que los bytes sean los mismos.
  Ambos rechazan con check_violation y el nombre del trigger como CONSTRAINT, para que la API lo
  traduzca por nombre. TRUNCATE no dispara triggers de fila (las pruebas lo usan para vaciar).

Comprobaciones previas (si alguna falla, la migracion no cambia nada y lo dice):
- mas de un borrador: lista sus numeros;
- una version con especies cuyo paquete no trae claves ESP-NN que coincidan con sus filas, o un
  borrador con especies y sin paquete: lista sus numeros. No se inventan claves.

Reversa (downgrade): falla sin cambiar nada si hay filas de auditoria con accion «eliminar» (el
CHECK de 14 acciones no las admite; dice solo cuantas) o si hay especies en un borrador (sus codigos
no estan en ningun paquete y se perderian). Si no, quita triggers, funciones, el indice del borrador
y la columna especie.codigo, y deja el CHECK de 14 acciones. Los codigos de especie de las versiones
publicadas o retiradas se pierden con la reversa, pero se recuperan de su paquete al volver a subir.

Revision: 0005
Anterior: 0004
Creada: 2026-11-23
"""

import json
import re
from collections.abc import Sequence
from typing import Any

import sqlalchemy as sa

from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ACCIONES_0004 = (
    "crear",
    "editar",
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
ACCIONES = (
    "crear",
    "editar",
    "eliminar",
    *ACCIONES_0004[2:],
)


def _condicion_accion(acciones: tuple[str, ...]) -> str:
    return "accion IN (" + ", ".join(f"'{a}'" for a in acciones) + ")"


PATRON_CODIGO_ESPECIE = re.compile(r"^ESP-\d{2}$")
TABLAS_CONTENIDO = ("estacion", "especie", "insignia", "desafio", "opcion", "estacion_especie")
# Campos de la especie en el paquete (03_contenido.md) y su columna en la base.
CAMPOS_ESPECIE = {
    "nombre_comun": "nombre_comun",
    "nombre_cientifico": "nombre_cientifico",
    "grupo": "grupo",
    "estado_conservacion": "estado_conservacion",
    "descripcion": "descripcion",
    "lugar_observacion": "lugar_observacion",
    "imagen": "imagen_ruta",
    "licencia_imagen": "licencia_imagen",
}

FUNCION_VERSIONES = """
CREATE FUNCTION contenido_versiones(tabla text, fila jsonb) RETURNS integer[]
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

FUNCION_SOLO_EN_BORRADOR = """
CREATE FUNCTION tg_contenido_solo_en_borrador() RETURNS trigger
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

FUNCION_VERSION_INMUTABLE = """
CREATE FUNCTION tg_version_recorrido_inmutable() RETURNS trigger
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


def _claves_del_paquete(
    conexion: sa.Connection, id_version: int, paquete: bytes, especies: list[Any]
) -> dict[int, str] | None:
    """id_especie -> clave del paquete, o None si el paquete no coincide con las filas.

    Las filas se cargaron en el orden del paquete (app/cargar_contenido.py inserta una por una),
    asi que se emparejan por orden de id_especie y se exige que TODOS sus campos coincidan, y que
    las especies de cada estacion sean las mismas. Si algo no coincide, no se adivina.
    """
    try:
        datos = json.loads(paquete.decode("utf-8"))
        del_paquete = datos["especies"]
        estaciones = datos["estaciones"]
        claves = [e["clave"] for e in del_paquete]
    except (UnicodeDecodeError, ValueError, KeyError, TypeError):
        return None
    if len(del_paquete) != len(especies) or len(set(claves)) != len(claves):
        return None
    if not all(isinstance(c, str) and PATRON_CODIGO_ESPECIE.match(c) for c in claves):
        return None
    asignacion: dict[int, str] = {}
    for entrada, fila in zip(del_paquete, especies, strict=True):
        if any(entrada.get(campo) != getattr(fila, col) for campo, col in CAMPOS_ESPECIE.items()):
            return None
        asignacion[fila.id_especie] = entrada["clave"]
    relaciones = conexion.execute(
        sa.text(
            "SELECT e.codigo, ee.id_especie FROM estacion_especie ee "
            "JOIN estacion e ON e.id_estacion = ee.id_estacion WHERE e.id_version = :v"
        ),
        {"v": id_version},
    ).all()
    en_filas: dict[str, set[str]] = {}
    for codigo, id_especie in relaciones:
        if id_especie not in asignacion:
            return None  # relacion con una especie de otra version
        en_filas.setdefault(codigo, set()).add(asignacion[id_especie])
    try:
        en_paquete = {e["codigo"]: set(e["especies"]) for e in estaciones if e.get("especies")}
    except (KeyError, TypeError):
        return None
    if en_paquete != en_filas:
        return None
    return asignacion


def _codigos_de_especie(conexion: sa.Connection) -> tuple[dict[int, str], list[str]]:
    """Codigo de cada especie existente (desde su paquete) y la lista de versiones con problema."""
    versiones = conexion.execute(
        sa.text(
            "SELECT v.id_version, v.numero, v.estado, v.paquete FROM version_recorrido v "
            "WHERE EXISTS (SELECT 1 FROM especie e WHERE e.id_version = v.id_version) "
            "ORDER BY v.numero"
        )
    ).all()
    codigos: dict[int, str] = {}
    problemas: list[str] = []
    for version in versiones:
        if version.paquete is None:
            problemas.append(f"{version.numero} ({version.estado}, sin paquete)")
            continue
        especies = conexion.execute(
            sa.text(
                "SELECT id_especie, " + ", ".join(CAMPOS_ESPECIE.values()) + " FROM especie "
                "WHERE id_version = :v ORDER BY id_especie"
            ),
            {"v": version.id_version},
        ).all()
        asignacion = _claves_del_paquete(
            conexion, version.id_version, bytes(version.paquete), list(especies)
        )
        if asignacion is None:
            problemas.append(f"{version.numero} ({version.estado}, el paquete no coincide)")
            continue
        codigos.update(asignacion)
    return codigos, problemas


def upgrade() -> None:
    conexion = op.get_bind()
    problemas: list[str] = []
    borradores = (
        conexion.execute(
            sa.text(
                "SELECT numero FROM version_recorrido WHERE estado = 'borrador' ORDER BY numero"
            )
        )
        .scalars()
        .all()
    )
    if len(borradores) > 1:
        problemas.append(
            "hay mas de un borrador (versiones " + ", ".join(str(n) for n in borradores) + ")"
        )
    codigos, sin_claves = _codigos_de_especie(conexion)
    if sin_claves:
        problemas.append(
            "versiones cuyas especies no se pueden emparejar con las claves ESP-NN de su paquete: "
            + "; ".join(sin_claves)
        )
    if problemas:
        raise RuntimeError(
            "Migracion 0005 no aplicada: "
            + ". ".join(problemas)
            + ". Deje un solo borrador y revise esas versiones (los codigos de especie no se "
            "inventan). No se cambio nada."
        )

    # (b) Auditoria: 15 acciones.
    op.drop_constraint(op.f("ck_registro_auditoria_accion"), "registro_auditoria", type_="check")
    op.create_check_constraint(
        op.f("ck_registro_auditoria_accion"), "registro_auditoria", _condicion_accion(ACCIONES)
    )
    # (c) Un solo borrador.
    op.create_index(
        "uq_version_recorrido_borrador",
        "version_recorrido",
        ["estado"],
        unique=True,
        postgresql_where=sa.text("estado = 'borrador'"),
    )
    # (d) especie.codigo: relleno desde el paquete ANTES de NOT NULL, UNIQUE y los triggers.
    op.add_column("especie", sa.Column("codigo", sa.String(length=12), nullable=True))
    if codigos:
        conexion.execute(
            sa.text("UPDATE especie SET codigo = :codigo WHERE id_especie = :id"),
            [{"id": id_especie, "codigo": codigo} for id_especie, codigo in codigos.items()],
        )
    op.alter_column("especie", "codigo", existing_type=sa.String(length=12), nullable=False)
    op.create_unique_constraint(
        op.f("uq_especie_id_version_codigo"), "especie", ["id_version", "codigo"]
    )
    # (e) Triggers.
    op.execute(FUNCION_VERSIONES)
    op.execute(FUNCION_SOLO_EN_BORRADOR)
    for tabla in TABLAS_CONTENIDO:
        op.execute(
            f"CREATE TRIGGER tg_{tabla}_solo_en_borrador BEFORE INSERT OR UPDATE OR DELETE "
            f"ON {tabla} FOR EACH ROW EXECUTE FUNCTION tg_contenido_solo_en_borrador()"
        )
    op.execute(FUNCION_VERSION_INMUTABLE)
    op.execute(
        "CREATE TRIGGER tg_version_recorrido_inmutable BEFORE UPDATE OR DELETE "
        "ON version_recorrido FOR EACH ROW EXECUTE FUNCTION tg_version_recorrido_inmutable()"
    )


def downgrade() -> None:
    conexion = op.get_bind()
    eliminar = conexion.execute(
        sa.text("SELECT count(*) FROM registro_auditoria WHERE accion = 'eliminar'")
    ).scalar_one()
    en_borrador = conexion.execute(
        sa.text(
            "SELECT count(*) FROM especie e JOIN version_recorrido v USING (id_version) "
            "WHERE v.estado = 'borrador'"
        )
    ).scalar_one()
    problemas = []
    if eliminar:
        problemas.append(f"{eliminar} fila(s) de registro_auditoria con accion 'eliminar'")
    if en_borrador:
        problemas.append(
            f"{en_borrador} especie(s) en un borrador (su codigo no esta en ningun paquete)"
        )
    if problemas:
        raise RuntimeError(
            "Reversa de la migracion 0005 no aplicada: hay "
            + " y ".join(problemas)
            + ". Bajar a 0004 borraria esa informacion. Resuelvala antes a proposito (ver el "
            "docstring de la migracion). No se cambio nada."
        )

    op.execute("DROP TRIGGER tg_version_recorrido_inmutable ON version_recorrido")
    op.execute("DROP FUNCTION tg_version_recorrido_inmutable()")
    for tabla in TABLAS_CONTENIDO:
        op.execute(f"DROP TRIGGER tg_{tabla}_solo_en_borrador ON {tabla}")
    op.execute("DROP FUNCTION tg_contenido_solo_en_borrador()")
    op.execute("DROP FUNCTION contenido_versiones(text, jsonb)")
    op.drop_constraint(op.f("uq_especie_id_version_codigo"), "especie", type_="unique")
    op.drop_column("especie", "codigo")
    op.drop_index("uq_version_recorrido_borrador", table_name="version_recorrido")
    op.drop_constraint(op.f("ck_registro_auditoria_accion"), "registro_auditoria", type_="check")
    op.create_check_constraint(
        op.f("ck_registro_auditoria_accion"),
        "registro_auditoria",
        _condicion_accion(ACCIONES_0004),
    )

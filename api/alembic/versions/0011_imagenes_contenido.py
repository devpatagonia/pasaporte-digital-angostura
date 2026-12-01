"""Almacen de imagenes de contenido y metadatos de atribucion/accesibilidad (parte 6f, RNF12).

Cambios (decisiones del guia del 30-11-2026):
- Tabla imagen_contenido (content-addressed por sha256):
  * sha256 char(64) PK con CHECK formato hex minusculas (^[0-9a-f]{64}$).
  * datos bytea NOT NULL, tipo_mime varchar(20) NOT NULL (image/jpeg, image/webp o image/png),
    tamano_bytes integer NOT NULL (1..307200 = 300 KiB, RNF12), creada_en timestamptz NOT NULL.
  * CHECK de integridad: octet_length(datos) = tamano_bytes AND sha256 = encode(sha256(datos), 'hex').
  * Trigger tg_imagen_contenido_inmutable (BEFORE UPDATE, search_path fijo): una imagen almacenada
    por su huella no se modifica; solo se inserta (deduplicada) o se elimina cuando ninguna version
    la referencia (FK RESTRICT desde estacion y especie).
- Columnas nuevas en estacion y especie:
  * imagen_sha256 char(64) NULL FK -> imagen_contenido(sha256) con indice.
  * origen_imagen varchar(200) NULL (autor o procedencia; obligatorio si hay imagen).
  * texto_alternativo varchar(200) NULL (accesibilidad HU05/RNF06; obligatorio si hay imagen).
  * CHECK ck_estacion_imagen_metadatos y ck_especie_imagen_metadatos: sin imagen todos los campos
    de imagen son NULL; con imagen_sha256 exige licencia_imagen, origen_imagen y texto_alternativo
    no vacios.

Comprobacion previa: falla sin cambiar nada si existen filas previas en estacion o especie con
imagen_ruta no nula (no tendrian binario ni origen/texto alternativo).

Reversa (downgrade): falla sin cambiar nada si existen filas con imagen_sha256 asignado o filas en
imagen_contenido; si no, quita constraints, indices, columnas, trigger y tabla imagen_contenido.

Revision: 0011
Anterior: 0010
Creada: 2026-11-30
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TAMANO_MAXIMO_IMAGEN = 300 * 1024  # 307200 bytes (300 KiB, RNF12)

CONDICION_SHA256 = "sha256 ~ '^[0-9a-f]{64}$'"
CONDICION_MIME = "tipo_mime IN ('image/jpeg', 'image/webp', 'image/png')"
CONDICION_TAMANO = f"tamano_bytes > 0 AND tamano_bytes <= {TAMANO_MAXIMO_IMAGEN}"
CONDICION_DATOS = "octet_length(datos) = tamano_bytes AND sha256 = encode(sha256(datos), 'hex')"
CONDICION_METADATOS = (
    "(imagen_sha256 IS NULL AND imagen_ruta IS NULL AND licencia_imagen IS NULL "
    "AND origen_imagen IS NULL AND texto_alternativo IS NULL) OR "
    "(imagen_sha256 IS NOT NULL AND licencia_imagen IS NOT NULL "
    "AND origen_imagen IS NOT NULL AND texto_alternativo IS NOT NULL "
    "AND btrim(licencia_imagen) <> '' AND btrim(origen_imagen) <> '' "
    "AND btrim(texto_alternativo) <> '')"
)

FUNCION_INMUTABLE = """
CREATE FUNCTION tg_imagen_contenido_inmutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Una imagen almacenada por SHA-256 es inmutable.'
    USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_imagen_contenido_inmutable',
          TABLE = TG_TABLE_NAME;
END
$$
"""


def upgrade() -> None:
    conexion = op.get_bind()
    estaciones_con_ruta = conexion.execute(
        sa.text("SELECT count(*) FROM estacion WHERE imagen_ruta IS NOT NULL")
    ).scalar_one()
    especies_con_ruta = conexion.execute(
        sa.text("SELECT count(*) FROM especie WHERE imagen_ruta IS NOT NULL")
    ).scalar_one()
    if estaciones_con_ruta or especies_con_ruta:
        raise RuntimeError(
            "Migracion 0011 no aplicada: existen filas previas con imagen_ruta sin binario "
            f"(estaciones={estaciones_con_ruta}, especies={especies_con_ruta}). "
            "Limpie o migre esas referencias antes de aplicar la 0011. No se cambio nada."
        )

    op.create_table(
        "imagen_contenido",
        sa.Column("sha256", sa.CHAR(length=64), nullable=False),
        sa.Column("datos", sa.LargeBinary(), nullable=False),
        sa.Column("tipo_mime", sa.String(length=20), nullable=False),
        sa.Column("tamano_bytes", sa.Integer(), nullable=False),
        sa.Column(
            "creada_en",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("sha256", name=op.f("pk_imagen_contenido")),
        sa.CheckConstraint(CONDICION_SHA256, name=op.f("ck_imagen_contenido_sha256_hex")),
        sa.CheckConstraint(CONDICION_MIME, name=op.f("ck_imagen_contenido_tipo_mime")),
        sa.CheckConstraint(CONDICION_TAMANO, name=op.f("ck_imagen_contenido_tamano")),
        sa.CheckConstraint(CONDICION_DATOS, name=op.f("ck_imagen_contenido_datos")),
    )

    esquema = conexion.execute(sa.text("SELECT quote_ident(current_schema())")).scalar_one()
    op.execute(FUNCION_INMUTABLE)
    op.execute(
        f"ALTER FUNCTION tg_imagen_contenido_inmutable() SET search_path = {esquema}, pg_temp"
    )
    op.execute(
        "CREATE TRIGGER tg_imagen_contenido_inmutable "
        "BEFORE UPDATE ON imagen_contenido FOR EACH ROW "
        "EXECUTE FUNCTION tg_imagen_contenido_inmutable()"
    )

    for tabla in ("estacion", "especie"):
        op.add_column(tabla, sa.Column("imagen_sha256", sa.CHAR(length=64), nullable=True))
        op.add_column(tabla, sa.Column("origen_imagen", sa.String(length=200), nullable=True))
        op.add_column(tabla, sa.Column("texto_alternativo", sa.String(length=200), nullable=True))
        op.create_foreign_key(
            op.f(f"fk_{tabla}_imagen_sha256_imagen_contenido"),
            tabla,
            "imagen_contenido",
            ["imagen_sha256"],
            ["sha256"],
        )
        op.create_index(op.f(f"ix_{tabla}_imagen_sha256"), tabla, ["imagen_sha256"])
        op.create_check_constraint(op.f(f"ck_{tabla}_imagen_metadatos"), tabla, CONDICION_METADATOS)


def downgrade() -> None:
    conexion = op.get_bind()
    estaciones = conexion.execute(
        sa.text("SELECT count(*) FROM estacion WHERE imagen_sha256 IS NOT NULL")
    ).scalar_one()
    especies = conexion.execute(
        sa.text("SELECT count(*) FROM especie WHERE imagen_sha256 IS NOT NULL")
    ).scalar_one()
    imagenes = conexion.execute(sa.text("SELECT count(*) FROM imagen_contenido")).scalar_one()
    if estaciones or especies or imagenes:
        raise RuntimeError(
            "Reversa de la migracion 0011 rechazada: existen imagenes almacenadas "
            f"(imagenes={imagenes}, estaciones={estaciones}, especies={especies}). "
            "No se borro nada."
        )

    for tabla in ("especie", "estacion"):
        op.drop_constraint(op.f(f"ck_{tabla}_imagen_metadatos"), tabla, type_="check")
        op.drop_index(op.f(f"ix_{tabla}_imagen_sha256"), table_name=tabla)
        op.drop_constraint(
            op.f(f"fk_{tabla}_imagen_sha256_imagen_contenido"), tabla, type_="foreignkey"
        )
        op.drop_column(tabla, "texto_alternativo")
        op.drop_column(tabla, "origen_imagen")
        op.drop_column(tabla, "imagen_sha256")

    op.execute("DROP TRIGGER tg_imagen_contenido_inmutable ON imagen_contenido")
    op.execute("DROP FUNCTION tg_imagen_contenido_inmutable()")
    op.drop_table("imagen_contenido")

"""Tabla avatar: respaldo opcional del avance con codigo de recuperacion (20-12-2026).

Decision de Gerald del 20-12-2026 (docs/especificacion/08_avatar.md). Un avatar es un apodo y un
icono generados por la app, mas una foto del avance (JSONB, <= 256 KiB) que reemplaza a la
anterior. La llave es un codigo de recuperacion al azar que genera el servidor; aqui se guarda solo
el SHA-256 hex del codigo normalizado (unico). Sin IP ni datos personales (RNF09) y sin relacion
con sesion_visita ni con los eventos: el avatar no toca los indicadores ni RN11.

Restricciones (nombres segun la convencion de app/modelos.py):
- ck_avatar_icono: huala, garza, martin_pescador, perdiz, turca o yeco.
- ck_avatar_apodo: entre 3 y 40 caracteres (la API valida ademas los caracteres permitidos).
- ck_avatar_codigo_hex: codigo_sha256 en hexadecimal minusculas (64).
- ck_avatar_version: version_contenido >= 1 cuando existe.
- ck_avatar_respaldo_objeto: el respaldo es un objeto JSON.
- ck_avatar_respaldo_completo: respaldo, version_contenido y actualizado_en van juntos.

Reversa (downgrade): falla sin cambiar nada si queda algun avatar (borraria respaldos de
visitantes); si la tabla esta vacia, la elimina.

Revision: 0014
Anterior: 0013
Creada: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0014"
down_revision: str | None = "0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ICONOS = ("huala", "garza", "martin_pescador", "perdiz", "turca", "yeco")


def upgrade() -> None:
    op.create_table(
        "avatar",
        sa.Column("id_avatar", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("apodo", sa.Text(), nullable=False),
        sa.Column("icono", sa.Text(), nullable=False),
        sa.Column("codigo_sha256", sa.CHAR(64), nullable=False),
        sa.Column("respaldo", postgresql.JSONB(), nullable=True),
        sa.Column("version_contenido", sa.Integer(), nullable=True),
        sa.Column(
            "creado_en", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("actualizado_en", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id_avatar", name=op.f("pk_avatar")),
        sa.UniqueConstraint("codigo_sha256", name=op.f("uq_avatar_codigo_sha256")),
        sa.CheckConstraint(
            "icono IN (" + ", ".join(f"'{i}'" for i in ICONOS) + ")", name=op.f("ck_avatar_icono")
        ),
        sa.CheckConstraint("char_length(apodo) BETWEEN 3 AND 40", name=op.f("ck_avatar_apodo")),
        sa.CheckConstraint("codigo_sha256 ~ '^[0-9a-f]{64}$'", name=op.f("ck_avatar_codigo_hex")),
        sa.CheckConstraint(
            "version_contenido IS NULL OR version_contenido >= 1", name=op.f("ck_avatar_version")
        ),
        sa.CheckConstraint(
            "respaldo IS NULL OR jsonb_typeof(respaldo) = 'object'",
            name=op.f("ck_avatar_respaldo_objeto"),
        ),
        sa.CheckConstraint(
            "(respaldo IS NULL AND version_contenido IS NULL AND actualizado_en IS NULL) OR "
            "(respaldo IS NOT NULL AND version_contenido IS NOT NULL "
            "AND actualizado_en IS NOT NULL)",
            name=op.f("ck_avatar_respaldo_completo"),
        ),
    )


def downgrade() -> None:
    conexion = op.get_bind()
    avatares = conexion.execute(sa.text("SELECT count(*) FROM avatar")).scalar_one()
    if avatares:
        raise RuntimeError(
            "Reversa de la migracion 0014 rechazada: existen avatares con su respaldo "
            f"(avatares={avatares}). No se cambio nada."
        )
    op.drop_table("avatar")

"""Version del respaldo del avatar: control optimista de PUT /avatares/respaldo (20-12-2026).

Si el pasaporte se recupera en el telefono B y el telefono A (que conserva el codigo) sigue
respaldando, el ultimo en respaldar pisaba al otro. Con `version_respaldo` el cliente manda la
version sobre la que trabaja (`version_base`) y el servidor solo escribe si coincide, en una sola
sentencia UPDATE ... WHERE version_respaldo = :version_base RETURNING: gana el primero en guardar y
el telefono con una version vieja recibe 409 (docs/especificacion/08_avatar.md).

`version_respaldo` cuenta los respaldos aceptados: 0 sin respaldo y >= 1 con respaldo. Las filas
que ya existen quedan en 1 si tienen respaldo (al menos uno fue aceptado; no se sabe cuantos) y en
0 si no. Restriccion ck_avatar_version_respaldo: respaldo nulo <=> version_respaldo = 0.

Reversa (downgrade): quita la restriccion y la columna; los respaldos no se pierden.

Revision: 0015
Anterior: 0014
Creada: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0015"
down_revision: str | None = "0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

REGLA_VERSION = (
    "(respaldo IS NULL AND version_respaldo = 0) OR "
    "(respaldo IS NOT NULL AND version_respaldo >= 1)"
)


def upgrade() -> None:
    op.add_column(
        "avatar",
        sa.Column("version_respaldo", sa.Integer(), server_default=sa.text("0"), nullable=False),
    )
    op.execute("UPDATE avatar SET version_respaldo = 1 WHERE respaldo IS NOT NULL")
    op.create_check_constraint(op.f("ck_avatar_version_respaldo"), "avatar", REGLA_VERSION)


def downgrade() -> None:
    op.drop_constraint(op.f("ck_avatar_version_respaldo"), "avatar", type_="check")
    op.drop_column("avatar", "version_respaldo")

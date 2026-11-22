"""Paquete descargable de cada version (etapa 5c).

version_recorrido guarda los bytes exactos del JSON de contenido que se entregan en
GET /api/v1/versiones/{numero}/paquete, y su tamano. La huella reutiliza huella_sha256 (ya existia).

Regla que garantiza la base (ck_version_recorrido_paquete): si hay paquete, su tamano es
octet_length(paquete) y su huella es encode(sha256(paquete), 'hex'); sin paquete, tampoco hay tamano.

Las versiones cargadas antes de esta migracion quedan sin paquete (no se sirven) hasta volver a
ejecutar el comando de carga con el mismo archivo: si la huella coincide, guarda el paquete.

Revision: 0002
Anterior: 0001
Creada: 2026-11-21
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("version_recorrido", sa.Column("paquete", sa.LargeBinary(), nullable=True))
    op.add_column("version_recorrido", sa.Column("tamano_bytes", sa.Integer(), nullable=True))
    op.create_check_constraint(
        op.f("ck_version_recorrido_paquete"),
        "version_recorrido",
        "(paquete IS NULL AND tamano_bytes IS NULL) OR "
        "(paquete IS NOT NULL AND tamano_bytes IS NOT NULL AND huella_sha256 IS NOT NULL "
        "AND tamano_bytes = octet_length(paquete) "
        "AND huella_sha256 = encode(sha256(paquete), 'hex'))",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_version_recorrido_paquete"), "version_recorrido", type_="check")
    op.drop_column("version_recorrido", "tamano_bytes")
    op.drop_column("version_recorrido", "paquete")

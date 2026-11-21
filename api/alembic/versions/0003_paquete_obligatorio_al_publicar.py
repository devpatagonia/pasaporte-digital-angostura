"""Una version publicada o retirada siempre tiene paquete, huella y tamano (etapa 5c).

Regla que garantiza la base (ck_version_recorrido_paquete_publicada): solo un borrador puede
quedar sin paquete, huella_sha256 o tamano_bytes. Junto con ck_version_recorrido_paquete (0002), toda
version que se entrega tiene un paquete que coincide byte a byte con su huella y su tamano.

Antes de agregar el CHECK se buscan las versiones que lo incumplen (cargadas antes de 0002 y sin
recargar). Si hay alguna, la migracion falla con un mensaje claro y no cambia nada: Alembic corre
cada migracion de PostgreSQL dentro de una transaccion, asi que la base queda en 0002.

Revision: 0003
Anterior: 0002
Creada: 2026-11-21
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CONDICION = (
    "estado = 'borrador' OR "
    "(paquete IS NOT NULL AND huella_sha256 IS NOT NULL AND tamano_bytes IS NOT NULL)"
)


def upgrade() -> None:
    incumplen = (
        op.get_bind()
        .execute(
            sa.text(
                f"SELECT numero, estado FROM version_recorrido WHERE NOT ({CONDICION}) "
                "ORDER BY numero"
            )
        )
        .all()
    )
    if incumplen:
        lista = ", ".join(f"{fila.numero} ({fila.estado})" for fila in incumplen)
        raise RuntimeError(
            f"Migracion 0003 no aplicada: versiones publicadas o retiradas sin paquete: {lista}. "
            "Con la base todavia en 0002, vuelva a cargar el mismo archivo de cada una "
            "(docker compose -f infra/docker-compose.yml run --rm api python -m "
            "app.cargar_contenido --ruta RUTA) y luego levante la API de nuevo. No se cambio nada."
        )
    op.create_check_constraint(
        op.f("ck_version_recorrido_paquete_publicada"), "version_recorrido", CONDICION
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("ck_version_recorrido_paquete_publicada"), "version_recorrido", type_="check"
    )

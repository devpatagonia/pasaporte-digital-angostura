"""Endurecimiento de configuracion_centro para el PIN de reinicio (etapa 6, parte 6g: HU20, CU-12).

Cambios:
- Verificacion previa: antes de crear el indice y los CHECK comprueba que configuracion_centro
  tenga a lo sumo una fila y que pin_reinicio_hash (64 hex minusculas) y pin_sal (32 hex
  minusculas) cumplan el formato. Si alguna fila incumple, falla con un mensaje claro (solo
  conteos e id_config, nunca hashes ni sales) y no cambia nada.
- uq_configuracion_centro_unica: indice unico sobre expresion constante ((true)) que garantiza
  en la base la regla «un registro por centro» del DBML.
- ck_configuracion_centro_hash_hex: pin_reinicio_hash ~ '^[0-9a-f]{64}$'.
- ck_configuracion_centro_sal_hex: pin_sal ~ '^[0-9a-f]{32}$'.

Reversa (downgrade): quita ambos CHECK y el indice unico sin borrar filas ni la tabla (creada
en la migracion 0001).

Revision: 0010
Anterior: 0009
Creada: 2026-11-29
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

INDICE_FILA_UNICA = "uq_configuracion_centro_unica"
CHECK_HASH = "ck_configuracion_centro_hash_hex"
CHECK_SAL = "ck_configuracion_centro_sal_hex"
CONDICION_HASH = "pin_reinicio_hash ~ '^[0-9a-f]{64}$'"
CONDICION_SAL = "pin_sal ~ '^[0-9a-f]{32}$'"


def upgrade() -> None:
    conexion = op.get_bind()
    total = conexion.execute(sa.text("SELECT count(*) FROM configuracion_centro")).scalar_one()
    hashes_invalidos = (
        conexion.execute(
            sa.text(
                f"SELECT id_config FROM configuracion_centro WHERE NOT ({CONDICION_HASH}) "
                "ORDER BY id_config"
            )
        )
        .scalars()
        .all()
    )
    sales_invalidas = (
        conexion.execute(
            sa.text(
                f"SELECT id_config FROM configuracion_centro WHERE NOT ({CONDICION_SAL}) "
                "ORDER BY id_config"
            )
        )
        .scalars()
        .all()
    )

    problemas = []
    if total > 1:
        problemas.append(f"hay {total} filas en configuracion_centro (se admite a lo sumo una)")
    if hashes_invalidos:
        problemas.append(
            "filas con pin_reinicio_hash invalido (id_config): "
            + ", ".join(str(i) for i in hashes_invalidos)
        )
    if sales_invalidas:
        problemas.append(
            "filas con pin_sal invalida (id_config): " + ", ".join(str(i) for i in sales_invalidas)
        )
    if problemas:
        raise RuntimeError(
            "Migracion 0010 no aplicada: "
            + "; ".join(problemas)
            + ". Corrija configuracion_centro y levante la API de nuevo. No se cambio nada."
        )

    op.create_index(
        INDICE_FILA_UNICA,
        "configuracion_centro",
        [sa.text("(true)")],
        unique=True,
    )
    op.create_check_constraint(op.f(CHECK_HASH), "configuracion_centro", CONDICION_HASH)
    op.create_check_constraint(op.f(CHECK_SAL), "configuracion_centro", CONDICION_SAL)


def downgrade() -> None:
    op.drop_constraint(op.f(CHECK_SAL), "configuracion_centro", type_="check")
    op.drop_constraint(op.f(CHECK_HASH), "configuracion_centro", type_="check")
    op.drop_index(INDICE_FILA_UNICA, table_name="configuracion_centro")

"""Dos tipos de regla nuevos para las insignias: rondas_superadas y plumas_obtenidas (RN07).

Decision del usuario del 19-12-2026 (contenido v104, 15 insignias):
- rondas_superadas: umbral = estaciones distintas de la version en las que la sesion supero al
  menos una ronda del desafio (1 a la cantidad de estaciones con desafio).
- plumas_obtenidas: umbral = suma, por estacion, de las mejores plumas (0 a 3) de la sesion
  (1 a 3 por estacion con desafio).
El otorgamiento lo calcula la app y llega como evento insignia_obtenida; el servidor solo acepta,
valida y guarda estos tipos.

Cambio: se reemplaza ck_insignia_tipo_regla por la misma condicion con los dos tipos nuevos. Es
solo DDL: no cambia ni revisa filas existentes (todas cumplen la condicion anterior, que es un
subconjunto de la nueva), asi que los triggers de inmutabilidad del contenido no intervienen.

Reversa (downgrade): falla sin cambiar nada si alguna insignia usa uno de los tipos nuevos (una
version publicada es inmutable y no se borra); si no, restaura la condicion de cuatro tipos.

Revision: 0012
Anterior: 0011
Creada: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CHECK = "ck_insignia_tipo_regla"
TIPOS_ANTERIORES = (
    "estaciones_visitadas",
    "recorrido_completo",
    "especies_descubiertas",
    "desafios_respondidos",
)
TIPOS_NUEVOS = ("rondas_superadas", "plumas_obtenidas")


def _condicion(tipos: Sequence[str]) -> str:
    return "tipo_regla IN (" + ", ".join(f"'{t}'" for t in tipos) + ")"


def upgrade() -> None:
    op.drop_constraint(op.f(CHECK), "insignia", type_="check")
    op.create_check_constraint(
        op.f(CHECK), "insignia", _condicion((*TIPOS_ANTERIORES, *TIPOS_NUEVOS))
    )


def downgrade() -> None:
    conexion = op.get_bind()
    con_tipo_nuevo = conexion.execute(
        sa.text("SELECT count(*) FROM insignia WHERE tipo_regla IN :tipos").bindparams(
            sa.bindparam("tipos", expanding=True)
        ),
        {"tipos": list(TIPOS_NUEVOS)},
    ).scalar_one()
    if con_tipo_nuevo:
        raise RuntimeError(
            "Reversa de la migracion 0012 rechazada: existen insignias con regla "
            f"rondas_superadas o plumas_obtenidas (insignias={con_tipo_nuevo}). "
            "No se cambio nada."
        )
    op.drop_constraint(op.f(CHECK), "insignia", type_="check")
    op.create_check_constraint(op.f(CHECK), "insignia", _condicion(TIPOS_ANTERIORES))

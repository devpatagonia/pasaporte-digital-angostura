"""Tres tipos de regla nuevos para las insignias: vuelo_perfecto, racha_maxima y gran_travesia (RN07).

Decision del usuario del 19-12-2026 (contenido v105, 18 insignias):
- vuelo_perfecto: umbral = estaciones distintas en las que la sesion supero una ronda con 3 plumas
  en modo Experto (1 a la cantidad de estaciones con desafio).
- racha_maxima: umbral = mejor racha de aciertos seguidos de la sesion, en una ronda o en la Gran
  Travesia de 20 preguntas (1 a 20).
- gran_travesia: umbral = 1 (la sesion supero la Gran Travesia).
El otorgamiento lo calcula la app y llega como evento insignia_obtenida; el servidor solo acepta,
valida y guarda estos tipos.

Cambio: se reemplaza ck_insignia_tipo_regla por la misma condicion con los tres tipos nuevos. Es
solo DDL: no cambia ni revisa filas existentes (todas cumplen la condicion anterior, que es un
subconjunto de la nueva), asi que los triggers de inmutabilidad del contenido no intervienen.

Reversa (downgrade): falla sin cambiar nada si alguna insignia usa uno de los tipos nuevos (una
version publicada es inmutable y no se borra); si no, restaura la condicion de seis tipos (0012).

Revision: 0013
Anterior: 0012
Creada: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CHECK = "ck_insignia_tipo_regla"
TIPOS_ANTERIORES = (
    "estaciones_visitadas",
    "recorrido_completo",
    "especies_descubiertas",
    "desafios_respondidos",
    "rondas_superadas",
    "plumas_obtenidas",
)
TIPOS_NUEVOS = ("vuelo_perfecto", "racha_maxima", "gran_travesia")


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
            "Reversa de la migracion 0013 rechazada: existen insignias con regla "
            f"vuelo_perfecto, racha_maxima o gran_travesia (insignias={con_tipo_nuevo}). "
            "No se cambio nada."
        )
    op.drop_constraint(op.f(CHECK), "insignia", type_="check")
    op.create_check_constraint(op.f(CHECK), "insignia", _condicion(TIPOS_ANTERIORES))

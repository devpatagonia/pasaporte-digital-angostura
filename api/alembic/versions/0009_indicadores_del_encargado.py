"""Indicadores del encargado (etapa 6, parte 6d: HU18, CU-16; decisiones del guia).

Cambios:
- ck_registro_auditoria_accion: 17 acciones (se agrega «consultar»: el encargado consulta los
  indicadores agregados; la exportacion a CSV usa «exportar», que ya existia). La auditoria de los
  indicadores guarda solo el periodo y la estacion filtrada (id_entidad «2026-11», «2026-11:2026-12»
  o «2026-11:EST-03»), nunca resultados, conteos ni contenido.
- ix_sesion_visita_creada_en: indice por la fecha de registro de la sesion en el servidor, que
  define a que mes pertenece cada sesion en los indicadores.

Reversa (downgrade): falla sin cambiar nada si hay filas de auditoria con accion «consultar» (el
CHECK de 16 acciones no las admite); dice solo cuantas. Si no, quita el indice y deja el CHECK de
16 acciones.

Revision: 0009
Anterior: 0008
Creada: 2026-11-25
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ACCIONES_0008 = (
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
    "devolver",
)
ACCIONES = (*ACCIONES_0008, "consultar")
INDICE = "ix_sesion_visita_creada_en"


def _condicion_accion(acciones: tuple[str, ...]) -> str:
    return "accion IN (" + ", ".join(f"'{a}'" for a in acciones) + ")"


def _cambiar_check(acciones: tuple[str, ...]) -> None:
    op.drop_constraint(op.f("ck_registro_auditoria_accion"), "registro_auditoria", type_="check")
    op.create_check_constraint(
        op.f("ck_registro_auditoria_accion"), "registro_auditoria", _condicion_accion(acciones)
    )


def upgrade() -> None:
    _cambiar_check(ACCIONES)
    op.create_index(INDICE, "sesion_visita", ["creada_en"])


def downgrade() -> None:
    conexion = op.get_bind()
    consultar = conexion.execute(
        sa.text("SELECT count(*) FROM registro_auditoria WHERE accion = 'consultar'")
    ).scalar_one()
    if consultar:
        raise RuntimeError(
            f"Reversa de la migracion 0009 no aplicada: hay {consultar} fila(s) de "
            "registro_auditoria con accion 'consultar'. Bajar a 0008 borraria esa informacion. "
            "Resuelvala antes a proposito (ver el docstring de la migracion). No se cambio nada."
        )
    op.drop_index(INDICE, table_name="sesion_visita")
    _cambiar_check(ACCIONES_0008)

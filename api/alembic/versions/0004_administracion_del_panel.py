"""Administracion del panel /admin (etapa 6, HU15): usuarios, auditoria con resultado.

Cambios (decisiones del guia P2, P3 y P5):
- usuario_admin.debe_cambiar_contrasena boolean NOT NULL DEFAULT false: true tras crear la cuenta o
  restablecer su contrasena; mientras sea true el usuario solo puede cambiar su contrasena.
- ck_usuario_admin_correo_normalizado: correo = lower(btrim(correo)). El panel y el comando
  normalizan (strip + minusculas) antes de validar.
- registro_auditoria.resultado varchar(10) NOT NULL DEFAULT 'exito' con su CHECK (exito, fallo,
  bloqueado, rechazado). Las filas existentes (la carga por archivo «publicar») quedan en exito.
- ck_registro_auditoria_accion: las 14 acciones admitidas.
- ix_registro_auditoria_ocurrido_en: para listar por fecha y purgar lo de mas de 90 dias.

Antes de agregar los CHECK se buscan filas que los incumplan; si hay alguna, la migracion falla con
un mensaje claro y no cambia nada (Alembic corre cada migracion de PostgreSQL en una transaccion).

Reversa (downgrade): quitar las columnas borraria informacion que el esquema 0003 no puede guardar.
Por eso, si hay filas de registro_auditoria con resultado distinto de 'exito' (fallos, bloqueos y
rechazos del panel) o cuentas con debe_cambiar_contrasena = true (contrasena temporal pendiente),
la reversa falla sin cambiar nada y dice CUANTAS hay (solo conteos: ni correos ni id). Para bajar
igual hay que resolverlas antes a proposito (por ejemplo, que esas cuentas cambien su contrasena y
respaldar o purgar la auditoria). Sin esas filas la reversa deja el esquema como en 0003.

Revision: 0004
Anterior: 0003
Creada: 2026-11-22
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ACCIONES = (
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
RESULTADOS = ("exito", "fallo", "bloqueado", "rechazado")
_ACCIONES_SQL = ", ".join(f"'{a}'" for a in ACCIONES)
_RESULTADOS_SQL = ", ".join(f"'{r}'" for r in RESULTADOS)
CONDICION_ACCION = f"accion IN ({_ACCIONES_SQL})"
CONDICION_RESULTADO = f"resultado IN ({_RESULTADOS_SQL})"
CONDICION_CORREO = "correo = lower(btrim(correo))"


def upgrade() -> None:
    conexion = op.get_bind()
    acciones = (
        conexion.execute(
            sa.text(
                f"SELECT DISTINCT accion FROM registro_auditoria WHERE NOT ({CONDICION_ACCION}) "
                "ORDER BY accion"
            )
        )
        .scalars()
        .all()
    )
    # Solo los id: el correo no se escribe en el mensaje (queda en el registro del despliegue).
    usuarios = (
        conexion.execute(
            sa.text(
                f"SELECT id_usuario FROM usuario_admin WHERE NOT ({CONDICION_CORREO}) "
                "ORDER BY id_usuario"
            )
        )
        .scalars()
        .all()
    )
    problemas = []
    if acciones:
        problemas.append("acciones no admitidas en registro_auditoria: " + ", ".join(acciones))
    if usuarios:
        problemas.append(
            "usuarios con el correo sin normalizar (id): " + ", ".join(str(u) for u in usuarios)
        )
    if problemas:
        raise RuntimeError(
            "Migracion 0004 no aplicada: "
            + "; ".join(problemas)
            + ". Corrija esas filas (correo en minusculas y sin espacios) y levante la API de "
            "nuevo. No se cambio nada."
        )

    op.add_column(
        "usuario_admin",
        sa.Column(
            "debe_cambiar_contrasena",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.create_check_constraint(
        op.f("ck_usuario_admin_correo_normalizado"), "usuario_admin", CONDICION_CORREO
    )
    op.add_column(
        "registro_auditoria",
        sa.Column("resultado", sa.String(length=10), server_default="exito", nullable=False),
    )
    op.create_check_constraint(
        op.f("ck_registro_auditoria_resultado"), "registro_auditoria", CONDICION_RESULTADO
    )
    op.create_check_constraint(
        op.f("ck_registro_auditoria_accion"), "registro_auditoria", CONDICION_ACCION
    )
    op.create_index(
        "ix_registro_auditoria_ocurrido_en", "registro_auditoria", ["ocurrido_en"], unique=False
    )


def downgrade() -> None:
    conexion = op.get_bind()
    resultados = conexion.execute(
        sa.text("SELECT count(*) FROM registro_auditoria WHERE resultado <> 'exito'")
    ).scalar_one()
    temporales = conexion.execute(
        sa.text("SELECT count(*) FROM usuario_admin WHERE debe_cambiar_contrasena")
    ).scalar_one()
    problemas = []
    if resultados:
        problemas.append(
            f"{resultados} fila(s) de registro_auditoria con resultado distinto de 'exito'"
        )
    if temporales:
        problemas.append(
            f"{temporales} cuenta(s) de usuario_admin con debe_cambiar_contrasena = true"
        )
    if problemas:
        raise RuntimeError(
            "Reversa de la migracion 0004 no aplicada: hay "
            + " y ".join(problemas)
            + ". Bajar a 0003 borraria esa informacion. Resuelvala antes a proposito (ver el "
            "docstring de la migracion). No se cambio nada."
        )

    op.drop_index("ix_registro_auditoria_ocurrido_en", table_name="registro_auditoria")
    op.drop_constraint(op.f("ck_registro_auditoria_accion"), "registro_auditoria", type_="check")
    op.drop_constraint(op.f("ck_registro_auditoria_resultado"), "registro_auditoria", type_="check")
    op.drop_column("registro_auditoria", "resultado")
    op.drop_constraint(op.f("ck_usuario_admin_correo_normalizado"), "usuario_admin", type_="check")
    op.drop_column("usuario_admin", "debe_cambiar_contrasena")

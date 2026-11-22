# Imagen del servicio central. Etapa "base": solo ejecucion. Etapa "desarrollo": agrega pytest y ruff.
FROM python:3.13.18-slim-trixie AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /srv/api

RUN useradd --create-home --uid 1000 servicio

COPY requirements.txt ./
RUN pip install -r requirements.txt

COPY . .

USER servicio
EXPOSE 8000

# Sin registro de accesos: uvicorn escribiria la IP del cliente (RNF09).
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.principal:app --host 0.0.0.0 --port 8000 --no-access-log --no-server-header"]

FROM base AS desarrollo
USER root
COPY requirements-dev.txt ./
RUN pip install -r requirements-dev.txt
USER servicio

-- Esquema de la base central PostgreSQL 18 · Pasaporte Digital Visitante Angostura
-- Generado el 21/12/2026 con pg_dump --schema-only desde la base de desarrollo (migraciones Alembic en head).
-- Fuente de verdad: las migraciones de api/alembic/versions/. Para crear la base se recomienda
-- 'alembic upgrade head' (lo hace el contenedor api al arrancar). Sin datos ni credenciales.

--
-- PostgreSQL database dump
--

\restrict 411lcLxeJdCKucIt2usa7Zl0K5Ze0xboMPCzH4dXHRdfI1vin3aRQr456eAIJXC

-- Dumped from database version 18.7 (Debian 18.7-1.pgdg13+2)
-- Dumped by pg_dump version 18.7 (Debian 18.7-1.pgdg13+2)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: contenido_versiones(text, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.contenido_versiones(tabla text, fila jsonb) RETURNS integer[]
    LANGUAGE sql STABLE
    SET search_path TO 'public', 'pg_temp'
    AS $$
  SELECT CASE tabla
    WHEN 'estacion' THEN ARRAY[(fila->>'id_version')::int]
    WHEN 'especie'  THEN ARRAY[(fila->>'id_version')::int]
    WHEN 'insignia' THEN ARRAY[(fila->>'id_version')::int]
    WHEN 'observacion_revision' THEN ARRAY[(fila->>'id_version')::int]
    WHEN 'desafio'  THEN ARRAY[(SELECT id_version FROM estacion
                                WHERE id_estacion = (fila->>'id_estacion')::int)]
    WHEN 'opcion'   THEN ARRAY[(SELECT e.id_version FROM desafio d
                                JOIN estacion e ON e.id_estacion = d.id_estacion
                                WHERE d.id_desafio = (fila->>'id_desafio')::int)]
    -- La relacion toca dos versiones: la de la estacion y la de la especie.
    WHEN 'estacion_especie' THEN ARRAY[
      (SELECT id_version FROM estacion WHERE id_estacion = (fila->>'id_estacion')::int),
      (SELECT id_version FROM especie  WHERE id_especie  = (fila->>'id_especie')::int)]
  END
$$;


--
-- Name: tg_contenido_solo_en_borrador(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tg_contenido_solo_en_borrador() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE
  versiones integer[] := '{}';
  v integer;
  estado_v text;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    versiones := versiones || contenido_versiones(TG_TABLE_NAME, to_jsonb(OLD));
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    versiones := versiones || contenido_versiones(TG_TABLE_NAME, to_jsonb(NEW));
  END IF;
  FOREACH v IN ARRAY versiones LOOP
    CONTINUE WHEN v IS NULL;  -- padre inexistente: lo rechaza la clave foranea
    -- FOR SHARE: espera a una publicacion o un descarte en curso (FOR UPDATE) y ve su resultado.
    SELECT estado INTO estado_v FROM version_recorrido WHERE id_version = v FOR SHARE;
    -- La version ya no existe: solo se acepta en observacion_revision, en la cascada del descarte
    -- de un borrador (solo un borrador se puede borrar: tg_version_recorrido_inmutable). El resto
    -- del contenido no tiene cascada; sin su version, el DELETE se rechaza (0008).
    CONTINUE WHEN NOT FOUND AND TG_OP = 'DELETE' AND TG_TABLE_NAME = 'observacion_revision';
    IF estado_v IS DISTINCT FROM 'borrador' THEN
      RAISE EXCEPTION 'Solo se puede cambiar el contenido de un borrador.'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_contenido_solo_en_borrador',
              TABLE = TG_TABLE_NAME;
    END IF;
  END LOOP;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$;


--
-- Name: tg_imagen_contenido_inmutable(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tg_imagen_contenido_inmutable() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public', 'pg_temp'
    AS $$
BEGIN
  RAISE EXCEPTION 'Una imagen almacenada por SHA-256 es inmutable.'
    USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_imagen_contenido_inmutable',
          TABLE = TG_TABLE_NAME;
END
$$;


--
-- Name: tg_version_recorrido_inmutable(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tg_version_recorrido_inmutable() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.estado = 'borrador' THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'Solo se puede eliminar un borrador.'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
  END IF;
  -- Transiciones (P3): solo borrador -> publicada y publicada -> retirada.
  IF NEW.estado IS DISTINCT FROM OLD.estado
     AND NOT ((OLD.estado = 'borrador' AND NEW.estado = 'publicada')
              OR (OLD.estado = 'publicada' AND NEW.estado = 'retirada')) THEN
    RAISE EXCEPTION 'Cambio de estado no permitido: solo de borrador a publicada y de publicada a retirada.'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
  END IF;
  IF OLD.estado = 'borrador' THEN
    IF (NEW.origen, NEW.id_creador) IS DISTINCT FROM (OLD.origen, OLD.id_creador) THEN
      RAISE EXCEPTION 'El origen y el creador de un borrador no cambian.'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
    END IF;
    -- P2: las observaciones se borran al publicar, en la misma transaccion y antes de este cambio.
    IF NEW.estado = 'publicada'
       AND EXISTS (SELECT 1 FROM observacion_revision WHERE id_version = OLD.id_version) THEN
      RAISE EXCEPTION 'Un borrador con observaciones no se publica sin borrarlas antes.'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
    END IF;
    RETURN NEW;
  END IF;
  -- paquete no se compara: si huella y tamano no cambian, ck_version_recorrido_paquete obliga a
  -- que los bytes tampoco (y comparar 80 MB en cada retiro seria caro).
  IF (NEW.id_version, NEW.numero, NEW.origen, NEW.huella_sha256, NEW.tamano_bytes,
      NEW.id_creador, NEW.id_publicador, NEW.publicada_en)
     IS DISTINCT FROM
     (OLD.id_version, OLD.numero, OLD.origen, OLD.huella_sha256, OLD.tamano_bytes,
      OLD.id_creador, OLD.id_publicador, OLD.publicada_en) THEN
    RAISE EXCEPTION 'Una version publicada o retirada solo puede cambiar de estado.'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'tg_version_recorrido_inmutable';
  END IF;
  RETURN NEW;
END
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: alembic_version; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.alembic_version (
    version_num character varying(32) NOT NULL
);


--
-- Name: avatar; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.avatar (
    id_avatar uuid NOT NULL,
    apodo text NOT NULL,
    icono text NOT NULL,
    codigo_sha256 character(64) NOT NULL,
    respaldo jsonb,
    version_contenido integer,
    creado_en timestamp with time zone DEFAULT now() NOT NULL,
    actualizado_en timestamp with time zone,
    version_respaldo integer DEFAULT 0 NOT NULL,
    CONSTRAINT ck_avatar_apodo CHECK (((char_length(apodo) >= 3) AND (char_length(apodo) <= 40))),
    CONSTRAINT ck_avatar_codigo_hex CHECK ((codigo_sha256 ~ '^[0-9a-f]{64}$'::text)),
    CONSTRAINT ck_avatar_icono CHECK ((icono = ANY (ARRAY['huala'::text, 'garza'::text, 'martin_pescador'::text, 'perdiz'::text, 'turca'::text, 'yeco'::text]))),
    CONSTRAINT ck_avatar_respaldo_completo CHECK ((((respaldo IS NULL) AND (version_contenido IS NULL) AND (actualizado_en IS NULL)) OR ((respaldo IS NOT NULL) AND (version_contenido IS NOT NULL) AND (actualizado_en IS NOT NULL)))),
    CONSTRAINT ck_avatar_respaldo_objeto CHECK (((respaldo IS NULL) OR (jsonb_typeof(respaldo) = 'object'::text))),
    CONSTRAINT ck_avatar_version CHECK (((version_contenido IS NULL) OR (version_contenido >= 1))),
    CONSTRAINT ck_avatar_version_respaldo CHECK ((((respaldo IS NULL) AND (version_respaldo = 0)) OR ((respaldo IS NOT NULL) AND (version_respaldo >= 1))))
);


--
-- Name: configuracion_centro; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.configuracion_centro (
    id_config integer NOT NULL,
    pin_reinicio_hash character(64) NOT NULL,
    pin_sal character(32) NOT NULL,
    actualizado_por integer NOT NULL,
    actualizado_en timestamp with time zone NOT NULL,
    CONSTRAINT ck_configuracion_centro_hash_hex CHECK ((pin_reinicio_hash ~ '^[0-9a-f]{64}$'::text)),
    CONSTRAINT ck_configuracion_centro_sal_hex CHECK ((pin_sal ~ '^[0-9a-f]{32}$'::text))
);


--
-- Name: configuracion_centro_id_config_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.configuracion_centro ALTER COLUMN id_config ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.configuracion_centro_id_config_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: desafio; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.desafio (
    id_desafio integer NOT NULL,
    id_estacion integer NOT NULL,
    enunciado character varying(300) NOT NULL,
    retroalimentacion text NOT NULL
);


--
-- Name: desafio_id_desafio_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.desafio ALTER COLUMN id_desafio ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.desafio_id_desafio_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: especie; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.especie (
    id_especie integer NOT NULL,
    id_version integer NOT NULL,
    nombre_comun character varying(80) NOT NULL,
    nombre_cientifico character varying(120) NOT NULL,
    grupo character varying(5) NOT NULL,
    estado_conservacion character varying(40),
    descripcion text NOT NULL,
    lugar_observacion character varying(200),
    imagen_ruta character varying(200),
    licencia_imagen character varying(200),
    codigo character varying(12) NOT NULL,
    imagen_sha256 character(64),
    origen_imagen character varying(200),
    texto_alternativo character varying(200),
    CONSTRAINT ck_especie_grupo CHECK (((grupo)::text = ANY ((ARRAY['flora'::character varying, 'fauna'::character varying])::text[]))),
    CONSTRAINT ck_especie_imagen_metadatos CHECK ((((imagen_sha256 IS NULL) AND (imagen_ruta IS NULL) AND (licencia_imagen IS NULL) AND (origen_imagen IS NULL) AND (texto_alternativo IS NULL)) OR ((imagen_sha256 IS NOT NULL) AND (licencia_imagen IS NOT NULL) AND (origen_imagen IS NOT NULL) AND (texto_alternativo IS NOT NULL) AND (btrim((licencia_imagen)::text) <> ''::text) AND (btrim((origen_imagen)::text) <> ''::text) AND (btrim((texto_alternativo)::text) <> ''::text)))),
    CONSTRAINT ck_especie_licencia CHECK (((imagen_ruta IS NULL) OR (licencia_imagen IS NOT NULL)))
);


--
-- Name: especie_id_especie_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.especie ALTER COLUMN id_especie ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.especie_id_especie_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: estacion; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.estacion (
    id_estacion integer NOT NULL,
    id_version integer NOT NULL,
    codigo character varying(12) NOT NULL,
    nombre character varying(80) NOT NULL,
    tema character varying(80) NOT NULL,
    orden smallint NOT NULL,
    pos_x numeric(5,2) NOT NULL,
    pos_y numeric(5,2) NOT NULL,
    autoguiada boolean NOT NULL,
    texto text NOT NULL,
    fuente character varying(300) NOT NULL,
    imagen_ruta character varying(200),
    licencia_imagen character varying(200),
    imagen_sha256 character(64),
    origen_imagen character varying(200),
    texto_alternativo character varying(200),
    CONSTRAINT ck_estacion_imagen_metadatos CHECK ((((imagen_sha256 IS NULL) AND (imagen_ruta IS NULL) AND (licencia_imagen IS NULL) AND (origen_imagen IS NULL) AND (texto_alternativo IS NULL)) OR ((imagen_sha256 IS NOT NULL) AND (licencia_imagen IS NOT NULL) AND (origen_imagen IS NOT NULL) AND (texto_alternativo IS NOT NULL) AND (btrim((licencia_imagen)::text) <> ''::text) AND (btrim((origen_imagen)::text) <> ''::text) AND (btrim((texto_alternativo)::text) <> ''::text)))),
    CONSTRAINT ck_estacion_licencia CHECK (((imagen_ruta IS NULL) OR (licencia_imagen IS NOT NULL))),
    CONSTRAINT ck_estacion_orden CHECK ((orden > 0)),
    CONSTRAINT ck_estacion_posicion CHECK ((((pos_x >= (0)::numeric) AND (pos_x <= (100)::numeric)) AND ((pos_y >= (0)::numeric) AND (pos_y <= (100)::numeric))))
);


--
-- Name: estacion_especie; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.estacion_especie (
    id_estacion integer NOT NULL,
    id_especie integer NOT NULL
);


--
-- Name: estacion_id_estacion_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.estacion ALTER COLUMN id_estacion ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.estacion_id_estacion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: evento_sincronizacion; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.evento_sincronizacion (
    uuid_evento uuid NOT NULL,
    uuid_sesion uuid NOT NULL,
    tipo character varying(30) NOT NULL,
    carga jsonb NOT NULL,
    ocurrido_en timestamp with time zone NOT NULL,
    recibido_en timestamp with time zone DEFAULT now() NOT NULL,
    estado character varying(10) NOT NULL,
    motivo_rechazo character varying(200),
    CONSTRAINT ck_evento_sincronizacion_estado CHECK (((estado)::text = ANY ((ARRAY['aceptado'::character varying, 'rechazado'::character varying])::text[]))),
    CONSTRAINT ck_evento_sincronizacion_motivo CHECK (((((estado)::text = 'aceptado'::text) AND (motivo_rechazo IS NULL)) OR (((estado)::text = 'rechazado'::text) AND (motivo_rechazo IS NOT NULL)))),
    CONSTRAINT ck_evento_sincronizacion_tipo CHECK (((tipo)::text = ANY ((ARRAY['visita_estacion'::character varying, 'respuesta_desafio'::character varying, 'insignia_obtenida'::character varying, 'cierre_sesion'::character varying])::text[])))
);


--
-- Name: imagen_contenido; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.imagen_contenido (
    sha256 character(64) NOT NULL,
    datos bytea NOT NULL,
    tipo_mime character varying(20) NOT NULL,
    tamano_bytes integer NOT NULL,
    creada_en timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_imagen_contenido_datos CHECK (((octet_length(datos) = tamano_bytes) AND ((sha256)::text = encode(sha256(datos), 'hex'::text)))),
    CONSTRAINT ck_imagen_contenido_sha256_hex CHECK ((sha256 ~ '^[0-9a-f]{64}$'::text)),
    CONSTRAINT ck_imagen_contenido_tamano CHECK (((tamano_bytes > 0) AND (tamano_bytes <= 307200))),
    CONSTRAINT ck_imagen_contenido_tipo_mime CHECK (((tipo_mime)::text = ANY ((ARRAY['image/jpeg'::character varying, 'image/webp'::character varying, 'image/png'::character varying])::text[])))
);


--
-- Name: insignia; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.insignia (
    id_insignia integer NOT NULL,
    id_version integer NOT NULL,
    codigo character varying(12) NOT NULL,
    nombre character varying(80) NOT NULL,
    descripcion character varying(200) NOT NULL,
    tipo_regla character varying(30) NOT NULL,
    umbral smallint NOT NULL,
    CONSTRAINT ck_insignia_tipo_regla CHECK (((tipo_regla)::text = ANY ((ARRAY['estaciones_visitadas'::character varying, 'recorrido_completo'::character varying, 'especies_descubiertas'::character varying, 'desafios_respondidos'::character varying, 'rondas_superadas'::character varying, 'plumas_obtenidas'::character varying, 'vuelo_perfecto'::character varying, 'racha_maxima'::character varying, 'gran_travesia'::character varying])::text[]))),
    CONSTRAINT ck_insignia_umbral CHECK ((umbral > 0))
);


--
-- Name: insignia_id_insignia_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.insignia ALTER COLUMN id_insignia ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.insignia_id_insignia_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: insignia_obtenida; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.insignia_obtenida (
    uuid_evento uuid NOT NULL,
    uuid_sesion uuid NOT NULL,
    id_insignia integer NOT NULL
);


--
-- Name: observacion_revision; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.observacion_revision (
    id_observacion integer NOT NULL,
    id_version integer NOT NULL,
    id_autor integer NOT NULL,
    texto character varying(2000) NOT NULL,
    creada_en timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_observacion_revision_texto CHECK ((btrim((texto)::text) <> ''::text))
);


--
-- Name: observacion_revision_id_observacion_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.observacion_revision ALTER COLUMN id_observacion ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.observacion_revision_id_observacion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: opcion; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.opcion (
    id_opcion integer NOT NULL,
    id_desafio integer NOT NULL,
    orden smallint NOT NULL,
    texto character varying(200) NOT NULL,
    es_correcta boolean NOT NULL,
    CONSTRAINT ck_opcion_orden CHECK ((orden > 0))
);


--
-- Name: opcion_id_opcion_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.opcion ALTER COLUMN id_opcion ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.opcion_id_opcion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: registro_auditoria; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.registro_auditoria (
    id_registro bigint NOT NULL,
    id_usuario integer,
    accion character varying NOT NULL,
    entidad character varying NOT NULL,
    id_entidad character varying NOT NULL,
    ocurrido_en timestamp with time zone NOT NULL,
    resultado character varying(10) DEFAULT 'exito'::character varying NOT NULL,
    CONSTRAINT ck_registro_auditoria_accion CHECK (((accion)::text = ANY ((ARRAY['crear'::character varying, 'editar'::character varying, 'eliminar'::character varying, 'publicar'::character varying, 'retirar'::character varying, 'exportar'::character varying, 'acceder'::character varying, 'desactivar'::character varying, 'reactivar'::character varying, 'desbloquear'::character varying, 'asignar_rol'::character varying, 'quitar_rol'::character varying, 'restablecer_contrasena'::character varying, 'cambiar_contrasena'::character varying, 'cambiar_pin'::character varying, 'devolver'::character varying, 'consultar'::character varying])::text[]))),
    CONSTRAINT ck_registro_auditoria_resultado CHECK (((resultado)::text = ANY ((ARRAY['exito'::character varying, 'fallo'::character varying, 'bloqueado'::character varying, 'rechazado'::character varying])::text[])))
);


--
-- Name: registro_auditoria_id_registro_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.registro_auditoria ALTER COLUMN id_registro ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.registro_auditoria_id_registro_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: respuesta_desafio; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.respuesta_desafio (
    uuid_evento uuid NOT NULL,
    uuid_sesion uuid NOT NULL,
    id_desafio integer NOT NULL,
    id_opcion integer NOT NULL,
    es_correcta boolean NOT NULL,
    es_primer_intento boolean NOT NULL
);


--
-- Name: sesion_visita; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sesion_visita (
    uuid_sesion uuid NOT NULL,
    id_version integer NOT NULL,
    token_hash character(64) NOT NULL,
    plataforma character varying(10) NOT NULL,
    version_app character varying(20) NOT NULL,
    version_aviso character varying(10) NOT NULL,
    creada_en timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_sesion_visita_plataforma CHECK (((plataforma)::text = ANY ((ARRAY['android'::character varying, 'ios'::character varying])::text[])))
);


--
-- Name: usuario_admin; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuario_admin (
    id_usuario integer NOT NULL,
    correo character varying(120) NOT NULL,
    hash_contrasena character varying(200) NOT NULL,
    activo boolean NOT NULL,
    intentos_fallidos smallint,
    bloqueado_hasta timestamp with time zone,
    debe_cambiar_contrasena boolean DEFAULT false NOT NULL,
    CONSTRAINT ck_usuario_admin_correo_normalizado CHECK (((correo)::text = lower(btrim((correo)::text))))
);


--
-- Name: usuario_admin_id_usuario_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.usuario_admin ALTER COLUMN id_usuario ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.usuario_admin_id_usuario_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: usuario_rol; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuario_rol (
    id_usuario integer NOT NULL,
    rol character varying(15) NOT NULL,
    asignado_por integer NOT NULL,
    asignado_en timestamp with time zone NOT NULL,
    CONSTRAINT ck_usuario_rol_rol CHECK (((rol)::text = ANY ((ARRAY['administrador'::character varying, 'editor'::character varying, 'publicador'::character varying, 'encargado'::character varying])::text[])))
);


--
-- Name: version_recorrido; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.version_recorrido (
    id_version integer NOT NULL,
    numero integer NOT NULL,
    estado character varying(10) NOT NULL,
    huella_sha256 character(64),
    origen character varying(7) NOT NULL,
    id_creador integer,
    id_publicador integer,
    publicada_en timestamp with time zone,
    paquete bytea,
    tamano_bytes integer,
    CONSTRAINT ck_version_recorrido_creador_panel CHECK ((((origen)::text = 'archivo'::text) OR (id_creador IS NOT NULL))),
    CONSTRAINT ck_version_recorrido_estado CHECK (((estado)::text = ANY ((ARRAY['borrador'::character varying, 'publicada'::character varying, 'retirada'::character varying])::text[]))),
    CONSTRAINT ck_version_recorrido_origen CHECK (((origen)::text = ANY ((ARRAY['panel'::character varying, 'archivo'::character varying])::text[]))),
    CONSTRAINT ck_version_recorrido_paquete CHECK ((((paquete IS NULL) AND (tamano_bytes IS NULL)) OR ((paquete IS NOT NULL) AND (tamano_bytes IS NOT NULL) AND (huella_sha256 IS NOT NULL) AND (tamano_bytes = octet_length(paquete)) AND ((huella_sha256)::text = encode(sha256(paquete), 'hex'::text))))),
    CONSTRAINT ck_version_recorrido_paquete_publicada CHECK ((((estado)::text = 'borrador'::text) OR ((paquete IS NOT NULL) AND (huella_sha256 IS NOT NULL) AND (tamano_bytes IS NOT NULL)))),
    CONSTRAINT ck_version_recorrido_publicador_panel CHECK ((((origen)::text = 'archivo'::text) OR ((estado)::text = 'borrador'::text) OR (id_publicador IS NOT NULL))),
    CONSTRAINT ck_version_recorrido_separacion_funciones CHECK ((((origen)::text = 'archivo'::text) OR (id_publicador IS NULL) OR (id_publicador <> id_creador)))
);


--
-- Name: version_recorrido_id_version_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.version_recorrido ALTER COLUMN id_version ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.version_recorrido_id_version_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: visita_estacion; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.visita_estacion (
    uuid_evento uuid NOT NULL,
    uuid_sesion uuid NOT NULL,
    id_estacion integer NOT NULL,
    metodo character varying(6) NOT NULL,
    CONSTRAINT ck_visita_estacion_metodo CHECK (((metodo)::text = ANY ((ARRAY['qr'::character varying, 'manual'::character varying])::text[])))
);


--
-- Name: alembic_version alembic_version_pkc; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alembic_version
    ADD CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num);


--
-- Name: avatar pk_avatar; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.avatar
    ADD CONSTRAINT pk_avatar PRIMARY KEY (id_avatar);


--
-- Name: configuracion_centro pk_configuracion_centro; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.configuracion_centro
    ADD CONSTRAINT pk_configuracion_centro PRIMARY KEY (id_config);


--
-- Name: desafio pk_desafio; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.desafio
    ADD CONSTRAINT pk_desafio PRIMARY KEY (id_desafio);


--
-- Name: especie pk_especie; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.especie
    ADD CONSTRAINT pk_especie PRIMARY KEY (id_especie);


--
-- Name: estacion pk_estacion; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estacion
    ADD CONSTRAINT pk_estacion PRIMARY KEY (id_estacion);


--
-- Name: estacion_especie pk_estacion_especie; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estacion_especie
    ADD CONSTRAINT pk_estacion_especie PRIMARY KEY (id_estacion, id_especie);


--
-- Name: evento_sincronizacion pk_evento_sincronizacion; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evento_sincronizacion
    ADD CONSTRAINT pk_evento_sincronizacion PRIMARY KEY (uuid_evento);


--
-- Name: imagen_contenido pk_imagen_contenido; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.imagen_contenido
    ADD CONSTRAINT pk_imagen_contenido PRIMARY KEY (sha256);


--
-- Name: insignia pk_insignia; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.insignia
    ADD CONSTRAINT pk_insignia PRIMARY KEY (id_insignia);


--
-- Name: insignia_obtenida pk_insignia_obtenida; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.insignia_obtenida
    ADD CONSTRAINT pk_insignia_obtenida PRIMARY KEY (uuid_evento);


--
-- Name: observacion_revision pk_observacion_revision; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.observacion_revision
    ADD CONSTRAINT pk_observacion_revision PRIMARY KEY (id_observacion);


--
-- Name: opcion pk_opcion; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opcion
    ADD CONSTRAINT pk_opcion PRIMARY KEY (id_opcion);


--
-- Name: registro_auditoria pk_registro_auditoria; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registro_auditoria
    ADD CONSTRAINT pk_registro_auditoria PRIMARY KEY (id_registro);


--
-- Name: respuesta_desafio pk_respuesta_desafio; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.respuesta_desafio
    ADD CONSTRAINT pk_respuesta_desafio PRIMARY KEY (uuid_evento);


--
-- Name: sesion_visita pk_sesion_visita; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sesion_visita
    ADD CONSTRAINT pk_sesion_visita PRIMARY KEY (uuid_sesion);


--
-- Name: usuario_admin pk_usuario_admin; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_admin
    ADD CONSTRAINT pk_usuario_admin PRIMARY KEY (id_usuario);


--
-- Name: usuario_rol pk_usuario_rol; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_rol
    ADD CONSTRAINT pk_usuario_rol PRIMARY KEY (id_usuario, rol);


--
-- Name: version_recorrido pk_version_recorrido; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.version_recorrido
    ADD CONSTRAINT pk_version_recorrido PRIMARY KEY (id_version);


--
-- Name: visita_estacion pk_visita_estacion; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visita_estacion
    ADD CONSTRAINT pk_visita_estacion PRIMARY KEY (uuid_evento);


--
-- Name: avatar uq_avatar_codigo_sha256; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.avatar
    ADD CONSTRAINT uq_avatar_codigo_sha256 UNIQUE (codigo_sha256);


--
-- Name: desafio uq_desafio_id_estacion; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.desafio
    ADD CONSTRAINT uq_desafio_id_estacion UNIQUE (id_estacion);


--
-- Name: especie uq_especie_id_version_codigo; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.especie
    ADD CONSTRAINT uq_especie_id_version_codigo UNIQUE (id_version, codigo);


--
-- Name: estacion uq_estacion_id_version_codigo; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estacion
    ADD CONSTRAINT uq_estacion_id_version_codigo UNIQUE (id_version, codigo);


--
-- Name: estacion uq_estacion_id_version_orden; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estacion
    ADD CONSTRAINT uq_estacion_id_version_orden UNIQUE (id_version, orden);


--
-- Name: insignia uq_insignia_id_version_codigo; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.insignia
    ADD CONSTRAINT uq_insignia_id_version_codigo UNIQUE (id_version, codigo);


--
-- Name: insignia_obtenida uq_insignia_sesion; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.insignia_obtenida
    ADD CONSTRAINT uq_insignia_sesion UNIQUE (uuid_sesion, id_insignia);


--
-- Name: opcion uq_opcion_id_desafio_orden; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opcion
    ADD CONSTRAINT uq_opcion_id_desafio_orden UNIQUE (id_desafio, orden);


--
-- Name: sesion_visita uq_sesion_visita_token_hash; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sesion_visita
    ADD CONSTRAINT uq_sesion_visita_token_hash UNIQUE (token_hash);


--
-- Name: usuario_admin uq_usuario_admin_correo; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_admin
    ADD CONSTRAINT uq_usuario_admin_correo UNIQUE (correo);


--
-- Name: version_recorrido uq_version_recorrido_numero; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.version_recorrido
    ADD CONSTRAINT uq_version_recorrido_numero UNIQUE (numero);


--
-- Name: visita_estacion uq_visita_sesion_estacion; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visita_estacion
    ADD CONSTRAINT uq_visita_sesion_estacion UNIQUE (uuid_sesion, id_estacion);


--
-- Name: ix_especie_id_version; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_especie_id_version ON public.especie USING btree (id_version);


--
-- Name: ix_especie_imagen_sha256; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_especie_imagen_sha256 ON public.especie USING btree (imagen_sha256);


--
-- Name: ix_estacion_imagen_sha256; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_estacion_imagen_sha256 ON public.estacion USING btree (imagen_sha256);


--
-- Name: ix_evento_sincronizacion_uuid_sesion; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_evento_sincronizacion_uuid_sesion ON public.evento_sincronizacion USING btree (uuid_sesion);


--
-- Name: ix_observacion_revision_id_version; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_observacion_revision_id_version ON public.observacion_revision USING btree (id_version);


--
-- Name: ix_registro_auditoria_ocurrido_en; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_registro_auditoria_ocurrido_en ON public.registro_auditoria USING btree (ocurrido_en);


--
-- Name: ix_sesion_visita_creada_en; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_sesion_visita_creada_en ON public.sesion_visita USING btree (creada_en);


--
-- Name: uq_configuracion_centro_unica; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_configuracion_centro_unica ON public.configuracion_centro USING btree ((true));


--
-- Name: uq_opcion_correcta; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_opcion_correcta ON public.opcion USING btree (id_desafio) WHERE es_correcta;


--
-- Name: uq_primer_intento; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_primer_intento ON public.respuesta_desafio USING btree (uuid_sesion, id_desafio) WHERE es_primer_intento;


--
-- Name: uq_version_recorrido_borrador; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_version_recorrido_borrador ON public.version_recorrido USING btree (estado) WHERE ((estado)::text = 'borrador'::text);


--
-- Name: uq_version_recorrido_publicada; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_version_recorrido_publicada ON public.version_recorrido USING btree (estado) WHERE ((estado)::text = 'publicada'::text);


--
-- Name: desafio tg_desafio_solo_en_borrador; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tg_desafio_solo_en_borrador BEFORE INSERT OR DELETE OR UPDATE ON public.desafio FOR EACH ROW EXECUTE FUNCTION public.tg_contenido_solo_en_borrador();


--
-- Name: especie tg_especie_solo_en_borrador; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tg_especie_solo_en_borrador BEFORE INSERT OR DELETE OR UPDATE ON public.especie FOR EACH ROW EXECUTE FUNCTION public.tg_contenido_solo_en_borrador();


--
-- Name: estacion_especie tg_estacion_especie_solo_en_borrador; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tg_estacion_especie_solo_en_borrador BEFORE INSERT OR DELETE OR UPDATE ON public.estacion_especie FOR EACH ROW EXECUTE FUNCTION public.tg_contenido_solo_en_borrador();


--
-- Name: estacion tg_estacion_solo_en_borrador; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tg_estacion_solo_en_borrador BEFORE INSERT OR DELETE OR UPDATE ON public.estacion FOR EACH ROW EXECUTE FUNCTION public.tg_contenido_solo_en_borrador();


--
-- Name: imagen_contenido tg_imagen_contenido_inmutable; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tg_imagen_contenido_inmutable BEFORE UPDATE ON public.imagen_contenido FOR EACH ROW EXECUTE FUNCTION public.tg_imagen_contenido_inmutable();


--
-- Name: insignia tg_insignia_solo_en_borrador; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tg_insignia_solo_en_borrador BEFORE INSERT OR DELETE OR UPDATE ON public.insignia FOR EACH ROW EXECUTE FUNCTION public.tg_contenido_solo_en_borrador();


--
-- Name: observacion_revision tg_observacion_revision_solo_en_borrador; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tg_observacion_revision_solo_en_borrador BEFORE INSERT OR DELETE OR UPDATE ON public.observacion_revision FOR EACH ROW EXECUTE FUNCTION public.tg_contenido_solo_en_borrador();


--
-- Name: opcion tg_opcion_solo_en_borrador; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tg_opcion_solo_en_borrador BEFORE INSERT OR DELETE OR UPDATE ON public.opcion FOR EACH ROW EXECUTE FUNCTION public.tg_contenido_solo_en_borrador();


--
-- Name: version_recorrido tg_version_recorrido_inmutable; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tg_version_recorrido_inmutable BEFORE DELETE OR UPDATE ON public.version_recorrido FOR EACH ROW EXECUTE FUNCTION public.tg_version_recorrido_inmutable();


--
-- Name: configuracion_centro fk_configuracion_centro_actualizado_por_usuario_admin; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.configuracion_centro
    ADD CONSTRAINT fk_configuracion_centro_actualizado_por_usuario_admin FOREIGN KEY (actualizado_por) REFERENCES public.usuario_admin(id_usuario);


--
-- Name: desafio fk_desafio_id_estacion_estacion; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.desafio
    ADD CONSTRAINT fk_desafio_id_estacion_estacion FOREIGN KEY (id_estacion) REFERENCES public.estacion(id_estacion);


--
-- Name: especie fk_especie_id_version_version_recorrido; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.especie
    ADD CONSTRAINT fk_especie_id_version_version_recorrido FOREIGN KEY (id_version) REFERENCES public.version_recorrido(id_version);


--
-- Name: especie fk_especie_imagen_sha256_imagen_contenido; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.especie
    ADD CONSTRAINT fk_especie_imagen_sha256_imagen_contenido FOREIGN KEY (imagen_sha256) REFERENCES public.imagen_contenido(sha256);


--
-- Name: estacion_especie fk_estacion_especie_id_especie_especie; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estacion_especie
    ADD CONSTRAINT fk_estacion_especie_id_especie_especie FOREIGN KEY (id_especie) REFERENCES public.especie(id_especie);


--
-- Name: estacion_especie fk_estacion_especie_id_estacion_estacion; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estacion_especie
    ADD CONSTRAINT fk_estacion_especie_id_estacion_estacion FOREIGN KEY (id_estacion) REFERENCES public.estacion(id_estacion);


--
-- Name: estacion fk_estacion_id_version_version_recorrido; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estacion
    ADD CONSTRAINT fk_estacion_id_version_version_recorrido FOREIGN KEY (id_version) REFERENCES public.version_recorrido(id_version);


--
-- Name: estacion fk_estacion_imagen_sha256_imagen_contenido; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estacion
    ADD CONSTRAINT fk_estacion_imagen_sha256_imagen_contenido FOREIGN KEY (imagen_sha256) REFERENCES public.imagen_contenido(sha256);


--
-- Name: evento_sincronizacion fk_evento_sincronizacion_uuid_sesion_sesion_visita; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evento_sincronizacion
    ADD CONSTRAINT fk_evento_sincronizacion_uuid_sesion_sesion_visita FOREIGN KEY (uuid_sesion) REFERENCES public.sesion_visita(uuid_sesion) ON DELETE CASCADE;


--
-- Name: insignia fk_insignia_id_version_version_recorrido; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.insignia
    ADD CONSTRAINT fk_insignia_id_version_version_recorrido FOREIGN KEY (id_version) REFERENCES public.version_recorrido(id_version);


--
-- Name: insignia_obtenida fk_insignia_obtenida_id_insignia_insignia; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.insignia_obtenida
    ADD CONSTRAINT fk_insignia_obtenida_id_insignia_insignia FOREIGN KEY (id_insignia) REFERENCES public.insignia(id_insignia);


--
-- Name: insignia_obtenida fk_insignia_obtenida_uuid_evento_evento_sincronizacion; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.insignia_obtenida
    ADD CONSTRAINT fk_insignia_obtenida_uuid_evento_evento_sincronizacion FOREIGN KEY (uuid_evento) REFERENCES public.evento_sincronizacion(uuid_evento) ON DELETE CASCADE;


--
-- Name: insignia_obtenida fk_insignia_obtenida_uuid_sesion_sesion_visita; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.insignia_obtenida
    ADD CONSTRAINT fk_insignia_obtenida_uuid_sesion_sesion_visita FOREIGN KEY (uuid_sesion) REFERENCES public.sesion_visita(uuid_sesion) ON DELETE CASCADE;


--
-- Name: observacion_revision fk_observacion_revision_id_autor_usuario_admin; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.observacion_revision
    ADD CONSTRAINT fk_observacion_revision_id_autor_usuario_admin FOREIGN KEY (id_autor) REFERENCES public.usuario_admin(id_usuario);


--
-- Name: observacion_revision fk_observacion_revision_id_version_version_recorrido; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.observacion_revision
    ADD CONSTRAINT fk_observacion_revision_id_version_version_recorrido FOREIGN KEY (id_version) REFERENCES public.version_recorrido(id_version) ON DELETE CASCADE;


--
-- Name: opcion fk_opcion_id_desafio_desafio; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opcion
    ADD CONSTRAINT fk_opcion_id_desafio_desafio FOREIGN KEY (id_desafio) REFERENCES public.desafio(id_desafio);


--
-- Name: registro_auditoria fk_registro_auditoria_id_usuario_usuario_admin; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registro_auditoria
    ADD CONSTRAINT fk_registro_auditoria_id_usuario_usuario_admin FOREIGN KEY (id_usuario) REFERENCES public.usuario_admin(id_usuario);


--
-- Name: respuesta_desafio fk_respuesta_desafio_id_desafio_desafio; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.respuesta_desafio
    ADD CONSTRAINT fk_respuesta_desafio_id_desafio_desafio FOREIGN KEY (id_desafio) REFERENCES public.desafio(id_desafio);


--
-- Name: respuesta_desafio fk_respuesta_desafio_id_opcion_opcion; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.respuesta_desafio
    ADD CONSTRAINT fk_respuesta_desafio_id_opcion_opcion FOREIGN KEY (id_opcion) REFERENCES public.opcion(id_opcion);


--
-- Name: respuesta_desafio fk_respuesta_desafio_uuid_evento_evento_sincronizacion; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.respuesta_desafio
    ADD CONSTRAINT fk_respuesta_desafio_uuid_evento_evento_sincronizacion FOREIGN KEY (uuid_evento) REFERENCES public.evento_sincronizacion(uuid_evento) ON DELETE CASCADE;


--
-- Name: respuesta_desafio fk_respuesta_desafio_uuid_sesion_sesion_visita; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.respuesta_desafio
    ADD CONSTRAINT fk_respuesta_desafio_uuid_sesion_sesion_visita FOREIGN KEY (uuid_sesion) REFERENCES public.sesion_visita(uuid_sesion) ON DELETE CASCADE;


--
-- Name: sesion_visita fk_sesion_visita_id_version_version_recorrido; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sesion_visita
    ADD CONSTRAINT fk_sesion_visita_id_version_version_recorrido FOREIGN KEY (id_version) REFERENCES public.version_recorrido(id_version);


--
-- Name: usuario_rol fk_usuario_rol_asignado_por_usuario_admin; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_rol
    ADD CONSTRAINT fk_usuario_rol_asignado_por_usuario_admin FOREIGN KEY (asignado_por) REFERENCES public.usuario_admin(id_usuario);


--
-- Name: usuario_rol fk_usuario_rol_id_usuario_usuario_admin; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_rol
    ADD CONSTRAINT fk_usuario_rol_id_usuario_usuario_admin FOREIGN KEY (id_usuario) REFERENCES public.usuario_admin(id_usuario);


--
-- Name: version_recorrido fk_version_recorrido_id_creador_usuario_admin; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.version_recorrido
    ADD CONSTRAINT fk_version_recorrido_id_creador_usuario_admin FOREIGN KEY (id_creador) REFERENCES public.usuario_admin(id_usuario);


--
-- Name: version_recorrido fk_version_recorrido_id_publicador_usuario_admin; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.version_recorrido
    ADD CONSTRAINT fk_version_recorrido_id_publicador_usuario_admin FOREIGN KEY (id_publicador) REFERENCES public.usuario_admin(id_usuario);


--
-- Name: visita_estacion fk_visita_estacion_id_estacion_estacion; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visita_estacion
    ADD CONSTRAINT fk_visita_estacion_id_estacion_estacion FOREIGN KEY (id_estacion) REFERENCES public.estacion(id_estacion);


--
-- Name: visita_estacion fk_visita_estacion_uuid_evento_evento_sincronizacion; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visita_estacion
    ADD CONSTRAINT fk_visita_estacion_uuid_evento_evento_sincronizacion FOREIGN KEY (uuid_evento) REFERENCES public.evento_sincronizacion(uuid_evento) ON DELETE CASCADE;


--
-- Name: visita_estacion fk_visita_estacion_uuid_sesion_sesion_visita; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visita_estacion
    ADD CONSTRAINT fk_visita_estacion_uuid_sesion_sesion_visita FOREIGN KEY (uuid_sesion) REFERENCES public.sesion_visita(uuid_sesion) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict 411lcLxeJdCKucIt2usa7Zl0K5Ze0xboMPCzH4dXHRdfI1vin3aRQr456eAIJXC


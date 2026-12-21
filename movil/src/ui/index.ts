export { Pantalla } from './Pantalla';
export type { PropsPantalla } from './Pantalla';
export { Boton } from './Boton';
export type { PropsBoton, VarianteBoton } from './Boton';
export { Titulo } from './Titulo';
export type { PropsTitulo, TamanoDisplay } from './Titulo';
export { Texto } from './Texto';
export type { PropsTexto, VarianteTexto, TonoTexto } from './Texto';
export { Tarjeta } from './Tarjeta';
export type { PropsTarjeta } from './Tarjeta';
export { Cargando } from './Cargando';
export type { PropsCargando } from './Cargando';
export { MensajeError } from './MensajeError';
export type { PropsMensajeError } from './MensajeError';
export { Hexagono } from './Hexagono';
export type { PropsHexagono, TamanoHexagono } from './Hexagono';
export { BotonHex } from './BotonHex';
export type { PropsBotonHex } from './BotonHex';
export { BarraPestanas, PESTANAS } from './BarraPestanas';
export type { PropsBarraPestanas } from './BarraPestanas';
export { Ilustracion } from './Ilustracion';
export type { PropsIlustracion, VarianteIlustracion } from './Ilustracion';
export { BandaElastica } from './BandaElastica';
export type { PropsBandaElastica, MedidaBanda } from './BandaElastica';
export { FondoPaisaje, FONDO_TELEFONO, FONDO_TABLETA } from './FondoPaisaje';
export type { PropsFondoPaisaje } from './FondoPaisaje';
export { MascotaAsomada, IMAGEN_MASCOTA } from './MascotaAsomada';
export type { PropsMascotaAsomada } from './MascotaAsomada';
export { EncabezadoIlustrado } from './EncabezadoIlustrado';
export type {
  PropsEncabezadoIlustrado,
  AccionEncabezado,
  FotoEncabezadoVista,
} from './EncabezadoIlustrado';
export { FichaDato } from './FichaDato';
export type { PropsFichaDato } from './FichaDato';
export { ChipEstado } from './ChipEstado';
export type { PropsChipEstado, EstadoEstacion, EstadoChip } from './ChipEstado';
export { SelloMapa } from './SelloMapa';
export type { PropsSelloMapa } from './SelloMapa';
export { PlanoRecorrido } from './PlanoRecorrido';
export { MapaInteractivo, etiquetaPunto, NIVELES_ZOOM } from './MapaInteractivo';
export type { PropsMapaInteractivo } from './MapaInteractivo';
export { HojaInformacion } from './HojaInformacion';
export type { PropsHojaInformacion } from './HojaInformacion';
export { GuiaDestino } from './GuiaDestino';
export type { PropsGuiaDestino } from './GuiaDestino';
export { SelectorVistaRecorrido, type VistaRecorrido } from './SelectorVistaRecorrido';
export type { PropsPlanoRecorrido, EstacionPlano } from './PlanoRecorrido';
export { LeyendaRecorrido } from './LeyendaRecorrido';
export type { PropsLeyendaRecorrido } from './LeyendaRecorrido';
export { FilaEstacion } from './FilaEstacion';
export type { PropsFilaEstacion } from './FilaEstacion';
export { AvisoEstacionPendiente, TITULO_AVISO_PENDIENTE } from './AvisoEstacionPendiente';
export type { PropsAvisoEstacionPendiente } from './AvisoEstacionPendiente';
export {
  TEXTO_ESTADO_MAPA,
  TEXTO_COMPLETADA,
  CHIP_ESTADO_MAPA,
  estadoEnMapa,
  etiquetaEstacion,
  pistaEstacion,
  fraccionPlano,
} from './estadoMapa';
export type { EstadoMapa } from './estadoMapa';
export { VistaEscaner, ESTADO_ESCANER } from './VistaEscaner';
export type { PropsVistaEscaner, EstadoEscaner, PermisoEscaner } from './VistaEscaner';
export { VistaIngresarCodigo } from './VistaIngresarCodigo';
export type { PropsVistaIngresarCodigo } from './VistaIngresarCodigo';
export { VistaEstacion, etiquetaNumeroEstacion, TEXTO_DESAFIO_RESPONDIDO } from './VistaEstacion';
export type {
  PropsVistaEstacion,
  EspecieEstacion,
  AvisoEstacion,
  DesafioEnEstacion,
} from './VistaEstacion';
export { BotonCircular } from './BotonCircular';
export type { PropsBotonCircular } from './BotonCircular';
export { AvisoLogros, TEXTO_SELLO_OBTENIDO, textoNuevaInsignia } from './AvisoLogros';
export type { PropsAvisoLogros, AvisoLogrosDatos } from './AvisoLogros';
export { OpcionDesafio, NOTA_OPCION, letraOpcion, etiquetaOpcion } from './OpcionDesafio';
export type { PropsOpcionDesafio, EstadoOpcion } from './OpcionDesafio';
export {
  VistaDesafio,
  tituloDesafio,
  TEXTO_PRACTICA,
  TEXTO_CORRECTO,
  TEXTO_INCORRECTO,
  TEXTO_INTENTAR_DE_NUEVO,
} from './VistaDesafio';
export type { PropsVistaDesafio, OpcionVista, ResultadoVista } from './VistaDesafio';
export { TarjetaPregunta } from './TarjetaPregunta';
export type { PropsTarjetaPregunta } from './TarjetaPregunta';
export {
  textoFuente,
  textoRespuestaCorrecta,
  anuncioRetroalimentacion,
} from './RetroalimentacionRespuesta';
export {
  HojaRetroalimentacion,
  TEXTO_CONTINUAR,
  PISTA_CONTINUAR,
  TEXTO_VER_EXPLICACION,
} from './HojaRetroalimentacion';
export type { PropsHojaRetroalimentacion, AccionHoja } from './HojaRetroalimentacion';
export { Notificacion, PISTA_NOTIFICACION, tiempoVisibleNotificacion } from './Notificacion';
export type { PropsNotificacion, DatosNotificacion, TipoNotificacion } from './Notificacion';
export { ProveedorNotificaciones, useNotificacion } from './ProveedorNotificaciones';
export type { PropsProveedorNotificaciones, ValorNotificaciones } from './ProveedorNotificaciones';
export { SelectorOpciones, etiquetaOpcionSelector, TEXTO_NO_DISPONIBLE } from './SelectorOpciones';
export type { PropsSelectorOpciones, OpcionSelector } from './SelectorOpciones';
export { EncabezadoQuiz, TITULO_QUIZ, ETIQUETA_SALIR_QUIZ } from './EncabezadoQuiz';
export type { PropsEncabezadoQuiz } from './EncabezadoQuiz';
export {
  TarjetaQuiz,
  TITULO_TARJETA_QUIZ,
  TEXTO_TARJETA_QUIZ,
  TEXTO_JUGAR_QUIZ,
} from './TarjetaQuiz';
export type { PropsTarjetaQuiz } from './TarjetaQuiz';
export {
  VistaConfigurarQuiz,
  textoDisponibles,
  textoFaltanPreguntas,
  TEXTO_INTRO_QUIZ,
  TEXTO_SOLO_PRACTICA,
  TEXTO_COMENZAR_QUIZ,
} from './VistaConfigurarQuiz';
export type { PropsVistaConfigurarQuiz } from './VistaConfigurarQuiz';
export {
  VistaPreguntaQuiz,
  textoNumeroPregunta,
  TEXTO_INSTRUCCION_QUIZ,
  TEXTO_SIGUIENTE_PREGUNTA,
  TEXTO_VER_RESULTADO,
} from './VistaPreguntaQuiz';
export type { PropsVistaPreguntaQuiz } from './VistaPreguntaQuiz';
export {
  VistaResultadoQuiz,
  mensajePuntaje,
  TEXTO_JUGAR_OTRA_VEZ,
  TEXTO_CAMBIAR_OPCIONES,
  TEXTO_VOLVER_PASAPORTE,
} from './VistaResultadoQuiz';
export type { PropsVistaResultadoQuiz } from './VistaResultadoQuiz';
export { Chip } from './Chip';
export type { PropsChip } from './Chip';
export { EstadoVacio } from './EstadoVacio';
export type { PropsEstadoVacio, AccionEstadoVacio } from './EstadoVacio';
export {
  TarjetaColeccion,
  etiquetaEspecie,
  textoVisitaEstacion,
  iconoGrupo,
  NOMBRE_GRUPO,
  TEXTO_POR_DESCUBRIR,
  PISTA_ABRE_FICHA,
} from './TarjetaColeccion';
export type { PropsTarjetaColeccion, EspecieVista, GrupoVista } from './TarjetaColeccion';
export { VistaColeccion, filtrarEspecies, useColumnasColeccion } from './VistaColeccion';
export type { PropsVistaColeccion, FiltroVista, ConteoVista } from './VistaColeccion';
export {
  VistaFichaEspecie,
  textoEstacionFicha,
  textoParaDescubrir,
  TEXTO_POR_VALIDAR,
  TITULO_NO_DESCUBIERTA,
} from './VistaFichaEspecie';
export type { PropsVistaFichaEspecie, FichaVista, EstacionFichaVista } from './VistaFichaEspecie';
export { BarraProgreso } from './BarraProgreso';
export type { PropsBarraProgreso } from './BarraProgreso';
export {
  SelloPasaporte,
  useEstampado,
  TEXTO_SELLO,
  colorSello,
  estadoMapaDeSello,
  etiquetaSello,
  pistaSello,
  tieneSello,
} from './SelloPasaporte';
export type { PropsSelloPasaporte, SelloVista, EstadoSelloVista } from './SelloPasaporte';
export {
  PanalSellos,
  anchoHexagonoPanal,
  disposicionPanal,
  COLUMNAS_PANAL,
  SEPARACION_PANAL,
} from './PanalSellos';
export type { PropsPanalSellos, DisposicionPanal } from './PanalSellos';
export {
  VistaPasaporte,
  textoPorcentaje,
  textoSellos,
  textoFaltan,
  useAnchoPanal,
} from './VistaPasaporte';
export type { PropsVistaPasaporte, AvanceVista } from './VistaPasaporte';
export {
  TarjetaInsignia,
  HexagonoInsignia,
  EstadoInsignia,
  aparienciaInsignia,
  familiaInsignia,
  ordenarInsignias,
  etiquetaInsignia,
  progresoAcotado,
  textoProgresoInsignia,
  TEXTO_OBTENIDA,
  TEXTO_POR_OBTENER,
  PISTA_INSIGNIA,
} from './TarjetaInsignia';
export type {
  PropsTarjetaInsignia,
  PropsHexagonoInsignia,
  FamiliaInsignia,
  PropsEstadoInsignia,
  InsigniaTarjetaVista,
} from './TarjetaInsignia';
export { ModalInsignia, fechaLarga, textoObtenidaEl } from './ModalInsignia';
export type { PropsModalInsignia } from './ModalInsignia';
export { SeccionInsignias, tituloInsignias } from './SeccionInsignias';
export type { PropsSeccionInsignias } from './SeccionInsignias';
export {
  SeccionEnvioDatos,
  aparienciaEnvio,
  textoUltimoEnvio,
  textoRechazados,
  TEXTO_ESTADO_ENVIO,
  TEXTO_ENVIAR_AHORA,
  TEXTO_SIN_ENVIOS,
  MOTIVO_BOTON_DESACTIVADO,
  MOTIVO_BOTON_ENVIANDO,
  textoDecisionEnvio,
} from './SeccionEnvioDatos';
export type {
  PropsSeccionEnvioDatos,
  EstadoEnvioVista,
  CausaErrorVista,
} from './SeccionEnvioDatos';
export {
  BloqueActualizacionContenido,
  textoVersionInstalada,
  textoResultadoActualizacion,
  TEXTO_CAUSA_ACTUALIZACION,
  TEXTO_SIN_NOVEDAD,
  TEXTO_BUSCAR_CONTENIDO,
  TEXTO_BUSCANDO,
} from './BloqueActualizacionContenido';
export type {
  PropsBloqueActualizacionContenido,
  ResultadoActualizacionVista,
  CausaActualizacionVista,
} from './BloqueActualizacionContenido';
export {
  AvisoBorrado,
  lineasResumenBorrado,
  textoAnuncioBorrado,
  textoConfirmadosBorrado,
  textoFallidosBorrado,
  textoPendientesBorrado,
  TEXTO_BOTON_ENTENDIDO,
  PISTA_BOTON_ENTENDIDO,
} from './AvisoBorrado';
export type {
  PropsAvisoBorrado,
  ResumenAvisoBorradoVista,
  LineaAvisoBorrado,
} from './AvisoBorrado';
export {
  VistaReinicioDispositivo,
  LARGO_MAXIMO_PIN_ENTRADA,
  TEXTO_SIN_PIN,
  TEXTO_ACTUALIZAR_CONFIG,
  TEXTO_VALIDAR_PIN,
  TEXTO_SINCRONIZAR_ANTES,
  TEXTO_REINICIAR_SIN_SINCRONIZAR,
  TEXTO_CONTINUAR_REINICIO,
  TEXTO_CONFIRMAR_REINICIO,
  TEXTO_CANCELAR,
  textoTiempoRestanteBloqueo,
  textoBloqueoPin,
  textoPinIncorrecto,
  textoAdvertenciaPendientes,
  textoResultadoConfigCentro,
} from './VistaReinicioDispositivo';
export type {
  PropsVistaReinicioDispositivo,
  PasoVistaReinicio,
  ResultadoConfigCentroVista,
  CausaErrorConfigCentroVista,
} from './VistaReinicioDispositivo';
export {
  ImagenContenido,
  textoPieImagen,
  TEXTO_CARGANDO_IMAGEN,
  TEXTO_IMAGEN_NO_DISPONIBLE,
  TRANSICION_IMAGEN_MS,
} from './ImagenContenido';
export type {
  PropsImagenContenido,
  DatosImagenVista,
  FuenteImagenVista,
  RelacionImagen,
} from './ImagenContenido';
export { useReducirMovimiento } from './useReducirMovimiento';
export { vibrar } from './hapticos';
export type { Vibracion } from './hapticos';
export { Confeti, trayectoriaPieza } from './Confeti';
export type { PropsConfeti } from './Confeti';
export {
  VistaDiploma,
  TarjetaDiploma,
  recorridoCompleto,
  textoFechaVisita,
  textoCompletaste,
  textoFaltanDiploma,
  TITULO_DIPLOMA,
  TEXTO_CON_HONORES,
  TEXTO_VER_DIPLOMA,
  TEXTO_COMPARTIR,
  TEXTO_SIN_DATOS_PERSONALES,
  TEXTO_COMPARTIR_NO_DISPONIBLE,
  TEXTO_COMPARTIR_ERROR,
  TITULO_HOJA_COMPARTIR,
} from './VistaDiploma';
export type {
  DiplomaVista,
  EstadoCompartirVista,
  PropsVistaDiploma,
  PropsTarjetaDiploma,
} from './VistaDiploma';
export {
  TarjetaVerDiploma,
  TITULO_TARJETA_DIPLOMA,
  TEXTO_TARJETA_DIPLOMA,
} from './TarjetaVerDiploma';
export type { PropsTarjetaVerDiploma } from './TarjetaVerDiploma';
export { compartirVistaComoImagen } from './compartirImagen';
export type { ResultadoCompartir, OpcionesCompartir } from './compartirImagen';
export { VistaGuiaServicios } from './VistaGuiaServicios';
export type { PropsVistaGuiaServicios } from './VistaGuiaServicios';
export { VistaGuiaAves } from './VistaGuiaAves';
export { IconoPluma } from './IconoPluma';
export { EfectoRonda } from './EfectoRonda';
export {
  TarjetaGranTravesia,
  textoTarjetaGranTravesia,
  TITULO_TARJETA_GRAN_TRAVESIA,
} from './TarjetaGranTravesia';
export type { GranTravesiaVista, PropsTarjetaGranTravesia } from './TarjetaGranTravesia';
export {
  BarraComodines,
  ContadorComodines,
  TEXTO_BINOCULARES,
  TEXTO_PISTA_CORTO,
  TEXTO_PISTA_GUIA,
} from './BarraComodines';
export type { PropsBarraComodines } from './BarraComodines';
export { TarjetaPlumas, textoTotalPlumas } from './TarjetaPlumas';
export type { PropsTarjetaPlumas, PlumasEstacionVista } from './TarjetaPlumas';
export type { PropsIconoPluma } from './IconoPluma';
export { MarcadorRonda, textoCorriente, TEXTO_CORRIENTE_GANADA } from './MarcadorRonda';
export type { PropsMarcadorRonda } from './MarcadorRonda';
export {
  VistaFinRonda,
  TITULO_RONDA_SUPERADA,
  TITULO_SIN_GOTAS,
  TITULO_PRACTICA_TERMINADA,
  TEXTO_ESTACION_COMPLETADA,
} from './VistaFinRonda';
export type { PropsVistaFinRonda, PreguntaAprendida } from './VistaFinRonda';
export type { PropsVistaGuiaAves } from './VistaGuiaAves';
export { VistaFichaAve, TEXTO_UICN_SIN_DATO, tituloArticulo } from './VistaFichaAve';
export type { PropsVistaFichaAve } from './VistaFichaAve';
export { VistaGuiaEstacion } from './VistaGuiaEstacion';
export type { PropsVistaGuiaEstacion } from './VistaGuiaEstacion';
export { VistaFichaGuia } from './VistaFichaGuia';
export type { PropsVistaFichaGuia } from './VistaFichaGuia';
export { BurbujaAsistente, LADO_BURBUJA } from './BurbujaAsistente';
export {
  HojaAsistente,
  reiniciarAvisoImagenAsistente,
  SUGERENCIAS_ASISTENTE,
  TEXTO_AVISO_WEB,
  TEXTO_SIN_CONEXION,
  vozActiva,
} from './HojaAsistente';
export type { FaseAsistente, PropsHojaAsistente } from './HojaAsistente';
export { PanelChatsAsistente, type PropsPanelChatsAsistente } from './PanelChatsAsistente';
export { MiniaturaAsistente } from './MiniaturaAsistente';
export { AsistenteFlotante, reiniciarAvisoAsistente } from './AsistenteFlotante';
export { FotoAvatar } from './FotoAvatar';
export type { PropsFotoAvatar } from './FotoAvatar';
export { CodigoQr } from './CodigoQr';
export type { PropsCodigoQr } from './CodigoQr';
export { CasillaVerificacion } from './CasillaVerificacion';
export type { PropsCasillaVerificacion } from './CasillaVerificacion';
export { SelectorAvatar, TEXTO_ELEGIDA } from './SelectorAvatar';
export type { PropsSelectorAvatar } from './SelectorAvatar';
export { TextoCodigoRecuperacion } from './TextoCodigoRecuperacion';
export type { PropsTextoCodigoRecuperacion } from './TextoCodigoRecuperacion';
export {
  TarjetaAvatar,
  TarjetaAvatarPasaporte,
  TEXTO_RESPALDO_LISTO,
  TEXTO_RESPALDO_RECIENTE,
} from './TarjetaAvatar';
export type { PropsTarjetaAvatar, AvatarTarjetaVista } from './TarjetaAvatar';
export { TarjetaAvatarRecuperado } from './TarjetaAvatarRecuperado';
export type { PropsTarjetaAvatarRecuperado } from './TarjetaAvatarRecuperado';
export { SeccionAvatarAjustes, TEXTO_AVATAR_BORRADO } from './SeccionAvatarAjustes';
export {
  codigoDeletreado,
  esCodigoRechazado,
  mensajeFalloAvatar,
  textoLimite,
  textoRespaldadoEl,
  textoResumenRespaldo,
  textoUltimoRespaldo,
  TEXTO_AUN_SIN_RESPALDO,
  TEXTO_AVATAR_OLVIDADO,
  TEXTO_DEMASIADO_GRANDE,
  TEXTO_ERROR_AVATAR,
  TEXTO_FORMATO_CODIGO,
  TEXTO_LIMITE_SIN_PLAZO,
  TEXTO_NO_ENCONTRADO,
  TEXTO_RESPALDANDO,
  TEXTO_SIN_CONEXION_AVATAR,
} from './textosAvatar';
export type { AccionAvatar } from './textosAvatar';

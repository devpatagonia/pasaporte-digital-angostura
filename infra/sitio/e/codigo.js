/*
 * Página informativa del Pasaporte Digital Angostura.
 * Si la dirección es exactamente /e/EST-NN (mayúsculas, dos dígitos, barra final opcional), muestra
 * «Escaneaste el código EST-NN» en el aviso que ya está en index.html. Con cualquier otra dirección no
 * hace nada: la página genérica queda igual y nunca se repite ni se refleja lo recibido.
 *
 * Reglas: ES5 (navegadores móviles antiguos), sin dependencias, sin eval ni innerHTML; solo textContent
 * sobre elementos existentes. Compatible con CSP «script-src 'self'». Sin JavaScript la página está completa.
 */
(function () {
  'use strict';

  var PATRON_RUTA = /^\/e\/(EST-\d{2})\/?$/;

  function codigoDeRuta(ruta) {
    if (typeof ruta !== 'string') {
      return null;
    }
    var coincidencia = PATRON_RUTA.exec(ruta);
    return coincidencia ? coincidencia[1] : null;
  }

  function mostrarCodigo(documento, codigo) {
    var aviso = documento.getElementById('aviso-codigo');
    var titulo = documento.getElementById('codigo-escaneado');
    var manual = documento.getElementById('codigo-manual');
    if (!aviso || !titulo || !manual) {
      return;
    }
    titulo.textContent = 'Escaneaste el código ' + codigo;
    manual.textContent = codigo;
    aviso.removeAttribute('hidden');
  }

  var codigo = codigoDeRuta(window.location.pathname);
  if (codigo) {
    mostrarCodigo(window.document, codigo);
  }
})();

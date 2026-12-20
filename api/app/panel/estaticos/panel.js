// Panel de administracion: menu colapsable en pantallas angostas (P4) y desplazamiento accesible
// por teclado en tablas anchas (fase 6). Archivo propio servido desde /admin/statics (la CSP del
// panel solo admite scripts de su mismo origen; sin scripts ni estilos en linea).
// Mejora progresiva: sin JavaScript el menu queda visible y panel.css desplaza las tablas.
'use strict';

document.documentElement.classList.add('js');

document.addEventListener('DOMContentLoaded', function () {
  var boton = document.getElementById('boton-menu');
  var menu = document.getElementById('menu-principal');
  var consultaMovil =
    typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 48rem)') : null;

  function esMovil() {
    return consultaMovil ? consultaMovil.matches : window.innerWidth <= 768;
  }

  function ponerMenu(abierto) {
    if (!boton || !menu) {
      return;
    }
    boton.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    menu.setAttribute('data-abierto', abierto ? 'si' : 'no');
  }

  function sincronizarMenu() {
    ponerMenu(!esMovil());
  }

  if (boton && menu) {
    sincronizarMenu();
    boton.addEventListener('click', function () {
      ponerMenu(boton.getAttribute('aria-expanded') !== 'true');
    });
    document.addEventListener('keydown', function (evento) {
      if (evento.key === 'Escape' && esMovil() && boton.getAttribute('aria-expanded') === 'true') {
        ponerMenu(false);
        boton.focus();
      }
    });
    document.addEventListener('click', function (evento) {
      if (!esMovil() || boton.getAttribute('aria-expanded') !== 'true') {
        return;
      }
      var objetivo = evento.target;
      if (objetivo instanceof Node && !menu.contains(objetivo) && !boton.contains(objetivo)) {
        ponerMenu(false);
      }
    });
    if (consultaMovil) {
      if (typeof consultaMovil.addEventListener === 'function') {
        consultaMovil.addEventListener('change', sincronizarMenu);
      } else if (typeof consultaMovil.addListener === 'function') {
        consultaMovil.addListener(sincronizarMenu);
      }
    }
  }

  function textoLimpio(elemento) {
    return elemento && elemento.textContent ? elemento.textContent.replace(/\s+/g, ' ').trim() : '';
  }

  function etiquetaDeTabla(tabla, raiz) {
    var caption = tabla.querySelector('caption');
    var textoCaption = textoLimpio(caption);
    if (textoCaption) {
      return textoCaption;
    }
    var actual = tabla;
    while (actual && actual !== raiz) {
      var hermano = actual.previousElementSibling;
      while (hermano) {
        if (/^H[1-4]$/.test(hermano.tagName)) {
          var titulo = textoLimpio(hermano);
          if (titulo) {
            return titulo;
          }
        }
        var titulosInternos = hermano.querySelectorAll('h1, h2, h3, h4');
        if (titulosInternos.length > 0) {
          var ultimo = textoLimpio(titulosInternos[titulosInternos.length - 1]);
          if (ultimo) {
            return ultimo;
          }
        }
        hermano = hermano.previousElementSibling;
      }
      actual = actual.parentElement;
    }
    return 'Tabla de datos';
  }

  var raiz = document.querySelector('main') || document.body;
  var tablas = raiz ? raiz.querySelectorAll('table') : [];
  var contenedores = [];

  for (var i = 0; i < tablas.length; i += 1) {
    var tabla = tablas[i];
    var padre = tabla.parentElement;
    if (!padre) {
      continue;
    }
    var etiqueta = etiquetaDeTabla(tabla, raiz);
    var contenedor;
    if (padre.classList.contains('tabla-desplazable')) {
      contenedor = padre;
    } else {
      contenedor = document.createElement('div');
      contenedor.className = 'tabla-desplazable';
      padre.insertBefore(contenedor, tabla);
      contenedor.appendChild(tabla);
    }
    contenedores.push({
      elemento: contenedor,
      etiqueta: etiqueta,
    });
  }

  function actualizarTablas() {
    for (var j = 0; j < contenedores.length; j += 1) {
      var item = contenedores[j];
      var el = item.elemento;
      var desborda = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
      if (desborda) {
        el.setAttribute('tabindex', '0');
        el.setAttribute('role', 'region');
        el.setAttribute('aria-label', item.etiqueta);
        el.setAttribute('data-desborda', 'si');
      } else {
        el.removeAttribute('tabindex');
        el.removeAttribute('role');
        el.removeAttribute('aria-label');
        el.removeAttribute('data-desborda');
      }
    }
  }

  if (contenedores.length > 0) {
    actualizarTablas();
    var temporizador = null;
    window.addEventListener('resize', function () {
      if (temporizador !== null) {
        window.clearTimeout(temporizador);
      }
      temporizador = window.setTimeout(actualizarTablas, 100);
    });
    var desplegables = raiz.querySelectorAll('details');
    for (var k = 0; k < desplegables.length; k += 1) {
      desplegables[k].addEventListener('toggle', actualizarTablas);
    }
  }
});

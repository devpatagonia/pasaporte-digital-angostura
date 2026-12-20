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

  // Cifras que cuentan al cargar: solo numeros enteros como «1.234» o «57 %» (con decimales
  // «57,1 %»). Textos como «Menos de 5» o «No calculable» quedan quietos. Dura menos de un
  // segundo, termina en el texto original del servidor y no corre si se pidio reducir el movimiento.
  var reducir =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cifras = raiz ? raiz.querySelectorAll('.kpi-valor') : [];
  var patron = /^(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?(\s*%)?$/;

  function formatear(valor, decimales) {
    var partes = valor.toFixed(decimales).split('.');
    var entero = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return partes.length > 1 ? entero + ',' + partes[1] : entero;
  }

  function contar(elemento) {
    var original = textoLimpio(elemento);
    var partes = patron.exec(original);
    if (!partes) {
      return;
    }
    var decimales = partes[2] ? partes[2].length - 1 : 0;
    var final = parseFloat(partes[1].replace(/\./g, '') + (partes[2] ? '.' + partes[2].slice(1) : ''));
    var sufijo = partes[3] || '';
    if (!(final > 0)) {
      return;
    }
    var duracion = 900;
    var inicio = null;
    function paso(ahora) {
      if (inicio === null) {
        inicio = ahora;
      }
      var avance = Math.min(1, (ahora - inicio) / duracion);
      var suave = 1 - Math.pow(1 - avance, 3);
      elemento.textContent = avance < 1 ? formatear(final * suave, decimales) + sufijo : original;
      if (avance < 1) {
        window.requestAnimationFrame(paso);
      }
    }
    window.requestAnimationFrame(paso);
  }

  var animar = !reducir && typeof window.requestAnimationFrame === 'function';
  for (var c = 0; c < cifras.length; c += 1) {
    if (!patron.test(textoLimpio(cifras[c]))) {
      cifras[c].classList.add('es-texto');
    } else if (animar) {
      contar(cifras[c]);
    }
  }
});

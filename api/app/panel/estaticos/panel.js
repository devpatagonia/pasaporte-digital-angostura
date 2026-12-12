// Panel de administracion: menu colapsable en pantallas angostas (P4). Archivo propio servido desde
// /admin/statics (la CSP del panel solo admite scripts de su mismo origen; sin scripts en linea).
// Mejora progresiva: sin JavaScript el menu queda siempre visible (panel.css usa la clase «js»).
document.documentElement.classList.add('js');

document.addEventListener('DOMContentLoaded', function () {
  var boton = document.getElementById('boton-menu');
  var menu = document.getElementById('menu-principal');
  if (!boton || !menu) {
    return;
  }
  function poner(abierto) {
    boton.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    menu.setAttribute('data-abierto', abierto ? 'si' : 'no');
  }
  poner(false);
  boton.addEventListener('click', function () {
    poner(boton.getAttribute('aria-expanded') !== 'true');
  });
  document.addEventListener('keydown', function (evento) {
    if (evento.key === 'Escape' && boton.getAttribute('aria-expanded') === 'true') {
      poner(false);
      boton.focus();
    }
  });
});

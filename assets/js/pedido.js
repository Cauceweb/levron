/* Motor de pedidos de Cauce (compartido por las webs de pedidos).
   Carrito, ficha de producto, checkout por WhatsApp (el envío lo confirma el local),
   horario en vivo, pedido en grupo, "lo de siempre", vuelto y dividir la cuenta. Cada web aporta su configuración en window.LOCAL y sus estilos. */
(function () {
  "use strict";
  var L = window.LOCAL;
  if (!L) return;

  var KEY = "cauce_" + L.id + "_v1";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- utilidades ---------- */
  function money(n) { return "$" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  function flip(el, txt) {
    if (!el) return;
    var viejo = el.getAttribute("data-txt");
    if (viejo === txt) return;
    el.setAttribute("data-txt", txt);
    if (reduceMotion || viejo == null) { el.textContent = txt; return; }
    var html = "", corr = txt.length - viejo.length, n = 0;
    for (var i = 0; i < txt.length; i++) {
      var ch = txt.charAt(i), c = ch === " " ? "&nbsp;" : esc(ch);
      if (ch !== viejo.charAt(i - corr)) { html += '<span class="flip-c" style="animation-delay:' + (n++ * 45) + 'ms">' + c + "</span>"; }
      else html += c;
    }
    el.innerHTML = html;
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function load(k, def) { try { var v = JSON.parse(localStorage.getItem(KEY + "_" + k)); return v == null ? def : v; } catch (e) { return def; } }
  function save(k, v) { try { localStorage.setItem(KEY + "_" + k, JSON.stringify(v)); } catch (e) {} }
  function vibrar(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 12); } catch (e) {} }
  var PROD = {}; L.productos.forEach(function (p) { PROD[p.id] = p; });
  var EXTRA = {}; (L.extras || []).forEach(function (e) { EXTRA[e.id] = e; });

  /* ---------- local (sucursal) ---------- */
  var sucursal = load("sucursal", null);
  if (!L.locales.some(function (l) { return l.id === sucursal; })) sucursal = L.locales.length === 1 ? L.locales[0].id : null;
  function localActual() { return L.locales.filter(function (l) { return l.id === sucursal; })[0] || L.locales[0]; }
  function elegirSucursal(id) {
    sucursal = id; save("sucursal", id);
    document.documentElement.setAttribute("data-sucursal", id);
    $$("[data-sucursal-nombre]").forEach(function (el) { el.textContent = localActual().nombre; });
    $$("[data-sucursal-direccion]").forEach(function (el) { el.textContent = localActual().direccion; });
    $$("[data-sucursal-btn]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-sucursal-btn") === id ? "true" : "false"); });
    pintarEstado(); pintarCarrito();
    document.dispatchEvent(new CustomEvent("pedido:sucursal", { detail: localActual() }));
  }

  /* ---------- horario ---------- */
  function horarioDe(dia) { var h = (localActual().horario || L.horario); return h ? h[dia] : null; }
  function hhmm(hDec) { var h = Math.floor(hDec) % 24, m = Math.round((hDec % 1) * 60); return pad(h) + ":" + pad(m); }
  function estado(now) {
    now = now || new Date();
    var d = now.getDay(), t = now.getHours() + now.getMinutes() / 60;
    var hoy = horarioDe(d), ayer = horarioDe((d + 6) % 7);
    if (ayer && ayer[1] > 24 && t < ayer[1] - 24) return { abierto: true, cierra: ayer[1] - 24, faltan: (ayer[1] - 24) - t };
    if (hoy && t >= hoy[0] && t < hoy[1]) return { abierto: true, cierra: hoy[1], faltan: hoy[1] - t };
    // próximo horario
    for (var i = 0; i < 8; i++) {
      var dd = (d + i) % 7, h = horarioDe(dd);
      if (!h) continue;
      if (i === 0 && t >= h[0]) continue;
      return { abierto: false, abreDia: i, abre: h[0], faltan: i * 24 + h[0] - t };
    }
    return { abierto: false };
  }
  var DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  function duracion(h) { var m = Math.max(1, Math.round(h * 60)); return m < 60 ? m + " min" : Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : ""); }
  function textoEstado(e) {
    if (e.abierto) return e.faltan <= 1 ? "Abierto · cierra en " + duracion(e.faltan) : "Abierto · hasta las " + hhmm(e.cierra);
    if (e.abreDia == null) return "Cerrado";
    if (e.abreDia === 0) return e.faltan <= 3 ? "Cerrado · abrimos en " + duracion(e.faltan) : "Cerrado · abrimos hoy a las " + hhmm(e.abre);
    if (e.abreDia === 1) return "Cerrado · abrimos mañana a las " + hhmm(e.abre);
    return "Cerrado · abrimos el " + DIAS[(new Date().getDay() + e.abreDia) % 7] + " a las " + hhmm(e.abre);
  }
  function pintarEstado() {
    var e = estado();
    document.documentElement.classList.toggle("esta-abierto", !!e.abierto);
    $$("[data-estado]").forEach(function (el) { el.textContent = textoEstado(e); });
    $$("[data-hoy]").forEach(function (el) { el.classList.toggle("es-hoy", +el.getAttribute("data-hoy") === new Date().getDay()); });
  }

  /* ---------- carrito ---------- */
  var carrito = load("carrito", []);
  function precioBase(p, tam) { return p.tamanos ? (p.tamanos[tam] != null ? p.tamanos[tam] : p.tamanos[Object.keys(p.tamanos)[0]]) : p.precio; }
  function precioLinea(l) {
    var p = PROD[l.pid]; if (!p) return 0;
    var u = precioBase(p, l.tam);
    (l.ops || []).forEach(function (o) { var g = (p.opciones || []).filter(function (g) { return g.id === o.g; })[0]; var it = g && g.items.filter(function (i) { return i.id === o.i; })[0]; if (it && it.precio) u += it.precio; });
    (l.ext || []).forEach(function (id) { if (EXTRA[id]) u += EXTRA[id].precio; });
    return u;
  }
  function nombreLinea(l) {
    var p = PROD[l.pid], parts = [];
    if (l.tam && p.tamanos && Object.keys(p.tamanos).length > 1) parts.push(l.tam);
    (l.ops || []).forEach(function (o) { var g = (p.opciones || []).filter(function (g) { return g.id === o.g; })[0]; var it = g && g.items.filter(function (i) { return i.id === o.i; })[0]; if (it && !it.oculto) parts.push(it.nombre); });
    return p.nombre + (parts.length ? " (" + parts.join(", ") + ")" : "");
  }
  function detalleLinea(l) {
    var d = [];
    if (l.ext && l.ext.length) d.push("+ " + l.ext.map(function (id) { return EXTRA[id] ? EXTRA[id].nombre : id; }).join(" + "));
    if (l.qui && l.qui.length) d.push(l.qui.join(", "));
    if (l.nota) d.push("“" + l.nota + "”");
    return d.join(" · ");
  }
  function idLinea(l) { return [l.pid, l.tam || "", (l.ops || []).map(function (o) { return o.g + ":" + o.i; }).join(","), (l.ext || []).slice().sort().join(","), (l.qui || []).slice().sort().join(","), l.nota || ""].join("|"); }
  function limpiar() { carrito = carrito.filter(function (l) { return l && PROD[l.pid] && l.qty > 0; }); }
  limpiar();
  function guardar() { save("carrito", carrito); }
  function cuenta() { return carrito.reduce(function (s, l) { return s + l.qty; }, 0); }
  function subtotal() { return carrito.reduce(function (s, l) { return s + precioLinea(l) * l.qty; }, 0); }
  function agregar(linea, origen) {
    linea.qty = linea.qty || 1;
    var id = idLinea(linea), ex = carrito.filter(function (l) { return idLinea(l) === id; })[0];
    if (ex) ex.qty += linea.qty; else carrito.push(linea);
    guardar(); pintarCarrito();
    if (origen) volarAlCarrito(origen);
    latir(linea.qty); vibrar(14);
    document.dispatchEvent(new CustomEvent("pedido:agregado", { detail: linea }));
  }
  function agregarRapido(pid, tam, origen) {
    var p = PROD[pid]; if (!p) return;
    var l = { pid: pid, tam: tam || (p.tamanos ? Object.keys(p.tamanos)[0] : null), ops: (p.opciones || []).map(function (g) { return { g: g.id, i: g.items[0].id }; }), ext: [], qui: [], qty: 1 };
    agregar(l, origen);
    toast(nombreLinea(l) + " al pedido");
  }

  /* ---------- entrega / checkout ---------- */
  var entrega = load("entrega", { modo: "delivery", nombre: "", dir: "", ref: "", pago: "efectivo", conCuanto: "", personas: 1, nota: "" });
  // el costo del envío no se calcula acá: el local lo confirma por WhatsApp
  function total() { return subtotal(); }

  /* ---------- pintar carrito ---------- */
  var drawer = $("#carrito"), cuerpo = drawer ? $(".p-carrito-cuerpo", drawer) : null;
  function lineaHTML(l, i) {
    var p = PROD[l.pid], det = detalleLinea(l);
    return '<li class="p-linea" data-i="' + i + '">' +
      fotoMini(p, 'p-linea-img', 56) +
      '<div class="p-linea-txt"><b>' + esc(nombreLinea(l)) + '</b>' + (det ? '<small>' + esc(det) + '</small>' : "") + '<span class="p-num">' + money(precioLinea(l) * l.qty) + '</span></div>' +
      '<div class="p-cant" role="group" aria-label="Cantidad de ' + esc(p.nombre) + '">' +
      '<button type="button" data-menos="' + i + '" aria-label="Uno menos">' + (l.qty === 1 ? icono("tacho") : "−") + '</button>' +
      '<output aria-live="polite">' + l.qty + '</output>' +
      '<button type="button" data-mas="' + i + '" aria-label="Uno más">+</button></div></li>';
  }
  function fotoMini(p, cls, s) {
    if (p.img) return '<img class="' + cls + '" src="' + esc(p.img) + '" alt="" loading="lazy" width="' + s + '" height="' + s + '">';
    return '<span class="' + cls + ' p-sin-foto" aria-hidden="true">' + (L.iconoBebida || '') + '</span>';
  }
  function icono(n) {
    if (n === "tacho") return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M5 7h14M10 4h4M7 7l1 13h8l1-13M10 11v6M14 11v6"/></svg>';
    if (n === "compartir") return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12M7 8l5-5 5 5M5 13v6h14v-6"/></svg>';
    if (n === "wa") return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 12 12 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2s.2-1.1.1-1.2-.2-.2-.4-.3z"/></svg>';
    return "";
  }
  function pintarCarrito() {
    var n = cuenta(), st = subtotal();
    $$("[data-carrito-cuenta]").forEach(function (el) { el.textContent = n; el.hidden = n === 0; });
    $$("[data-carrito-total]").forEach(function (el) { flip(el, money(total())); });
    document.documentElement.classList.toggle("hay-pedido", n > 0);
    var ult = load("ultimo", null);
    $$("[data-repetir]").forEach(function (el) { el.hidden = !(ult && ult.lineas && ult.lineas.length && n === 0); });
    if (!cuerpo) return;
    if (!n) {
      cuerpo.innerHTML = '<div class="p-vacio">' + (L.textos && L.textos.vacio || "Tu pedido está vacío.") + '</div>' +
        (ult && ult.lineas && ult.lineas.length ? '<button type="button" class="p-btn p-btn-sec" data-repetir-dentro>' + "Repetir mi último pedido (" + esc(ult.resumen) + ")</button>" : "") +
        '<button type="button" class="p-btn" data-cerrar-carrito>Ver la carta</button>';
      return;
    }
    var html = '<ul class="p-lineas">' + carrito.map(lineaHTML).join("") + "</ul>";
    // sumale algo
    var sug = (L.sugeridos || []).filter(function (id) { return PROD[id] && !carrito.some(function (l) { return l.pid === id; }); }).slice(0, 4);
    if (sug.length) {
      html += '<section class="p-sug" aria-label="Sumale algo"><h3>' + (L.textos && L.textos.sumale || "¿Le sumamos algo?") + '</h3><div class="p-sug-fila">' +
        sug.map(function (id) { var p = PROD[id]; return '<button type="button" class="p-sug-item" data-sumar="' + id + '">' + fotoMini(p, '', 64) + '<span>' + esc(p.nombre) + '</span><b class="p-num">+ ' + money(precioBase(p)) + "</b></button>"; }).join("") + "</div></section>";
    }
    // compartir
    html += '<button type="button" class="p-compartir" data-compartir>' + icono("compartir") + '<span><b>Pedido en grupo</b><small>Mandale el link a tus amigos para que sumen lo suyo</small></span></button>';
    // datos de entrega
    var multiples = L.locales.length > 1;
    html += '<section class="p-datos" aria-label="Datos de entrega">';
    if (multiples) {
      html += '<fieldset class="p-grupo"><legend>Local</legend><div class="p-seg">' + L.locales.map(function (l) { return '<label><input type="radio" name="p-suc" value="' + l.id + '"' + (l.id === sucursal ? " checked" : "") + "><span>" + esc(l.nombre) + "</span></label>"; }).join("") + "</div></fieldset>";
    }
    html += '<fieldset class="p-grupo"><legend>¿Cómo lo querés?</legend><div class="p-seg">' +
      '<label><input type="radio" name="p-modo" value="delivery"' + (entrega.modo === "delivery" ? " checked" : "") + '><span>Delivery</span></label>' +
      '<label><input type="radio" name="p-modo" value="retiro"' + (entrega.modo === "retiro" ? " checked" : "") + '><span>Retiro en el local</span></label></div>' +
      (entrega.modo === "retiro" ? '<p class="p-ayuda">Lo retirás en ' + esc(localActual().direccion) + ".</p>" : "") + "</fieldset>";
    html += '<div class="p-campo"><label for="p-nombre">Tu nombre</label><input id="p-nombre" autocomplete="given-name" value="' + esc(entrega.nombre) + '" placeholder="Ej.: Martina"><small class="p-error" hidden>Poné tu nombre así sabemos de quién es el pedido.</small></div>';
    if (entrega.modo === "delivery") {
      html += '<div class="p-campo"><label for="p-dir">Dirección</label><input id="p-dir" autocomplete="street-address" value="' + esc(entrega.dir) + '" placeholder="Calle y número"><small class="p-error" hidden>Falta la dirección para el delivery.</small></div>' +
        '<div class="p-campo"><label for="p-ref">Entre calles o referencia <span>(opcional)</span></label><input id="p-ref" value="' + esc(entrega.ref) + '" placeholder="Ej.: portón negro, timbre 2"></div>';
    }
    html += '<fieldset class="p-grupo"><legend>¿Cómo pagás?</legend><div class="p-seg">' +
      '<label><input type="radio" name="p-pago" value="efectivo"' + (entrega.pago === "efectivo" ? " checked" : "") + "><span>Efectivo</span></label>" +
      '<label><input type="radio" name="p-pago" value="transferencia"' + (entrega.pago === "transferencia" ? " checked" : "") + "><span>Transferencia</span></label></div>" +
      (entrega.pago === "efectivo" ? '<div class="p-campo p-campo-fila"><label for="p-con">¿Con cuánto pagás?</label><input id="p-con" inputmode="numeric" value="' + esc(entrega.conCuanto) + '" placeholder="Ej.: 20000"><output class="p-vuelto p-num" id="p-vuelto"></output></div>' : '<p class="p-ayuda">Te pasamos el alias por WhatsApp.</p>') + "</fieldset>";
    html += '<div class="p-campo p-campo-fila"><label for="p-pers">¿Dividen la cuenta?</label><div class="p-cant p-cant-chica"><button type="button" data-pers="-1" aria-label="Una persona menos">−</button><output id="p-pers-n">' + entrega.personas + '</output><button type="button" data-pers="1" aria-label="Una persona más">+</button></div><output class="p-num p-cada" id="p-cada"></output></div>';
    html += '<div class="p-campo"><label for="p-nota">Algo más <span>(opcional)</span></label><textarea id="p-nota" rows="2" placeholder="Ej.: tocar timbre, sin servilletas">' + esc(entrega.nota) + "</textarea></div></section>";
    // totales
    html += '<dl class="p-totales"><div><dt>Productos</dt><dd class="p-num">' + money(st) + "</dd></div>" +
      (entrega.modo === "delivery" ? "<div><dt>Envío</dt><dd>A confirmar</dd></div>" : "") +
      '<div class="p-total"><dt>Total</dt><dd class="p-num" data-flip>' + money(total()) + "</dd></div></dl>";
    html += '<button type="button" class="p-btn p-btn-wa" data-enviar>' + icono("wa") + "<span>Enviar pedido por WhatsApp</span></button>" +
      '<p class="p-ayuda p-centro">' + (estado().abierto ? "Te abre WhatsApp con el pedido escrito. Solo tocás enviar." : esc(textoEstado(estado())) + ". Mandalo igual y te contestamos apenas abramos.") + "</p>" +
      '<button type="button" class="p-vaciar" data-vaciar>Vaciar pedido</button>';
    var scroll = cuerpo.scrollTop, totAnt = $("[data-flip]", cuerpo);
    totAnt = totAnt ? totAnt.getAttribute("data-txt") || totAnt.textContent : null;
    cuerpo.innerHTML = html;
    var totNuevo = $("[data-flip]", cuerpo); if (totNuevo && totAnt) { totNuevo.setAttribute("data-txt", totAnt); flip(totNuevo, money(total())); }
    cuerpo.scrollTop = scroll;
    calcularVuelto(); calcularCada();
  }
  function calcularVuelto() {
    var o = $("#p-vuelto"); if (!o) return;
    var con = parseInt(String(entrega.conCuanto).replace(/\D/g, ""), 10), t = total();
    if (!con) { o.textContent = ""; return; }
    var conEnvio = entrega.modo === "delivery";
    o.textContent = con < t ? "No alcanza: faltan " + money(t - con) : con === t ? (conEnvio ? "Falta el envío" : "Justo") : "Vuelto " + money(con - t) + (conEnvio ? " menos el envío" : "");
    o.classList.toggle("p-mal", con < t || (conEnvio && con === t));
  }
  function calcularCada() {
    var o = $("#p-cada"); if (!o) return;
    o.textContent = entrega.personas > 1 ? money(Math.ceil(total() / entrega.personas / 10) * 10) + " c/u" + (entrega.modo === "delivery" ? " + envío" : "") : "";
  }

  /* ---------- eventos del carrito ---------- */
  if (drawer) {
    drawer.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-mas")) { carrito[+b.getAttribute("data-mas")].qty++; guardar(); pintarCarrito(); vibrar(8); }
      else if (b.hasAttribute("data-menos")) { var i = +b.getAttribute("data-menos"); carrito[i].qty--; limpiar(); guardar(); pintarCarrito(); vibrar(8); }
      else if (b.hasAttribute("data-sumar")) { agregarRapido(b.getAttribute("data-sumar"), null, b.querySelector("img")); }
      else if (b.hasAttribute("data-vaciar")) { if (confirm("¿Vaciar el pedido?")) { carrito = []; guardar(); pintarCarrito(); } }
      else if (b.hasAttribute("data-cerrar-carrito")) { cerrarCarrito(); var m = $("#carta"); if (m) m.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" }); }
      else if (b.hasAttribute("data-repetir-dentro")) { repetir(); }
      else if (b.hasAttribute("data-compartir")) { compartir(); }
      else if (b.hasAttribute("data-pers")) { entrega.personas = Math.min(30, Math.max(1, entrega.personas + +b.getAttribute("data-pers"))); save("entrega", entrega); $("#p-pers-n").textContent = entrega.personas; calcularCada(); }
      else if (b.hasAttribute("data-enviar")) { enviar(); }
    });
    drawer.addEventListener("change", function (e) {
      var t = e.target;
      if (t.name === "p-modo") { entrega.modo = t.value; save("entrega", entrega); pintarCarrito(); }
      else if (t.name === "p-suc") { elegirSucursal(t.value); }
      else if (t.name === "p-pago") { entrega.pago = t.value; save("entrega", entrega); pintarCarrito(); }
    });
    drawer.addEventListener("input", function (e) {
      var t = e.target, map = { "p-nombre": "nombre", "p-dir": "dir", "p-ref": "ref", "p-nota": "nota", "p-con": "conCuanto" };
      if (map[t.id]) { entrega[map[t.id]] = t.value; save("entrega", entrega); }
      if (t.id === "p-con") calcularVuelto();
      if (t.classList.contains("is-invalid") && t.value.trim()) { t.classList.remove("is-invalid"); var er = t.parentNode.querySelector(".p-error"); if (er) er.hidden = true; }
    });
  }

  /* ---------- enviar ---------- */
  function validar() {
    var ok = true, primero = null;
    function mal(id) { var i = $("#" + id); if (!i) return; i.classList.add("is-invalid"); var er = i.parentNode.querySelector(".p-error"); if (er) er.hidden = false; ok = false; primero = primero || i; }
    if (!entrega.nombre.trim()) mal("p-nombre");
    if (entrega.modo === "delivery" && !entrega.dir.trim()) mal("p-dir");
    if (primero) { primero.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" }); if (primero.focus) primero.focus({ preventScroll: true }); }
    return ok;
  }
  function numeroPedido() { var d = new Date(); return pad(d.getDate()) + pad(d.getMonth() + 1) + "-" + pad(d.getHours()) + pad(d.getMinutes()); }
  function mensaje(num) {
    var loc = localActual(), out = [];
    out.push((L.saludo || ("Hola " + L.nombre + "!")) + " Quiero hacer este pedido " + (L.emoji || "🍔"));
    out.push("Pedido #" + num + (L.locales.length > 1 ? " · Local " + loc.nombre : ""));
    out.push("");
    carrito.forEach(function (l) {
      out.push("• " + l.qty + "x " + nombreLinea(l) + " — " + money(precioLinea(l) * l.qty));
      var det = detalleLinea(l); if (det) out.push("   " + det);
    });
    out.push("");
    out.push("Productos: " + money(subtotal()));
    out.push("*Total: " + money(total()) + (entrega.modo === "delivery" ? " + envío*" : "*"));
    out.push("");
    out.push("Entrega: " + (entrega.modo === "delivery" ? "Delivery 🛵" : "Retiro en el local"));
    out.push("Nombre: " + entrega.nombre.trim());
    if (entrega.modo === "delivery" && entrega.dir.trim()) out.push("Dirección: " + entrega.dir.trim() + (entrega.ref.trim() ? " (" + entrega.ref.trim() + ")" : ""));
    var con = parseInt(String(entrega.conCuanto).replace(/\D/g, ""), 10);
    var delivery = entrega.modo === "delivery";
    out.push("Pago: " + (entrega.pago === "transferencia" ? "Transferencia" : "Efectivo" + (con && delivery ? " (pago con " + money(con) + ")" : con && con > total() ? " (pago con " + money(con) + ", vuelto " + money(con - total()) + ")" : con === total() ? " (justo)" : "")));
    if (entrega.personas > 1) out.push("Somos " + entrega.personas + ": " + money(Math.ceil(total() / entrega.personas / 10) * 10) + " cada uno" + (delivery ? " + envío" : ""));
    if (entrega.nota.trim()) out.push("Nota: " + entrega.nota.trim());
    out.push("");
    out.push("¡Gracias! 🙌");
    return out.join("\n");
  }
  function enviar() {
    if (!validar()) return;
    var num = numeroPedido(), txt = mensaje(num), url = "https://wa.me/" + localActual().wa + "?text=" + encodeURIComponent(txt);
    var w = window.open(url, "_blank", "noopener");
    if (!w) { try { location.href = url; } catch (e) {} }
    var resumen = carrito.slice(0, 2).map(function (l) { return l.qty + "x " + PROD[l.pid].nombre; }).join(", ") + (carrito.length > 2 ? "…" : "");
    save("ultimo", { lineas: carrito.map(function (l) { return { pid: l.pid, tam: l.tam, ops: l.ops, ext: l.ext, qui: l.qui, nota: l.nota, qty: l.qty }; }), resumen: resumen, fecha: Date.now() });
    mostrarExito(num, url, txt);
    carrito = []; guardar(); pintarCarrito(); cerrarCarrito(true);
    confeti();
  }
  function mostrarExito(num, url, txt) {
    var ex = $("#exito"); if (!ex) return;
    $(".p-exito-num", ex).textContent = "#" + num;
    $(".p-exito-ticket", ex).textContent = txt;
    $(".p-exito-reintentar", ex).href = url;
    abrirCapa(ex);
  }

  /* ---------- lo de siempre / compartir ---------- */
  function repetir() {
    var u = load("ultimo", null); if (!u) return;
    u.lineas.forEach(function (l) { if (PROD[l.pid]) agregar(JSON.parse(JSON.stringify(l))); });
    toast("Listo: tu pedido de siempre está en el carrito");
    abrirCarrito();
  }
  function codificar() {
    var c = carrito.map(function (l) { return [l.pid, l.tam || "", (l.ops || []).map(function (o) { return o.g + "." + o.i; }).join("+"), (l.ext || []).join("+"), (l.qui || []).join("+"), l.nota || "", l.qty]; });
    return btoa(unescape(encodeURIComponent(JSON.stringify(c)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decodificar(s) {
    try {
      s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "=";
      return JSON.parse(decodeURIComponent(escape(atob(s)))).map(function (a) {
        return { pid: a[0], tam: a[1] || null, ops: a[2] ? a[2].split("+").map(function (x) { var p = x.split("."); return { g: p[0], i: p[1] }; }) : [], ext: a[3] ? a[3].split("+") : [], qui: a[4] ? a[4].split("+") : [], nota: a[5] || "", qty: Math.max(1, Math.min(50, +a[6] || 1)) };
      }).filter(function (l) { return PROD[l.pid]; });
    } catch (e) { return []; }
  }
  function compartir() {
    var url = location.origin + location.pathname + "?grupo=" + codificar();
    var txt = "Armé un pedido en " + L.nombre + ", sumá lo tuyo acá 👉 " + url;
    if (navigator.share) { navigator.share({ title: L.nombre, text: "Armé un pedido en " + L.nombre + ", sumá lo tuyo:", url: url }).catch(function () {}); }
    else { window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank", "noopener"); }
  }
  function leerGrupo() {
    var m = location.search.match(/[?&]grupo=([^&]+)/); if (!m) return;
    var lineas = decodificar(m[1]);
    history.replaceState(null, "", location.pathname + location.hash);
    if (!lineas.length) return;
    lineas.forEach(function (l) { var id = idLinea(l), ex = carrito.filter(function (x) { return idLinea(x) === id; })[0]; if (!ex) carrito.push(l); });
    guardar(); pintarCarrito();
    setTimeout(function () { toast("Te pasaron un pedido con " + lineas.length + (lineas.length === 1 ? " producto" : " productos") + ". Sumá lo tuyo y envialo."); abrirCarrito(); }, 900);
  }

  /* ---------- capas (drawer, ficha, éxito) ---------- */
  var capaAbierta = [], ultimoFoco = [];
  function abrirCapa(el) {
    ultimoFoco.push(document.activeElement);
    el.hidden = false; el.classList.remove("is-saliendo");
    requestAnimationFrame(function () { el.classList.add("is-abierto"); });
    capaAbierta.push(el); document.documentElement.classList.add("capa-abierta");
    var f = el.querySelector("[data-foco]") || el.querySelector("button, [href], input");
    if (f) setTimeout(function () { f.focus({ preventScroll: true }); }, 60);
  }
  function cerrarCapa(el, sinFoco) {
    if (!el || el.hidden) return;
    el.classList.remove("is-abierto"); el.classList.add("is-saliendo");
    capaAbierta = capaAbierta.filter(function (c) { return c !== el; });
    if (!capaAbierta.length) document.documentElement.classList.remove("capa-abierta");
    setTimeout(function () { if (!el.classList.contains("is-abierto")) { el.hidden = true; el.classList.remove("is-saliendo"); } }, reduceMotion ? 0 : 320);
    var f = ultimoFoco.pop(); if (f && f.focus && !sinFoco) f.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent("pedido:cerro", { detail: el.id }));
  }
  function abrirCarrito() { if (drawer) { pintarCarrito(); abrirCapa(drawer); } }
  function cerrarCarrito(sinFoco) { cerrarCapa(drawer, sinFoco); }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && capaAbierta.length) cerrarCapa(capaAbierta[capaAbierta.length - 1]); });
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (t.closest("[data-carrito-abrir]")) { e.preventDefault(); abrirCarrito(); }
    else if (t.closest("[data-capa-cerrar]")) { cerrarCapa(t.closest("[data-capa]")); }
    else if (t.matches("[data-capa]")) { cerrarCapa(t); }
    else if (t.closest("[data-repetir]")) { repetir(); }
    else if (t.closest("[data-ficha]")) { var b = t.closest("[data-ficha]"); abrirFicha(b.getAttribute("data-ficha"), b, b.getAttribute("data-tam")); }
    else if (t.closest("[data-rapido]")) { var r = t.closest("[data-rapido]"); agregarRapido(r.getAttribute("data-rapido"), r.getAttribute("data-tam"), r.closest("[data-origen]") ? r.closest("[data-origen]").querySelector("img") : r); }
    else if (t.closest("[data-sucursal-btn]")) { elegirSucursal(t.closest("[data-sucursal-btn]").getAttribute("data-sucursal-btn")); }
  });

  /* ---------- ficha de producto ---------- */
  var ficha = $("#ficha"), fEstado = null;
  function abrirFicha(pid, origen, tam) {
    var p = PROD[pid]; if (!p || !ficha) return;
    fEstado = { pid: pid, tam: tam && p.tamanos && p.tamanos[tam] != null ? tam : (p.tamanos ? (p.tamanoInicial || Object.keys(p.tamanos)[0]) : null), ops: {}, ext: [], qui: [], nota: "", qty: 1, origen: origen };
    (p.opciones || []).forEach(function (g) { fEstado.ops[g.id] = g.items[0].id; });
    var c = $(".p-ficha-cuerpo", ficha), html = "";
    html += '<div class="p-ficha-media" data-ficha-media><img src="' + esc(p.imgGrande || p.img) + '" alt="' + esc(p.nombre) + '" width="600" height="600"></div>';
    html += '<div class="p-ficha-info"><h2 id="ficha-titulo">' + esc(p.nombre) + "</h2>" + (p.desc ? "<p>" + esc(p.desc) + "</p>" : "") + "</div>";
    if (p.tamanos && Object.keys(p.tamanos).length > 1) {
      html += '<fieldset class="p-grupo p-tamanos"><legend>' + esc(p.tituloTamano || "Tamaño") + '</legend><div class="p-opciones">' + Object.keys(p.tamanos).map(function (k) {
        return '<label class="p-op"><input type="radio" name="f-tam" value="' + esc(k) + '"' + (k === fEstado.tam ? " checked" : "") + '><span><b>' + esc(k) + "</b>" + (p.notaTamano && p.notaTamano[k] ? "<small>" + esc(p.notaTamano[k]) + "</small>" : "") + '<i class="p-num">' + money(p.tamanos[k]) + "</i></span></label>";
      }).join("") + "</div></fieldset>";
    }
    (p.opciones || []).forEach(function (g) {
      html += '<fieldset class="p-grupo"><legend>' + esc(g.nombre) + '</legend><div class="p-opciones">' + g.items.map(function (it, i) {
        return '<label class="p-op"><input type="radio" name="f-op-' + g.id + '" data-g="' + g.id + '" value="' + it.id + '"' + (i === 0 ? " checked" : "") + "><span><b>" + esc(it.nombre) + "</b>" + (it.desc ? "<small>" + esc(it.desc) + "</small>" : "") + (it.precio ? '<i class="p-num">+ ' + money(it.precio) + "</i>" : "") + "</span></label>";
      }).join("") + "</div></fieldset>";
    });
    if (p.extras && p.extras.length) {
      html += '<fieldset class="p-grupo"><legend>Sumale</legend><div class="p-extras">' + p.extras.map(function (id) {
        var e = EXTRA[id]; if (!e) return "";
        return '<label class="p-ex"><input type="checkbox" name="f-ext" value="' + id + '"><span>' + esc(e.nombre) + '</span><i class="p-num">+ ' + money(e.precio) + "</i></label>";
      }).join("") + "</div></fieldset>";
    }
    if (p.quitar && p.quitar.length) {
      html += '<fieldset class="p-grupo"><legend>¿Le sacamos algo?</legend><div class="p-chips">' + p.quitar.map(function (q) {
        return '<label class="p-chip"><input type="checkbox" name="f-qui" value="' + esc(q) + '"><span>' + esc(q) + "</span></label>";
      }).join("") + "</div></fieldset>";
    }
    html += '<div class="p-campo"><label for="f-nota">Aclaración <span>(opcional)</span></label><input id="f-nota" placeholder="Ej.: bien cocida"></div>';
    c.innerHTML = html;
    pintarFicha();
    abrirCapa(ficha);
    document.dispatchEvent(new CustomEvent("pedido:ficha", { detail: { producto: p, estado: fEstado, media: $("[data-ficha-media]", ficha) } }));
  }
  function precioFicha() {
    var p = PROD[fEstado.pid];
    return precioLinea({ pid: fEstado.pid, tam: fEstado.tam, ops: Object.keys(fEstado.ops).map(function (g) { return { g: g, i: fEstado.ops[g] }; }), ext: fEstado.ext }) * fEstado.qty;
  }
  function pintarFicha() {
    $("[data-ficha-cant]", ficha).textContent = fEstado.qty;
    var b = $("[data-ficha-agregar] .p-num", ficha); if (b) flip(b, money(precioFicha()));
  }
  if (ficha) {
    ficha.addEventListener("change", function (e) {
      var t = e.target; if (!fEstado) return;
      if (t.name === "f-tam") fEstado.tam = t.value;
      else if (t.getAttribute("data-g")) fEstado.ops[t.getAttribute("data-g")] = t.value;
      else if (t.name === "f-ext") fEstado.ext = $$('input[name="f-ext"]:checked', ficha).map(function (i) { return i.value; });
      else if (t.name === "f-qui") fEstado.qui = $$('input[name="f-qui"]:checked', ficha).map(function (i) { return i.value; });
      pintarFicha(); vibrar(6);
      document.dispatchEvent(new CustomEvent("pedido:ficha-cambio", { detail: { producto: PROD[fEstado.pid], estado: fEstado } }));
    });
    ficha.addEventListener("input", function (e) { if (e.target.id === "f-nota" && fEstado) fEstado.nota = e.target.value.trim().slice(0, 80); });
    ficha.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b || !fEstado) return;
      if (b.hasAttribute("data-ficha-mas")) { fEstado.qty = Math.min(30, fEstado.qty + 1); pintarFicha(); }
      else if (b.hasAttribute("data-ficha-menos")) { fEstado.qty = Math.max(1, fEstado.qty - 1); pintarFicha(); }
      else if (b.hasAttribute("data-ficha-agregar")) {
        var p = PROD[fEstado.pid];
        var l = { pid: fEstado.pid, tam: fEstado.tam, ops: Object.keys(fEstado.ops).map(function (g) { return { g: g, i: fEstado.ops[g] }; }), ext: fEstado.ext.slice(), qui: fEstado.qui.slice(), nota: fEstado.nota, qty: fEstado.qty };
        var img = $("[data-ficha-media] img", ficha);
        cerrarCapa(ficha, true);
        agregar(l, img && img.offsetParent ? img : null);
        toast(l.qty + "x " + nombreLinea(l) + " al pedido");
      }
    });
  }

  /* ---------- efectos ---------- */
  function volarAlCarrito(origen) {
    if (reduceMotion || !origen || !origen.getBoundingClientRect) return;
    var destino = $$("[data-carrito-abrir]").filter(function (b) { return b.offsetParent; }).pop(); if (!destino) return;
    var a = origen.getBoundingClientRect(), b = destino.getBoundingClientRect(); if (!a.width) return;
    var src = origen.currentSrc || origen.src; if (!src) return;
    var f = document.createElement("img"); f.src = src; f.className = "p-vuela"; f.alt = "";
    var s = Math.min(a.width, a.height, 120);
    f.style.cssText = "width:" + s + "px;height:" + s + "px;left:" + (a.left + a.width / 2 - s / 2) + "px;top:" + (a.top + a.height / 2 - s / 2) + "px";
    document.body.appendChild(f);
    var dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    f.animate([
      { transform: "translate(0,0) scale(1) rotate(0)", opacity: 1 },
      { transform: "translate(" + dx * 0.45 + "px," + (dy * 0.45 - 90) + "px) scale(.7) rotate(-14deg)", opacity: 1, offset: 0.5 },
      { transform: "translate(" + dx + "px," + dy + "px) scale(.14) rotate(10deg)", opacity: 0.6 }
    ], { duration: 720, easing: "cubic-bezier(.3,.7,.3,1)" }).onfinish = function () { f.remove(); };
  }
  function latir(n) {
    $$("[data-carrito-abrir]").forEach(function (b) {
      b.classList.remove("is-late"); void b.offsetWidth; b.classList.add("is-late");
      if (reduceMotion || !n || !b.offsetParent) return;
      var m = document.createElement("span"); m.className = "p-mas1"; m.setAttribute("aria-hidden", "true"); m.textContent = "+" + n;
      b.appendChild(m); setTimeout(function () { m.remove(); }, 950);
    });
  }
  var toastEl = $("#toast"), toastT;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg; toastEl.classList.add("is-visible");
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove("is-visible"); }, 2600);
  }
  function confeti(origen) {
    if (reduceMotion) return;
    var cols = L.colores || ["#fff"], n = 70, frag = document.createDocumentFragment(), x0 = origen ? origen.x : innerWidth / 2, y0 = origen ? origen.y : innerHeight * 0.55;
    for (var i = 0; i < n; i++) {
      var d = document.createElement("i"); d.className = "p-confeti";
      d.style.cssText = "left:" + x0 + "px;top:" + y0 + "px;background:" + cols[i % cols.length] + ";width:" + (6 + Math.random() * 6) + "px;height:" + (8 + Math.random() * 10) + "px";
      frag.appendChild(d);
      var ang = Math.random() * Math.PI * 2, v = 120 + Math.random() * 260, dx = Math.cos(ang) * v, dy = Math.sin(ang) * v - 220;
      d.animate([{ transform: "translate(0,0) rotate(0)", opacity: 1 }, { transform: "translate(" + dx + "px," + (dy + 520) + "px) rotate(" + (Math.random() * 900 - 450) + "deg)", opacity: 0 }], { duration: 1400 + Math.random() * 700, easing: "cubic-bezier(.2,.6,.4,1)" }).onfinish = (function (el) { return function () { el.remove(); }; })(d);
    }
    document.body.appendChild(frag);
  }

  /* ---------- aparición al bajar (visible por defecto) ---------- */
  var ioRevelar = null;
  function revelar() {
    document.body.classList.add("js-ready");
    var els = $$("[data-reveal]:not([data-obs])");
    els.forEach(function (e) { e.setAttribute("data-obs", ""); });
    if (!("IntersectionObserver" in window) || reduceMotion) { els.forEach(function (e) { e.classList.add("is-visible"); }); return; }
    if (!ioRevelar) ioRevelar = new IntersectionObserver(function (ents) { ents.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-visible"); ioRevelar.unobserve(en.target); } }); }, { rootMargin: "0px 0px -6% 0px" });
    els.forEach(function (e) { ioRevelar.observe(e); });
    setTimeout(function () { els.forEach(function (e) { if (e.getBoundingClientRect().top < innerHeight) e.classList.add("is-visible"); }); }, 50);
  }

  /* ---------- navidad (se apaga sola) ---------- */
  function navidad() {
    var q = location.search.match(/[?&]navidad=([01])/), on = q ? q[1] === "1" : (L.navidadHasta && Date.now() < new Date(L.navidadHasta + "T00:00:00-03:00").getTime());
    document.documentElement.classList.toggle("navidad", !!on);
    if (!on || reduceMotion) return;
    var cont = document.createElement("div"); cont.className = "nieve"; cont.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 16; i++) { var f = document.createElement("i"); f.style.setProperty("--x", (Math.random() * 100).toFixed(1) + "vw"); f.style.setProperty("--d", (9 + Math.random() * 9).toFixed(1) + "s"); f.style.setProperty("--r", (-Math.random() * 18).toFixed(1) + "s"); f.style.setProperty("--s", (0.5 + Math.random() * 0.8).toFixed(2)); f.style.setProperty("--w", (Math.random() * 40 - 20).toFixed(0) + "px"); cont.appendChild(f); }
    document.body.appendChild(cont);
  }

  /* ---------- instalar como app ---------- */
  var promptInstalar = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); promptInstalar = e; });
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-instalar]"); if (!b) return;
    if (promptInstalar) { promptInstalar.prompt(); promptInstalar.userChoice.finally(function () { promptInstalar = null; }); }
    else if (esIOS) toast("En Safari: tocá Compartir y después «Agregar a inicio»");
    else toast("En Chrome: tocá los tres puntitos ⋮ y elegí «Agregar a la pantalla principal»");
  });
  var esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream, standalone = window.navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
  if (esIOS && !standalone) $$("[data-instalar-ios]").forEach(function (el) { el.hidden = false; });
  if ("serviceWorker" in navigator && location.protocol === "https:") { window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); }); }

  /* ---------- inicio ---------- */
  navidad();
  if (sucursal) elegirSucursal(sucursal); else { pintarEstado(); pintarCarrito(); }
  setInterval(pintarEstado, 30000);
  revelar();
  leerGrupo();

  window.Pedido = {
    money: money, esc: esc, toast: toast, confeti: confeti, agregar: agregar, agregarRapido: agregarRapido, abrirFicha: abrirFicha,
    abrirCarrito: abrirCarrito, cerrarCapa: cerrarCapa, abrirCapa: abrirCapa, estado: estado, textoEstado: textoEstado,
    elegirSucursal: elegirSucursal, sucursal: function () { return sucursal; }, local: localActual, producto: function (id) { return PROD[id]; },
    precio: precioBase, revelar: revelar, flip: flip, volar: volarAlCarrito, vibrar: vibrar, reduceMotion: reduceMotion, repetir: repetir, compartir: compartir
  };
  document.dispatchEvent(new CustomEvent("pedido:listo"));
})();

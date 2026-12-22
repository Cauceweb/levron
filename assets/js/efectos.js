/* Efectos compartidos de las webs de pedidos de Cauce:
   - carruseles con flechas, arrastre con mouse, contador y aviso de que se desliza;
   - videos tipo historias (se reproducen solos sin sonido y se abren a pantalla completa con botón para pedir). */
(function () {
  "use strict";
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ahorro = !!(navigator.connection && navigator.connection.saveData);
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ================= carrusel ================= */
  function carrusel(raiz) {
    if (!raiz || raiz._carrusel) return raiz && raiz._carrusel;
    var pista = $("[data-carrusel-pista]", raiz), prev = $("[data-carrusel-prev]", raiz), next = $("[data-carrusel-next]", raiz);
    var cuenta = $("[data-carrusel-cuenta]", raiz), barra = $("[data-carrusel-barra]", raiz);
    var activo = -1, raf = 0;
    function items() { return Array.prototype.slice.call(pista.children); }
    function centro(el) { return el.offsetLeft + el.offsetWidth / 2 - pista.clientWidth / 2; }
    function cercano(x) {
      var its = items(), mejor = 0, d = Infinity;
      its.forEach(function (el, i) { var dd = Math.abs(centro(el) - x); if (dd < d) { d = dd; mejor = i; } });
      return mejor;
    }
    function maximo() { return Math.max(0, pista.scrollWidth - pista.clientWidth); }
    function indice() {
      var max = maximo(), its = items();
      if (pista.scrollLeft <= 4) return 0;
      if (max > 0 && pista.scrollLeft >= max - 4) return its.length - 1;
      return cercano(pista.scrollLeft);
    }
    /* ancho de un paso: tarjeta + separación */
    function paso() { var its = items(); return its[1] ? its[1].offsetLeft - its[0].offsetLeft : (its[0] ? its[0].offsetWidth : pista.clientWidth); }
    function visibles() { return pista.clientWidth / Math.max(1, paso()); }
    function ir(i) {
      var its = items(); if (!its.length) return;
      i = Math.max(0, Math.min(its.length - 1, i));
      pista.scrollTo({ left: Math.max(0, Math.min(maximo(), centro(its[i]))), behavior: reduce ? "auto" : "smooth" });
    }
    /* en celu (se ve una tarjeta) va de a una; en compu (se ven varias) pasa de a página */
    function mover(dir) {
      var v = visibles();
      if (v < 1.8) { ir(indice() + dir); return; }
      var salto = paso() * Math.max(1, Math.floor(v - 0.6));
      pista.scrollTo({ left: Math.max(0, Math.min(maximo(), pista.scrollLeft + dir * salto)), behavior: reduce ? "auto" : "smooth" });
    }
    function pintar() {
      raf = 0;
      var max = maximo(), x = pista.scrollLeft, its = items();
      if (!its.length) return;
      if (prev) prev.disabled = x <= 4;
      if (next) next.disabled = x >= max - 4;
      raiz.classList.toggle("varios-visibles", visibles() >= 1.8);
      raiz.classList.toggle("sin-desborde", max <= 4);
      if (barra) barra.style.transform = "scaleX(" + Math.min(1, (x + pista.clientWidth) / Math.max(1, pista.scrollWidth)).toFixed(4) + ")";
      var i = indice();
      if (i !== activo) {
        if (its[activo]) its[activo].classList.remove("es-activo");
        activo = i; its[i].classList.add("es-activo");
        if (cuenta) { var t = (i + 1) + " / " + its.length; if (window.Pedido && Pedido.flip) Pedido.flip(cuenta, t); else cuenta.textContent = t; }
        raiz.dispatchEvent(new CustomEvent("carrusel:activo", { detail: { indice: i, item: its[i] } }));
      }
    }
    function pedir() { if (!raf) raf = requestAnimationFrame(pintar); }
    pista.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    window.addEventListener("load", pedir);
    if (prev) prev.addEventListener("click", function () { mover(-1); });
    if (next) next.addEventListener("click", function () { mover(1); });
    pista.addEventListener("keydown", function (e) {
      if (e.target !== pista) return;
      if (e.key === "ArrowRight") { e.preventDefault(); mover(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); mover(-1); }
    });

    /* arrastrar con el mouse (en celu se desliza con el dedo, nativo) */
    var drag = null, bloquear = false;
    pista.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      drag = { x: e.clientX, s: pista.scrollLeft, mov: 0, v: 0, lx: e.clientX, lt: performance.now() };
    });
    window.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x; drag.mov = Math.max(drag.mov, Math.abs(dx));
      if (drag.mov < 6) return;
      if (!pista.classList.contains("arrastrando")) pista.classList.add("arrastrando");
      pista.scrollLeft = drag.s - dx;
      var ahora = performance.now(), dt = ahora - drag.lt;
      if (dt > 0) { drag.v = drag.v * 0.4 + ((e.clientX - drag.lx) / dt) * 0.6; drag.lx = e.clientX; drag.lt = ahora; }
      e.preventDefault();
    });
    window.addEventListener("pointerup", function () {
      if (!drag) return;
      var d = drag; drag = null;
      if (d.mov < 6) return;
      bloquear = true; setTimeout(function () { bloquear = false; }, 80);
      var destino = cercano(pista.scrollLeft - d.v * 260);
      ir(destino);
      var listo = function () { pista.classList.remove("arrastrando"); };
      if ("onscrollend" in window) pista.addEventListener("scrollend", listo, { once: true });
      setTimeout(listo, 650);
    });
    pista.addEventListener("click", function (e) { if (bloquear) { e.preventDefault(); e.stopPropagation(); bloquear = false; } }, true);
    pista.addEventListener("dragstart", function (e) { e.preventDefault(); });

    /* la primera vez que aparece, se corre un poquito para mostrar que se desliza */
    if (!reduce && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (en) {
        if (!en[0].isIntersecting) return; io.disconnect();
        setTimeout(function () {
          if (pista.scrollLeft > 4 || drag || maximo() <= 4) return;
          items().forEach(function (el) { if (el.animate) el.animate([{ translate: "0 0" }, { translate: "-46px 0", offset: 0.42 }, { translate: "0 0" }], { duration: 1050, easing: "cubic-bezier(.45,0,.2,1)" }); });
        }, 500);
      }, { threshold: 0.55 });
      io.observe(pista);
    }
    pintar();
    raiz._carrusel = { ir: ir, indice: indice, actualizar: pedir };
    return raiz._carrusel;
  }

  /* ================= visor de videos (tipo historias) ================= */
  var visor = null, V = { datos: [], i: 0, sonido: true, pausado: false, raf: 0, acum: 0, ult: 0, origen: null, op: null };
  var DUR_FOTO = 7000;
  var ICO = {
    cerrar: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    con: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    sin: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    ant: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    sig: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>'
  };
  var CSS = [
    "html.visor-abierto{overflow:hidden}",
    ".visor{position:fixed;inset:0;z-index:100;display:grid;place-items:center;background:rgba(0,0,0,.94);touch-action:none;opacity:0;transition:opacity .25s}",
    ".visor[hidden]{display:none}.visor.is-abierto{opacity:1}",
    ".visor-caja{position:relative;width:min(100vw,calc(100svh * 9 / 16));height:min(100svh,calc(100vw * 16 / 9));background:#000;overflow:hidden;transform:translateY(24px) scale(.96);transition:transform .4s cubic-bezier(.16,1,.3,1)}",
    ".visor.is-abierto .visor-caja{transform:none}",
    ".visor-medio{position:absolute;inset:0}",
    ".visor-medio img,.visor-medio video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}",
    ".visor-medio img{transition:opacity .3s}.visor-caja.reproduciendo .visor-medio img{opacity:0}",
    ".visor-caja.sin-video .visor-medio img{opacity:1}",
    ".visor-barras{position:absolute;z-index:3;top:10px;left:10px;right:10px;display:flex;gap:4px}",
    ".visor-barras i{flex:1;height:3px;background:rgba(255,255,255,.32);overflow:hidden}",
    ".visor-barras b{display:block;height:100%;background:#fff;transform-origin:0 50%;transform:scaleX(0)}",
    ".visor-cabeza{position:absolute;z-index:4;top:20px;left:12px;right:8px;display:flex;align-items:center;gap:10px;color:#fff}",
    ".visor-avatar{width:36px;height:36px;border-radius:50%;object-fit:cover;background:#fff;flex:none}",
    ".visor-cuenta{margin-right:auto;font-weight:700;font-size:15px;text-shadow:0 1px 3px rgba(0,0,0,.6)}",
    ".visor-cabeza button{width:44px;height:44px;border:0;border-radius:50%;background:rgba(0,0,0,.4);color:#fff;display:grid;place-items:center;cursor:pointer}",
    ".visor-zona{position:absolute;z-index:2;top:76px;bottom:170px;border:0;background:none;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".visor-ant{left:0;width:34%}.visor-sig{right:0;width:66%}",
    ".visor-pie{position:absolute;z-index:3;left:0;right:0;bottom:0;padding:70px 16px calc(18px + env(safe-area-inset-bottom));background:linear-gradient(0deg,rgba(0,0,0,.88) 30%,rgba(0,0,0,0));color:#fff;display:grid;gap:6px}",
    ".visor-titulo{margin:0;font-size:30px;line-height:1}",
    ".visor-texto{margin:0;font-size:15px;line-height:1.35;color:rgba(255,255,255,.86);max-width:44ch}",
    ".visor-acciones{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:6px}",
    ".visor-pedir{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 20px;border:0;cursor:pointer}",
    ".visor-ig{color:#fff;font-weight:700;text-decoration:underline;text-underline-offset:4px;padding:12px 2px}",
    ".visor-pausa{position:absolute;z-index:2;inset:0;margin:auto;width:84px;height:84px;border-radius:50%;background:rgba(0,0,0,.45);color:#fff;display:grid;place-items:center;opacity:0;transform:scale(.8);transition:opacity .2s,transform .2s;pointer-events:none}",
    ".visor-pausa svg{width:38px;height:38px}",
    ".visor-caja.pausado .visor-pausa{opacity:1;transform:none}",
    ".visor-flecha{display:none}",
    "@media (min-width:900px) and (hover:hover){.visor-flecha{display:grid;place-items:center;position:absolute;top:50%;margin-top:-28px;width:56px;height:56px;border-radius:50%;border:2px solid rgba(255,255,255,.4);background:rgba(0,0,0,.5);color:#fff;cursor:pointer}.visor-flecha:hover{border-color:#fff}.visor-flecha[disabled]{opacity:.25;cursor:default}.visor-flecha-ant{left:calc(50% - min(100vw,calc(100svh * 9 / 16)) / 2 - 80px)}.visor-flecha-sig{right:calc(50% - min(100vw,calc(100svh * 9 / 16)) / 2 - 80px)}}",
    "@media (prefers-reduced-motion:reduce){.visor,.visor-caja{transition:none}}"
  ].join("\n");

  function crearVisor() {
    if (visor) return visor;
    var st = document.createElement("style"); st.textContent = CSS; document.head.insertBefore(st, document.head.firstChild);
    visor = document.createElement("div");
    visor.className = "visor"; visor.hidden = true;
    visor.setAttribute("role", "dialog"); visor.setAttribute("aria-modal", "true"); visor.setAttribute("aria-label", "Videos");
    visor.innerHTML =
      '<div class="visor-caja">' +
        '<div class="visor-medio"><img alt="" class="visor-poster"><video class="visor-video" playsinline preload="auto"></video></div>' +
        '<div class="visor-barras" aria-hidden="true"></div>' +
        '<div class="visor-cabeza"><img class="visor-avatar" alt=""><b class="visor-cuenta"></b>' +
          '<button type="button" class="visor-sonido" aria-label="Silenciar">' + ICO.con + "</button>" +
          '<button type="button" class="visor-cerrar" aria-label="Cerrar videos">' + ICO.cerrar + "</button></div>" +
        '<span class="visor-pausa" aria-hidden="true">' + ICO.play + "</span>" +
        '<button type="button" class="visor-zona visor-ant" aria-label="Video anterior"></button>' +
        '<button type="button" class="visor-zona visor-sig" aria-label="Video siguiente"></button>' +
        '<div class="visor-pie"><p class="visor-titulo"></p><p class="visor-texto"></p>' +
          '<div class="visor-acciones"><button type="button" class="visor-pedir"></button><a class="visor-ig" target="_blank" rel="noopener">Ver en Instagram</a></div></div>' +
      "</div>" +
      '<button type="button" class="visor-flecha visor-flecha-ant" aria-label="Video anterior">' + ICO.ant + "</button>" +
      '<button type="button" class="visor-flecha visor-flecha-sig" aria-label="Video siguiente">' + ICO.sig + "</button>";
    document.body.appendChild(visor);
    var video = $(".visor-video", visor), caja = $(".visor-caja", visor);
    video.addEventListener("playing", function () { caja.classList.add("reproduciendo"); });
    video.addEventListener("ended", function () { siguiente(); });
    $(".visor-cerrar", visor).addEventListener("click", cerrarVisor);
    $(".visor-sonido", visor).addEventListener("click", function () { V.sonido = !V.sonido; video.muted = !V.sonido; pintarSonido(); });
    $(".visor-flecha-ant", visor).addEventListener("click", anterior);
    $(".visor-flecha-sig", visor).addEventListener("click", siguiente);
    $(".visor-pedir", visor).addEventListener("click", function () {
      var d = V.datos[V.i], fn = V.op && V.op.alPedir;
      cerrarVisor();
      if (fn && d && d.pedir) setTimeout(function () { fn(d.pedir, d); }, 180);
    });
    /* tocar a los costados pasa de video; mantener apretado pausa */
    var apretado = null;
    $$(".visor-zona", visor).forEach(function (z) {
      z.addEventListener("pointerdown", function (e) {
        var a = { largo: false, fin: false, y: e.clientY, x: e.clientX };
        a.t = setTimeout(function () { a.largo = true; pausar(true); }, 230);
        apretado = a;
      });
      z.addEventListener("click", function () {
        var a = apretado; apretado = null;
        if (!visor.classList.contains("is-abierto")) return;
        if (a) { clearTimeout(a.t); if (a.fin || a.largo) return; }
        if (z.classList.contains("visor-ant")) anterior(); else siguiente();
      });
    });
    window.addEventListener("pointerup", function (e) {
      var a = apretado; if (!a) return;
      clearTimeout(a.t);
      if (a.largo) { pausar(false); a.fin = true; return; }
      /* deslizar hacia abajo cierra */
      if (e.clientY - a.y > 90 && Math.abs(e.clientX - a.x) < 70) { a.fin = true; cerrarVisor(); }
    });
    window.addEventListener("pointercancel", function () { var a = apretado; if (!a) return; clearTimeout(a.t); if (a.largo) pausar(false); apretado = null; });
    visor.addEventListener("click", function (e) { if (e.target === visor) cerrarVisor(); });
    visor.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); cerrarVisor(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); siguiente(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); anterior(); }
      else if (e.key === " " && e.target.tagName !== "BUTTON" && e.target.tagName !== "A") { e.preventDefault(); pausar(!V.pausado); }
      else if (e.key === "Tab") {
        var f = $$("button:not([disabled]):not([hidden]),a[href]", visor).filter(function (x) { return x.offsetParent !== null; });
        if (!f.length) return;
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    });
    document.addEventListener("visibilitychange", function () { if (document.hidden && !visor.hidden) pausar(true); });
    return visor;
  }
  function pintarSonido() {
    var b = $(".visor-sonido", visor);
    b.innerHTML = V.sonido ? ICO.con : ICO.sin;
    b.setAttribute("aria-label", V.sonido ? "Silenciar" : "Activar sonido");
  }
  function pausar(si) {
    V.pausado = si;
    var video = $(".visor-video", visor), d = V.datos[V.i];
    $(".visor-caja", visor).classList.toggle("pausado", si);
    if (d && d.video) { if (si) video.pause(); else video.play().catch(function () {}); }
    V.ult = performance.now();
  }
  function mostrar(i) {
    V.i = i; V.acum = 0; V.ult = performance.now(); V.pausado = false;
    var d = V.datos[i], caja = $(".visor-caja", visor), video = $(".visor-video", visor);
    caja.classList.remove("reproduciendo", "pausado");
    caja.classList.toggle("sin-video", !d.video);
    $$(".visor-barras b", visor).forEach(function (b, k) { b.style.transform = "scaleX(" + (k < i ? 1 : 0) + ")"; });
    $(".visor-poster", visor).src = d.poster;
    $(".visor-titulo", visor).textContent = d.titulo || "";
    $(".visor-texto", visor).textContent = d.texto || "";
    var pb = $(".visor-pedir", visor); pb.hidden = !d.pedir; if (d.pedir) pb.textContent = d.pedir.texto;
    var ig = $(".visor-ig", visor); ig.hidden = !d.ig; if (d.ig) { ig.href = d.ig; ig.textContent = d.video ? "Ver en Instagram" : "Ver el video en Instagram"; }
    $(".visor-flecha-ant", visor).disabled = i === 0;
    $(".visor-flecha-sig", visor).disabled = i === V.datos.length - 1;
    if (d.video) {
      video.src = d.video; video.muted = !V.sonido;
      var p = video.play();
      if (p && p.catch) p.catch(function () { video.muted = true; V.sonido = false; pintarSonido(); video.play().catch(function () {}); });
    } else { video.pause(); video.removeAttribute("src"); video.load(); }
    $(".visor-sonido", visor).hidden = !d.video;
  }
  function tick() {
    V.raf = requestAnimationFrame(tick);
    var d = V.datos[V.i]; if (!d) return;
    var video = $(".visor-video", visor), p = 0, ahora = performance.now();
    if (d.video) p = video.duration ? video.currentTime / video.duration : 0;
    else {
      if (!V.pausado) V.acum += ahora - V.ult;
      p = V.acum / DUR_FOTO;
      if (p >= 1) { siguiente(); return; }
    }
    V.ult = ahora;
    var b = $$(".visor-barras b", visor)[V.i]; if (b) b.style.transform = "scaleX(" + Math.min(1, p).toFixed(4) + ")";
  }
  function siguiente() { if (V.i < V.datos.length - 1) mostrar(V.i + 1); else cerrarVisor(); }
  function anterior() { if (V.i > 0) mostrar(V.i - 1); else mostrar(0); }
  function abrirVisor(datos, i, op) {
    crearVisor();
    V.datos = datos; V.op = op || {}; V.origen = document.activeElement;
    $(".visor-barras", visor).innerHTML = datos.map(function () { return "<i><b></b></i>"; }).join("");
    $(".visor-cuenta", visor).textContent = V.op.cuenta || "";
    $(".visor-avatar", visor).src = V.op.avatar || "";
    visor.setAttribute("aria-label", "Videos de " + (V.op.cuenta || ""));
    visor.hidden = false; document.documentElement.classList.add("visor-abierto");
    requestAnimationFrame(function () { visor.classList.add("is-abierto"); });
    pintarSonido(); mostrar(i);
    cancelAnimationFrame(V.raf); V.raf = requestAnimationFrame(tick);
    setTimeout(function () { $(".visor-cerrar", visor).focus({ preventScroll: true }); }, 60);
    if (V.op.alAbrir) V.op.alAbrir();
  }
  function cerrarVisor() {
    if (!visor || visor.hidden) return;
    cancelAnimationFrame(V.raf);
    var video = $(".visor-video", visor); video.pause();
    visor.classList.remove("is-abierto");
    document.documentElement.classList.remove("visor-abierto");
    setTimeout(function () { visor.hidden = true; video.removeAttribute("src"); video.load(); }, 260);
    if (V.origen && V.origen.focus) V.origen.focus({ preventScroll: true });
    if (V.op && V.op.alCerrar) V.op.alCerrar();
  }

  /* ================= carrusel de videos ================= */
  function reels(raiz, datos, op) {
    op = op || {};
    var pista = $("[data-carrusel-pista]", raiz);
    pista.innerHTML = datos.map(function (d, i) {
      return '<article class="reel" data-i="' + i + '">' +
        '<button type="button" class="reel-boton" aria-label="Ver el video «' + esc(d.titulo) + '»">' +
          '<span class="reel-medio"><img class="reel-poster" src="' + esc(d.poster) + '" alt="" width="540" height="960" loading="lazy" draggable="false"></span>' +
          '<span class="reel-velo" aria-hidden="true"></span>' +
          '<span class="reel-play" aria-hidden="true">' + ICO.play + "</span>" +
          '<span class="reel-info"><b>' + esc(d.titulo) + "</b>" + (d.texto ? "<small>" + esc(d.texto) + "</small>" : "") + "</span>" +
        "</button></article>";
    }).join("");
    var c = carrusel(raiz), visible = false, actual = 0, abierto = false, encima = -1;
    var auto = !reduce && !ahorro;
    /* en compu, el video que tenés abajo del mouse es el que se reproduce */
    pista.addEventListener("pointerover", function (e) {
      if (e.pointerType !== "mouse") return;
      var a = e.target.closest(".reel"); if (!a) return;
      var i = +a.getAttribute("data-i"); if (i !== encima) { encima = i; actualizar(); }
    });
    pista.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse" && encima >= 0) { encima = -1; actualizar(); } });
    function videoDe(i) {
      var art = pista.children[i], d = datos[i]; if (!art || !d.video) return null;
      var v = $("video", art);
      if (!v) {
        v = document.createElement("video");
        v.muted = true; v.setAttribute("muted", ""); v.playsInline = true; v.setAttribute("playsinline", ""); v.loop = true; v.preload = "metadata";
        v.setAttribute("aria-hidden", "true"); v.src = d.video;
        v.addEventListener("playing", function () { art.classList.add("reproduciendo"); });
        $(".reel-medio", art).appendChild(v);
      }
      return v;
    }
    function actualizar() {
      var obj = encima >= 0 ? encima : actual;
      $$("video", pista).forEach(function (v) { var art = v.closest(".reel"); if (+art.getAttribute("data-i") !== obj || !visible || abierto) { v.pause(); } });
      if (!auto || !visible || abierto) return;
      var v = videoDe(obj); if (v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    }
    raiz.addEventListener("carrusel:activo", function (e) { actual = e.detail.indice; actualizar(); });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; actualizar(); }, { threshold: 0.45 }).observe(pista);
    }
    pista.addEventListener("click", function (e) {
      var b = e.target.closest(".reel-boton"); if (!b) return;
      var i = +b.parentNode.getAttribute("data-i");
      abrirVisor(datos, i, {
        cuenta: op.cuenta, avatar: op.avatar, alPedir: op.alPedir,
        alAbrir: function () { abierto = true; actualizar(); },
        alCerrar: function () { abierto = false; actualizar(); }
      });
    });
    return c;
  }

  window.Efectos = { carrusel: carrusel, reels: reels, abrirVisor: abrirVisor, cerrarVisor: cerrarVisor, reduce: reduce };
})();

/* La torre bajonera (Levron): cada capa pasa de un lado al otro; tocás para frenarla
   justo arriba de la anterior. Lo que sobresale se cae. Canvas 2D, sin librerías. */
(function () {
  "use strict";
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var SECUENCIA = ["carne", "cheddar", "bacon", "carne", "cheddar", "crispy", "carne", "cheddar", "huevo", "carne", "bacon", "cheddar", "carne", "crispy"];
  var ALTO = { carne: 22, cheddar: 9, bacon: 11, crispy: 14, huevo: 15, "pan-base": 30 };
  var PISO = 30;

  function azar(semilla) { var s = (semilla * 2654435761) >>> 0 || 7; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s % 10000) / 10000; }; }
  function vibrar(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  function crear(op) {
    var canvas = op.canvas, ctx = canvas.getContext("2d");
    var W = 300, H = 440, dpr = 1;
    var estado = "inicio", capas = [], movil = null, restos = [], textos = [], tapa = null;
    var camY = 0, nivel = 0, seguidas = 0, raf = 0, ult = 0, visible = false, finAvisado = false;

    function medir() {
      var r = canvas.getBoundingClientRect(); if (!r.width) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function anchoBase() { return Math.min(220, W * 0.58); }
    function tope() { return capas[capas.length - 1]; }
    function reiniciar() {
      var w = anchoBase();
      capas = [{ tipo: "pan-base", x: (W - w) / 2, w: w, h: ALTO["pan-base"], y: 0, semilla: 3, golpe: 0 }];
      restos = []; textos = []; tapa = null; nivel = 0; seguidas = 0; camY = 0; finAvisado = false;
      nuevaMovil();
    }
    function nuevaMovil() {
      var t = tope(), tipo = SECUENCIA[nivel % SECUENCIA.length], dir = nivel % 2 ? -1 : 1;
      movil = { tipo: tipo, w: t.w, h: ALTO[tipo], y: t.y + t.h, x: dir > 0 ? -t.w * 0.55 : W - t.w * 0.45, dir: dir, semilla: 11 + nivel * 7, golpe: 0 };
    }
    function velocidad() { return Math.min(430, 150 + nivel * 12); }

    /* ---------- dibujo ---------- */
    function sy(yMundo) { return H - PISO - yMundo + camY; }
    function rr(x, y, w, h, r) { w = Math.max(0.5, w); h = Math.max(0.5, h); r = Math.max(0, Math.min(r, h / 2, w / 2)); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    function capa(c, x, yTop, w, h) {
      var R = azar(c.semilla), g;
      switch (c.tipo) {
        case "pan-base":
          g = ctx.createLinearGradient(0, yTop, 0, yTop + h); g.addColorStop(0, "#f6c477"); g.addColorStop(0.35, "#e9a54f"); g.addColorStop(1, "#b8691f");
          rr(x, yTop, w, h, 12); ctx.fillStyle = g; ctx.fill();
          ctx.fillStyle = "#fbe3b4"; ctx.fillRect(x + 6, yTop, w - 12, 3);
          break;
        case "carne":
          rr(x, yTop, w, h, 10); ctx.fillStyle = "#5a2e16"; ctx.fill();
          ctx.fillStyle = "#7d4524"; rr(x + 3, yTop + 1, w - 6, 5, 3); ctx.fill();
          ctx.fillStyle = "#3a1b0b";
          for (var i = 0; i < Math.max(3, w / 22); i++) { ctx.beginPath(); ctx.ellipse(x + 8 + R() * (w - 16), yTop + 8 + R() * (h - 11), 2 + R() * 3, 1.2 + R(), 0, 0, Math.PI * 2); ctx.fill(); }
          break;
        case "cheddar":
          ctx.fillStyle = "#ffb000"; ctx.fillRect(x - 5, yTop, w + 10, h);
          ctx.fillStyle = "#ffcb3d"; ctx.fillRect(x - 5, yTop, w + 10, 2.5);
          ctx.fillStyle = "#ffb000";
          var n = w > 70 ? 3 : w > 30 ? 2 : 1;
          for (var k = 0; k < n; k++) {
            var dx = x + 6 + R() * Math.max(4, w - 20), dw = 9 + R() * 8, dl = 8 + R() * 12;
            ctx.beginPath(); ctx.moveTo(dx, yTop + h - 1); ctx.lineTo(dx + dw, yTop + h - 1); ctx.quadraticCurveTo(dx + dw * 0.55, yTop + h + dl * 1.2, dx + dw / 2, yTop + h + dl); ctx.quadraticCurveTo(dx + dw * 0.3, yTop + h + dl * 0.8, dx, yTop + h - 1); ctx.fill();
          }
          break;
        case "bacon":
          ctx.fillStyle = "#a5302a"; ctx.beginPath();
          var paso = 10, a = 2.4;
          ctx.moveTo(x - 3, yTop + a);
          for (var px = 0; px <= w + 6; px += paso) ctx.quadraticCurveTo(x - 3 + px + paso / 2, yTop + (px / paso % 2 ? 2 * a : -a), x - 3 + Math.min(px + paso, w + 6), yTop + a);
          for (var qx = w + 6; qx >= 0; qx -= paso) ctx.quadraticCurveTo(x - 3 + qx - paso / 2, yTop + h + (qx / paso % 2 ? a : -a), x - 3 + Math.max(qx - paso, 0), yTop + h);
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = "#ec8a6c"; ctx.lineWidth = 2; ctx.beginPath();
          for (var bx = 0; bx <= w; bx += 6) { var yy = yTop + h * 0.45 + Math.sin(bx / 7 + c.semilla) * 1.6; if (bx) ctx.lineTo(x + bx, yy); else ctx.moveTo(x + bx, yy); }
          ctx.stroke();
          break;
        case "crispy":
          ctx.fillStyle = "#9a5a1c"; rr(x, yTop + 4, w, h - 4, 5); ctx.fill();
          ctx.strokeStyle = "#e6a64a"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
          for (var j = 0; j < Math.max(4, w / 9); j++) { var cx = x + 3 + R() * (w - 6), cy = yTop + 3 + R() * (h - 5), rad = 3 + R() * 4; ctx.beginPath(); ctx.arc(cx, cy, rad, Math.PI * (0.9 + R() * 0.4), Math.PI * (2.1 + R() * 0.5)); ctx.stroke(); }
          break;
        case "huevo":
          ctx.fillStyle = "#fffaf0"; ctx.beginPath(); ctx.ellipse(x + w / 2, yTop + h / 2 + 1, w / 2 + 6, h / 2 + 1, 0, 0, Math.PI * 2); ctx.fill();
          var yx = x + w * (0.35 + R() * 0.3);
          ctx.fillStyle = "#ffae17"; ctx.beginPath(); ctx.ellipse(yx, yTop + h / 2 - 1, Math.min(10, w / 4), 7, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.beginPath(); ctx.ellipse(yx - 3, yTop + h / 2 - 3, 2.6, 1.6, -0.4, 0, Math.PI * 2); ctx.fill();
          break;
        case "pan-tapa":
          g = ctx.createLinearGradient(0, yTop, 0, yTop + h); g.addColorStop(0, "#c8742a"); g.addColorStop(0.6, "#a9561a"); g.addColorStop(1, "#7a3a10");
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, yTop + h);
          ctx.bezierCurveTo(x - 2, yTop + h * 0.25, x + w * 0.18, yTop, x + w / 2, yTop);
          ctx.bezierCurveTo(x + w * 0.82, yTop, x + w + 2, yTop + h * 0.25, x + w, yTop + h);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.beginPath(); ctx.ellipse(x + w * 0.36, yTop + h * 0.3, w * 0.16, h * 0.12, -0.3, 0, Math.PI * 2); ctx.fill();
          break;
      }
    }
    function dibujarCapa(c) {
      var aplast = 1 - 0.22 * (c.golpe || 0), h = c.h * aplast;
      capa(c, c.x, sy(c.y) - h, c.w, h);
    }
    function dibujar() {
      ctx.clearRect(0, 0, W, H);
      /* número grande de capas, de fondo */
      if (estado !== "inicio" && nivel > 0) {
        ctx.save(); ctx.font = "400 " + Math.round(Math.min(150, W * 0.42)) + "px Anton, Impact, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.fillStyle = "rgba(250,152,0,.13)"; ctx.fillText(String(nivel), W / 2, 26); ctx.restore();
      }
      /* la plancha */
      var py = sy(0);
      if (py < H + 4) {
        var g = ctx.createLinearGradient(0, py, 0, py + 26); g.addColorStop(0, "#5c5652"); g.addColorStop(0.12, "#2c2826"); g.addColorStop(1, "#121010");
        ctx.fillStyle = g; ctx.fillRect(0, py, W, Math.max(26, H - py));
        ctx.fillStyle = "rgba(250,152,0,.55)"; ctx.fillRect(0, py, W, 1.5);
        var calor = ctx.createRadialGradient(W / 2, py, 4, W / 2, py, W * 0.55); calor.addColorStop(0, "rgba(250,120,0,.22)"); calor.addColorStop(1, "rgba(250,120,0,0)");
        ctx.fillStyle = calor; ctx.fillRect(0, py - W * 0.3, W, W * 0.3);
      }
      /* sombra en el piso */
      var b = capas[0];
      ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(b.x + b.w / 2, sy(0) + 6, b.w * 0.62, 7, 0, 0, Math.PI * 2); ctx.fill();
      capas.forEach(dibujarCapa);
      if (movil && estado !== "fin") {
        /* guía: dónde cae */
        ctx.fillStyle = "rgba(250,152,0,.16)"; ctx.fillRect(movil.x, sy(movil.y) - movil.h, movil.w, movil.h);
        dibujarCapa(movil);
      }
      if (tapa) { var th = tapa.h * (1 - 0.18 * tapa.golpe); capa({ tipo: "pan-tapa", semilla: 5 }, tapa.x, sy(tapa.y) - th, tapa.w, th); }
      restos.forEach(function (r) {
        ctx.save(); ctx.translate(r.x + r.w / 2, sy(r.y) - r.h / 2); ctx.rotate(r.rot); ctx.globalAlpha = Math.max(0, r.alfa);
        capa(r, -r.w / 2, -r.h / 2, r.w, r.h); ctx.restore();
      });
      textos.forEach(function (t) {
        ctx.save(); ctx.globalAlpha = Math.max(0, t.vida); ctx.font = "400 " + t.tam + "px Anton, Impact, sans-serif"; ctx.textAlign = "center";
        ctx.lineWidth = 5; ctx.strokeStyle = "#000"; ctx.strokeText(t.txt, t.x, sy(t.y)); ctx.fillStyle = t.color; ctx.fillText(t.txt, t.x, sy(t.y)); ctx.restore();
      });
    }

    /* ---------- lógica ---------- */
    function paso(dt) {
      if (estado === "jugando" && movil) {
        movil.x += movil.dir * velocidad() * dt;
        var min = -movil.w * 0.6, max = W - movil.w * 0.4;
        if (movil.x > max) { movil.x = max; movil.dir = -1; } else if (movil.x < min) { movil.x = min; movil.dir = 1; }
      }
      var t = tope(), obj = objetivoCam();
      camY += (obj - camY) * Math.min(1, dt * 5);
      if (Math.abs(obj - camY) < 0.5) camY = obj;
      capas.forEach(function (c) { if (c.golpe) c.golpe = Math.max(0, c.golpe - dt * 6); });
      for (var i = restos.length - 1; i >= 0; i--) {
        var r = restos[i]; r.vy -= 1500 * dt; r.y += r.vy * dt; r.x += r.vx * dt; r.rot += r.vr * dt; if (sy(r.y) > H + 120) restos.splice(i, 1);
      }
      for (var k = textos.length - 1; k >= 0; k--) { textos[k].y += 40 * dt; textos[k].vida -= dt * 1.1; if (textos[k].vida <= 0) textos.splice(k, 1); }
      if (tapa) {
        var suelo = t.y + t.h;
        if (tapa.y > suelo || tapa.vy > 0) { tapa.vy -= 1700 * dt; tapa.y += tapa.vy * dt; if (tapa.y <= suelo) { tapa.y = suelo; if (Math.abs(tapa.vy) > 160) { tapa.vy = -tapa.vy * 0.28; tapa.golpe = 1; vibrar(14); } else { tapa.vy = 0; } } }
        tapa.golpe = Math.max(0, tapa.golpe - dt * 5);
        if (tapa.vy === 0 && tapa.y === suelo && !finAvisado) { finAvisado = true; setTimeout(function () { if (op.alTerminar) op.alTerminar(nivel); }, 280); }
      }
    }
    function bucle(ahora) {
      raf = 0;
      var dt = Math.min(0.05, (ahora - (ult || ahora)) / 1000); ult = ahora;
      paso(dt); dibujar();
      var vivo = estado === "jugando" || restos.length || textos.length || (tapa && !finAvisado) || camMoviendo();
      if (visible && vivo) raf = requestAnimationFrame(bucle); else ult = 0;
    }
    function objetivoCam() { var t = tope(), techo = t.y + t.h + (movil && estado === "jugando" ? movil.h : 0) + (tapa ? 50 : 0); return Math.max(0, techo - (H - PISO - H * 0.42)); }
    function camMoviendo() { return Math.abs(objetivoCam() - camY) > 0.5; }
    function arrancar() { if (!raf && visible) { ult = 0; raf = requestAnimationFrame(bucle); } }
    function texto(txt, x, y, color, tam) { textos.push({ txt: txt, x: x, y: y, color: color || "#FA9800", tam: tam || 30, vida: 1 }); }

    function soltar() {
      if (estado === "inicio") { empezar(); return; }
      if (estado !== "jugando" || !movil) return;
      var t = tope(), a = Math.max(movil.x, t.x), b = Math.min(movil.x + movil.w, t.x + t.w), solape = b - a;
      if (solape <= 3) {
        restos.push({ tipo: movil.tipo, x: movil.x, w: movil.w, h: movil.h, y: movil.y, vx: movil.dir * 90, vy: 60, rot: 0, vr: movil.dir * 2.8, semilla: movil.semilla, alfa: 1 });
        movil = null; terminar(); arrancar(); return;
      }
      var perfecta = Math.abs(movil.x - t.x) < 5;
      if (perfecta) {
        movil.x = t.x; movil.w = t.w; seguidas++;
        if (seguidas >= 3 && t.w < anchoBase()) { var nw = Math.min(anchoBase(), t.w + 16); movil.x = t.x - (nw - t.w) / 2; movil.w = nw; }
        texto(seguidas > 1 ? "¡PERFECTA x" + seguidas + "!" : "¡PERFECTA!", t.x + t.w / 2, movil.y + movil.h + 10, "#FFC061", seguidas > 1 ? 32 : 28);
      } else {
        seguidas = 0;
        var izq = movil.x < t.x, cw = movil.w - solape;
        restos.push({ tipo: movil.tipo, x: izq ? movil.x : b, w: cw, h: movil.h, y: movil.y, vx: izq ? -70 : 70, vy: 40, rot: 0, vr: izq ? -2.6 : 2.6, semilla: movil.semilla + 1, alfa: 1 });
        movil.x = a; movil.w = solape;
      }
      capas.push({ tipo: movil.tipo, x: movil.x, w: movil.w, h: movil.h, y: movil.y, semilla: movil.semilla, golpe: 1 });
      nivel++;
      vibrar(perfecta ? [10, 40, 10] : 9);
      if (op.alCapa) op.alCapa(nivel, perfecta);
      nuevaMovil(); arrancar();
    }
    function terminar() {
      estado = "fin";
      var t = tope(), w = Math.max(44, t.w + 6);
      tapa = { x: t.x + t.w / 2 - w / 2, w: w, h: Math.min(46, Math.max(22, w * 0.34)), y: t.y + t.h + 240, vy: 0, golpe: 0 };
      vibrar([20, 50, 30]);
    }
    function empezar() {
      medir(); reiniciar(); estado = "jugando";
      if (op.alEmpezar) op.alEmpezar();
      arrancar();
    }
    function pintarQuieto() { medir(); if (estado === "inicio") reiniciar(); dibujar(); }

    canvas.addEventListener("click", soltar);
    canvas.addEventListener("keydown", function (e) { if (e.key === " " || e.key === "Enter") { e.preventDefault(); soltar(); } });
    window.addEventListener("resize", function () { var w0 = W; medir(); if (estado === "inicio" || Math.abs(W - w0) > 40) { if (estado !== "jugando") { reiniciar(); } } dibujar(); });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) { if (estado === "inicio") pintarQuieto(); arrancar(); } }, { rootMargin: "60px" }).observe(canvas);
    } else { visible = true; }
    if (document.fonts && document.fonts.load) document.fonts.load('400 30px "Anton"').then(function () { if (estado === "inicio") pintarQuieto(); }).catch(function () {});
    pintarQuieto();
    return { empezar: empezar, soltar: soltar, estado: function () { return estado; }, reduce: reduce };
  }

  window.Torre = { crear: crear };
})();

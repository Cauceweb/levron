/* Hamburguesa 3D de Levron: se arma capa por capa, se gira arrastrando y se abre al tocarla.
   Un solo lienzo WebGL que se muda entre el inicio y la ficha del producto.
   Todo es procedural: las texturas se dibujan una vez con canvas 2D y, igual que las formas, se reutilizan. */
import * as THREE from "./three.module.min.js";

const ALTO = { "pan-base": 0.3, carne: 0.2, cheddar: 0.035, bacon: 0.07, crispy: 0.15, huevo: 0.1, "pan-tapa": 0.74 };
const TAU = Math.PI * 2;

function semilla(n) { let s = n * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const suave = (a, b, v) => { const t = limitar((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ---------- caché: cada textura, material y forma se crea una sola vez ---------- */
const CACHE = new Map();
function unaVez(clave, hacer) { if (!CACHE.has(clave)) CACHE.set(clave, hacer()); return CACHE.get(clave); }

/* ---------- ruido suave 3D (-1 a 1) para deformar las formas ---------- */
const TABLA = new Float32Array(4096);
{ const r = semilla(5); for (let i = 0; i < 4096; i++) TABLA[i] = r() * 2 - 1; }
function ruido(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let u = x - xi, v = y - yi, w = z - zi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const x0 = xi & 15, x1 = (xi + 1) & 15, y0 = (yi & 15) << 4, y1 = ((yi + 1) & 15) << 4, z0 = (zi & 15) << 8, z1 = ((zi + 1) & 15) << 8;
  const a = TABLA[x0 | y0 | z0], b = TABLA[x1 | y0 | z0], c = TABLA[x0 | y1 | z0], d = TABLA[x1 | y1 | z0];
  const e = TABLA[x0 | y0 | z1], f = TABLA[x1 | y0 | z1], g = TABLA[x0 | y1 | z1], h = TABLA[x1 | y1 | z1];
  const p = a + (b - a) * u, q = c + (d - c) * u, s = e + (f - e) * u, t = g + (h - g) * u;
  const m = p + (q - p) * v, n = s + (t - s) * v;
  return m + (n - m) * w;
}

/* ---------- superficie de anillos cerrados: sin costura ni polo pellizcado ----------
   f(i, ángulo, o) llena o.{x,y,z,u,v,c}. "ini"/"fin": el primer/último anillo es un solo punto. */
function superficie(n, seg, f, { ini = false, fin = false, invertir = false } = {}) {
  const P = [], U = [], C = [], I = [], base = [], o = { x: 0, y: 0, z: 0, u: 0, v: 0, c: 1 };
  for (let i = 0; i < n; i++) {
    base.push(P.length / 3);
    const cant = (ini && i === 0) || (fin && i === n - 1) ? 1 : seg;
    for (let j = 0; j < cant; j++) {
      o.c = 1; f(i, j / seg * TAU, o);
      P.push(o.x, o.y, o.z); U.push(o.u, o.v); C.push(o.c, o.c, o.c);
    }
  }
  const tri = (a, b, c) => { if (invertir) I.push(a, c, b); else I.push(a, b, c); };
  for (let i = 0; i < n - 1; i++) {
    const pa = ini && i === 0, pb = fin && i === n - 2;
    for (let j = 0; j < seg; j++) {
      const k = (j + 1) % seg, a0 = base[i] + (pa ? 0 : j), a1 = base[i] + (pa ? 0 : k), b0 = base[i + 1] + (pb ? 0 : j), b1 = base[i + 1] + (pb ? 0 : k);
      if (!pa) tri(a0, a1, b0);
      if (!pb) tri(a1, b1, b0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}

/* ---------- herramientas para dibujar texturas ---------- */
function lienzo(w, h = w, fondo) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.imageSmoothingQuality = "high";
  if (fondo) { x.fillStyle = fondo; x.fillRect(0, 0, w, h); }
  return x;
}
function textura(x, color, repetir) {
  const t = new THREE.CanvasTexture(x.canvas);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const grano = () => unaVez("grano", () => {
  const x = lienzo(64), d = x.createImageData(64, 64), r = semilla(17);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = r() * 255; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); return x.canvas;
});
// una octava de ruido: se estira un pedacito del grano sobre todo el lienzo
function octava(x, celdas, alfa, modo = "overlay", corr = 0) {
  const { width: w, height: h } = x.canvas;
  x.save(); x.globalCompositeOperation = modo; x.globalAlpha = alfa;
  x.drawImage(grano(), corr, corr, celdas, Math.max(1, celdas * h / w), 0, 0, w, h); x.restore();
}
const mancha = color => unaVez("mancha" + color, () => {
  const x = lienzo(48), g = x.createRadialGradient(24, 24, 0, 24, 24, 24), c = new THREE.Color(color).getStyle().replace("rgb(", "").replace(")", "");
  g.addColorStop(0, `rgba(${c},1)`); g.addColorStop(0.45, `rgba(${c},.75)`); g.addColorStop(1, `rgba(${c},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 48, 48); return x.canvas;
});
function poner(x, color, cx, cy, rx, ry = rx, giro = 0, alfa = 1) {
  const c = Math.cos(giro), s = Math.sin(giro);
  x.globalAlpha = alfa; x.setTransform(c, s, -s, c, cx, cy);
  x.drawImage(mancha(color), -rx, -ry, rx * 2, ry * 2);
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
}
function radial(x, paradas) {
  const m = x.canvas.width / 2, g = x.createRadialGradient(m, m, 0, m, m, m);
  paradas.forEach(p => g.addColorStop(p[0], p[1])); x.fillStyle = g; x.fillRect(0, 0, m * 2, m * 2);
}

/* ---------- pan de papa ---------- */
// el mapa se proyecta desde arriba usando el largo del perfil: centro tostado, borde claro
const texPan = () => unaVez("texPan", () => {
  const T = 512, r = semilla(21), x = lienzo(T), b = lienzo(T, T, "#808080");
  radial(x, [[0, "#b87638"], [0.3, "#c1803f"], [0.55, "#cc914c"], [0.72, "#d7a35f"], [0.84, "#e3bb80"], [0.92, "#efd3a3"], [1, "#edd2a4"]]);
  for (let i = 0; i < 46; i++) { const s = 24 + r() * 60; poner(x, r() < 0.5 ? "#a65a1c" : "#e0a456", r() * T, r() * T, s, s * (0.5 + r() * 0.5), r() * 3, 0.13); }
  octava(x, 10, 0.13); octava(x, 30, 0.09, "overlay", 9); octava(x, 64, 0.07);
  for (let i = 0; i < 260; i++) { const s = 1.2 + r() * 2.4; poner(x, r() < 0.65 ? "#8a4715" : "#f0c582", r() * T, r() * T, s, s, 0, 0.25 + r() * 0.25); }
  octava(b, 14, 0.35); octava(b, 40, 0.16, "overlay", 7);
  for (let i = 0; i < 200; i++) { const s = 2 + r() * 4; poner(b, "#505050", r() * T, r() * T, s, s, 0, 0.3); }
  return { map: textura(x, true), bumpMap: textura(b) };
});
const texMiga = () => unaVez("texMiga", () => {
  const T = 512, r = semilla(33), x = lienzo(T), b = lienzo(T, T, "#a0a0a0");
  radial(x, [[0, "#dfae68"], [0.6, "#e6ba78"], [0.86, "#efd29c"], [0.95, "#e8c084"], [1, "#e6bd80"]]);
  for (let i = 0; i < 70; i++) { const s = 14 + r() * 40; poner(x, r() < 0.65 ? "#b8702c" : "#f8e4b8", r() * T, r() * T, s, s * (0.5 + r() * 0.5), r() * 3, 0.3); }
  octava(x, 24, 0.2); octava(x, 64, 0.16); octava(b, 50, 0.35);
  for (let i = 0; i < 620; i++) {
    const px = r() * T, py = r() * T, s = 1.6 + r() * r() * 8, e = 0.5 + r() * 0.5, a = r() * 3;
    poner(x, "#fbeccb", px + 1, py + 1.4, s * 1.25, s * e * 1.25, a, 0.4); poner(x, "#a5682d", px, py, s, s * e, a, 0.6);
    poner(b, "#101010", px, py, s * 1.2, s * e * 1.2, a, 0.8);
  }
  return { map: textura(x, true), bumpMap: textura(b) };
});
const matPan = () => unaVez("matPan", () => new THREE.MeshPhysicalMaterial({ ...texPan(), bumpScale: 2.6, vertexColors: true, roughness: 0.66, clearcoat: 0.5, clearcoatRoughness: 0.2 }));
const matMiga = () => unaVez("matMiga", () => new THREE.MeshStandardMaterial({ ...texMiga(), bumpScale: 4, vertexColors: true, roughness: 0.95 }));

function pan(tapa) {
  const [cascara, miga] = unaVez("pan" + tapa, () => {
    const puntos = tapa
      ? [[0, 0.74], [0.25, 0.727], [0.5, 0.675], [0.73, 0.575], [0.9, 0.43], [1.005, 0.27], [1.04, 0.145], [1.025, 0.055], [0.97, 0.008], [0.9, 0]]
      : [[0, 0], [0.5, 0], [0.8, 0.004], [0.93, 0.04], [1.0, 0.115], [1.02, 0.19], [1.0, 0.25], [0.955, 0.288]];
    const N = tapa ? 40 : 30, p = new THREE.SplineCurve(puntos.map(q => new THREE.Vector2(...q))).getSpacedPoints(N - 1), z0 = tapa ? 3.3 : 8.1;
    const casc = superficie(N, 112, (i, th, o) => {
      const c = Math.cos(th), s = Math.sin(th), q = p[i], f = i / (N - 1), lado = suave(0.45, 0.75, f);
      const bulto = ruido(c * 1.3 + 4, q.y * 2, s * 1.3 + z0), fino = ruido(c * 3.4, q.y * 5 + 3, s * 3.4 + z0);
      const k = 1 + lado * (bulto * 0.03 + fino * 0.012);
      o.x = q.x * c * k; o.z = q.x * s * k;
      o.y = q.y + (tapa ? suave(0.05, 0.5, q.y) * (0.022 * ruido(q.x * c * 1.6 + 2, 1, q.x * s * 1.6 + z0) + 0.009 * ruido(q.x * c * 4, 5, q.x * s * 4 + z0)) : 0);
      // la base usa la zona clara del mismo mapa en los costados
      const rho = (tapa ? f : f < 0.62 ? f * 0.95 : 0.59 + (f - 0.62) * 1.02) * 0.495;
      o.u = 0.5 + c * rho; o.v = 0.5 + s * rho;
      o.c = tapa ? 0.5 + 0.5 * suave(-0.01, 0.13, q.y) : (0.55 + 0.45 * suave(0.0, 0.13, q.y)) * (1 - 0.22 * suave(0.2, 0.29, q.y));
    }, { ini: true, invertir: !tapa });
    const M = 12, R = tapa ? 0.93 : 0.968;
    const mig = superficie(M, 72, (i, th, o) => {
      const f = i / (M - 1), c = Math.cos(th), s = Math.sin(th), k = R * f * (1 + 0.012 * ruido(c * 5, 2, s * 5));
      o.x = c * k; o.z = s * k; o.u = 0.5 + c * f * 0.495; o.v = 0.5 + s * f * 0.495;
      const h = ruido(o.x * 5, 7, o.z * 5) * 0.012 * (1 - f * f);
      o.y = tapa ? 0.004 + h : 0.301 + h - 0.017 * suave(0.88, 1, f);
    }, { ini: true, invertir: tapa });
    return [casc, mig];
  });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(cascara, matPan()), new THREE.Mesh(miga, matMiga()));
  return g;
}

/* ---------- carne smash ---------- */
const texCarne = () => unaVez("texCarne", () => {
  const T = 512, r = semilla(41), x = lienzo(T, T, "#3a1d10"), b = lienzo(T, T, "#303030");
  const tonos = ["#33190f", "#54301f", "#6a4029", "#7b4d34", "#8d5c40", "#40241a"];
  for (let i = 0; i < 950; i++) { // cada granito de carne picada, repetido en los bordes para que el mapa empalme
    const px = r() * T, py = r() * T, s = 7 + r() * r() * 17, e = 0.5 + r() * 0.45, a = r() * 3.14, t = tonos[(r() * tonos.length) | 0], al = 0.55 + r() * 0.4, h = r() < 0.5 ? "#ffffff" : "#b0b0b0";
    const xs = px < 26 ? [px, px + T] : px > T - 26 ? [px, px - T] : [px], ys = py < 26 ? [py, py + T] : py > T - 26 ? [py, py - T] : [py];
    for (const qx of xs) for (const qy of ys) {
      poner(b, "#000000", qx, qy, s * 1.25, s * e * 1.35, a, 0.6); poner(b, h, qx, qy, s, s * e, a, 0.75);
      poner(x, "#160803", qx + 1, qy + 2, s * 1.2, s * e * 1.3, a, 0.5); poner(x, t, qx, qy, s, s * e, a, al);
    }
  }
  octava(x, 64, 0.22); octava(b, 64, 0.25);
  return { map: textura(x, true, true), bumpMap: textura(b, false, true) };
});
const matCarne = () => unaVez("matCarne", () => new THREE.MeshStandardMaterial({ ...texCarne(), bumpScale: 5, vertexColors: true, roughness: 0.52 }));

function carne(v) {
  const geo = unaVez("carne" + v, () => {
    const z0 = v * 5.7 + 1, SUP = 19, LADO = 12, ABA = 3, N = SUP + LADO + ABA;
    return superficie(N, 150, (i, th, o) => {
      const c = Math.cos(th), s = Math.sin(th);
      let r, y, rho, lado = 0, a = 0;
      if (i < SUP) { r = 0.93 * i / (SUP - 1); y = 0.195; rho = r; }
      else if (i < SUP + LADO) { a = Math.PI * (0.5 - (i - SUP + 1) / LADO); lado = Math.cos(a); r = 0.93 + 0.075 * lado; y = 0.1 + 0.095 * Math.sin(a); rho = 0.93 + (i - SUP + 1) / LADO * 0.24; }
      else { r = 0.93 - (i - SUP - LADO + 1) * 0.12; y = 0.005; rho = 1.17 + (0.93 - r); }
      const peso = suave(0.35, 0.95, r);
      const orilla = 0.06 * ruido(c * 2.1, z0, s * 2.1) + 0.035 * ruido(c * 6, z0 + 3, s * 6) + 0.018 * ruido(c * 15, z0, s * 15);
      const encaje = Math.max(0, ruido(c * 11, z0 + 6, s * 11)) * 0.065 * Math.exp(-Math.pow((a + 0.55) / 0.4, 2)) * (lado ? 1 : 0);
      let R = r + orilla * peso + encaje;
      R += lado * (0.035 * ruido(c * 9, y * 16 + z0, s * 9) + 0.022 * ruido(c * 20, y * 30, s * 20 + z0));
      o.x = c * R; o.z = s * R;
      o.y = y + (i < SUP + 2 ? 0.02 * ruido(o.x * 5, z0, o.z * 5) + 0.018 * ruido(o.x * 13, z0 + 2, o.z * 13) - 0.02 * peso : lado * 0.018 * ruido(c * 10, z0 + 9, s * 10));
      o.u = c * rho * 0.72 + v * 0.31; o.v = s * rho * 0.72 + v * 0.17;
      const parche = ruido(o.x * 3 + 7, z0, o.z * 3);
      o.c = (i < SUP ? 1.25 : 0.85 + 0.55 * lado) * (1 + parche * 0.35) * (1 - encaje * 4);
    }, { ini: true });
  });
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, matCarne())); return g;
}

/* ---------- cheddar derretido ---------- */
const texCheddar = () => unaVez("texCheddar", () => {
  const T = 256, r = semilla(55), x = lienzo(T, T, "#fbb204"), b = lienzo(T, T, "#808080");
  for (let i = 0; i < 60; i++) { const s = 12 + r() * 34; poner(x, r() < 0.5 ? "#fabb10" : "#e59200", r() * T, r() * T, s, s * (0.4 + r() * 0.6), r() * 3, 0.28); }
  for (let i = 0; i < 50; i++) { const s = 1 + r() * 2.5; poner(x, "#d87a00", r() * T, r() * T, s, s, 0, 0.35); }
  octava(b, 9, 0.6); octava(b, 26, 0.25, "overlay", 5);
  return { map: textura(x, true), bumpMap: textura(b) };
});
const matCheddar = () => unaVez("matCheddar", () => new THREE.MeshPhysicalMaterial({ ...texCheddar(), bumpScale: 3, vertexColors: true, roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.14, emissive: "#ff9a00", emissiveIntensity: 0.05 }));

function cheddar(v) {
  const geo = unaVez("cheddar" + v, () => {
    const r = semilla(v * 37 + 31), z0 = v * 4.3 + 2, SEG = 190, gotas = [], giro = r() * 1.5;
    const nG = 6 + v % 2;
    for (let k = 0; k < nG; k++) gotas.push({ a: (k + r() * 0.7) / nG * TAU, w: 0.085 + r() * 0.08, l: 0.08 + r() * 0.2 });
    // perfil de la caída para cada ángulo
    const caida = th => {
      const c = Math.cos(th), s = Math.sin(th);
      let g = 0; for (const q of gotas) { const d = Math.atan2(Math.sin(th - q.a), Math.cos(th - q.a)) / q.w; g += q.l * (0.72 * Math.exp(-d * d * d * d) + 0.28 * Math.exp(-d * d * 0.4)); } // punta redonda y base ancha
      const L = limitar(0.035 + 0.12 * ruido(c * 2.2, z0, s * 2.2) + 0.13 * Math.pow(Math.abs(Math.cos(2 * th + giro)), 3) + g, 0.03, 0.4);
      return { L, g: Math.min(1, g / 0.2), borde: 0.95 + 0.15 * suave(0.03, 0.17, L) + 0.015 * ruido(c * 5, z0, s * 5) };
    };
    const memo = new Map(), TAPA = 13, ESQ = 4, BAJA = 10, PUNTA = 5, N = TAPA + ESQ + BAJA + PUNTA + 3;
    return superficie(N, SEG, (i, th, o) => {
      let q = memo.get(th); if (!q) memo.set(th, q = caida(th));
      const c = Math.cos(th), s = Math.sin(th), rc = Math.min(0.055, q.L), e = 0.03 + 0.035 * q.g;
      const panza = p => q.borde + 0.028 * q.g * suave(0.2, 1, p) + 0.018 * ruido(c * 4, p * 1.5 + z0, s * 4) * p;
      let R, y;
      const yB = 0.035 - q.L;
      if (i < TAPA) { R = (q.borde - rc) * i / (TAPA - 1); y = 0.035; }
      else if (i < TAPA + ESQ) { const a = (i - TAPA + 1) / ESQ * Math.PI / 2; R = q.borde - rc + rc * Math.sin(a); y = 0.035 - rc + rc * Math.cos(a); }
      else if (i < TAPA + ESQ + BAJA) { const p = (i - TAPA - ESQ + 1) / BAJA; R = panza(p); y = 0.035 - rc - p * (q.L - rc); }
      else if (i < N - 3) { const a = (i - TAPA - ESQ - BAJA + 1) / PUNTA * Math.PI; R = panza(1) - e / 2 + e / 2 * Math.cos(a); y = yB - e * 0.6 * Math.sin(a); }
      else { const p = (i - N + 4) / 3; R = panza(1 - p) - e - p * 0.05; y = yB + p * Math.max(0, q.L - 0.045); }
      o.x = c * R; o.z = s * R;
      const arriba = 1 - suave(0.0, 0.1, 0.035 - y);
      o.y = y + arriba * (0.02 * ruido(o.x * 2.6, z0, o.z * 2.6) + 0.014 * ruido(o.x * 6, z0 + 4, o.z * 6));
      const rho = Math.min(0.49, (R + Math.max(0, 0.035 - y)) * 0.34);
      o.u = 0.5 + c * rho; o.v = 0.5 + s * rho;
      o.c = i >= N - 3 ? 0.5 : i >= N - 3 - PUNTA ? 0.86 : 1;
    }, { ini: true });
  });
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, matCheddar())); return g;
}

/* ---------- bacon ---------- */
const texBacon = () => unaVez("texBacon", () => {
  const W = 512, H = 128, r = semilla(63), x = lienzo(W, H, "#8a2f1c"), b = lienzo(W, H, "#707070");
  for (let i = 0; i < 60; i++) poner(x, r() < 0.55 ? "#5e180d" : "#b04a30", r() * W, r() * H, 20 + r() * 50, 4 + r() * 10, (r() - 0.5) * 0.3, 0.45);
  // vetas de grasa a lo largo, de ancho irregular
  [[0.16, 15], [0.37, 6], [0.56, 19], [0.78, 7], [0.93, 13]].forEach(([y0, a]) => {
    const f = r() * 6, f2 = r() * 6;
    for (let px = -8; px < W + 8; px += 5) {
      const py = y0 * H + Math.sin(px * 0.016 + f) * 7 + Math.sin(px * 0.047 + f2) * 3, gr = a * (0.55 + 0.45 * Math.sin(px * 0.028 + f2)) + 1.5;
      poner(x, r() < 0.7 ? "#e7b083" : "#cf8355", px, py, 12, gr, 0, 0.55); poner(b, "#e8e8e8", px, py, 12, gr, 0, 0.4);
    }
  });
  const g = x.createLinearGradient(0, 0, 0, H); // bordes tostados
  g.addColorStop(0, "rgba(58,16,6,.95)"); g.addColorStop(0.13, "rgba(80,24,8,0)"); g.addColorStop(0.87, "rgba(80,24,8,0)"); g.addColorStop(1, "rgba(58,16,6,.95)");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (const px of [0, W]) for (let i = 0; i < 14; i++) poner(x, "#45130a", px, i * 10, 16 + r() * 22, 12, 0, 0.7);
  octava(x, 60, 0.28); octava(b, 40, 0.45);
  return { map: textura(x, true), bumpMap: textura(b) };
});
const matBacon = () => unaVez("matBacon", () => new THREE.MeshStandardMaterial({ ...texBacon(), bumpScale: 3, vertexColors: true, roughness: 0.34 }));

function bacon(v) {
  const geos = [0, 1].map(k => unaVez("bacon" + k, () => {
    const N = 60, z0 = k * 6 + 3, largo = k ? 2.2 : 2.3;
    return superficie(N, 10, (i, a, o) => {
      const f = i / (N - 1), x = (f - 0.5) * largo, t = Math.cos(a), cerca = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(f * 2 - 1), 14)), 0.5);
      const ancho = (0.19 + 0.03 * ruido(x * 3, z0, t > 0 ? 2 : 9) + 0.014 * ruido(x * 11, z0, t > 0 ? 5 : 1)) * cerca;
      const fuera = Math.max(0, Math.abs(x) - 1.0);
      o.x = x; o.z = t * ancho + 0.035 * Math.sin(x * 2.6 + z0);
      o.y = 0.036 * Math.sin(x * 9.5 + z0 + t * 0.7) + 0.013 * Math.sin(x * 21 + t * 2) + 0.022 * ruido(x * 5, z0, t * 1.5) + Math.sin(a) * 0.014 * cerca - fuera * 0.45;
      o.u = f; o.v = 0.5 + 0.49 * t; o.c = Math.sin(a) < -0.1 ? 0.75 : 1;
    }, { ini: true, fin: true, invertir: true });
  }));
  const g = new THREE.Group();
  [[0, 0.38, 0.30, 0.055], [1, 0.30, -0.36, 0.06], [1, -0.98, 0.34, 0.085], [0, -1.08, -0.32, 0.09]].forEach(([k, giro, lado, y]) => {
    const m = new THREE.Mesh(geos[k], matBacon()), a = giro + v * 0.5;
    m.rotation.y = a; m.position.set(Math.sin(a) * lado, y, Math.cos(a) * lado); g.add(m);
  });
  return g;
}

/* ---------- cebolla crispy ---------- */
const texCrispy = () => unaVez("texCrispy", () => {
  const T = 256, r = semilla(77), x = lienzo(T, T, "#c07a2a"), b = lienzo(T, T, "#707070");
  for (let i = 0; i < 260; i++) {
    const px = r() * T, py = r() * T, s = 5 + r() * 15, e = 0.4 + r() * 0.6, q = r();
    poner(x, q < 0.4 ? "#7a3b10" : q < 0.75 ? "#dba04a" : "#f0c47a", px, py, s, s * e, r() * 3, 0.5);
    poner(b, q < 0.4 ? "#202020" : "#e0e0e0", px, py, s * 0.8, s * e * 0.8, 0, 0.5);
  }
  octava(x, 64, 0.3); octava(b, 64, 0.4);
  return { map: textura(x, true, true), bumpMap: textura(b, false, true) };
});
const matCrispy = () => unaVez("matCrispy", () => new THREE.MeshStandardMaterial({ ...texCrispy(), bumpScale: 4, vertexColors: true, roughness: 0.42 }));

function crispy(v) {
  const r = semilla(v * 29 + 71), FORMAS = 5, CADA = 16, o3 = new THREE.Object3D(), g = new THREE.Group(), color = new THREE.Color();
  const tonos = ["#ffffff", "#f0d2a8", "#d8ac7c", "#fff0d0", "#c08e62"];
  for (let k = 0; k < FORMAS; k++) {
    const geo = unaVez("crispy" + k, () => {
      // tira finita: un arco abierto e irregular, con el ancho que se retuerce
      const N = 22, q = semilla(k * 17 + 5), radio = 0.13 + q() * 0.13, vuelta = [5.2, 3.4, 2.2, 4.4, 1.5][k], oval = 0.55 + q() * 0.4, z0 = k * 3.1;
      const centro = f => { const a = f * vuelta, R = radio * (1 + 0.35 * ruido(f * 4, z0, 1)) * (k > 2 ? 1.35 : 1); return new THREE.Vector3(Math.cos(a) * R, 0.03 * ruido(f * 5, z0, 4), Math.sin(a) * R * oval); };
      const P = [], T = []; for (let i = 0; i < N; i++) { const f = i / (N - 1); P.push(centro(f)); T.push(centro(f + 0.01).sub(centro(f - 0.01)).normalize()); }
      const up = new THREE.Vector3(), lat = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
      return superficie(N, 6, (i, a, o) => {
        const f = i / (N - 1), giro = 0.9 * ruido(f * 3.5, z0, 8) + 0.5; // 0 = parada, 1.57 = acostada
        lat.crossVectors(T[i], Y).normalize(); up.crossVectors(lat, T[i]).normalize();
        const cg = Math.cos(giro), sg = Math.sin(giro), punta = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(f * 2 - 1), 8)), 0.5);
        const w = (0.037 + 0.017 * ruido(f * 9, z0, 2)) * punta * Math.cos(a), e = (0.008 + 0.004 * ruido(f * 14, z0, a)) * punta * Math.sin(a);
        const dl = w * sg - e * cg, du = w * cg + e * sg;
        o.x = P[i].x + lat.x * dl + up.x * du; o.y = P[i].y + lat.y * dl + up.y * du; o.z = P[i].z + lat.z * dl + up.z * du;
        o.u = f * 1.3 + k * 0.2; o.v = 0.07 * Math.cos(a) + k * 0.19;
        o.c = (1 - 0.42 * Math.pow(Math.abs(Math.cos(a)), 4)) * (0.6 + 0.4 * punta);
      }, { ini: true, fin: true, invertir: true });
    });
    const mesh = new THREE.InstancedMesh(geo, matCrispy(), CADA);
    for (let i = 0; i < CADA; i++) {
      const a = r() * TAU, d = i % 2 ? 0.7 + r() * 0.24 : Math.sqrt(r()) * 0.75, s = 0.8 + r() * 0.5;
      o3.position.set(Math.cos(a) * d, 0.035 + r() * 0.09, Math.sin(a) * d);
      o3.rotation.set((r() - 0.5) * 1.1, r() * TAU, (r() - 0.5) * 1.1); o3.scale.setScalar(s); o3.updateMatrix();
      mesh.setMatrixAt(i, o3.matrix); mesh.setColorAt(i, color.set(tonos[(r() * tonos.length) | 0]));
    }
    g.add(mesh);
  }
  return g;
}

/* ---------- huevo frito ---------- */
const texHuevo = () => unaVez("texHuevo", () => {
  const T = 512, m = T / 2, r = semilla(88), x = lienzo(T), b = lienzo(T, T, "#808080");
  radial(x, [[0, "#e9e4d8"], [0.7, "#ebe4d3"], [0.88, "#e9dabb"], [0.95, "#dcab62"], [0.985, "#9a5520"], [1, "#5a2a0e"]]);
  for (let i = 0; i < 230; i++) { // puntilla: tostado irregular y globitos cerca del borde
    const a = r() * TAU, d = m * (0.8 + r() * 0.2), s = 4 + r() * 13, px = m + Math.cos(a) * d, py = m + Math.sin(a) * d;
    poner(x, d > m * 0.95 ? (r() < 0.6 ? "#8a4818" : "#e2ad60") : (r() < 0.35 ? "#d09a50" : "#fff8ea"), px, py, s, s * 0.7, a, 0.5);
    poner(b, r() < 0.55 ? "#ffffff" : "#101010", px, py, s * 0.8, s * 0.7, a, 0.7);
  }
  for (let i = 0; i < 60; i++) { const s = 5 + r() * 14; poner(b, r() < 0.5 ? "#b0b0b0" : "#585858", r() * T, r() * T, s, s, 0, 0.4); }
  octava(b, 16, 0.3);
  return { map: textura(x, true), bumpMap: textura(b) };
});
const matClara = () => unaVez("matClara", () => new THREE.MeshStandardMaterial({ ...texHuevo(), bumpScale: 2.5, vertexColors: true, roughness: 0.28 }));
const matYema = () => unaVez("matYema", () => new THREE.MeshPhysicalMaterial({ color: "#f29a00", vertexColors: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, emissive: "#ff8a00", emissiveIntensity: 0.06 }));

function huevo() {
  const YX = 0.2, YZ = 0.5; // yema corrida hacia el borde para que se vea al abrir
  const [clara, yema] = unaVez("huevo", () => {
    const N = 26;
    return [superficie(N, 112, (i, th, o) => {
      const c = Math.cos(th), s = Math.sin(th), abajo = i > N - 5, t = abajo ? 1 - (i - (N - 5)) * 0.06 : i / (N - 5);
      const borde = 1.0 + 0.09 * ruido(c * 1.7, 3, s * 1.7) + 0.06 * ruido(c * 4, 8, s * 4) + 0.022 * ruido(c * 13, 1, s * 13);
      const R = t * borde; o.x = c * R; o.z = s * R;
      const dy = Math.hypot(o.x - YX, o.z - YZ), cresp = suave(0.72, 0.97, t);
      o.y = abajo ? 0.004 : 0.012 + 0.036 * Math.pow(1 - Math.pow(t, 6), 0.6) + 0.035 * Math.exp(-Math.pow(dy / 0.42, 4)) + (0.02 * ruido(o.x * 4, 2, o.z * 4) + 0.012 * ruido(o.x * 9, 6, o.z * 9)) * (1 - cresp) + cresp * (0.02 * ruido(o.x * 11, 5, o.z * 11) + 0.012);
      o.y -= Math.max(0, R - 0.9) * 0.45;
      o.u = 0.5 + c * t * 0.495; o.v = 0.5 + s * t * 0.495; o.c = abajo ? 0.6 : 1;
    }, { ini: true }),
    superficie(14, 48, (i, th, o) => {
      const a = i / 13 * Math.PI / 2, R = 0.3 * Math.pow(Math.sin(a), 0.92) * (1 + 0.02 * ruido(Math.cos(th) * 2, 1, Math.sin(th) * 2));
      o.x = Math.cos(th) * R; o.z = Math.sin(th) * R; o.y = 0.165 * Math.cos(a); o.u = o.v = 0; o.c = 1 - 0.25 * suave(0.6, 1, i / 13);
    }, { ini: true })];
  });
  const g = new THREE.Group(), y = new THREE.Mesh(yema, matYema());
  y.position.set(YX, 0.062, YZ); g.add(new THREE.Mesh(clara, matClara()), y);
  return g;
}

const FABRICA = { "pan-base": () => pan(false), "pan-tapa": () => pan(true), carne, cheddar, bacon, crispy, huevo };
const VARIANTES = 3; // formas distintas por ingrediente; después se repiten

export function crear(opciones = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  let ratio = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(ratio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");

  const scene = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(26, 1, 0.1, 60);

  // reflejos cálidos (un estudio chiquito con paneles de luz)
  const pm = new THREE.PMREMGenerator(renderer), estudio = new THREE.Scene();
  estudio.background = new THREE.Color("#1a110a");
  const panel = (c, p, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s[0], s[1]), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); estudio.add(m); };
  panel(new THREE.Color(5, 4.7, 4.3), [-2, 5.5, 3], [3.4, 2]);
  panel(new THREE.Color(3.4, 2.2, 1.0), [-6, 1.5, -2], [2.5, 5]);
  panel(new THREE.Color(3, 2.7, 2.4), [6, 1.5, 2], [1.6, 5]);
  scene.environment = pm.fromScene(estudio, 0.03).texture;
  scene.environmentIntensity = 0.55;

  scene.add(new THREE.HemisphereLight(0xfff3e2, 0x4a2a14, 0.75));
  const llave = new THREE.DirectionalLight(0xfff4e6, 2.1); llave.position.set(2.5, 5, 5); scene.add(llave);
  const contra = new THREE.DirectionalLight(0xffc27a, 1.7); contra.position.set(-4, 2.5, -3.5); scene.add(contra);
  const relleno = new THREE.DirectionalLight(0xffdcb4, 0.8); relleno.position.set(-3, 0.6, 4); scene.add(relleno);

  const raiz = new THREE.Group(); scene.add(raiz);
  // sombra suave debajo
  const cs = document.createElement("canvas"); cs.width = cs.height = 128;
  const cx = cs.getContext("2d"), gr = cx.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, "rgba(0,0,0,.7)"); gr.addColorStop(1, "rgba(0,0,0,0)"); cx.fillStyle = gr; cx.fillRect(0, 0, 128, 128);
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cs), transparent: true, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2; sombra.position.y = -0.02; scene.add(sombra);

  let capas = [], abierto = false;
  const contador = {};
  let camY = 0.7, camDist = 7.4, altoTotal = 1.5;

  function receta(lista, op = {}) {
    const cola = {};
    capas.forEach(c => { (cola[c.tipo] = cola[c.tipo] || []).push(c); });
    const nuevas = [];
    lista.forEach(tipo => {
      let c = cola[tipo] && cola[tipo].shift();
      if (!c) {
        const n = contador[tipo] = (contador[tipo] ?? -1) + 1;
        const g = FABRICA[tipo](n % VARIANTES);
        raiz.add(g);
        c = { tipo, g, y: 0, vy: 0, s: op.inmediato ? 1 : 0.4, vs: 0, nueva: !op.inmediato };
      }
      nuevas.push(c);
    });
    Object.values(cola).forEach(q => q.forEach(c => { c.sale = true; c.vy = 0; }));
    const salen = capas.filter(c => c.sale);
    let y = 0;
    nuevas.forEach((c, i) => { c.base = y; c.idx = i; if (c.nueva) { c.y = y + 1.8 + i * 0.06; c.nueva = false; } else if (op.inmediato) { c.y = y; c.vy = 0; } y += ALTO[c.tipo]; });
    altoTotal = y;
    capas = nuevas.concat(salen);
    if (op.inmediato) { camY = objetivo(); }
    despertar();
  }
  function objetivo() { return (abierto ? altoTotal + capas.length * 0.3 : altoTotal) * 0.48; }

  // interacción
  let vel = 0, arrastre = null, inactivo = 0;
  canvas.style.touchAction = "pan-y";
  canvas.addEventListener("pointerdown", e => { arrastre = { x: e.clientX, y: e.clientY, t: performance.now(), mov: 0, id: e.pointerId }; inactivo = 0; despertar(); });
  window.addEventListener("pointermove", e => {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
    if (Math.abs(dy) > Math.abs(dx) * 1.4 && arrastre.mov < 8) return; // dejar scrollear
    arrastre.mov += Math.abs(dx); arrastre.x = e.clientX; arrastre.y = e.clientY;
    vel = dx * 0.012; raiz.rotation.y += dx * 0.012;
  });
  const soltar = e => {
    if (!arrastre || (e && e.pointerId !== arrastre.id)) return;
    const tap = arrastre.mov < 8 && performance.now() - arrastre.t < 350;
    arrastre = null;
    if (tap) { abierto = !abierto; capas.forEach(c => { c.vy += abierto ? 2 : -1; }); if (opciones.alTocar) opciones.alTocar(abierto); }
  };
  window.addEventListener("pointerup", soltar); window.addEventListener("pointercancel", soltar);

  // medidas
  let contenedor = null;
  const ro = new ResizeObserver(() => medir());
  function medir() {
    if (!contenedor) return;
    const w = contenedor.clientWidth || 300, h = contenedor.clientHeight || 300;
    renderer.setSize(w, h, false);
    camara.aspect = w / h;
    camDist = Math.max(5.6, 6.6 / Math.min(1, camara.aspect * 1.05));
    camara.updateProjectionMatrix();
    despertar();
  }
  let visible = true;
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) despertar(); });
  function montar(el) {
    if (contenedor) { ro.unobserve(contenedor); io.unobserve(contenedor); }
    contenedor = el; el.appendChild(canvas); ro.observe(el); io.observe(el); medir();
    abierto = false;
  }

  // bucle
  let corriendo = false, t0 = performance.now(), lento = 0;
  function despertar() { if (!corriendo && visible && !document.hidden) { corriendo = true; t0 = performance.now(); requestAnimationFrame(cuadro); } }
  document.addEventListener("visibilitychange", despertar);
  function cuadro(ahora) {
    const dt = Math.min(0.05, (ahora - t0) / 1000); t0 = ahora;
    if (dt > 0.03) { if (++lento > 40 && ratio > 1) { ratio = 1; renderer.setPixelRatio(1); medir(); } } else lento = Math.max(0, lento - 1);
    // girar
    if (!arrastre) { vel *= Math.pow(0.04, dt); raiz.rotation.y += vel + dt * 0.42; }
    raiz.rotation.x = 0.06 + Math.sin(ahora / 2400) * 0.03;
    // capas con resorte
    capas.forEach(c => {
      if (c.sale) { c.s += (0 - c.s) * Math.min(1, dt * 14); c.g.scale.setScalar(Math.max(0.001, c.s)); c.y += dt * 1.5; c.g.position.y = c.y; if (c.s < 0.03) { raiz.remove(c.g); c.g.children.forEach(m => { if (m.isInstancedMesh) m.dispose(); }); c.borrar = true; } return; }
      const meta = c.base + (abierto ? c.idx * 0.3 : 0);
      const a = 150 * (meta - c.y) - 16 * c.vy; c.vy += a * dt; c.y += c.vy * dt;
      c.vs += (180 * (1 - c.s) - 18 * c.vs) * dt; c.s += c.vs * dt;
      c.g.position.y = c.y; c.g.scale.setScalar(c.s);
      c.g.rotation.y = abierto ? c.idx * 0.12 : c.g.rotation.y * (1 - Math.min(1, dt * 6));
    });
    capas = capas.filter(c => !c.borrar);
    const meta = objetivo();
    camY += (meta - camY) * Math.min(1, dt * 5);
    const dist = camDist + (abierto ? 1.4 : 0) + Math.max(0, altoTotal - 1.6) * 1.5;
    camara.position.set(0, camY + dist * 0.46, dist);
    camara.lookAt(0, camY, 0);
    sombra.material.opacity = abierto ? 0.6 : 0.85;
    renderer.render(scene, camara);
    if (visible && !document.hidden) requestAnimationFrame(cuadro); else corriendo = false;
  }

  function saltar() { capas.forEach((c, k) => { c.vy += 3 + k * 0.4; }); despertar(); }

  return { montar, receta, saltar, abrir: v => { abierto = v; despertar(); } };
}

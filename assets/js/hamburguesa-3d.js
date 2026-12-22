/* Hamburguesa 3D de Levron: se arma capa por capa, se gira arrastrando y se abre al tocarla.
   Un solo lienzo WebGL que se muda entre el inicio y la ficha del producto. */
import * as THREE from "./three.module.min.js";

const ALTO = { "pan-base": 0.3, carne: 0.2, cheddar: 0.035, bacon: 0.07, crispy: 0.15, huevo: 0.1, "pan-tapa": 0.74 };

function semilla(n) { let s = n * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
function mezcla(a, b, t) { return new THREE.Color(a).lerp(new THREE.Color(b), t); }

/* ---------- panes ---------- */
function pan(tapa) {
  const g = new THREE.Group();
  const pts = tapa
    ? [[0.95, 0], [1.0, 0.04], [1.035, 0.13], [1.02, 0.26], [0.95, 0.41], [0.82, 0.54], [0.63, 0.64], [0.4, 0.705], [0.17, 0.735], [0, 0.74]]
    : [[0.86, 0], [0.95, 0.025], [1.0, 0.1], [1.01, 0.19], [0.98, 0.26], [0.94, 0.3]];
  const geo = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 72);
  const pos = geo.attributes.position, col = [], r = semilla(tapa ? 3 : 7);
  const arriba = new THREE.Color("#7c3a10"), medio = new THREE.Color("#b5631d"), abajo = new THREE.Color("#e9b46a");
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / (tapa ? 0.74 : 0.3);
    let c = tapa ? (y > 0.55 ? medio.clone().lerp(arriba, (y - 0.55) / 0.45) : abajo.clone().lerp(medio, y / 0.55)) : abajo.clone().lerp(medio, Math.min(1, y * 0.9));
    c.offsetHSL(0, 0, (r() - 0.5) * 0.05);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, clearcoat: 0.18, clearcoatRoughness: 0.5, sheen: 0.12, sheenColor: new THREE.Color("#ffd9a0") });
  g.add(new THREE.Mesh(geo, mat));
  const miga = new THREE.Mesh(new THREE.CircleGeometry(tapa ? 0.95 : 0.94, 72), new THREE.MeshStandardMaterial({ color: "#f1d3a0", roughness: 0.95 }));
  miga.rotation.x = tapa ? Math.PI / 2 : -Math.PI / 2;
  miga.position.y = tapa ? 0.001 : 0.299;
  g.add(miga);
  return g;
}

/* ---------- carne smash ---------- */
function carne(seed) {
  const r = semilla(seed + 11), geo = new THREE.SphereGeometry(1, 96, 28), pos = geo.attributes.position, col = [];
  const f1 = r() * 6, f2 = r() * 6, f3 = r() * 6;
  const base = new THREE.Color("#5a2f16"), claro = new THREE.Color("#8a4b22"), costra = new THREE.Color("#311708");
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const th = Math.atan2(z, x), rho = Math.sqrt(x * x + z * z);
    const borde = 1.0 + 0.025 * Math.sin(7 * th + f1) + 0.02 * Math.sin(13 * th + f2) + 0.014 * Math.sin(29 * th + f3);
    const e = 0.42, yy = Math.sign(y) * Math.pow(Math.abs(y), e), rr = Math.pow(rho, e);
    const ruido = (r() - 0.5) * 0.03;
    pos.setXYZ(i, Math.cos(th) * rr * borde, yy * 0.095 + (y > 0 ? ruido : ruido * 0.4), Math.sin(th) * rr * borde);
    const t = r();
    const c = (rr > 0.93 ? costra.clone().lerp(base, r() * 0.5) : base.clone().lerp(claro, t * 0.55));
    if (t > 0.9) c.lerp(costra, 0.6);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 }));
  m.position.y = 0.1;
  const g = new THREE.Group(); g.add(m); return g;
}

/* ---------- cheddar que chorrea ---------- */
function cheddar(seed) {
  const r = semilla(seed + 31), tam = 1.84, geo = new THREE.PlaneGeometry(tam, tam, 56, 56);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, gotas = [];
  for (let k = 0; k < 4; k++) gotas.push({ a: r() * Math.PI * 2, w: 0.07 + r() * 0.08, l: 0.12 + r() * 0.2 });
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), d = Math.sqrt(x * x + z * z), th = Math.atan2(z, x);
    let y = 0.012 * Math.sin(x * 9 + seed) * Math.cos(z * 7);
    let nx = x, nz = z;
    const d0 = 0.95;
    if (d > d0) {
      y -= Math.pow(d - d0, 1.1) * 0.95;
      const k = d0 + 0.08 + (d - d0) * 0.2;
      nx = Math.cos(th) * k; nz = Math.sin(th) * k;
    }
    for (const g of gotas) {
      let da = Math.abs(((th - g.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (d > d0 && da < g.w) { const f = 1 - da / g.w; y -= f * f * g.l * Math.min(1, (d - d0) * 4); }
    }
    pos.setXYZ(i, nx, y, nz);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({ color: "#ffae00", roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.3, side: THREE.DoubleSide, emissive: "#6a3600", emissiveIntensity: 0.12 });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.y = Math.PI / 4 + (r() - 0.5) * 0.5;
  m.position.y = 0.02;
  const g = new THREE.Group(); g.add(m); return g;
}

/* ---------- bacon ---------- */
function bacon(seed) {
  const g = new THREE.Group(), r = semilla(seed + 51);
  for (let s = 0; s < 2; s++) {
    const geo = new THREE.PlaneGeometry(1.95, 0.34, 60, 6);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, uv = geo.attributes.uv, col = [], fase = r() * 6;
    const carneC = new THREE.Color("#8f2c17"), grasa = new THREE.Color("#eab48b"), tostado = new THREE.Color("#5a1a0b");
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), v = uv.getY(i);
      pos.setY(i, 0.055 * Math.sin(x * 6.5 + fase) + 0.02 * Math.sin(x * 17 + fase));
      const banda = (Math.sin(v * 15 + x * 1.3 + fase) + 1) / 2;
      const c = carneC.clone().lerp(grasa, banda > 0.62 ? 0.8 : banda * 0.25);
      if (Math.abs(x) > 0.85 || v < 0.08 || v > 0.92) c.lerp(tostado, 0.55);
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }));
    m.rotation.y = (s ? -0.5 : 0.45) + (r() - 0.5) * 0.3;
    m.position.set((s ? 0.12 : -0.1), 0.035 + s * 0.03, (s ? -0.18 : 0.16));
    g.add(m);
  }
  return g;
}

/* ---------- cebolla crispy ---------- */
function crispy(seed) {
  const r = semilla(seed + 71), n = 54;
  const geo = new THREE.TorusGeometry(0.085, 0.024, 6, 14, Math.PI * 1.35);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.6 }), n);
  const tonos = ["#c06a1d", "#a6531a", "#d98d35", "#7e3d12", "#e3a14a"], o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.82;
    o.position.set(Math.cos(a) * d, 0.03 + r() * 0.1 * (1 - d * 0.6), Math.sin(a) * d);
    o.rotation.set(r() * Math.PI, r() * Math.PI, r() * Math.PI);
    const s = 0.8 + r() * 0.6; o.scale.set(s, s, s);
    o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, new THREE.Color(tonos[i % tonos.length]));
  }
  const g = new THREE.Group(); g.add(mesh); return g;
}

/* ---------- huevo frito ---------- */
function huevo(seed) {
  const r = semilla(seed + 91), g = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 72, 16), pos = geo.attributes.position, f = r() * 6;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), th = Math.atan2(z, x), rho = Math.sqrt(x * x + z * z);
    const borde = 1.0 + 0.09 * Math.sin(3 * th + f) + 0.05 * Math.sin(7 * th + f * 2);
    const rr = Math.pow(rho, 0.35);
    pos.setXYZ(i, Math.cos(th) * rr * borde, Math.sign(y) * Math.pow(Math.abs(y), 0.5) * 0.035, Math.sin(th) * rr * borde);
  }
  geo.computeVertexNormals();
  const clara = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: "#fbf4e8", roughness: 0.32, clearcoat: 0.6 }));
  clara.position.y = 0.04; g.add(clara);
  const yema = new THREE.Mesh(new THREE.SphereGeometry(0.3, 40, 20), new THREE.MeshPhysicalMaterial({ color: "#ffab12", roughness: 0.12, clearcoat: 1, emissive: "#7a3a00", emissiveIntensity: 0.2 }));
  yema.scale.set(1, 0.5, 1); yema.position.set(0.08, 0.08, -0.06); g.add(yema);
  return g;
}

const FABRICA = { "pan-base": () => pan(false), "pan-tapa": () => pan(true), carne, cheddar, bacon, crispy, huevo };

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
  estudio.background = new THREE.Color("#120a05");
  const panel = (c, p, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s[0], s[1]), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); estudio.add(m); };
  panel(new THREE.Color(3.2, 2.9, 2.5), [0, 6, 2], [6, 3]);
  panel(new THREE.Color(2.6, 1.4, 0.2), [-6, 1, -2], [3, 5]);
  panel(new THREE.Color(1.6, 1.4, 1.2), [6, 1, 3], [3, 4]);
  scene.environment = pm.fromScene(estudio, 0.04).texture;
  scene.environmentIntensity = 0.42;

  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x2a1408, 0.9));
  const llave = new THREE.DirectionalLight(0xfff0dd, 2.9); llave.position.set(2, 6, 5); scene.add(llave);
  const contra = new THREE.DirectionalLight(0xfa9800, 1.5); contra.position.set(-4, 2.5, -3.5); scene.add(contra);
  const relleno = new THREE.DirectionalLight(0xffd2a0, 0.6); relleno.position.set(-3, 1, 4); scene.add(relleno);

  const raiz = new THREE.Group(); scene.add(raiz);
  // sombra suave debajo
  const cs = document.createElement("canvas"); cs.width = cs.height = 128;
  const cx = cs.getContext("2d"), gr = cx.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, "rgba(0,0,0,.7)"); gr.addColorStop(1, "rgba(0,0,0,0)"); cx.fillStyle = gr; cx.fillRect(0, 0, 128, 128);
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cs), transparent: true, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2; sombra.position.y = -0.02; scene.add(sombra);

  let capas = [], abierto = false, contador = 0;
  let objetivoY = 0.7, camY = 0.7, camDist = 7.4, altoTotal = 1.5;

  function receta(lista, op = {}) {
    const cola = {};
    capas.forEach(c => { (cola[c.tipo] = cola[c.tipo] || []).push(c); });
    const nuevas = [];
    lista.forEach(tipo => {
      let c = cola[tipo] && cola[tipo].shift();
      if (!c) {
        const g = FABRICA[tipo](++contador * 13);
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
    let i = 0;
    capas.forEach(c => {
      if (c.sale) { c.s += (0 - c.s) * Math.min(1, dt * 14); c.g.scale.setScalar(Math.max(0.001, c.s)); c.y += dt * 1.5; c.g.position.y = c.y; if (c.s < 0.03) { raiz.remove(c.g); c.borrar = true; } return; }
      const meta = c.base + (abierto ? c.idx * 0.3 : 0);
      const a = 150 * (meta - c.y) - 16 * c.vy; c.vy += a * dt; c.y += c.vy * dt;
      c.vs += (180 * (1 - c.s) - 18 * c.vs) * dt; c.s += c.vs * dt;
      c.g.position.y = c.y; c.g.scale.setScalar(c.s);
      c.g.rotation.y = abierto ? c.idx * 0.12 : c.g.rotation.y * (1 - Math.min(1, dt * 6));
      i++;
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

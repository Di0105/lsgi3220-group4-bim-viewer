import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import "./style.css";

const BASE = import.meta.env.BASE_URL;
const FLATS = ["A", "B", "C", "D", "E", "F", "G", "H", "Core"];
const FLAT_COL = { A: 0xe9a6a1, B: 0xf6cfcb, C: 0x3775ba, D: 0x6a9bd1, E: 0x9ec2e6, F: 0x0f4d92, G: 0x2a8c82, H: 0xd9822b, Core: 0x9aa3ad };
const CAT_STYLE = {
  Walls: { color: 0xf3f1ec }, Floors: { color: 0xece4d6 }, Doors: { color: 0xb07a4a }, Windows: { color: 0x9ec9e2, opacity: 0.45 },
  "Curtain Panels": { color: 0xa9d3ea, opacity: 0.38 }, Mullions: { color: 0x5b6470 }, Furniture: { material: true }, Plumbing: { color: 0xf4f6f8 },
  Lighting: { color: 0xf3d27a }, Railings: { color: 0x8b939c }, Casework: { material: true }, Generic: { color: 0xc9c2b8 },
};
const LAYERS = { Walls: ["Walls"], Floors: ["Floors"], "Doors and windows": ["Doors", "Windows"], "Curtain walls": ["Curtain Panels", "Mullions"],
  Furniture: ["Furniture", "Casework", "Generic"], Fixtures: ["Plumbing", "Lighting", "Railings"], Rooms: ["__rooms"] };

const stage = document.getElementById("stage");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf4f7fb);
const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 500);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c2cc, 1.25));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 140 });
scene.add(sun, sun.target);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.18 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.16; ground.receiveShadow = true;
scene.add(ground);
const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 100);

let M, C0, groups = {}, roomMeshes = [], flatOn = new Set(FLATS), layerOn = new Set(Object.keys(LAYERS)), selected = null;
const toThree = (x, y, z) => new THREE.Vector3(x - C0[0], z, -(y - C0[1]));
const toRevitMM = (v) => [Math.round((v.x + C0[0]) * 1000), Math.round((-v.z + C0[1]) * 1000), Math.round(v.y * 1000)];

function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
window.addEventListener("resize", resize);

async function load() {
  M = await (await fetch(BASE + "data/manifest.json")).json();
  const bin = await (await fetch(BASE + "data/model.bin")).arrayBuffer();
  C0 = [M.center_m[0], M.center_m[1]];
  for (const g of M.groups) {
    const P = new Float32Array(bin, g.pOff, g.nv * 3), pos = new Float32Array(g.nv * 3);
    for (let i = 0; i < g.nv; i++) { pos[i * 3] = P[i * 3] - C0[0]; pos[i * 3 + 1] = P[i * 3 + 2]; pos[i * 3 + 2] = -(P[i * 3 + 1] - C0[1]); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const st = CAT_STYLE[g.name] || { color: 0xcccccc };
    if (st.material) geo.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(bin, g.cOff, g.nv * 3).slice(), 3, true));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, g.iOff, g.nt * 3), 1));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: st.material ? 0xffffff : st.color, vertexColors: !!st.material, roughness: 0.82, metalness: 0.02,
      transparent: !!st.opacity, opacity: st.opacity || 1, side: THREE.DoubleSide, clippingPlanes: [clip] });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !st.opacity; mesh.receiveShadow = true;
    mesh.userData = { group: g };
    scene.add(mesh);
    groups[g.name] = mesh;
  }
  buildRooms(); buildUI(); setSun("summer"); resize();
  const q = new URLSearchParams(location.search);
  setCam(q.get("cam") || "aerial");
  if (q.get("flat")) document.querySelectorAll("#flatBtns button").forEach((b) => { if (b.textContent === "Flat " + q.get("flat")) b.click(); });
  const qr = q.get("room") && M.rooms.find((x) => x.number === q.get("room"));
  if (qr) { selectRoom(qr, true); if (tw) { camera.position.copy(tw.p1); controls.target.copy(tw.t1); tw = null; } }
  document.getElementById("loading").remove();
  document.getElementById("ifcLink").href = BASE + "data/LSGI3220_Group4_PartA.ifc";
  animate();
}

function buildRooms() {
  for (const r of M.rooms) {
    const shape = new THREE.Shape(r.poly.map(([x, y]) => new THREE.Vector2(x / 1000 - C0[0], y / 1000 - C0[1])));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: FLAT_COL[r.flat] || 0x999999, transparent: true, opacity: 0.32, depthWrite: false }));
    mesh.position.y = 0.01;
    mesh.userData.room = r;
    scene.add(mesh); roomMeshes.push(mesh);
  }
}

function applyVisibility() {
  for (const [name, mesh] of Object.entries(groups)) {
    const layer = Object.keys(LAYERS).find((k) => LAYERS[k].includes(name));
    const on = layerOn.has(layer);
    mesh.visible = on;
    if (!on) continue;
    const g = mesh.userData.group, geo = mesh.geometry;
    geo.clearGroups();
    if (flatOn.size === FLATS.length) { geo.addGroup(0, g.nt * 3, 0); mesh.material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material; continue; }
    const base = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const ghost = base.userData.ghost || (base.userData.ghost = Object.assign(base.clone(), { transparent: true, opacity: 0.07, depthWrite: false }));
    for (const [, start, count, flat] of g.elements) geo.addGroup(start * 3, count * 3, flatOn.has(flat) ? 0 : 1);
    mesh.material = [base, ghost];
  }
  for (const m of roomMeshes) m.visible = layerOn.has("Rooms") && flatOn.has(m.userData.room.flat);
}

function buildUI() {
  const fb = document.getElementById("flatBtns");
  const all = Object.assign(document.createElement("button"), { textContent: "All", className: "on" });
  fb.appendChild(all);
  const btns = FLATS.map((f) => { const b = Object.assign(document.createElement("button"), { textContent: f === "Core" ? "Core" : "Flat " + f }); b.onclick = () => { flatOn = new Set([f]); all.classList.remove("on"); btns.forEach((x) => x.classList.toggle("on", x === b)); applyVisibility(); }; fb.appendChild(b); return b; });
  all.onclick = () => { flatOn = new Set(FLATS); all.classList.add("on"); btns.forEach((x) => x.classList.remove("on")); applyVisibility(); };
  const lb = document.getElementById("layerBtns");
  for (const k of Object.keys(LAYERS)) {
    const l = document.createElement("label"); l.innerHTML = `<input type="checkbox" checked> ${k}`;
    l.querySelector("input").onchange = (e) => { e.target.checked ? layerOn.add(k) : layerOn.delete(k); applyVisibility(); };
    lb.appendChild(l);
  }
  renderRoomList("");
  document.getElementById("roomSearch").oninput = (e) => renderRoomList(e.target.value.toLowerCase());
  document.getElementById("roomCount").textContent = `(${M.rooms.length} rooms, ${M.rooms.reduce((a, r) => a + r.area, 0).toFixed(1)} m²)`;
  document.getElementById("cut").oninput = (e) => { const v = +e.target.value; clip.constant = v >= 3200 ? 100 : v / 1000; document.getElementById("cutVal").textContent = v >= 3200 ? "off" : `${v} mm`; };
  document.querySelectorAll("#sunBtns button").forEach((b) => (b.onclick = () => setSun(b.dataset.sun)));
  document.querySelectorAll("#camBtns button").forEach((b) => (b.onclick = () => setCam(b.dataset.cam)));
  document.getElementById("measureBtn").onclick = (e) => { measuring = !measuring; mPts = []; e.target.classList.toggle("on", measuring); document.getElementById("measureOut").textContent = measuring ? "Click two points on the model" : ""; clearMeasure(); };
}

function renderRoomList(q) {
  const box = document.getElementById("roomList"); box.innerHTML = "";
  for (const f of FLATS) {
    const rs = M.rooms.filter((r) => r.flat === f && (`${r.name} ${r.number}`.toLowerCase().includes(q))).sort((a, b) => a.number.localeCompare(b.number));
    if (!rs.length) continue;
    const h = document.createElement("div"); h.className = "rgroup";
    h.textContent = `${f === "Core" ? "Shared core" : "Flat " + f} · ${rs.reduce((a, r) => a + r.area, 0).toFixed(1)} m²`;
    box.appendChild(h);
    for (const r of rs) {
      const d = document.createElement("div"); d.className = "ritem"; d.dataset.id = r.id;
      d.innerHTML = `<span>${r.number} · ${r.name}</span><span>${r.area.toFixed(1)} m²</span>`;
      d.onclick = () => selectRoom(r, true); box.appendChild(d);
    }
  }
}

function selectRoom(r, fly) {
  selected = r;
  for (const m of roomMeshes) { const on = m.userData.room === r; m.material.opacity = on ? 0.75 : 0.32; m.material.color.set(on ? 0xffb020 : FLAT_COL[m.userData.room.flat]); }
  document.querySelectorAll(".ritem").forEach((d) => d.classList.toggle("sel", +d.dataset.id === r.id));
  const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]);
  const flatRooms = M.rooms.filter((x) => x.flat === r.flat);
  const share = r.area / flatRooms.reduce((a, x) => a + x.area, 0);
  const card = document.getElementById("card"); card.classList.remove("hidden");
  card.innerHTML = `<div class="k">${r.flat === "Core" ? "Shared core" : "Flat " + r.flat} · Room ${r.number}</div><h3>${r.name}</h3>
  <table><tr><td>Area</td><td>${r.area.toFixed(2)} m²</td></tr>
  <tr><td>Centroid (X, Y)</td><td>${Math.round(r.cx)}, ${Math.round(r.cy)} mm</td></tr>
  <tr><td>Extent</td><td>${((Math.max(...xs) - Math.min(...xs)) / 1000).toFixed(2)} × ${((Math.max(...ys) - Math.min(...ys)) / 1000).toFixed(2)} m</td></tr>
  <tr><td>Boundary vertices</td><td>${r.poly.length}</td></tr>
  <tr><td>Share of flat area</td><td>${(share * 100).toFixed(0)}%</td></tr>
  <tr><td>Floor-to-floor height</td><td>3,000 mm</td></tr></table>`;
  if (fly) {
    const c = toThree(r.cx / 1000, r.cy / 1000, 0);
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 1000;
    tween(c.clone().add(new THREE.Vector3(span * 0.9 + 2, span * 1.3 + 4, span * 0.9 + 2)), c);
  }
}

function setCam(k) {
  const s = Math.max(M.max_m[0] - M.min_m[0], M.max_m[1] - M.min_m[1]);
  if (k === "aerial") tween(new THREE.Vector3(s * 0.62, s * 0.55, s * 0.72), new THREE.Vector3(0, 0, 0), true);
  if (k === "sw") tween(new THREE.Vector3(-s * 0.78, s * 0.86, s * 0.98), new THREE.Vector3(0, -1, 0), true);
  if (k === "plan") tween(new THREE.Vector3(0, s * 1.15, 0.01), new THREE.Vector3(0, 0, 0), true);
  if (k === "living") {
    const camPos = toThree(7.65, -3.25, 2.35);
    const camTgt = toThree(9.85, 1.35, 1.05);
    tween(camPos, camTgt, true);
  }
}

let tw = null;
function tween(pos, target, instant) {
  if (instant && !controls.target.lengthSq() && !camera.position.lengthSq()) { camera.position.copy(pos); controls.target.copy(target); return; }
  tw = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, k: 0 };
}

function solar(dayOfYear, hourLocal) {
  const lat = 22.3 * Math.PI / 180, lon = 114.17;
  const g = (2 * Math.PI / 365) * (dayOfYear - 1 + (hourLocal - 12) / 24);
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const tst = hourLocal * 60 + eqt + 4 * lon - 60 * 8, ha = (tst / 4 - 180) * Math.PI / 180;
  const cz = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha), zen = Math.acos(cz);
  let az = Math.acos(((Math.sin(lat) * cz) - Math.sin(decl)) / (Math.cos(lat) * Math.sin(zen)));
  az = ha > 0 ? (az + Math.PI) % (2 * Math.PI) : (3 * Math.PI - az) % (2 * Math.PI);
  return { alt: Math.PI / 2 - zen, az };
}

function setSun(k) {
  const s = k === "winter" ? solar(355, 15.0) : solar(172, 14.75);
  const d = new THREE.Vector3(Math.sin(s.az) * Math.cos(s.alt), Math.sin(s.alt), -Math.cos(s.az) * Math.cos(s.alt));
  sun.position.copy(d.multiplyScalar(60)); sun.target.position.set(0, 0, 0);
  sun.color.set(k === "winter" ? 0xffe2b8 : 0xffffff);
  document.querySelectorAll("#sunBtns button").forEach((b) => b.classList.toggle("on", b.dataset.sun === k));
}

const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let measuring = false, mPts = [], mObjs = [];
function pick(e) {
  const r = renderer.domElement.getBoundingClientRect();
  mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const objs = Object.values(groups).filter((m) => m.visible).concat(roomMeshes.filter((m) => m.visible));
  return ray.intersectObjects(objs, false).find((h) => h.point.y <= clip.constant + 1e-3);
}
renderer.domElement.addEventListener("pointermove", (e) => {
  const h = pick(e); if (!h) return;
  const [x, y, z] = toRevitMM(h.point);
  document.getElementById("coord").textContent = `X ${x.toLocaleString()}  Y ${y.toLocaleString()}  Z ${z.toLocaleString()} mm`;
});
let down = null;
renderer.domElement.addEventListener("pointerdown", (e) => (down = [e.clientX, e.clientY]));
renderer.domElement.addEventListener("pointerup", (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
  const h = pick(e); if (!h) return;
  if (measuring) {
    mPts.push(h.point.clone());
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.08), new THREE.MeshBasicMaterial({ color: 0xb64342, depthTest: false }));
    dot.position.copy(h.point); dot.renderOrder = 10; scene.add(dot); mObjs.push(dot);
    if (mPts.length === 2) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(mPts), new THREE.LineBasicMaterial({ color: 0xb64342, depthTest: false }));
      line.renderOrder = 10; scene.add(line); mObjs.push(line);
      document.getElementById("measureOut").textContent = `Distance ${(mPts[0].distanceTo(mPts[1]) * 1000).toFixed(0)} mm`;
      mPts = [];
    }
    return;
  }
  const room = h.object.userData.room || roomAt(h.point);
  if (room) selectRoom(room, false);
});
function clearMeasure() { mObjs.forEach((o) => scene.remove(o)); mObjs = []; }
function roomAt(p) {
  const down = new THREE.Raycaster(new THREE.Vector3(p.x, 5, p.z), new THREE.Vector3(0, -1, 0));
  const h = down.intersectObjects(roomMeshes, false)[0];
  return h && h.object.userData.room;
}

function animate() {
  requestAnimationFrame(animate);
  if (tw) {
    tw.k = Math.min(1, tw.k + 0.04); const e = 1 - Math.pow(1 - tw.k, 3);
    camera.position.lerpVectors(tw.p0, tw.p1, e); controls.target.lerpVectors(tw.t0, tw.t1, e);
    if (tw.k >= 1) tw = null;
  }
  controls.update(); renderer.render(scene, camera);
}
load().catch((err) => { document.getElementById("loading").textContent = "Could not load model: " + err.message; });

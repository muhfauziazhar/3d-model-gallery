// Panggung 3D: memuat GLB, mengatur kamera, sentuhan, dan label bagian.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Viewer {
  constructor(stage, marks, { onTouch, onPart }) {
    Object.assign(this, { stage, marks, onTouch, onPart });
    this.view = { x: 0, y: 0, z: 0, w: 1, h: 1, tilt: 0 };
    this.rot = { yaw: 0, pitch: 0, zoom: 1 };
    this.vel = { yaw: 0, pitch: 0 };
    this.drag = new Map();
    this.tags = [];
    this.part = -1;
    this.swing = 0;
    this.last = 0;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    stage.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    this.turn = new THREE.Group();
    this.body = new THREE.Group();
    this.turn.add(this.body);
    this.scene.add(this.turn);
    this.#lights();
    this.#input();
    new ResizeObserver(() => this.resize()).observe(stage);
  }

  // Kotak cahaya studio, dipakai sebagai pantulan.
  #lights() {
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x8a9693);
    for (const [x, y, z, w, h, p] of [[-6, 7, 6, 7, 5, 6], [8, 3, 4, 2, 9, 5], [0, -8, 2, 12, 2, 1], [-8, 0, -5, 3, 8, 4], [3, 8, -7, 8, 3, 4]]) {
      const box = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(p, p, p), side: THREE.DoubleSide }));
      box.position.set(x, y, z);
      box.lookAt(0, 0, 0);
      env.add(box);
    }
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(env, 0.03).texture;
    pmrem.dispose();
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-1, 2, 2.4);
    this.scene.add(key);
  }

  async parse(buffer) {
    return (await new GLTFLoader().parseAsync(buffer, '')).scene;
  }

  show(object, meta) {
    this.clear();
    this.meta = meta;
    this.box = new THREE.Box3().setFromObject(object); // diukur sebelum ikut transform panggung
    this.body.add(object);
    this.part = -1;
    this.spinning = false;
    this.#makeMarks();
    this.ready = true;
    this.resize();
    this.go(true);
    if (!CALM) { this.swing = 1; this.wake(); }
  }

  clear() {
    this.ready = false;
    this.tween = null;
    this.vel.yaw = this.vel.pitch = 0;
    for (const o of [...this.body.children]) {
      this.body.remove(o);
      o.traverse(n => {
        n.geometry?.dispose();
        for (const m of [n.material].flat()) {
          if (!m) continue;
          for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
          m.dispose();
        }
      });
    }
  }

  // Posisi kamera yang pas untuk model utuh atau satu bagian.
  #target() {
    const { yaw = -25, pitch = 10, tilt = 0 } = this.meta.view ?? {};
    const p = this.part >= 0 ? this.meta.parts[this.part] : null;
    if (p) return { x: p.at[0], y: p.at[1], z: p.at[2], w: p.size, h: p.size, tilt, yaw: yaw * 0.5, pitch };
    const c = this.box.getCenter(new THREE.Vector3());
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch * RAD, yaw * RAD, 0)).multiply(new THREE.Matrix4().makeRotationZ(tilt * RAD));
    const { min, max } = this.box;
    let w = 0, h = 0;
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
      const v = new THREE.Vector3(x, y, z).sub(c).applyMatrix4(m);
      w = Math.max(w, Math.abs(v.x) * 2);
      h = Math.max(h, Math.abs(v.y) * 2);
    }
    return { x: c.x, y: c.y, z: c.z, w, h, tilt, yaw, pitch };
  }

  go(now = false) {
    if (!this.ready) return;
    const to = this.#target();
    this.vel.yaw = this.vel.pitch = this.swing = 0;
    this.rot.yaw = ((this.rot.yaw - to.yaw + 540) % 360 + 360) % 360 - 180 + to.yaw; // putaran terpendek
    if (now || CALM) { this.#apply({ ...to, zoom: 1 }); this.tween = null; }
    else this.tween = { a: { ...this.view, ...this.rot }, b: { ...to, zoom: 1 }, t: 0 };
    this.wake();
  }

  focus(i) {
    this.part = i;
    this.spinning = false;
    this.go();
  }

  spin(on) {
    this.spinning = on;
    this.swing = 0;
    this.wake();
  }

  #apply(s) {
    this.view = { x: s.x, y: s.y, z: s.z, w: s.w, h: s.h, tilt: s.tilt };
    this.rot = { yaw: s.yaw, pitch: s.pitch, zoom: s.zoom };
  }

  resize() {
    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.cam.aspect = w / h;
    if (this.ready) this.#draw();
  }

  #draw() {
    const { x, y, z, w, h, tilt } = this.view;
    this.body.rotation.z = tilt * RAD;
    this.body.position.set(x, y, z).applyAxisAngle(new THREE.Vector3(0, 0, 1), tilt * RAD).negate();
    const sway = this.swing > 0 ? Math.sin(this.swing * Math.PI * 2) * 30 * this.swing : 0;
    this.turn.rotation.set(this.rot.pitch * RAD, (this.rot.yaw + sway) * RAD, 0);
    // Judul dan tombol memakan tempat di atas dan bawah, jadi model dapat sekitar separuh tinggi layar.
    const k = Math.tan(this.cam.fov / 2 * RAD);
    const d = Math.max(h / 2 / k / 0.5, w / 2 / k / this.cam.aspect / 0.84);
    this.cam.position.set(0, 0, d / this.rot.zoom);
    this.cam.near = d / 100;
    this.cam.far = d * 6;
    this.cam.updateProjectionMatrix();
    this.renderer.render(this.scene, this.cam);
    this.#placeMarks();
  }

  // Hanya menggambar saat ada yang bergerak, supaya hemat baterai.
  wake() {
    if (this.raf || !this.ready) return;
    if (performance.now() - this.last > 100) this.last = performance.now();
    this.raf = requestAnimationFrame(t => this.#tick(t));
  }

  #tick(now) {
    this.raf = 0;
    if (!this.ready) return;
    const dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    let more = false;
    if (this.tween) {
      const w = this.tween;
      w.t = Math.min(1, w.t + dt / 0.65);
      const e = 1 - (1 - w.t) ** 3;
      this.#apply(Object.fromEntries(Object.keys(w.b).map(k => [k, w.a[k] + (w.b[k] - w.a[k]) * e])));
      if (w.t >= 1) this.tween = null;
      more = true;
    }
    if (this.swing > 0) { this.swing = Math.max(0, this.swing - dt / 1.9); more = true; }
    if (this.spinning && !this.drag.size && !this.tween) { this.rot.yaw += dt * 28; more = true; }
    if (!this.drag.size && Math.max(Math.abs(this.vel.yaw), Math.abs(this.vel.pitch)) > 2) {
      this.#rotate(this.vel.yaw * dt, this.vel.pitch * dt);
      const f = Math.exp(-dt * 4.5);
      this.vel.yaw *= f;
      this.vel.pitch *= f;
      more = true;
    }
    this.#draw();
    if (more) this.wake();
  }

  #rotate(yaw, pitch) {
    this.rot.yaw += yaw;
    this.rot.pitch = clamp(this.rot.pitch + pitch, -80, 80);
  }
  #zoom(f) { this.rot.zoom = clamp(this.rot.zoom * f, 0.6, 6); }
  #touched() { this.swing = 0; this.tween = null; this.onTouch(); }

  #input() {
    const el = this.stage, drag = this.drag;
    let gap = 0, moved = 0, tapAt = 0;
    el.addEventListener('pointerdown', e => {
      if (!this.ready) return;
      el.setPointerCapture(e.pointerId);
      if (!drag.size) moved = 0;
      drag.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
      this.vel.yaw = this.vel.pitch = gap = 0;
    });
    el.addEventListener('pointermove', e => {
      const p = drag.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y, dt = Math.max(8, e.timeStamp - p.t) / 1000;
      Object.assign(p, { x: e.clientX, y: e.clientY, t: e.timeStamp });
      moved += Math.abs(dx) + Math.abs(dy);
      if (drag.size === 1) {
        if (moved < 4) return;
        const k = 230 / Math.min(innerWidth, 700);
        this.#touched();
        this.#rotate(dx * k, dy * k);
        this.vel.yaw = this.vel.yaw * 0.6 + dx * k / dt * 0.4;
        this.vel.pitch = this.vel.pitch * 0.6 + dy * k / dt * 0.4;
      } else {
        const [a, b] = [...drag.values()];
        const g = Math.hypot(a.x - b.x, a.y - b.y);
        if (gap) { this.#touched(); this.#zoom(g / gap); }
        gap = g;
      }
      this.wake();
    });
    const up = e => {
      const p = drag.get(e.pointerId);
      if (!p) return;
      drag.delete(e.pointerId);
      gap = 0;
      if (e.timeStamp - p.t > 80) this.vel.yaw = this.vel.pitch = 0;
      if (e.type === 'pointerup' && !drag.size && moved < 8) {
        if (e.timeStamp - tapAt < 320) { this.go(); tapAt = 0; } else tapAt = e.timeStamp;
      }
      this.wake();
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => {
      e.preventDefault();
      if (!this.ready) return;
      this.#touched();
      this.#zoom(Math.exp(-e.deltaY * 0.0015));
      this.wake();
    }, { passive: false });
    el.addEventListener('keydown', e => {
      const turn = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
      const zoom = { '+': 1.15, '=': 1.15, '-': 1 / 1.15 }[e.key];
      if (!this.ready || !(turn || zoom)) return;
      e.preventDefault();
      this.#touched();
      if (turn) this.#rotate(...turn); else this.#zoom(zoom);
      this.wake();
    });
  }

  #makeMarks() {
    const svg = this.marks.querySelector('svg');
    this.marks.querySelectorAll('.mark').forEach(b => b.remove());
    svg.textContent = '';
    const shape = n => svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', n));
    this.tags = (this.meta.parts ?? []).map((part, i) => {
      const button = document.createElement('button');
      button.className = 'mark';
      button.textContent = part.name;
      button.setAttribute('aria-label', 'Lihat bagian ' + part.name);
      button.onclick = () => this.onPart(i);
      this.marks.append(button);
      const line = shape('line'), dot = shape('circle');
      line.setAttribute('stroke', 'currentColor');
      dot.setAttribute('r', 5);
      return { part, button, line, dot };
    });
  }

  // Label menempel di titik modelnya dan digeser menjauh dari tengah layar.
  #placeMarks() {
    if (this.part >= 0 || !this.tags.length) return;
    this.body.updateWorldMatrix(true, false);
    const W = this.stage.clientWidth, H = this.stage.clientHeight;
    for (const t of this.tags) {
      const v = new THREE.Vector3(...t.part.at).applyMatrix4(this.body.matrixWorld).project(this.cam);
      t.w ||= t.button.offsetWidth;
      t.h ||= t.button.offsetHeight;
      const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
      const cx = clamp(x + (x < W / 2 ? -48 : 48), t.w / 2 + 10, W - t.w / 2 - 10), cy = y - 74;
      t.button.style.transform = `translate(${cx - t.w / 2}px,${cy - t.h / 2}px)`;
      for (const [k, n] of Object.entries({ x1: x, y1: y, x2: cx, y2: cy })) t.line.setAttribute(k, n);
      t.dot.setAttribute('cx', x);
      t.dot.setAttribute('cy', y);
    }
  }
}

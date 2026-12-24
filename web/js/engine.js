// WorldEngine: renders a parsed WorldScript scene with physically based materials,
// image-based sky lighting, soft shadows, bloom, particles, animation, real-time physics
// (gravity, AABB collision, dynamic rigid boxes) and a cinematic camera.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const DEG = Math.PI / 180;
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

// Sky/light presets used when a world does not override them.
export const PRESETS = {
  dusk:    { top: '#1c1640', horizon: '#ff7b4a', sun: '#ffb86b', dir: [-0.6, 0.25, 0.5], sunColor: '#ffb27a', sunI: 2.4, amb: '#8a7aa8', ambI: 0.5, fog: '#9a6a7a', fogD: 0.0045, exposure: 1.05, bloom: 0.55, stars: 0.4 },
  day:     { top: '#3d7bd9', horizon: '#cfe6ff', sun: '#fff6e0', dir: [0.45, 0.6, 0.3], sunColor: '#fff3dd', sunI: 3.2, amb: '#bcd4ff', ambI: 0.6, fog: '#c8dcf0', fogD: 0.0015, exposure: 1.0, bloom: 0.25, stars: 0 },
  night:   { top: '#03040a', horizon: '#1b2440', sun: '#4a5a8a', dir: [0.2, 0.7, -0.4], sunColor: '#7d8fd0', sunI: 0.6, amb: '#2a3556', ambI: 0.45, fog: '#141c33', fogD: 0.007, exposure: 1.1, bloom: 0.8, stars: 1 },
  sunset:  { top: '#2a1d4a', horizon: '#ff9150', sun: '#ffd27a', dir: [-0.8, 0.12, -0.2], sunColor: '#ffc27a', sunI: 3.0, amb: '#a08aa8', ambI: 0.5, fog: '#c7876a', fogD: 0.0035, exposure: 1.05, bloom: 0.6, stars: 0.1 },
  storm:   { top: '#1a1f26', horizon: '#48525e', sun: '#8a95a3', dir: [0.3, 0.5, 0.6], sunColor: '#b9c4d4', sunI: 1.3, amb: '#5a6573', ambI: 0.5, fog: '#4a535e', fogD: 0.0095, exposure: 1.0, bloom: 0.3, stars: 0 },
  desert:  { top: '#2f6fb5', horizon: '#f5d6a0', sun: '#fff0c8', dir: [0.5, 0.55, -0.2], sunColor: '#ffe2b0', sunI: 3.6, amb: '#f0d2a0', ambI: 0.55, fog: '#e8caa0', fogD: 0.003, exposure: 1.05, bloom: 0.3, stars: 0 }
};

function makeTexture(kind) {
  const pal = {
    asphalt: ['#2a2c31', '#3a3d45', '#1d1f23'],
    grass: ['#2f5d2a', '#3f7a35', '#24481f'],
    sand: ['#d8c08a', '#c6a86f', '#e6d2a2'],
    concrete: ['#8a8d91', '#777b80', '#9ea2a7'],
    snow: ['#eef3f8', '#dfe7f0', '#ffffff']
  }[kind];
  if (!pal) return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = pal[0];
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = pal[1 + (i % 2)];
    g.globalAlpha = 0.2 + Math.random() * 0.25;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2.5, 1 + Math.random() * 2.5);
  }
  g.globalAlpha = 1;
  if (kind === 'asphalt') {
    g.fillStyle = 'rgba(230,220,140,0.55)';
    g.fillRect(0, 124, 256, 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function softDotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

const SKY_VS = `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position,1.0);
  gl_Position = projectionMatrix * p;
}`;
const SKY_FS = `
uniform vec3 top; uniform vec3 horizon; uniform vec3 sunCol; uniform vec3 sunDir; uniform float stars;
varying vec3 vDir;
float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(horizon, top, pow(clamp(h,0.0,1.0), 0.45));
  col = mix(col, horizon*0.55, smoothstep(0.0,-0.25,h));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  col += sunCol * (pow(s, 600.0)*6.0 + pow(s, 24.0)*0.45 + pow(s, 4.0)*0.12);
  if(stars > 0.0 && h > 0.02){
    float st = step(0.9965, hash(floor(d*420.0)));
    col += vec3(st) * stars * smoothstep(0.02, 0.35, h) * 0.9;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export class WorldEngine {
  constructor(canvas, hooks = {}) {
    this.canvas = canvas;
    this.hooks = hooks;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 3000);
    this.camera.rotation.order = 'YXZ';
    this.dotTex = softDotTexture();

    this.keys = new Set();
    this.yaw = 0;
    this.pitch = 0;
    this.locked = false;
    this.mode = 'free';
    this.paused = false;
    this.time = 0;
    this.cineTime = 0;
    this.scene = null;
    this.world = null;
    this.fps = 0;
    this._fpsAcc = 0;
    this._fpsN = 0;
    this._hudAcc = 0;

    this.composer = null;
    this.bindInput();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.clock = new THREE.Clock();
    this._raf = requestAnimationFrame(() => this.loop());
  }

  // ---------- input ----------
  bindInput() {
    const c = this.canvas;
    c.addEventListener('click', () => {
      if ((this.mode === 'player' || this.mode === 'free') && !this.locked) {
        c.requestPointerLock?.();
      }
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === c;
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.yaw -= e.movementX * 0.0022;
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - e.movementY * 0.0022));
    });
    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      this.keys.add(e.code);
      if (e.code === 'KeyP') this.setPaused(!this.paused);
      if (e.code === 'Digit1') this.setMode('player');
      if (e.code === 'Digit2') this.setMode('free');
      const n = Number(e.key);
      if (n >= 3 && this.world) {
        const cins = this.getModes().filter(m => m.startsWith('cinematic:'));
        if (cins[n - 3]) this.setMode(cins[n - 3]);
      }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) this.composer.setSize(w, h);
  }

  // ---------- world building ----------
  load(scene) {
    this.disposeWorld();
    const env = scene.env;
    const pre = PRESETS[env.preset] || PRESETS.day;
    const skyTop = env.sky.top || pre.top;
    const skyHor = env.sky.horizon || pre.horizon;
    const skySun = env.sky.sun || pre.sun;
    const sunDir = V(env.sun.dir || pre.dir).normalize();
    const sunCol = env.sun.color || pre.sunColor;

    this.scene = new THREE.Scene();
    this.world = { scene, byName: new Map(), statics: [], bodies: [], motions: [], particles: [], water: null, curves: {}, sun: null, lightsAll: [], groundY: env.ground.y, gravity: scene.player?.gravity ?? 24 };

    // Sky dome -> also used for image-based lighting (reflections on every PBR surface)
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VS,
      fragmentShader: SKY_FS,
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        top: { value: new THREE.Color(skyTop) },
        horizon: { value: new THREE.Color(skyHor) },
        sunCol: { value: new THREE.Color(skySun).multiplyScalar(1.0) },
        sunDir: { value: sunDir.clone() },
        stars: { value: pre.stars }
      }
    });
    const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), skyMat);
    this.skyMesh = skyMesh;
    this.scene.add(skyMesh);
    const envScene = new THREE.Scene();
    envScene.add(skyMesh.clone());
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(envScene, 0.02).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 1;

    // Fog
    const fogCol = env.fog?.color || pre.fog;
    const fogDen = env.fog ? env.fog.density : pre.fogD;
    this.scene.fog = new THREE.FogExp2(new THREE.Color(fogCol), fogDen);

    // Lights
    const hemi = new THREE.HemisphereLight(new THREE.Color(env.ambient.color || pre.amb), new THREE.Color('#1a1a1e'), env.ambient.intensity ?? pre.ambI);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(new THREE.Color(sunCol), env.sun.intensity ?? pre.sunI);
    sun.position.copy(sunDir).multiplyScalar(160);
    sun.castShadow = env.sun.shadows !== false;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -90; sc.right = 90; sc.top = 90; sc.bottom = -90; sc.near = 10; sc.far = 400;
    sc.updateProjectionMatrix();
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.world.sun = sun;
    this.world.sunDir = sunDir.clone();

    // Ground
    const g = env.ground;
    const gtex = makeTexture(g.texture);
    if (gtex) gtex.repeat.set(g.size / 10, g.size / 10);
    const gmat = new THREE.MeshStandardMaterial({ color: new THREE.Color(g.color), roughness: g.rough, metalness: g.metal, map: gtex, envMapIntensity: 0.6 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(g.size, g.size), gmat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = g.y;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Water
    if (env.water) {
      const w = env.water;
      const geo = new THREE.PlaneGeometry(w.size, w.size, 56, 56);
      geo.rotateX(-Math.PI / 2);
      const wmat = new THREE.MeshStandardMaterial({ color: new THREE.Color(w.color), roughness: w.rough, metalness: 0.15, transparent: true, opacity: 0.93, envMapIntensity: 1.4 });
      const mesh = new THREE.Mesh(geo, wmat);
      mesh.position.y = w.y;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.world.water = { mesh, base: Float32Array.from(geo.attributes.position.array), speed: w.speed, y: w.y };
    }

    // Objects
    const geoCache = new Map();
    const matFor = (o) => new THREE.MeshStandardMaterial({
      color: new THREE.Color(o.color),
      metalness: Math.min(1, Math.max(0, o.metal)),
      roughness: Math.min(1, Math.max(0, o.rough)),
      transparent: o.opacity < 1,
      opacity: o.opacity,
      emissive: o.emissive ? new THREE.Color(o.emissive.color) : new THREE.Color(0, 0, 0),
      emissiveIntensity: o.emissive ? o.emissive.intensity : 0,
      envMapIntensity: 0.8
    });
    const geometryFor = (o) => {
      const key = o.kind + JSON.stringify([o.size, o.radius, o.height]);
      if (geoCache.has(key)) return geoCache.get(key);
      let geo;
      if (o.kind === 'box') geo = new THREE.BoxGeometry(o.size[0], o.size[1], o.size[2]);
      else if (o.kind === 'sphere') geo = new THREE.SphereGeometry(o.radius, 28, 16);
      else if (o.kind === 'cylinder') geo = new THREE.CylinderGeometry(o.radius, o.radius, o.height, 24);
      else geo = new THREE.PlaneGeometry(o.size[0], o.size[1]);
      geoCache.set(key, geo);
      return geo;
    };
    const halfOf = (o) => {
      if (o.kind === 'box') return [o.size[0] / 2, o.size[1] / 2, o.size[2] / 2];
      if (o.kind === 'sphere') return [o.radius, o.radius, o.radius];
      if (o.kind === 'cylinder') return [o.radius, o.height / 2, o.radius];
      return [o.size[0] / 2, o.size[1] / 2, 0.01];
    };

    const objMeshes = new Map();
    for (const o of scene.objects) {
      const mesh = new THREE.Mesh(geometryFor(o), matFor(o));
      mesh.name = o.name;
      mesh.castShadow = !!o.shadow;
      mesh.receiveShadow = true;
      mesh.position.set(o.pos[0], o.pos[1], o.pos[2]);
      mesh.rotation.set(o.rot[0] * DEG, o.rot[1] * DEG, o.rot[2] * DEG, 'YXZ');
      const base = { pos: [...o.pos], rot: [o.rot[0] * DEG, o.rot[1] * DEG, o.rot[2] * DEG], scale: [1, 1, 1] };
      mesh.userData.base = base;
      this.world.byName.set(o.name, { obj: mesh, base, kind: o.kind, isLight: false });
      objMeshes.set(o.name, mesh);
      if (o.dynamic) {
        this.scene.add(mesh);
        this.world.bodies.push({ obj: mesh, half: halfOf(o), vel: new THREE.Vector3(), bounce: o.dynamic.bounce, start: [...o.pos], mesh });
      } else {
        this.scene.add(mesh);
      }
    }
    // Attachments (children follow parents)
    for (const a of scene.attachments || []) {
      const child = objMeshes.get(a.child);
      const parent = objMeshes.get(a.parent);
      if (child && parent && child !== parent) {
        this.scene.remove(child);
        parent.add(child);
      }
    }
    // Static colliders (after the scene graph is settled)
    this.scene.updateMatrixWorld(true);
    for (const o of scene.objects) {
      if (!o.solid || o.dynamic) continue;
      const mesh = objMeshes.get(o.name);
      if (!mesh || mesh.parent !== this.scene) continue;
      const box = new THREE.Box3().setFromObject(mesh);
      this.world.statics.push({ min: box.min.clone(), max: box.max.clone() });
    }
    // Dynamic bodies: skip colliding with each other, but collide with statics and ground
    // Lights
    const lightLimit = 24;
    scene.lights.forEach((L, idx) => {
      const pl = new THREE.PointLight(new THREE.Color(L.color), L.intensity, L.range, 2);
      pl.position.set(L.pos[0], L.pos[1], L.pos[2]);
      pl.userData.base = { intensity: L.intensity };
      this.scene.add(pl);
      const marker = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(L.color), toneMapped: false }));
      marker.position.copy(pl.position);
      this.scene.add(marker);
      if (idx >= lightLimit) pl.visible = false;
      this.world.byName.set(L.name, { obj: pl, base: { pos: [...L.pos] }, isLight: true, flicker: L.flicker, marker });
      this.world.lightsAll.push(pl);
    });

    // Particles
    for (const P of scene.particles) this.world.particles.push(this.makeParticles(P));
    // Paths
    for (const [name, p] of Object.entries(scene.paths)) {
      this.world.curves[name] = new THREE.CatmullRomCurve3(p.points.map(V), p.closed, 'centripetal');
    }
    // Motions
    for (const m of scene.motions) {
      const e = this.world.byName.get(m.target);
      if (!e) continue;
      this.world.motions.push({ ...m, entry: e });
    }
    this.world.scene = scene;
    this.scene.updateMatrixWorld(true);

    // Player & camera
    this.player = null;
    if (scene.player) {
      this.player = {
        pos: V(scene.player.pos), vel: new THREE.Vector3(), grounded: false, cfg: scene.player, inWater: false
      };
    }
    this.freePos = scene.camera ? V(scene.camera.pos) : new THREE.Vector3(0, 6, 14);
    const look = scene.camera?.look ?? [0, 0, 0];
    this.setLookAngles(this.freePos, this.resolveLook(look));
    this.camera.fov = scene.camera?.fov ?? 55;
    this.camera.updateProjectionMatrix();

    // Bloom + composer (rebuilt per world for correct exposure)
    const size = this.renderer.getSize(new THREE.Vector2());
    this.composer?.dispose?.();
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), env.bloom ?? pre.bloom, 0.45, 0.82);
    this.composer.addPass(bloom);
    this.composer.addPass(new OutputPass());
    this.renderer.toneMappingExposure = env.exposure ?? pre.exposure;
    this.composer.setSize(size.x, size.y);

    this.mode = 'none';
    this.setMode(scene.start.mode === 'cinematic' ? `cinematic:${scene.start.name}` : scene.start.mode);
    this.hooks.onLoad?.(scene);
  }

  disposeWorld() {
    if (!this.scene) return;
    this.scene.traverse((o) => {
      o.geometry?.dispose?.();
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(m => { m.map?.dispose?.(); m.dispose?.(); });
      }
    });
    this.scene = null;
    this.world = null;
  }

  makeParticles(P) {
    const count = Math.max(20, Math.min(1500, Math.round(P.rate)));
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const ph = new Float32Array(count);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const additive = P.kind === 'sparks' || P.kind === 'fireflies';
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(P.color), size: P.size * (P.kind === 'smoke' ? 6 : 1), map: this.dotTex,
      transparent: true, depthWrite: false, sizeAttenuation: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      opacity: P.kind === 'smoke' ? 0.35 : 0.9
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.scene.add(pts);
    const sys = { P, pts, pos, vel, ph, count, life: new Float32Array(count) };
    for (let i = 0; i < count; i++) {
      ph[i] = Math.random() * 6.28;
      this.respawnParticle(sys, i, true);
    }
    return sys;
  }

  respawnParticle(sys, i, initial = false) {
    const P = sys.P;
    const r = Math.sqrt(Math.random()) * P.spread;
    const a = Math.random() * 6.2832;
    const x = P.pos[0] + Math.cos(a) * r;
    const z = P.pos[2] + Math.sin(a) * r;
    let y, vx = 0, vy = 0, vz = 0;
    const s = P.speed;
    switch (P.kind) {
      case 'rain': y = P.pos[1] + P.height * (initial ? Math.random() : 1); vy = -(16 + Math.random() * 8) * s; vx = 1.2; break;
      case 'snow': y = P.pos[1] + P.height * (initial ? Math.random() : 1); vy = -(1 + Math.random()) * s; break;
      case 'sparks': y = P.pos[1] + (initial ? Math.random() * 2 : 0); vx = (Math.random() - 0.5) * 4 * s; vy = (4 + Math.random() * 6) * s; vz = (Math.random() - 0.5) * 4 * s; break;
      case 'smoke': y = P.pos[1] + (initial ? Math.random() * P.height : 0); vy = (0.8 + Math.random() * 0.6) * s; vx = 0.3; break;
      default: y = P.pos[1] + Math.random() * P.height; vx = (Math.random() - 0.5) * 0.4; vy = (Math.random() - 0.5) * 0.3; vz = (Math.random() - 0.5) * 0.4;
    }
    sys.pos[i * 3] = x; sys.pos[i * 3 + 1] = y; sys.pos[i * 3 + 2] = z;
    sys.vel[i * 3] = vx; sys.vel[i * 3 + 1] = vy; sys.vel[i * 3 + 2] = vz;
    sys.life[i] = 1.5 + Math.random() * 2;
  }

  updateParticles(dt, t) {
    for (const sys of this.world.particles) {
      const P = sys.P;
      const top = P.pos[1] + P.height;
      for (let i = 0; i < sys.count; i++) {
        const k = i * 3;
        if (P.kind === 'sparks') { sys.vel[k + 1] -= 9.8 * dt; sys.life[i] -= dt; }
        if (P.kind === 'snow') { sys.pos[k] += Math.sin(t * 0.9 + sys.ph[i]) * 0.6 * dt; sys.pos[k + 2] += Math.cos(t * 0.7 + sys.ph[i]) * 0.5 * dt; }
        if (P.kind === 'fireflies' || P.kind === 'dust') {
          sys.vel[k] += (Math.random() - 0.5) * 0.8 * dt;
          sys.vel[k + 2] += (Math.random() - 0.5) * 0.8 * dt;
        }
        sys.pos[k] += sys.vel[k] * dt;
        sys.pos[k + 1] += sys.vel[k + 1] * dt;
        sys.pos[k + 2] += sys.vel[k + 2] * dt;
        const out = Math.abs(sys.pos[k] - P.pos[0]) > P.spread * 1.05 || Math.abs(sys.pos[k + 2] - P.pos[2]) > P.spread * 1.05
          || sys.pos[k + 1] < P.pos[1] - 1 || sys.pos[k + 1] > top + 1;
        if (out || (P.kind === 'sparks' && sys.life[i] <= 0)) this.respawnParticle(sys, i);
      }
      sys.pts.geometry.attributes.position.needsUpdate = true;
    }
  }

  // ---------- helpers ----------
  resolveLook(look) {
    if (Array.isArray(look)) return V(look);
    const e = this.world?.byName.get(look.name);
    if (e) return e.obj.getWorldPosition(new THREE.Vector3());
    return new THREE.Vector3();
  }

  setLookAngles(pos, target) {
    const d = target.clone().sub(pos);
    if (d.lengthSq() < 1e-8) d.set(0, 0, -1);
    d.normalize();
    this.yaw = Math.atan2(-d.x, -d.z);
    this.pitch = Math.asin(Math.max(-1, Math.min(1, d.y)));
  }

  getModes() {
    if (!this.world) return [];
    const modes = [];
    if (this.world.scene.player) modes.push('player');
    modes.push('free');
    for (const name of Object.keys(this.world.scene.cinematics)) modes.push(`cinematic:${name}`);
    return modes;
  }

  setMode(mode) {
    if (!this.world) return;
    if (mode === 'player' && !this.player) return;
    if (mode.startsWith('cinematic:') && !this.world.scene.cinematics[mode.slice(10)]) return;
    const prev = this.mode;
    if (mode === 'player' && prev !== 'player') {
      if (prev === 'free') {
        // drop in from the free camera: keep the view direction and fall from camera height
        this.player.pos.copy(this.freePos);
        this.player.pos.y -= this.player.cfg.height * 0.9;
      } else if (prev !== 'none') {
        this.player.pos.set(...this.player.cfg.pos);
      } else {
        this.player.pos.set(...this.player.cfg.pos);
        this.yaw = 0;
        this.pitch = 0;
      }
      this.player.vel.set(0, 0, 0);
    }
    if (mode === 'free' && prev !== 'free' && prev !== 'none') {
      this.freePos.copy(this.camera.position);
    }
    if (mode.startsWith('cinematic:')) {
      this.cineTime = 0;
      this.cineName = mode.slice(10);
    }
    this.mode = mode;
    if (mode.startsWith('cinematic:') && document.pointerLockElement) document.exitPointerLock();
    this.hooks.onMode?.(mode);
  }

  setPaused(p) {
    this.paused = p;
    this.hooks.onPause?.(p);
  }

  seekCinematic(t) {
    this.cineTime = t;
  }

  // ---------- simulation ----------
  playhead(t, m) {
    const tt = t - (m.delay || 0);
    if (tt < 0) return null;
    const over = Math.max(m.over || 0.0001, 0.0001);
    let p;
    if (m.mode === 'once') p = Math.min(tt / over, 1);
    else if (m.mode === 'loop') p = (tt % over) / over;
    else { const c = tt % (2 * over); p = c < over ? c / over : 2 - c / over; }
    return ease(p, m.ease || 'linear');
  }

  applyMotions(t) {
    for (const m of this.world.motions) {
      const { obj, base } = m.entry;
      switch (m.type) {
        case 'move': {
          const p = this.playhead(t, m);
          if (p === null) break;
          obj.position.set(
            lerp(base.pos[0], m.to[0], p),
            lerp(base.pos[1], m.to[1], p),
            lerp(base.pos[2], m.to[2], p));
          break;
        }
        case 'rotate': {
          const p = this.playhead(t, m);
          if (p === null) break;
          obj.rotation[m.axis] = (base.rot ? base.rot[ax(m.axis)] : 0) + lerp(m.from, m.to, p) * DEG;
          break;
        }
        case 'scale': {
          const p = this.playhead(t, m);
          if (p === null) break;
          obj.scale.setScalar(lerp(1, m.to, p));
          break;
        }
        case 'along': {
          const p = this.playhead(t, m);
          const curve = this.world.curves[m.path];
          if (p === null || !curve) break;
          obj.position.copy(curve.getPointAt(p));
          if (m.face) {
            const tan = curve.getTangentAt(p);
            obj.lookAt(obj.position.clone().add(tan));
          }
          break;
        }
        case 'spin': {
          const ai = ax(m.axis);
          obj.rotation[m.axis] = (base.rot ? base.rot[ai] : 0) + t * m.speed * DEG;
          break;
        }
        case 'bob': {
          const ai = ax(m.axis);
          obj.position[m.axis] = base.pos[ai] + Math.sin((t / m.period) * Math.PI * 2) * m.amplitude;
          break;
        }
        case 'orbit': {
          const a = t * m.speed * DEG;
          obj.position.set(m.center[0] + Math.cos(a) * m.radius, base.pos[1], m.center[2] + Math.sin(a) * m.radius);
          break;
        }
        case 'flicker': {
          const f = m.entry.flicker || { amount: m.amount, speed: m.speed };
          const n = 0.5 + 0.5 * (Math.sin(t * f.speed * 1.3) * 0.5 + Math.sin(t * f.speed * 3.7 + 1.7) * 0.3 + Math.sin(t * f.speed * 7.1) * 0.2);
          const k = 1 - f.amount * (1 - n);
          if (m.entry.isLight) {
            obj.intensity = obj.userData.base.intensity * k;
          } else if (obj.material?.emissiveIntensity !== undefined) {
            obj.material.emissiveIntensity = k;
          }
          break;
        }
        default: break;
      }
    }
  }

  stepWater(t) {
    const w = this.world.water;
    if (!w) return;
    const pos = w.mesh.geometry.attributes.position;
    const b = w.base;
    for (let i = 0; i < pos.count; i++) {
      const x = b[i * 3], z = b[i * 3 + 2];
      pos.array[i * 3 + 1] = 0.18 * Math.sin(x * 0.07 + t * 1.1 * w.speed) + 0.12 * Math.sin(z * 0.11 - t * 0.9 * w.speed) + 0.05 * Math.sin((x + z) * 0.31 + t * 2.3 * w.speed);
    }
    pos.needsUpdate = true;
    w.mesh.geometry.computeVertexNormals();
  }

  // Collision helpers -----------------------------------------------------
  // body: { pos, vel, half, bounce, grounded }
  resolveStatics(body, axis) {
    const h = body.half, p = body.pos;
    const eps = 1e-4;
    for (const c of this.world.statics) {
      const bmin = [p.x - h[0], p.y - h[1], p.z - h[2]];
      const bmax = [p.x + h[0], p.y + h[1], p.z + h[2]];
      const cmin = [c.min.x, c.min.y, c.min.z], cmax = [c.max.x, c.max.y, c.max.z];
      let overlap = true;
      for (let i = 0; i < 3; i++) {
        if (!(bmin[i] < cmax[i] - eps && bmax[i] > cmin[i] + eps)) { overlap = false; break; }
      }
      if (!overlap) continue;
      const ai = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
      const v = body.vel[axis];
      if (v > 0) {
        p[axis] = cmin[ai] - h[ai];
        body.vel[axis] = -v * body.bounce;
      } else {
        p[axis] = cmax[ai] + h[ai];
        body.vel[axis] = -v * body.bounce;
      }
      if (axis === 'y' && p[axis] > cmax[1] - 1e-3 && body.vel.y === 0) body.grounded = true;
      if (axis === 'y' && v < 0) body.grounded = true;
    }
  }

  resolveGround(body) {
    const gy = this.world.groundY + body.half[1];
    if (body.pos.y < gy) {
      body.pos.y = gy;
      if (body.vel.y < 0) body.vel.y = -body.vel.y * body.bounce;
      body.grounded = true;
    }
  }

  integrate(body, dt) {
    body.grounded = false;
    body.vel.y -= this.world.gravity * dt;
    body.pos.x += body.vel.x * dt; this.resolveStatics(body, 'x');
    body.pos.z += body.vel.z * dt; this.resolveStatics(body, 'z');
    body.pos.y += body.vel.y * dt; this.resolveStatics(body, 'y');
    this.resolveGround(body);
    if (body.grounded && body.friction !== false) {
      const f = Math.exp(-5 * dt);
      body.vel.x *= f; body.vel.z *= f;
      if (Math.abs(body.vel.y) < 0.2) body.vel.y = 0;
    }
  }

  stepPhysics(dt) {
    const bodies = this.world.bodies;
    for (const b of bodies) {
      const rb = { pos: b.obj.position, vel: b.vel, half: b.half, bounce: b.bounce, grounded: false };
      this.integrate(rb, dt);
      if (this.player) {
        // The player shoves dynamic bodies it overlaps.
        const pp = this.player.pos, ph = this.player.cfg;
        const cy = pp.y + ph.height / 2;
        const dx = b.obj.position.x - pp.x, dz = b.obj.position.z - pp.z, dy = b.obj.position.y - cy;
        const hx = b.half[0] + ph.radius, hy = b.half[1] + ph.height / 2, hz = b.half[2] + ph.radius;
        if (Math.abs(dx) < hx && Math.abs(dz) < hz && Math.abs(dy) < hy) {
          // impulse proportional to the player's speed, lighter bodies move more
          const m = 1 / Math.max(0.2, b.half[0] * b.half[1] * b.half[2]);
          b.vel.x += this.player.vel.x * Math.min(m, 4) * dt * 8;
          b.vel.z += this.player.vel.z * Math.min(m, 4) * dt * 8;
        }
      }
      if (b.obj.position.y < -150) { b.obj.position.set(...b.start); b.vel.set(0, 0, 0); }
    }
  }

  stepPlayer(dt, input) {
    const P = this.player;
    const cfg = P.cfg;
    const water = this.world.water;
    P.inWater = !!water && P.pos.y < water.y + 0.3;
    const sprint = input.shift ? 1.8 : 1;
    const speed = cfg.speed * sprint * (P.inWater ? 0.45 : 1);
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = new THREE.Vector3();
    if (input.w) wish.add(fwd);
    if (input.s) wish.sub(fwd);
    if (input.d) wish.add(right);
    if (input.a) wish.sub(right);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed);
    const k = 1 - Math.exp(-10 * dt);
    P.vel.x += (wish.x - P.vel.x) * k;
    P.vel.z += (wish.z - P.vel.z) * k;
    // centre-based collision: the player's position is at the feet, collision uses the centre
    const body = { pos: P.pos.clone().add(new THREE.Vector3(0, cfg.height / 2, 0)), vel: P.vel, half: [cfg.radius, cfg.height / 2, cfg.radius], bounce: 0, grounded: false, friction: false };
    this.integrate(body, dt);
    P.pos.copy(body.pos).sub(new THREE.Vector3(0, cfg.height / 2, 0));
    P.vel.copy(body.vel);
    P.grounded = body.grounded;
    if (P.grounded && input.space && !P.inWater) P.vel.y = cfg.jump;
    if (P.inWater && input.space) P.vel.y = Math.min(P.vel.y + 30 * dt, 3);
    if (P.pos.y < this.world.groundY - 80) {
      P.pos.set(...cfg.pos); P.vel.set(0, 0, 0);
    }
    const eye = P.pos.clone().add(new THREE.Vector3(0, cfg.height * 0.9, 0));
    this.camera.position.copy(eye);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  stepFree(dt, input) {
    const speed = 18 * (input.shift ? 3 : 1);
    const dir = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const mv = new THREE.Vector3();
    if (input.w) mv.add(dir);
    if (input.s) mv.sub(dir);
    if (input.d) mv.add(right);
    if (input.a) mv.sub(right);
    if (input.space) mv.y += 1;
    if (input.ctrl) mv.y -= 1;
    if (mv.lengthSq() > 0) this.freePos.addScaledVector(mv.normalize(), speed * dt);
    this.camera.position.copy(this.freePos);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  stepCinematic(dt) {
    const cin = this.world.scene.cinematics[this.cineName];
    if (!cin) return;
    if (!this.paused) this.cineTime += dt;
    const D = cin.duration;
    let t = this.cineTime;
    if (cin.mode === 'loop') t = t % D;
    else if (cin.mode === 'yoyo') { const c = t % (2 * D); t = c < D ? c : 2 * D - c; }
    else t = Math.min(t, D);
    this.cineT = t;
    const keys = cin.keys;
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1].t) i++;
    const k0 = keys[i], k1 = keys[Math.min(i + 1, keys.length - 1)];
    const pm = keys[Math.max(i - 1, 0)], pn = keys[Math.min(i + 2, keys.length - 1)];
    let u = k1.t > k0.t ? (t - k0.t) / (k1.t - k0.t) : 1;
    u = Math.max(0, Math.min(1, u));
    const e = ease(u, k1.ease || 'inout');
    const cr = (a, b, c, d, s) => 0.5 * ((2 * b) + (-a + c) * s + (2 * a - 5 * b + 4 * c - d) * s * s + (-a + 3 * b - 3 * c + d) * s * s * s);
    const P0 = V(pm.pos), P1 = V(k0.pos), P2 = V(k1.pos), P3 = V(pn.pos);
    const pos = new THREE.Vector3(cr(P0.x, P1.x, P2.x, P3.x, e), cr(P0.y, P1.y, P2.y, P3.y, e), cr(P0.z, P1.z, P2.z, P3.z, e));
    if (k0 === k1) pos.copy(P1);
    const L0 = this.resolveLook(k0.look), L1 = this.resolveLook(k1.look);
    const look = L0.clone().lerp(L1, e);
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
    this.camera.fov = lerp(k0.fov, k1.fov, e);
    this.camera.updateProjectionMatrix();
    this.hooks.onCinematic?.(t, D);
  }

  // ---------- main loop ----------
  loop() {
    this._raf = requestAnimationFrame(() => this.loop());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this._fpsAcc += dt; this._fpsN++;
    if (this._fpsAcc > 0.5) { this.fps = Math.round(this._fpsN / this._fpsAcc); this._fpsAcc = 0; this._fpsN = 0; }
    if (this.world) {
      const input = {
        w: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
        s: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
        a: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
        d: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
        space: this.keys.has('Space'),
        shift: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
        ctrl: this.keys.has('ControlLeft') || this.keys.has('KeyC')
      };
      const sdt = this.paused ? 0 : dt;
      if (!this.paused) this.time += dt;
      if (this.mode === 'player' && this.player) {
        // fixed sub-stepping keeps collisions stable
        const steps = Math.max(1, Math.ceil(sdt / (1 / 120)));
        for (let s = 0; s < steps; s++) {
          this.stepPlayer(sdt / steps, input);
          this.stepPhysics(sdt / steps);
        }
      } else if (this.mode === 'free') {
        this.stepFree(dt, input);
        this.stepPhysics(sdt);
      } else if (this.mode.startsWith('cinematic:')) {
        this.stepCinematic(sdt);
        this.stepPhysics(sdt);
      }
      if (!this.mode.startsWith('cinematic:')) {
        this.camera.fov = this.world.scene.camera?.fov ?? 55;
        this.camera.updateProjectionMatrix();
      }
      if (!this.paused) {
        this.applyMotions(this.time);
        this.updateParticles(sdt, this.time);
        this.stepWater(this.time);
      }
      // light markers follow lights; sun follows the player for shadow coverage
      for (const e of this.world.byName.values()) {
        if (e.isLight && e.marker) e.marker.position.copy(e.obj.position);
      }
      if (this.world.sun) {
        const focus = this.player ? this.player.pos : this.camera.position;
        this.world.sun.target.position.copy(focus);
        this.world.sun.position.copy(focus).addScaledVector(this.world.sunDir, 160);
        this.world.sun.target.updateMatrixWorld();
      }
      if (this.skyMesh) this.skyMesh.position.copy(this.camera.position);
      this._hudAcc += dt;
      if (this._hudAcc > 0.25) {
        this._hudAcc = 0;
        this.hooks.onFrame?.({ fps: this.fps, pos: this.camera.position.clone(), mode: this.mode, paused: this.paused });
      }
      this.composer.render();
    } else {
      this.renderer.render(new THREE.Scene(), this.camera);
    }
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    this.disposeWorld();
    this.renderer.dispose();
  }
}

function lerp(a, b, t) { return a + (b - a) * t; }
function ax(a) { return a === 'x' ? 0 : a === 'y' ? 1 : 2; }
function ease(p, kind) {
  switch (kind) {
    case 'in': return p * p;
    case 'out': return 1 - (1 - p) * (1 - p);
    case 'inout': return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    default: return p;
  }
}

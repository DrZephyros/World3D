// WorldScript (.world) parser.
// Pure ES module: no DOM dependencies, so it runs in the browser and in Node for tests.
// parseWorld(text) -> { scene, errors:[{line,message}], ok }

export const WORLDLANG_VERSION = '1.0';

export const COLOR_NAMES = {
  black: '#000000', white: '#ffffff', red: '#e53935', green: '#43a047', blue: '#1e88e5',
  yellow: '#fdd835', orange: '#fb8c00', purple: '#8e24aa', pink: '#ec407a', cyan: '#00bcd4',
  gray: '#9e9e9e', grey: '#9e9e9e', brown: '#6d4c41', navy: '#1a237e', gold: '#d4a017',
  silver: '#c0c0c0', sand: '#d8c3a5', concrete: '#8a8d91', asphalt: '#2a2c31', steel: '#5b6770',
  rust: '#8b4a2b', teal: '#008080', night: '#0b0f1e', sunset: '#ff7a45', water: '#1b4f72',
  neon: '#ff2fa6', lime: '#b5ff3a', leaf: '#2e7d32', snow: '#f4f7fb', dirt: '#6b5034'
};

const NUM_RE = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
const TIME_RE = /^[+-]?(\d+\.?\d*|\.\d+)(s|ms)?$/i;
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const MAX_OBJECTS = 6000;
const EASES = ['linear', 'in', 'out', 'inout'];
const PRESETS = ['dusk', 'day', 'night', 'sunset', 'storm', 'desert'];
const PARTICLE_KINDS = ['snow', 'rain', 'sparks', 'smoke', 'dust', 'fireflies'];
const SHAPES = ['box', 'cylinder', 'sphere', 'tree', 'light'];

export function parseColor(s) {
  if (typeof s !== 'string') return null;
  if (HEX_RE.test(s)) {
    let h = s.slice(1);
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    return '#' + h.toLowerCase();
  }
  return COLOR_NAMES[s.toLowerCase()] || null;
}

// '#' starts a comment only when it is followed by whitespace (so #hex colors survive). '//' always comments.
function stripComment(line) {
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQ = !inQ;
    else if (!inQ) {
      if (c === '/' && line[i + 1] === '/') return line.slice(0, i);
      if (c === '#' && (i === 0 || /\s/.test(line[i - 1])) && (i + 1 >= line.length || /\s/.test(line[i + 1]))) {
        return line.slice(0, i);
      }
    }
  }
  return line;
}

function tokenize(line) {
  const out = [];
  const re = /"([^"]*)"|([^\s]+)/g;
  let m;
  while ((m = re.exec(line))) {
    if (m[1] !== undefined) out.push({ v: m[1], str: true });
    else out.push({ v: m[2], str: false });
  }
  return out;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Option schema: key -> value kind.
const SCHEMA = {
  at: 'n3', rot: 'n3', dir: 'n3', around: 'n3', clear: 'n3',
  size: 'nvar3', to: 'nvar3', radius: 'n1', height: 'n1', hrange: 'n2', footprint: 'n2',
  within: 'n4', points: 'nums', from: 'n1', count: 'n1',
  color: 'color', colors: 'colors', emissive: 'colorNum',
  metal: 'n1', rough: 'n1', opacity: 'n1', intensity: 'n1', range: 'n1',
  mass: 'n1', bounce: 'n1', rate: 'n1', spread: 'n1', speed: 'n1', density: 'n1',
  amount: 'n1', amplitude: 'n1', y: 'n1', fov: 'n1', seed: 'n1',
  solid: 'onoff', shadow: 'onoff', shadows: 'onoff',
  dynamic: 'flag', closed: 'flag', face: 'flag', loop: 'flag', yoyo: 'flag', once: 'flag',
  kind: 'word', axis: 'word', ease: 'word', along: 'word', texture: 'word', preset: 'word',
  top: 'color', horizon: 'color', sun: 'color', over: 'time', delay: 'time', period: 'time', duration: 'time',
  look: 'look', jump: 'n1', gravity: 'n1'
};

function parseTime(s) {
  return s.toLowerCase().endsWith('ms') ? parseFloat(s) / 1000 : parseFloat(s);
}

function parseOpts(toks, start, extra) {
  const schema = extra ? { ...SCHEMA, ...extra } : SCHEMA;
  const out = {};
  let i = start;
  while (i < toks.length) {
    const t = toks[i];
    const k = t.v.toLowerCase();
    if (t.str || !Object.prototype.hasOwnProperty.call(schema, k)) {
      throw new Error(`unknown option '${t.v}'`);
    }
    const kind = schema[k];
    i++;
    const takeNums = (min, max) => {
      const a = [];
      while (i < toks.length && a.length < max && !toks[i].str && NUM_RE.test(toks[i].v)) {
        a.push(parseFloat(toks[i].v));
        i++;
      }
      if (a.length < min) {
        throw new Error(`'${k}' needs ${min === max ? min : min + ' to ' + max} number(s)`);
      }
      return a;
    };
    const need = () => {
      if (i >= toks.length) throw new Error(`'${k}' is missing a value`);
      return toks[i];
    };
    switch (kind) {
      case 'flag': out[k] = true; break;
      case 'n1': out[k] = takeNums(1, 1)[0]; break;
      case 'n2': out[k] = takeNums(2, 2); break;
      case 'n3': out[k] = takeNums(3, 3); break;
      case 'n4': out[k] = takeNums(4, 4); break;
      case 'nvar3': out[k] = takeNums(1, 3); break;
      case 'nums': out[k] = takeNums(1, Infinity); break;
      case 'color': {
        const c = parseColor(need().v);
        if (!c || need().str) throw new Error(`'${k}' needs a color (#rrggbb or a name like red)`);
        out[k] = c; i++; break;
      }
      case 'colorNum': {
        const c = parseColor(need().v);
        if (!c) throw new Error(`'${k}' needs a color`);
        i++;
        let inten = 1;
        if (i < toks.length && !toks[i].str && NUM_RE.test(toks[i].v)) { inten = parseFloat(toks[i].v); i++; }
        out[k] = { color: c, intensity: inten };
        break;
      }
      case 'colors': {
        const a = [];
        while (i < toks.length && !toks[i].str && parseColor(toks[i].v)) { a.push(parseColor(toks[i].v)); i++; }
        if (!a.length) throw new Error(`'${k}' needs one or more colors`);
        out[k] = a; break;
      }
      case 'onoff': {
        const v = need().v.toLowerCase();
        if (['on', 'true', 'yes'].includes(v)) out[k] = true;
        else if (['off', 'false', 'no'].includes(v)) out[k] = false;
        else throw new Error(`'${k}' expects on or off`);
        i++; break;
      }
      case 'time': {
        const v = need().v;
        if (!TIME_RE.test(v)) throw new Error(`'${k}' expects a time like 4s or 500ms`);
        out[k] = parseTime(v); i++; break;
      }
      case 'word': out[k] = need().v.toLowerCase(); i++; break;
      case 'look': {
        if (!need().str && NUM_RE.test(toks[i].v)) out[k] = takeNums(3, 3);
        else { out[k] = { name: need().v }; i++; }
        break;
      }
      default: throw new Error(`internal: bad schema for ${k}`);
    }
  }
  return out;
}

const sz3 = (a, def) => (!a ? def : a.length === 1 ? [a[0], a[0], a[0]] : a.length === 2 ? [a[0], a[1], a[0]] : a);
const sz2 = (a, def) => (!a ? def : a.length === 1 ? [a[0], a[0]] : [a[0], a[1]]);
const axisOf = (a, def, line) => {
  const v = a ?? def;
  if (!['x', 'y', 'z'].includes(v)) throw new Error(`axis must be x, y or z`);
  return v;
};
const easeOf = (e) => {
  if (e === undefined) return 'inout';
  if (!EASES.includes(e)) throw new Error(`ease must be one of ${EASES.join(', ')}`);
  return e;
};
const modeOf = (o) => (o.yoyo ? 'yoyo' : o.loop ? 'loop' : 'once');

function newScene() {
  return {
    title: 'Untitled World',
    seed: 1,
    env: {
      preset: 'day',
      sky: { top: null, horizon: null, sun: null },
      fog: null,
      sun: { dir: null, color: null, intensity: null, shadows: true },
      ambient: { color: null, intensity: null },
      ground: { size: 600, color: '#3b4048', rough: 0.9, metal: 0, y: 0, texture: 'plain' },
      water: null,
      exposure: 1.0,
      bloom: 0.35
    },
    objects: [],
    lights: [],
    particles: [],
    paths: {},
    motions: [],
    cinematics: {},
    player: null,
    camera: null,
    start: null
  };
}

function baseProps(o, def) {
  const dyn = o.dynamic || o.mass !== undefined || o.bounce !== undefined;
  return {
    color: o.color ?? def.color ?? '#9aa0a6',
    metal: o.metal ?? 0,
    rough: o.rough ?? 0.7,
    opacity: o.opacity ?? 1,
    emissive: o.emissive ?? null,
    solid: o.solid ?? def.solid ?? true,
    shadow: o.shadow ?? o.shadows ?? true,
    dynamic: dyn ? { mass: o.mass ?? 1, bounce: o.bounce ?? 0.3 } : null,
    rot: o.rot ?? [0, 0, 0]
  };
}

export function parseWorld(text) {
  const errors = [];
  const scene = newScene();
  const names = new Map();   // object/light/particle names -> kind
  const cinNames = new Set();
  const refs = [];           // { name, line, what }
  let cine = null;
  let total = 0;
  const attachments = [];

  const claim = (name, kind) => {
    if (names.has(name)) throw new Error(`duplicate name '${name}'`);
    names.set(name, kind);
  };
  const countObj = () => {
    if (++total > MAX_OBJECTS) throw new Error(`too many objects (limit ${MAX_OBJECTS})`);
  };
  const nameTok = (t, what = 'name') => {
    if (!t || t.str || !IDENT_RE.test(t.v)) throw new Error(`expected a ${what} (letters, digits, _ or -)`);
    return t.v;
  };
  const lines = String(text ?? '').split(/\r?\n/);

  for (let li = 0; li < lines.length; li++) {
    const line = li + 1;
    try {
      const toks = tokenize(stripComment(lines[li]));
      if (!toks.length) continue;
      const head = toks[0].v.toLowerCase();

      if (cine) {
        if (head === 'end') {
          if (!cine.keys.length) throw new Error(`cinematic '${cine.name}' has no key frames`);
          cine.keys.sort((a, b) => a.t - b.t);
          const last = cine.keys[cine.keys.length - 1].t;
          scene.cinematics[cine.name] = {
            name: cine.name,
            duration: cine.opts.duration ?? Math.max(last, 0.001),
            mode: modeOf(cine.opts),
            keys: cine.keys
          };
          cine = null;
        } else if (head === 'key') {
          if (toks.length < 2) throw new Error(`'key' needs a time, e.g. key 4s at 0 5 10 look 0 0 0`);
          const t = toks[1].v;
          if (!TIME_RE.test(t)) throw new Error(`key time must look like 4s`);
          const o = parseOpts(toks, 2);
          if (!o.at) throw new Error(`key needs 'at x y z'`);
          if (!o.look) throw new Error(`key needs 'look x y z' or 'look <name>'`);
          if (o.look.name) refs.push({ name: o.look.name, line, what: 'look target' });
          cine.keys.push({ t: parseTime(t), pos: o.at, look: o.look, fov: o.fov ?? 50, ease: easeOf(o.ease) });
        } else {
          throw new Error(`inside a cinematic only 'key' or 'end' is allowed, got '${toks[0].v}'`);
        }
        continue;
      }

      switch (head) {
        case 'world': {
          if (!toks[1]) throw new Error(`world needs a title, e.g. world "Harbor"`);
          scene.title = toks[1].v; break;
        }
        case 'seed': {
          const v = Number(toks[1]?.v);
          if (!Number.isFinite(v)) throw new Error(`seed needs a number`);
          scene.seed = Math.floor(v); break;
        }
        case 'exposure':
        case 'bloom': {
          const v = Number(toks[1]?.v);
          if (!Number.isFinite(v)) throw new Error(`${head} needs a number`);
          scene.env[head] = v; break;
        }
        case 'sky': {
          const o = parseOpts(toks, 1);
          if (o.preset) {
            if (!PRESETS.includes(o.preset)) throw new Error(`preset must be one of ${PRESETS.join(', ')}`);
            scene.env.preset = o.preset;
          }
          scene.env.sky = { top: o.top ?? null, horizon: o.horizon ?? null, sun: o.sun ?? null };
          break;
        }
        case 'fog': {
          const o = parseOpts(toks, 1);
          scene.env.fog = { density: o.density ?? 0.01, color: o.color ?? null };
          break;
        }
        case 'sun': {
          const o = parseOpts(toks, 1);
          const s = scene.env.sun;
          if (o.dir) s.dir = o.dir;
          if (o.color) s.color = o.color;
          if (o.intensity !== undefined) s.intensity = o.intensity;
          if (o.shadows !== undefined) s.shadows = o.shadows;
          break;
        }
        case 'ambient': {
          const o = parseOpts(toks, 1);
          if (o.color) scene.env.ambient.color = o.color;
          if (o.intensity !== undefined) scene.env.ambient.intensity = o.intensity;
          break;
        }
        case 'ground': {
          const o = parseOpts(toks, 1);
          const g = scene.env.ground;
          if (o.size) g.size = o.size[0];
          if (o.color) g.color = o.color;
          if (o.rough !== undefined) g.rough = o.rough;
          if (o.metal !== undefined) g.metal = o.metal;
          if (o.y !== undefined) g.y = o.y;
          if (o.texture) {
            if (!['plain', 'asphalt', 'grass', 'sand', 'concrete', 'snow'].includes(o.texture)) {
              throw new Error(`texture must be plain, asphalt, grass, sand, concrete or snow`);
            }
            g.texture = o.texture;
          }
          break;
        }
        case 'water': {
          const o = parseOpts(toks, 1);
          scene.env.water = {
            size: o.size ? o.size[0] : 800,
            y: o.y ?? 0,
            color: o.color ?? '#1b4f72',
            speed: o.speed ?? 1,
            rough: o.rough ?? 0.08
          };
          break;
        }
        case 'box':
        case 'sphere':
        case 'cylinder':
        case 'plane': {
          const name = nameTok(toks[1]);
          const o = parseOpts(toks, 2);
          countObj();
          claim(name, head);
          const def = head === 'plane' ? { solid: false } : {};
          const obj = { kind: head, name, pos: o.at || [0, 0, 0], ...baseProps(o, def) };
          if (head === 'box') obj.size = sz3(o.size, [1, 1, 1]);
          if (head === 'sphere') obj.radius = o.radius ?? 1;
          if (head === 'cylinder') { obj.radius = o.radius ?? 0.5; obj.height = o.height ?? 1; }
          if (head === 'plane') obj.size = sz2(o.size, [4, 4]);
          scene.objects.push(obj);
          break;
        }
        case 'light': {
          const name = nameTok(toks[1]);
          const o = parseOpts(toks, 2);
          countObj();
          claim(name, 'light');
          scene.lights.push({
            name, pos: o.at || [0, 3, 0], color: o.color ?? '#ffd08a',
            intensity: o.intensity ?? 30, range: o.range ?? 20, flicker: null
          });
          break;
        }
        case 'particles': {
          const name = nameTok(toks[1]);
          const o = parseOpts(toks, 2);
          claim(name, 'particles');
          const kind = o.kind ?? 'dust';
          if (!PARTICLE_KINDS.includes(kind)) throw new Error(`particle kind must be one of ${PARTICLE_KINDS.join(', ')}`);
          scene.particles.push({
            name, pos: o.at || [0, 0, 0], kind, rate: o.rate ?? 150, spread: o.spread ?? 15,
            height: o.height ?? 20, color: o.color ?? '#ffffff', speed: o.speed ?? 1,
            size: o.size ? o.size[0] : 0.08
          });
          break;
        }
        case 'scatter': {
          const name = nameTok(toks[1]);
          const o = parseOpts(toks, 2);
          if (!o.within) throw new Error(`scatter needs 'within x1 z1 x2 z2'`);
          const shape = o.kind ?? 'box';
          if (!SHAPES.includes(shape)) throw new Error(`scatter kind must be one of ${SHAPES.join(', ')}`);
          const count = Math.min(Math.max(0, Math.floor(o.count ?? 20)), 2000);
          const [x1, z1, x2, z2] = o.within;
          const fp = o.footprint ?? [2, 4];
          const hr = o.hrange ?? [4, 12];
          const colors = o.colors ?? (shape === 'light' ? ['#ffb060'] : ['#9aa0a6']);
          const rng = mulberry32((o.seed ?? scene.seed) + name.length * 7919);
          const lerp = (a, b, t) => a + (b - a) * t;
          const by = o.at ? o.at[1] : 0; // 'at x y z' on scatter: y is the base height
          claim(name, 'scatter');
          let placed = 0;
          for (let i = 0; i < count; i++) {
            let x = 0, z = 0, ok = false;
            for (let tries = 0; tries < 12 && !ok; tries++) {
              x = lerp(x1, x2, rng()); z = lerp(z1, z2, rng());
              ok = !o.clear || Math.hypot(x - o.clear[0], z - o.clear[1]) > o.clear[2];
            }
            if (!ok) continue;
            const w = lerp(fp[0], fp[1], rng());
            const h = lerp(hr[0], hr[1], rng());
            const col = colors[Math.floor(rng() * colors.length)];
            const id = `${name}_${placed++}`;
            if (shape === 'light') {
              countObj();
              scene.lights.push({ name: id, pos: [x, by + h, z], color: col, intensity: o.intensity ?? 25, range: o.range ?? 14, flicker: null });
              continue;
            }
            if (shape === 'tree') {
              countObj();
              const trunkH = h * 0.5;
              scene.objects.push({ kind: 'cylinder', name: id + '_trunk', pos: [x, by + trunkH / 2, z], radius: 0.18 + w * 0.03, height: trunkH, rot: [0, 0, 0], color: '#5a3b22', metal: 0, rough: 0.95, opacity: 1, emissive: null, solid: true, shadow: true, dynamic: null });
              countObj();
              scene.objects.push({ kind: 'sphere', name: id + '_crown', pos: [x, by + trunkH + h * 0.22, z], radius: h * 0.28, rot: [0, 0, 0], color: colors.length ? col : '#2e7d32', metal: 0, rough: 0.9, opacity: 1, emissive: null, solid: true, shadow: true, dynamic: null });
              continue;
            }
            countObj();
            const base = { name: id, pos: [x, by + (shape === 'sphere' ? w / 2 : h / 2), z], ...baseProps(o, { color: col, solid: true }) };
            base.color = col;
            if (shape === 'box') { base.kind = 'box'; base.size = [w, h, w]; }
            else if (shape === 'cylinder') { base.kind = 'cylinder'; base.radius = w / 2; base.height = h; }
            else { base.kind = 'sphere'; base.radius = w / 2; }
            scene.objects.push(base);
          }
          break;
        }
        case 'path': {
          const name = nameTok(toks[1]);
          const o = parseOpts(toks, 2);
          if (!o.points || o.points.length < 6 || o.points.length % 3 !== 0) {
            throw new Error(`path needs points x y z x y z ... (at least two points)`);
          }
          if (scene.paths[name]) throw new Error(`duplicate path '${name}'`);
          const pts = [];
          for (let k = 0; k < o.points.length; k += 3) pts.push([o.points[k], o.points[k + 1], o.points[k + 2]]);
          scene.paths[name] = { points: pts, closed: !!o.closed };
          break;
        }
        case 'animate': {
          const target = nameTok(toks[1]);
          const verb = (toks[2]?.v || '').toLowerCase();
          // positional words: 'animate X rotate <axis> ...' and 'animate X along <path> ...'
          const posWord = verb === 'rotate' || verb === 'along' ? toks[3] : null;
          const o = parseOpts(toks, posWord ? 4 : 3);
          if (verb === 'rotate') o.axis = axisOf(posWord?.v?.toLowerCase(), 'y');
          if (verb === 'along') o.along = nameTok(posWord, 'path name');
          const common = { target, over: o.over ?? 1, delay: o.delay ?? 0, mode: modeOf(o), ease: easeOf(o.ease) };
          refs.push({ name: target, line, what: 'animation target' });
          if (verb === 'move') {
            if (!o.to || o.to.length !== 3) throw new Error(`animate ${target} move needs 'to x y z'`);
            scene.motions.push({ type: 'move', to: o.to, ...common });
          } else if (verb === 'scale') {
            if (!o.to || o.to.length !== 1) throw new Error(`animate ${target} scale needs 'to <number>'`);
            scene.motions.push({ type: 'scale', to: o.to[0], ...common });
          } else if (verb === 'rotate') {
            if (!o.to || o.to.length !== 1) throw new Error(`animate ${target} rotate needs 'to <degrees>'`);
            scene.motions.push({ type: 'rotate', axis: axisOf(o.axis, 'y'), from: o.from ?? 0, to: o.to[0], ...common });
          } else if (verb === 'along') {
            if (!o.along) throw new Error(`animate ${target} along needs a path name`);
            refs.push({ name: o.along, line, what: 'path', isPath: true });
            scene.motions.push({ type: 'along', path: o.along, face: !!o.face, ...common, ease: o.ease ?? 'linear' });
          } else {
            throw new Error(`animate verb must be move, rotate, scale or along`);
          }
          break;
        }
        case 'spin': {
          const target = nameTok(toks[1]);
          const o = parseOpts(toks, 2);
          refs.push({ name: target, line, what: 'spin target' });
          scene.motions.push({ type: 'spin', target, axis: axisOf(o.axis, 'y'), speed: o.speed ?? 45 });
          break;
        }
        case 'bob': {
          const target = nameTok(toks[1]);
          const o = parseOpts(toks, 2);
          refs.push({ name: target, line, what: 'bob target' });
          scene.motions.push({ type: 'bob', target, axis: axisOf(o.axis, 'y'), amplitude: o.amplitude ?? 0.5, period: o.period ?? 2 });
          break;
        }
        case 'orbit': {
          const target = nameTok(toks[1]);
          const o = parseOpts(toks, 2);
          if (!o.around) throw new Error(`orbit needs 'around x y z'`);
          refs.push({ name: target, line, what: 'orbit target' });
          scene.motions.push({ type: 'orbit', target, center: o.around, radius: o.radius ?? 5, speed: o.speed ?? 30 });
          break;
        }
        case 'flicker': {
          const target = nameTok(toks[1]);
          const o = parseOpts(toks, 2);
          refs.push({ name: target, line, what: 'flicker target' });
          scene.motions.push({ type: 'flicker', target, amount: o.amount ?? 0.35, speed: o.speed ?? 8 });
          break;
        }
        case 'attach': {
          const child = nameTok(toks[1], 'object name');
          if ((toks[2]?.v || '').toLowerCase() !== 'to') throw new Error(`attach needs the form: attach <child> to <parent>`);
          const parent = nameTok(toks[3], 'parent name');
          refs.push({ name: child, line, what: 'attached object' });
          refs.push({ name: parent, line, what: 'parent object' });
          attachments.push({ child, parent });
          break;
        }
        case 'player': {
          const o = parseOpts(toks, 1);
          scene.player = {
            pos: o.at || [0, 1, 0], speed: o.speed ?? 6, jump: o.jump ?? 7,
            gravity: o.gravity ?? 24, height: o.height ?? 1.8, radius: o.radius ?? 0.35
          };
          break;
        }
        case 'camera': {
          const o = parseOpts(toks, 1);
          scene.camera = { pos: o.at || [0, 5, 10], look: o.look || [0, 0, 0], fov: o.fov ?? 55 };
          if (scene.camera.look.name) refs.push({ name: scene.camera.look.name, line, what: 'camera look target' });
          break;
        }
        case 'cinematic': {
          const name = nameTok(toks[1], 'cinematic name');
          if (cinNames.has(name)) throw new Error(`duplicate cinematic '${name}'`);
          cinNames.add(name);
          cine = { name, opts: parseOpts(toks, 2), keys: [], line };
          break;
        }
        case 'start': {
          const mode = (toks[1]?.v || '').toLowerCase();
          if (mode === 'player') scene.start = { mode: 'player' };
          else if (mode === 'free') scene.start = { mode: 'free' };
          else if (mode === 'cinematic') {
            const name = nameTok(toks[2], 'cinematic name');
            scene.start = { mode: 'cinematic', name };
            refs.push({ name, line, what: 'start cinematic', isCine: true });
          } else throw new Error(`start must be 'player', 'free' or 'cinematic <name>'`);
          break;
        }
        case 'end':
          throw new Error(`'end' without a matching cinematic`);
        default:
          throw new Error(`unknown command '${toks[0].v}'`);
      }
    } catch (e) {
      errors.push({ line, message: e.message });
    }
  }

  if (cine) errors.push({ line: cine.line, message: `cinematic '${cine.name}' is missing 'end'` });

  // Cross-reference checks
  for (const r of refs) {
    if (r.isPath) {
      if (!scene.paths[r.name]) errors.push({ line: r.line, message: `path '${r.name}' is not defined` });
    } else if (r.isCine) {
      if (!scene.cinematics[r.name]) errors.push({ line: r.line, message: `cinematic '${r.name}' is not defined` });
    } else if (!names.has(r.name)) {
      errors.push({ line: r.line, message: `${r.what} '${r.name}' does not match any object or light` });
    }
  }
  // Attachments: children follow their parent (decorative, no collision)
  scene.attachments = [];
  for (const a of attachments) {
    const child = scene.objects.find(o => o.name === a.child);
    const parent = scene.objects.find(o => o.name === a.parent);
    if (child && parent) {
      child.solid = false;
      child.dynamic = null;
      scene.attachments.push(a);
    }
  }
  // Attach flickers to lights
  for (const m of scene.motions) {
    if (m.type === 'flicker') {
      const l = scene.lights.find(x => x.name === m.target);
      if (l) l.flicker = { amount: m.amount, speed: m.speed };
    }
  }

  if (!scene.start) scene.start = scene.player ? { mode: 'player' } : { mode: 'free' };
  if (scene.start.mode === 'player' && !scene.player) {
    scene.player = { pos: [0, 1, 0], speed: 6, jump: 7, gravity: 24, height: 1.8, radius: 0.35 };
  }
  if (scene.start.mode === 'free' && !scene.camera) {
    scene.camera = { pos: [0, 6, 14], look: [0, 0, 0], fov: 55 };
  }
  // Cinematic cameras are used for look-at targets: check any name in cinematic keys
  for (const c of Object.values(scene.cinematics)) {
    for (const k of c.keys) {
      if (k.look && k.look.name && !names.has(k.look.name)) {
        errors.push({ line: 0, message: `cinematic '${c.name}' looks at unknown '${k.look.name}'` });
      }
    }
  }

  return { scene, errors, ok: errors.length === 0 };
}

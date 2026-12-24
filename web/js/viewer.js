import { WorldEngine } from './engine.js';
import { parseWorld } from './worldlang.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let source = { name: '', text: '' };

async function loadSource() {
  if (params.has('local')) {
    const raw = localStorage.getItem('world3d.upload');
    if (!raw) throw new Error('No uploaded world found. Upload a .world file first.');
    const data = JSON.parse(raw);
    return { name: data.name || 'Uploaded world', text: data.text };
  }
  const id = params.get('world') || 'harbor-dusk';
  if (!/^[a-z0-9-]+$/i.test(id)) throw new Error('Invalid world id.');
  const res = await fetch(`worlds/${id}.world`);
  if (!res.ok) throw new Error(`World "${id}" was not found.`);
  return { name: id, text: await res.text() };
}

function showErrors(errors, title) {
  $('loading').style.display = 'none';
  $('err-title').textContent = title;
  $('err-list').innerHTML = errors.slice(0, 60).map(e => `<li>${e.line ? 'line ' + e.line + ': ' : ''}${esc(e.message)}</li>`).join('');
  $('errors-box').style.display = 'grid';
}

function fmtTime(t) { return `${t.toFixed(1)}s`; }

const engine = new WorldEngine($('scene'), {
  onMode(mode) {
    const label = mode === 'player' ? 'Walking · physics on' : mode === 'free' ? 'Free camera' : `Cinematic · ${mode.slice(10)}`;
    $('sub').textContent = label;
    $('cine-wrap').style.display = mode.startsWith('cinematic:') ? 'block' : 'none';
    $('cine-label').textContent = mode.startsWith('cinematic:') ? mode.slice(10) : '';
    $('hint-lock').style.display = 'none';
    document.querySelectorAll('#modes .btn').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
    $('crosshair').style.display = mode === 'player' ? 'block' : 'none';
  },
  onPause(p) { $('btn-pause').textContent = p ? 'Resume' : 'Pause'; },
  onCinematic(t, D) {
    const cine = $('cine');
    cine.max = D; cine.value = t;
    $('cine-time').textContent = `${fmtTime(t)} / ${fmtTime(D)}`;
  },
  onFrame({ fps }) {
    $('fps').textContent = `${fps} fps`;
  },
  onLoad(scene) {
    $('title').textContent = scene.title;
    document.title = `${scene.title} · World3D`;
    $('loading').style.opacity = 0;
    setTimeout(() => ($('loading').style.display = 'none'), 500);
    buildModeButtons();
    document.querySelectorAll('#modes .btn').forEach(b => b.classList.toggle('active', b.dataset.mode === engine.mode));
  }
});

function buildModeButtons() {
  const box = $('modes');
  box.innerHTML = '';
  const modes = engine.getModes();
  modes.forEach((m, i) => {
    const b = document.createElement('button');
    b.className = 'btn small';
    b.dataset.mode = m;
    const key = m === 'player' ? '1' : m === 'free' ? '2' : String(i + 1);
    const name = m === 'player' ? 'Walk' : m === 'free' ? 'Free cam' : m.slice(10);
    b.innerHTML = `<kbd style="opacity:.6">${key}</kbd> ${esc(name)}`;
    b.addEventListener('click', () => engine.setMode(m));
    box.appendChild(b);
  });
}

$('btn-pause').addEventListener('click', () => engine.setPaused(!engine.paused));
$('cine').addEventListener('input', (e) => engine.seekCinematic(Number(e.target.value)));
$('btn-src').addEventListener('click', () => {
  $('src-title').textContent = source.name;
  $('src-text').textContent = source.text;
  $('source-box').style.display = 'block';
});
$('src-close').addEventListener('click', () => ($('source-box').style.display = 'none'));
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === $('scene');
  $('crosshair').style.display = locked && engine.mode === 'player' ? 'block' : 'none';
  $('hint-lock').style.display = !locked && (engine.mode === 'player' || engine.mode === 'free') ? 'grid' : 'none';
});
$('scene').addEventListener('click', () => { $('hint-lock').style.display = 'none'; });

try {
  source = await loadSource();
  const { scene, errors, ok } = parseWorld(source.text);
  if (!ok) {
    showErrors(errors, `“${source.name}” has ${errors.length} error${errors.length > 1 ? 's' : ''}`);
  } else {
    if (!scene.title || scene.title === 'Untitled World') scene.title = source.name;
    engine.load(scene);
    if (errors.length) console.warn(errors);
    // First frame: show the lock hint only when walking is possible
    if (engine.mode === 'player') $('hint-lock').style.display = 'grid';
  }
} catch (e) {
  showErrors([{ line: 0, message: e.message }], 'Could not open this world');
}
window.__engine = engine;

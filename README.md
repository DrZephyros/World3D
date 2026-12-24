# World3D

World3D is a browser-based 3D world engine driven by **WorldScript**, a small line-based language for describing
3D worlds, physics, animation and cinematic camera moves in `.world` files.

- **Engine:** Three.js renderer with physically based materials, image-based sky lighting, soft shadows,
  ACES tone mapping, bloom, animated water, particle effects, real-time collision physics (gravity, jumping,
  AABB collision, rigid bodies) and key-framed cinematic cameras.
- **Interpreter:** `docs/js/worldlang.js` parses `.world` files and reports errors with line numbers.
- **Website:** premade worlds, `.world` upload (opens in a new viewer tab), the language reference and an AI prompt
  generator that includes the full language reference.

## Run it

No build step. Serve the `docs/` folder with any static server, for example:

```bash
python3 -m http.server 8000 --directory docs --bind 0.0.0.0
```

Then open `http://localhost:8000` (or the live preview URL).

## Using the viewer

| Key | Action |
| --- | --- |
| `1` | Walk with physics (first person) |
| `2` | Free camera (fly) |
| `3`, `4`, ... | Cinematic cameras defined in the world |
| `W A S D` | Move |
| Mouse (after clicking the scene) | Look |
| `Shift` | Sprint (or fly faster) |
| `Space` | Jump (walk) / fly up (free cam) |
| `Ctrl` / `C` | Fly down (free cam) |
| `P` | Pause / resume |
| `Esc` | Release the mouse |

## Premade worlds

Located in `docs/worlds/` and listed in `docs/worlds/index.json`:

| File | Description |
| --- | --- |
| `harbor-dusk.world` | Container port at blue hour, inspired by the reference image: cranes, a ship, a ferris wheel, boats and a helicopter. |
| `neon-downtown.world` | Rainy night avenue with neon, flickering signs and a monorail loop. |
| `desert-sunset.world` | Mesas, cacti and a convoy of trucks under a sunset sky. |
| `island-paradise.world` | Tropical island with palms, a dhow and physics crates on the beach. |
| `physics-playground.world` | Staircase, crate tower, bouncing balls and a brick wall to knock down. |
| `sparks-launch-pad.world` | Night rocket launch with sparks, smoke and a rising cinematic. |

## WorldScript at a glance

```
world "Minimal"
sky preset dusk
ground size 300 color #2a2d36 texture asphalt y 0
box tower at 0 10 0 size 4 20 4 color #888 metal 0.2
light glow at 3 2 0 color #ffb060 intensity 30 range 10
animate tower rotate y from 0 to 360 over 12s loop
player at 0 1 10
start player
```

The full command reference is on the website's **Language** page, and the **AI prompt** page builds a ready-to-use
prompt that teaches an AI assistant the language.

## Tests

```bash
node tests/worldscript.test.mjs
```

Parses every premade world, checks that all documented examples are valid syntax, and checks error reporting.

## Layout

```
docs/
  index.html, worlds.html, upload.html, viewer.html, language.html, prompt.html
  css/style.css
  js/worldlang.js   WorldScript parser (no DOM)
  js/engine.js      renderer, physics, animation, cinematics
  js/viewer.js      viewer page controller
  js/docs.js        language reference and AI prompt (single source of truth)
  worlds/           premade .world files and index.json
  vendor/three/     Three.js (MIT licence, see LICENSE)
tests/              Node tests for the language
```

## Limits

World3D renders with real-time WebGL in your browser. It aims for a cinematic look with PBR materials, reflections,
bloom and shadows, but it is not a commercial AAA engine: scenes are limited to a few thousand objects, the first 24
point lights are real lights (others are visual markers), and physics uses axis-aligned boxes for collision.

// Single source of truth for the WorldScript reference used by the Language page and the AI prompt page.
export const CATEGORIES = [
  {
    id: 'basics',
    title: 'Basics',
    intro: 'Every .world file is plain text. One command per line. Lines starting with # (followed by a space) or // are comments.',
    commands: [
      { syntax: 'world "Title"', desc: 'Names the world (shown in the viewer).', example: 'world "Harbor at Dusk"' },
      { syntax: 'seed N', desc: 'Seed for procedural scatter placement. Same seed, same layout.', example: 'seed 7' },
      { syntax: 'start player | free | cinematic NAME', desc: 'Which mode the viewer opens in.', example: 'start cinematic flyover' },
      { syntax: 'exposure N', desc: 'Overall brightness (about 0.8 to 1.3 looks best).', example: 'exposure 1.05' },
      { syntax: 'bloom N', desc: 'Glow strength for emissive and bright lights (0 to 1.2).', example: 'bloom 0.6' }
    ]
  },
  {
    id: 'environment',
    title: 'Environment',
    intro: 'Sky, sun, fog, ground and water. Presets set good defaults; any value you write overrides them.',
    commands: [
      { syntax: 'sky preset dusk|day|night|sunset|storm|desert [top C] [horizon C] [sun C]', desc: 'Sky dome with gradient, sun glow and stars at night. Also drives the lighting and reflections.', example: 'sky preset dusk top #1c1640 horizon #ff7b4a' },
      { syntax: 'sun dir X Y Z [color C] [intensity N] [shadows on|off]', desc: 'Directional sunlight. dir points FROM the sun toward the sky (e.g. -0.6 0.25 0.5 is low and to the west).', example: 'sun dir -0.6 0.25 0.5 color #ffb27a intensity 2.4 shadows on' },
      { syntax: 'ambient color C intensity N', desc: 'Soft fill light from the sky.', example: 'ambient color #8a7aa8 intensity 0.5' },
      { syntax: 'fog density N [color C]', desc: 'Distance haze. 0.001 is clear, 0.01 is thick.', example: 'fog density 0.0032' },
      { syntax: 'ground [size N] [color C] [texture plain|asphalt|grass|sand|concrete|snow] [rough N] [metal N] [y N]', desc: 'Large ground plane. The physics floor sits at y.', example: 'ground size 900 color #2a2d36 texture asphalt rough 0.35 y 0' },
      { syntax: 'water [size N] [y N] [color C] [speed N] [rough N]', desc: 'Animated reflective water surface. Swimming slows the player.', example: 'water size 1400 y 0 color #1b3a57 speed 1.1' }
    ]
  },
  {
    id: 'objects',
    title: 'Objects',
    intro: 'Solid building blocks. Options shared by all shapes: color, metal (0-1), rough (0-1), opacity, rot X Y Z (degrees), emissive C N (glowing), solid on|off (collision), shadow on|off, and dynamic (physics body, see below).',
    commands: [
      { syntax: 'box NAME at X Y Z size W H D [options]', desc: 'Rectangular block. at is the centre. Solid by default: you can stand on it and walk into it.', example: 'box quay at -65 1 0 size 110 2 120 color #4b4f58' },
      { syntax: 'sphere NAME at X Y Z radius R [options]', desc: 'Ball or dome.', example: 'sphere ball at 0 5 0 radius 1.5 color red metal 0.8 rough 0.2' },
      { syntax: 'cylinder NAME at X Y Z radius R height H [options]', desc: 'Upright tube: pillars, tanks, trunks. at is the centre.', example: 'cylinder pole at 4 4 4 radius 0.2 height 8 color #444' },
      { syntax: 'plane NAME at X Y Z size W H [options]', desc: 'Flat panel, facing +Z unless rotated. Not solid by default.', example: 'plane billboard at 0 5 -20 size 12 6 rot 0 0 0 color #111' },
      { syntax: 'light NAME at X Y Z color C intensity N range N', desc: 'Point light (lamps, neon, fires). Up to 24 real lights are active per world.', example: 'light lamp at 0 4 0 color #ffb060 intensity 40 range 14' },
      { syntax: 'attach CHILD to PARENT', desc: 'The child follows the parent (rotors on a helicopter, cars on a wheel). The child position becomes relative to the parent. Attached objects are not solid.', example: 'attach rotor to heli_body' }
    ]
  },
  {
    id: 'bulk',
    title: 'Bulk and effects',
    intro: 'Procedural crowds of objects and weather or fire effects.',
    commands: [
      { syntax: 'scatter NAME [at X BASEY Z] within X1 Z1 X2 Z2 kind box|cylinder|sphere|tree|light count N footprint MIN MAX hrange MIN MAX colors C1 C2 ... [clear X Z R] [seed N] [emissive C N] [solid on|off]', desc: 'Places N randomly sized objects inside a rectangle. kind tree makes a trunk and crown. kind light makes point lights. at sets the base height (e.g. 2 for a dock). clear keeps a circle empty.', example: 'scatter towers within -300 150 300 330 kind box footprint 12 30 hrange 40 170 colors #1d2638 #2b3a57 count 130 seed 11' },
      { syntax: 'particles NAME at X Y Z kind snow|rain|sparks|smoke|dust|fireflies rate N spread N height N color C size N speed N', desc: 'Continuous particle emitter. rate is the number of live particles (max 1500).', example: 'particles rain at 0 0 0 kind rain rate 900 spread 60 height 60 color #aab8ff size 0.06' }
    ]
  },
  {
    id: 'animation',
    title: 'Animation and motion',
    intro: 'Animations are defined by time (seconds, or ms). ease: linear, in, out or inout. Playback: loop (repeat), yoyo (back and forth) or once (default). delay T waits before starting.',
    commands: [
      { syntax: 'path NAME points X Y Z X Y Z ... [closed]', desc: 'Smooth spline through points (at least 2). closed makes it a loop. Used with animate along.', example: 'path route points -100 60 -100 0 70 -150 100 60 -80 closed' },
      { syntax: 'animate NAME move to X Y Z over T [ease E] [loop|yoyo|once] [delay T]', desc: 'Slides an object from where it was placed to the target point.', example: 'animate door move to 0 4 0 over 2s ease inout yoyo' },
      { syntax: 'animate NAME rotate AXIS from A to B over T [ease E] [loop|yoyo|once]', desc: 'Turns an object around axis x, y or z between two angles in degrees.', example: 'animate gate rotate y from 0 to 90 over 3s ease inout yoyo' },
      { syntax: 'animate NAME scale to S over T [ease E] [loop|yoyo|once]', desc: 'Grows or shrinks an object (uniform scale).', example: 'animate balloon scale to 1.4 over 4s yoyo loop' },
      { syntax: 'animate NAME along PATH over T [ease E] [loop|yoyo|once] [face]', desc: 'Moves an object along a path at constant speed. face turns it to look along the path.', example: 'animate heli_body along heli_route over 48s loop face' },
      { syntax: 'spin NAME axis A speed DEG_PER_SEC', desc: 'Continuous rotation (rotors, wheels, radar).', example: 'spin fw_hub axis z speed 9' },
      { syntax: 'bob NAME axis A amplitude N period T', desc: 'Gentle up and down (or sideways) wobble. Do not combine with along on the same object.', example: 'bob rocket axis y amplitude 0.06 period 0.25' },
      { syntax: 'orbit NAME around X Y Z radius R speed DEG_PER_SEC', desc: 'Circles an object around a point in the horizontal plane.', example: 'orbit moon around 0 40 0 radius 60 speed 12' },
      { syntax: 'flicker NAME amount N speed N', desc: 'Flickering light or glowing object (neon, fire, broken signs). amount 0 to 1.', example: 'flicker tiki_1 amount 0.5 speed 6' }
    ]
  },
  {
    id: 'physics',
    title: 'Physics and player',
    intro: 'Real-time physics: gravity, collision against solid objects and the ground, jumping, and dynamic bodies that fall, bounce and get pushed by the player. Rotated solid objects use their bounding box for collision.',
    commands: [
      { syntax: 'dynamic mass N bounce N  (added to a box, sphere or cylinder)', desc: 'Turns the object into a rigid body that falls, collides and bounces (bounce 0 to 1). Mass controls how far the player can shove it.', example: 'box crate at 0 5 0 size 1 1 1 color orange dynamic mass 2 bounce 0.3' },
      { syntax: 'player at X Y Z speed N jump N gravity N height N radius N', desc: 'First-person character. Walk with WASD, Shift to sprint, Space to jump. Feet start at y. Defaults: speed 6, jump 7, gravity 24, height 1.8.', example: 'player at -60 3 0 speed 6 jump 7 gravity 24' },
      { syntax: 'camera at X Y Z look X Y Z|NAME fov N', desc: 'Starting view for free camera. look can be coordinates or an object name.', example: 'camera at 30 12 30 look 0 4 0 fov 50' }
    ]
  },
  {
    id: 'cinematics',
    title: 'Cinematic cameras',
    intro: 'A cinematic is a timeline of camera key frames. Positions follow a smooth spline; look targets can be coordinates or object names. Each key frame has a time, a position, a look target, a field of view and an optional ease.',
    commands: [
      { syntax: 'cinematic NAME duration T [loop|yoyo|once]\n  key T at X Y Z look X Y Z|NAME [fov N] [ease E]\n  ...\nend', desc: 'Defines a camera move. Use loop for a repeating shot, yoyo to play forwards and back, once to stop at the end. Key times must increase.', example: 'cinematic flyover duration 36s loop\n  key 0s at 260 45 -220 look 0 20 60 fov 40\n  key 18s at -40 35 -120 look -60 10 0 fov 45 ease inout\n  key 36s at 260 45 -220 look 0 20 60 fov 40 ease inout\nend' }
    ]
  }
];

export const CHEAT_SHEET = [
  'Coordinates are X (east-west), Y (up), Z (north-south). Units are metres.',
  'Position "at X Y Z" is the object centre. A box at y=1 with height 2 sits on the ground at y=0.',
  'Names use letters, digits, _ or -, and must be unique.',
  'Colours are #rgb / #rrggbb or one of: red, green, blue, yellow, orange, purple, pink, cyan, gray, brown, navy, gold, silver, sand, concrete, asphalt, steel, rust, teal, night, sunset, water, neon, lime, leaf, snow, dirt, white, black.',
  'Every number used with "to" in animate must match its statement (move needs 3 numbers, rotate and scale need 1).',
  'Put any object you animate or attach in the file before using it.'
];

export function referenceText() {
  const out = [];
  out.push('WORLDSCRIPT (.world) LANGUAGE REFERENCE');
  out.push('');
  for (const c of CATEGORIES) {
    out.push(`## ${c.title}`);
    out.push(c.intro);
    for (const cmd of c.commands) {
      out.push(`- ${cmd.syntax}`);
      out.push(`  ${cmd.desc}`);
      out.push(`  Example: ${cmd.example}`);
    }
    out.push('');
  }
  out.push('## Rules');
  for (const r of CHEAT_SHEET) out.push(`- ${r}`);
  return out.join('\n');
}

export const AI_TASK = `You are writing a complete WorldScript (.world) file for the World3D engine. Output ONLY one code block containing the full file, with no explanation before or after it. Keep it under about 400 lines. Use comments (# text) at the top describing the world.

Requirements for a great world:
- Start with world "Title", a seed, a sky preset, sun, ambient, fog, ground and (optionally) water.
- Build the scene with box, cylinder, sphere, light, scatter (for crowds of buildings, trees or rocks) and particles (rain, sparks, smoke, dust, snow, fireflies).
- Use motion for life: animate along paths for vehicles and aircraft (use attach for rotors and wheels), spin for rotors, bob for hovering things, flicker for neon and fire.
- Add a player line so the user can walk around with physics, and at least one cinematic (with key frames) so the camera can show the world.
- End with a start line: start player, start free or start cinematic NAME.
- Use only the commands in the reference below. Every name used in animate, attach, flicker, spin, bob, orbit or look must be defined earlier in the file, and every path must be defined before it is used.
- Make the lighting match the mood (colours, fog, emissive accents, and bloom around 0.4-0.9 for night scenes).`;

export function buildPrompt(userIdea = '') {
  const idea = userIdea.trim() || '(describe the world you want here, e.g. "a rainy night market with lanterns and a boat ride")';
  return `${AI_TASK}

---- WORLDSCRIPT REFERENCE ----
${referenceText()}
---- END REFERENCE ----

My request: ${idea}`;
}

import { colourOf, paintArt } from "./art";
import { FAINT, weightOf, withinOf } from "./ink";
import { inverse, move, size, still, times, turnX, turnY, turnZ } from "./matrix";
import { EDGE_SIZE, solidOf } from "./solids";

// One canvas that draws solid parts with flat colour and one weight of ink. It draws
// only when draw() is called, so a console at rest costs nothing.

// Light from the upper left is fixed to the part, so its shading never crawls as it turns.
const SOLID = [`#version 300 es
in vec3 aPoint, aWay, aFace;
uniform mat4 uView, uTurn;
uniform float uThin;
out vec3 vPoint, vWay;
void main() {
  vPoint = aPoint;
  vWay = aWay;
  gl_Position = uView * vec4(aPoint, 1.);
  // A face seen exactly from its edge has no area, yet can leave specks in front of
  // everything. All three corners agree on this, so nothing tears.
  vec4 plane = uTurn * vec4(aFace, -dot(aFace, aPoint));
  if (abs(plane.z) < uThin) gl_Position = vec4(2., 2., 2., 1.);
  // Nearly edge on, its depth is only rough. Sit it back so it can't come through.
  else gl_Position.z += (.004 * (1. - smoothstep(8., 90., abs(plane.z))) + .02 * (1. - smoothstep(12., 40., abs(plane.z)))) * gl_Position.w;
}`, `#version 300 es
precision highp float;
in vec3 vPoint, vWay;
uniform vec4 uColour, uSides, uShadow;
uniform float uShade, uDim;
uniform vec4 uAir;
uniform sampler2D uPaint;
uniform vec3 uCover;
out vec4 colour;
float fold(float deep) { return deep / 2. - abs(mod(-vPoint.z, deep) - deep / 2.); }
void main() {
  vec3 n = normalize(vWay);
  vec4 base = mix(uSides, uColour, smoothstep(.4, .6, abs(n.z)));
  // Paint that covers the case folds over each edge and back, so it meets itself at the
  // front and the back. Round the sides every layer stays level. The underside only
  // reaches a little way up, to stay in the lowest one.
  if (uCover.x > 0.) {
    float across = sign(n.x) * smoothstep(.2, .8, abs(n.x)), down = sign(n.y) * smoothstep(.7, .95, abs(n.y));
    vec2 over = vec2(fold(uCover.z), fold(n.y > 0. ? uCover.z / 3. : uCover.z));
    base.rgb = texture(uPaint, (vPoint.xy - vec2(across, down) * over) / uCover.xy).rgb;
  }
  float dark = clamp((14. + 5. * n.x + 9. * n.y - 14. * abs(n.z)) / 100., 0., 1.) * uShade + uDim;
  base.rgb = mix(base.rgb, uShadow.rgb, dark);
  colour = vec4(mix(base.rgb, uAir.rgb, uAir.a) * base.a, base.a);
}`];

// Prints and lettering lie on the faces of a part that look the way they do.
const PRINT = [SOLID[0], `#version 300 es
precision highp float;
in vec3 vPoint, vWay;
uniform vec3 uFace;
uniform mat3 uLay;
uniform vec4 uBox, uAir;
uniform float uFade;
uniform sampler2D uPicture;
out vec4 colour;
void main() {
  vec2 at = ((uLay * vPoint).xy - uBox.xy) / uBox.zw;
  if (dot(normalize(vWay), uFace) < .3 || any(notEqual(at, clamp(at, 0., 1.)))) discard;
  colour = texture(uPicture, at) * uFade;
  colour.rgb = mix(colour.rgb, uAir.rgb * colour.a, uAir.a);
}`];
// The way each face looks, and which of a part's axes its art runs across and down.
const FACES = {
  front: { way: [0, 0, 1], across: 0, down: 1 }, back: { way: [0, 0, -1], across: 0, down: 1 },
  left: { way: [-1, 0, 0], across: 2, down: 1 }, right: { way: [1, 0, 0], across: 2, down: 1 },
  top: { way: [0, -1, 0], across: 0, down: 2 }, bottom: { way: [0, 1, 0], across: 0, down: 2 },
};
for (const face of Object.values(FACES)) {
  face.lay = new Float32Array(9);
  face.lay[face.across * 3] = 1;
  face.lay[face.down * 3 + 1] = 1;
}

// Its art, then the shine that is crossing it.
const printsOn = ({ prints, shine }) => shine ? [...prints, { ...FACES.front, ...shine }] : prints;

// The box round a shape: its least and greatest on each axis.
export function endsOf(shape) {
  if (shape.ends) return shape.ends;
  const { points } = shape, ends = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]];
  for (let i = 0; i < points.length; i++) {
    const end = ends[i % 3], at = points[i];
    if (at < end[0]) end[0] = at;
    if (at > end[1]) end[1] = at;
  }
  return shape.ends = ends;
}

// Whether any of a shape can be on the canvas. Ink reaches a little past it.
function isInView(shape, view) {
  const [xs, ys, zs] = endsOf(shape);
  let [left, right, above, below] = [true, true, true, true];
  for (const x of xs) for (const y of ys) for (const z of zs) {
    const w = (view[3] * x + view[7] * y + view[11] * z + view[15]) * 1.02;
    const across = view[0] * x + view[4] * y + view[8] * z + view[12], down = view[1] * x + view[5] * y + view[9] * z + view[13];
    left &&= across < -w;
    right &&= across > w;
    above &&= down < -w;
    below &&= down > w;
  }
  return !(left || right || above || below);
}

// Whether any of a flat drawing can be.
function isOnCanvas({ area: [x, y, w, h], view }) {
  const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([a, b]) => [view[0] * a + view[4] * b + view[12], view[1] * a + view[5] * b + view[13], view[3] * a + view[7] * b + view[15]]);
  return !corners.every(([a, , far]) => a < -far) && !corners.every(([a, , far]) => a > far) && !corners.every(([, b, far]) => b < -far) && !corners.every(([, b, far]) => b > far);
}

// The triangles of a shape that a print can land on.
function under(shape, { way, across, down }, [x, y, w, h]) {
  const { points, normals, linings } = shape, axis = way.findIndex(Boolean);
  const keep = [], sign = way[axis];
  for (let i = 0; i < points.length; i += 9) {
    if (linings?.has(i / 9)) continue;
    if (normals[i + axis] * sign < .2 && normals[i + 3 + axis] * sign < .2 && normals[i + 6 + axis] * sign < .2) continue;
    const u = i + across, v = i + down;
    if (Math.max(points[u], points[u + 3], points[u + 6]) < x || Math.min(points[u], points[u + 3], points[u + 6]) > x + w) continue;
    if (Math.max(points[v], points[v + 3], points[v + 6]) < y || Math.min(points[v], points[v + 3], points[v + 6]) > y + h) continue;
    keep.push(i);
  }
  const pick = (list) => {
    const picked = new Float32Array(keep.length * 9);
    keep.forEach((i, n) => picked.set(list.subarray(i, i + 9), n * 9));
    return picked;
  };
  return { points: pick(points), normals: pick(normals) };
}

// Whether a face looks towards the player, and is far enough from edge on to be drawn.
// Solid plastic hides a print on its far side.
function isFacing(shape, way, view, thin = THIN) {
  const axis = way.findIndex(Boolean);
  const end = endsOf(shape)[axis][way[axis] > 0 ? 1 : 0];
  const back = inverse(view);
  return (back[11] * end - back[8 + axis]) * way[axis] > thin;
}

// A flat drawing on its own, such as one piece of an arm.
const CARD = [`#version 300 es
in vec2 aCorner;
uniform mat4 uView;
uniform vec4 uBox;
out vec2 vAt;
void main() {
  vAt = aCorner;
  gl_Position = uView * vec4(uBox.xy + aCorner * uBox.zw, 0., 1.);
}`, `#version 300 es
precision highp float;
in vec2 vAt;
uniform sampler2D uPicture;
uniform float uFade, uLeast;
out vec4 colour;
void main() {
  colour = texture(uPicture, vAt) * uFade;
  if (colour.a < uLeast) discard;
}`];

// Each edge becomes a stroke with round ends, as wide on the screen wherever it is, with
// the edge along its middle. An outline shows where one of its two faces is towards the
// player and the other is not. uTurn carries a face's plane to the screen, so this holds
// under any perspective. Nothing draws its outline on itself (see draw), so only the
// outer half is left, and strokes that meet at a corner, inside or out, end as one.
// `uReach` is how far to each side of the edge it goes, in pixels.
const INK = [`#version 300 es
in vec2 aCorner;
in vec3 aFrom, aTo, aWayA, aWayB;
in float aSort;
uniform mat4 uView, uTurn;
uniform vec2 uHalf;
uniform float uReach, uLoose, uOutside;
uniform bool uRims;
const float NEAREST = .003;
vec4 plane(vec3 way) { return uTurn * vec4(way, -dot(way, aFrom)); }
// How much nearer a face is this far from the edge, if it went on past it.
float rise(vec4 face, vec2 by) { return face.z < 0. ? -dot(face.xy, by) / face.z : 0.; }
void main() {
  // A wall that stops short has only one face there, and shows its end from everywhere.
  vec4 one = plane(aWayA), other = plane(aWayB);
  bool a = one.z < 0., b = aWayB == -aWayA ? !a : other.z < 0.;
  float reach = uReach * (aSort > 2.5 ? uOutside : aSort > 1.5 ? uLoose : 1.);
  vec4 from = uView * vec4(aFrom, 1.), to = uView * vec4(aTo, 1.);
  if ((uRims ? !a && !b : a == b) || reach <= 0. || from.w <= 0. || to.w <= 0.) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  vec2 p = from.xy / from.w * uHalf, q = to.xy / to.w * uHalf, along = q - p;
  float run = length(along);
  along = run > 1e-4 ? along / run : vec2(1., 0.);
  float end = step(0., aCorner.x);
  vec2 by = (along * aCorner.x + vec2(-along.y, along.x) * aCorner.y) * reach / uHalf;
  vec4 own = mix(from, to, end);
  // Half of a stroke lies over a face that may slope up in front of the edge.
  float near = clamp(min(rise(one, by), rise(other, by)), -NEAREST, 0.);
  gl_Position = vec4((mix(p, q, end) / uHalf + by) * own.w, own.z + (near - .0004) * own.w, own.w);
}`, `#version 300 es
precision mediump float;
uniform vec4 uColour, uAir;
out vec4 colour;
void main() { colour = vec4(mix(uColour.rgb, uAir.rgb, uAir.a) * uColour.a, uColour.a); }`];

// The live LCD is on the page behind the canvas. This cuts the hole it shows through.
const HOLE = [`#version 300 es
in vec2 aCorner;
uniform mat4 uView;
uniform vec2 uSize;
out vec2 vAt;
void main() {
  vAt = (aCorner - .5) * uSize;
  gl_Position = uView * vec4(vAt, 0., 1.);
}`, `#version 300 es
precision highp float;
in vec2 vAt;
uniform vec2 uSize;
uniform float uRound;
out vec4 colour;
void main() {
  vec2 q = max(abs(vAt) - uSize * .5 + uRound, 0.);
  if (length(q) > uRound) discard;
  colour = vec4(0.);
}`];

// Asks for a program without waiting for it. The browser compiles them side by side while
// the page goes on, and only finish() waits for what isn't done yet.
function programOf(gl, [vertex, fragment], names) {
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  names.forEach((name, i) => gl.bindAttribLocation(program, i, name));
  gl.linkProgram(program);
  return program;
}
function finish(gl, program) {
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`Console shader: ${gl.getProgramInfoLog(program)} ${gl.getAttachedShaders(program).map((s) => gl.getShaderInfoLog(s))}`);
  }
  const at = {};
  for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
    const { name } = gl.getActiveUniform(program, i);
    at[name] = gl.getUniformLocation(program, name);
  }
  return { program, at };
}

// How far a face has to be from edge on to be drawn. The rims of buttons, which lie just
// under the case, need more.
const THIN = 14;
const BARE = [0, 0, 0];
const NO_AIR = [0, 0, 0, 0];

// The way each triangle really faces, whatever its shading says.
function facesOf(points) {
  const out = new Float32Array(points.length);
  for (let i = 0; i < points.length; i += 9) {
    const ax = points[i], ay = points[i + 1], az = points[i + 2];
    const ux = points[i + 3] - ax, uy = points[i + 4] - ay, uz = points[i + 5] - az;
    const vx = points[i + 6] - ax, vy = points[i + 7] - ay, vz = points[i + 8] - az;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, long = Math.hypot(x, y, z) || 1;
    out[i] = out[i + 3] = out[i + 6] = x / long;
    out[i + 1] = out[i + 4] = out[i + 7] = y / long;
    out[i + 2] = out[i + 5] = out[i + 8] = z / long;
  }
  return out;
}

// A stroke with round ends, as a fan of triangles about its middle.
const CAP = Array.from({ length: 5 }, (_, i) => (i / 4 - 0.5) * Math.PI);
const STROKE = [...CAP.map((a) => [Math.max(1e-4, Math.cos(a)), Math.sin(a)]), ...CAP.map((a) => [Math.min(-1e-4, -Math.cos(a)), -Math.sin(a)])];

// Each change of width or height makes a whole new picture, so it goes by way of a thin one.
export function sizeTo(canvas, width, height) {
  if (canvas.width === width && canvas.height === height) return;
  if (canvas.width !== width && canvas.height !== height && canvas.height > 1) canvas.height = 1;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}

// Outside every picture, so that what is drawn there leaves no mark.
const NOWHERE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 2, 1];

function createStage(canvas) {
  // The drawing is kept, so a copy of the console can be made at any time.
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, stencil: true, preserveDrawingBuffer: true, powerPreference: "low-power" });
  if (!gl) return null;
  let kit = null, cover = null, coverSize = [0, 0, 0], programs = null;
  const solids = new Map(), landings = new Map(), pictures = new Set();
  let unproven = null;
  // Asked for once, as each question holds the page up.
  let sharper;

  // Each on its own, since the first picture needs only some of them.
  function compile() {
    const faces = ["aPoint", "aWay", "aFace"];
    const making = {
      solid: programOf(gl, SOLID, faces), print: programOf(gl, PRINT, faces),
      ink: programOf(gl, INK, ["aCorner", "aFrom", "aTo", "aWayA", "aWayB", "aSort"]),
      card: programOf(gl, CARD, ["aCorner"]), hole: programOf(gl, HOLE, ["aCorner"]),
    };
    programs = {};
    for (const [name, program] of Object.entries(making)) {
      let made = null;
      Object.defineProperty(programs, name, { enumerable: true, get: () => (made ??= finish(gl, program)) });
    }
  }
  compile();

  function start() {
    if (!programs) compile();
    const stroke = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, stroke);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(STROKE.flat()), gl.STATIC_DRAW);
    const square = gl.createVertexArray();
    gl.bindVertexArray(square);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    kit = Object.defineProperties({ stroke, square }, Object.getOwnPropertyDescriptors(programs));
    solids.clear();
    landings.clear();
  }

  function bodyOf({ points, normals }) {
    const body = gl.createVertexArray();
    gl.bindVertexArray(body);
    [points, normals, facesOf(points)].forEach((data, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0);
    });
    return { body, corners: points.length / 3 };
  }

  // Only what is under a print is drawn again for it.
  function landing(shape, print) {
    const box = print.area.map((n, i) => i < 2 ? Math.floor(n) : Math.ceil(n) + 1);
    const key = `${print.way} ${box}`;
    if (!landings.has(shape)) landings.set(shape, new Map());
    const known = landings.get(shape);
    if (!known.has(key)) known.set(key, bodyOf(under(shape, print, box)));
    return known.get(key);
  }

  function load(shape) {
    const known = solids.get(shape);
    if (known) return known;
    const { body, corners } = bodyOf(shape);
    const [outline, rims, seats] = [shape.outline, shape.rims, shape.seats].map((edges) => {
      if (!edges.length) return null;
      const strokes = gl.createVertexArray();
      gl.bindVertexArray(strokes);
      gl.bindBuffer(gl.ARRAY_BUFFER, kit.stroke);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, edges, gl.STATIC_DRAW);
      [3, 3, 3, 3, 1].forEach((count, i) => {
        gl.enableVertexAttribArray(i + 1);
        gl.vertexAttribPointer(i + 1, count, gl.FLOAT, false, EDGE_SIZE * 4, i * 12);
        gl.vertexAttribDivisor(i + 1, 1);
      });
      return { strokes, count: edges.length / EDGE_SIZE };
    });
    gl.bindVertexArray(null);
    const loaded = { body, corners, outline, rims, seats };
    solids.set(shape, loaded);
    return loaded;
  }

  // The living paint, for a case of this size in the console's units. Its pixels stay square.
  function paint(source, width, height, depth) {
    const fresh = !cover;
    cover ??= gl.createTexture();
    coverSize = [width, height, depth];
    gl.bindTexture(gl.TEXTURE_2D, cover);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (!fresh) return;
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.MIRRORED_REPEAT);
  }

  // `before` is a texture to fill again.
  function picture(source, before) {
    const texture = before ?? gl.createTexture();
    pictures.add(texture);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    sharper ??= gl.getExtension("EXT_texture_filter_anisotropic") ?? false;
    if (sharper) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return texture;
  }

  // One piece of flat art, on the face it goes on. `before` is one of its size to replace.
  function print({ face, box, markup, className }, home, scale, origin = [0, 0], before) {
    const { canvas: sheet, area } = paintArt(home, markup, box, scale, origin, className);
    return { ...FACES[face], texture: picture(sheet, before?.texture), area };
  }

  function discard(texture) {
    pictures.delete(texture);
    gl.deleteTexture(texture);
  }
  // Leaves the stage as good as new for the next scene, but with its programs and shapes.
  function empty() {
    pictures.forEach(discard);
    canvas.drawn = null;
    sizeTo(canvas, 1, 1);
  }

  // The graphics card gets a program ready for each way it is blended, and only when
  // something is drawn that way. This does the next of them. False once all are ready.
  function prove() {
    if (gl.isContextLost()) return false;
    if (!kit) start();
    if (!unproven) {
      const { body, outline: { strokes: lines } } = load({ points: new Float32Array(9), normals: new Float32Array(9), outline: new Float32Array(EDGE_SIZE), rims: [], seats: [] });
      const over = [gl.ONE, gl.ONE_MINUS_SRC_ALPHA], soak = [gl.ZERO, gl.SRC_COLOR];
      unproven = [
        ["solid", body], ["print", body, over], ["ink", lines], ["solid", body, over], ["solid", body, soak], ["solid", body, over, false], ["ink", lines, over],
        ["card", kit.square, over], ["card", kit.square, null, false], ["hole", kit.square],
      ];
    }
    const next = unproven.shift();
    if (!next) return false;
    const [name, shape, blend, isSeen = true] = next, { program, at } = kit[name];
    gl.useProgram(program);
    gl.uniformMatrix4fv(at.uView, false, NOWHERE);
    if (blend) {
      gl.enable(gl.BLEND);
      gl.blendFunc(...blend);
    }
    gl.colorMask(isSeen, isSeen, isSeen, isSeen);
    gl.bindVertexArray(shape);
    if (name === "ink") gl.drawArraysInstanced(gl.TRIANGLE_FAN, 0, STROKE.length, 1);
    else gl.drawArrays(shape === kit.square ? gl.TRIANGLE_STRIP : gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.BLEND);
    return true;
  }

  // Art that waits is painted the first time it shows, or by warm().
  function ready(art) {
    const { make } = art;
    if (!make) return false;
    delete art.make;
    Object.assign(art, make());
    return true;
  }
  // Gets one thing in `list` ready that is still waiting. False if there is none.
  function warm(list) {
    if (gl.isContextLost()) return false;
    if (!kit) start();
    return list.some((item) => {
      if (!solids.has(item.shape)) return Boolean(load(item.shape));
      return item.prints.some((art) => {
        if (!ready(art)) return false;
        landing(item.shape, art);
        return true;
      });
    });
  }
  // How many things warm() has still to do.
  const waitingIn = (list) => list.reduce((sum, { shape, prints }) => sum + !solids.has(shape) + prints.filter(({ make }) => make).length, 0);
  // A piece of art that waits to be painted.
  const later = (art, home, scale, origin) => ({ ...FACES[art.face], art, light: art.light, make: () => print(art, home, scale, origin) });

  // Everything one part needs to be drawn, in the colours of the console `home` is in.
  function dress(part, home, scale, origin, waits = false) {
    if (!("solid" in part)) part.solid = solidOf(part);
    let weight = null;
    const [x = 0, y = 0, z = 0] = part.at ?? [];
    const [rx = 0, ry = 0, rz = 0] = part.turn ?? [];
    const k = part.scale ?? 1;
    const seat = times(move(x, y, z), turnZ(rz), turnY(ry), turnX(rx), size(k, k, k));
    const prints = [];
    // Art lines up with the pixels of a console at rest when its part isn't turned.
    for (const art of part.art ?? []) {
      const flat = art.face === "front" || art.face === "back";
      const each = later(art, home, scale * k, flat ? [origin[0] + x * scale, origin[1] + y * scale] : [0, 0]);
      if (!waits) ready(each);
      prints.push(each);
    }
    const colour = colourOf(home, part.colour);
    return {
      part, seat, prints, pose: null,
      // Neither is worked out before it is drawn.
      get shape() { return part.solid; },
      get ink() { return weight ??= weightOf(part, endsOf(part.solid)); },
      colour, off: colour, lit: part.lit && colourOf(home, part.lit), sides: colourOf(home, part.sides ?? part.colour),
      soak: part.clear && /^case-/.test(part.id)
        ? colourOf(home, part.id === "case-back" ? "var(--back-soak, var(--soak, transparent))" : "var(--soak, transparent)") : null,
      shadow: colourOf(home, part.shadow ?? "var(--plastic-shadow)"),
    };
  }

  function strip(dressed) {
    for (const { texture } of dressed.prints) if (texture) discard(texture);
  }

  // Cuts a rounded hole through everything drawn so far: { view, size, round }. What is
  // drawn after it stays out of it too, unless it is nearer.
  function cut({ view, size: across, round, isInside }) {
    const { program, at } = kit.hole;
    gl.useProgram(program);
    if (!isInside) gl.depthFunc(gl.ALWAYS);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    gl.uniformMatrix4fv(at.uView, false, view);
    gl.uniform2fv(at.uSize, across);
    gl.uniform1f(at.uRound, round);
    gl.bindVertexArray(kit.square);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthFunc(gl.LEQUAL);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
  }

  // `models` are drawn together: { parts: dressed parts, view: matrix to the screen, line,
  // ink: pixels to one of the console's units, air: the haze in front of it }.
  // `cards` are flat drawings among them, furthest first: { texture, area, view }.
  // `hole` is where the page shows through all but the models marked `over`, or if it
  // `isInside`, all but what is in front of it. See cut().
  function draw(models, cards = [], hole = null) {
    // The browser tests read this, since they can't tell the parts of a picture apart.
    canvas.drawn = { models, cards, hole };
    if (gl.isContextLost()) return;
    if (!kit) start();
    const { width, height } = canvas;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.ALWAYS, 0, 255);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const all = models.flatMap((model) => model.parts.filter((item) => !item.hidden).map((item) => ({
      item, model, view: times(model.view, item.pushed ?? still(), item.pose ?? still(), item.seat),
    })).filter(({ item: { shape }, view }) => isInView(shape, view)));
    const solid = ({ item, model, view }) => {
      const { at } = kit.solid;
      const loaded = load(item.shape);
      gl.uniformMatrix4fv(at.uView, false, view);
      gl.uniformMatrix4fv(at.uTurn, true, inverse(view));
      gl.uniform1f(at.uThin, item.part.thin ?? THIN);
      gl.uniform4fv(at.uColour, item.colour);
      gl.uniform4fv(at.uSides, item.sides);
      gl.uniform4fv(at.uAir, model.air ?? NO_AIR);
      gl.uniform4fv(at.uShadow, item.shadow);
      gl.uniform1f(at.uShade, item.part.shade ?? 1);
      gl.uniform1f(at.uDim, item.dim ?? 0);
      const painted = cover && item.painted;
      gl.uniform3fv(at.uCover, painted ? coverSize : BARE);
      if (painted) gl.bindTexture(gl.TEXTURE_2D, cover);
      gl.bindVertexArray(loaded.body);
      gl.drawArrays(gl.TRIANGLES, 0, loaded.corners);
    };
    const prints = (list) => {
      const { program, at } = kit.print;
      gl.useProgram(program);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      for (const { item, model, view } of list) for (const print of printsOn(item)) {
        const { way, lay, fade = 1 } = print;
        if (!fade) continue;
        if (!(item.part.clear && item.colour[3] < 1) && !isFacing(item.shape, way, view, item.part.thin)) continue;
        ready(print);
        const { texture, area } = print;
        const loaded = landing(item.shape, print);
        gl.uniformMatrix4fv(at.uView, false, view);
        gl.uniformMatrix4fv(at.uTurn, true, inverse(view));
        gl.uniform1f(at.uThin, item.part.thin ?? THIN);
        gl.uniform3fv(at.uFace, way);
        gl.uniformMatrix3fv(at.uLay, false, lay);
        gl.uniform4fv(at.uBox, area);
        gl.uniform4fv(at.uAir, model.air ?? NO_AIR);
        gl.uniform1f(at.uFade, fade);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.bindVertexArray(loaded.body);
        gl.drawArrays(gl.TRIANGLES, 0, loaded.corners);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    };
    // Everything leaves its own number in the stencil, its model's in the upper bits and its
    // part's in the lower ones. An outline goes round the pixels that have its number, so
    // it is one even band however its edges meet. Round a whole model it has its full
    // weight. Where a part lies against others of its own model, no line is bolder than theirs.
    const bits = 8 - Math.ceil(Math.log2(models.length + 1)), low = 2 ** bits - 1, numbers = new Map();
    for (const entry of all) {
      const own = (models.indexOf(entry.model) + 1) * 2 ** bits, count = numbers.get(entry.model) ?? 0;
      numbers.set(entry.model, count + 1);
      entry.number = own + count % (low + 1);
    }
    const leaveNumber = (list) => {
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      for (const entry of list) {
        gl.stencilFunc(gl.ALWAYS, entry.number, 255);
        solid(entry);
      }
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      gl.stencilFunc(gl.ALWAYS, 0, 255);
    };
    const lines = (list, { colourFor = ({ model }) => model.line, isFar = false } = {}) => {
      const { program, at } = kit.ink;
      gl.useProgram(program);
      gl.uniform2f(at.uHalf, width / 2, height / 2);
      for (const entry of list) {
        const { item, model, view, number } = entry;
        if (!item.ink) continue;
        const { outline, rims, seats } = load(item.shape);
        const stroke = ({ strokes, count }, reach, isRims) => {
          gl.uniform1f(at.uReach, reach * model.ink);
          gl.uniform1i(at.uRims, isRims);
          gl.bindVertexArray(strokes);
          gl.drawArraysInstanced(gl.TRIANGLE_FAN, 0, STROKE.length, count);
        };
        gl.uniformMatrix4fv(at.uView, false, view);
        // Planes move by the inverse, turned on its side.
        gl.uniformMatrix4fv(at.uTurn, true, inverse(view));
        gl.uniform1f(at.uLoose, model.loose ?? 0);
        gl.uniform4fv(at.uColour, colourFor(entry));
        gl.uniform4fv(at.uAir, model.air ?? NO_AIR);
        const within = withinOf(item.ink);
        if (outline) {
          if (!isFar) gl.stencilFunc(gl.NOTEQUAL, number, 255);
          gl.uniform1f(at.uOutside, 0);
          stroke(outline, within, false);
          if (!isFar && item.ink > within) {
            gl.stencilFunc(gl.NOTEQUAL, number, 255 - low);
            gl.uniform1f(at.uOutside, 1);
            stroke(outline, item.ink, false);
          }
          gl.stencilFunc(gl.ALWAYS, 0, 255);
        }
        if (rims) stroke(rims, item.ink / 4, true);
        // On its own pixels alone, or it would go over whatever is in the hole.
        if (seats && !isFar) {
          gl.stencilFunc(gl.EQUAL, number, 255);
          stroke(seats, within, true);
          gl.stencilFunc(gl.ALWAYS, 0, 255);
        }
      }
    };
    const see = (entry) => entry.item.part.clear && entry.item.colour[3] < 1;
    const [clear, whole] = [all.filter(see), all.filter((entry) => !see(entry))];
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    const isOver = ({ model }) => Boolean(model.over);
    for (const list of [whole.filter((entry) => !isOver(entry)), whole.filter(isOver)]) {
      if (hole && !hole.isInside && list.every(isOver)) cut(hole);
      gl.useProgram(kit.solid.program);
      leaveNumber(list);
      prints(list);
      lines(list);
    }
    if (hole?.isInside) cut(hole);
    const seen = cards.filter(isOnCanvas);
    if (seen.length) {
      const { program, at } = kit.card;
      gl.useProgram(program);
      gl.bindVertexArray(kit.square);
      const each = (least) => {
        gl.uniform1f(at.uLeast, least);
        for (const card of seen) {
          ready(card.of ?? card);
          const { area, view, fade = 1 } = card, { texture } = card.of ?? card;
          gl.uniformMatrix4fv(at.uView, false, view);
          gl.uniform4fv(at.uBox, area);
          gl.uniform1f(at.uFade, fade);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      };
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      each(0);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      // Clear plastic is still to come, and goes behind whatever of them is nearer.
      gl.colorMask(false, false, false, false);
      each(.5);
      gl.colorMask(true, true, true, true);
    }
    if (clear.length) {
      gl.enable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
      gl.depthMask(false);
      gl.useProgram(kit.solid.program);
      // Each pass leaves out the other side.
      const [far, near] = [gl.BACK, gl.FRONT];
      gl.cullFace(far);
      clear.forEach(solid);
      // Lines on the far side show through, much fainter.
      gl.disable(gl.CULL_FACE);
      lines(clear, { isFar: true, colourFor: ({ item: { colour }, model: { line } }) => colour.map((n, i) => i < 3 ? n + (line[i] - n) * FAINT : 1) });
      gl.enable(gl.CULL_FACE);
      gl.useProgram(kit.solid.program);
      gl.cullFace(near);
      // Some plastics soak into what is behind them, so the dark parts stay dark.
      gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
      for (const { item, model, view } of clear) {
        if (!item.soak?.[3] || !isFacing(item.shape, FACES[item.part.id === "case-back" ? "back" : "front"].way, view)) continue;
        solid({ item: { ...item, colour: item.soak, sides: item.soak, shadow: item.soak }, model, view });
      }
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      clear.forEach(solid);
      // Its near side hides the lines behind it, so only its own are drawn in full.
      gl.colorMask(false, false, false, false);
      gl.depthMask(true);
      leaveNumber(clear);
      gl.colorMask(true, true, true, true);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      prints(clear);
      lines(clear);
    }
    gl.bindVertexArray(null);
  }

  const lost = (event) => event.preventDefault();
  canvas.addEventListener("webglcontextlost", lost);
  return {
    gl, dress, later, ready, warm, waitingIn, prove, strip, print, draw, picture, paint, discard, empty,
    restart() {
      kit = cover = programs = unproven = null;
      sharper = undefined;
      pictures.clear();
    },
    remove() {
      canvas.removeEventListener("webglcontextlost", lost);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

// Starting a stage takes a while, so one is kept ready for the next scene.
let spare = null;
const newStage = () => {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
  canvas.setAttribute("aria-hidden", "true");
  return { canvas, stage: createStage(canvas) };
};
export function takeStage() {
  const ready = spare;
  spare = null;
  return ready && !ready.stage.gl.isContextLost() ? ready : newStage();
}
export function returnStage(used) {
  if (!used.stage) return;
  if (spare || used.stage.gl.isContextLost()) return void used.stage.remove();
  used.stage.empty();
  used.canvas.removeAttribute("style");
  spare = used;
}
// Does the next thing the spare stage needs. False once it is ready.
export function readySpare() {
  if (spare) return spare.stage.prove();
  const made = newStage();
  if (made.stage) spare = made;
  return Boolean(spare);
}

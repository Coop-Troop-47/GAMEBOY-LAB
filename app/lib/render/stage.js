import { colourOf, paintArt } from "./art";
import { FAINT, weightOf } from "./ink";
import { inverse, move, size, still, times, turnX, turnY, turnZ } from "./matrix";
import { EDGE_SIZE, solidOf } from "./solids";

// One canvas that draws solid parts with flat colour and one weight of ink. It draws
// only when draw() is called, so a console at rest costs nothing.

// Light from the upper left is fixed to the part, so its shading never crawls as it turns.
// This draws in whatever is deeper than a console's sides while it lies square on, so
// that no more than their depth shows under it.
const LEVEL = `uniform vec2 uLevel;
vec3 level(vec3 p) {
  float past = min(0., p.z - uLevel.x);
  return vec3(p.xy, p.z - .999 * uLevel.y * past);
}
`;
const SOLID = [`#version 300 es
in vec3 aPoint, aWay, aFace;
uniform mat4 uView, uTurn;
uniform float uThin;
${LEVEL}out vec3 vPoint, vWay;
void main() {
  vPoint = aPoint;
  vWay = aWay;
  gl_Position = uView * vec4(level(aPoint), 1.);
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
uniform vec2 uCover;
out vec4 colour;
void main() {
  vec3 n = normalize(vWay);
  vec4 base = mix(uSides, uColour, smoothstep(.4, .6, abs(n.z)));
  // Paint that covers the case runs on round its sides, each layer level all the way.
  if (uCover.x > 0.) {
    float way = sign(n.x) * smoothstep(.2, .8, abs(n.x));
    base.rgb = texture(uPaint, vec2(vPoint.x + way * vPoint.z, clamp(vPoint.y, .5, uCover.y - .5)) / uCover).rgb;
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

// Its art, then whatever is playing on its front.
const printsOn = ({ prints, live, shine }) => [...prints, ...[live, shine].filter(Boolean).map((each) => ({ ...FACES.front, ...each }))];

// The box round a shape: its least and greatest on each axis.
function endsOf(shape) {
  return shape.ends ??= [0, 1, 2].map((n) => {
    const all = shape.points.filter((_, i) => i % 3 === n);
    return [all.reduce((a, b) => Math.min(a, b)), all.reduce((a, b) => Math.max(a, b))];
  });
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

// The triangles of a shape that a print can land on.
function under(shape, { way, across, down }, [x, y, w, h]) {
  const { points, normals } = shape, axis = way.findIndex(Boolean);
  const keep = [];
  for (let i = 0; i < points.length; i += 9) {
    const corners = [i, i + 3, i + 6];
    if (corners.every((k) => normals[k + axis] * way[axis] < .2)) continue;
    const [u, v] = [corners.map((k) => points[k + across]), corners.map((k) => points[k + down])];
    if (Math.max(...u) < x || Math.min(...u) > x + w || Math.max(...v) < y || Math.min(...v) > y + h) continue;
    keep.push(i);
  }
  const pick = (list) => Float32Array.from(keep.flatMap((i) => [...list.subarray(i, i + 9)]));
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

// Each edge becomes a rounded stroke, as wide on the screen wherever it is. It shows
// where one of its two faces is towards the player and the other is not. uTurn carries
// a face's plane to the screen, so this holds under any slope or perspective.
const INK = [`#version 300 es
in vec2 aCorner;
in vec3 aFrom, aTo, aWayA, aWayB;
in float aSharp;
uniform mat4 uView, uTurn;
uniform vec2 uHalf;
uniform float uWidth, uCrease, uLip, uLoose;
${LEVEL}float slope(vec3 way) {
  // Whatever faces back leans further from the player as it is drawn in.
  if (way.z < 0.) way = normalize(vec3(way.xy, way.z / (1. - .999 * uLevel.y)));
  return (uTurn * vec4(way, -dot(way, aFrom))).z;
}
void main() {
  // A wall that stops short has only one face there, and shows its end from everywhere.
  bool open = aWayB == -aWayA;
  float lean = slope(aWayA);
  bool a = lean < -.01, b = open ? !a : slope(aWayB) < -.01;
  float strength = a != b ? 1. : !a ? 0. : aSharp > 1.5 ? uLip : aSharp > 0. ? uCrease : 0.;
  bool jog = abs(aSharp) > 3.5 && aSharp > -5.;
  if (aSharp < -5.) strength = a != b ? uLoose : 0.;
  else if (jog) strength = a != b ? 1. : 0.;
  else if (aSharp > 2.5) strength *= .5;
  if (aSharp < 0. && aSharp > -5.) strength *= 1. - (aSharp < -1.5 ? smoothstep(.9, 1., uLip) : uLip);
  bool shown = strength > 0.;
  vec4 from = uView * vec4(level(aFrom), 1.), to = uView * vec4(level(aTo), 1.);
  if (!shown || from.w <= 0. || to.w <= 0.) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  vec2 p = from.xy / from.w * uHalf, q = to.xy / to.w * uHalf;
  vec2 along = q - p;
  float run = length(along);
  along = run > 1e-4 ? along / run : vec2(1., 0.);
  float end = step(0., aCorner.x);
  float width = uWidth * strength;
  vec2 across = vec2(-along.y, along.x), aside = vec2(0.);
  // A line round the outside of something lies outside it, and just laps over its edge.
  // Half of it on the surface would come and go with the slope.
  if (a != b) {
    vec4 past = uView * vec4(level(aFrom) + aWayA + (open ? vec3(0.) : aWayB), 1.);
    float way = dot(across, normalize(past.xy / past.w * uHalf - p + 1e-5));
    aside = across * clamp(way * 4., -1., 1.) * width * .5;
    // The side of a nick joins the line before it to the one along the floor.
    if (jog) aside = along * sign(dot(along, past.xy / past.w * uHalf - p)) * width * .5;
    // The end of a wall is only the outside of it from edge on.
    if (open) aside *= 1. - smoothstep(.05, .3, abs(lean));
    width *= .62;
  }
  vec2 at = mix(p, q, end) + aside + (along * aCorner.x + across * aCorner.y) * width;
  vec4 own = mix(from, to, end);
  gl_Position = vec4(at / uHalf * own.w, own.z - .0004 * own.w, own.w);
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
const AS_IS = [0, 0];
const NO_AIR = [0, 0, 0, 0];

// The way each triangle really faces, whatever its shading says.
function facesOf(points) {
  const out = new Float32Array(points.length);
  for (let i = 0; i < points.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = points.subarray(i, i + 9);
    const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az];
    const way = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], long = Math.hypot(...way) || 1;
    for (let k = 0; k < 9; k++) out[i + k] = way[k % 3] / long;
  }
  return out;
}

// A stroke with round ends, as a fan of triangles about its middle.
const CAP = Array.from({ length: 5 }, (_, i) => (i / 4 - 0.5) * Math.PI);
const STROKE = [...CAP.map((a) => [Math.max(1e-4, Math.cos(a)), Math.sin(a)]), ...CAP.map((a) => [Math.min(-1e-4, -Math.cos(a)), -Math.sin(a)])];

export function createStage(canvas) {
  // The drawing is kept, so a copy of the console can be made at any time.
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: "low-power" });
  if (!gl) return null;
  let kit = null, cover = null, coverSize = [0, 0];
  const solids = new Map(), landings = new Map();
  const crisp = () => gl.getExtension("EXT_texture_filter_anisotropic");

  function start() {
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
    kit = {
      stroke, square, card: programOf(gl, CARD, ["aCorner"]), hole: programOf(gl, HOLE, ["aCorner"]), solid: programOf(gl, SOLID, ["aPoint", "aWay", "aFace"]), print: programOf(gl, PRINT, ["aPoint", "aWay", "aFace"]),
      ink: programOf(gl, INK, ["aCorner", "aFrom", "aTo", "aWayA", "aWayB", "aSharp"]),
    };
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
    const { edges } = shape;
    const { body, corners } = bodyOf(shape);
    const lines = gl.createVertexArray();
    gl.bindVertexArray(lines);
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
    gl.bindVertexArray(null);
    const loaded = { body, lines, corners, edges: edges.length / EDGE_SIZE };
    solids.set(shape, loaded);
    return loaded;
  }

  // The living paint, `width` by `height` in the console's units. Its pixels stay square.
  function paint(source, width, height) {
    const fresh = !cover;
    cover ??= gl.createTexture();
    coverSize = [width, height];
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
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const sharper = crisp();
    if (sharper) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return texture;
  }

  // One piece of flat art, on the face it goes on. `before` is one of its size to replace.
  function print({ face, box, markup, className }, home, scale, origin = [0, 0], before) {
    const { canvas: sheet, area } = paintArt(home, markup, box, scale, origin, className);
    return { ...FACES[face], texture: picture(sheet, before?.texture), area };
  }

  // Art that waits is painted the first time it shows, or by warm().
  function ready(art) {
    const { make } = art;
    if (!make) return false;
    delete art.make;
    Object.assign(art, make());
    return true;
  }
  // Paints one piece that is still waiting. False if there is none.
  const warm = (list) => list.some(({ prints }) => prints.some(ready));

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
      const make = () => print(art, home, scale * k, flat ? [origin[0] + x * scale, origin[1] + y * scale] : [0, 0]);
      const each = { ...FACES[art.face], light: art.light, make };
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
    for (const { texture } of dressed.prints) gl.deleteTexture(texture);
  }

  // Cuts a rounded hole through everything drawn so far: { view, size, round }. What is
  // drawn after it stays out of it too, unless it is nearer.
  function cut({ view, size: across, round }) {
    const { program, at } = kit.hole;
    gl.useProgram(program);
    gl.depthFunc(gl.ALWAYS);
    gl.uniformMatrix4fv(at.uView, false, view);
    gl.uniform2fv(at.uSize, across);
    gl.uniform1f(at.uRound, round);
    gl.bindVertexArray(kit.square);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthFunc(gl.LEQUAL);
  }

  // `models` are drawn together: { parts: dressed parts, view: matrix to the screen, line,
  // ink: pixels to one of the console's units, air: the haze in front of it }.
  // `cards` are flat drawings among them, furthest first: { texture, area, view }.
  // `hole` is where the page shows through all but the models marked `over`. See cut().
  function draw(models, cards = [], hole = null) {
    // The browser tests read this, since they can't tell the parts of a picture apart.
    canvas.drawn = { models, cards, hole };
    if (gl.isContextLost()) return;
    if (!kit) start();
    const { width, height } = canvas;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const all = models.flatMap((model) => model.parts.filter((item) => !item.hidden).map((item) => ({
      item, model, view: times(model.view, item.pushed ?? still(), item.pose ?? still(), item.seat),
    })).filter(({ item: { shape }, view }) => isInView(shape, view)));
    const solid = ({ item, model, view }) => {
      const { at } = kit.solid;
      const loaded = load(item.shape);
      gl.uniformMatrix4fv(at.uView, false, view);
      gl.uniformMatrix4fv(at.uTurn, true, inverse(view));
      gl.uniform2fv(at.uLevel, item.level ?? AS_IS);
      gl.uniform1f(at.uThin, item.part.thin ?? THIN);
      gl.uniform4fv(at.uColour, item.colour);
      gl.uniform4fv(at.uSides, item.sides);
      gl.uniform4fv(at.uAir, model.air ?? NO_AIR);
      gl.uniform4fv(at.uShadow, item.shadow);
      gl.uniform1f(at.uShade, item.part.shade ?? 1);
      gl.uniform1f(at.uDim, item.dim ?? 0);
      const painted = cover && item.painted;
      gl.uniform2fv(at.uCover, painted ? coverSize : [0, 0]);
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
        if (!(item.part.clear && item.colour[3] < 1) && !isFacing(item.shape, way, view, item.part.thin)) continue;
        ready(print);
        const { texture, area } = print;
        const loaded = landing(item.shape, print);
        gl.uniformMatrix4fv(at.uView, false, view);
        gl.uniformMatrix4fv(at.uTurn, true, inverse(view));
        gl.uniform2fv(at.uLevel, item.level ?? AS_IS);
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
    const lines = ({ item, model, view }, colour = model.line) => {
      if (!item.ink) return;
      const { at } = kit.ink;
      const loaded = load(item.shape);
      if (!loaded.edges) return;
      gl.uniformMatrix4fv(at.uView, false, view);
      const back = inverse(view);
      // Planes move by the inverse, turned on its side.
      gl.uniformMatrix4fv(at.uTurn, true, back);
      gl.uniform1f(at.uWidth, model.ink / 2 * item.ink);
      gl.uniform1f(at.uCrease, item.part.crease ?? 0);
      gl.uniform1f(at.uLip, item.lip ?? 0);
      gl.uniform1f(at.uLoose, model.loose ?? 0);
      gl.uniform2fv(at.uLevel, item.level ?? AS_IS);
      gl.uniform1f(at.uThin, item.part.thin ?? THIN);
      gl.uniform4fv(at.uColour, colour);
      gl.uniform4fv(at.uAir, model.air ?? NO_AIR);
      gl.bindVertexArray(loaded.lines);
      gl.drawArraysInstanced(gl.TRIANGLE_FAN, 0, STROKE.length, loaded.edges);
    };
    const inks = () => {
      gl.useProgram(kit.ink.program);
      gl.uniform2f(kit.ink.at.uHalf, width / 2, height / 2);
    };
    const see = (entry) => entry.item.part.clear && entry.item.colour[3] < 1;
    const [clear, whole] = [all.filter(see), all.filter((entry) => !see(entry))];
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    const isOver = ({ model }) => Boolean(model.over);
    for (const list of [whole.filter((entry) => !isOver(entry)), whole.filter(isOver)]) {
      if (hole && list.every(isOver)) cut(hole);
      gl.useProgram(kit.solid.program);
      list.forEach(solid);
      prints(list);
      inks();
      list.forEach((entry) => lines(entry));
    }
    if (cards.length) {
      const { program, at } = kit.card;
      gl.useProgram(program);
      gl.bindVertexArray(kit.square);
      const each = (least) => {
        gl.uniform1f(at.uLeast, least);
        for (const { texture, area, view, fade = 1 } of cards) {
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
      inks();
      gl.disable(gl.CULL_FACE);
      for (const entry of clear) {
        const { colour } = entry.item, { line } = entry.model;
        lines(entry, colour.map((n, i) => i < 3 ? n + (line[i] - n) * FAINT : 1));
      }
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
      clear.forEach(solid);
      gl.colorMask(true, true, true, true);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      prints(clear);
      inks();
      clear.forEach((entry) => lines(entry));
    }
    gl.bindVertexArray(null);
  }

  const lost = (event) => event.preventDefault();
  canvas.addEventListener("webglcontextlost", lost);
  return {
    gl, dress, warm, strip, print, draw, picture, paint,
    restart() { kit = cover = null; },
    remove() {
      canvas.removeEventListener("webglcontextlost", lost);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

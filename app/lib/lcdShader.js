const SOURCE_WIDTH = 160;
const SOURCE_HEIGHT = 144;

// The paused core and the unpowered display use the same neutral panel.
const blanks = new Map();
export function blankPixels(model) {
  if (!blanks.has(model)) {
    const data = new Uint8ClampedArray(SOURCE_WIDTH * SOURCE_HEIGHT * 4);
    const pixel = model === "cgb" ? [232, 232, 224, 255] : [202, 220, 159, 255];
    for (let i = 0; i < data.length; i += 4) data.set(pixel, i);
    blanks.set(model, data);
  }
  return blanks.get(model);
}

const DMG_GAP = 0.13; // between dots, in dot widths
// The GBC dot's three stripes, and the part of its height that is lit.
const CGB_STRIPES = [[0.030, 0.320], [0.345, 0.655], [0.680, 0.970]];
const CGB_ROW = [0.045, 0.955];

// The share of each of "pixels" screen pixels, laid across "dots" dots, that
// falls in [start, end] of its dot. Averaging each pixel only comes out evenly
// when a dot is a whole number of pixels wide; at any other size it beats against
// the pixels and shows as tartan. There the pattern is built from its waves
// instead, keeping only those the screen can carry: each fades out before it gets
// near two pixels a cycle. That also survives the browser drawing the picture at
// a slight angle. Waves overshoot a little, and clipping them would bring the
// tartan back.
export function dotCoverage(pixels, dots, start, end) {
  const step = dots / pixels;
  const size = pixels / dots;
  const near = Math.max(0, Math.min(1, (Math.abs(size - Math.round(size)) - 0.004) / 0.016));
  const uneven = near * near * (3 - 2 * near);
  const span = end - start;
  const upTo = (position) => {
    const dot = Math.floor(position);
    return dot * span + Math.max(0, Math.min(span, position - dot - start));
  };
  const waves = [];
  for (let k = 1; k * step < 0.36; k += 1) {
    const t = Math.max(0, (k * step - 0.2) / 0.16);
    waves.push([k, (1 - t * t * (3 - 2 * t)) * 2 * Math.sin(Math.PI * k * span) / (Math.PI * k)]);
  }
  return Float32Array.from({ length: pixels }, (_, i) => {
    const center = (i + 0.5) * step;
    const exact = (upTo(center + step / 2) - upTo(center - step / 2)) / step;
    if (!uneven) return exact;
    let built = span;
    for (const [k, height] of waves) built += height * Math.cos(2 * Math.PI * k * (center - (start + end) / 2));
    return exact + (built - exact) * uneven;
  });
}

// Two rows of RGBA: what each column sees of its dot, then what each row does.
function dotGrid(model, width, height) {
  const length = Math.max(width, height);
  const data = new Float32Array(length * 8);
  const put = (row, channel, values) => values.forEach((value, i) => { data[(row * length + i) * 4 + channel] = value; });
  const gap = [DMG_GAP / 2, 1 - DMG_GAP / 2];
  const across = model === "cgb" ? CGB_STRIPES : [gap];
  across.forEach((band, channel) => put(0, channel, dotCoverage(width, SOURCE_WIDTH, ...band)));
  put(1, 0, dotCoverage(height, SOURCE_HEIGHT, ...(model === "cgb" ? CGB_ROW : gap)));
  return { data, length };
}

const DISPLAY_VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;

void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
  // Emulator frame buffers begin at the top-left; WebGL frame buffers begin
  // at the bottom-left. Flip only the final presentation pass.
  vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
}
`;

const NATIVE_VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;

void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
  vUv = aPosition * 0.5 + 0.5;
}
`;

const PERSISTENCE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D uCurrentFrame;
uniform sampler2D uPreviousFrame;
uniform vec2 uRetention;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec3 current = texture(uCurrentFrame, vUv).rgb;
  vec3 previous = texture(uPreviousFrame, vUv).rgb;
  // Approach the target per channel. Rounding an RGBA8 history can leave
  // a permanent one-code trail, so finish each channel on its final step.
  vec3 delta = previous - current;
  vec3 retention = mix(vec3(uRetention.y), vec3(uRetention.x), step(vec3(0.0), delta));
  vec3 residual = max(abs(delta) * retention - vec3(0.5 / 255.0), vec3(0.0));
  fragColor = vec4(current + sign(delta) * residual, 1.0);
}
`;

const LCD_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D uFrame;
uniform vec2 uSourceSize;
uniform vec2 uOutputSize;
uniform int uDisplayModel;
uniform bool uLcdEnabled;
uniform float uDmgContrast;

in vec2 vUv;
out vec4 fragColor;

vec3 fetchNative(ivec2 coordinate) {
  ivec2 limit = ivec2(uSourceSize) - ivec2(1);
  return texelFetch(uFrame, clamp(coordinate, ivec2(0), limit), 0).rgb;
}

// How much of each dot, across and down, the pixel being drawn can see. It only
// depends on the column or the row, so dotGrid() works it out once for a size.
uniform sampler2D uGrid;

vec4 gridAt(float along, float pixels, int row) {
  return texelFetch(uGrid, ivec2(int(along * pixels), row), 0);
}

// The DMG is a reflective dot matrix: dots of dark crystal held a little above
// an olive reflector. A clear dot cannot be seen at all, so blank areas are
// smooth and the gaps only show where there is ink on both sides of them.
const vec3 DMG_REFLECTOR = vec3(0.580, 0.686, 0.255);
const vec3 DMG_INK = vec3(0.094, 0.216, 0.224);
const float DMG_GAP = ${DMG_GAP};                      // between dots, in dot widths
const vec2 DMG_SHADOW_OFFSET = vec2(0.34, 0.42); // cast down and right

// How much of the span from "low" to "low + width" falls on [start, end], on
// both axes at once.
vec2 overlap(vec2 low, vec2 width, vec2 start, vec2 end) {
  return clamp(min(low + width, end) - max(low, start), vec2(0.0), width) / width;
}

// How dark the game asks the dots under an output pixel to be, from the core's
// lightest shade (0) to its darkest (1), gaps left out. One filtered read
// between the centres of the two by two dots it can touch weighs all four.
float dmgInk(vec2 position, vec2 width, float contrast) {
  vec2 low = position - width * 0.5;
  vec2 first = floor(low);
  vec2 far = overlap(low, width, first + 1.0, first + 2.0);
  vec2 between = first + 0.5 + far;
  float light = dot(texture(uFrame, between / uSourceSize).rgb, vec3(0.299, 0.587, 0.114));
  return clamp((0.8145 - light) / (0.8145 - 0.1486) * contrast, 0.0, 1.0);
}

float grain(vec2 cell) {
  return fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
}

vec3 renderDmg(vec2 nativePosition, vec2 footprint) {
  // Never sharper than a real dot's edge, never wider than a whole dot.
  vec2 width = clamp(footprint, vec2(0.10), vec2(1.0));
  float contrast = uDmgContrast * 0.62;
  float ink = dmgInk(nativePosition, width, contrast);
  float covered = gridAt(vUv.x, uOutputSize.x, 0).r * gridAt(vUv.y, uOutputSize.y, 1).r;
  // The shadow is soft enough to lose the gaps, and keeps the dots' share of ink.
  float shadow = dmgInk(nativePosition - DMG_SHADOW_OFFSET, max(width, vec2(0.45)), contrast)
    * (1.0 - DMG_GAP) * (1.0 - DMG_GAP);
  // The reflector's grain fades out before it gets finer than a screen pixel.
  float visible = clamp(1.0 / (3.0 * max(footprint.x, footprint.y)), 0.0, 1.0);
  vec3 reflector = DMG_REFLECTOR * (1.0 + grain(floor(nativePosition * 3.0)) * 0.05 * visible);
  vec3 surface = reflector * (1.0 - 0.22 * shadow);
  // A gap is tinted only beside ink, so clear areas show no grid at all.
  vec3 gap = mix(surface, DMG_INK, 0.45 * ink);
  return mix(gap, mix(surface, DMG_INK, ink), covered);
}

vec3 renderCgb(vec3 signal, vec2 nativePosition, vec2 footprint) {
  // The GBC panel has a much tighter fill factor and vertical RGB subpixels.
  vec3 activeStripe = gridAt(vUv.x, uOutputSize.x, 0).rgb;
  float rowCoverage = gridAt(vUv.y, uOutputSize.y, 1).r;
  float columnCoverage = activeStripe.r + activeStripe.g + activeStripe.b;
  float aperture = columnCoverage * rowCoverage;
  // Suppress false colour when fewer than three output pixels span a dot.
  float resolved = smoothstep(1.5, 3.0, 1.0 / footprint.x);
  vec3 subpixelMask = vec3(0.76) + mix(vec3(columnCoverage / 3.0), activeStripe, resolved) * 0.42;
  vec3 panelGap = signal * 0.62;
  return mix(panelGap, signal * subpixelMask, aperture);
}

void main() {
  vec2 nativePosition = clamp(
    vUv * uSourceSize,
    vec2(0.0),
    uSourceSize - vec2(0.0001)
  );
  ivec2 nativePixel = ivec2(floor(nativePosition));
  vec2 footprint = max(
    uSourceSize / max(uOutputSize, vec2(1.0)),
    vec2(0.00001)
  );

  vec3 center = fetchNative(nativePixel);
  if (!uLcdEnabled) {
    vec3 sharpColor = uDisplayModel == 0
      ? clamp(
          (center - vec3(0.650, 0.720, 0.455)) * uDmgContrast
            + vec3(0.650, 0.720, 0.455),
          0.0,
          1.0
        )
      : center;
    fragColor = vec4(sharpColor, 1.0);
    return;
  }

  if (uDisplayModel == 0) {
    fragColor = vec4(clamp(renderDmg(nativePosition, footprint), 0.0, 1.0), 1.0);
    return;
  }

  vec3 horizontal = (
    fetchNative(nativePixel + ivec2(-1, 0))
    + fetchNative(nativePixel + ivec2(1, 0))
  ) * 0.5;
  vec3 vertical = (
    fetchNative(nativePixel + ivec2(0, -1))
    + fetchNative(nativePixel + ivec2(0, 1))
  ) * 0.5;
  float leakage = 0.075;

  // Work in approximately linear light so leakage and subpixel masks do not
  // create the dark halos produced by sRGB-space averaging.
  vec3 neighbors = mix(horizontal, vertical, 0.34);
  vec3 signal = sqrt(mix(center * center, neighbors * neighbors, leakage));

  vec3 color = renderCgb(signal, nativePosition, footprint);
  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Unknown WebGL shader error";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createProgram(gl, vertexSource, fragmentSource) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) || "Unknown WebGL link error";
    gl.deleteProgram(program);
    throw new Error(message);
  }
  return program;
}

function createTexture(gl, data = null) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  // Every other read is at a dot's centre. The DMG pass reads between them.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    SOURCE_WIDTH,
    SOURCE_HEIGHT,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    data,
  );
  return texture;
}

function bindQuad(gl, buffer, location) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
}

// The original Color's panel is dimmer, and its colours run into each other.
export function correctColours(from, to) {
  for (let i = 0; i < from.length; i += 4) {
    const [red, green, blue] = [from[i], from[i + 1], from[i + 2]];
    to[i] = Math.min(255, (red * 26 + green * 4 + blue * 2) >> 5);
    to[i + 1] = Math.min(255, (red * 2 + green * 24 + blue * 6) >> 5);
    to[i + 2] = Math.min(255, (red * 4 + green * 4 + blue * 24) >> 5);
    to[i + 3] = 255;
  }
}

// The renderer behind each canvas, for whoever else has to show its picture.
const renderers = new WeakMap();
export const lcdOn = (canvas) => renderers.get(canvas);

export class LCDShaderRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    renderers.set(canvas, this);
    this.model = "dmg";
    this.lcdEnabled = true;
    this.ghostEnabled = true;
    this.ghostStrength = 0.42;
    this.dmgContrast = 1.5;
    this.colourCorrected = false;
    this.pausePainter = null;
    this.resetHistory = true;
    this.historyIndex = 0;
    this.lastFrame = null;
    // Called with every new frame while a clip is being recorded.
    this.onFrame = null;
    this.disposed = false;
    this.displaySyncFrame = null;
    this.displaySyncUntil = 0;

    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    });
    this.gl = gl;
    if (!gl) {
      this.fallback = canvas.getContext("2d", { alpha: false });
      canvas.dataset.lcdRenderer = "2d-fallback";
      return;
    }

    if (!gl.isContextLost()) this.createResources();
    // A graphics reset or a long sleep empties the GPU. Without this the LCD
    // would stay blank until the page reopened.
    this.keepContext = (event) => event.preventDefault();
    this.rebuild = () => {
      this.createResources();
      this.resetHistory = true;
      if (!this.lastFrame) return;
      this.uploadSource(this.lastFrame);
      this.updatePersistence();
      this.present();
    };
    canvas.addEventListener("webglcontextlost", this.keepContext);
    canvas.addEventListener("webglcontextrestored", this.rebuild);

    this.resizeObserver = typeof window.ResizeObserver === "undefined"
      ? null
      : new window.ResizeObserver(() => this.resizeAndRender());
    this.resizeObserver?.observe(canvas);
    // A busy computer can finish the console's glide after the sync window in
    // resizeAndRender() has closed, so fit the canvas again once it lands.
    this.refitAfterGlide = ({ target }) => {
      if (target.contains(canvas)) this.resizeAndRender();
    };
    document.addEventListener("transitionend", this.refitAfterGlide);
    this.resizeAndRender();
  }

  // Everything that lives on the GPU.
  createResources() {
    const { gl } = this;
    this.persistenceProgram = createProgram(
      gl,
      NATIVE_VERTEX_SHADER,
      PERSISTENCE_FRAGMENT_SHADER,
    );
    this.displayProgram = createProgram(gl, DISPLAY_VERTEX_SHADER, LCD_FRAGMENT_SHADER);
    // Shader reflection is static. Resolve locations once instead of asking
    // the driver to look them up again for every emulated frame.
    this.persistenceLocations = {
      position: gl.getAttribLocation(this.persistenceProgram, "aPosition"),
      currentFrame: gl.getUniformLocation(this.persistenceProgram, "uCurrentFrame"),
      previousFrame: gl.getUniformLocation(this.persistenceProgram, "uPreviousFrame"),
      retention: gl.getUniformLocation(this.persistenceProgram, "uRetention"),
    };
    this.displayLocations = {
      position: gl.getAttribLocation(this.displayProgram, "aPosition"),
      frame: gl.getUniformLocation(this.displayProgram, "uFrame"),
      sourceSize: gl.getUniformLocation(this.displayProgram, "uSourceSize"),
      outputSize: gl.getUniformLocation(this.displayProgram, "uOutputSize"),
      displayModel: gl.getUniformLocation(this.displayProgram, "uDisplayModel"),
      lcdEnabled: gl.getUniformLocation(this.displayProgram, "uLcdEnabled"),
      dmgContrast: gl.getUniformLocation(this.displayProgram, "uDmgContrast"),
      grid: gl.getUniformLocation(this.displayProgram, "uGrid"),
    };
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );

    this.currentTexture = createTexture(gl);
    this.historyTextures = [createTexture(gl), createTexture(gl)];
    this.framebuffer = gl.createFramebuffer();
    this.gridTexture = createTexture(gl);
    this.gridFor = null;
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.DITHER);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }

  setOptions({
    model,
    lcdEnabled,
    ghostEnabled,
    ghostStrength,
    dmgContrast = 1.5,
    pausePainter = null,
    covered = false,
    colourCorrected = false,
  }) {
    const persistenceChanged = this.ghostEnabled !== ghostEnabled || this.model !== model || this.covered !== covered;
    this.covered = covered;
    this.colourCorrected = colourCorrected;
    this.canvas.dataset.covered = covered ? "on" : "off";
    this.pausePainter = pausePainter;
    this.model = model;
    this.lcdEnabled = lcdEnabled;
    this.ghostEnabled = ghostEnabled;
    this.ghostStrength = Math.max(0, Math.min(0.92, ghostStrength));
    this.dmgContrast = Math.max(0.7, Math.min(2.0, dmgContrast));
    if (persistenceChanged) this.resetHistory = true;
    this.canvas.dataset.paused = pausePainter ? "on" : "off";
    this.present();
  }

  // The persistence pass has already consumed the source texture. Reuse it
  // for the frozen LCD only. Neither history texture nor game RAM is edited.
  present() {
    if (!this.lastFrame || this.disposed) return;
    const pixels = this.covered ? blankPixels(this.model) : this.pausePainter ? this.pausePainter(this.lastFrame) : this.lastFrame;
    if (!this.gl) {
      this.presentFallback(pixels);
      return;
    }
    if (this.pausePainter || this.covered) this.uploadSource(pixels);
    this.render();
  }

  resetPersistence() {
    this.resetHistory = true;
  }

  uploadFrame(frame, { resetHistory = false, frames = 1 } = {}) {
    if (this.disposed || !frame) return;
    this.lastFrame = frame;
    if (this.gl && !this.gl.isContextLost() && this.displayProgram) {
      this.uploadSource(frame);
      if (resetHistory) this.resetHistory = true;
      this.updatePersistence(frames);
    }
    this.present();
    this.onFrame?.(frame);
  }

  uploadSource(frame) {
    const gl = this.gl;
    if (!gl || gl.isContextLost() || !this.currentTexture) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.currentTexture);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      SOURCE_WIDTH,
      SOURCE_HEIGHT,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      frame,
    );
  }

  updatePersistence(frames = 1) {
    const gl = this.gl;
    if (!gl || !this.lastFrame || gl.isContextLost() || !this.persistenceProgram) return;
    const nextIndex = 1 - this.historyIndex;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.historyTextures[nextIndex],
      0,
    );
    gl.viewport(0, 0, SOURCE_WIDTH, SOURCE_HEIGHT);
    gl.useProgram(this.persistenceProgram);
    bindQuad(gl, this.quad, this.persistenceLocations.position);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.currentTexture);
    gl.uniform1i(this.persistenceLocations.currentFrame, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.historyTextures[this.historyIndex]);
    gl.uniform1i(this.persistenceLocations.previousFrame, 1);
    // Retention is specified per emulated frame, including skipped frames.
    // A DMG dot darkens quickly when driven and relaxes slowly back to clear.
    const strength = this.ghostEnabled && !this.resetHistory ? this.ghostStrength : 0;
    const [darken, clear] = this.model === "cgb"
      ? [strength * 0.78, strength * 0.78 * 0.72]
      : [strength * 0.6, strength];
    gl.uniform2f(this.persistenceLocations.retention, darken ** frames, clear ** frames);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.historyIndex = nextIndex;
    this.resetHistory = false;
  }

  // The bounds of a turned LCD are bigger than the LCD, so take its turn out.
  displayedSize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    const { a, b } = new window.DOMMatrixReadOnly(
      window.getComputedStyle(this.canvas.closest(".screen-frame") ?? this.canvas).transform,
    );
    if (Math.abs(b) < 1e-4 * Math.abs(a)) return { width, height };
    const ratio = this.canvas.offsetHeight / Math.max(1, this.canvas.offsetWidth);
    const across = width * Math.hypot(a, b) / (Math.abs(a) + Math.abs(b) * ratio);
    return { width: across, height: across * ratio };
  }

  resizeToDisplayBounds() {
    if (this.disposed) return;
    // A console that turns takes the LCD with it, pixels and all.
    if (this.canvas.closest("[data-turning]")) return false;
    const bounds = this.displayedSize();
    const density = window.devicePixelRatio || 1;
    const targetWidth = bounds.width * density;
    const targetHeight = bounds.height * density;
    let width = Math.max(1, Math.round(targetWidth));
    let height = Math.max(1, Math.round(targetHeight));
    if (this.canvas.width === width && this.canvas.height === height) return false;

    // The lens moves every frame. During the zoom alone, size the buffer a
    // little ahead in the direction of travel. Stay within the 2% resolution
    // budget on both axes, then settle on the exact pixel dimensions.
    if (this.canvas.closest(".view-zoom-in, .view-zoom-out")) {
      const drift = 0.015;
      if (Math.abs(targetWidth - this.canvas.width) <= targetWidth * drift
        && Math.abs(targetHeight - this.canvas.height) <= targetHeight * drift) return false;
      const ahead = 1 + Math.sign(targetWidth - this.canvas.width) * drift;
      width = Math.max(1, Math.round(targetWidth * ahead));
      height = Math.max(1, Math.round(targetHeight * ahead));
    }
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    return true;
  }

  resizeAndRender(syncDuration = 300) {
    // A canvas resize clears its contents. The 2D fallback always uses
    // native pixels, including when the paused display changes scale.
    if (this.disposed) return;
    this.canvas.dispatchEvent(new window.CustomEvent("lcdfit", { bubbles: true, detail: syncDuration }));
    if (!this.gl) return;
    this.resizeToDisplayBounds();
    this.render();

    // CSS transforms do not notify ResizeObserver. The shell deliberately
    // animates scale and position when the options drawer or manual zoom
    // changes, so keep the WebGL drawing buffer locked to its *displayed*
    // device-pixel bounds for the complete 180/220 ms UI transition. Without
    // this short sync window, the final canvas can retain the old raster size
    // and the LCD grid is resampled into alternating thick/thin rows.
    this.displaySyncUntil = Math.max(
      this.displaySyncUntil,
      window.performance.now() + Math.max(300, syncDuration),
    );
    if (this.displaySyncFrame !== null) return;

    const syncDisplaySize = (time) => {
      this.displaySyncFrame = null;
      if (this.disposed) return;
      if (this.resizeToDisplayBounds()) this.render();
      if (time < this.displaySyncUntil) {
        this.displaySyncFrame = window.requestAnimationFrame(syncDisplaySize);
      }
    };
    this.displaySyncFrame = window.requestAnimationFrame(syncDisplaySize);
  }

  // Colours as the original Color's panel mixes them, when that is asked for.
  corrected(frame, model = this.model) {
    if (!this.colourCorrected || model !== "cgb") return frame;
    const mixed = new Uint8ClampedArray(frame.length);
    correctColours(frame, mixed);
    return mixed;
  }

  // Each of `frames` as this screen shows it, without the pause screen or any ghost, on
  // a canvas `width` pixels across. Null if it shows plain pixels.
  develop(frames, width) {
    const { gl, canvas, model } = this;
    if (!gl || gl.isContextLost() || !this.lcdEnabled || !this.lastFrame || this.covered || !frames.length) return null;
    const [across, down] = [canvas.width, canvas.height];
    const size = { width, height: Math.round(width * SOURCE_HEIGHT / SOURCE_WIDTH) };
    // They fit in a corner of this screen's own canvas, or it grows for a moment.
    const isRoomy = across >= size.width && down >= size.height;
    if (!isRoomy) Object.assign(canvas, size);
    const sheets = frames.map((frame) => {
      const sheet = Object.assign(document.createElement("canvas"), size);
      this.model = frame.model;
      this.uploadSource(frame.pixels);
      this.render(this.currentTexture, size);
      sheet.getContext("2d").drawImage(canvas, 0, canvas.height - size.height, size.width, size.height, 0, 0, size.width, size.height);
      return sheet;
    });
    this.model = model;
    if (!isRoomy) Object.assign(canvas, { width: across, height: down });
    this.present();
    return sheets;
  }

  render(texture = this.pausePainter || this.covered ? this.currentTexture : this.historyTextures?.[this.historyIndex], { width, height } = this.canvas) {
    const gl = this.gl;
    if (!gl || !this.lastFrame || this.disposed || gl.isContextLost() || !this.displayProgram) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.displayProgram);
    bindQuad(gl, this.quad, this.displayLocations.position);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(this.displayLocations.frame, 0);
    this.bindGrid(width, height);
    gl.uniform2f(
      this.displayLocations.sourceSize,
      SOURCE_WIDTH,
      SOURCE_HEIGHT,
    );
    gl.uniform2f(
      this.displayLocations.outputSize,
      width,
      height,
    );
    gl.uniform1i(
      this.displayLocations.displayModel,
      this.model === "cgb" ? 1 : 0,
    );
    gl.uniform1i(
      this.displayLocations.lcdEnabled,
      this.lcdEnabled ? 1 : 0,
    );
    gl.uniform1f(
      this.displayLocations.dmgContrast,
      this.dmgContrast,
    );
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  bindGrid(width, height) {
    const { gl, model } = this;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.gridTexture);
    gl.uniform1i(this.displayLocations.grid, 1);
    const size = `${model} ${width}x${height}`;
    if (this.gridFor === size) return;
    this.gridFor = size;
    const { data, length } = dotGrid(model, width, height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, length, 2, 0, gl.RGBA, gl.FLOAT, data);
  }

  presentFallback(frame) {
    if (!this.fallback) return;
    if (this.canvas.width !== SOURCE_WIDTH) this.canvas.width = SOURCE_WIDTH;
    if (this.canvas.height !== SOURCE_HEIGHT) this.canvas.height = SOURCE_HEIGHT;
    this.fallback.putImageData(
      new ImageData(
        frame instanceof Uint8ClampedArray ? frame : new Uint8ClampedArray(frame),
        SOURCE_WIDTH,
        SOURCE_HEIGHT,
      ),
      0,
      0,
    );
  }

  dispose() {
    this.disposed = true;
    this.resizeObserver?.disconnect();
    if (this.refitAfterGlide) document.removeEventListener("transitionend", this.refitAfterGlide);
    if (this.displaySyncFrame !== null) {
      window.cancelAnimationFrame(this.displaySyncFrame);
      this.displaySyncFrame = null;
    }
    if (!this.gl) return;
    this.canvas.removeEventListener("webglcontextlost", this.keepContext);
    this.canvas.removeEventListener("webglcontextrestored", this.rebuild);
    const gl = this.gl;
    gl.deleteTexture(this.currentTexture);
    gl.deleteTexture(this.gridTexture);
    for (const texture of this.historyTextures ?? []) gl.deleteTexture(texture);
    gl.deleteFramebuffer(this.framebuffer);
    gl.deleteBuffer(this.quad);
    gl.deleteProgram(this.persistenceProgram);
    gl.deleteProgram(this.displayProgram);
  }
}

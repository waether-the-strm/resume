// The gem look, a prototype (#317, round 3 draft): each set brick is drawn as a faceted, cut
// stone of the accent on the GPU, under its word. Nothing here is an asset: the cut, the facets,
// the light, the glints and the sparkles are all computed in two small WebGL2 shaders.
//
// - The cut is an emerald cut: an octagon with two rings of bevels round a flat table. Each pixel
//   finds its facet from its distance to the eight edges, and the facet gives its normal.
// - The table holds a few inner facets (a Voronoi of the seed), so no two stones read alike.
// - The light is a key from the top left, a Blinn glint, a studio strip reflected by the facets,
//   a rim and a warm glow from inside. A tilt turns every normal: the shakes and the paddle tilt
//   the board, a struck stone rocks on its own, so the glints slide across the facets like 3D.
// - Sparkles: four-pointed stars, round the stones at rest, and a burst where a stone breaks.
//
// The words stay in the DOM above the canvas (their face and its axes). Without WebGL2 the
// game keeps its CSS blocks: `createGems` returns undefined.

export interface GemTile {
  /** The block's box in the view, in CSS px. */
  x: number
  y: number
  w: number
  h: number
  /** 0 before the paint sets it, 1 once set. */
  set: number
  /** Struck once and holding. */
  cracked: boolean
  /** Seconds since it was last struck, or a large number. */
  hitAge: number
  /** Seconds since it broke, or -1 while whole. */
  brokenAge: number
  /** A number of its own, 0 to 1: the inner facets, the crack, the way it rocks. */
  seed: number
  /** Where its word's box stands in the text layer (`setText`), in the layer's CSS px. */
  src: { x: number; y: number; w: number; h: number }
  /** How far the stone stands out of the word's box on each side, in px (x, y). */
  grow: { x: number; y: number }
}

export interface GemFrame {
  tiles: readonly GemTile[]
  /** The board's tilt, in radians-ish: x leans right, y leans down. */
  tilt: { x: number; y: number }
  /** The board's lean in 3D, in radians: about the vertical (x) and the horizontal (y). */
  board: { x: number; y: number }
  /** The accent, as linear-ish RGB 0 to 1. */
  color: readonly [number, number, number]
  /** Seconds, for the glints that breathe. */
  time: number
  dt: number
}

export interface Gems {
  draw(frame: GemFrame): void
  /** The words to look at through the stones (text-layer.ts), and the view's size it was
   *  drawn at, in CSS px. Until then the stones are empty and the DOM shows the words. */
  setText(image: TexImageSource, width: number, height: number): void
  /** The largest texture side this GPU takes, in device px: the text layer must fit in it. */
  maxTexture: number
  /** A burst of sparkles at a place (a break), in CSS px. */
  burst(x: number, y: number, size: number, count: number): void
  destroy(): void
}

const TILE_VS = `#version 300 es
layout(location=0) in vec2 a_corner;
layout(location=1) in vec4 a_rect;
layout(location=2) in vec4 a_state;
layout(location=3) in float a_seed;
layout(location=4) in vec4 a_src;
layout(location=5) in vec2 a_grow;
uniform vec2 u_view;
uniform vec2 u_board;
out vec2 v_p;
out vec2 v_srcCenter;
out vec2 v_srcScale;
out vec2 v_srcHalf;
out vec2 v_half;
out vec4 v_state;
out float v_seed;
void main() {
  float pad = max(16.0, min(a_rect.z, a_rect.w) * 0.8);
  vec2 hs = a_rect.zw * 0.5;
  vec2 center = a_rect.xy + hs;
  vec2 p = (a_corner * 2.0 - 1.0) * (hs + pad);
  // A broken stone swells as it goes; a stone that sets pops in.
  float broke = a_state.w < 0.0 ? 0.0 : clamp(a_state.w / 0.22, 0.0, 1.0);
  float set = a_state.x;
  float s = mix(0.86, 1.0, set) * (1.0 + 0.18 * broke);
  vec2 world = center + p * s;
  v_p = p;
  v_half = hs;
  v_state = a_state;
  v_seed = a_seed;
  v_srcCenter = a_src.xy + a_src.zw * 0.5;
  v_srcScale = a_src.zw / max(a_rect.zw - 2.0 * a_grow, vec2(1.0));
  v_srcHalf = a_src.zw * 0.5;
  // The whole board leans in 3D about the middle of the view, seen in perspective.
  vec3 q = vec3(world - u_view * 0.5, 0.0);
  float cy = cos(u_board.x), sy = sin(u_board.x);
  q = vec3(q.x * cy, q.y, -q.x * sy);
  float cx = cos(u_board.y), sx = sin(u_board.y);
  q = vec3(q.x, q.y * cx - q.z * sx, q.y * sx + q.z * cx);
  float persp = 1100.0 / (1100.0 - q.z);
  world = u_view * 0.5 + q.xy * persp;
  vec2 clip = world / u_view * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`

const TILE_FS = `#version 300 es
precision highp float;
in vec2 v_p;
in vec2 v_half;
in vec4 v_state;
in float v_seed;
in vec2 v_srcCenter;
in vec2 v_srcScale;
in vec2 v_srcHalf;
uniform sampler2D u_text;
uniform vec2 u_textSize;
uniform float u_hasText;
uniform vec3 u_color;
uniform vec2 u_tilt;
uniform float u_time;
out vec4 o;

const float R2 = 0.70710678;

float hash1(vec2 p) {
  return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash1(i), hash1(i + vec2(1, 0)), f.x),
             mix(hash1(i + vec2(0, 1)), hash1(i + vec2(1, 1)), f.x), f.y);
}

// The word's coverage, softened over a disc of radius r (px of the atlas), kept inside [lo, hi].
float soft(vec2 at, float r, vec2 lo, vec2 hi) {
  float sum = texture(u_text, clamp(at, lo, hi) / u_textSize).a * 2.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398 + 0.39;
    vec2 o = vec2(cos(a), sin(a)) * r * (i % 2 == 0 ? 1.0 : 0.55);
    sum += texture(u_text, clamp(at + o, lo, hi) / u_textSize).a;
  }
  return sum / 10.0;
}

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}

// The eight edges of the octagon: outward normals and their distances from the middle.
void edges(vec2 h, float c, out vec2 n[8], out float d[8]) {
  n[0] = vec2(1.0, 0.0);  d[0] = h.x;
  n[1] = vec2(-1.0, 0.0); d[1] = h.x;
  n[2] = vec2(0.0, 1.0);  d[2] = h.y;
  n[3] = vec2(0.0, -1.0); d[3] = h.y;
  float dd = (h.x + h.y - c) * R2;
  n[4] = vec2(R2, R2);   d[4] = dd;
  n[5] = vec2(-R2, R2);  d[5] = dd;
  n[6] = vec2(R2, -R2);  d[6] = dd;
  n[7] = vec2(-R2, -R2); d[7] = dd;
  // Cut by hand, not by a machine: each edge turned a few degrees and pulled in a little.
  for (int i = 0; i < 8; i++) {
    // A long edge turns less, so its far end moves about as much as a short one's.
    float along = i < 2 ? h.y : (i < 4 ? h.x : max(c, 1.0));
    float a = (fract(sin(v_seed * 91.7 + float(i) * 12.9) * 43758.5) - 0.5) * 0.16
      * min(1.0, min(h.x, h.y) / along);
    float ca = cos(a), sa = sin(a);
    n[i] = vec2(n[i].x * ca - n[i].y * sa, n[i].x * sa + n[i].y * ca);
    d[i] *= 1.0 - fract(sin(v_seed * 53.3 + float(i) * 7.1) * 24634.6) * 0.035;
  }
}

// Signed distance to the octagon (negative inside), and the facet nearest the edge.
float octagon(vec2 p, vec2 h, float c, out int k, out float second, out vec2 nk) {
  vec2 n[8]; float d[8];
  edges(h, c, n, d);
  float best = 1e9; second = 1e9; k = 0;
  float outside = -1e9;
  for (int i = 0; i < 8; i++) {
    float depth = d[i] - dot(p, n[i]);
    outside = max(outside, -depth);
    if (depth < best) { second = best; best = depth; k = i; }
    else if (depth < second) { second = depth; }
  }
  nk = n[k];
  return outside;
}

float studio(vec3 r) {
  // A soft box above left and a strip across: what the facets reflect.
  float box = smoothstep(0.55, 0.95, dot(r, normalize(vec3(-0.45, -0.6, 0.65))));
  float strip = exp(-pow((r.x * 0.7 - r.y * 0.7 - 0.15 + 0.12 * sin(u_time * 0.35)) * 4.0, 2.0));
  return box * 0.8 + strip * 0.5;
}

void main() {
  vec2 h = v_half;
  float set = v_state.x;
  float cracked = v_state.y;
  float hitAge = v_state.z;
  float brokenAge = v_state.w;
  float m = min(h.x, h.y);
  float c = m * mix(0.45, 0.62, smoothstep(8.0, 30.0, m));

  // A struck stone rocks on its own axis, and dies down.
  float rock = exp(-hitAge * 7.0) * sin(hitAge * 34.0);
  vec2 tilt = u_tilt + rock * 0.35 * normalize(hash2(vec2(v_seed, 3.1)) - 0.5);

  // The shadow falls away from the light and moves with the tilt: the stone stands off the page.
  vec2 lift = vec2(0.0, m * 0.18 + 3.0) - tilt * m * 0.9;
  int ks; float s2; vec2 ns;
  float sd = octagon(v_p - lift, h, c, ks, s2, ns);
  float blur = m * 0.35 + 4.0;
  float shadow = 0.13 * (1.0 - smoothstep(-blur * 0.4, blur, sd));

  // The stone is solid: its top face sits above its foot, and a lean of the board shifts the
  // top against the foot, so a side wall shows on the far side.
  vec2 shift = tilt * m * 1.3;
  vec2 tp = v_p - shift;
  int k; float second; vec2 nk;
  float dist = octagon(tp, h, c, k, second, nk);
  float depth = -dist;
  float inside = smoothstep(-0.7, 0.7, depth);
  float wall = 0.0;
  for (int i = 0; i < 4; i++) {
    int kw; float sw; vec2 nw;
    float dw = octagon(v_p - shift * (float(i) / 4.0), h, c, kw, sw, nw);
    wall = max(wall, smoothstep(0.7, -0.7, dw));
  }

  // Two rings of bevels, then the table. Each facet of a ring has its own width, and its inner
  // line runs a little askew to the edge: the angles are irregular, like the mockup's.
  float hk = hash1(vec2(float(k), v_seed * 7.0));
  float hk2 = hash1(vec2(float(k) + 3.7, v_seed * 5.0));
  float askew = dot(tp, vec2(-nk.y, nk.x)) * (hk2 - 0.5) * 0.22;
  float dk = depth + askew;
  float b1 = m * (0.09 + 0.1 * hk);
  float b2 = m * (0.24 + 0.16 * hk2);
  vec3 N;
  float facetLine = 0.0;
  float ring = 0.0;
  // A number per facet: how clear it is, how bright.
  float fid = 0.5;
  if (dk < b1) {
    N = normalize(vec3(nk * 1.1, 1.0));
    ring = 2.0;
    fid = hash1(vec2(float(k) + 16.0, v_seed * 11.0));
  } else if (dk < b2) {
    N = normalize(vec3(nk * 0.45, 1.0));
    ring = 1.0;
    fid = hash1(vec2(float(k) + 8.0, v_seed * 11.0));
  } else {
    // The table: a few large inner facets, each leaning a little its own way.
    vec2 q = tp / max(m * 1.5, 10.0) + v_seed * 17.0;
    vec2 cell = floor(q);
    vec2 f = fract(q);
    float d1 = 9.0, d2 = 9.0;
    vec2 lean = vec2(0.0);
    for (int j = -1; j <= 1; j++)
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o2 = hash2(cell + g);
        float dd = length(g + o2 - f);
        if (dd < d1) { d2 = d1; d1 = dd; lean = o2 - 0.5; fid = hash1(cell + g + 0.31); }
        else if (dd < d2) { d2 = dd; }
      }
    N = normalize(vec3(lean * 0.22, 1.0));
    facetLine = (1.0 - smoothstep(0.0, 0.035, d2 - d1)) * 0.6;
  }
  // The edges between facets: where two bevels meet, and where a ring ends.
  float px = 0.8;
  if (ring > 0.0) facetLine = max(facetLine, 1.0 - smoothstep(0.0, px * 1.2, second - depth));
  facetLine = max(facetLine, 1.0 - smoothstep(0.0, px, abs(dk - b1)));
  facetLine = max(facetLine, (1.0 - smoothstep(0.0, px, abs(dk - b2))) * 0.85);
  // The outline itself, a thin light edge.
  facetLine = max(facetLine, (1.0 - smoothstep(0.0, px * 1.4, depth)) * 0.7);

  // The facet before the tilt: what bends the light coming through the stone.
  vec2 bend = N.xy / max(N.z, 0.3);
  // The tilt turns every normal.
  N = normalize(vec3(N.xy - tilt, N.z));

  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 L = normalize(vec3(-0.55, -0.75, 1.0));
  float diff = max(dot(N, L), 0.0);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 90.0);
  vec3 R = reflect(-V, N);
  float env = studio(R);
  float fres = pow(1.0 - max(N.z, 0.0), 2.0);

  // The stone is a lighter, clearer cousin of the accent: paint seen through glass.
  vec3 base = mix(u_color, vec3(1.0, 0.5, 0.18), 0.55);
  vec3 deep = base * vec3(0.86, 0.5, 0.34);
  vec3 light = mix(base, vec3(1.0, 0.84, 0.55), 0.5);
  // A glow from inside: lighter in the middle of the table, deeper at the girdle.
  float core = smoothstep(0.0, b2 * 1.6, depth);
  vec3 col = mix(deep, base, 0.35 + 0.65 * diff);
  col = mix(col, light, core * 0.28);
  col += vec3(1.0, 0.92, 0.85) * env * (0.12 + 0.1 * ring);
  col += vec3(1.0) * spec * 0.6;
  col += vec3(1.0, 0.85, 0.7) * fres * 0.25;
  // Fine lines on small stones would be noise: they fade below a size.
  float detail = smoothstep(6.0, 22.0, m);
  // Each facet a shade of its own.
  col *= 0.93 + 0.14 * fid;
  col = mix(col, vec3(1.0, 0.97, 0.93), facetLine * mix(0.25, 0.55, detail));

  // The crack: a jagged line across the stone, its way and place from the seed.
  if (cracked > 0.5) {
    float a = 1.65 + v_seed * 0.9;
    vec2 dir = vec2(cos(a), sin(a));
    vec2 nrm = vec2(-dir.y, dir.x);
    float along = dot(tp, dir) / m;
    float off = (v_seed - 0.5) * m * 0.6;
    float jag = (abs(fract(along * 1.6) - 0.5) - 0.25) * m * 0.18;
    float cl = abs(dot(tp, nrm) - off - jag);
    float crack = 1.0 - smoothstep(0.4, 1.4, cl);
    col = mix(col, vec3(1.0, 0.97, 0.92), crack * 0.85);
    col = mix(col, deep, (1.0 - smoothstep(1.4, 3.5, cl)) * (1.0 - crack) * 0.35);
  }

  // Not chemically clean: clouds inside the stone, a fine grain, a few bright specks.
  vec2 nq = tp / max(m, 8.0) * 1.4 + v_seed * 31.0;
  float cloud = vnoise(nq) * 0.65 + vnoise(nq * 2.7 + 5.0) * 0.35;
  col *= 0.92 + 0.16 * cloud;
  col = mix(col, col * vec3(1.04, 0.95, 0.9), smoothstep(0.55, 0.9, cloud) * 0.5);
  col += (hash1(floor(tp * 1.5) + v_seed * 97.0) - 0.5) * 0.045;
  float speck = step(0.996, hash1(floor(tp * 0.5) + v_seed * 13.0))
    * smoothstep(0.5, 0.15, length(fract(tp * 0.5) - 0.5));
  col += speck * 0.18 * (0.6 + 0.4 * sin(u_time * 3.0 + v_seed * 40.0));

  // The word, seen through the stone: bent hard at the bevels, a little by the table's inner
  // facets, shifted by the tilt as if it sat deeper than the surface, and cut at the edge.
  if (u_hasText > 0.5) {
    // Small stones bend less, or their words would be lost in the bevels.
    float k = (ring > 1.5 ? 0.18 : ring > 0.5 ? 0.09 : 0.05) * mix(0.3, 1.0, detail);
    vec2 refr = -bend * m * k + tilt * m * 0.15;
    // Never past the word's own box: the neighbours' letters are not in this stone.
    vec2 lo = v_srcCenter - v_srcHalf, hi = v_srcCenter + v_srcHalf;
    vec2 at = v_srcCenter + tp * v_srcScale + refr;
    vec2 spread = refr * 0.06 + vec2(0.6, 0.0);
    // The stone softens the letters a little, the bevels more.
    float r = (ring > 1.5 ? 2.6 : ring > 0.5 ? 1.6 : 0.8) * mix(0.45, 1.0, detail);
    float tr = soft(at - spread, r, lo, hi);
    float tg = soft(at, r, lo, hi);
    float tb = soft(at + spread, r, lo, hi);
    // Seen through the bevels the letters scatter: fainter.
    // Each facet is clear in its own measure: a letter reads strong through one, faint through
    // the next.
    float clear = (ring > 1.5 ? 0.5 : ring > 0.5 ? 0.75 : 0.95) * mix(mix(0.8, 0.45, detail), 1.0, fid);
    vec3 ink = vec3(1.0, 0.96, 0.91);
    col = mix(col, ink, vec3(tr, tg, tb) * clear * (0.82 + 0.1 * cloud));
  }

  // A fresh hit flashes.
  col += vec3(1.0, 0.9, 0.8) * exp(-hitAge * 12.0) * 0.35;

  float fade = brokenAge < 0.0 ? 1.0 : 1.0 - clamp(brokenAge / 0.22, 0.0, 1.0);
  // The side wall: the stone's own colour in shade, lit along its upper edge.
  vec3 wallCol = deep * (0.72 + 0.25 * cloud) + vec3(1.0, 0.8, 0.6) * 0.12 * smoothstep(-2.5, 0.0, dist);
  col = mix(wallCol, col, inside);
  float a = max(inside, wall) * set * fade;
  float sh = shadow * set * fade * (1.0 - max(inside, wall));
  // Premultiplied: the stone over its shadow.
  o = vec4(col * a, a) + vec4(vec3(0.45, 0.2, 0.08) * sh, sh) * (1.0 - a);
}`

const SPARK_VS = `#version 300 es
layout(location=0) in vec2 a_corner;
layout(location=1) in vec4 a_spark;
layout(location=2) in float a_rot;
uniform vec2 u_view;
out vec2 v_uv;
out float v_life;
void main() {
  float size = a_spark.z;
  float c = cos(a_rot), s = sin(a_rot);
  vec2 q = a_corner * 2.0 - 1.0;
  vec2 p = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * size;
  vec2 world = a_spark.xy + p;
  v_uv = q;
  v_life = a_spark.w;
  vec2 clip = world / u_view * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`

const SPARK_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
in float v_life;
uniform vec3 u_tint;
out vec4 o;
void main() {
  vec2 p = abs(v_uv);
  // Four points: thin arms that taper, and a soft core.
  float arms = max(0.0, 1.0 - p.x * 9.0 - p.y) + max(0.0, 1.0 - p.y * 9.0 - p.x);
  float core = exp(-dot(v_uv, v_uv) * 18.0);
  float diag = max(0.0, 1.0 - abs(p.x - p.y) * 10.0 - (p.x + p.y) * 1.4) * 0.35;
  float k = clamp(arms * 0.9 + core + diag, 0.0, 1.0);
  float life = sin(3.14159 * clamp(v_life, 0.0, 1.0));
  float a = k * life;
  // White at the heart, the accent's warm light along the arms: it reads on paper and on stone.
  vec3 col = mix(mix(u_tint, vec3(1.0, 0.8, 0.6), 0.5), vec3(1.0), clamp(core * 1.4, 0.0, 1.0));
  o = vec4(col * a, a);
}`

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  spin: number
  age: number
  life: number
}

function compile(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram | undefined {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return undefined
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn("[gems]", gl.getShaderInfoLog(shader))
      return undefined
    }
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("[gems]", gl.getProgramInfoLog(program))
    return undefined
  }
  return program
}

/** The accent as RGB 0 to 1, whatever colour syntax the token uses. */
export function readColor(css: string): [number, number, number] {
  const probe = document.createElement("canvas")
  probe.width = probe.height = 1
  const ctx = probe.getContext("2d")
  if (!ctx) return [0.95, 0.45, 0.25]
  ctx.fillStyle = css
  ctx.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data
  return [r / 255, g / 255, b / 255]
}

/** A GPU in software only (SwiftShader, llvmpipe): every frame of the stones would cost the
 *  play its smoothness, so the game keeps its CSS blocks there. */
export const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i

/** Why there are no stones: no WebGL2, a GPU in software only, or shaders that did not build. */
export type NoGems = "no-webgl2" | "software" | "failed"

export function createGems(
  canvas: HTMLCanvasElement,
  {
    force = false,
    without,
  }: {
    force?: boolean
    /** Told why, when there are no stones (for the site's measuring, ADR 0022). */
    without?: (why: NoGems) => void
  } = {}
): Gems | undefined {
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: true, alpha: true })
  if (!gl) {
    without?.("no-webgl2")
    return undefined
  }
  const info = gl.getExtension("WEBGL_debug_renderer_info")
  const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "")
  if (!force && SOFTWARE.test(renderer)) {
    gl.getExtension("WEBGL_lose_context")?.loseContext()
    without?.("software")
    return undefined
  }
  const tileProgram = compile(gl, TILE_VS, TILE_FS)
  const sparkProgram = compile(gl, SPARK_VS, SPARK_FS)
  if (!tileProgram || !sparkProgram) {
    without?.("failed")
    return undefined
  }

  const quad = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)

  // The stones: rect (4), state (4), seed (1) per instance.
  const tileVao = gl.createVertexArray()
  const tileBuf = gl.createBuffer()
  gl.bindVertexArray(tileVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindBuffer(gl.ARRAY_BUFFER, tileBuf)
  const TS = 15 * 4
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, TS, 0)
  gl.vertexAttribDivisor(1, 1)
  gl.enableVertexAttribArray(2)
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, TS, 16)
  gl.vertexAttribDivisor(2, 1)
  gl.enableVertexAttribArray(3)
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, TS, 32)
  gl.vertexAttribDivisor(3, 1)
  gl.enableVertexAttribArray(4)
  gl.vertexAttribPointer(4, 4, gl.FLOAT, false, TS, 36)
  gl.vertexAttribDivisor(4, 1)
  gl.enableVertexAttribArray(5)
  gl.vertexAttribPointer(5, 2, gl.FLOAT, false, TS, 52)
  gl.vertexAttribDivisor(5, 1)

  // The sparkles: x, y, size, life (4), rotation (1).
  const sparkVao = gl.createVertexArray()
  const sparkBuf = gl.createBuffer()
  gl.bindVertexArray(sparkVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindBuffer(gl.ARRAY_BUFFER, sparkBuf)
  const SS = 5 * 4
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, SS, 0)
  gl.vertexAttribDivisor(1, 1)
  gl.enableVertexAttribArray(2)
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, SS, 16)
  gl.vertexAttribDivisor(2, 1)
  gl.bindVertexArray(null)

  const u = {
    tView: gl.getUniformLocation(tileProgram, "u_view"),
    tBoard: gl.getUniformLocation(tileProgram, "u_board"),
    tColor: gl.getUniformLocation(tileProgram, "u_color"),
    tTilt: gl.getUniformLocation(tileProgram, "u_tilt"),
    tTime: gl.getUniformLocation(tileProgram, "u_time"),
    tText: gl.getUniformLocation(tileProgram, "u_text"),
    tTextSize: gl.getUniformLocation(tileProgram, "u_textSize"),
    tHasText: gl.getUniformLocation(tileProgram, "u_hasText"),
    sView: gl.getUniformLocation(sparkProgram, "u_view"),
    sTint: gl.getUniformLocation(sparkProgram, "u_tint"),
  }

  const textTexture = gl.createTexture()
  let textSize: [number, number] | undefined

  function setText(image: TexImageSource, width: number, height: number): void {
    gl!.bindTexture(gl!.TEXTURE_2D, textTexture)
    gl!.pixelStorei(gl!.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, image)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE)
    textSize = [width, height]
  }

  const sparks: Spark[] = []
  let tileData = new Float32Array(0)
  let sparkData = new Float32Array(0)
  let ambient = 0

  function spawn(x: number, y: number, size: number, vx = 0, vy = 0, life = 0.8): void {
    if (sparks.length > 160) return
    sparks.push({
      x,
      y,
      vx,
      vy,
      size,
      rot: (Math.random() - 0.5) * 0.4,
      spin: (Math.random() - 0.5) * 1.5,
      age: 0,
      life,
    })
  }

  function burst(x: number, y: number, size: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const v = (0.6 + Math.random()) * size * 3
      spawn(
        x,
        y,
        size * (0.25 + Math.random() * 0.35),
        Math.cos(a) * v,
        Math.sin(a) * v - size,
        0.5 + Math.random() * 0.4
      )
    }
  }

  function draw(frame: GemFrame): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    const bw = Math.round(w * dpr)
    const bh = Math.round(h * dpr)
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw
      canvas.height = bh
    }
    gl!.viewport(0, 0, bw, bh)
    gl!.clearColor(0, 0, 0, 0)
    gl!.clear(gl!.COLOR_BUFFER_BIT)
    gl!.enable(gl!.BLEND)
    gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA)

    const tiles = frame.tiles
    if (tileData.length < tiles.length * 15) tileData = new Float32Array(tiles.length * 15 + 60)
    let n = 0
    for (const t of tiles) {
      if (t.brokenAge > 0.3 || t.set <= 0) continue
      const o = n * 15
      tileData[o] = t.x
      tileData[o + 1] = t.y
      tileData[o + 2] = t.w
      tileData[o + 3] = t.h
      tileData[o + 4] = t.set
      tileData[o + 5] = t.cracked ? 1 : 0
      tileData[o + 6] = t.hitAge
      tileData[o + 7] = t.brokenAge
      tileData[o + 8] = t.seed
      tileData[o + 9] = t.src.x
      tileData[o + 10] = t.src.y
      tileData[o + 11] = t.src.w
      tileData[o + 12] = t.src.h
      tileData[o + 13] = t.grow.x
      tileData[o + 14] = t.grow.y
      n++
    }
    gl!.useProgram(tileProgram!)
    gl!.uniform2f(u.tView, w, h)
    gl!.uniform3f(u.tColor, frame.color[0], frame.color[1], frame.color[2])
    gl!.uniform2f(u.tTilt, frame.tilt.x, frame.tilt.y)
    gl!.uniform2f(u.tBoard, frame.board.x, frame.board.y)
    gl!.uniform1f(u.tTime, frame.time)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, textTexture)
    gl!.uniform1i(u.tText, 0)
    gl!.uniform2f(u.tTextSize, textSize?.[0] ?? 1, textSize?.[1] ?? 1)
    gl!.uniform1f(u.tHasText, textSize ? 1 : 0)
    gl!.bindVertexArray(tileVao)
    gl!.bindBuffer(gl!.ARRAY_BUFFER, tileBuf)
    gl!.bufferData(gl!.ARRAY_BUFFER, tileData.subarray(0, n * 15), gl!.DYNAMIC_DRAW)
    if (n) gl!.drawArraysInstanced(gl!.TRIANGLE_STRIP, 0, 4, n)

    // Sparkles at rest: now and then a glint on a corner of a stone.
    ambient -= frame.dt
    const whole = tiles.filter((t) => t.set >= 1 && t.brokenAge < 0)
    while (ambient < 0 && whole.length) {
      ambient += 0.09 + Math.random() * 0.12
      const t = whole[Math.floor(Math.random() * whole.length)]!
      const m = Math.min(t.w, t.h)
      const cx = t.x + (Math.random() < 0.5 ? 0.1 : 0.9) * t.w + (Math.random() - 0.5) * m * 0.4
      const cy = t.y + (Math.random() < 0.5 ? 0.12 : 0.88) * t.h + (Math.random() - 0.5) * m * 0.3
      spawn(cx, cy, Math.max(7, m * (0.16 + Math.random() * 0.18)), 0, 0, 0.6 + Math.random() * 0.6)
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]!
      s.age += frame.dt
      if (s.age > s.life) {
        sparks.splice(i, 1)
        continue
      }
      s.x += s.vx * frame.dt
      s.y += s.vy * frame.dt
      s.vx *= 1 - 3 * frame.dt
      s.vy = s.vy * (1 - 3 * frame.dt) + 40 * frame.dt
      s.rot += s.spin * frame.dt
    }
    if (sparkData.length < sparks.length * 5) sparkData = new Float32Array(sparks.length * 5 + 40)
    sparks.forEach((s, i) => {
      sparkData[i * 5] = s.x
      sparkData[i * 5 + 1] = s.y
      sparkData[i * 5 + 2] = s.size
      sparkData[i * 5 + 3] = s.age / s.life
      sparkData[i * 5 + 4] = s.rot
    })
    gl!.useProgram(sparkProgram!)
    gl!.uniform2f(u.sView, w, h)
    gl!.uniform3f(u.sTint, frame.color[0], frame.color[1], frame.color[2])
    gl!.bindVertexArray(sparkVao)
    gl!.bindBuffer(gl!.ARRAY_BUFFER, sparkBuf)
    gl!.bufferData(gl!.ARRAY_BUFFER, sparkData.subarray(0, sparks.length * 5), gl!.DYNAMIC_DRAW)
    if (sparks.length) gl!.drawArraysInstanced(gl!.TRIANGLE_STRIP, 0, 4, sparks.length)
    gl!.bindVertexArray(null)
  }

  function destroy(): void {
    gl!.getExtension("WEBGL_lose_context")?.loseContext()
  }

  const maxTexture = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096

  return { draw, setText, burst, destroy, maxTexture }
}

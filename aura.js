// The aura: a real airflow, solved on the GPU with plain WebGL2.
// 1. A small fluid solver moves air up from the current object, and the cursor stirs it.
// 2. Two sheets of light, one warm and one cold, waltz around each other in that air. A third is smoke.
// 3. Where a sheet stretches it fades, where it folds it glows.
// 4. Black water under the object reflects everything, and the bass makes it ripple.
const QUAD = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p * .5 + .5; gl_Position = vec4(p, 0, 1); }`;
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 uv; out vec4 o; uniform float ratio, dt, time; uniform vec2 px;
`;

const ADVECT = HEAD + `uniform sampler2D vel; uniform vec4 src; uniform vec4 mouse; uniform float wind;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec2 v = texture(vel, uv).xy; vec2 b = uv - dt * v / vec2(ratio, 1);
  v = texture(vel, b).xy;
  vec2 w = vec2(uv.x * ratio, uv.y);
  // Air rises from the object, in a column that breathes, and drifts in large slow folds.
  float band = smoothstep(src.y + .34, src.y * .6, abs(w.x - src.x)), up = smoothstep(src.z - .25, src.z, w.y);
  float gust = .72 + .56 * n(vec2(w.x * 2.3, time * .22));
  v.y += (wind * gust * band - v.y) * min(1., dt * 1.5) * mix(.5, 1., up);
  float e = .02; vec2 q = w * vec2(1.9, 1.5) - vec2(0, time * wind * .9);
  float a0 = n(q) + .45 * n(q * 2.1 + 7.), ax = n(q + vec2(e, 0)) + .45 * n((q + vec2(e, 0)) * 2.1 + 7.), ay = n(q + vec2(0, e)) + .45 * n((q + vec2(0, e)) * 2.1 + 7.);
  v += vec2(ay - a0, a0 - ax) / e * wind * dt * 1.25 * up;
  v *= 1. - dt * .25;
  vec2 d = w - mouse.xy; v += mouse.zw * exp(-dot(d, d) * 60.) * dt * 9.;
  float edge = smoothstep(0., .02, uv.x) * smoothstep(1., .98, uv.x); v.x *= edge;
  o = vec4(clamp(v, -2.5, 2.5), 0, 1); }`;
const DIVERGE = HEAD + `uniform sampler2D vel; void main(){
  vec2 c = texture(vel, uv).xy; float l = texture(vel, uv - vec2(px.x,0)).x, r = texture(vel, uv + vec2(px.x,0)).x, b = texture(vel, uv - vec2(0,px.y)).y, t = texture(vel, uv + vec2(0,px.y)).y;
  if (uv.x - px.x < 0.) l = -c.x; if (uv.x + px.x > 1.) r = -c.x;
  o = vec4(.5 * (r - l + t - b), 0, 0, 1); }`;
const PRESSURE = HEAD + `uniform sampler2D prs, dvg; void main(){
  float l = texture(prs, uv - vec2(px.x,0)).x, r = texture(prs, uv + vec2(px.x,0)).x, b = texture(prs, uv - vec2(0,px.y)).x, t = uv.y + px.y > 1. ? 0. : texture(prs, uv + vec2(0,px.y)).x;
  o = vec4((l + r + b + t - texture(dvg, uv).x) * .25, 0, 0, 1); }`;
const PROJECT = HEAD + `uniform sampler2D prs, vel; void main(){
  float l = texture(prs, uv - vec2(px.x,0)).x, r = texture(prs, uv + vec2(px.x,0)).x, b = texture(prs, uv - vec2(0,px.y)).x, t = texture(prs, uv + vec2(0,px.y)).x;
  o = vec4(texture(vel, uv).xy - .5 * vec2(r - l, t - b), 0, 1); }`;

// One row per thread, one column per moment it was released.
const CARRY = `#version 300 es
precision highp float; precision highp sampler2D; uniform sampler2D pos, tint, vel; uniform sampler2D palette; uniform vec4 src; uniform float ratio, dt, time, head, rows, shift, turn;
layout(location=0) out vec4 p; layout(location=1) out vec4 c;
vec2 V(vec2 q){ return texture(vel, vec2(q.x / ratio, q.y)).xy; }
void main(){ ivec2 i = ivec2(gl_FragCoord.xy); vec4 a = texelFetch(pos, i, 0); c = texelFetch(tint, i, 0);
  if (float(i.x) == head) {
    float part = rows / 3., s = mod(float(i.y), part) / (part - 1.), sheet = floor(float(i.y) / part);
    float x = (s - .5) * 2.; x += .06 * sin(time * .31 + s * 5. + sheet * 2.4);
    // The two dancers face each other: when one steps forward, the other steps back.
    float a = turn + sheet * 3.14159, smoke = step(1.5, sheet), near = mix(.5 + .5 * sin(a), .5, smoke);
    float middle = src.x + cos(a) * src.y * .46 * (1. - smoke), wide = src.y * mix(.5 + .16 * near, 1.15, smoke);
    p = vec4(middle + x * wide, src.z - .05 * near + .02 * sin(s * 7. + time * .43 + sheet * 4.), 0., 1.);
    c = vec4(texture(palette, vec2(s, (sheet + .5) / 3.)).rgb, pow(sin(3.14159 * clamp(s, 0., 1.)), .55) * mix(.62 + .38 * near, .34, smoke));
    return;
  }
  vec2 k = V(a.xy), m = V(a.xy + k * dt * .5);
  p = vec4(a.xy + m * dt + vec2(0, shift), a.z + dt, 1.); }`;
const SHEET_V = `#version 300 es
precision highp float; precision highp sampler2D; uniform sampler2D pos, tint; uniform vec2 size; uniform float head, ratio, span, width;
out vec3 col; out float light;
vec4 P(int x, int y){ return texelFetch(pos, ivec2((x + int(size.x)) % int(size.x), clamp(y, 0, int(size.y) - 1)), 0); }
void main(){
  // age 0 is the newest column, so the seam of the ring buffer is never drawn.
  int w = int(size.x), age = gl_VertexID % w, y = gl_VertexID / w, part = int(size.y) / 3;
  int x = int(head) - age, y0 = y / part * part, y1 = y0 + part - 1;
  vec4 a = P(x, y); 
  vec2 du = P(x, min(y + 1, y1)).xy - P(x, max(y - 1, y0)).xy;
  vec2 dv = P(x - (age < w - 1 ? 1 : 0), y).xy - P(x + (age > 0 ? 1 : 0), y).xy;
  float area = abs(du.x * dv.y - du.y * dv.x), lu = length(du), lv = length(dv);
  // Light goes through a sheet seen flat, and gathers where it is seen edge-on.
  float dens = span / (area + span * .2), torn = smoothstep(width * 16., width * 4., lu) * smoothstep(.16, .05, lv);
  float young = smoothstep(0., .04, float(age) / size.x), old = 1. - smoothstep(.25, 1., float(age) / size.x);
  // Satin: the weave catches a light placed up and to the left.
  vec2 weft = lu > 0. ? du / lu : vec2(1, 0); float sheen = pow(abs(dot(weft, vec2(.86, .51))), 5.);
  vec4 t = texelFetch(tint, ivec2((x + int(size.x)) % int(size.x), y), 0);
  col = t.rgb; light = min(dens, 3.6) * (.34 + 1.25 * sheen) * torn * young * old * t.a;
  gl_Position = vec4(a.x / ratio * 2. - 1., a.y * 2. - 1., 0, 1); }`;
const SHEET_F = `#version 300 es
precision highp float; in vec3 col; in float light; uniform float gain; out vec4 o; void main(){ o = vec4(col * light * gain, 1); }`;
const SHOW = HEAD + `uniform sampler2D img; uniform vec2 px2; uniform vec4 box[6]; uniform vec2 edge[6]; uniform float level, water, bass; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// The light passes mostly behind a screenshot, and a little in front of it.
float behind(vec2 q){ vec2 w = vec2(q.x * ratio, q.y); float k = 1.;
  for (int i = 0; i < 6; i++) { vec2 d = abs(w - (box[i].xy + box[i].zw) * .5) - (box[i].zw - box[i].xy) * .5 + edge[i].x; float s = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - edge[i].x; k = min(k, mix(.13, 1., smoothstep(-edge[i].y, 0., s))); }
  return k; }
vec3 light(vec2 q){ vec2 k = 1.25 * px2; vec3 c = texture(img, q).rgb * .36 + (texture(img, q + k).rgb + texture(img, q - k).rgb + texture(img, q + vec2(k.x, -k.y)).rgb + texture(img, q + vec2(-k.x, k.y)).rgb) * .16;
  return (c * .92 + textureLod(img, q, 4.).rgb * .30 + textureLod(img, q, 6.).rgb * .36) * behind(q); }
void main(){ vec3 c = light(uv);
  float d = level - uv.y;
  if (d > 0. && water > .01) {
    // Ripples are tight near the edge of the water and wide near the viewer.
    float far = 1. / (d + .035), ring = length(vec2((uv.x - .5) * ratio, d * 3.5));
    float r = sin(far * 5.2 + time * 1.3 + sin(uv.x * ratio * 5. + time * .4) * 1.4) + .6 * sin(far * 11. - time * 2.1 + uv.x * ratio * 9.) + bass * 2.6 * sin(ring * 46. - time * 9.);
    vec2 q = vec2(uv.x + r * .0035 * (.4 + d * 7.) * (1. + bass), level + d * .92 + r * .006 * (.3 + d * 5.));
    vec3 m = textureLod(img, q, 1.2 + d * 9.).rgb * .9 + textureLod(img, q, 5.).rgb * .4;
    c = c * smoothstep(.1, 0., d) + m * behind(q) * .56 * exp(-d * 6.5) * water * smoothstep(0., .006, d);
  }
  c *= mix(.3, 1., smoothstep(.015, .13, 1. - uv.y)); // the menu stays readable
  float y = max(c.r, max(c.g, c.b)); c *= (1. - exp(-y * 1.25)) / max(y, 1e-4); c = mix(c, vec3(dot(c, vec3(.33))), smoothstep(.75, 1.4, y) * .4);
  // Film grain, only where there is light.
  float g = h(gl_FragCoord.xy + fract(time) * 91.) - .5, l = dot(c, vec3(.33));
  o = vec4(c + g * (.006 + .085 * sqrt(l) * (1. - l)), 1); }`;

const MOMENTS = 250, ROWS = 246;

export function createAura(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
  gl.getExtension("OES_texture_float_linear");
  const program = (v, f) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const o = gl.createShader(t);
      gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    }
    gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = [];
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name, type } = gl.getActiveUniform(p, i); u.push([name, gl.getUniformLocation(p, name), type]); }
    return { p, u };
  };
  let S;
  try {
    S = { advect: program(QUAD, ADVECT), diverge: program(QUAD, DIVERGE), pressure: program(QUAD, PRESSURE), project: program(QUAD, PROJECT), carry: program(QUAD, CARRY), sheet: program(SHEET_V, SHEET_F), show: program(QUAD, SHOW) };
  } catch (e) { console.error(e); return null; }

  const quad = gl.createVertexArray(), none = gl.createVertexArray();
  gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const texture = (w, h, inner, format, type, filter, data = null) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const target = (w, h, ...t) => {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    t.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0));
    gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return { f, w, h, t };
  };
  const mesh = [], part = ROWS / 3;
  for (let y = 0; y < ROWS - 1; y++) if ((y + 1) % part) for (let x = 0; x < MOMENTS - 1; x++) { const a = y * MOMENTS + x, b = a + MOMENTS; mesh.push(a, a + 1, b, b, a + 1, b + 1); }
  gl.bindVertexArray(none);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh), gl.STATIC_DRAW);
  const F = gl.HALF_FLOAT, LIN = gl.LINEAR, NEAR = gl.NEAREST;
  let G, W = 0, H = 0, ratio = 1, gw, gh, head = 0, time = 0;
  const palettes = new Uint8Array(64 * 3 * 4).fill(255);
  const paletteTex = texture(64, 3, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, LIN, palettes);

  function run(s, out, values) {
    gl.useProgram(s.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out?.f ?? null);
    gl.viewport(0, 0, out?.w ?? W, out?.h ?? H);
    let unit = 0;
    for (const [n, l, t] of s.u) {
      const v = values[n.replace("[0]", "")] ?? { ratio, time, px: [1 / gw, 1 / gh] }[n];
      if (v === undefined) continue;
      if (t === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(l, unit++); }
      else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, v);
      else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v);
      else gl.uniform1f(l, v);
    }
  }
  const pass = (s, out, values) => { run(s, out, values); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };

  function resize(w, h, density) {
    W = canvas.width = Math.round(w * density); H = canvas.height = Math.round(h * density);
    ratio = w / h;
    gh = ratio > 1 ? 112 : 190; gw = Math.round(gh * ratio);
    if (G) for (const x of Object.values(G).flat()) { x.t.forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(x.f); }
    const grid = (i, f) => target(gw, gh, texture(gw, gh, i, f, F, LIN));
    const thread = () => target(MOMENTS, ROWS, texture(MOMENTS, ROWS, gl.RGBA32F, gl.RGBA, gl.FLOAT, NEAR), texture(MOMENTS, ROWS, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, NEAR));
    G = { vel: [grid(gl.RG16F, gl.RG), grid(gl.RG16F, gl.RG)], prs: [grid(gl.R16F, gl.RED), grid(gl.R16F, gl.RED)], dvg: [grid(gl.R16F, gl.RED)], thread: [thread(), thread()] };
    const lw = Math.round(W * .75), lh = Math.round(H * .75), light = texture(lw, lh, gl.RGBA16F, gl.RGBA, F, LIN);
    gl.bindTexture(gl.TEXTURE_2D, light); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    G.light = [target(lw, lh, light)];
  }
  function palette(sheets) { // three lists of rgb triples: warm, cold, smoke
    sheets.forEach((colors, s) => {
      for (let i = 0; i < 64; i++) {
        const p = i / 63 * (colors.length - 1), a = colors[Math.floor(p)], b = colors[Math.ceil(p)], k = p % 1;
        for (let c = 0; c < 3; c++) palettes[(s * 64 + i) * 4 + c] = a[c] + (b[c] - a[c]) * k;
      }
    });
    gl.bindTexture(gl.TEXTURE_2D, paletteTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 64, 3, 0, gl.RGBA, gl.UNSIGNED_BYTE, palettes);
  }
  // src = centre x, half width, y (in screen heights, y up)
  let beat = 0;
  function step(dt, { src, wind = .2, mouse = [0, 0, 0, 0], shift = 0, turn = 0 }) {
    time += dt;
    const s4 = [...src, 0];
    gl.disable(gl.BLEND);
    pass(S.advect, G.vel[1], { vel: G.vel[0].t[0], src: s4, mouse, wind, dt }); G.vel.reverse();
    pass(S.diverge, G.dvg[0], { vel: G.vel[0].t[0] });
    for (let i = 0; i < 14; i++) { pass(S.pressure, G.prs[1], { prs: G.prs[0].t[0], dvg: G.dvg[0].t[0] }); G.prs.reverse(); }
    pass(S.project, G.vel[1], { prs: G.prs[0].t[0], vel: G.vel[0].t[0] }); G.vel.reverse();
    beat += dt;
    if (beat > 1 / 32) { beat %= 1 / 32; head = (head + 1) % MOMENTS; }
    pass(S.carry, G.thread[1], { pos: G.thread[0].t[0], tint: G.thread[0].t[1], vel: G.vel[0].t[0], palette: paletteTex, src: s4, dt, head, rows: ROWS, shift, turn }); G.thread.reverse();
  }
  function draw({ src, wind = .3, gain = .62, box, edge, level = 0, water = 0, bass = 0 }) {
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const width = src[1] * 2 / (ROWS / 3);
    run(S.sheet, G.light[0], { pos: G.thread[0].t[0], tint: G.thread[0].t[1], size: [MOMENTS, ROWS], head, span: width * wind / 32, width, gain });
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindVertexArray(none);
    gl.drawElements(gl.TRIANGLES, mesh.length, gl.UNSIGNED_INT, 0);
    gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, G.light[0].t[0]); gl.generateMipmap(gl.TEXTURE_2D);
    pass(S.show, null, { img: G.light[0].t[0], px2: [1 / G.light[0].w, 1 / G.light[0].h], box, edge, level, water, bass });
  }
  return { resize, palette, step, draw };
}

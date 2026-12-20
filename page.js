// The page: which object glows, in which colours, and how everything flows with the scroll.
import { createAura } from "./aura.js";
import { createMusic, SONG } from "./music.js";
import { say, speak } from "./words.js";

const root = document.documentElement, canvas = document.querySelector("canvas");
const objects = [...document.querySelectorAll("[data-aura]")];
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } },
};

// Two lights, as in the song: a warm one and a cold one, and the smoke of the room between them.
const hex = (s) => s.split(" ").map((c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)));
const SMOKE = "141416 3c3b3f 77747a 3c3b3f 141416";
const pair = (v) => [...v, SMOKE].map(hex);
const LIGHT = Object.fromEntries(Object.entries({
  paper: ["2c1605 9a5c22 f6bd72 fff4de d9974a 3a1d08", "04141a 14505c 5fb0b4 e9fbf6 2f7f86 061c22"],
  iron: ["2a1a02 94640c ffc23e fff1c4 d09018 342004", "0c0e12 49525f b4c0d0 ffffff 7e8998 14171c"],
  signal: ["2a2108 8f7a3a ecd796 fffbe6 b89f52 2e260c", "01170f 07603f 2fd68e dcffec 149262 02241a"],
  road: ["300406 a01018 ff4030 ffd9c8 d42820 400808", "04101e 123e6e 3f8fd0 dcefff 2464a0 081c34"],
  fire: ["320700 b42a00 ff7a1a ffe2a4 ea5206 420c00", "140a24 4c2c7c a580dc f2e8ff 6a44a4 1a0e30"],
}).map(([k, v]) => [k, pair(v)]));
LIGHT.midnight = pair(SONG.light); // the first screen, the last one and the listening room

// Motion: the system setting is respected, and the visitor can change it here.
const reduce = matchMedia("(prefers-reduced-motion: reduce)"), toggle = document.querySelector("[data-motion]");
const asked = new URLSearchParams(location.search).get("motion");
if (asked === "on" || asked === "off") store.set("motion", asked);
let choice = store.get("motion");
const moving = () => (choice ? choice === "on" : !reduce.matches);

const aura = createAura(canvas);
const music = createMusic(document.querySelector(".passage"), (s) => { root.dataset.sound = s; label(); });
let W = 0, H = 0, quality = 1, frame = 0, last = 0, colours = LIGHT.midnight, src = null, current = null;
let pointer = null, push = [0, 0], scrolled = scrollY, shift = 0, slow = [];

const sample = (p, k) => { const x = k * (p.length - 1), a = p[Math.floor(x)], b = p[Math.ceil(x)]; return a.map((v, i) => v + (b[i] - v) * (x % 1)); };
function place(dt) {
  // The glowing object is the one closest to the middle of the screen.
  let best = Infinity, box = null;
  for (const o of objects) {
    if (opened !== room.contains(o)) continue;
    const r = o.getBoundingClientRect(), d = Math.abs((r.top + r.bottom) / 2 - H * .52);
    if (d < best) { best = d; current = o; box = r; }
  }
  const word = !current.matches("figure");
  const to = [(box.left + box.width / 2) / H, box.width / H / 2 * (word ? .98 : 1.3), 1 - (word ? box.top + box.height * .56 : box.top + box.height * .36) / H];
  const k = dt ? 1 - Math.exp(-dt * 5.5) : 1;
  src = src ? src.map((v, i) => v + (to[i] - v) * k) : to;
  const want = LIGHT[current.dataset.aura];
  colours = colours.map((sheet, s) => Array.from({ length: 12 }, (_, i) => { const a = sample(sheet, i / 11), b = sample(want[s], i / 11); return a.map((v, c) => v + (b[c] - v) * (dt ? 1 - Math.exp(-dt * 4) : 1)); }));
  aura.palette(colours);
}
const options = () => ({
  src, shift, turn, wind: (H > W ? .15 : .19) * (1 + beat.bass * .45), gain: (music.on ? .48 : .6) * (current.matches("figure") ? 1.3 : 1) + beat.mid * .22 + beat.bass * .2 + beat.high * .14,
  mouse: pointer ? [pointer[0] / H, 1 - pointer[1] / H, push[0], push[1]] : undefined, ...stage,
});

// Each object is lit when it reaches the middle of the screen. Its solid parts hide the light
// behind them, and the black water starts at its feet.
const room = document.querySelector("#room"), opener = document.querySelector("[data-open]");
let opened = false;
const scenes = objects.map((o) => {
  const set = document.createElement("div"), mirror = o.matches("h1, h2") ? Object.assign(document.createElement("div"), { className: o.matches(".song") ? "song" : "huge", textContent: o.textContent }) : o.cloneNode(true);
  if (o.matches("h1")) mirror.className = "name";
  for (const e of [mirror, ...mirror.querySelectorAll("*")]) for (const a of ["id", "data-aura", "data-alt", "data-label", "aria-label", "role"]) e.removeAttribute(a);
  for (const i of mirror.querySelectorAll("img")) i.alt = "";
  mirror.classList.add("mirror"); mirror.inert = true; mirror.ariaHidden = "true";
  set.className = "stage"; o.before(set); set.append(o, mirror);
  return { o, set, row: set.nextElementSibling, solid: [...o.querySelectorAll("button, svg")] };
});
let stage = {}, tilt = [0, 0], turn = .6, beat = { bass: 0, mid: 0, high: 0 };
function light() {
  const box = new Float32Array(24).fill(-9), edge = new Float32Array(12).fill(.01), on = moving();
  let n = 0;
  tilt = tilt.map((v, i) => v + ((on && pointer ? pointer[i] / (i ? H : W) * 2 - 1 : 0) - v) * .06);
  stage = { box, edge, level: 0, water: 0, bass: beat.bass };
  for (const s of scenes) {
    if (opened !== room.contains(s.o)) continue;
    const p = s.set.parentElement.getBoundingClientRect();
    if (p.bottom < -H * .3 || p.top > H * 1.3) continue;
    const far = p.top / H, lit = on ? Math.max(0, 1 - Math.max(0, Math.abs(far) - .1) / .62) : 1, k = lit * lit * (3 - 2 * lit);
    s.set.style.setProperty("--lit", k.toFixed(3));
    s.set.style.setProperty("--tip", on ? Math.max(-1, Math.min(1, far)).toFixed(3) : 0);
    s.set.style.setProperty("--px", (tilt[0] * k).toFixed(3)); s.set.style.setProperty("--py", (tilt[1] * k).toFixed(3));
    s.row.style.setProperty("--lit", k.toFixed(3));
    const r = s.o.getBoundingClientRect();
    for (const b of s.solid) if (n < 6) {
      const q = b.getBoundingClientRect(), drawn = b.matches("svg");
      box.set([q.left / H, 1 - q.bottom / H, q.right / H, 1 - q.top / H], n * 4);
      edge.set(drawn ? [.03, .16] : [(parseFloat(getComputedStyle(b).borderTopLeftRadius) || 0) / H, .002], n * 2);
      n++;
    }
    if (s.o === current) { stage.level = 1 - (r.bottom - (s.solid.length ? 0 : parseFloat(getComputedStyle(s.o).fontSize) * .157)) / H; stage.water = k; }
  }
}

// One full turn of the two lights takes eight bars of the song.
const waltz = () => Math.PI * 2 / (SONG.bar * 8);

function still() { // no motion: one finished picture
  place(0); light();
  for (let i = 0; i < 520; i++) { turn += waltz() / 60; aura.step(1 / 60, options()); }
  aura.draw(options());
}
function loop(t) {
  frame = 0;
  // While the song is on its way, the light leaves room for it.
  if (music.busy && t - last < 45) return void (frame = requestAnimationFrame(loop));
  const raw = (t - last) / 1000, dt = Math.min(.033, raw);
  last = t;
  shift = (scrollY - scrolled) / H * .72; scrolled = scrollY;
  beat = music.listen(dt); turn += waltz() * dt; sing(t);
  place(dt); light();
  aura.step(dt, options());
  aura.draw(options());
  push = push.map((v) => v * Math.exp(-dt * 9));
  // A slower graphics chip gets a smaller picture, not a slower one.
  if (raw < .2) slow.push(raw);
  if (slow.length === 80) {
    const mean = slow.sort((a, b) => a - b)[40];
    slow = [];
    if (mean > .0215 && quality > .5) { quality = Math.max(.5, quality - .17); resize(true); }
  }
  wake();
}
function wake() {
  if (frame || !aura || document.hidden || !moving()) return;
  frame = requestAnimationFrame(loop);
}
let timer;
function resize(force) {
  if (!aura) return;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!force && w === W && h === H) return;
  W = w; H = h;
  aura.resize(W, H, quality);
  if (moving()) { place(0); light(); for (let i = 0; i < 240; i++) { turn += waltz() / 60; aura.step(1 / 60, options()); } aura.draw(options()); wake(); }
  else still();
}
function applyMotion() {
  const on = moving();
  root.classList.toggle("still", !on);
  toggle.hidden = !reduce.matches && !choice;
  toggle.textContent = say(on ? "freeze" : "animate");
  if (on) { last = performance.now(); wake(); } else { cancelAnimationFrame(frame); frame = 0; if (W) still(); }
}
toggle.addEventListener("click", () => { choice = moving() ? "off" : "on"; store.set("motion", choice); applyMotion(); });
reduce.addEventListener("change", applyMotion);
document.addEventListener("visibilitychange", () => { last = performance.now(); wake(); });
addEventListener("resize", () => resize());
addEventListener("pointermove", (e) => {
  if (pointer) push = [Math.max(-3, Math.min(3, push[0] + (e.clientX - pointer[0]) / H * 9)), Math.max(-3, Math.min(3, push[1] - (e.clientY - pointer[1]) / H * 9))];
  pointer = [e.clientX, e.clientY];
}, { passive: true });

// Mouse wheels move in steps; here they glide. Trackpads and touch stay native.
let goal = null, gliding = 0;
addEventListener("wheel", (e) => {
  if (opened) return e.ctrlKey ? undefined : e.preventDefault();
  if (!moving() || e.ctrlKey || e.shiftKey || document.querySelector("dialog[open]")) return;
  const d = e.deltaMode === 1 ? e.deltaY * 34 : e.deltaY;
  if (Math.abs(d) < 60) { goal = null; return; }
  e.preventDefault();
  const from = goal ?? scrollY;
  goal = Math.max(0, Math.min(root.scrollHeight - innerHeight, from + d * 1.15));
  // Arriving near the next scene, the scroll settles on it. Leaving one is never held back.
  if (W >= 900) for (const s of scenes) if (!room.contains(s.o)) { const top = s.set.parentElement.offsetTop; if ((top - from) * d > 1 && Math.abs(goal - top) < H * .2) { goal = top; break; } }
  if (gliding) return;
  let y = scrollY, before = performance.now();
  const glide = (t) => {
    if (goal === null) { gliding = 0; return; }
    y += (goal - y) * (1 - Math.exp(-Math.min(.05, (t - before) / 1000) * 7.5)); before = t;
    if (Math.abs(goal - y) < .6) { scrollTo({ top: goal, behavior: "instant" }); goal = null; gliding = 0; return; }
    scrollTo({ top: y, behavior: "instant" });
    gliding = requestAnimationFrame(glide);
  };
  gliding = requestAnimationFrame(glide);
}, { passive: false });
for (const e of ["pointerdown", "keydown"]) addEventListener(e, () => (goal = null));
addEventListener("scroll", () => { if (moving()) return; clearTimeout(timer); timer = setTimeout(() => { if (aura && W) still(); }, 140); }, { passive: true });

// Screenshots open full size.
const dialog = document.querySelector("dialog"), large = dialog.querySelector("img");
for (const b of document.querySelectorAll("figure button")) b.addEventListener("click", () => {
  const i = b.querySelector("img");
  large.src = i.src; large.alt = i.alt;
  dialog.showModal();
});
dialog.addEventListener("click", () => dialog.close());

// The corner of the page where the music lives: a word, and a string that vibrates with the song.
const play = document.querySelector("[data-play]"), word = play.querySelector("[data-state]"), thread = play.querySelector("path");
const label = () => { word.textContent = say({ on: "pause", loading: "loading", failed: "failed", network: "network", output: "output" }[root.dataset.sound] ?? "play"); opener.textContent = say(opened ? "close" : "song"); opener.dataset.title = opened ? "" : SONG.title; };
const line = (now, width, pull, rest) => {
  const n = now ? now.length - 1 : 32;
  let d = "M0 10";
  for (let i = 1; i <= n; i++) { const pin = Math.min(1, Math.sin(i / n * Math.PI) * 1.6); d += `L${(i / n * width).toFixed(1)} ${(10 + pin * (now ? Math.max(-9, Math.min(9, now[i] * pull)) : rest(i))).toFixed(2)}`; }
  return d;
};
function sing(t) {
  // Silent, the string still trembles now and then, so that someone thinks of touching it.
  const rest = Math.max(0, Math.sin(t / 1000 * Math.PI * 2 / 5.6)) ** 12 * 3.2;
  thread.setAttribute("d", line(music.string(33), 64, 26, (i) => (music.on ? 1.5 + beat.bass * 5 + beat.mid * 2 : rest) * Math.sin(i * .8 + t / 60)));
  if (opened) surface.setAttribute("d", line(music.string(161), 1000, 30, (i) => (music.on ? 1 + beat.bass * 7 : 0) * Math.sin(i * .9 + t / 45)));
}
for (const b of [play, opener]) for (const e of ["pointerenter", "focus"]) b.addEventListener(e, () => music.warm().catch(() => {}));
if (!navigator.connection?.saveData) setTimeout(() => music.warm().catch(() => {}), 900);
play.addEventListener("click", () => music.toggle());

document.querySelector("[data-whole]").addEventListener("click", () => { music.stop(); });

// The listening room: the page goes dark, and only the song is left, standing on the water.
const surface = (() => {
  const set = room.querySelector(".stage");
  set.insertAdjacentHTML("beforeend", '<svg class="string" viewBox="0 0 1000 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10H1000"/></svg>');
  return set.querySelector(".string path");
})();
function open(yes) {
  if (yes === opened) return;
  opened = yes; goal = null;
  room.hidden = !yes; opener.setAttribute("aria-expanded", yes);
  root.classList.toggle("open", yes);
  document.querySelector("main").inert = yes;
  if (yes && !music.on) music.play();
  label();
  if (!moving() && aura && W) still();
}
opener.addEventListener("click", () => open(!opened));
addEventListener("keydown", (e) => { if (e.key === "Escape") open(false); });
for (const a of document.querySelectorAll("header a[href^='#']")) a.addEventListener("click", () => open(false));

// The thirty orders of Chaze come in one after the other, as the section lights up.
for (const svg of document.querySelectorAll(".orders svg")) svg.querySelectorAll("circle").forEach((c, i) => c.style.setProperty("--i", i));

// Two languages. The browser's own language comes first, then the visitor's choice.
const wanted = new URLSearchParams(location.search).get("lang") ?? store.get("lang") ?? (navigator.language.startsWith("fr") ? "fr" : "en");
function language(l) { speak(l); label(); toggle.textContent = say(moving() ? "freeze" : "animate"); }
for (const b of document.querySelectorAll("[data-lang]")) b.addEventListener("click", () => { store.set("lang", b.dataset.lang); language(b.dataset.lang); });
language(wanted === "fr" ? "fr" : "en");

await document.fonts.ready;
root.classList.toggle("no-aura", !aura);
applyMotion();
resize();
root.classList.add("ready");

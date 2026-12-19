"use strict";
// Pen gestures for Excalidraw:
//  - double tap: toggle eraser <-> last used tool, like Excalidraw already does for fingers
//    (which only accepts pointerType "touch");
//  - long press: "options mode", the drawing ignores the pen and a swipe picks an action:
//    up = preset stroke colors, left = undo, right = redo (step by step, like scrubbing),
//    down = menu of the plugin's other tools (function plot, shape...).
//  - shape: after picking it, the next pen stroke becomes a clean circle, rectangle, triangle...
//  - hold to straighten: keep the pen still at the end of a stroke and it becomes a straight line,
//    or a clean shape if it looks like one (circle, rectangle, triangle...).
//  - two finger tap: undo, like Ctrl+Z.
//  - brush slider: with the pen tool, a vertical slider on the left sets the stroke size,
//    a button above it picks the kind of brush (fineliner, fountain pen, highlighter...),
//    and a second slider below sets the opacity.
//  - auto grid: turns on the grid of the "Set Grid" Excalidraw script in every drawing you open.
// Keyboard:
//  - "Insert function plot" command: small cartesian plot of f(x) from x0 to x1.
// All tweakable values live in settings.json (see DEFAULT_SETTINGS and the README).

const obsidian = require("obsidian");
const { Plugin, Notice, Modal, ItemView } = obsidian;

const SETTINGS_FILE = "settings.json";

const icon = (el, name) => typeof obsidian.setIcon === "function" && obsidian.setIcon(el, name);

// Every setting with its default value. New settings go here: they are added to the
// user's settings.json automatically, keeping the values the user already changed.
const DEFAULT_SETTINGS = {
  doubleTap: {
    enabled: true,
    maxTapDurationMs: 250,   // max duration of a single tap
    maxTapMovementPx: 6,     // max movement (px) during a tap
    maxGapMs: 300,           // max time between end of first tap and start of second
    distance: 16,            // max distance between the two taps, in drawing units (= px at 100% zoom)
    minDistancePx: 8,        // ...but never less than this many px on screen
    maxDistancePx: 30,       // ...and never more than this many px
  },
  optionsMode: {
    enabled: true,
    longPressMs: 500,        // long press duration
    maxMovementPx: 8,        // max movement (px) during a long press
    swipePx: 30,             // distance (px) before a swipe picks its direction
    undoStepPx: 35,          // left/right: one more undo/redo every this many px
  },
  colorMenu: {
    enabled: true,           // swipe up in options mode opens the colors
    arcRadiusPx: 70,         // radius (px) of the color arc
    arcFromDeg: 165,         // the arc goes from the left (165 degrees)...
    arcToDeg: 15,            // ...to the right (15 degrees), passing above the pen
    swatchSizePx: 38,        // circle diameter (px)
  },
  commandMenu: {
    enabled: true,           // swipe down in options mode opens the tools menu
  },
  straightLine: {
    enabled: true,           // keep the pen still at the end of a stroke: it becomes a straight line (or a shape)
    holdMs: 700,             // how long to keep the pen still
    stillPx: 5,              // the pen counts as still while it moves less than this (px)
    minLengthPx: 20,         // only strokes longer than this (px) are straightened
    shapes: true,            // a stroke that looks like a shape (circle, rectangle...) becomes that shape
  },
  twoFingerTap: {
    enabled: true,           // tap with two fingers at once: undo (pen mode only)
    maxDurationMs: 300,      // from the first finger down to the last finger up
    maxGapMs: 150,           // max time between the two fingers touching
    maxMovementPx: 12,       // max movement of each finger
  },
  brushSlider: {
    enabled: true,           // with the pen tool, a slider on the left of the drawing sets the stroke size
    min: 1,                  // value at the bottom of the slider
    max: 100,                // value at the top
    default: 50,             // where the slider starts the first time (or always, with remember off)
    minWidth: 0.25,          // Excalidraw stroke width at the bottom (the thinnest pen button is 0.25)
    maxWidth: 8,             // Excalidraw stroke width at the top (the thickest pen button is 4)
    heightPct: 45,           // slider height, % of the drawing height
    leftPx: 16,              // distance from the left edge of the drawing (px)
    hideStrokeButtons: true, // hide Excalidraw's stroke width buttons while the slider is shown
    remember: true,          // keep the last brush, size and opacity (also after closing Obsidian); off: start from the defaults
    // brushes in the menu, in this order (remove the ones you don't use); see BRUSHES in main.js
    brushes: ["pen", "fineliner", "pencil", "fountain", "brush", "calligraphy", "marker", "highlighter", "smooth", "outline"],
    opacity: {
      enabled: true,         // second slider, below the first one: opacity of what you draw
      min: 10,               // % at the bottom
      max: 100,              // % at the top
      default: 100,          // where it starts the first time (or always, with remember off)
      heightPct: 22,         // height, % of the drawing height
      hideOpacitySlider: true, // hide Excalidraw's opacity slider while this one is shown
    },
  },
  shapes: {
    roughness: 0,            // look of the shapes: 0 clean, 1 hand-drawn, 2 very hand-drawn
    widthScale: 2,           // shape line width = pen width x this (pen ink is drawn about 2x thicker)
  },
  autoGrid: {
    enabled: true,           // works only when the "Set Grid" Excalidraw script is installed
    size: 20,                // grid size (the script's "Grid size?")
    majorFrequency: 5,       // a bold line every this many lines (the script's "Major grid frequency")
  },
  plot3d: {
    sizePx: 260,             // width of the 3D plot on screen (px)
    grid: 24,                // squares per side of the surface mesh (more = finer, heavier)
    azimuthDeg: 35,          // turn around the vertical axis
    elevationDeg: 28,        // how much from above you look at it (0 = from the side, 90 = from the top)
    zAspect: 0.6,            // height of the box compared to its width
    meshWidthPx: 1,          // mesh line width on screen (px)
  },
  tapDots: {
    remove: true,            // delete the dots drawn by taps and long presses
    maxSizePx: 12,           // max size (screen px) of a dot to remove
  },
  functionPlot: {
    widthPx: 240,            // plot width on screen (px), axes arrows not included
    heightPx: 160,           // plot height on screen (px)
    samples: 400,            // points computed along the curve
    labels: true,            // show the function, x0/x1 and the y range as text
    fontSizePx: 14,          // label size on screen (px)
    axisWidthPx: 1.5,        // axes line width on screen (px)
    curveWidthPx: 2.5,       // curve line width on screen (px)
    arrowSizePx: 8,          // size of the axes arrow tips on screen (px)
    intersections: true,     // with several curves: mark where they cross, with the coordinates
    maxIntersections: 10,    // more crossings than this (e.g. sin and cos on a long range): none are marked
    titleStyle: "formatted", // "formatted": the function above the plot as math (fractions, powers, roots), "text": as typed
  },
};

const EXCALIDRAW_ID = "obsidian-excalidraw-plugin";

// keep a pointer event away from the drawing (our listeners run first, in the capture phase)
function block(e) {
  if (e.cancelable && e.type === "pointerdown") e.preventDefault();
  e.stopPropagation();
}
const SKIP_TOOLS = ["selection", "lasso", "text"];
// Excalidraw's preset colors (used when the drawing has no custom palette)
const DEFAULT_PICKS = ["#1e1e1e", "#e03131", "#2f9e44", "#1971c2", "#f08c00"];

// Merge user values over the defaults. Values with the wrong type fall back to the default;
// unknown keys are kept as they are.
function mergeSettings(defaults, user) {
  const out = Object.assign({}, user);
  for (const [key, def] of Object.entries(defaults)) {
    const val = user ? user[key] : undefined;
    if (def && typeof def === "object" && !Array.isArray(def)) {
      out[key] = mergeSettings(def, val && typeof val === "object" ? val : {});
    } else {
      out[key] = typeof val === typeof def ? val : def;
    }
  }
  return out;
}

// Settings that moved: the long press ones were in colorMenu up to 1.6.
function migrateSettings(user) {
  const cm = user && typeof user === "object" ? user.colorMenu : null;
  if (!cm || typeof cm !== "object") return;
  for (const key of ["longPressMs", "maxMovementPx"]) {
    if (!(key in cm)) continue;
    if (!user.optionsMode || typeof user.optionsMode !== "object") user.optionsMode = {};
    if (!(key in user.optionsMode)) user.optionsMode[key] = cm[key];
    delete cm[key];
  }
}

// ---------- shape recognition (pure, no Obsidian needed) ----------

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function pathLength(pts) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += dist(pts[i - 1], pts[i]);
  return l;
}

// n points at equal distance along the path
function resample(pts, n) {
  const step = pathLength(pts) / (n - 1);
  const out = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length && out.length < n; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    let d = dist(a, b);
    while (acc + d >= step && out.length < n) {
      const t = (step - acc) / d;
      a = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      out.push(a);
      d = dist(a, b);
      acc = 0;
    }
    acc += d;
  }
  while (out.length < n) out.push(pts[pts.length - 1]);
  return out;
}

function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

// Douglas-Peucker: keeps the corners of an open path
function simplify(pts, tol) {
  if (pts.length < 3) return pts.slice();
  let max = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i], pts[0], pts[pts.length - 1]);
    if (d > max) { max = d; idx = i; }
  }
  if (max <= tol) return [pts[0], pts[pts.length - 1]];
  return simplify(pts.slice(0, idx + 1), tol).slice(0, -1).concat(simplify(pts.slice(idx), tol));
}

// angle (degrees) at b between b->a and b->c: 180 = straight
function cornerAngle(a, b, c) {
  const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]];
  const cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

// corners of a closed path, without the almost straight ones
// where the lines a1-a2 and b1-b2 cross (null if parallel)
function intersect(a1, a2, b1, b2) {
  const d = (a2[0] - a1[0]) * (b2[1] - b1[1]) - (a2[1] - a1[1]) * (b2[0] - b1[0]);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((b1[0] - a1[0]) * (b2[1] - b1[1]) - (b1[1] - a1[1]) * (b2[0] - b1[0])) / d;
  return [a1[0] + t * (a2[0] - a1[0]), a1[1] + t * (a2[1] - a1[1])];
}

function closedCorners(P, tol, size = Infinity) {
  const n = P.length;
  let a = 0;
  const cx = P.reduce((s, p) => s + p[0], 0) / n, cy = P.reduce((s, p) => s + p[1], 0) / n;
  P.forEach((p, i) => { if (dist(p, [cx, cy]) > dist(P[a], [cx, cy])) a = i; });
  let b = a;
  P.forEach((p, i) => { if (dist(p, P[a]) > dist(P[b], P[a])) b = i; });
  const ring = P.slice(a).concat(P.slice(0, a)); // starts at a corner
  const k = (b - a + n) % n;
  let v = simplify(ring.slice(0, k + 1), tol).slice(0, -1).concat(simplify(ring.slice(k).concat([ring[0]]), tol).slice(0, -1));
  for (let changed = true; changed && v.length > 3; ) {
    changed = false;
    for (let i = 0; i < v.length; i++) {
      const prev = v[(i - 1 + v.length) % v.length], next = v[(i + 1) % v.length];
      if (cornerAngle(prev, v[i], next) > 150 || dist(prev, v[i]) < tol * 1.5 || segDist(v[i], prev, next) < tol) {
        v.splice(i, 1);
        changed = true;
        break;
      }
    }
    // a rounded corner split in two obtuse ones close together: one corner where the sides meet
    for (let i = 0; !changed && v.length > 3 && i < v.length; i++) {
      const L = v.length;
      const a = v[i], b = v[(i + 1) % L], prev = v[(i - 1 + L) % L], next = v[(i + 2) % L];
      if (dist(a, b) > 0.25 * size || cornerAngle(prev, a, b) < 115 || cornerAngle(a, b, next) < 115) continue;
      const x = intersect(prev, a, next, b);
      if (!x || dist(x, a) > 0.25 * size) continue;
      v.splice(i, 1, x);
      v.splice((i + 1) % v.length, 1);
      changed = true;
    }
  }
  return v;
}

function polygonError(P, v) {
  let e = 0;
  for (const p of P) {
    let m = Infinity;
    for (let i = 0; i < v.length; i++) m = Math.min(m, segDist(p, v[i], v[(i + 1) % v.length]));
    e += m;
  }
  return e / P.length;
}

// ellipse through the principal axes of the points
function fitEllipse(P) {
  const n = P.length;
  const mx = P.reduce((s, p) => s + p[0], 0) / n, my = P.reduce((s, p) => s + p[1], 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of P) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const c = Math.cos(angle), s = Math.sin(angle);
  const loc = P.map(([x, y]) => [(x - mx) * c + (y - my) * s, -(x - mx) * s + (y - my) * c]);
  const xs = loc.map((p) => p[0]), ys = loc.map((p) => p[1]);
  const rx = (Math.max(...xs) - Math.min(...xs)) / 2, ry = (Math.max(...ys) - Math.min(...ys)) / 2;
  const ox = (Math.max(...xs) + Math.min(...xs)) / 2, oy = (Math.max(...ys) + Math.min(...ys)) / 2;
  let err = 0;
  for (const [x, y] of loc) {
    const r = Math.hypot((x - ox) / (rx || 1), (y - oy) / (ry || 1));
    err += r ? Math.abs(1 - 1 / r) * Math.hypot(x - ox, y - oy) : Math.min(rx, ry);
  }
  return { cx: mx + ox * c - oy * s, cy: my + ox * s + oy * c, rx, ry, angle, err: err / n };
}

// angle snapped to the axes when close (degrees of tolerance), in (-pi/2, pi/2]
function snapAngle(a, tolDeg, period = Math.PI / 2) {
  let r = ((a % period) + period) % period;
  if (r > period / 2) r -= period;
  return Math.abs(r) < (tolDeg * Math.PI) / 180 ? 0 : r;
}

// Kinds of brush. Only pen settings change (Excalidraw's per-stroke options), never the color, so
// other tools are not affected. scale multiplies the slider width (a highlighter is wider than a pen).
// options are perfect-freehand's: thinning (how much pressure/speed changes the width), smoothing,
// streamline (steadier lines), taper (thin start/end, in px or true for the whole stroke).
const ROUND = { cap: true, taper: 0, easing: "linear" };
const BRUSHES = {
  pen: { name: "Pen", icon: "pen-line", scale: 1, pen: null }, // Excalidraw's own pen
  fineliner: { name: "Fineliner", icon: "pen", scale: 0.8, pen: {
    constantPressure: true, options: { thinning: 0, smoothing: 0.5, streamline: 0.5, easing: "linear", start: ROUND, end: ROUND } } },
  pencil: { name: "Pencil", icon: "pencil", scale: 0.6, pen: {
    options: { thinning: 0.25, smoothing: 0.25, streamline: 0.2, easing: "linear", start: { cap: true, taper: 4, easing: "linear" }, end: { cap: true, taper: 4, easing: "linear" } } } },
  fountain: { name: "Fountain pen", icon: "pen-tool", scale: 1, pen: {
    options: { thinning: 0.65, smoothing: 0.3, streamline: 0.3, easing: "easeInOutSine", start: { cap: true, taper: 20, easing: "linear" }, end: { cap: true, taper: 30, easing: "easeOutQuad" } } } },
  brush: { name: "Ink brush", icon: "brush", scale: 1.6, pen: {
    options: { thinning: 0.9, smoothing: 0.6, streamline: 0.45, easing: "easeOutCubic", start: { cap: true, taper: 40, easing: "easeOutQuad" }, end: { cap: true, taper: 60, easing: "easeOutQuad" } } } },
  calligraphy: { name: "Tapered", icon: "feather", scale: 1.4, pen: {
    constantPressure: true, options: { thinning: 0.5, smoothing: 0.5, streamline: 0.5, easing: "linear", start: { cap: true, taper: true, easing: "easeOutSine" }, end: { cap: true, taper: true, easing: "easeOutSine" } } } },
  marker: { name: "Marker", icon: "paintbrush", scale: 2, pen: {
    constantPressure: true, options: { thinning: 0, smoothing: 0.7, streamline: 0.6, easing: "linear", start: ROUND, end: ROUND } } },
  highlighter: { name: "Highlighter", icon: "highlighter", scale: 4, pen: {
    highlighter: true, constantPressure: true, // drawn under everything else
    options: { thinning: 0, smoothing: 0.6, streamline: 0.6, easing: "linear", start: { cap: false, taper: 0, easing: "linear" }, end: { cap: false, taper: 0, easing: "linear" } } } },
  smooth: { name: "Steady", icon: "spline", scale: 1, pen: {
    options: { thinning: 0.5, smoothing: 0.8, streamline: 0.85, easing: "easeOutSine", start: ROUND, end: ROUND } } },
  outline: { name: "Outline", icon: "circle-dashed", scale: 2.5, pen: {
    hasOutline: true, outlineWidth: 1, // only the edge, filled with the background color (none if transparent)
    options: { thinning: 0.6, smoothing: 0.5, streamline: 0.5, easing: "easeOutSine", start: ROUND, end: ROUND } } },
};

// complete pen options, as Excalidraw's custom pens store them
function penOptions(b) {
  if (!b.pen) return null;
  return { highlighter: false, constantPressure: false, hasOutline: false, outlineWidth: 1, ...b.pen };
}

// which brush the drawing is using now (null: one of Excalidraw's custom pens)
function currentBrush(st, ids) {
  const o = st.currentStrokeOptions;
  if (!o) return "pen";
  const key = JSON.stringify(o);
  return ids.find((id) => BRUSHES[id] && BRUSHES[id].pen && JSON.stringify(penOptions(BRUSHES[id])) === key) || null;
}

// Brush slider: value (min..max) <-> Excalidraw stroke width. The scale is geometric, so each step
// up makes the stroke the same % thicker: fine steps for thin pens, big ones for thick ones.
const FREEDRAW_WIDTHS = { extraThin: 0.25, thin: 0.5, medium: 1, bold: 2, extraBold: 4 };

function brushWidth(v, s) {
  const lo = Math.max(0.01, s.minWidth), hi = Math.max(lo, s.maxWidth);
  const t = s.max === s.min ? 0.5 : (v - s.min) / (s.max - s.min);
  return lo * Math.pow(hi / lo, Math.min(1, Math.max(0, t)));
}

// whole number between lo and hi (in either order)
function clampTo(v, lo, hi) {
  return Math.round(Math.min(Math.max(lo, hi), Math.max(Math.min(lo, hi), v)));
}

function brushValue(w, s) {
  const lo = Math.max(0.01, s.minWidth), hi = Math.max(lo, s.maxWidth);
  const t = hi === lo ? 0.5 : Math.log(Math.max(lo, Math.min(hi, w)) / lo) / Math.log(hi / lo);
  return Math.round(s.min + t * (s.max - s.min));
}

// the width the next pen stroke gets (a free width set by the slider, or the button picked)
function currentStrokeWidth(st) {
  if (st.currentItemStrokeWidth > 0) return st.currentItemStrokeWidth;
  return FREEDRAW_WIDTHS[st.currentItemStrokeWidthKey] || 1;
}

// Straight line from a to b; almost horizontal or vertical lines become exactly so.
function straightLine(a, b) {
  const L = dist(a, b);
  let ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  ang = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2) + snapAngle(ang, 6);
  return { type: "line", name: "line", points: [a, [a[0] + L * Math.cos(ang), a[1] + L * Math.sin(ang)]] };
}

// Guess the shape drawn with one stroke. points: [[x,y]...] in drawing units.
// Returns null (not a shape) or { type: "line" | "polyline" | "ellipse" | "rectangle" | "diamond" | "polygon", ... }.
function recognizeShape(points, minSize = 8) {
  const pts = points.filter((p, i) => i === 0 || dist(p, points[i - 1]) > 1e-9);
  if (pts.length < 3) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const diag = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  if (diag < minSize) return null;
  const len = pathLength(pts);
  const first = pts[0], last = pts[pts.length - 1];
  const P = resample(pts, 96);
  // corners closer than this are noise; small for thin shapes, or their corners get lost
  const minSide = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const tol = Math.max(0.5, Math.min(0.05 * diag, 0.15 * minSide));

  // closed when the pen comes back near the start (often going a bit past it): cut there
  let end = 0;
  for (let i = Math.floor(P.length * 0.6); i < P.length; i++) {
    if (!end || dist(P[i], first) < dist(P[end - 1], first)) end = i + 1;
  }
  const closed = dist(P[end - 1], first) < 0.2 * diag;

  if (!closed) {
    // open stroke: a straight line, or a few straight segments
    if (dist(first, last) / len > 0.9) return straightLine(first, last);
    const v = simplify(P, 0.06 * diag);
    return v.length <= 6 ? { type: "polyline", name: "lines", points: v } : null;
  }

  const C = resample(P.slice(0, end), 96);
  const ell = fitEllipse(C);
  const v = closedCorners(C, tol, diag);
  const polyErr = v.length >= 3 ? polygonError(C, v) : Infinity;

  // a hand-drawn circle also fits a polygon with 7-8 corners, but much worse than a real polygon
  if (v.length >= 3 && v.length <= 6 && polyErr < 0.5 * ell.err) {
    if (v.length === 4) {
      const angles = v.map((p, i) => cornerAngle(v[(i + 3) % 4], p, v[(i + 1) % 4]));
      const cx = v.reduce((s, p) => s + p[0], 0) / 4, cy = v.reduce((s, p) => s + p[1], 0) / 4;
      // rhombus standing on a corner (one diagonal horizontal, the other vertical): Excalidraw's diamond
      const flat = (a, b) => Math.abs(Math.sin(Math.atan2(b[1] - a[1], b[0] - a[0]))) < Math.sin((12 * Math.PI) / 180);
      const upright = (a, b) => Math.abs(Math.cos(Math.atan2(b[1] - a[1], b[0] - a[0]))) < Math.sin((12 * Math.PI) / 180);
      if ((flat(v[0], v[2]) && upright(v[1], v[3])) || (upright(v[0], v[2]) && flat(v[1], v[3]))) {
        const bx = v.map((p) => p[0]), by = v.map((p) => p[1]);
        const w = Math.max(...bx) - Math.min(...bx), h = Math.max(...by) - Math.min(...by);
        return { type: "diamond", name: "diamond", cx: (Math.max(...bx) + Math.min(...bx)) / 2, cy: (Math.max(...by) + Math.min(...by)) / 2, w, h, angle: 0 };
      }
      if (angles.every((a) => Math.abs(a - 90) < 15)) {
        // rectangle: angle of the longest side, sizes measured along it
        let k = 0;
        for (let i = 1; i < 4; i++) if (dist(v[i], v[(i + 1) % 4]) > dist(v[k], v[(k + 1) % 4])) k = i;
        const a = snapAngle(Math.atan2(v[(k + 1) % 4][1] - v[k][1], v[(k + 1) % 4][0] - v[k][0]), 8);
        const c = Math.cos(a), s = Math.sin(a);
        const loc = v.map(([x, y]) => [(x - cx) * c + (y - cy) * s, -(x - cx) * s + (y - cy) * c]);
        let w = Math.max(...loc.map((p) => p[0])) - Math.min(...loc.map((p) => p[0]));
        let h = Math.max(...loc.map((p) => p[1])) - Math.min(...loc.map((p) => p[1]));
        const square = Math.abs(w - h) < 0.12 * Math.max(w, h);
        if (square) w = h = (w + h) / 2;
        return { type: "rectangle", name: square ? "square" : "rectangle", cx, cy, w, h, angle: a };
      }
    }
    const names = { 3: "triangle", 4: "quadrilateral", 5: "pentagon", 6: "hexagon" };
    return { type: "polygon", name: names[v.length] || "polygon", points: v };
  }

  let { rx, ry, angle } = ell;
  const circle = Math.min(rx, ry) / Math.max(rx, ry) > 0.85;
  if (circle) { rx = ry = (rx + ry) / 2; angle = 0; }
  else angle = snapAngle(angle, 10);
  if (!circle && angle === 0) {
    // the axes snapped: measure again along x and y
    const bx = C.map((p) => p[0]), by = C.map((p) => p[1]);
    const wx = (Math.max(...bx) - Math.min(...bx)) / 2, wy = (Math.max(...by) - Math.min(...by)) / 2;
    return { type: "ellipse", name: "ellipse", cx: (Math.max(...bx) + Math.min(...bx)) / 2, cy: (Math.max(...by) + Math.min(...by)) / 2, rx: wx, ry: wy, angle: 0 };
  }
  return { type: "ellipse", name: circle ? "circle" : "ellipse", cx: ell.cx, cy: ell.cy, rx, ry, angle };
}

// ---------- math: expression parser and plot layout (pure, no Obsidian needed) ----------

// Lanczos approximation (g = 7)
const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
function gamma(z) {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  z -= 1;
  let a = LANCZOS[0];
  const t = z + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (z + i);
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * a;
}
function factorial(n) {
  if (Number.isInteger(n)) {
    if (n < 0) return NaN;
    if (n > 170) return Infinity;
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }
  return gamma(n + 1);
}
// Abramowitz & Stegun 7.1.26 (max error 1.5e-7, plenty for a plot)
function erf(x) {
  const s = Math.sign(x);
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}

// name: [function, min args, max args]
const F1 = (f) => [f, 1, 1];
const MATH_FUNCS = {
  sin: F1(Math.sin), cos: F1(Math.cos), tan: F1(Math.tan),
  cot: F1((x) => 1 / Math.tan(x)), sec: F1((x) => 1 / Math.cos(x)), csc: F1((x) => 1 / Math.sin(x)),
  asin: F1(Math.asin), acos: F1(Math.acos), atan: F1(Math.atan),
  arcsin: F1(Math.asin), arccos: F1(Math.acos), arctan: F1(Math.atan),
  sinh: F1(Math.sinh), cosh: F1(Math.cosh), tanh: F1(Math.tanh),
  exp: F1(Math.exp), ln: F1(Math.log), log: F1(Math.log), log10: F1(Math.log10), log2: F1(Math.log2),
  sqrt: F1(Math.sqrt), cbrt: F1(Math.cbrt), abs: F1(Math.abs), sign: F1(Math.sign),
  floor: F1(Math.floor), ceil: F1(Math.ceil), round: F1(Math.round),
  min: [Math.min, 1, Infinity], max: [Math.max, 1, Infinity],
  fact: F1(factorial), gamma: F1(gamma), erf: F1(erf), erfc: F1((x) => 1 - erf(x)),
  binom: [(n, k) => factorial(n) / (factorial(k) * factorial(n - k)), 2, 2],
  // signals (telecommunications conventions)
  sgn: F1(Math.sign),
  rect: F1((x) => { const a = Math.abs(x); return a < 0.5 ? 1 : a === 0.5 ? 0.5 : 0; }),
  tri: F1((x) => Math.max(0, 1 - Math.abs(x))),
  sinc: F1((x) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x))),
  u: F1((x) => (x >= 0 ? 1 : 0)), step: F1((x) => (x >= 0 ? 1 : 0)), heaviside: F1((x) => (x >= 0 ? 1 : 0)),
  ramp: F1((x) => (x > 0 ? x : 0)),
  mod: [(a, b) => ((a % b) + b) % b, 2, 2],
  frac: F1((x) => x - Math.floor(x)),
  square: F1((x) => (x - Math.floor(x) < 0.5 ? 1 : -1)),
  sawtooth: F1((x) => 2 * (x - Math.floor(x)) - 1),
  normpdf: [(x, m = 0, s = 1) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI)), 1, 3],
  normcdf: [(x, m = 0, s = 1) => 0.5 * (1 + erf((x - m) / (s * Math.SQRT2))), 1, 3],
};
// functions that get their arguments unevaluated (they bind a variable or are lazy)
const SPECIAL_FORMS = ["int", "integral", "d", "diff", "sum", "prod", "if"];
const MATH_CONSTS = { pi: Math.PI, "π": Math.PI, e: Math.E, tau: 2 * Math.PI };
const COMMA_HINT = "Use a dot for decimals (0.5), not a comma.";
const MAX_SUM_TERMS = 100000;

// composite 5-point Gauss-Legendre: never evaluates the endpoints, so sin(t)/t from 0 works
const GL_NODES = [0, -0.5384693101056831, 0.5384693101056831, -0.906179845938664, 0.906179845938664];
const GL_WEIGHTS = [0.5688888888888889, 0.4786286704993665, 0.4786286704993665, 0.2369268850561891, 0.2369268850561891];
const GL_PANELS = 20;
function integrate(g, a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
  if (a === b) return 0;
  const h = (b - a) / GL_PANELS;
  let sum = 0;
  for (let i = 0; i < GL_PANELS; i++) {
    const mid = a + (i + 0.5) * h;
    for (let j = 0; j < 5; j++) sum += GL_WEIGHTS[j] * g(mid + (GL_NODES[j] * h) / 2);
  }
  return (sum * h) / 2;
}

function tokenize(src) {
  const toks = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
      if (!m) throw new Error(`Unexpected "${c}" at position ${i + 1}`);
      toks.push({ t: "num", v: parseFloat(m[0]), pos: i });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_π]/.test(c)) {
      const m = /^([A-Za-z_π][A-Za-z0-9_]*)(['′’]*)/.exec(src.slice(i));
      const low = m[1].toLowerCase();
      if (low === "and" || low === "or") toks.push({ t: low, pos: i });
      else toks.push({ t: "id", v: m[1], primes: m[2].length, pos: i });
      i += m[0].length;
      continue;
    }
    const two = src.slice(i, i + 2);
    const twoOps = { "**": "^", "<=": "<=", ">=": ">=", "==": "==", "!=": "!=", "&&": "and", "||": "or" };
    if (twoOps[two]) { toks.push({ t: twoOps[two], pos: i }); i += 2; continue; }
    const op = { "[": "(", "]": ")", "×": "*", "·": "*", "−": "-", "÷": "/", "=": "==", "≤": "<=", "≥": ">=", "≠": "!=" }[c] || c;
    if ("+-*/^(),!<>".includes(op) || ["==", "<=", ">=", "!="].includes(op)) { toks.push({ t: op, pos: i }); i++; continue; }
    throw new Error(`Unexpected "${c}" at position ${i + 1}`);
  }
  return toks;
}

// Parse an expression into a tree (AST). No eval: recursive descent parser.
// Precedence, lowest first:
//   or  <  and  <  comparisons (< <= > >= == !=, chainable: 0 < x < 1)  <  + -
//   <  * / and implicit product  <  unary -  <  ^  <  postfix !
// so -x^2 = -(x^2), 2^-1 = 0.5, 1/2x = (1/2)*x, 2sin(x) = 2*sin(x), 2x! = 2*(x!).
// vars: the variables that exist at the top level (["x"], or [] for constants only).
// funcs: the functions written by the user (name -> cell filled in when compiled), like f in
// "f(x) = x^2; f(x-1)".
function parseAST(src, vars, funcs = new Map()) {
  const toks = tokenize(String(src));
  if (!toks.length) throw new Error("Write a function, for example sin(x)");
  let p = 0;
  let scope = new Set(vars);
  const peek = () => toks[p];
  const next = () => toks[p++];
  const show = (k) => (k.t === "num" || k.t === "id" ? String(k.v) : k.t);
  const expect = (t) => {
    const k = next();
    if (!k) throw new Error(`Missing "${t}" at the end`);
    if (k.t !== t) throw new Error(`Expected "${t}" at position ${k.pos + 1}, found "${show(k)}"`);
  };
  const startsOperand = (k) => k && (k.t === "num" || k.t === "id" || k.t === "(");
  const CMP_OPS = ["<", "<=", ">", ">=", "==", "!="];

  function expr() { return orExpr(); }
  function orExpr() {
    let a = andExpr();
    while (peek() && peek().t === "or") { next(); a = { type: "or", a, b: andExpr() }; }
    return a;
  }
  function andExpr() {
    let a = cmpExpr();
    while (peek() && peek().t === "and") { next(); a = { type: "and", a, b: cmpExpr() }; }
    return a;
  }
  function cmpExpr() {
    const first = add();
    const ops = [], args = [first];
    while (peek() && CMP_OPS.includes(peek().t)) { ops.push(next().t); args.push(add()); }
    return ops.length ? { type: "cmp", ops, args } : first;
  }
  function add() {
    let a = term();
    while (peek() && (peek().t === "+" || peek().t === "-")) {
      const op = next().t;
      a = { type: "bin", op, a, b: term() };
    }
    return a;
  }
  function term() {
    let a = unary();
    for (;;) {
      const k = peek();
      if (k && (k.t === "*" || k.t === "/")) { next(); a = { type: "bin", op: k.t, a, b: unary() }; }
      else if (startsOperand(k)) a = { type: "bin", op: "*", a, b: power(), implicit: true }; // 2x, 2sin(x), (x+1)(x-1)
      else return a;
    }
  }
  function unary() {
    const k = peek();
    if (k && (k.t === "-" || k.t === "+")) {
      next();
      const a = unary();
      return k.t === "-" ? { type: "neg", a } : a;
    }
    return power();
  }
  function power() {
    const base = postfix();
    if (peek() && peek().t === "^") { next(); return { type: "bin", op: "^", a: base, b: unary() }; } // 2^3^2 = 2^9
    return base;
  }
  function postfix() {
    let a = primary();
    while (peek() && peek().t === "!") { next(); a = { type: "fact", a }; }
    return a;
  }

  // Find the arguments of the call starting at p (just after "("): token ranges at depth 0.
  function argRanges() {
    const ranges = [];
    let depth = 0, start = p;
    for (let i = p; i < toks.length; i++) {
      const t = toks[i].t;
      if (t === "(") depth++;
      else if (t === ")") {
        if (depth === 0) { ranges.push([start, i]); return ranges; }
        depth--;
      } else if (t === "," && depth === 0) { ranges.push([start, i]); start = i + 1; }
    }
    throw new Error(`Missing ")" at the end`);
  }
  // the variable name of a bound form, e.g. the "k" in sum(k^2, k, 1, 10)
  function boundVar(range, fname) {
    const [a, b] = range;
    const k = toks[a];
    if (b - a !== 1 || k.t !== "id") {
      throw new Error(`${fname}: the variable must be a single name, for example ${fname === "sum" || fname === "prod" ? "k" : "t"}`);
    }
    const v = k.v.toLowerCase();
    if (v in MATH_CONSTS || SPECIAL_FORMS.includes(v)) throw new Error(`${fname}: "${k.v}" can't be used as a variable`);
    return v;
  }
  // parse with an extra variable in scope
  function withVar(v, fn) {
    const saved = scope;
    scope = new Set(scope);
    scope.add(v);
    try { return fn(); } finally { scope = saved; }
  }
  const comma = () => expect(",");

  function special(name) {
    const ranges = argRanges();
    const n = ranges.length;
    if (name === "if") {
      if (n < 2 || n > 3) throw new Error("if needs (condition, value) or (condition, value, otherwise)");
      const c = expr(); comma();
      const a = expr();
      let b = null;
      if (n === 3) { comma(); b = expr(); }
      expect(")");
      return { type: "if", c, a, b };
    }
    if (name === "d" || name === "diff") {
      if (n < 1 || n > 2) throw new Error("d needs (function) or (function, variable)");
      const v = n === 2 ? boundVar(ranges[1], "d") : "x";
      if (!scope.has(v)) throw new Error(`d: "${v}" is not a variable here`);
      const body = expr();
      if (n === 2) { comma(); next(); }
      expect(")");
      return { type: "d", body, v };
    }
    if (name === "int" || name === "integral") {
      if (n !== 3 && n !== 4) throw new Error("int needs (function of t, from, to) or (function, variable, from, to)");
      const v = n === 4 ? boundVar(ranges[1], "int") : "t";
      const body = withVar(v, expr); comma();
      if (n === 4) { next(); comma(); }
      const a = expr(); comma();
      const b = expr(); expect(")");
      return { type: "int", body, v, a, b };
    }
    // sum / prod
    if (n !== 4) throw new Error(`${name} needs (term, variable, from, to), for example ${name}(1/k^2, k, 1, 10)`);
    const v = boundVar(ranges[1], name);
    const body = withVar(v, expr); comma(); next(); comma();
    const a = expr(); comma();
    const b = expr(); expect(")");
    return { type: name, body, v, a, b };
  }

  function primary() {
    const k = next();
    if (!k) throw new Error("The expression ends too early");
    if (k.t === "num") return { type: "num", v: k.v };
    if (k.t === "(") { const a = expr(); expect(")"); return { type: "paren", a }; }
    if (k.t === "id") {
      const name = k.v.toLowerCase();
      if (funcs.has(name)) {
        // a function defined by the user: f(...), f'(...), f''(...)
        if (!peek() || peek().t !== "(") throw new Error(`Write ${k.v}${"'".repeat(k.primes)}(...) with parentheses`);
        if (k.primes > 3) throw new Error("At most three ' (third derivative)");
        next();
        const arg = expr();
        if (peek() && peek().t === ",") throw new Error(`${name} takes one value`);
        expect(")");
        return { type: "ufn", name, primes: k.primes, arg, cell: funcs.get(name) };
      }
      if (k.primes) throw new Error(`${k.v}' : the ' (derivative) works after a function you defined, like f(x) = x^2; f'(x)`);
      if (scope.has(name)) return { type: "var", name };
      if (name === "x") throw new Error("x can't be used here");
      if (name in MATH_CONSTS) return { type: "const", name: name === "π" ? "pi" : name };
      const isSpecial = SPECIAL_FORMS.includes(name);
      if (isSpecial || name in MATH_FUNCS) {
        if (!peek() || peek().t !== "(") throw new Error(`Write ${name}(...) with parentheses`);
        next();
        if (isSpecial) return special(name);
        const args = [expr()];
        while (peek() && peek().t === ",") { next(); args.push(expr()); }
        expect(")");
        const [, lo, hi] = MATH_FUNCS[name];
        if (args.length < lo || args.length > hi) {
          throw new Error(lo === hi && lo === 1 ? `${name} takes one value. ${COMMA_HINT}` : `${name} takes ${lo === hi ? lo : `${lo} to ${hi}`} values`);
        }
        return { type: "call", name, args };
      }
      const fn = Object.keys(MATH_FUNCS).concat(SPECIAL_FORMS).filter((f) => f.length > 1)
        .find((f) => name.startsWith(f) && name.length > f.length);
      if (fn) throw new Error(`Write ${fn}(${k.v.slice(fn.length)}) instead of ${k.v}`);
      if (name.length === 1) throw new Error(`Unknown name "${k.v}". Variables other than x only exist inside int(...), sum(...) or prod(...)`);
      throw new Error(`Unknown name "${k.v}"`);
    }
    if (k.t === ",") throw new Error(`Unexpected ",". ${COMMA_HINT}`);
    throw new Error(`Unexpected "${show(k)}" at position ${k.pos + 1}`);
  }

  const tree = expr();
  if (p < toks.length) {
    const k = toks[p];
    if (k.t === ",") throw new Error(`Unexpected ",". ${COMMA_HINT}`);
    throw new Error(`Unexpected "${show(k)}" at position ${k.pos + 1}`);
  }
  return tree;
}

// Turn a tree into a closure (env) => number, where env holds the variables.
const CMP_FNS = {
  "<": (a, b) => a < b, "<=": (a, b) => a <= b, ">": (a, b) => a > b,
  ">=": (a, b) => a >= b, "==": (a, b) => a === b, "!=": (a, b) => a !== b,
};
function compileAST(n) {
  switch (n.type) {
    case "num": { const v = n.v; return () => v; }
    case "var": { const name = n.name; return (env) => env[name]; }
    case "const": { const v = MATH_CONSTS[n.name]; return () => v; }
    case "paren": return compileAST(n.a);
    case "neg": { const a = compileAST(n.a); return (env) => -a(env); }
    case "fact": { const a = compileAST(n.a); return (env) => factorial(a(env)); }
    case "bin": {
      const a = compileAST(n.a), b = compileAST(n.b);
      switch (n.op) {
        case "+": return (env) => a(env) + b(env);
        case "-": return (env) => a(env) - b(env);
        case "*": return (env) => a(env) * b(env);
        case "/": return (env) => a(env) / b(env);
        default: return (env) => Math.pow(a(env), b(env));
      }
    }
    case "and": { const a = compileAST(n.a), b = compileAST(n.b); return (env) => (a(env) && b(env) ? 1 : 0); }
    case "or": { const a = compileAST(n.a), b = compileAST(n.b); return (env) => (a(env) || b(env) ? 1 : 0); }
    case "cmp": {
      const args = n.args.map(compileAST), ops = n.ops.map((o) => CMP_FNS[o]);
      return (env) => {
        let a = args[0](env);
        for (let i = 0; i < ops.length; i++) {
          const b = args[i + 1](env);
          if (!ops[i](a, b)) return 0;
          a = b;
        }
        return 1;
      };
    }
    case "ufn": {
      const a = compileAST(n.arg), cell = n.cell, k = n.primes;
      return (env) => {
        const f = cell.f;
        const t = a(env);
        if (!k) return f(t);
        const h = (k === 1 ? 6e-6 : k === 2 ? 1e-4 : 1e-3) * Math.max(1, Math.abs(t));
        if (k === 1) return (f(t + h) - f(t - h)) / (2 * h);
        if (k === 2) return (f(t + h) - 2 * f(t) + f(t - h)) / (h * h);
        return (f(t + 2 * h) - 2 * f(t + h) + 2 * f(t - h) - f(t - 2 * h)) / (2 * h * h * h);
      };
    }
    case "call": {
      const f = MATH_FUNCS[n.name][0], args = n.args.map(compileAST);
      if (args.length === 1) { const a = args[0]; return (env) => f(a(env)); }
      return (env) => f(...args.map((g) => g(env)));
    }
    case "if": {
      const c = compileAST(n.c), a = compileAST(n.a), b = n.b ? compileAST(n.b) : () => NaN;
      return (env) => (c(env) ? a(env) : b(env));
    }
    case "d": {
      const g = compileAST(n.body), v = n.v;
      return (env) => {
        const v0 = env[v];
        const h = 6e-6 * Math.max(1, Math.abs(v0));
        env[v] = v0 + h; const fa = g(env);
        env[v] = v0 - h; const fb = g(env);
        env[v] = v0;
        return (fa - fb) / (2 * h);
      };
    }
    case "int": {
      const body = compileAST(n.body), a = compileAST(n.a), b = compileAST(n.b), v = n.v;
      return (env) => {
        const saved = env[v];
        const r = integrate((t) => { env[v] = t; return body(env); }, a(env), b(env));
        env[v] = saved;
        return r;
      };
    }
    default: { // sum, prod
      const body = compileAST(n.body), a = compileAST(n.a), b = compileAST(n.b), v = n.v;
      const isSum = n.type === "sum";
      return (env) => {
        const from = Math.ceil(a(env) - 1e-9), to = Math.floor(b(env) + 1e-9);
        if (!Number.isFinite(from) || !Number.isFinite(to) || to - from > MAX_SUM_TERMS) return NaN;
        const saved = env[v];
        let r = isSum ? 0 : 1;
        for (let i = from; i <= to; i++) {
          env[v] = i;
          r = isSum ? r + body(env) : r * body(env);
        }
        env[v] = saved;
        return r;
      };
    }
  }
}

function compileEnv(src, vars) {
  return compileAST(parseAST(src, vars));
}

// ---------- LaTeX preview: shows how an expression was understood ----------

const LATEX_FUNCS = {
  sin: "\\sin", cos: "\\cos", tan: "\\tan", cot: "\\cot", sec: "\\sec", csc: "\\csc",
  asin: "\\arcsin", acos: "\\arccos", atan: "\\arctan", arcsin: "\\arcsin", arccos: "\\arccos", arctan: "\\arctan",
  sinh: "\\sinh", cosh: "\\cosh", tanh: "\\tanh", exp: "\\exp", ln: "\\ln", log: "\\ln",
  log10: "\\log_{10}", log2: "\\log_{2}", min: "\\min", max: "\\max", gamma: "\\Gamma", u: "u",
};
// ---------- formulas laid out with Excalidraw elements (texts and lines) ----------
// A box is { w, a, d, items }: width, height above and below the baseline, and what to draw, with
// coordinates from the left end of the baseline (y grows downwards). Text items: { kind: "text", x, y
// (top), text, size, h }; line items: { kind: "line", pts, w (line width) }.
const TITLE_FUNCS = { asin: "arcsin", acos: "arccos", atan: "arctan", log: "ln", gamma: "\u0393", log10: "log\u2081\u2080", log2: "log\u2082" };
const MATH_CMP = { "<": "<", "<=": "\u2264", ">": ">", ">=": "\u2265", "==": "=", "!=": "\u2260" };
const MATH_BASELINE = 0.78; // the baseline sits at 78% of a text box, from its top

// does the segment a-b touch the box [x0, x1] x [y0, y1]? (Liang-Barsky clipping)
function segmentHitsBox(a, b, x0, y0, x1, y1) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) return false;
    }
  }
  return true;
}

function layoutMath(node, size, measure) {
  const bounds = (items) => {
    let top = 0, bot = 0;
    for (const it of items) {
      if (it.kind === "text") {
        top = Math.min(top, it.y);
        bot = Math.max(bot, it.y + it.h);
      } else {
        for (const [, y] of it.pts) {
          top = Math.min(top, y - it.w / 2);
          bot = Math.max(bot, y + it.w / 2);
        }
      }
    }
    return { a: -top, d: bot };
  };
  const pack = (w, items) => ({ w, ...bounds(items), items });
  const move = (b, dx, dy) => b.items.map((it) => it.kind === "text"
    ? { ...it, x: it.x + dx, y: it.y + dy }
    : { ...it, pts: it.pts.map(([x, y]) => [x + dx, y + dy]) });
  const T = (text, s) => {
    const m = measure(text, s);
    return pack(m.w, [{ kind: "text", x: 0, y: -m.h * MATH_BASELINE, text, size: s, h: m.h }]);
  };
  const row = (...bs) => {
    let x = 0;
    const items = [];
    for (const b of bs) {
      items.push(...move(b, x, 0));
      x += b.w;
    }
    return pack(x, items);
  };
  const space = (k, s) => ({ w: k * s, a: 0, d: 0, items: [] });
  // an operator with room around it (spaces are not put inside texts: Excalidraw may trim them)
  const op = (sym, s, k = 0.22) => row(space(k, s), T(sym, s), space(k, s));
  const axis = (s) => 0.3 * s; // fraction bars sit this high above the baseline
  const lw = (s) => 0.06 * s;
  const small = (s) => Math.max(0.6 * size, 0.85 * s); // inside fractions
  const script = (s) => Math.max(0.5 * size, 0.68 * s); // exponents and limits

  const frac = (num, den, s, bar = true) => {
    const pad = 0.12 * s, gap = 0.2 * s, ax = axis(s);
    const w = Math.max(num.w, den.w) + 2 * pad;
    const items = [...move(num, (w - num.w) / 2, -ax - gap - num.d), ...move(den, (w - den.w) / 2, -ax + gap + den.a)];
    if (bar) items.push({ kind: "line", pts: [[0, -ax], [w, -ax]], w: lw(s) });
    return pack(w, items);
  };
  const sup = (base, exp, s) => {
    const rise = Math.max(0.42 * s, base.a - 0.55 * exp.a);
    return pack(base.w + exp.w + 0.04 * s, [...base.items, ...move(exp, base.w + 0.04 * s, -rise)]);
  };
  // brackets: a character around one line, drawn with lines around something taller (a fraction)
  const delim = (ch, b, s) => {
    const t = T(ch, s);
    if (b.a + b.d <= 1.05 * (t.a + t.d)) return t;
    const top = -b.a - 0.05 * s, bot = b.d + 0.05 * s, H = bot - top, dw = 0.32 * s, mid = (top + bot) / 2;
    let pts;
    switch (ch) {
      case "(": case ")": {
        pts = [];
        for (let i = 0; i <= 10; i++) {
          const bulge = Math.sin((Math.PI * i) / 10);
          pts.push([ch === "(" ? dw * (0.9 - 0.75 * bulge) : dw * (0.1 + 0.75 * bulge), top + (H * i) / 10]);
        }
        break;
      }
      case "|": pts = [[dw / 2, top], [dw / 2, bot]]; break;
      case "\u230a": pts = [[dw * 0.3, top], [dw * 0.3, bot], [dw * 0.9, bot]]; break;
      case "\u230b": pts = [[dw * 0.7, top], [dw * 0.7, bot], [dw * 0.1, bot]]; break;
      case "\u2308": pts = [[dw * 0.9, top], [dw * 0.3, top], [dw * 0.3, bot]]; break;
      case "\u2309": pts = [[dw * 0.1, top], [dw * 0.7, top], [dw * 0.7, bot]]; break;
      default: // "{"
        pts = [[dw * 0.9, top], [dw * 0.55, top + 0.06 * H], [dw * 0.5, mid - 0.08 * H], [dw * 0.1, mid],
          [dw * 0.5, mid + 0.08 * H], [dw * 0.55, bot - 0.06 * H], [dw * 0.9, bot]];
    }
    return pack(dw, [{ kind: "line", pts, w: lw(s) }]);
  };
  const fenced = (b, s, l = "(", r = ")") => row(...[delim(l, b, s), space(0.04, s), b, space(0.04, s), r ? delim(r, b, s) : null].filter(Boolean));
  const root = (c, s, index) => {
    const top = -c.a - 0.18 * s, bot = c.d + 0.05 * s, H = bot - top;
    const x0 = index ? Math.max(0, index.w - 0.15 * s) : 0;
    const x1 = x0 + 0.62 * s, w = x1 + c.w + 0.12 * s;
    const items = [
      { kind: "line", pts: [[x0, bot - 0.4 * H], [x0 + 0.12 * s, bot - 0.47 * H], [x0 + 0.3 * s, bot], [x0 + 0.52 * s, top], [w, top]], w: lw(s) },
      ...move(c, x1, 0),
    ];
    if (index) items.push(...move(index, 0, bot - 0.5 * H - index.d));
    return pack(w, items);
  };
  const bigop = (sym, lo, hi, s, side) => {
    const op = T(sym, 1.5 * s);
    const dy = -axis(s) - (op.d - op.a) / 2; // centered on the fraction bar height
    if (side) { // integral: limits on the right
      const items = [...move(op, 0, dy), ...move(hi, op.w, dy - op.a + hi.a), ...move(lo, op.w, dy + op.d)];
      return pack(op.w + Math.max(hi.w, lo.w), items);
    }
    const w = Math.max(op.w, hi.w, lo.w);
    const items = [...move(op, (w - op.w) / 2, dy), ...move(hi, (w - hi.w) / 2, dy - op.a - 0.05 * s - hi.d),
      ...move(lo, (w - lo.w) / 2, dy + op.d + 0.05 * s + lo.a)];
    return pack(w, items);
  };
  const number = (v, s) => {
    const m = /^(-?[\d.]+)e([+-]\d+)$/.exec(String(v));
    return m ? row(T(`${m[1]}\u00b710`, s), sup(space(0, s), T(String(Number(m[2])), script(s)), s)) : T(String(v).replace("-", "\u2212"), s);
  };

  const L = (n, s) => {
    const wrap = (c, min) => (prec(c) < min ? fenced(L(c, s), s) : L(c, s));
    switch (n.type) {
      case "num": return number(n.v, s);
      case "var": return T(n.name, s);
      case "const": return T({ pi: "\u03c0", e: "e", tau: "\u03c4" }[n.name], s);
      case "paren": return L(n.a, s);
      case "neg": return row(T("\u2212", s), wrap(n.a, 5));
      case "fact": return row(wrap(n.a, 9), T("!", s));
      case "or": return row(wrap(n.a, 1), op("\u2228", s), wrap(n.b, 2));
      case "and": return row(wrap(n.a, 2), op("\u2227", s), wrap(n.b, 3));
      case "cmp": return row(...n.args.flatMap((a, i) => (i ? [op(MATH_CMP[n.ops[i - 1]], s), wrap(a, 4)] : [wrap(a, 4)])));
      case "bin": {
        if (n.op === "+") return row(wrap(n.a, 4), op("+", s), wrap(n.b, 4));
        if (n.op === "-") return row(wrap(n.a, 4), op("\u2212", s), wrap(n.b, 5));
        if (n.op === "/") return frac(L(n.a, small(s)), L(n.b, small(s)), s);
        if (n.op === "^") {
          const base = unparen(n.a);
          const fr = base.type === "bin" && base.op === "/";
          const b = fr || prec(base) < 9 ? fenced(L(base, s), s) : L(base, s);
          return sup(b, L(n.b, script(s)), s);
        }
        // product: the same rule as the preview for the dot
        const bt = prec(n.b) < 5 ? paren(toLatex(n.b)) : toLatex(n.b);
        const dot = !n.implicit || /^[\d.-]/.test(bt) || bt.startsWith("\\frac") || unparen(n.b).type === "neg";
        return row(wrap(n.a, 5), dot ? op("\u00b7", s, 0.12) : space(0.08, s), wrap(n.b, 5));
      }
      case "ufn": return row(T(n.name + "\u2032".repeat(n.primes), s), fenced(L(n.arg, s), s));
      case "call": {
        const arg = (i) => L(n.args[i], s);
        switch (n.name) {
          case "sqrt": return root(arg(0), s);
          case "cbrt": return root(arg(0), s, T("3", script(s)));
          case "abs": return fenced(arg(0), s, "|", "|");
          case "floor": return fenced(arg(0), s, "\u230a", "\u230b");
          case "ceil": return fenced(arg(0), s, "\u2308", "\u2309");
          case "fact": return row(wrap(n.args[0], 9), T("!", s));
          case "binom": return fenced(frac(L(n.args[0], small(s)), L(n.args[1], small(s)), s, false), s);
          case "mod": return row(wrap(n.args[0], 5), op("mod", s), wrap(n.args[1], 5));
          case "exp": return sup(T("e", s), L(n.args[0], script(s)), s);
          default: {
            const args = [];
            n.args.forEach((a, i) => args.push(...(i ? [T(",", s), space(0.2, s)] : []), L(a, s)));
            return row(T(TITLE_FUNCS[n.name] || n.name, s), space(0.06, s), fenced(row(...args), s));
          }
        }
      }
      case "if": {
        const rows = [[L(n.a, s), L(n.c, s)]];
        if (n.b) rows.push([L(n.b, s), T("otherwise", s)]);
        const c1 = Math.max(...rows.map((r) => r[0].w)), gap = 0.25 * s;
        const items = [];
        let y = 0, w = 0;
        rows.forEach(([v, c], i) => {
          if (i) y += rows[i - 1][0].d + gap + Math.max(v.a, c.a);
          items.push(...move(v, 0, y), ...move(c, c1 + 1.2 * s, y));
          w = Math.max(w, c1 + 1.2 * s + c.w);
        });
        const g = pack(w, items);
        const shift = -axis(s) - (g.d - g.a) / 2;
        const cases = pack(w, move(g, 0, shift));
        return row(delim("{", { a: Math.max(cases.a, 1.2 * s), d: Math.max(cases.d, 0.6 * s) }, s), space(0.15, s), cases);
      }
      case "d": {
        const sm = small(s);
        return row(frac(T("d", sm), T(`d${n.v}`, sm), s), fenced(L(n.body, s), s));
      }
      case "int":
        return row(bigop("\u222b", L(n.a, script(s)), L(n.b, script(s)), s, true), space(0.1, s), wrap(n.body, 5), space(0.15, s), T(`d${n.v}`, s));
      default: { // sum, prod
        const sc = script(s);
        const lo = row(T(n.v, sc), T("=", sc), L(n.a, sc));
        return row(bigop(n.type === "sum" ? "\u03a3" : "\u03a0", lo, L(n.b, sc), s, false), space(0.1, s), wrap(n.body, 5));
      }
    }
  };
  return { layout: (n) => L(n, size), row, T, op };
}

// The title of a plot laid out as math: "f(x) = ..." / "y = ..." / "z = ...".
function layoutTitle(fn, size, measure) {
  const { layout, row, T, op } = layoutMath(null, size, measure);
  const lhs = fn.name ? `${fn.name}(${fn.v})` : fn.is3d ? "z" : "y";
  return row(T(lhs, size), op("=", size, 0.3), layout(fn.ast));
}

const LATEX_CMP = { "<": "<", "<=": "\\le", ">": ">", ">=": "\\ge", "==": "=", "!=": "\\ne" };
// binding strength, used to decide where parentheses are needed
function prec(n) {
  switch (n.type) {
    case "paren": return prec(n.a);
    case "or": return 1;
    case "and": return 2;
    case "cmp": return 3;
    case "bin": return n.op === "+" || n.op === "-" ? 4 : n.op === "^" ? 7 : n.op === "/" ? 9 : 5;
    case "neg": return 6;
    case "fact": return 8;
    case "sum": case "prod": case "int": case "d": return 5;
    default: return 9;
  }
}
const paren = (s) => `\\left(${s}\\right)`;
const unparen = (n) => (n.type === "paren" ? unparen(n.a) : n);
function latexNumber(v) {
  const s = String(v);
  const m = /^(-?[\d.]+)e([+-]\d+)$/.exec(s);
  return m ? `${m[1]}\\cdot 10^{${Number(m[2])}}` : s;
}

function toLatex(n) {
  const L = toLatex;
  const wrap = (c, min) => (prec(c) < min ? paren(L(c)) : L(c));
  switch (n.type) {
    case "num": return latexNumber(n.v);
    case "var": return n.name;
    case "const": return { pi: "\\pi", e: "e", tau: "\\tau" }[n.name];
    case "paren": return L(n.a);
    case "neg": return `-${wrap(n.a, 5)}`;
    case "fact": return `${wrap(n.a, 9)}!`;
    case "or": return `${wrap(n.a, 1)} \\lor ${wrap(n.b, 2)}`;
    case "and": return `${wrap(n.a, 2)} \\land ${wrap(n.b, 3)}`;
    case "cmp": return n.args.map((a, i) => (i ? `${LATEX_CMP[n.ops[i - 1]]} ` : "") + wrap(a, 4)).join(" ");
    case "bin": {
      if (n.op === "+") return `${wrap(n.a, 4)} + ${wrap(n.b, 4)}`;
      if (n.op === "-") return `${wrap(n.a, 4)} - ${wrap(n.b, 5)}`;
      if (n.op === "/") return `\\frac{${L(n.a)}}{${L(n.b)}}`;
      if (n.op === "^") {
        const base = unparen(n.a);
        const frac = base.type === "bin" && base.op === "/";
        return `{${frac || prec(base) < 9 ? paren(L(base)) : L(base)}}^{${L(n.b)}}`;
      }
      // product: written side by side when implicit (2x), with a dot otherwise or before a number
      const b = wrap(n.b, 5);
      // "2 1/2" would read as two and a half: keep the dot before a fraction too
      const dot = !n.implicit || /^[\d.-]/.test(b) || b.startsWith("\\frac") || unparen(n.b).type === "neg";
      return `${wrap(n.a, 5)}${dot ? " \\cdot " : " "}${b}`;
    }
    case "ufn": {
      const nm = n.name.length === 1 ? n.name : `\\operatorname{${n.name}}`;
      return `${nm}${"'".repeat(n.primes)}${paren(L(n.arg))}`;
    }
    case "call": {
      const a = n.args.map(L);
      switch (n.name) {
        case "sqrt": return `\\sqrt{${a[0]}}`;
        case "cbrt": return `\\sqrt[3]{${a[0]}}`;
        case "abs": return `\\left|${a[0]}\\right|`;
        case "floor": return `\\left\\lfloor ${a[0]}\\right\\rfloor`;
        case "ceil": return `\\left\\lceil ${a[0]}\\right\\rceil`;
        case "fact": return `${wrap(n.args[0], 9)}!`;
        case "binom": return `\\binom{${a[0]}}{${a[1]}}`;
        case "mod": return `${wrap(n.args[0], 5)} \\bmod ${wrap(n.args[1], 5)}`;
        case "exp": return `e^{${a[0]}}`;
        default: {
          const name = LATEX_FUNCS[n.name] || `\\operatorname{${n.name}}`;
          return `${name}${paren(a.join(", "))}`;
        }
      }
    }
    case "if": {
      const other = n.b ? ` \\\\ ${L(n.b)} & \\text{otherwise}` : "";
      return `\\begin{cases} ${L(n.a)} & ${L(n.c)}${other} \\end{cases}`;
    }
    case "d": return `\\frac{d}{d${n.v}}${paren(L(n.body))}`;
    case "int": return `\\int_{${L(n.a)}}^{${L(n.b)}} ${wrap(n.body, 5)} \\, d${n.v}`;
    default: { // sum, prod
      const op = n.type === "sum" ? "\\sum" : "\\prod";
      return `${op}_{${n.v}=${L(n.a)}}^{${L(n.b)}} ${wrap(n.body, 5)}`;
    }
  }
}

// Compile an expression in x into (x) => number (allowX = false: constants only).
function compileExpression(src, allowX = true) {
  const g = compileEnv(src, allowX ? ["x"] : []);
  return (x) => g({ x });
}

// Split at a separator that is not inside brackets.
function splitTopLevel(s, seps) {
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    if ("([".includes(s[i])) depth++;
    else if (")]".includes(s[i])) depth--;
    else if (seps.includes(s[i]) && depth === 0) { parts.push(s.slice(start, i)); start = i + 1; }
  }
  parts.push(s.slice(start));
  return parts;
}

// "sin(x); d(sin(x))" -> several functions drawn on the same axes
// "f(x) = x^2; g(x) = f(x-1); f'(x)" -> one item per curve. A definition "name(var) = ..."
// gives the curve a name the others can use; "y = ..." is just a curve.
const DEF_RE = /^([A-Za-z_][A-Za-z0-9_]*)\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)\s*=(?!=)\s*([\s\S]*)$/;
function splitFunctions(src) {
  return splitTopLevel(String(src), [";"])
    .map((q) => q.trim())
    .filter(Boolean)
    .map((q) => {
      const m = DEF_RE.exec(q);
      if (m) return { name: m[1].toLowerCase(), label: m[1], v: m[2].toLowerCase(), body: m[3].trim(), title: `${m[1]}(${m[2]}) = ${m[3].trim()}` };
      const body = q.replace(/^[yz]\s*=(?!=)\s*/i, "").trim(); // "y = ..." / "z = ..." typed out of habit
      return { name: null, label: null, v: "x", body, title: `y = ${body}` };
    });
}

const RESERVED = new Set(["x", "and", "or"].concat(SPECIAL_FORMS, Object.keys(MATH_CONSTS)));

// Parse all the curves; definitions can be used by every curve, before or after them.
function parseItems(src) {
  const items = splitFunctions(src);
  const funcs = new Map();
  items.forEach((it, i) => {
    const where = items.length > 1 ? `Function ${i + 1}: ` : "";
    if (!it.name) return;
    if (RESERVED.has(it.name)) throw new Error(`${where}"${it.label}" is a reserved name, use another one (f, g, h...)`);
    if (funcs.has(it.name)) throw new Error(`${where}${it.label} is defined twice`);
    if (it.v !== "x" && (RESERVED.has(it.v) || it.v === it.name)) throw new Error(`${where}"${it.v}" can't be the variable of ${it.label}`);
    funcs.set(it.name, { f: null });
  });
  items.forEach((it, i) => {
    try {
      if (!it.body) throw new Error("Write something after the =");
      // a curve without a name may also use y: then it is a surface z = f(x, y)
      it.ast = parseAST(it.body, it.name ? [it.v] : ["x", "y"], funcs);
      it.is3d = !it.name && usesVar(it.ast, "y");
      if (it.is3d) it.title = `z = ${it.body}`;
    } catch (err) {
      throw new Error(items.length > 1 ? `Function ${i + 1}: ${err.message}` : err.message);
    }
  });
  const surfaces = items.filter((it) => it.is3d);
  if (surfaces.length && items.some((it) => !it.is3d && !it.name)) {
    throw new Error("A 3D plot (a function of x and y) is drawn alone. Other functions can only be named helpers, like f(t) = t^2");
  }
  if (surfaces.length > 1) throw new Error("Only one 3D function (of x and y) at a time");
  // f(x) = g(x); g(x) = f(x) would never end
  const uses = (n, out = new Set()) => {
    if (n && typeof n === "object") {
      if (n.type === "ufn") out.add(n.name);
      for (const [k, c] of Object.entries(n)) if (k !== "cell") Array.isArray(c) ? c.forEach((x) => uses(x, out)) : uses(c, out);
    }
    return out;
  };
  const deps = new Map(items.filter((it) => it.name).map((it) => [it.name, uses(it.ast)]));
  const visit = (name, path) => {
    if (path.includes(name)) throw new Error(`${path.concat(name).join(" \u2192 ")}: a function can't use itself`);
    for (const d of deps.get(name) || []) visit(d, path.concat(name));
  };
  for (const name of deps.keys()) visit(name, []);
  return { items, funcs };
}

// true when the tree uses the variable (not counting int/sum/prod that use the same letter inside)
function usesVar(n, name) {
  if (!n || typeof n !== "object") return false;
  if (Array.isArray(n)) return n.some((c) => usesVar(c, name));
  if (n.type === "var") return n.name === name;
  if ((n.type === "int" || n.type === "sum" || n.type === "prod") && n.v === name) return usesVar(n.a, name) || usesVar(n.b, name);
  if (n.type === "d" && n.v === name) return true;
  return Object.entries(n).some(([k, c]) => k !== "cell" && typeof c === "object" && usesVar(c, name));
}

function parseFunctions(src) {
  const { items, funcs } = parseItems(src);
  if (!items.length) throw new Error("Write a function, for example sin(x)");
  for (const it of items) {
    const g = compileAST(it.ast), v = it.v;
    it.f = it.is3d ? (x, y) => g({ x, y }) : (t) => g({ [v]: t });
    if (it.name) funcs.get(it.name).f = it.f;
  }
  // 3D: only the surface is drawn, the named functions are its helpers
  const shown = items.some((it) => it.is3d) ? items.filter((it) => it.is3d) : items;
  return shown.map((it) => ({ src: it.body, title: it.title, name: it.name, v: it.v, ast: it.ast, f: it.f, is3d: !!it.is3d }));
}

// "x = (-2, 2), y = (0, 1)" -> both ranges; just "(-2, 2)" -> the same range for x and y
function splitXYRange(src) {
  const s = String(src);
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if ("([".includes(s[i])) depth++;
    else if (")]".includes(s[i])) depth--;
    else if (depth === 0 && /[yY]/.test(s[i]) && (i === 0 || /[\s,;]/.test(s[i - 1]))) {
      const m = /^[yY]\s*(=|∈|in\b)\s*/.exec(s.slice(i));
      if (m) return [s.slice(0, i).trim().replace(/[,;]\s*$/, ""), s.slice(i + m[0].length)];
    }
  }
  return [s, null];
}

function parseRange3d(src) {
  const [xs, ys] = splitXYRange(src);
  if (!xs.trim()) throw new Error("Write the x range first, for example x = (-2, 2), y = (-1, 1)");
  const rx = parseRange(xs);
  const ry = ys === null ? rx : parseRange(ys);
  return { x: rx, y: ry };
}

// "x = (0, 2pi)", "(0, 2pi)", "[0; 2pi]", "0, 2pi" -> { x0, x1, labels }
function rangeParts(src) {
  let s = String(src).trim().replace(/^x\s*(=|∈|in\b)\s*/i, "").trim();
  if (/^[([]/.test(s)) {
    let depth = 0, close = -1;
    for (let i = 0; i < s.length; i++) {
      if ("([".includes(s[i])) depth++;
      else if (")]".includes(s[i]) && --depth === 0) { close = i; break; }
    }
    if (close === s.length - 1) s = s.slice(1, -1);
  }
  const parts = splitTopLevel(s, [",", ";"]);
  if (parts.length !== 2 || parts.some((q) => !q.trim())) {
    throw new Error(`Write the range as (x0, x1), for example (0, 2pi). ${COMMA_HINT}`);
  }
  return parts;
}

function parseRange(src) {
  const parts = rangeParts(src);
  const vals = parts.map((q) => {
    let v;
    try {
      v = compileExpression(q, false)(0);
    } catch (err) {
      throw new Error(`Range: ${err.message}`);
    }
    if (!Number.isFinite(v)) throw new Error(`Range: "${q.trim()}" is not a number`);
    return v;
  });
  let labels = parts.map((q) => q.trim());
  if (vals[0] === vals[1]) throw new Error("x0 and x1 must be different");
  if (vals[0] > vals[1]) { vals.reverse(); labels = labels.reverse(); }
  return { x0: vals[0], x1: vals[1], labels };
}

// How the dialog input is understood, as LaTeX lines, for the live preview.
// Empty fields give no line and no error.
function previewLatex(fnSrc, rangeSrc) {
  const out = { lines: [], range: null, error: null };
  try {
    const { items } = parseItems(fnSrc);
    for (const it of items) {
      const nm = it.name ? (it.name.length === 1 ? it.name : `\\operatorname{${it.name}}`) : null;
      out.lines.push(`${nm ? `${nm}\\left(${it.v}\\right)` : it.is3d ? "z" : "y"} = ${toLatex(it.ast)}`);
    }
    if (items.some((it) => it.is3d) && String(rangeSrc).trim()) {
      parseRange3d(rangeSrc);
      const [xs, ys] = splitXYRange(rangeSrc);
      const tex = (r) => rangeParts(r).map((q) => toLatex(parseAST(q, [])));
      const [a, b] = tex(xs), [c, d] = ys === null ? [a, b] : tex(ys);
      out.range = `x \\in \\left[${a},\\ ${b}\\right],\\ y \\in \\left[${c},\\ ${d}\\right]`;
      return out;
    }
    if (String(rangeSrc).trim()) {
      parseRange(rangeSrc); // same checks as when drawing
      const [a, b] = rangeParts(rangeSrc).map((q) => toLatex(parseAST(q, [])));
      out.range = `x \\in \\left[${a},\\ ${b}\\right]`;
    }
  } catch (err) {
    out.error = err.message;
  }
  return out;
}

// Auto-closing brackets for the dialog fields. Returns the edited { value, start, end },
// or null to let the key do its normal thing.
const BRACKET_PAIRS = { "(": ")", "[": "]" };
function bracketEdit(value, start, end, key) {
  if (BRACKET_PAIRS[key]) {
    const sel = value.slice(start, end);
    const after = value[end];
    // only auto-close before nothing, a space, a comma or a closing bracket (like code editors)
    if (!sel && after !== undefined && !" ,;)]".includes(after)) return null;
    return { value: value.slice(0, start) + key + sel + BRACKET_PAIRS[key] + value.slice(end), start: start + 1, end: start + 1 + sel.length };
  }
  if ((key === ")" || key === "]") && start === end && value[start] === key) return { value, start: start + 1, end: start + 1 };
  if (key === "Backspace" && start === end && start > 0 && BRACKET_PAIRS[value[start - 1]] && value[start] === BRACKET_PAIRS[value[start - 1]]) {
    return { value: value.slice(0, start - 1) + value.slice(start + 1), start: start - 1, end: start - 1 };
  }
  return null;
}

// Legend shown by the (i) button. ex: what is shown (always valid), ins: what a click inserts
// ("|" = where the cursor goes).
const LEGEND = [
  ["Basics", [
    { ex: "x^2 + 2x - 1", ins: "^", desc: "+ - * / and ^ for powers (** works too). The * can be left out: 2x, 2sin(x)" },
    { ex: "-x^2", ins: null, desc: "means -(x^2)" },
    { ex: "1/(2x)", ins: null, desc: "1/2x means (1/2)·x: use parentheses for 1/(2x)" },
    { ex: "2pi + e", ins: "pi", desc: "constants π and e" },
    { ex: "sin(x); cos(x)", ins: "; ", desc: "several curves on the same axes" },
  ]],
  ["Functions", [
    { ex: "sin(x)", ins: "sin(|)", desc: "also cos, tan, cot, sec, csc (radians)" },
    { ex: "asin(x)", ins: "asin(|)", desc: "also acos, atan (or arcsin, arccos, arctan)" },
    { ex: "sinh(x)", ins: "sinh(|)", desc: "also cosh, tanh" },
    { ex: "exp(x)", ins: "exp(|)", desc: "e^x" },
    { ex: "ln(x)", ins: "ln(|)", desc: "natural log, log(x) is the same. Also log10, log2" },
    { ex: "sqrt(x)", ins: "sqrt(|)", desc: "square root, cbrt for the cube root" },
    { ex: "abs(x)", ins: "abs(|)", desc: "absolute value. Also sign / sgn" },
    { ex: "floor(x)", ins: "floor(|)", desc: "also ceil, round" },
    { ex: "max(x, 0)", ins: "max(|, )", desc: "also min, with any number of values" },
    { ex: "x!", ins: "!", desc: "factorial, also fact(x). gamma(x) for the gamma function" },
    { ex: "binom(5, x)", ins: "binom(|, )", desc: "binomial coefficient" },
  ]],
  ["Probability", [
    { ex: "normpdf(x)", ins: "normpdf(|)", desc: "normal density. normpdf(x, mean, sd) for other normals" },
    { ex: "normcdf(x)", ins: "normcdf(|)", desc: "normal cumulative distribution" },
    { ex: "erf(x)", ins: "erf(|)", desc: "error function, also erfc" },
  ]],
  ["Signals", [
    { ex: "rect(x)", ins: "rect(|)", desc: "rectangular pulse of width 1. rect(x/T) for width T" },
    { ex: "tri(x)", ins: "tri(|)", desc: "triangular pulse" },
    { ex: "sinc(x)", ins: "sinc(|)", desc: "sin(πx)/(πx)" },
    { ex: "u(x)", ins: "u(|)", desc: "unit step (also step, heaviside)" },
    { ex: "ramp(x)", ins: "ramp(|)", desc: "x for x > 0, 0 otherwise" },
    { ex: "square(x)", ins: "square(|)", desc: "square wave, period 1. Also sawtooth" },
    { ex: "mod(x, 2)", ins: "mod(|, )", desc: "remainder, to make anything periodic. Also frac" },
  ]],
  ["Calculus and more", [
    { ex: "int(e^(-t^2), 0, x)", ins: "int(|, 0, x)", desc: "integral from 0 to x, the variable inside is t" },
    { ex: "d(x^3)", ins: "d(|)", desc: "derivative. d(d(...)) for the second one" },
    { ex: "sum(x^k/k!, k, 0, 5)", ins: "sum(|, k, 0, 10)", desc: "sum for k from 0 to 5. Also prod" },
    { ex: "if(x < 0, -x, x^2)", ins: "if(|, , )", desc: "piecewise: if condition, value, otherwise" },
    { ex: "(0 < x < 1) * x", ins: " < ", desc: "conditions: < <= > >= == !=, and, or. They give 1 or 0" },
  ]],
  ["3D", [
    { ex: "sin(x) * cos(y)", ins: "y", desc: "a function of x and y is drawn as a 3D surface" },
    { ex: "z = x^2 - y^2", ins: "z = |", desc: "range: (-2, 2) for both, or x = (-2, 2), y = (0, 1)" },
    { ex: "f(t) = t^2; f(x) + f(y)", ins: "f(t) = |; f(x) + f(y)", desc: "named helpers can be used, only the surface is drawn" },
  ]],
  ["Several functions", [
    { ex: "f(x) = x^3 - 3x; g(x) = f(x - 1)", ins: "f(x) = |; g(x) = f(x)", desc: "name a function, then use it in the others (any order)" },
    { ex: "f(x) = sin(x); f'(x); f''(x)", ins: "f'(|)", desc: "f' and f'' are the derivatives of a named function" },
    { ex: "x^2; x + 2", ins: "; ", desc: "where the curves cross, a dot shows the point (x, y)" },
  ]],
];

// Sample one or more functions on [x0, x1] and lay them out in a width x height box
// (y grows downwards), all on the same axes. Each curve is split into segments
// (breaks where the function is undefined, off-range or jumps).
function buildPlot(fs, x0, x1, { width, height, samples }) {
  if (!Array.isArray(fs)) fs = [fs];
  const n = Math.max(2, Math.round(samples));
  const xs = [];
  for (let i = 0; i < n; i++) xs.push(x0 + ((x1 - x0) * i) / (n - 1));
  const yss = fs.map((f) => xs.map((x) => {
    try { return f(x); } catch (_) { return NaN; }
  }));
  const finite = [].concat(...yss).filter(Number.isFinite).sort((a, b) => a - b);
  if (!finite.length) throw new Error("The function is not defined anywhere in this range");
  const q = (r) => finite[Math.round(r * (finite.length - 1))];
  let lo = finite[0], hi = finite[finite.length - 1];
  const qlo = q(0.02), qhi = q(0.98);
  // a few huge values (asymptotes, e.g. tan or 1/x): cut them off
  if (qhi > qlo && hi - lo > 3 * (qhi - qlo)) { lo = qlo; hi = qhi; }
  if (hi - lo < 1e-9 * Math.max(1, Math.abs(hi))) {
    // constant function: draw it against the x axis (y = 0), so its height is readable
    if (Math.abs(hi) < 1e-12) { lo = -1; hi = 1; }
    else { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  }
  const pad = (hi - lo) * 0.05;
  const ymin = lo - pad, ymax = hi + pad;

  const sx = (x) => ((x - x0) / (x1 - x0)) * width;
  const sy = (y) => ((ymax - y) / (ymax - ymin)) * height;
  const curves = yss.map((ys, ci) => {
    const segments = [];
    let cur = [];
    for (let i = 0; i < n; i++) {
      const y = ys[i];
      if (!Number.isFinite(y) || y < ymin || y > ymax) {
        if (cur.length > 1) segments.push(cur);
        cur = [];
        continue;
      }
      const pt = [sx(xs[i]), sy(y)];
      if (cur.length && Math.abs(pt[1] - cur[cur.length - 1][1]) > height * 0.8) {
        // big jump: a step (rect, u...) keeps its vertical edge, an asymptote (tan, 1/x) breaks
        // the line. At a step the value halfway is between the two, at an asymptote it is not.
        const ya = ys[i - 1], yb = y;
        let ym;
        try { ym = fs[ci]((xs[i - 1] + xs[i]) / 2); } catch (_) { ym = NaN; }
        const isStep = Number.isFinite(ym) && ym >= Math.min(ya, yb) - 1e-12 && ym <= Math.max(ya, yb) + 1e-12;
        if (!isStep) {
          if (cur.length > 1) segments.push(cur);
          cur = [];
        }
      }
      cur.push(pt);
    }
    if (cur.length > 1) segments.push(cur);
    return { segments };
  });

  const xAxisAtZero = ymin <= 0 && 0 <= ymax;
  const yAxisAtZero = x0 <= 0 && 0 <= x1;
  const crossings = fs.length > 1
    ? findCrossings(fs, xs, yss, ymin, ymax).map((c) => Object.assign(c, { px: sx(c.x), py: sy(c.y) }))
    : [];
  return {
    curves,
    crossings,
    segments: curves[0].segments,
    ylo: lo,
    yhi: hi,
    xAxisY: xAxisAtZero ? sy(0) : height,
    yAxisX: yAxisAtZero ? sx(0) : 0,
    xAxisAtZero,
    yAxisAtZero,
    sy,
  };
}

// ---------- 3D surface z = f(x, y) ----------

// The fill that hides what is behind: the drawing background, or white if that is see-through
// (in dark mode Excalidraw shows white as the dark background, so white works for both themes).
function opaqueBackground(c) {
  const v = String(c || "").trim().toLowerCase();
  if (!v || v === "transparent" || /^#[0-9a-f]{8}$/.test(v) && !v.endsWith("ff") || /^#[0-9a-f]{4}$/.test(v) && !v.endsWith("f")) return "#ffffff";
  if (/^(rgba|hsla)\(/.test(v) && !/,\s*1(\.0*)?\s*\)$/.test(v)) return "#ffffff";
  return c;
}

// Projection of the box [-1,1] x [-1,1] x [-zAspect, zAspect]: turn around z by az, tilt by el.
// Returns screen [x, y] (y down) and the depth (bigger = nearer to the viewer).
function project3d(X, Y, Z, az, el) {
  const p1 = X * Math.cos(az) - Y * Math.sin(az);
  const p2 = X * Math.sin(az) + Y * Math.cos(az); // bigger = farther back
  return { sx: p1, sy: -(Z * Math.cos(el) + p2 * Math.sin(el)), depth: -p2 * Math.cos(el) + Z * Math.sin(el) };
}

// Grid of quads, farthest first (drawn in this order, nearer quads hide the ones behind).
function buildSurface(f, x0, x1, y0, y1, { size, n, azDeg, elDeg, zAspect }) {
  n = Math.max(2, Math.round(n));
  const az = (azDeg * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
  const zs = [];
  for (let i = 0; i <= n; i++) {
    zs.push([]);
    for (let j = 0; j <= n; j++) {
      let z;
      try { z = f(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * j) / n); } catch (_) { z = NaN; }
      zs[i].push(Number.isFinite(z) ? z : NaN);
    }
  }
  const finite = [].concat(...zs).filter(Number.isFinite).sort((a, b) => a - b);
  if (!finite.length) throw new Error("The function is not defined anywhere in this range");
  const q = (r) => finite[Math.round(r * (finite.length - 1))];
  let lo = finite[0], hi = finite[finite.length - 1];
  const qlo = q(0.02), qhi = q(0.98);
  if (qhi > qlo && hi - lo > 3 * (qhi - qlo)) { lo = qlo; hi = qhi; } // spikes: cut them off
  if (hi - lo < 1e-9 * Math.max(1, Math.abs(hi))) { lo -= 1; hi += 1; } // flat: a level plane
  const Zof = (z) => zAspect * (2 * (Math.min(hi, Math.max(lo, z)) - lo) / (hi - lo) - 1);
  const P = (X, Y, Z) => project3d(X, Y, Z, az, el);

  // scale and place so the box fits size x ... with its top-left corner at 0, 0
  const box = [];
  for (const X of [-1, 1]) for (const Y of [-1, 1]) for (const Z of [-zAspect, zAspect]) box.push(P(X, Y, Z));
  const minX = Math.min(...box.map((p) => p.sx)), maxX = Math.max(...box.map((p) => p.sx));
  const minY = Math.min(...box.map((p) => p.sy)), maxY = Math.max(...box.map((p) => p.sy));
  const k = size / (maxX - minX);
  const to = (p) => [(p.sx - minX) * k, (p.sy - minY) * k];

  const grid = zs.map((row, i) => row.map((z, j) => (Number.isFinite(z) ? P((2 * i) / n - 1, (2 * j) / n - 1, Zof(z)) : null)));
  const quads = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const c = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]];
      if (c.some((p) => !p)) continue; // a hole where the function is not defined
      quads.push({ pts: c.map(to), depth: c.reduce((s, p) => s + p.depth, 0) / 4 });
    }
  }
  quads.sort((a, b) => a.depth - b.depth);

  // axes along the back edges of the box: from the farthest bottom corner
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([X, Y]) => ({ X, Y, p: P(X, Y, -zAspect) }));
  const back = corners.reduce((a, b) => (b.p.depth < a.p.depth ? b : a));
  const axis = (X, Y, Z) => to(P(X, Y, Z));
  const axes = {
    origin: to(back.p),
    x: { from: axis(back.X, back.Y, -zAspect), to: axis(-back.X, back.Y, -zAspect), labels: back.X < 0 ? [x0, x1] : [x1, x0] },
    y: { from: axis(back.X, back.Y, -zAspect), to: axis(back.X, -back.Y, -zAspect), labels: back.Y < 0 ? [y0, y1] : [y1, y0] },
    z: { from: axis(back.X, back.Y, -zAspect), to: axis(back.X, back.Y, zAspect), labels: [lo, hi] },
  };
  return { quads, axes, zlo: lo, zhi: hi, width: size, height: (maxY - minY) * k };
}

// Where curves i and j cross: a sign change of fi - fj between two samples, refined by bisection.
// Jumps (tan, 1/x) also change sign: they are dropped because there fi and fj stay apart.
function findCrossings(fs, xs, yss, ymin, ymax) {
  const out = [];
  const eps = 1e-7 * (ymax - ymin);
  const val = (f, x) => { try { return f(x); } catch (_) { return NaN; } };
  for (let i = 0; i < fs.length; i++) {
    for (let j = i + 1; j < fs.length; j++) {
      const d = xs.map((_, k) => yss[i][k] - yss[j][k]);
      const ok = d.filter(Number.isFinite);
      if (ok.length && ok.filter((v) => Math.abs(v) <= eps).length > ok.length / 2) continue; // the same curve
      const g = (x) => val(fs[i], x) - val(fs[j], x);
      let lastX = -Infinity;
      const add = (x) => {
        const y = val(fs[i], x);
        if (!Number.isFinite(y) || y < ymin || y > ymax || Math.abs(g(x)) > Math.max(eps, 1e-9)) return;
        if (x - lastX < (xs[xs.length - 1] - xs[0]) * 1e-6) return;
        lastX = x;
        out.push({ x, y, i, j });
      };
      for (let k = 0; k < xs.length - 1; k++) {
        const a = d[k], b = d[k + 1];
        if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
        if (a === 0) { add(xs[k]); continue; }
        if (b === 0 || a > 0 === b > 0) continue;
        let lo = xs[k], hi = xs[k + 1], glo = a;
        for (let it = 0; it < 60; it++) {
          const mid = (lo + hi) / 2, gm = g(mid);
          if (!Number.isFinite(gm)) break;
          if (gm === 0) { lo = hi = mid; break; }
          if (gm > 0 === glo > 0) { lo = mid; glo = gm; } else hi = mid;
        }
        add((lo + hi) / 2);
      }
      if (d.length && d[d.length - 1] === 0) add(xs[xs.length - 1]);
    }
  }
  return out.sort((p, q) => p.x - q.x);
}

function formatNumber(v) {
  if (Math.abs(v) < 1e-12) return "0";
  const r = Number(v.toPrecision(3));
  return Math.abs(r) >= 1e5 || Math.abs(r) < 1e-3 ? r.toExponential(1) : String(r);
}

class ExcalidrawQoL extends Plugin {
  async onload() {
    this.down = null;
    this.lastTap = null;
    this.lpTimer = null;
    this.lpAt = 0;
    this.menu = null;
    this.opts = null;        // options mode, while the pen is held after a long press
    this.swallow = null;     // pointer whose events are kept from the drawing until it lifts
    this.holdTimer = null;
    this.tt = null;          // two finger tap in progress
    this.gridChecked = new WeakMap(); // view -> path of the drawing already checked by auto grid
    this.brush = null;       // the brush slider, while it is shown
    this.brushInit = new WeakSet(); // views where the slider already set its default
    await this.loadSettings();
    // last brush, size and opacity, in the plugin's data.json (settings.json is only for settings)
    try {
      this.pluginData = (await this.loadData()) || {};
    } catch (_) {
      this.pluginData = {};
    }

    const passive = { capture: true, passive: true };
    const active = { capture: true, passive: false };
    this.registerDomEvent(window, "pointerdown", (e) => this.onDown(e), active);
    this.registerDomEvent(window, "pointermove", (e) => this.onMove(e), passive);
    this.registerDomEvent(window, "pointerup", (e) => this.onUp(e), passive);
    this.registerDomEvent(window, "pointercancel", (e) => this.onCancel(e), passive);
    this.registerDomEvent(window, "contextmenu", (e) => this.onContextMenu(e), active);
    this.registerDomEvent(window, "keydown", (e) => {
      if (e.key !== "Escape") return;
      this.closeMenu();
      this.disarmShape();
    }, passive);
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => {
      this.closeMenu();
      this.endOptions();
      this.disarmShape();
      this.checkAutoGrid();
    }));
    this.registerEvent(this.app.workspace.on("file-open", () => this.checkAutoGrid()));
    this.registerEvent(this.app.workspace.on("layout-change", () => this.checkAutoGrid()));
    this.app.workspace.onLayoutReady(() => this.checkAutoGrid());
    // the brush slider follows the active tool and the size of the drawing
    this.registerInterval(window.setInterval(() => {
      try { this.syncBrush(); } catch (_) {}
    }, 200));
    this.addCommand({
      id: "insert-function-plot",
      name: "Insert function plot",
      checkCallback: (checking) => {
        const view = this.activeExcalidrawView();
        if (!view) return false;
        if (!checking) new FunctionPlotModal(this.app, this, view).open();
        return true;
      },
    });
    this.addCommand({
      id: "reload-settings",
      name: "Reload settings.json",
      callback: async () => {
        await this.loadSettings();
        new Notice("Excalidraw QoL: settings reloaded");
      },
    });
  }

  onunload() {
    this.unloaded = true;
    this.disarmShape();
    this.reset();
    this.closeMenu();
    this.endOptions();
    this.hideBrush();
  }

  // ---------- settings ----------

  settingsPath() {
    return `${this.manifest.dir}/${SETTINGS_FILE}`;
  }

  async loadSettings() {
    const adapter = this.app.vault.adapter;
    const path = this.settingsPath();
    let user = {};
    let raw = null;
    if (await adapter.exists(path)) {
      raw = await adapter.read(path);
      try {
        user = JSON.parse(raw);
      } catch (err) {
        // broken file: use the defaults, but never overwrite what the user wrote
        this.settings = mergeSettings(DEFAULT_SETTINGS, {});
        new Notice(`Excalidraw QoL: ${SETTINGS_FILE} is not valid JSON, using default settings.\n${err.message}`);
        return;
      }
    }
    migrateSettings(user);
    this.settings = mergeSettings(DEFAULT_SETTINGS, user);
    // write the file back when it is missing or lacks settings, so it always lists all of them
    const text = JSON.stringify(this.settings, null, 2) + "\n";
    if (raw === null || JSON.stringify(this.settings) !== JSON.stringify(user)) {
      try {
        await adapter.write(path, text);
      } catch (err) {
        // can't write (read-only folder...): keep working with the settings in memory
        new Notice(`Excalidraw QoL: could not save ${SETTINGS_FILE}, using the default settings.\n${err.message}`);
      }
    }
  }

  // ---------- pointer tracking ----------

  reset() {
    this.clearLongPress();
    this.clearHold();
    this.down = null;
    this.lastTap = null;
  }

  clearLongPress() {
    if (this.lpTimer) window.clearTimeout(this.lpTimer);
    this.lpTimer = null;
  }

  clearHold() {
    if (this.holdTimer) window.clearTimeout(this.holdTimer);
    this.holdTimer = null;
  }

  findView(target) {
    for (const leaf of this.app.workspace.getLeavesOfType("excalidraw")) {
      const v = leaf.view;
      if (v && v.excalidrawAPI && v.containerEl && v.containerEl.contains(target)) return v;
    }
    return null;
  }

  // Excalidraw state in which pen gestures are allowed
  usableState(api) {
    const st = api.getAppState();
    const tool = st.activeTool;
    if (!st.penMode || !tool || SKIP_TOOLS.includes(tool.type)) return null;
    if (st.multiElement || st.editingTextElement) return null;
    return st;
  }

  onDown(e) {
    if (this.brush && this.brush.menu && !this.brush.root.contains(e.target)) this.closeBrushMenu();
    if (this.opts) return block(e); // options mode: nothing reaches the drawing
    if (this.swallow !== null && this.swallow !== undefined) return block(e);
    if (this.menu) {
      if (this.menu.contains(e.target)) return;
      // tap outside the menu: close it without drawing
      this.closeMenu();
      e.preventDefault();
      e.stopPropagation();
      this.reset();
      return;
    }
    if (e.pointerType === "touch") return this.touchDown(e);
    if (e.pointerType !== "pen") return;
    const t = e.target;
    const view = e.button === 0 && t && t.tagName === "CANVAS" ? this.findView(t) : null;
    if (!view) return this.reset();
    let count = 0;
    try {
      count = view.excalidrawAPI.getSceneElementsIncludingDeleted().length;
    } catch (_) {}
    this.clearLongPress();
    this.down = { id: e.pointerId, t: e.timeStamp, x: e.clientX, y: e.clientY, target: t, view, count, dist: 0 };
    if (this.shape && this.shape.view === view && this.shape.pill) {
      this.shape.pill.remove();
      this.shape.pill = null;
    }
    if (this.settings.optionsMode.enabled) {
      this.lpTimer = window.setTimeout(() => this.onLongPress(), this.settings.optionsMode.longPressMs);
    }
  }

  onMove(e) {
    if (this.opts) {
      if (e.pointerId === this.opts.id) this.swipe(e);
      return block(e);
    }
    if (this.swallow === e.pointerId) return block(e); // the straightened stroke is over
    if (e.pointerType === "touch") return this.touchMove(e);
    const d = this.down;
    if (!d || e.pointerId !== d.id) return;
    d.dist = Math.max(d.dist, Math.hypot(e.clientX - d.x, e.clientY - d.y));
    if (d.dist > this.settings.optionsMode.maxMovementPx) this.clearLongPress();
    this.trackHold(d, e);
  }

  onUp(e) {
    if (this.opts) {
      if (e.pointerId === this.opts.id) this.releaseOptions(e);
      return block(e);
    }
    if (this.swallow === e.pointerId) {
      this.swallow = null;
      this.lastTap = null;
      return block(e);
    }
    if (e.pointerType === "touch") return this.touchUp(e);
    const d = this.down;
    if (!d || e.pointerId !== d.id) return;
    this.clearLongPress();
    this.clearHold();
    this.down = null;
    const sh = this.shape;
    if (sh && sh.view === d.view && d.dist > this.settings.doubleTap.maxTapMovementPx && this.toolIs(d.view, "freedraw")) {
      // the stroke for the shape: let Excalidraw finish it, then replace it
      this.disarmShape();
      window.setTimeout(() => this.strokeToShape(d.view, d.count), 50);
      this.lastTap = null;
      return;
    }
    const s = this.settings.doubleTap;
    if (d.dist > s.maxTapMovementPx || e.timeStamp - d.t > s.maxTapDurationMs) {
      this.lastTap = null;
      return;
    }
    const p = this.lastTap;
    if (
      p &&
      p.view === d.view &&
      d.t - p.upT <= s.maxGapMs &&
      Math.hypot(d.x - p.x, d.y - p.y) <= this.doubleTapDist(d.view)
    ) {
      this.lastTap = null;
      // let Excalidraw finish handling the second tap's pointerup
      window.setTimeout(() => this.toggle(p.view, p.count), 50);
    } else {
      this.lastTap = Object.assign({}, d, { upT: e.timeStamp });
    }
  }

  // double tap distance in screen px: follows the drawing zoom, within the limits
  doubleTapDist(view) {
    const s = this.settings.doubleTap;
    let zoom = 1;
    try {
      zoom = view.excalidrawAPI.getAppState().zoom.value || 1;
    } catch (_) {}
    return Math.min(s.maxDistancePx, Math.max(s.minDistancePx, s.distance * zoom));
  }

  onCancel(e) {
    if (this.swallow === e.pointerId) this.swallow = null;
    if (e.pointerType === "touch") return this.touchUp(e, true);
    if (this.opts && e.pointerId === this.opts.id) this.endOptions();
    this.reset();
  }

  onContextMenu(e) {
    // some pens fire a "right click" on long press: suppress Excalidraw's context menu
    if (this.menu || Date.now() - this.lpAt < 1500) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  doubleTapEnabled() {
    if (!this.settings.doubleTap.enabled) return false;
    const ex = this.app.plugins.plugins[EXCALIDRAW_ID];
    return !(ex && ex.settings && ex.settings.penModeDoubleTapEraser === false);
  }

  // ---------- hold at the end of a stroke: straight line ----------

  // While the pen moves the timer restarts; when it stays still for holdMs, the stroke is straightened.
  trackHold(d, e) {
    const s = this.settings.straightLine;
    if (!s.enabled || (this.shape && this.shape.view === d.view)) return;
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    // big enough: the farthest the pen got from the start (a circle comes back to where it began)
    if (d.dist < s.minLengthPx) return;
    if (d.still && Math.hypot(e.clientX - d.still.x, e.clientY - d.still.y) < s.stillPx) return;
    d.still = { x: e.clientX, y: e.clientY };
    this.clearHold();
    this.holdTimer = window.setTimeout(() => this.onHold(), s.holdMs);
  }

  onHold() {
    this.holdTimer = null;
    const d = this.down;
    if (!d) return;
    const api = d.view.excalidrawAPI;
    const st = api && this.usableState(api);
    const stroke = st && (st.newElement || st.draggingElement);
    if (!stroke || stroke.type !== "freedraw" || st.activeTool.type !== "freedraw") return;
    this.down = null;
    this.clearLongPress();
    this.lastTap = null;
    // end Excalidraw's stroke now (this.down is cleared, so our own onUp ignores this event)
    if (typeof PointerEvent === "function" && d.target && d.target.dispatchEvent) {
      d.target.dispatchEvent(new PointerEvent("pointerup", {
        bubbles: true, cancelable: true, composed: true, pointerId: d.id, pointerType: "pen",
        isPrimary: true, clientX: d.lastX, clientY: d.lastY, button: 0, buttons: 0, pressure: 0,
      }));
    }
    // after that, the rest of this pen contact is kept from the drawing
    this.swallow = d.id;
    window.setTimeout(() => {
      const el = api.getSceneElementsIncludingDeleted().find((x) => x.id === stroke.id && !x.isDeleted);
      if (!el || !el.points || el.points.length < 2) return;
      const pts = el.points.map(([x, y]) => [el.x + x, el.y + y]);
      let shape = null;
      if (this.settings.straightLine.shapes) {
        // only closed shapes: an open stroke (an arc, a V) stays a straight line, as without shapes
        const z = (api.getAppState().zoom || {}).value || 1;
        shape = recognizeShape(pts, 8 / z);
        if (shape && (shape.type === "line" || shape.type === "polyline")) shape = null;
      }
      // not a shape (or shapes off): a straight line, from where the stroke began to where the pen is
      this.replaceStroke(d.view, el, shape || straightLine(pts[0], pts[pts.length - 1]));
    }, 50);
  }

  // ---------- two finger tap: undo ----------

  touchDown(e) {
    const s = this.settings.twoFingerTap;
    if (!s.enabled) return;
    const t = e.target;
    const view = t && t.tagName === "CANVAS" ? this.findView(t) : null;
    let tt = this.tt;
    if (!tt || !tt.fingers.size) {
      // first finger
      tt = this.tt = { view, start: e.timeStamp, fingers: new Map(), count: 0, ok: !!view };
    } else if (tt.count >= 2 || e.timeStamp - tt.start > s.maxGapMs || view !== tt.view) {
      tt.ok = false; // a third finger, or too late: a pinch or a pan, not a tap
    }
    tt.count++;
    tt.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  touchMove(e) {
    const tt = this.tt;
    const f = tt && tt.fingers.get(e.pointerId);
    if (f && Math.hypot(e.clientX - f.x, e.clientY - f.y) > this.settings.twoFingerTap.maxMovementPx) tt.ok = false;
  }

  touchUp(e, cancelled = false) {
    const tt = this.tt;
    if (!tt || !tt.fingers.has(e.pointerId)) return;
    this.touchMove(e);
    tt.fingers.delete(e.pointerId);
    if (cancelled || e.timeStamp - tt.start > this.settings.twoFingerTap.maxDurationMs) tt.ok = false;
    if (tt.fingers.size) return;
    this.tt = null;
    if (!tt.ok || tt.count !== 2) return;
    const api = tt.view.excalidrawAPI;
    const st = api && api.getAppState();
    if (!st || !st.penMode || st.editingTextElement) return;
    this.history({ api, view: tt.view }, "undo");
  }

  // ---------- double tap ----------

  toggle(view, countBefore) {
    const api = view.excalidrawAPI;
    if (!api || !this.doubleTapEnabled()) return;
    const st = this.usableState(api);
    if (!st) return;
    const tool = st.activeTool;
    if (tool.type === "freedraw") this.removeTapDots(api, st, countBefore);
    if (tool.type === "eraser") this.leaveEraser(api, tool);
    else {
      // lastActiveToolBeforeEraser: Excalidraw <= 2.23; lastActiveTool: later versions
      api.setActiveTool({ type: "eraser", lastActiveTool: tool, lastActiveToolBeforeEraser: tool });
    }
  }

  leaveEraser(api, tool) {
    const back = tool.lastActiveTool || { type: "selection" };
    api.setActiveTool(Object.assign({}, back, { lastActiveTool: null, lastActiveToolBeforeEraser: null }));
  }

  // Taps with the freedraw tool leave dots behind: delete them.
  removeTapDots(api, st, countBefore) {
    if (!this.settings.tapDots.remove) return;
    const els = api.getSceneElementsIncludingDeleted();
    const max = this.settings.tapDots.maxSizePx / ((st.zoom && st.zoom.value) || 1);
    let changed = false;
    const next = els.map((el, i) => {
      if (i < countBefore || el.isDeleted || el.type !== "freedraw" || el.width > max || el.height > max) return el;
      changed = true;
      return Object.assign({}, el, {
        isDeleted: true,
        version: el.version + 1,
        versionNonce: Math.floor(Math.random() * 2 ** 31),
        updated: Date.now(),
      });
    });
    if (changed) api.updateScene({ elements: next, storeAction: "capture", captureUpdate: "IMMEDIATELY" });
  }

  // ---------- long press: options mode ----------

  onLongPress() {
    this.lpTimer = null;
    const d = this.down;
    if (!d) return;
    const api = d.view.excalidrawAPI;
    const st = api && this.usableState(api);
    if (!st) return;
    this.down = null;
    this.lastTap = null;
    this.lpAt = Date.now();
    this.stopStroke(api, st, d);
    this.opts = { id: d.id, view: d.view, api, x: d.x, y: d.y, dir: null, steps: 0, hint: null };
    this.showHint();
  }

  // Excalidraw started a stroke on pointerdown: hide it and end it now, so the drawing stops
  // following the pen. The dot is deleted with "NEVER": Excalidraw takes it as already known,
  // so ending the stroke records nothing. No history entry means undo/redo never bring the dot
  // back, and the redo list is not cleared (any recorded element change would clear it).
  stopStroke(api, st, d) {
    const dot = st.newElement || st.draggingElement; // draggingElement: older Excalidraw
    if (dot && this.settings.tapDots.remove) {
      const els = api.getSceneElementsIncludingDeleted().map((el) =>
        el.id !== dot.id ? el : Object.assign({}, el, {
          isDeleted: true,
          version: el.version + 1,
          versionNonce: Math.floor(Math.random() * 2 ** 31),
          updated: Date.now(),
        })
      );
      api.updateScene({ elements: els, storeAction: "update", captureUpdate: "NEVER" });
    }
    if (typeof PointerEvent !== "function" || !d.target || !d.target.dispatchEvent) return;
    const up = new PointerEvent("pointerup", {
      bubbles: true, cancelable: true, composed: true, pointerId: d.id, pointerType: "pen",
      isPrimary: true, clientX: d.x, clientY: d.y, button: 0, buttons: 0, pressure: 0,
    });
    // options mode is not on yet and this.down is cleared: our own onUp ignores it
    d.target.dispatchEvent(up);
  }

  // Pen moving in options mode: the first SWIPE px pick the direction, then it stays.
  swipe(e) {
    const o = this.opts;
    const s = this.settings.optionsMode;
    const dx = e.clientX - o.x;
    const dy = e.clientY - o.y;
    if (!o.dir) {
      if (Math.hypot(dx, dy) < s.swipePx) return;
      if (Math.abs(dx) >= Math.abs(dy)) o.dir = "x";
      else if (dy < 0) o.dir = "up";
      else o.dir = "down";
      if (o.dir === "up" && this.settings.colorMenu.enabled) {
        this.removeHint();
        this.openMenu(o.api, o.api.getAppState(), o.x, o.y);
        return;
      }
      if (o.dir === "down" && this.settings.commandMenu.enabled) {
        this.removeHint();
        this.openCommandMenu(o.view, o.x, o.y);
        return;
      }
      this.updateHint();
    }
    if (o.dir !== "x") return;
    // left = undo, right = redo; going back toward the start point redoes/undoes again
    const n = Math.abs(dx) < s.swipePx ? 0 : Math.floor((Math.abs(dx) - s.swipePx) / s.undoStepPx) + 1;
    const target = dx < 0 ? -n : n;
    // one step per pointer event, so Excalidraw finishes each one before the next
    if (target < o.steps && this.history(o, "undo")) o.steps--;
    else if (target > o.steps && this.history(o, "redo")) o.steps++;
    this.updateHint();
  }

  // Same as the undo/redo arrows in Excalidraw's menu. True when something changed.
  history(o, kind) {
    const api = o.api;
    const before = api.getSceneElementsIncludingDeleted();
    if (api.history && typeof api.history[kind] === "function") api.history[kind]();
    else {
      const btn = o.view.containerEl.querySelector && o.view.containerEl.querySelector(`[data-testid="button-${kind}"]`);
      if (!btn || btn.disabled) return false;
      btn.click();
    }
    return api.getSceneElementsIncludingDeleted() !== before;
  }

  // Pen lifted in options mode. Over a color circle or a tool: pick it.
  releaseOptions(e) {
    this.endOptions();
    if (!this.menu || typeof document.elementFromPoint !== "function") return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const item = hit && this.menuItems.find((x) => x.el === hit || x.el.contains(hit));
    if (item) item.run();
  }

  endOptions() {
    this.removeHint();
    this.opts = null;
    this.lastTap = null;
  }

  // small cross of icons around the pen: what each swipe does
  showHint() {
    const o = this.opts;
    const hint = document.body.createDiv({ cls: "qol-options" });
    hint.style.left = o.x + "px";
    hint.style.top = o.y + "px";
    const items = [["left", "undo-2"], ["right", "redo-2"]];
    if (this.settings.colorMenu.enabled) items.push(["up", "palette"]);
    if (this.settings.commandMenu.enabled) items.push(["down", "command"]);
    o.hintItems = {};
    for (const [dir, icon] of items) {
      const it = hint.createDiv({ cls: `qol-options-item qol-options-${dir}` });
      if (typeof obsidian.setIcon === "function") obsidian.setIcon(it, icon);
      o.hintItems[dir] = it;
    }
    o.count = hint.createDiv({ cls: "qol-options-count" });
    o.hint = hint;
  }

  updateHint() {
    const o = this.opts;
    if (!o || !o.hint) return;
    const active = o.dir === "x" ? (o.steps < 0 ? "left" : o.steps > 0 ? "right" : null) : o.dir;
    for (const [dir, it] of Object.entries(o.hintItems)) it.toggleClass("is-active", dir === active);
    o.count.setText(o.steps ? (o.steps > 0 ? "+" : "\u2212") + Math.abs(o.steps) : "");
  }

  removeHint() {
    if (this.opts && this.opts.hint) {
      this.opts.hint.remove();
      this.opts.hint = null;
    }
  }

  // ---------- color menu ----------

  openMenu(api, st, x, y) {
    this.closeMenu();
    const s = this.settings.colorMenu;
    const cp = st.colorPalette;
    const picks = (cp && cp.topPicks && cp.topPicks.elementStroke) || DEFAULT_PICKS;
    const current = String(st.currentItemStrokeColor || "").toLowerCase();

    // circles laid out on an arc (upper half circle) centered on the pen tip
    const n = picks.length;
    const radius = Math.max(s.arcRadiusPx, n * 15);
    const margin = radius + s.swatchSizePx;
    const cx = Math.min(Math.max(margin, x), window.innerWidth - margin);
    // too close to the top edge: arc below the pen
    const flip = y - margin < 0 ? -1 : 1;

    const menu = document.body.createDiv({ cls: "pen-color-menu" });
    this.menuItems = [];
    menu.style.left = cx + "px";
    menu.style.top = y + "px";
    picks.forEach((color, i) => {
      const deg = n === 1 ? 90 : s.arcFromDeg - (i * (s.arcFromDeg - s.arcToDeg)) / (n - 1);
      const a = (deg * Math.PI) / 180;
      const b = menu.createEl("button", { cls: "pen-color-swatch", attr: { "aria-label": color } });
      b.style.backgroundColor = color;
      b.style.width = b.style.height = s.swatchSizePx + "px";
      b.style.margin = `${-s.swatchSizePx / 2}px 0 0 ${-s.swatchSizePx / 2}px`;
      b.style.left = radius * Math.cos(a) + "px";
      b.style.top = -flip * radius * Math.sin(a) + "px";
      b.style.animationDelay = i * 25 + "ms";
      if (String(color).toLowerCase() === current) b.addClass("is-active");
      this.menuItems.push({ el: b, run: () => this.pickColor(api, color) });
      b.addEventListener("click", (ev) => {
        ev.preventDefault();
        this.pickColor(api, color);
      });
    });
    this.menu = menu;
  }

  pickColor(api, color) {
    this.closeMenu();
    api.updateScene({ appState: { currentItemStrokeColor: color } });
    const tool = api.getAppState().activeTool;
    if (tool && tool.type === "eraser") this.leaveEraser(api, tool);
  }

  // ---------- swipe down: tools menu ----------

  // The plugin's other tools. New ones go here.
  commandItems() {
    return [
      {
        name: "Function plot",
        icon: "line-chart",
        run: (view) => new FunctionPlotModal(this.app, this, view).open(),
      },
      {
        name: "Shape",
        icon: "shapes",
        run: (view, x, y) => this.armShape(view, x, y),
      },
    ];
  }

  // a column of buttons below the pen (above it near the bottom edge)
  openCommandMenu(view, x, y) {
    this.closeMenu();
    const items = this.commandItems();
    const rowH = 44;
    const gap = 40; // first button this far from the pen
    const up = y + gap + items.length * rowH > window.innerHeight;
    const menu = document.body.createDiv({ cls: ["pen-color-menu", "qol-cmd-menu"] });
    menu.style.left = Math.min(Math.max(90, x), window.innerWidth - 90) + "px";
    menu.style.top = y + "px";
    items.forEach((item, i) => {
      const b = menu.createEl("button", { cls: "qol-cmd-item", attr: { "aria-label": item.name } });
      const off = gap + i * rowH;
      b.style.top = (up ? -off - rowH + 8 : off) + "px";
      b.style.animationDelay = i * 25 + "ms";
      const icon = b.createDiv({ cls: "qol-cmd-icon" });
      if (typeof obsidian.setIcon === "function") obsidian.setIcon(icon, item.icon);
      b.createDiv({ cls: "qol-cmd-name", text: item.name });
      const run = () => {
        this.closeMenu();
        item.run(view, x, y);
      };
      b.addEventListener("click", (ev) => {
        ev.preventDefault();
        run();
      });
      this.menuItems.push({ el: b, run });
    });
    this.menu = menu;
  }

  closeMenu() {
    if (this.menu) this.menu.remove();
    this.menu = null;
    this.menuItems = [];
  }

  // ---------- shape: the next pen stroke becomes a clean shape ----------

  armShape(view, x, y) {
    this.disarmShape();
    if (!this.toolIs(view, "freedraw")) {
      new Notice("Excalidraw QoL: select the pen (freedraw) tool first, then pick Shape again.");
      return;
    }
    // small label until the pen touches the drawing; tapping it cancels
    const pill = document.body.createDiv({ cls: "qol-shape-pill", text: "Draw a shape in one stroke  \u2715" });
    pill.style.left = x + "px";
    pill.style.top = y + "px";
    pill.addEventListener("click", (ev) => {
      ev.preventDefault();
      this.disarmShape();
    });
    this.shape = { view, pill };
  }

  toolIs(view, type) {
    const tool = view.excalidrawAPI && view.excalidrawAPI.getAppState().activeTool;
    return !!tool && tool.type === type;
  }

  disarmShape() {
    if (this.shape && this.shape.pill) this.shape.pill.remove();
    this.shape = null;
  }

  strokeToShape(view, countBefore) {
    const api = view.excalidrawAPI;
    if (!api) return;
    const els = api.getSceneElementsIncludingDeleted();
    let stroke = null;
    for (let i = els.length - 1; i >= countBefore && !stroke; i--) {
      if (els[i].type === "freedraw" && !els[i].isDeleted) stroke = els[i];
    }
    if (!stroke || !stroke.points) return;
    const st = api.getAppState();
    const zoom = (st.zoom && st.zoom.value) || 1;
    const shape = recognizeShape(stroke.points.map(([x, y]) => [stroke.x + x, stroke.y + y]), 8 / zoom);
    if (!shape) {
      new Notice("Excalidraw QoL: no shape recognized, the stroke is kept.");
      return;
    }
    this.replaceStroke(view, stroke, shape);
  }

  // Replace a hand-drawn stroke with a clean shape, in one undo step (undo brings the stroke back).
  replaceStroke(view, stroke, shape) {
    const api = view.excalidrawAPI;
    const els = api.getSceneElementsIncludingDeleted();
    const ea = this.eaFor(view);
    Object.assign(ea.style, {
      strokeColor: stroke.strokeColor, strokeWidth: stroke.strokeWidth * this.settings.shapes.widthScale, opacity: stroke.opacity ?? 100,
      strokeStyle: "solid", backgroundColor: "transparent", fillStyle: "solid",
      roughness: this.settings.shapes.roughness, roundness: null, startArrowHead: null, endArrowHead: null,
    });
    const turn = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); // Excalidraw wants 0..2pi
    let id;
    if (shape.type === "ellipse") {
      id = ea.addEllipse(shape.cx - shape.rx, shape.cy - shape.ry, 2 * shape.rx, 2 * shape.ry);
    } else if (shape.type === "rectangle") {
      id = ea.addRect(shape.cx - shape.w / 2, shape.cy - shape.h / 2, shape.w, shape.h);
    } else if (shape.type === "diamond") {
      id = ea.addDiamond(shape.cx - shape.w / 2, shape.cy - shape.h / 2, shape.w, shape.h);
    } else if (shape.type === "polygon") {
      id = ea.addLine(shape.points.concat([shape.points[0]]));
      ea.getElement(id).polygon = true; // closed outline
    } else {
      id = ea.addLine(shape.points);
    }
    const made = ea.getElement(id);
    if (shape.angle) made.angle = turn(shape.angle);
    made.groupIds = (stroke.groupIds || []).slice(); // stays in the same group / frame as the stroke
    made.frameId = stroke.frameId || null;
    // one step: undo brings the hand-drawn stroke back
    const next = els.map((el) => el.id !== stroke.id ? el : Object.assign({}, el, {
      isDeleted: true, version: el.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now(),
    }));
    api.updateScene({ elements: next.concat([made]), storeAction: "capture", captureUpdate: "IMMEDIATELY" });
  }

  eaFor(view) {
    const EA = window.ExcalidrawAutomate;
    if (!EA) throw new Error("ExcalidrawAutomate not found: is the Excalidraw plugin enabled?");
    const ea = typeof EA.getAPI === "function" ? EA.getAPI(view) : EA;
    if (typeof ea.reset === "function") ea.reset();
    ea.setView(view);
    return ea;
  }

  // ---------- 3D surface ----------

  async insertSurface(view, fn, range) {
    const s = this.settings.plot3d, s2 = this.settings.functionPlot;
    const api = view.excalidrawAPI;
    const st = api.getAppState();
    const zoom = (st.zoom && st.zoom.value) || 1;
    const surf = buildSurface(fn.f, range.x.x0, range.x.x1, range.y.x0, range.y.x1, {
      size: s.sizePx / zoom, n: s.grid, azDeg: s.azimuthDeg, elDeg: s.elevationDeg, zAspect: s.zAspect,
    });
    const ea = this.eaFor(view);
    const c = this.plotCenter(ea, st, zoom);
    const ox = c.x - surf.width / 2, oy = c.y - surf.height / 2;
    const P = ([x, y]) => [ox + x, oy + y];
    const color = st.currentItemStrokeColor || "#1e1e1e";
    Object.assign(ea.style, {
      strokeColor: color, backgroundColor: "transparent", strokeStyle: "solid", roughness: 0,
      opacity: 100, fillStyle: "solid", roundness: null, strokeWidth: s2.axisWidthPx / zoom,
      startArrowHead: null, endArrowHead: null,
      fontSize: s2.fontSizePx / zoom, fontFamily: st.currentItemFontFamily || 1,
    });
    const ids = [];
    // axes first: they are at the back, the surface covers them where it is in front
    const tip = s2.arrowSizePx / zoom;
    const text = (x, y, t) => {
      const m = ea.measureText(t);
      ids.push(ea.addText(x - m.width / 2, y - m.height / 2, t, { textAlign: "center" }));
    };
    for (const name of ["x", "y", "z"]) {
      const a = surf.axes[name];
      const from = P(a.from), to = P(a.to);
      const L = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      const ux = (to[0] - from[0]) / L, uy = (to[1] - from[1]) / L;
      const end = [to[0] + ux * tip * 2, to[1] + uy * tip * 2]; // a bit past the box
      ids.push(ea.addLine([from, end]));
      ids.push(ea.addLine([[end[0] - ux * tip - uy * tip * 0.6, end[1] - uy * tip + ux * tip * 0.6], end,
        [end[0] - ux * tip + uy * tip * 0.6, end[1] - uy * tip - ux * tip * 0.6]]));
      text(end[0] + ux * tip * 1.6, end[1] + uy * tip * 1.6, name);
    }
    // the surface: quads filled with the background color, from the farthest to the nearest
    Object.assign(ea.style, { strokeWidth: s.meshWidthPx / zoom, backgroundColor: opaqueBackground(st.viewBackgroundColor) });
    for (const q of surf.quads) {
      const id = ea.addLine(q.pts.concat([q.pts[0]]).map(P));
      const el = typeof ea.getElement === "function" && ea.getElement(id);
      if (el) el.polygon = true; // closed, so it is filled
      ids.push(id);
    }
    ea.style.backgroundColor = "transparent";
    if (s2.labels) {
      const gap = 6 / zoom;
      const lines = [fn.title,
        `x \u2208 [${range.x.labels.join(", ")}],  y \u2208 [${range.y.labels.join(", ")}],  z \u2208 [${formatNumber(surf.zlo)}, ${formatNumber(surf.zhi)}]`];
      let y = oy - gap * 3;
      for (let i = lines.length - 1; i >= 0; i--) {
        const box = i === 0 && s2.titleStyle !== "text" ? this.mathBox(ea, fn) : null;
        if (box) {
          ids.push(...this.drawMath(ea, box, ox, y - box.d));
          y -= box.a + box.d + gap / 2;
          continue;
        }
        const m = ea.measureText(lines[i]);
        ids.push(ea.addText(ox, y - m.height, lines[i], { textAlign: "left" }));
        y -= m.height;
      }
    }
    ea.addToGroup(ids);
    await ea.addElementsToView(false, true, true);
  }

  // the title of fn laid out as math at the current font size, or null (then it is written as typed)
  mathBox(ea, fn) {
    if (!fn.ast) return null;
    const size = ea.style.fontSize;
    try {
      return layoutTitle(fn, size, (t, sz) => {
        ea.style.fontSize = sz;
        const m = ea.measureText(t);
        return { w: m.width, h: m.height };
      });
    } catch (_) {
      return null;
    } finally {
      ea.style.fontSize = size;
    }
  }

  // draw a math box with its baseline starting at (x, y); returns the ids
  drawMath(ea, box, x, y) {
    const { fontSize, strokeWidth } = ea.style;
    const ids = [];
    for (const it of box.items) {
      if (it.kind === "text") {
        ea.style.fontSize = it.size;
        ids.push(ea.addText(x + it.x, y + it.y, it.text, { textAlign: "left" }));
      } else {
        ea.style.strokeWidth = it.w;
        ids.push(ea.addLine(it.pts.map(([px, py]) => [x + px, y + py])));
      }
    }
    Object.assign(ea.style, { fontSize, strokeWidth });
    return ids;
  }

  // last pen/mouse position if it is on screen, otherwise the middle of the screen
  plotCenter(ea, st, zoom) {
    const vis = {
      left: -st.scrollX, top: -st.scrollY,
      right: -st.scrollX + st.width / zoom, bottom: -st.scrollY + st.height / zoom,
    };
    let c = null;
    try { c = ea.getViewLastPointerPosition(); } catch (_) {}
    if (!c || !(c.x > vis.left && c.x < vis.right && c.y > vis.top && c.y < vis.bottom)) {
      c = { x: (vis.left + vis.right) / 2, y: (vis.top + vis.bottom) / 2 };
    }
    return c;
  }

  // ---------- brush slider ----------

  syncBrush() {
    const s = this.settings.brushSlider, so = s.opacity;
    const view = s.enabled ? this.activeExcalidrawView() : null;
    const st = view && view.excalidrawAPI.getAppState();
    const rect = view && view.contentEl && view.contentEl.getBoundingClientRect();
    if (!st || !st.activeTool || st.activeTool.type !== "freedraw" || !rect || !rect.height) return this.hideBrush();
    const b = this.showBrush(view);
    if (!this.brushInit.has(view)) {
      // a drawing just opened: the last brush, size and opacity you used, or the defaults
      this.brushInit.add(view);
      const mem = (s.remember && this.pluginData.brush) || {};
      if (this.brushIds().includes(mem.kind)) this.pickBrush(mem.kind);
      this.setBrush(Number.isFinite(mem.size) ? mem.size : s.default);
      if (b.op) this.setOpacity(Number.isFinite(mem.opacity) ? mem.opacity : so.default);
    } else {
      // follow changes made elsewhere (Excalidraw's own buttons, pens and opacity slider)
      if (!b.dragging) {
        b.brush = currentBrush(st, this.brushIds());
        b.value = brushValue(currentStrokeWidth(st) / this.brushScale(b.brush), s);
      }
      if (b.op && !b.op.dragging) b.op.value = clampTo(Number.isFinite(st.currentItemOpacity) ? st.currentItemOpacity : 100, so.min, so.max);
      this.drawBrush();
    }
    // place it on the left of the drawing, centered: it moves with sidebars and full screen
    let h1 = Math.max(120, (rect.height * s.heightPct) / 100);
    let h2 = b.op ? Math.max(80, (rect.height * so.heightPct) / 100) : 0;
    const chrome = b.op ? 170 : 90; // button, labels and gaps
    const room = rect.height - 40 - chrome;
    if (h1 + h2 > room && room > 0) {
      const k = Math.max(0.4, room / (h1 + h2)); // small window: both get shorter
      h1 *= k;
      h2 *= k;
    }
    b.track.style.height = `${h1}px`;
    if (b.op) b.op.track.style.height = `${h2}px`;
    b.root.style.left = `${rect.left + s.leftPx}px`;
    b.root.style.top = `${rect.top + (rect.height - h1 - h2 - chrome) / 2}px`;
  }

  showBrush(view) {
    if (this.brush && this.brush.view === view) return this.brush;
    this.hideBrush();
    const s = this.settings.brushSlider, so = s.opacity;
    const root = document.body.createDiv({ cls: "qol-brush" });
    const kind = root.createDiv({ cls: "qol-brush-kind", attr: { "aria-label": "Brush" } });
    const b = (this.brush = { view, root, kind, value: s.default, brush: "pen", menu: null, op: null });
    root.createDiv({ cls: "qol-brush-label", text: String(s.max) });
    this.makeSlider(root, b, (t) => this.setBrush(s.min + t * (s.max - s.min)));
    root.createDiv({ cls: "qol-brush-label", text: String(s.min) });
    if (so.enabled) {
      b.op = { value: so.default };
      root.createDiv({ cls: ["qol-brush-label", "qol-brush-gap"], text: `${so.max}%` });
      this.makeSlider(root, b.op, (t) => this.setOpacity(so.min + t * (so.max - so.min)));
      b.op.track.addClass("qol-brush-opacity");
      root.createDiv({ cls: "qol-brush-label", text: `${so.min}%` });
    }
    kind.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    kind.addEventListener("click", () => (b.menu ? this.closeBrushMenu() : this.openBrushMenu()));
    if (view.contentEl.addClass) {
      if (s.hideStrokeButtons) view.contentEl.addClass("qol-brush-on");
      if (b.op && so.hideOpacitySlider) view.contentEl.addClass("qol-opacity-on");
    }
    return b;
  }

  // A vertical slider in parent; sl gets track, fill, thumb, bubble and dragging. pick(t), t = 0 bottom .. 1 top.
  makeSlider(parent, sl, pick) {
    const track = parent.createDiv({ cls: "qol-brush-track" });
    Object.assign(sl, {
      track,
      fill: track.createDiv({ cls: "qol-brush-fill" }),
      thumb: track.createDiv({ cls: "qol-brush-thumb" }),
      bubble: track.createDiv({ cls: ["qol-brush-value", "is-hidden"] }),
      dragging: null,
    });
    const move = (e) => {
      const r = track.getBoundingClientRect();
      pick(Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height)));
    };
    track.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      sl.dragging = e.pointerId;
      try { track.setPointerCapture(e.pointerId); } catch (_) {}
      sl.bubble.toggleClass("is-hidden", false);
      move(e);
    });
    track.addEventListener("pointermove", (e) => {
      if (sl.dragging === e.pointerId) move(e);
    });
    const end = (e) => {
      if (sl.dragging !== e.pointerId) return;
      sl.dragging = null;
      sl.bubble.toggleClass("is-hidden", true);
      this.saveBrush();
    };
    track.addEventListener("pointerup", end);
    track.addEventListener("pointercancel", end);
  }

  brushIds() {
    const ids = this.settings.brushSlider.brushes;
    return (Array.isArray(ids) ? ids : []).filter((id) => BRUSHES[id]);
  }

  brushScale(id) {
    return (BRUSHES[id] && BRUSHES[id].scale) || 1;
  }

  openBrushMenu() {
    const b = this.brush;
    if (!b) return;
    this.closeBrushMenu();
    const menu = (b.menu = b.root.createDiv({ cls: "qol-brush-menu" }));
    for (const id of this.brushIds()) {
      const def = BRUSHES[id];
      const item = menu.createDiv({ cls: ["qol-brush-item", ...(b.brush === id ? ["is-active"] : [])] });
      icon(item.createSpan({ cls: "qol-brush-item-icon" }), def.icon);
      item.createSpan({ text: def.name });
      item.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      item.addEventListener("click", () => {
        this.pickBrush(id);
        this.closeBrushMenu();
        this.saveBrush();
      });
    }
  }

  closeBrushMenu() {
    const b = this.brush;
    if (b && b.menu) {
      b.menu.remove();
      b.menu = null;
    }
  }

  // remember what you picked (after a pick or a drag, not on every move)
  saveBrush() {
    const b = this.brush;
    if (!b || !this.settings.brushSlider.remember) return;
    const old = this.pluginData.brush || {};
    this.pluginData.brush = {
      kind: b.brush || old.kind || "pen", // an Excalidraw custom pen is not one of ours: keep the last brush
      size: b.value,
      opacity: b.op ? b.op.value : old.opacity,
    };
    Promise.resolve()
      .then(() => this.saveData(this.pluginData))
      .catch(() => {});
  }

  // switch brush, keeping the slider where it is
  pickBrush(id) {
    const b = this.brush;
    if (!b || !BRUSHES[id]) return;
    b.brush = id;
    const pen = penOptions(BRUSHES[id]);
    b.view.excalidrawAPI.updateScene({
      appState: { currentStrokeOptions: pen, currentItemStrokeVariability: pen && pen.constantPressure ? "constant" : "variable" },
      storeAction: "update",
      captureUpdate: "NEVER",
    });
    this.setBrush(b.value);
  }

  // v: slider value (min..max); sets the pen width in the drawing
  setBrush(v) {
    const b = this.brush, s = this.settings.brushSlider;
    if (!b) return;
    b.value = clampTo(v, s.min, s.max);
    b.view.excalidrawAPI.updateScene({
      appState: { currentItemStrokeWidth: brushWidth(b.value, s) * this.brushScale(b.brush) },
      storeAction: "update",
      captureUpdate: "NEVER", // not an undo step
    });
    this.drawBrush();
  }

  // v: opacity in % (min..max of the opacity slider); like Excalidraw's own opacity slider
  setOpacity(v) {
    const b = this.brush, so = this.settings.brushSlider.opacity;
    if (!b || !b.op) return;
    b.op.value = clampTo(v, so.min, so.max);
    b.view.excalidrawAPI.updateScene({
      appState: { currentItemOpacity: b.op.value },
      storeAction: "update",
      captureUpdate: "NEVER",
    });
    this.drawBrush();
  }

  drawBrush() {
    const b = this.brush, s = this.settings.brushSlider, so = s.opacity;
    const draw = (sl, lo, hi, text) => {
      const pct = hi === lo ? 50 : (100 * (sl.value - lo)) / (hi - lo);
      sl.thumb.style.bottom = `${pct}%`;
      sl.fill.style.height = `${pct}%`;
      sl.bubble.style.bottom = `${pct}%`;
      sl.bubble.setText(text);
    };
    draw(b, s.min, s.max, String(b.value));
    if (b.op) draw(b.op, so.min, so.max, `${b.op.value}%`);
    const def = BRUSHES[b.brush];
    if (b.shownIcon !== b.brush) {
      b.shownIcon = b.brush;
      b.kind.empty();
      icon(b.kind, def ? def.icon : "pen-line");
    }
    b.kind.setAttr("aria-label", def ? def.name : "Custom pen");
  }

  hideBrush() {
    const b = this.brush;
    if (!b) return;
    this.brush = null;
    b.root.remove();
    if (b.view.contentEl && b.view.contentEl.removeClass) {
      b.view.contentEl.removeClass("qol-brush-on");
      b.view.contentEl.removeClass("qol-opacity-on");
    }
  }

  // ---------- auto grid ----------

  // Every drawing that gets opened is checked once (again if it is opened later).
  checkAutoGrid() {
    if (!this.settings.autoGrid.enabled) return;
    for (const leaf of this.app.workspace.getLeavesOfType("excalidraw")) {
      const view = leaf.view;
      const path = view && view.file && view.file.path;
      if (!path || this.gridChecked.get(view) === path) continue;
      this.gridChecked.set(view, path);
      this.whenDrawingLoaded(view, path, 0);
    }
  }

  // Wait until Excalidraw has loaded the file, otherwise loading it would undo the grid.
  whenDrawingLoaded(view, path, tries) {
    if (this.unloaded || !view.file || view.file.path !== path) return;
    const api = view.excalidrawAPI;
    const st = api && api.getAppState();
    const loaded =
      st && !st.isLoading && view.isLoaded !== false &&
      !(view.semaphores && view.semaphores.justLoaded) &&
      (!("textFileViewLoadedFile" in view) || view.textFileViewLoadedFile === view.file);
    if (loaded) return this.applyGrid(api, st);
    if (tries < 150) window.setTimeout(() => this.whenDrawingLoaded(view, path, tries + 1), 100);
  }

  applyGrid(api, st) {
    if (st.gridModeEnabled || !this.setGridInstalled()) return; // grid already on: leave it alone
    const s = this.settings.autoGrid;
    api.updateScene({
      appState: {
        gridSize: Math.max(1, Math.round(s.size)),
        gridStep: Math.max(1, Math.round(s.majorFrequency)),
        gridModeEnabled: true,
      },
      storeAction: "update",
      captureUpdate: "NEVER", // not an undo step, like the script
    });
  }

  // the "Set Grid" script from Excalidraw's script library, anywhere in the script folder
  setGridInstalled() {
    const ex = this.app.plugins.plugins[EXCALIDRAW_ID];
    if (!ex) return false;
    const folder = String((ex.settings && ex.settings.scriptFolderPath) || "Excalidraw/Scripts").replace(/\/+$/, "");
    return this.app.vault.getFiles().some(
      (f) => f.extension === "md" && f.basename === "Set Grid" && f.path.startsWith(folder + "/")
    );
  }

  // ---------- function plot ----------

  activeExcalidrawView() {
    const v = this.app.workspace.getActiveViewOfType(ItemView);
    return v && v.getViewType() === "excalidraw" && v.excalidrawAPI ? v : null;
  }

  // Throws (with a message for the user) before touching the drawing if the input is wrong.
  async insertPlot(view, fnSrc, rangeSrc) {
    const fns = parseFunctions(fnSrc);
    if (fns[0].is3d) return this.insertSurface(view, fns[0], parseRange3d(rangeSrc));
    const range = parseRange(rangeSrc);
    const s = this.settings.functionPlot;
    const api = view.excalidrawAPI;
    const st = api.getAppState();
    const zoom = (st.zoom && st.zoom.value) || 1;
    const W = s.widthPx / zoom, H = s.heightPx / zoom;
    const plot = buildPlot(fns.map((q) => q.f), range.x0, range.x1, { width: W, height: H, samples: s.samples });

    const ea = this.eaFor(view);

    // centered on the last pen/mouse position, or on the middle of the screen
    const c = this.plotCenter(ea, st, zoom);
    const ox = c.x - W / 2, oy = c.y - H / 2;
    const P = (x, y) => [ox + x, oy + y];

    const color = st.currentItemStrokeColor || "#1e1e1e";
    // first curve in the pen color, the others in the other preset colors
    const cp = st.colorPalette;
    const picks = (cp && cp.topPicks && cp.topPicks.elementStroke) || DEFAULT_PICKS;
    const others = picks.filter((c) => String(c).toLowerCase() !== String(color).toLowerCase());
    const curveColor = (i) => (i === 0 || !others.length ? color : others[(i - 1) % others.length]);
    Object.assign(ea.style, {
      strokeColor: color, backgroundColor: "transparent", strokeStyle: "solid", roughness: 0,
      opacity: 100, fillStyle: "solid", roundness: null, strokeWidth: 1,
      startArrowHead: null, endArrowHead: "arrow",
      fontSize: s.fontSizePx / zoom, fontFamily: st.currentItemFontFamily || 1,
    });
    const ids = [];
    const ext = W * 0.08;
    // axes: plain lines with a small hand-made tip (Excalidraw's arrowheads don't scale with zoom)
    ea.style.strokeWidth = s.axisWidthPx / zoom;
    const a = s.arrowSizePx / zoom, ay = plot.xAxisY, ax = plot.yAxisX;
    ids.push(ea.addLine([P(-ext * 0.5, ay), P(W + ext, ay)]));
    ids.push(ea.addLine([P(W + ext - a, ay - a * 0.6), P(W + ext, ay), P(W + ext - a, ay + a * 0.6)]));
    ids.push(ea.addLine([P(ax, H + ext * 0.5), P(ax, -ext)]));
    ids.push(ea.addLine([P(ax - a * 0.6, -ext + a), P(ax, -ext), P(ax + a * 0.6, -ext + a)]));

    ea.style.strokeWidth = s.curveWidthPx / zoom;
    plot.curves.forEach((curve, i) => {
      ea.style.strokeColor = curveColor(i);
      for (const seg of curve.segments) ids.push(ea.addLine(seg.map(([x, y]) => P(x, y))));
    });
    ea.style.strokeColor = color;

    if (s.labels) {
      ea.style.strokeWidth = s.axisWidthPx / zoom;
      const tick = 4 / zoom, gap = 6 / zoom;
      // textAlign keeps the anchored edge in place even if Excalidraw measures the text differently
      const text = (x, y, t, align) => {
        const m = ea.measureText(t);
        const tx = align === "center" ? x - m.width / 2 : align === "right" ? x - m.width : x;
        ids.push(ea.addText(tx, y - m.height / 2, t, { textAlign: align }));
        return m;
      };
      // how many curve segments cross a label box (plot coordinates, centered on cx, cy)
      const crossed = (cx, cy, m) => {
        const x0 = cx - m.width / 2 - gap / 2, x1 = cx + m.width / 2 + gap / 2;
        const y0 = cy - m.height / 2, y1 = cy + m.height / 2;
        let n = 0;
        for (const curve of plot.curves) {
          for (const seg of curve.segments) {
            for (let k = 1; k < seg.length; k++) {
              if (segmentHitsBox(seg[k - 1], seg[k], x0, y0, x1, y1)) n++;
            }
          }
        }
        return n;
      };
      // the first side the curves leave free (the first one if none is)
      const freeSide = (m, sides) => {
        let best = sides[0], fewest = Infinity;
        for (const sd of sides) {
          const n = crossed(sd[0], sd[1], m);
          if (n < fewest) [best, fewest] = [sd, n];
          if (!n) break;
        }
        return best;
      };
      // x0 and x1 under the x axis, or above it where a curve covers them
      for (const [x, label] of [[0, range.labels[0]], [W, range.labels[1]]]) {
        ids.push(ea.addLine([P(x, plot.xAxisY - tick), P(x, plot.xAxisY + tick)]));
        const m = ea.measureText(label);
        const off = tick + gap + m.height / 2;
        const [cx, cy] = freeSide(m, [[x, plot.xAxisY + off], [x, plot.xAxisY - off]]);
        text(ox + cx, oy + cy, label, "center");
      }
      // y range left of the y axis, or right of it where a curve covers it
      for (const y of [plot.ylo, plot.yhi]) {
        if (plot.xAxisAtZero && Math.abs(y) < 1e-12) continue; // the x axis already says y = 0
        const py = plot.sy(y);
        ids.push(ea.addLine([P(plot.yAxisX - tick, py), P(plot.yAxisX + tick, py)]));
        const label = formatNumber(y), m = ea.measureText(label), off = tick + gap + m.width / 2;
        const [cx] = freeSide(m, [[plot.yAxisX - off, py], [plot.yAxisX + off, py]]);
        if (cx < plot.yAxisX) text(ox + plot.yAxisX - tick - gap, oy + py, label, "right");
        else text(ox + plot.yAxisX + tick + gap, oy + py, label, "left");
      }
      // where the curves cross: a dot and its coordinates
      const cr = plot.crossings;
      if (s.intersections && cr.length && cr.length <= s.maxIntersections) {
        const r = 2.5 / zoom;
        Object.assign(ea.style, { backgroundColor: color, fillStyle: "solid" });
        for (const c of cr) {
          ids.push(ea.addEllipse(ox + c.px - r, oy + c.py - r, 2 * r, 2 * r));
          text(ox + c.px + gap, oy + c.py - gap - ea.measureText("0").height / 2, `(${formatNumber(c.x)}, ${formatNumber(c.y)})`, "left");
        }
        ea.style.backgroundColor = "transparent";
      }
      // the functions above the plot, one per line, each in its curve's color
      let y = oy - ext - gap;
      for (let i = fns.length - 1; i >= 0; i--) {
        ea.style.strokeColor = curveColor(i);
        const x = ox + plot.yAxisX + tick + gap;
        const box = s.titleStyle === "text" ? null : this.mathBox(ea, fns[i]);
        if (box) {
          ids.push(...this.drawMath(ea, box, x, y - box.d));
          y -= box.a + box.d + gap / 2;
        } else {
          const m = ea.measureText(fns[i].title);
          text(x, y - m.height / 2, fns[i].title, "left");
          y -= m.height;
        }
      }
      ea.style.strokeColor = color;
    }

    ea.addToGroup(ids);
    await ea.addElementsToView(false, true, true);
  }
}

class FunctionPlotModal extends Modal {
  constructor(app, plugin, view) {
    super(app);
    this.plugin = plugin;
    this.view = view;
    this.previewToken = 0;
    this.previewTimer = null;
  }

  onOpen() {
    const { contentEl, titleEl } = this;
    const last = this.plugin.lastPlot || { fn: "", range: "" };
    titleEl.setText("Function plot");
    const info = titleEl.createEl("button", {
      cls: "qol-plot-info clickable-icon",
      attr: { "aria-label": "List of functions", type: "button" },
    });
    if (typeof obsidian.setIcon === "function") obsidian.setIcon(info, "info");
    else info.setText("(i)");
    info.addEventListener("click", () => this.legendEl.toggleClass("is-hidden", !this.legendEl.hasClass("is-hidden")));

    contentEl.addClass("qol-plot-modal");
    // typed letters must not reach Excalidraw (x, e, t... are tool shortcuts)
    contentEl.addEventListener("keydown", (e) => {
      if (e.key === "Escape") return;
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        if (e.target === this.fnEl && !this.rangeEl.value.trim()) this.rangeEl.focus();
        else this.submit();
      }
    });
    const row = (label, placeholder, value) => {
      const r = contentEl.createDiv({ cls: "qol-plot-row" });
      r.createSpan({ cls: "qol-plot-label", text: label });
      const input = r.createEl("input", { type: "text", attr: { placeholder, spellcheck: "false", autocomplete: "off" } });
      input.value = value;
      input.addEventListener("keydown", (e) => this.onFieldKey(e, input));
      input.addEventListener("input", () => this.schedulePreview());
      return input;
    };
    this.fnEl = row("Function", "sin(x) + x^2/4", last.fn);
    this.rangeEl = row("Range", "(-2pi, 2pi)", last.range);

    // how the input is understood, as a formula
    this.previewEl = contentEl.createDiv({ cls: "qol-plot-preview" });
    this.errEl = contentEl.createDiv({ cls: "qol-plot-error" });

    // legend, hidden until (i) is clicked; a click on a line inserts it in the function field
    this.legendEl = contentEl.createDiv({ cls: "qol-plot-legend is-hidden" });
    this.legendEl.createDiv({ cls: "qol-legend-hint", text: "Click a line to insert it." });
    for (const [title, items] of LEGEND) {
      this.legendEl.createDiv({ cls: "qol-legend-title", text: title });
      for (const it of items) {
        const r = this.legendEl.createDiv({ cls: "qol-legend-row" + (it.ins ? " is-clickable" : "") });
        r.createEl("code", { text: it.ex });
        r.createSpan({ cls: "qol-legend-desc", text: it.desc });
        if (it.ins) r.addEventListener("click", () => this.insert(it.ins));
      }
    }
    this.legendEl.createDiv({ cls: "qol-legend-title", text: "Range (second field)" });
    const rr = this.legendEl.createDiv({ cls: "qol-legend-row" });
    rr.createEl("code", { text: "(0, 2pi)" });
    rr.createSpan({ cls: "qol-legend-desc", text: "also [0, 2pi] or 0, 2pi. Decimals with a dot: 0.5" });

    const btn = contentEl.createDiv({ cls: "qol-plot-buttons" }).createEl("button", { text: "Draw", cls: "mod-cta" });
    btn.addEventListener("click", () => this.submit());
    window.setTimeout(() => { this.fnEl.focus(); this.fnEl.select(); }, 0);
    this.updatePreview();
  }

  // auto-closing brackets
  onFieldKey(e, input) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const r = bracketEdit(input.value, input.selectionStart, input.selectionEnd, e.key);
    if (!r) return;
    e.preventDefault();
    input.value = r.value;
    input.setSelectionRange(r.start, r.end);
    this.schedulePreview();
  }

  // insert a legend template in the function field at the cursor; "|" marks where the cursor ends up
  insert(template) {
    const el = this.fnEl;
    const cursorAt = template.indexOf("|");
    const text = template.replace("|", "");
    const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s;
    el.value = el.value.slice(0, s) + text + el.value.slice(e);
    const c = s + (cursorAt < 0 ? text.length : cursorAt);
    el.focus();
    el.setSelectionRange(c, c);
    this.schedulePreview();
  }

  schedulePreview() {
    window.clearTimeout(this.previewTimer);
    this.previewTimer = window.setTimeout(() => this.updatePreview(), 120);
  }

  ensureMath() {
    if (!this.mathReady) {
      const load = typeof obsidian.loadMathJax === "function" ? obsidian.loadMathJax() : Promise.resolve();
      this.mathReady = Promise.resolve(load).catch(() => {});
    }
    return this.mathReady;
  }

  async updatePreview() {
    const r = previewLatex(this.fnEl.value, this.rangeEl.value);
    this.errEl.setText(r.error || "");
    // on error keep the last good preview, faded
    this.previewEl.toggleClass("is-stale", !!r.error);
    if (r.error) return;
    const lines = r.lines.concat(r.range ? [r.range] : []);
    const token = ++this.previewToken;
    await this.ensureMath();
    if (token !== this.previewToken) return; // a newer preview is on its way
    this.previewEl.empty();
    for (const l of lines) {
      const line = this.previewEl.createDiv({ cls: "qol-preview-line" });
      try {
        line.appendChild(obsidian.renderMath(l, true));
      } catch (_) {
        line.setText(l); // no MathJax: show the LaTeX source
      }
    }
    try { await obsidian.finishRenderMath(); } catch (_) {}
  }

  async submit() {
    const fn = this.fnEl.value, range = this.rangeEl.value;
    try {
      await this.plugin.insertPlot(this.view, fn, range);
      this.plugin.lastPlot = { fn, range };
      this.close();
    } catch (err) {
      this.errEl.setText(err.message);
    }
  }

  onClose() {
    window.clearTimeout(this.previewTimer);
    this.previewToken++;
    this.contentEl.empty();
  }
}

ExcalidrawQoL.math = {
  layoutTitle, segmentHitsBox, brushWidth, brushValue, recognizeShape, buildSurface, parseRange3d, compileExpression, parseFunctions, parseRange, buildPlot, formatNumber, gamma, erf,
  parseAST, toLatex, previewLatex, bracketEdit, LEGEND,
};
module.exports = ExcalidrawQoL;

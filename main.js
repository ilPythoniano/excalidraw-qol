"use strict";
// Pen gestures for Excalidraw:
//  - double tap: toggle eraser <-> last used tool, like Excalidraw already does for fingers
//    (which only accepts pointerType "touch");
//  - long press: "options mode", the drawing ignores the pen and a swipe picks an action:
//    up = preset stroke colors, left = undo, right = redo (step by step, like scrubbing).
//  - auto grid: turns on the grid of the "Set Grid" Excalidraw script in every drawing you open.
// Keyboard:
//  - "Insert function plot" command: small cartesian plot of f(x) from x0 to x1.
// All tweakable values live in settings.json (see DEFAULT_SETTINGS and the README).

const obsidian = require("obsidian");
const { Plugin, Notice, Modal, ItemView } = obsidian;

const SETTINGS_FILE = "settings.json";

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
  autoGrid: {
    enabled: true,           // works only when the "Set Grid" Excalidraw script is installed
    size: 20,                // grid size (the script's "Grid size?")
    majorFrequency: 5,       // a bold line every this many lines (the script's "Major grid frequency")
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
      const m = /^[A-Za-z_π][A-Za-z0-9_]*/.exec(src.slice(i));
      const low = m[0].toLowerCase();
      if (low === "and" || low === "or") toks.push({ t: low, pos: i });
      else toks.push({ t: "id", v: m[0], pos: i });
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
function parseAST(src, vars) {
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
function splitFunctions(src) {
  return splitTopLevel(String(src), [";"])
    // "y = ..." or "f(x) = ..." typed out of habit
    .map((q) => q.trim().replace(/^(y|[a-z]\s*\(\s*x\s*\))\s*=(?!=)\s*/i, "").trim())
    .filter(Boolean);
}

function parseFunctions(src) {
  const parts = splitFunctions(src);
  if (!parts.length) throw new Error("Write a function, for example sin(x)");
  return parts.map((q, i) => {
    try {
      return { src: q, f: compileExpression(q, true) };
    } catch (err) {
      throw new Error(parts.length > 1 ? `Function ${i + 1}: ${err.message}` : err.message);
    }
  });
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
  const parts = splitFunctions(fnSrc);
  try {
    parts.forEach((q, i) => {
      try {
        out.lines.push(`y = ${toLatex(parseAST(q, ["x"]))}`);
      } catch (err) {
        throw new Error(parts.length > 1 ? `Function ${i + 1}: ${err.message}` : err.message);
      }
    });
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
  return {
    curves,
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
    this.gridChecked = new WeakMap(); // view -> path of the drawing already checked by auto grid
    await this.loadSettings();

    const passive = { capture: true, passive: true };
    const active = { capture: true, passive: false };
    this.registerDomEvent(window, "pointerdown", (e) => this.onDown(e), active);
    this.registerDomEvent(window, "pointermove", (e) => this.onMove(e), passive);
    this.registerDomEvent(window, "pointerup", (e) => this.onUp(e), passive);
    this.registerDomEvent(window, "pointercancel", (e) => this.onCancel(e), passive);
    this.registerDomEvent(window, "contextmenu", (e) => this.onContextMenu(e), active);
    this.registerDomEvent(window, "keydown", (e) => e.key === "Escape" && this.closeMenu(), passive);
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => {
      this.closeMenu();
      this.endOptions();
      this.checkAutoGrid();
    }));
    this.registerEvent(this.app.workspace.on("file-open", () => this.checkAutoGrid()));
    this.registerEvent(this.app.workspace.on("layout-change", () => this.checkAutoGrid()));
    this.app.workspace.onLayoutReady(() => this.checkAutoGrid());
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
    this.reset();
    this.closeMenu();
    this.endOptions();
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
    this.down = null;
    this.lastTap = null;
  }

  clearLongPress() {
    if (this.lpTimer) window.clearTimeout(this.lpTimer);
    this.lpTimer = null;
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
    if (this.opts) return block(e); // options mode: nothing reaches the drawing
    if (this.menu) {
      if (this.menu.contains(e.target)) return;
      // tap outside the menu: close it without drawing
      this.closeMenu();
      e.preventDefault();
      e.stopPropagation();
      this.reset();
      return;
    }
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
    if (this.settings.optionsMode.enabled) {
      this.lpTimer = window.setTimeout(() => this.onLongPress(), this.settings.optionsMode.longPressMs);
    }
  }

  onMove(e) {
    if (this.opts) {
      if (e.pointerId === this.opts.id) this.swipe(e);
      return block(e);
    }
    const d = this.down;
    if (!d || e.pointerId !== d.id) return;
    d.dist = Math.max(d.dist, Math.hypot(e.clientX - d.x, e.clientY - d.y));
    if (d.dist > this.settings.optionsMode.maxMovementPx) this.clearLongPress();
  }

  onUp(e) {
    if (this.opts) {
      if (e.pointerId === this.opts.id) this.releaseOptions(e);
      return block(e);
    }
    const d = this.down;
    if (!d || e.pointerId !== d.id) return;
    this.clearLongPress();
    this.down = null;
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
      else o.dir = "down"; // free for a future action
      if (o.dir === "up" && this.settings.colorMenu.enabled) {
        this.removeHint();
        this.openMenu(o.api, o.api.getAppState(), o.x, o.y);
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

  // Pen lifted in options mode. Over a color circle: pick it.
  releaseOptions(e) {
    const o = this.opts;
    this.endOptions();
    if (o.dir !== "up" || !this.menu || typeof document.elementFromPoint !== "function") return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const sw = hit && this.menuSwatches.find((x) => x.el === hit || x.el.contains(hit));
    if (sw) this.pickColor(o.api, sw.color);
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
    this.menuSwatches = [];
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
      this.menuSwatches.push({ el: b, color });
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

  closeMenu() {
    if (this.menu) this.menu.remove();
    this.menu = null;
    this.menuSwatches = [];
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
    const range = parseRange(rangeSrc);
    const s = this.settings.functionPlot;
    const api = view.excalidrawAPI;
    const st = api.getAppState();
    const zoom = (st.zoom && st.zoom.value) || 1;
    const W = s.widthPx / zoom, H = s.heightPx / zoom;
    const plot = buildPlot(fns.map((q) => q.f), range.x0, range.x1, { width: W, height: H, samples: s.samples });

    const EA = window.ExcalidrawAutomate;
    if (!EA) throw new Error("ExcalidrawAutomate not found: is the Excalidraw plugin enabled?");
    const ea = typeof EA.getAPI === "function" ? EA.getAPI(view) : EA;
    if (typeof ea.reset === "function") ea.reset();
    ea.setView(view);

    // centered on the last pen/mouse position, or on the middle of the screen
    const vis = {
      left: -st.scrollX, top: -st.scrollY,
      right: -st.scrollX + st.width / zoom, bottom: -st.scrollY + st.height / zoom,
    };
    let c = null;
    try { c = ea.getViewLastPointerPosition(); } catch (_) {}
    if (!c || !(c.x > vis.left && c.x < vis.right && c.y > vis.top && c.y < vis.bottom)) {
      c = { x: (vis.left + vis.right) / 2, y: (vis.top + vis.bottom) / 2 };
    }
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
      // x0 and x1 under the x axis
      for (const [x, label] of [[0, range.labels[0]], [W, range.labels[1]]]) {
        ids.push(ea.addLine([P(x, plot.xAxisY - tick), P(x, plot.xAxisY + tick)]));
        const m = ea.measureText(label);
        text(ox + x, oy + plot.xAxisY + tick + gap + m.height / 2, label, "center");
      }
      // y range next to the y axis
      for (const y of [plot.ylo, plot.yhi]) {
        if (plot.xAxisAtZero && Math.abs(y) < 1e-12) continue; // the x axis already says y = 0
        const py = plot.sy(y);
        ids.push(ea.addLine([P(plot.yAxisX - tick, py), P(plot.yAxisX + tick, py)]));
        text(ox + plot.yAxisX - tick - gap, oy + py, formatNumber(y), "right");
      }
      // the functions above the plot, one per line, each in its curve's color
      let y = oy - ext - gap;
      for (let i = fns.length - 1; i >= 0; i--) {
        const title = `y = ${fns[i].src}`;
        const m = ea.measureText(title);
        ea.style.strokeColor = curveColor(i);
        text(ox + plot.yAxisX + tick + gap, y - m.height / 2, title, "left");
        y -= m.height;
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
    this.fnEl = row("f(x) =", "sin(x) + x^2/4", last.fn);
    this.rangeEl = row("x =", "(-2pi, 2pi)", last.range);

    // how the input is understood, as a formula
    this.previewEl = contentEl.createDiv({ cls: "qol-plot-preview" });
    this.errEl = contentEl.createDiv({ cls: "qol-plot-error" });

    // legend, hidden until (i) is clicked; a click on a line inserts it in f(x)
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

  // insert a legend template in f(x) at the cursor; "|" marks where the cursor ends up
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
  compileExpression, parseFunctions, parseRange, buildPlot, formatNumber, gamma, erf,
  parseAST, toLatex, previewLatex, bracketEdit, LEGEND,
};
module.exports = ExcalidrawQoL;

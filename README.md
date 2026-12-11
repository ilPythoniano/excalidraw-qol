# Excalidraw QoL

Small quality of life tweaks for taking notes in Excalidraw on Obsidian, mostly with a pen.

## Disclaimer

- These are features I personally found necessary while taking notes. I don't know if someone else has already built them, in Excalidraw itself or in another plugin.
- I'm the only one testing this, on a single device (a Lenovo Yoga on Linux, Excalidraw 2.30.0). It may not work the same way on other pens, devices or Excalidraw versions.
- Most of this plugin is vibe coded.

If something breaks or doesn't work on your setup, please open an issue.

## Features

The pen gestures (double tap and long press) work only with a **pen** (stylus) and only when Excalidraw's **pen mode** is active. Touch and mouse behave exactly as before.

### Double tap to toggle the eraser

Excalidraw already lets you double tap with your **finger** to switch between the eraser and the last tool you used. This plugin adds the same gesture for the **pen**.

- Double tap with the pen: switch to the eraser.
- Double tap again: go back to the tool you were using.
- The two small dots drawn by the taps are removed automatically.
- The tap area follows the canvas zoom, so it feels the same when zoomed in or out.
- Respects Excalidraw's own "double tap eraser" setting: if you turn it off there, it is off for the pen too. It can also be turned off on its own in [Settings](#settings).

Tip: when switching back from the eraser, tap on an empty area, otherwise the eraser deletes whatever is under the pen tip.

### Long press to pick a color

- Press and hold the pen on the canvas (without moving) for about half a second.
- The preset stroke colors appear in a half circle above the pen tip, the same ones you see in Excalidraw's color panel. If your drawing has a custom palette, that one is used.
- Tap a color: the pen switches to it and the menu closes.
- Tap anywhere else, or press Esc, to close the menu without drawing.
- If you were using the eraser, picking a color also brings you back to your previous tool.

### Function plot

Drawing functions by hand gets old fast. This draws a small, clean plot of a function for you.

![A function plot drawn in Excalidraw](img/function.png)

1. In an Excalidraw drawing, open the command palette (Ctrl+P) and run **Excalidraw QoL: Insert function plot**. You can also give it a hotkey in Settings → Hotkeys.
2. Type the function in `f(x) =`, for example `sin(x) + x^2/4`.
3. Type the range in `x =`, for example `(-2pi, 2pi)`.
4. Press Enter.

While you type:

- Under the fields, a **preview** shows the formula the way the plugin understood it (for example `1/2x` shows as ½·x, and `log(x)` as ln(x)). If there is a mistake, it tells you what is wrong.
- **Brackets close themselves**: type `(` and you get `()`. Typing `)` steps over the closing one, and Backspace between `()` deletes both. With text selected, `(` wraps it in brackets.
- The **(i)** button next to the title opens the list of everything you can write. Click a line to insert it at the cursor.

![The function plot dialog, with the formula preview and the list of functions open](img/function_plot_menu.png)

The plot appears where your pen or mouse last was (or in the middle of the screen), with:

- the x and y axes (at zero when zero is in view, otherwise on the edge),
- the curve, in your current stroke color,
- labels for x0 and x1, the lowest and highest y, and the function itself.

To draw several functions on the same axes, separate them with `;`, for example `sin(x); d(sin(x))`. The first one uses your pen color, the others the other preset colors, and each label has the color of its curve.

Everything is grouped, so you can move or resize it as one piece. The plot, its lines and its labels are always the same size on screen, whatever the zoom.

Writing functions:

| You write | Meaning |
|---|---|
| `+ - * / ^` | Operations. `**` also works for powers. |
| `2x`, `2sin(x)`, `(x+1)(x-1)` | Multiplication can be left out. |
| `-x^2` | `-(x^2)` |
| `1/2x` | `(1/2)·x`. Write `1/(2x)` if you mean that. |
| `pi`, `e` | The constants. `2pi` works too. |
| `sin cos tan cot sec csc` | Trigonometry, in radians. |
| `asin acos atan` (or `arcsin`...) | Inverse trigonometry. |
| `sinh cosh tanh` | Hyperbolic functions. |
| `exp(x)`, `e^x` | Exponential. |
| `ln(x)`, `log(x)` | Natural logarithm (both). `log10(x)` and `log2(x)` also exist. |
| `sqrt cbrt abs sign floor ceil round` | Other functions. |
| `min(a, b)`, `max(a, b)` | Smallest / largest value. |
| `5!`, `x!`, `fact(x)` | Factorial (works for non-integers too, through the gamma function). |
| `gamma(x)`, `binom(n, k)` | Gamma function, binomial coefficient. |
| `erf(x)`, `erfc(x)` | Error function. |
| `normpdf(x)`, `normcdf(x)` | Standard normal density / cumulative distribution. Add mean and standard deviation for other normals: `normpdf(x, 1, 2)`. |

Signals (telecommunications conventions):

| You write | Meaning |
|---|---|
| `rect(x)` | Rectangular pulse: 1 for \|x\| < 1/2, 0 outside (1/2 on the edges). `rect(x/T)` for width T. |
| `tri(x)` | Triangular pulse: 1 - \|x\| for \|x\| < 1, 0 outside. |
| `sinc(x)` | Normalized sinc: sin(πx)/(πx), with sinc(0) = 1. |
| `u(x)`, `step(x)`, `heaviside(x)` | Unit step: 1 for x ≥ 0, 0 otherwise. |
| `ramp(x)` | x for x > 0, 0 otherwise. |
| `sgn(x)`, `sign(x)` | Sign: -1, 0 or 1. |
| `square(x)`, `sawtooth(x)` | Square and sawtooth waves with period 1 (between -1 and 1). `square(x/T)` for period T. |
| `mod(x, T)`, `frac(x)` | Remainder (always positive) and fractional part, to build any periodic signal: `rect(mod(x, 4) - 2)`. |

Jumps (like the edges of `rect` or `u`) are drawn as vertical lines, while vertical asymptotes (like `tan` or `1/x`) leave a gap.

Calculus and more:

| You write | Meaning |
|---|---|
| `int(sin(t)/t, 0, x)` | Integral function: the area from 0 to x. Inside, the integration variable is `t`. |
| `int(u^2, u, 0, x)` | The same, choosing the variable name yourself. |
| `d(x^3 - 2x)` | Derivative with respect to x. `d(d(...))` for the second derivative. |
| `if(x < 0, -x, x^2)` | Piecewise: if the condition holds the first value, otherwise the second. Without the second value, the function is undefined there. |
| `< <= > >= == !=` | Comparisons, they give 1 (true) or 0 (false). They can be chained: `0 < x < 1`. Also `≤ ≥ ≠`, and `=` means `==`. |
| `and`, `or` | Combine conditions (`&&` and `||` work too). |
| `sum(x^k/k!, k, 0, 10)` | Sum of the term for k from 0 to 10 (here: Taylor polynomial of e^x). |
| `prod(k, k, 1, 5)` | Product, same way. |

Integrals and derivatives are computed numerically: the plot is accurate, but the plugin does not find formulas (no symbolic calculus). Sums can have at most 100000 terms.

- Functions need parentheses: `sin(x)`, not `sinx` or `sin x`.
- You can start with `y =` or `f(x) =` if you like, it is ignored.
- Decimals use a dot: `0.5`, not `0,5`.
- The range can be written as `(0, 2pi)`, `x = (0, 2pi)`, `[0, 2pi]` or `0, 2pi`.
- Where the function is not defined (like `sqrt(x)` for negative x) the curve simply stops. Near vertical asymptotes (like `tan(x)` or `1/x`) the very tall parts are cut off.
- A constant (like `int(1, 1, 100)` = 99) is drawn as a horizontal line together with the x axis, labelled with its value.
- If something is wrong, the dialog tells you what and nothing is drawn.

## Installation

You need the [Excalidraw](https://github.com/zsviczian/obsidian-excalidraw-plugin) plugin installed and enabled first.

### With the install script (easiest)

1. Download this folder (it needs `install.py`, `main.js`, `manifest.json` and `styles.css`).
2. Run:
   ```
   python3 install.py
   ```
   (on Windows: `python install.py`)
3. When it asks, type or drag in your vault folder and press Enter.
4. Reload Obsidian.

The script copies the plugin into the vault and enables it. Run it again to update: your `settings.json` is kept.

### By hand

1. Copy `main.js`, `manifest.json` and `styles.css` into `<your vault>/.obsidian/plugins/excalidraw-qol/`.
2. Reload Obsidian and enable **Excalidraw QoL** in Settings → Community plugins.

## Settings

All settings live in `settings.json`, in the plugin folder (`<your vault>/.obsidian/plugins/excalidraw-qol/settings.json`).

- The file is created with the default values the first time the plugin loads.
- When an update adds new settings, they are added to your file automatically. The values you changed are kept.
- After editing the file, run the command **Excalidraw QoL: Reload settings.json** (Ctrl+P), or reload Obsidian.
- If the file is not valid JSON, the plugin shows a notice and uses the defaults until you fix it. Your file is never overwritten in that case.
- To go back to the defaults, delete the file and reload.

Distances marked "px" are screen pixels. Times are in milliseconds.

### `doubleTap`

| Setting | Default | What it does |
|---|---|---|
| `enabled` | `true` | Turn the pen double tap on or off. |
| `maxTapDurationMs` | `250` | How long the pen can touch the screen and still count as a tap. |
| `maxTapMovementPx` | `6` | How much the pen can move during a tap. |
| `maxGapMs` | `300` | Max time between the first and the second tap. |
| `distance` | `16` | Max distance between the two taps, in drawing units. Equal to px at 100% zoom, it grows and shrinks with the zoom. |
| `minDistancePx` | `8` | The distance never gets smaller than this on screen (when zoomed out). |
| `maxDistancePx` | `30` | The distance never gets bigger than this on screen (when zoomed in). |

### `colorMenu`

| Setting | Default | What it does |
|---|---|---|
| `enabled` | `true` | Turn the long press color menu on or off. |
| `longPressMs` | `500` | How long to hold the pen before the menu opens. |
| `maxMovementPx` | `8` | How much the pen can move while holding. Moving more is a normal stroke. |
| `arcRadiusPx` | `70` | Minimum radius of the half circle of colors. With many colors it grows so the circles don't overlap. |
| `arcFromDeg` | `165` | Where the half circle starts (left side). 180 is level with the pen tip. |
| `arcToDeg` | `15` | Where the half circle ends (right side). 0 is level with the pen tip. |
| `swatchSizePx` | `38` | Diameter of each color circle. |

### `tapDots`

| Setting | Default | What it does |
|---|---|---|
| `remove` | `true` | Delete the small dots the pen draws while you double tap or long press. |
| `maxSizePx` | `12` | Only dots smaller than this are deleted. |

### `functionPlot`

| Setting | Default | What it does |
|---|---|---|
| `widthPx` | `240` | Width of the plot on screen. |
| `heightPx` | `160` | Height of the plot on screen. |
| `samples` | `400` | How many points are computed along the curve. More is smoother but heavier. |
| `labels` | `true` | Show the labels (function, x0, x1, y range). |
| `fontSizePx` | `14` | Size of the labels on screen. |
| `axisWidthPx` | `1.5` | Thickness of the axes on screen. |
| `curveWidthPx` | `2.5` | Thickness of the curve on screen. |
| `arrowSizePx` | `8` | Size of the arrow tips of the axes on screen. |

## License

Released under the [MIT License](LICENSE).

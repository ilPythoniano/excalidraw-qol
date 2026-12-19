# Excalidraw QoL

Small quality of life tweaks for taking notes in Excalidraw on Obsidian, mostly with a pen.

## Disclaimer

- These are features I personally found necessary while taking notes. I don't know if someone else has already built them, in Excalidraw itself or in another plugin.
- I'm the only one testing this, on a single device (a Lenovo Yoga on Linux, Excalidraw 2.30.0). It may not work the same way on other pens, devices or Excalidraw versions.
- Most of this plugin is vibe coded.

If something breaks or doesn't work on your setup, please open an issue.

## Features

At a glance:

- **Pen double tap**: switch between the eraser and your tool.
- **Pen long press + swipe**: undo (left), redo (right), colors (up), tools (down).
- **Hold at the end of a stroke**: the stroke becomes a straight line, or a clean circle, rectangle, triangle... if that is what you drew.
- **Two finger tap**: undo.
- **Brush slider**: with the pen tool, a slider on the left sets the stroke size, a button above it picks the brush (fineliner, fountain pen, highlighter and more), and a second slider below sets the opacity.
- **Shape**: draw a circle, rectangle, triangle... by hand and get a clean one.
- **Auto grid**: the grid of the Set Grid script in every drawing, automatically.
- **Function plot**: type a function (or several, with names, derivatives and their crossings) and get a small plot. A function of x and y becomes a **3D surface**.

The gestures work only when Excalidraw's **pen mode** is active (pen mode turns on by itself the first time you draw with a pen). The pen gestures need a **pen** (stylus). Touch and mouse behave as before, except for the two finger tap (undo), and while options mode (below) is on: then nothing reaches the drawing, fingers included.

### Double tap to toggle the eraser

Excalidraw already lets you double tap with your **finger** to switch between the eraser and the last tool you used. This plugin adds the same gesture for the **pen**.

- Double tap with the pen: switch to the eraser.
- Double tap again: go back to the tool you were using.
- The two small dots drawn by the taps are removed automatically.
- The tap area follows the canvas zoom, so it feels the same when zoomed in or out.
- Respects Excalidraw's own "double tap eraser" setting: if you turn it off there, it is off for the pen too. It can also be turned off on its own in [Settings](#settings).

Tip: when switching back from the eraser, tap on an empty area, otherwise the eraser deletes whatever is under the pen tip.

### Long press for options (swipe menu)

Press and hold the pen on the canvas, without moving, for about half a second. Small icons appear around the pen tip: you are in **options mode**. While you keep the pen down, nothing gets drawn, and a swipe picks what to do:

| Swipe | What it does |
|---|---|
| Left | **Undo**, like Excalidraw's back arrow (or Ctrl+Z). Keep moving left to undo more, one step every few millimeters. |
| Right | **Redo**, like the forward arrow. If you went left first, coming back to the right redoes what you just undid. |
| Up | Opens the **colors**. |
| Down | Opens the **tools** menu: the plugin's other features, **Function plot** and **Shape**. |

A small number under the pen shows how many steps you have undone (−) or redone (+). Lift the pen to leave options mode. The dot the pen leaves when you start holding is removed, and it never shows up in the undo history.

The colors:

- The preset stroke colors appear in a half circle above the point where you held the pen, the same ones you see in Excalidraw's color panel. If your drawing has a custom palette, that one is used.
- Keep swiping up onto a color and lift the pen, or lift it and then tap a color: the pen switches to it and the menu closes.
- Tap anywhere else, or press Esc, to close the menu without drawing.
- If you were using the eraser, picking a color also brings you back to your previous tool.

The tools menu works the same way: a column of buttons appears below the pen (above it near the bottom of the screen). Keep swiping onto a button and lift the pen, or lift it and tap the button. **Function plot** opens the plot dialog, and the plot is drawn near where you held the pen. **Shape** turns your next stroke into a clean shape (see below).

### Hold to straighten a line or a shape

Draw a stroke and, **without lifting the pen**, keep it still for a moment (0.7 seconds):

- If you drew a **closed shape** (you came back to where you started), it becomes the clean shape: a circle, an ellipse, a rectangle, a square, a diamond, a triangle, or a polygon up to 6 sides. For example draw a wobbly circle, keep the pen still, and you get a perfect circle. The shapes are recognized as with [Shape](#shape-turn-a-stroke-into-a-clean-shape).
- Anything else (a line, an arc, a V...) becomes a straight line from where you started to where the pen is.

More details:

- Almost horizontal or vertical lines become exactly horizontal or vertical.
- After the line appears you can lift the pen: moving it before lifting doesn't draw anything.
- It only happens with the pen tool, and only for strokes longer than a few millimeters, so dots and short marks are never touched. Writing is safe as long as you don't stop with the pen down in the middle of a word.
- One undo brings back your hand-drawn stroke.
- To get only straight lines, as in earlier versions, set `shapes` to `false`. For open shapes (an angle, a zigzag) use [Shape](#shape-turn-a-stroke-into-a-clean-shape).
- The waiting time and how still the pen has to be are in [Settings](#settings) (`straightLine`).

### Two finger tap to undo

Tap the drawing with **two fingers** at the same time: it undoes the last thing you did, exactly like Ctrl+Z or Excalidraw's back arrow. Tap again to undo more.

- Only a quick tap counts: if the fingers move (pinch to zoom, pan) or stay down longer, nothing is undone.
- Three fingers, or one finger, do nothing.
- Only in pen mode, where fingers don't draw. Without pen mode the first finger would start a stroke.

### Brush slider

When the pen (freedraw) tool is active, a vertical slider (frosted glass, minimal) appears on the left of the drawing. It replaces Excalidraw's stroke width buttons (hidden while the slider is shown) and disappears when you pick another tool.

- Drag the small bar up for a thicker stroke, down for a thinner one. You can also tap anywhere on the slider to jump there.
- The highest value (100) is written above the slider, the lowest (1) below. While you drag, the current value is shown next to the bar.
- The brush, the size and the opacity you pick are remembered, in every drawing and after closing Obsidian. The very first time the size starts in the middle (50). To always start from the defaults, set `remember` to `false`.
- The scale is geometric: each step makes the stroke a little thicker by the same percentage, so the thin sizes are as easy to pick as the thick ones. 1 is the thinnest pen button of Excalidraw, the middle is a bit thicker than the default pen, 100 is twice the thickest button.
- It stays on the left of the drawing and follows it when you open or close the sidebars or go full screen.
- Changing the size is not an undo step, like Excalidraw's buttons.
- Values, widths, height, position, and whether Excalidraw's buttons are hidden are in [Settings](#settings) (`brushSlider`).

#### Opacity

A second slider, below the first and with the same look, sets the opacity of what you draw: 100% at the top, 10% at the bottom. It starts at 100% (then it remembers your last choice, like the size) and shows the value (like `65%`) while you drag it.

- It replaces Excalidraw's own opacity slider (hidden while this one is shown) and works the same way: it is the opacity of everything you draw next, with any tool.
- If the drawing is short, both sliders get shorter to fit.
- Settings in `brushSlider.opacity`.

#### Brushes

The round button above the slider shows the current brush. Tap it to pick another one:

| Brush | What it is like |
|---|---|
| Pen | Excalidraw's own pen: the width follows the pressure. |
| Fineliner | Always the same width, round ends. Good for diagrams. |
| Pencil | Thin, light pressure effect, slightly pointed ends. |
| Fountain pen | Strong pressure effect, the stroke starts and ends pointed. |
| Ink brush | Very pressure sensitive and wider, long pointed ends, like a Japanese brush. |
| Tapered | Same width in the middle, thin at both ends. Good for lettering. |
| Marker | Thick, even, round. |
| Highlighter | Very wide, flat ends, and drawn **under** everything else, so the writing stays readable. Pick a light color for it. |
| Steady | Smooths out the shaking of the hand: clean curves and handwriting. |
| Outline | Only the edge of the stroke, hollow inside (filled with the background color if you set one). |

- The brush changes only how the pen draws: the color stays the one you picked, and the other tools are not affected.
- Each brush has its own width for the same slider position (the highlighter is 4 times the pen, the pencil a bit thinner), so the slider does not move when you switch.
- The brushes use Excalidraw's custom pen options. If you pick one of Excalidraw's own custom pens, the button shows a plain pen and no brush is highlighted.
- The list and its order are in `brushSlider.brushes`: remove the brushes you don't use.

### Shape: turn a stroke into a clean shape

1. With the pen tool selected, long press and swipe down, then pick **Shape**. A small label "Draw a shape in one stroke" appears.
2. Draw the shape with **one** stroke, without lifting the pen.
3. Lift the pen: the stroke is replaced by a clean shape, in the same color and about as thick as the ink.

Shortcut for closed shapes: draw them without picking Shape and keep the pen still at the end (see [Hold to straighten a line or a shape](#hold-to-straighten-a-line-or-a-shape)).

It recognizes:

| You draw | You get |
|---|---|
| A round closed stroke | **Circle**, or **ellipse** (also tilted) |
| Four sides with right angles | **Square** or **rectangle** (also tilted) |
| A rhombus standing on a corner | **Diamond** |
| Three, four, five or six corners | **Triangle**, quadrilateral, pentagon, hexagon |
| An open, almost straight stroke | **Line** (nearly horizontal or vertical lines become exactly horizontal or vertical) |
| A few open straight segments | The same segments, straightened |

- It works for one stroke only: after that, the pen draws normally again. Pick Shape again for the next one.
- Taps don't count, so a tap doesn't use it up. Tap the label or press Esc to cancel.
- If the stroke doesn't look like any shape (a scribble, handwriting), it is kept as it is and a notice tells you.
- One undo (Ctrl+Z or swipe left) brings back your hand-drawn stroke.
- The shape is a normal Excalidraw element: you can move, resize and recolor it.

### Auto grid

For people who use the **Set Grid** script from Excalidraw's script library (it sets the size of the background grid).

- Every time you open a drawing, the grid is turned on with your size, so you don't have to run the script on every new sheet.
- If the drawing already has the grid on, it is left exactly as it is, size included.
- It only works when the Set Grid script is installed from Excalidraw's script library (it can be anywhere in your Excalidraw script folder). Without it, nothing happens.
- Size and bold line frequency are set in [Settings](#settings) (`autoGrid`), the same two values the script asks for.

Note: turning the grid off in a drawing lasts until you close it. The next time you open it, the grid is turned back on. To stop that, turn off `autoGrid`.

### Function plot

Drawing functions by hand gets old fast. This draws a small, clean plot of a function for you.

![A function plot drawn in Excalidraw](img/function.png)

1. In an Excalidraw drawing, open the command palette (Ctrl+P) and run **Excalidraw QoL: Insert function plot**. You can also give it a hotkey in Settings → Hotkeys, or open it with the pen: long press, then swipe down (see [options mode](#long-press-for-options-swipe-menu)).
2. Type the function in **Function**, for example `sin(x) + x^2/4`.
3. Type the range in **Range**, for example `(-2pi, 2pi)`.
4. Press Enter.

While you type:

- Under the fields, a **preview** shows the formula the way the plugin understood it (for example `1/2x` shows as ½·x, and `log(x)` as ln(x)). If there is a mistake, it tells you what is wrong.
- **Brackets close themselves**: type `(` and you get `()`. Typing `)` steps over the closing one, and Backspace between `()` deletes both. With text selected, `(` wraps it in brackets.
- The **(i)** button next to the title opens the list of everything you can write. Click a line to insert it at the cursor.

![The function plot dialog, with the Function and Range fields and the list of functions open](img/function_plot_menu.png)

The plot appears where your pen or mouse last was (or in the middle of the screen), with:

- the x and y axes (at zero when zero is in view, otherwise on the edge),
- the curve, in your current stroke color,
- labels for x0 and x1, the lowest and highest y, and the function itself. Where a curve would run over a label, the label moves to the other side of its axis.

The function above the plot is written as math, like in the dialog preview: real fractions, raised exponents, square roots, |absolute values|, integrals and sums with their limits, and braces for `if(...)`. It is made of normal Excalidraw texts and lines in the drawing's font and the curve's color, grouped with the plot (no extra files). To get it as you typed it (`y = sin(x)/x`), set `titleStyle` to `"text"` in [Settings](#settings).

![A plot whose title is written as math: a fraction with sin(x) over tan of x raised to a fraction](img/function_lat.png)

To draw several functions on the same axes, separate them with `;`, for example `sin(x); d(sin(x))`. The first one uses your pen color, the others the other preset colors, and each label has the color of its curve.

With several functions you can also:

- **Name them and use them in each other**: `f(x) = x^3 - 3x; g(x) = f(x - 1) + 2`. Names can come in any order, and each function can have its own variable (`h(t) = f(t)^2`). Names are not case sensitive. A function can't use itself, directly or through others.
- **Draw derivatives with `'`**: `f(x) = sin(x); f'(x); f''(x)` draws the function, its first and its second derivative (up to `f'''`). `f'(2x)` is the derivative evaluated at 2x.
- **See where they cross**: every crossing gets a dot with its coordinates, like `(2, 4)`. A curve jumping over another one (an asymptote or a step) is not a crossing. Points where two curves only touch without crossing are usually not found. With more than 10 crossings (for example `sin(x); cos(x)` over a long range) none are marked, to keep the plot readable.

For example `f(x) = x^3 - 3x; f'(x)` on `(-2.5, 2.5)` draws the cubic, its derivative, and the two points where they meet.

![A cubic and its derivative on the same axes, with their two crossings marked](img/function_mult.png)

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
- You can start with `y =` if you like, it is ignored. Starting with a name, like `f(x) =`, names the function (see above): the label then shows `f(x) = ...` instead of `y = ...`.
- Decimals use a dot: `0.5`, not `0,5`.
- The range can be written as `(0, 2pi)`, `x = (0, 2pi)`, `[0, 2pi]` or `0, 2pi`.
- Where the function is not defined (like `sqrt(x)` for negative x) the curve simply stops. Near vertical asymptotes (like `tan(x)` or `1/x`) the very tall parts are cut off.
- A constant (like `int(1, 1, 100)` = 99) is drawn as a horizontal line together with the x axis, labelled with its value.
- If something is wrong, the dialog tells you what and nothing is drawn.

#### 3D surfaces

Use `y` in the function and it becomes a surface `z = f(x, y)`, drawn in 3D in the same dialog:

| You write | Range | You get |
|---|---|---|
| `sin(x) * cos(y)` | `(-pi, pi)` | Waves. One range is used for both x and y. |
| `z = x^2 - y^2` | `x = (-2, 2), y = (-1, 1)` | A saddle, with a different range for y. |
| `f(t) = t^2; exp(-f(x) - f(y))` | `(-2, 2)` | A bump. Named functions can help, only the surface is drawn. |

- The surface is a mesh of small squares, seen from the side and from above. The squares are filled with the background color, so the parts behind are hidden, like when you draw it by hand.
- The three axes run along the back edges of the box, with arrows and the names x, y, z. Under the title you get the ranges of x, y and z.
- `z =` at the start is ignored, like `y =` for curves.
- A 3D surface is drawn alone: write only one function of x and y (plus named helpers). To draw a curve, don't use y.
- Inside `int(...)`, `sum(...)`, `prod(...)` a letter is its own variable, so `int(y, y, 0, x)` is still a curve of x.
- Where the function is not defined (like `sqrt(1 - x^2 - y^2)` outside the circle) the surface has a hole. Very tall spikes are cut off.
- The plot is made of many elements (24 × 24 squares, by default), grouped together. Size, mesh, and viewing angle are in [Settings](#settings) (`plot3d`).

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
- The last brush, size and opacity of the [brush slider](#brush-slider) are not settings: the plugin keeps them in its own `data.json`, in the same folder.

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

### `optionsMode`

| Setting | Default | What it does |
|---|---|---|
| `enabled` | `true` | Turn the long press (options mode) on or off. |
| `longPressMs` | `500` | How long to hold the pen before options mode starts. |
| `maxMovementPx` | `8` | How much the pen can move while holding. Moving more is a normal stroke. |
| `swipePx` | `30` | How far the pen has to move before a swipe counts and its direction is chosen. |
| `undoStepPx` | `35` | When swiping left or right, one more undo/redo every this many px. |

Up to version 1.6 `longPressMs` and `maxMovementPx` were in `colorMenu`: they are moved here automatically.

### `colorMenu`

| Setting | Default | What it does |
|---|---|---|
| `enabled` | `true` | Swiping up in options mode opens the colors. Set to `false` to turn that off. |
| `arcRadiusPx` | `70` | Minimum radius of the half circle of colors. With many colors it grows so the circles don't overlap. |
| `arcFromDeg` | `165` | Where the half circle starts (left side). 180 is level with the pen tip. |
| `arcToDeg` | `15` | Where the half circle ends (right side). 0 is level with the pen tip. |
| `swatchSizePx` | `38` | Diameter of each color circle. |

### `commandMenu`

| Setting | Default | What it does |
|---|---|---|
| `enabled` | `true` | Swiping down in options mode opens the tools menu. Set to `false` to turn that off. |

### `straightLine`

| Setting | Default | What it does |
|---|---|---|
| `enabled` | `true` | Turn "hold to straighten" on or off. |
| `holdMs` | `700` | How long to keep the pen still at the end of the stroke. |
| `stillPx` | `5` | The pen counts as still while it moves less than this. |
| `minLengthPx` | `20` | Only strokes that got farther than this from where they started are straightened. |
| `shapes` | `true` | A stroke that comes back to its start and looks like a shape (circle, rectangle, triangle...) becomes that shape. Off: always a straight line. |

### `twoFingerTap`

| Setting | Default | What it does |
|---|---|---|
| `enabled` | `true` | Turn the two finger tap (undo) on or off. |
| `maxDurationMs` | `300` | From the first finger touching to the last one lifting. |
| `maxGapMs` | `150` | Max time between the two fingers touching. |
| `maxMovementPx` | `12` | Max movement of each finger. Moving more is a pinch or a pan. |

### `brushSlider`

| Setting | Default | What it does |
|---|---|---|
| `enabled` | `true` | Turn the brush slider on or off. |
| `min` | `1` | Value at the bottom of the slider (written below it). |
| `max` | `100` | Value at the top (written above it). |
| `default` | `50` | Where the slider starts the first time (or always, with `remember` off). |
| `remember` | `true` | Remember the last brush, size and opacity, also after closing Obsidian. They are kept in the plugin's `data.json`, not in `settings.json`. |
| `minWidth` | `0.25` | Excalidraw stroke width at the bottom. For comparison, the pen buttons are 0.25, 0.5, 1, 2, 4. |
| `maxWidth` | `8` | Excalidraw stroke width at the top. |
| `heightPct` | `45` | Height of the slider, % of the drawing height. |
| `leftPx` | `16` | Distance from the left edge of the drawing. |
| `hideStrokeButtons` | `true` | Hide Excalidraw's stroke width buttons while the slider is shown. |
| `opacity.enabled` | `true` | Show the opacity slider below the size slider. |
| `opacity.min` | `10` | Opacity (%) at the bottom. |
| `opacity.max` | `100` | Opacity (%) at the top. |
| `opacity.default` | `100` | Where it starts the first time (or always, with `remember` off). |
| `opacity.heightPct` | `22` | Height of the opacity slider, % of the drawing height. |
| `opacity.hideOpacitySlider` | `true` | Hide Excalidraw's opacity slider while this one is shown. |
| `brushes` | all ten | The brushes in the menu, in order: `pen`, `fineliner`, `pencil`, `fountain`, `brush`, `calligraphy` (Tapered), `marker`, `highlighter`, `smooth` (Steady), `outline`. |

### `shapes`

| Setting | Default | What it does |
|---|---|---|
| `roughness` | `0` | Look of the shapes and straightened lines: `0` clean lines, `1` hand-drawn, `2` very hand-drawn (Excalidraw's "sloppiness"). |
| `widthScale` | `2` | Line width of the shape (and of the straightened line) = pen width × this. Excalidraw draws pen ink about twice as thick as shape lines with the same width, so 2 makes them look alike. |

### `autoGrid`

| Setting | Default | What it does |
|---|---|---|
| `enabled` | `true` | Turn the grid on in every drawing you open. Needs the Set Grid script. |
| `size` | `20` | Grid size, in drawing units (the script's "Grid size?"). |
| `majorFrequency` | `5` | A bold line every this many lines (the script's "Major grid frequency"). |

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
| `intersections` | `true` | With several curves, mark where they cross with a dot and the coordinates. |
| `maxIntersections` | `10` | If there are more crossings than this, none are marked. |
| `titleStyle` | `"formatted"` | How the function is written above the plot: `"formatted"` as math (fractions, exponents, roots), `"text"` as you typed it. Also for 3D surfaces. |

### `plot3d`

3D surfaces use the `functionPlot` settings for labels, font, axes and arrows, plus these:

| Setting | Default | What it does |
|---|---|---|
| `sizePx` | `260` | Width of the 3D plot on screen. |
| `grid` | `24` | Squares per side of the mesh. More is finer but heavier (the plot has grid × grid elements). |
| `azimuthDeg` | `35` | Turns the surface around the vertical axis. |
| `elevationDeg` | `28` | How much from above you look at it: 0 from the side, 90 from the top. |
| `zAspect` | `0.6` | Height of the box compared to its width. |
| `meshWidthPx` | `1` | Thickness of the mesh lines on screen. |

## License

Released under the [MIT License](LICENSE).

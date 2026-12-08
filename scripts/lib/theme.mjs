// Design tokens for every generated SVG.
// Two palettes (dark = Bloomberg-style amber on near-black, light = "printed terminal"
// on warm paper) plus shared typography / spacing tokens.
//
// Contrast (WCAG 2.x, measured against bg / panel / panelAlt):
//   dark : text 16.0  textDim 7.9  textFaint 5.4/5.1/4.8  amber 9.5  green 10.5  red 6.5  cyan 10.1
//   light: text 15.6  textDim 8.3  textFaint 5.3/5.7/4.9  amber 5.4/5.8/5.0  green 5.5  red 5.8  cyan 6.0
// Every *text* token passes AA (4.5:1) on bg, panel and panelAlt in its own mode.
// amberDim, border, grid and heat[] are for strokes/fills only, never for body text.

export const fontStack =
  'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

/** Shared, mode-independent tokens. */
export const tokens = {
  width: 840,
  fontStack,
  // px, used as font-size in the SVG user space (viewBox units == px at 840 wide)
  fontSizes: { xs: 10, sm: 11.5, md: 13, lg: 15, xl: 19, hero: 26 },
  fontWeights: { regular: 400, medium: 500, bold: 700 },
  lineHeight: 1.45, // multiply by font size for baseline-to-baseline distance
  letterSpacing: { caps: 0.6, normal: 0 }, // px, for uppercase labels
  // Monospace advance width as a fraction of font-size.
  // 0.6 is the planning estimate; real fonts range 0.55 (Consolas) .. 0.62 (some Linux monos).
  charWidth: 0.6,
  charWidthMax: 0.62,
  radius: { outer: 6, panel: 4, chip: 3, key: 2 },
  stroke: 1,
  // 4px rhythm
  spacing: { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 },
  pad: 20, // outer padding inside the frame (left/right)
  headerHeight: 26, // panelHeader strip height
  rowHeight: 22, // standard table / watchlist row
  chipHeight: 20,
  // animation timing (seconds)
  motion: { fast: 0.25, base: 0.45, slow: 0.9, stagger: 0.08, ease: 'cubic-bezier(.2,.7,.2,1)' },
};

export const dark = {
  mode: 'dark',
  bg: '#0A0B0D', // page / frame fill
  panel: '#111317', // cards, panels
  panelAlt: '#171A1F', // zebra rows, hovered/active cells, chip fill
  border: '#262A31', // 1px hairlines
  borderStrong: '#363B44',
  grid: '#15181C', // faint grid / scanline texture
  text: '#ECE7DE',
  textDim: '#A8A39A',
  textFaint: '#8A857D',
  amber: '#FF9E1B', // the brand colour: keys, headings, highlights
  amberDim: '#C27716', // strokes, secondary amber (not for small text on panelAlt)
  amberWash: 'rgba(255,158,27,0.10)', // tinted backgrounds behind amber text
  green: '#3FD68A', // up ticks, success, ✓
  red: '#FF5C5C', // down ticks, errors
  cyan: '#5CC8E0', // sparing accent: links, the "public" marker, cursor
  onAmber: '#0A0B0D', // text drawn on a solid amber fill
  heat: ['#16191D', '#3D2A10', '#7A4A0E', '#C27716', '#FF9E1B'], // empty -> hot
  glow: true, // restrained glow filter allowed in dark only
  heatStroke: false,
  textureOpacity: 0.03, // scanline texture: opacity of 1px `text`-coloured lines
};

export const light = {
  mode: 'light',
  bg: '#F6F1E7', // warm paper
  panel: '#FBF8F2',
  panelAlt: '#EFE7D8',
  border: '#DCD2BF',
  borderStrong: '#C6B9A2',
  grid: '#ECE4D5',
  text: '#1C1914', // ink
  textDim: '#4D463C',
  textFaint: '#6B6256',
  amber: '#9A4D00', // deep amber ink (AA on all paper fills)
  amberDim: '#B86A1E', // strokes / fills only
  amberWash: 'rgba(154,77,0,0.08)',
  green: '#17703A',
  red: '#B3261E',
  cyan: '#0B6478',
  onAmber: '#FBF8F2',
  heat: ['#E6DDCC', '#E2B676', '#CF8B3A', '#A85F14', '#7A3B00'], // level 1 reads on panelAlt too
  glow: false,
  heatStroke: true, // 0.5px amberDim outline on heat cells / bars so level 1 holds on zebra rows
  textureOpacity: 0.025,
};

/**
 * Compact (phone) type scale for the 420-wide variants shown at <= 600px. A 420 viewBox is drawn
 * at ~0.8x on a 390px phone, so 13px is the floor (about 10.5px on screen).
 */
export const compact = {
  width: 420,
  pad: 14,
  fontSizes: { xs: 13, sm: 13, md: 14, lg: 16, xl: 19, hero: 22 },
  headerHeight: 30,
  chipHeight: 22,
};

export const themes = {
  dark: { ...tokens, ...dark },
  light: { ...tokens, ...light },
};

export const MODES = ['dark', 'light'];

export default themes;

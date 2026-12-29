// Looks (Nuzka 4, Overlay studio): one set of colours and styles for every graphic.
//
// A look rides inside the draft theme file as its optional `look` block, so the theme library, its backup, export
// and import keep working unchanged and a saved look is still a valid draft theme for an older Nuzka (which reads
// the draft part and ignores the rest). The block holds what the draft part does not: every shared colour, each
// page's own colours (scene, vs, lower third, scoreboard: broadcast.colours) and the animated background's look.
//
// Picking a look replaces those whole: page colours the look does not set are cleared, so every page follows the
// look's shared colours. That is what makes one click recolour every graphic.

import type { Theme, ThemeColorKey } from './settings';
import { THEME_COLOR_KEYS, THEME_DEFAULTS, sanitizeThemeColor } from './settings';
import type { Background, Broadcast, BroadcastColours, OverlayStyle } from './broadcast';
import { OVERLAY_STYLES, sanitizeColours, sanitizePartialBackground, applyBackgroundPatch } from './broadcast';

export type LookColours = Partial<Record<ThemeColorKey, string>>;

export interface LookPart {
  theme: LookColours;
  colours: BroadcastColours;
  background: Partial<Pick<Background, 'style' | 'palette'>>;
  // The overlay style (shapes, fonts, positions). Left out by looks saved before style looks existed: applying one
  // of those keeps the style on screen.
  style?: OverlayStyle;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

// null = the file has no look block (an older draft theme): applying it then touches only the draft bar.
export function sanitizeLookPart(value: unknown): LookPart | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const source = asRecord(value);
  const raw = asRecord(source.theme);
  const theme: LookColours = {};
  THEME_COLOR_KEYS.forEach((key) => {
    // a colour that is not #rrggbb is left out, never guessed: the page then keeps the colour it has
    const hex = sanitizeThemeColor(raw[key], '');
    if (hex) theme[key] = hex.toLowerCase();
  });
  const { style, palette } = sanitizePartialBackground(source.background);
  const background: LookPart['background'] = {};
  if (style) background.style = style;
  if (palette) background.palette = palette;
  const part: LookPart = { theme, colours: sanitizeColours(source.colours), background };
  const overlayStyle = OVERLAY_STYLES.find((name) => name === source.style);
  if (overlayStyle !== undefined) part.style = overlayStyle;
  return part;
}

export function lookOf(state: { theme: Theme; broadcast: Broadcast }): LookPart {
  const theme: LookColours = {};
  THEME_COLOR_KEYS.forEach((key) => { theme[key] = state.theme[key]; });
  const { style, palette } = state.broadcast.background;
  return {
    theme, colours: JSON.parse(JSON.stringify(state.broadcast.colours)) as BroadcastColours, background: { style, palette },
    style: state.broadcast.style
  };
}

export function applyLookPart(state: { theme: Theme; broadcast: Broadcast }, look: LookPart): void {
  state.theme = { ...state.theme, ...look.theme };
  state.broadcast.colours = JSON.parse(JSON.stringify(look.colours)) as BroadcastColours;
  // "all pages": also drops the same keys from any page's own background, so every page follows
  if (Object.keys(look.background).length) applyBackgroundPatch(state.broadcast, 'all', look.background, false);
  if (look.style !== undefined) state.broadcast.style = look.style;
}

export interface BuiltInLook { id: string; name: string; look: LookPart }

function builtIn(
  id: string, name: string, theme: Record<ThemeColorKey, string>, style: OverlayStyle = '', backdrop?: Background['style']
): BuiltInLook {
  // palette 'theme': the animated backgrounds take the look's own colours
  const background: LookPart['background'] = { palette: 'theme' };
  if (backdrop) background.style = backdrop;
  return { id, name, look: { theme, colours: {}, background, style } };
}

// A built-in look never touches the draft bar's layout editor positions, pictures or sizes. The first five are
// colours on the standard style (picking one also brings back the standard style); the other ten each bring their
// own overlay style (public/css/styles). The draft bar follows through the shared blue, red, text and label.
// Ids are fixed: the app names them (Loc "Look.<id>").
export const BUILT_IN_LOOKS: readonly BuiltInLook[] = [
  builtIn('coral', 'Nuzka Coral', {
    blue: '#4f8df5', red: '#f06464', accent: '#ff6b57', text: '#ffffff', label: '#e0d5d1', teamCard: '#ff6b57', teamCardBg: '#1d1715'
  }),
  builtIn('neon', 'Neon', {
    blue: '#00e5ff', red: '#ff3df2', accent: '#7cff4f', text: '#ffffff', label: '#b8f7ff', teamCard: '#00e5ff', teamCardBg: '#0b0b1e'
  }),
  builtIn('school', 'School colours', {
    blue: '#1d4ed8', red: '#dc2626', accent: '#facc15', text: '#ffffff', label: '#e5e7eb', teamCard: '#1d4ed8', teamCardBg: '#0f172a'
  }),
  builtIn('clean', 'Clean white', {
    blue: '#5b7cfa', red: '#f2545b', accent: '#ffffff', text: '#ffffff', label: '#d1d5db', teamCard: '#ffffff', teamCardBg: '#1f2937'
  }),
  // Nuzka's own first colours, exactly THEME_DEFAULTS: the way back for anyone who liked the old look
  builtIn('classic', 'Nuzka classic', {
    blue: THEME_DEFAULTS.blue, red: THEME_DEFAULTS.red, accent: THEME_DEFAULTS.accent, text: THEME_DEFAULTS.text,
    label: THEME_DEFAULTS.label, teamCard: THEME_DEFAULTS.teamCard, teamCardBg: THEME_DEFAULTS.teamCardBg
  }),
  // Style looks (2026-12-28): new shapes and fonts as well as colours
  builtIn('studio', 'Studio Glass', {
    blue: '#2f6bff', red: '#e5484d', accent: '#ffffff', text: '#ffffff', label: '#d5dae3', teamCard: '#2f6bff', teamCardBg: '#1f2937'
  }, 'studio', 'waves'),
  // text and label stay light on every style look: the pages without a style sheet (standings, VS and the rest)
  // draw them on their usual dark panels; a light style sheet sets its own dark ink
  builtIn('arcade', 'Neon Arcade', {
    blue: '#00e5ff', red: '#ff2bd6', accent: '#b6ff3b', text: '#ffffff', label: '#b8c0e6', teamCard: '#00e5ff', teamCardBg: '#07070f'
  }, 'arcade', 'synthgrid'),
  builtIn('riso', 'Riso Zine', {
    blue: '#2b4bd8', red: '#e0306f', accent: '#ffe28c', text: '#ffffff', label: '#f3eee2', teamCard: '#e0306f', teamCardBg: '#1b1b1b'
  }, 'riso', 'bokeh'),
  builtIn('lacquer', 'Lacquer & Gold', {
    blue: '#3fbfa8', red: '#ec6a4c', accent: '#d8b46a', text: '#f5e6c8', label: '#c9b48a', teamCard: '#d8b46a', teamCardBg: '#170b0b'
  }, 'lacquer', 'aurora'),
  builtIn('hud', 'Tactical HUD', {
    blue: '#5cc8ff', red: '#ff7a59', accent: '#ffc24b', text: '#ffffff', label: '#b9c7bd', teamCard: '#7dffa1', teamCardBg: '#080c0a'
  }, 'hud', 'hexpulse'),
  // The second five (2026-12-29)
  builtIn('swiss', 'Swiss Block', {
    blue: '#0047ff', red: '#e8261b', accent: '#ffe600', text: '#ffffff', label: '#f2f2ee', teamCard: '#0047ff', teamCardBg: '#000000'
  }, 'swiss', 'speedlines'),
  builtIn('ink', 'Ink & Brush', {
    blue: '#27406b', red: '#c0392b', accent: '#c0392b', text: '#f1ead9', label: '#c9bfa9', teamCard: '#27406b', teamCardBg: '#1a1a1a'
  }, 'ink', 'waves'),
  builtIn('pixel', 'Pixel Quest', {
    blue: '#3fa9f5', red: '#ff5c5c', accent: '#ffd23f', text: '#f4f4f4', label: '#c9cdf0', teamCard: '#ffd23f', teamCardBg: '#141a46'
  }, 'pixel', 'bokeh'),
  builtIn('chrome', 'Chrome Y2K', {
    blue: '#4aa8ff', red: '#ff5fa2', accent: '#c6ff7a', text: '#ffffff', label: '#d9dde5', teamCard: '#4aa8ff', teamCardBg: '#1b1640'
  }, 'chrome', 'aurora'),
  builtIn('comic', 'Comic Panel', {
    blue: '#1f6fe5', red: '#e3262f', accent: '#ffe14d', text: '#ffffff', label: '#fff6d6', teamCard: '#ffe14d', teamCardBg: '#111111'
  }, 'comic', 'speedlines')
];

export function findBuiltInLook(id: unknown): BuiltInLook | undefined {
  return BUILT_IN_LOOKS.find((l) => l.id === id);
}

// What the look buttons show: the two sides and the accent.
export function swatchesOf(look: LookPart | null): string[] {
  if (!look) return [];
  return (['blue', 'red', 'accent'] as const).map((key) => look.theme[key] || THEME_DEFAULTS[key]);
}

// Does the page show exactly this look? Every shared colour the look sets is in place and no page has a colour of
// its own the look does not, and the overlay style is the look's when it names one. Sizes, fonts and the draft
// layout editor's positions are not compared.
export function showsLook(state: { theme: Theme; broadcast: Broadcast }, look: LookPart): boolean {
  const sameTheme = (Object.keys(look.theme) as ThemeColorKey[]).every((key) => state.theme[key].toLowerCase() === look.theme[key]);
  if (look.style !== undefined && state.broadcast.style !== look.style) return false;
  return sameTheme && JSON.stringify(sanitizeColours(state.broadcast.colours)) === JSON.stringify(sanitizeColours(look.colours));
}

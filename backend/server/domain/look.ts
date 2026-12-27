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
import type { Background, Broadcast, BroadcastColours } from './broadcast';
import { sanitizeColours, sanitizePartialBackground, applyBackgroundPatch } from './broadcast';

export type LookColours = Partial<Record<ThemeColorKey, string>>;

export interface LookPart {
  theme: LookColours;
  colours: BroadcastColours;
  background: Partial<Pick<Background, 'style' | 'palette'>>;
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
  return { theme, colours: sanitizeColours(source.colours), background };
}

export function lookOf(state: { theme: Theme; broadcast: Broadcast }): LookPart {
  const theme: LookColours = {};
  THEME_COLOR_KEYS.forEach((key) => { theme[key] = state.theme[key]; });
  const { style, palette } = state.broadcast.background;
  return { theme, colours: JSON.parse(JSON.stringify(state.broadcast.colours)) as BroadcastColours, background: { style, palette } };
}

export function applyLookPart(state: { theme: Theme; broadcast: Broadcast }, look: LookPart): void {
  state.theme = { ...state.theme, ...look.theme };
  state.broadcast.colours = JSON.parse(JSON.stringify(look.colours)) as BroadcastColours;
  // "all pages": also drops the same keys from any page's own background, so every page follows
  if (Object.keys(look.background).length) applyBackgroundPatch(state.broadcast, 'all', look.background, false);
}

export interface BuiltInLook { id: string; name: string; look: LookPart }

function builtIn(id: string, name: string, theme: Record<ThemeColorKey, string>): BuiltInLook {
  // palette 'theme': the animated backgrounds take the look's own colours
  return { id, name, look: { theme, colours: {}, background: { palette: 'theme' } } };
}

// Colours only: a built-in look never touches the draft bar's layout, pictures or sizes. The draft bar follows
// through the shared blue, red, text and label. Ids are fixed: the app names them (Loc "Look.<id>").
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
  })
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
// its own the look does not. Sizes, fonts and the draft layout are not compared: a look is about colour.
export function showsLook(state: { theme: Theme; broadcast: Broadcast }, look: LookPart): boolean {
  const sameTheme = (Object.keys(look.theme) as ThemeColorKey[]).every((key) => state.theme[key].toLowerCase() === look.theme[key]);
  return sameTheme && JSON.stringify(sanitizeColours(state.broadcast.colours)) === JSON.stringify(sanitizeColours(look.colours));
}

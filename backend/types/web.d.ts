// สัญญาของสคริปต์ฝั่งเบราว์เซอร์
//
// public/js/ เป็นสคริปต์แบบคลาสสิก ไม่มี import/export และแชร์ scope กันทั้งหน้า
// ไฟล์นี้จึงเป็นที่ประกาศว่า "ของกลาง" ตัวไหนมีอะไรบ้าง
// ตัวตรวจชนิดอ่านไฟล์นี้แล้วรู้ว่า window.RovClient มีอะไร และไม่มีอะไร
//
// สำคัญ: ห้ามประกาศตัวแปรที่แต่ละหน้าต้อง destructure เอง (เช่น controlToken)
// ไว้เป็น global ที่นี่ ไม่งั้นจะกลบบั๊กชนิดเดียวกับที่ Phase 3 เคยเจอ
// ตอนนั้น tournament.js อ้าง controlToken โดยไม่ได้ดึงออกมาจาก window.RovClient
// ถ้าไฟล์นี้ประกาศ controlToken ไว้ ตัวตรวจจะเงียบ แล้วบั๊กเดิมก็หลุดไปอีกรอบ

// เสียงเอฟเฟกต์ของ overlay (public/js/overlay-sfx.js)
//
// ประกาศเป็น global ไม่ใช่แค่บน Window เพราะ overlay.js เรียกชื่อตรงๆ
// แบบเดียวกับ io() ไม่ได้ดึงออกมาจาก window เหมือน RovClient
interface RovSfxApi {
  enabled: boolean;
  /** เล่นเสียงของเหตุการณ์หนึ่ง เงียบไว้จนกว่าจะ arm() */
  play(name: 'pick' | 'ban' | 'timer'): void;
  /** ปลดล็อกเสียง เรียกหลังวาด state ก้อนแรกเสร็จ */
  arm(): void;
  /** กลืนเสียงของอัปเดตนี้ทิ้ง ใช้ตอนกระดานมาทั้งกระดาน เช่นสลับรอบ */
  disarm(): void;
  /** ตั้งระดับเสียงต่อเหตุการณ์ จาก state.sfx */
  setLevels(levels: unknown): void;
  /** เล่นทันทีไม่สน arm: ปุ่ม Test on stream ในแอพ (S1) */
  test(name: unknown): void;
  /** โหลดเสียงใหม่จาก /api/sounds หลัง soundsChanged */
  reload(): Promise<void>;
  /** รายงานตัวทาง socket ทุกครั้งที่ต่อติด */
  connect(socket: { emit: (event: string, payload?: unknown) => unknown }): void;
}
declare const RovSfx: RovSfxApi;

// ระบบสองภาษา (public/js/lib/i18n.js)
//
// t() เป็น global เหมือน io() ไม่ได้ดึงออกมาจาก window เพราะทุกหน้าเรียกใช้ตรงๆ
// ค่าที่สองคือข้อความอังกฤษต้นฉบับ ถ้าไม่ส่งมาจะใช้กุญแจเป็นข้อความแทน
interface RovI18nApi {
  readonly lang: string;
  t(key: string, english?: string): string;
  tf(key: string, values?: Record<string, string | number>, english?: string): string;
  apply(root?: ParentNode | null): void;
  set(lang: string): void;
  onChange(fn: (lang: string) => void): void;
}
declare const RovI18n: RovI18nApi;
declare function t(key: string, english?: string): string;
declare function tf(
  key: string,
  values?: Record<string, string | number>,
  english?: string
): string;

// socket.io client ที่มาจาก /socket.io/socket.io.js
declare function io(options?: any): RovSocket;

interface RovSocket {
  connected: boolean;
  on(event: string, handler: (...args: any[]) => void): void;
  emit(event: string, ...args: any[]): void;
}

interface RovPlayerRows {
  // position = slug ของเลน ('' คือยังไม่ได้เลือก) ดู server/domain/position.ts
  read(): { name: string; position: string; isCaptain: boolean }[];
  clear(): void;
  focusFirst(): void;
}

interface RovClientApi {
  controlToken: string;
  socket: RovSocket;
  withToken(url: string): string;
  absoluteUrl(path: string): string;
  fetchJson(url: string, options?: RequestInit): Promise<any>;
  showToast(message: string, type?: 'green' | 'blue' | 'red'): void;
  goBack(): void;
  confirmBox(options: {
    title: string;
    body: string | string[];
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
  }): Promise<boolean>;
}

interface RovTournamentUiApi {
  /** ถามยืนยันแล้วลบถาวร คืน true เมื่อลบไปแล้วจริง */
  confirmAndDelete(tournament: { id: string; name: string }): Promise<boolean>;
}

interface RovObsSourcesApi {
  SOURCES: {
    name: string; path: string; size: string;
    sfx?: boolean; perTournament?: boolean;
    /** พารามิเตอร์ประจำตัวของซอร์ส เช่น ['mode=pick'] */
    query?: string[];
  }[];
  /** วาดรายการ URL ของ browser source ลงใน container ที่ให้มา */
  render(container: HTMLElement | null, options?: { tournamentId?: string }): void;
  copyUrl(url: string): Promise<void>;
}

interface RovTeamUiApi {
  ROSTER_SIZE: number;
  LOGO_MAX_BYTES: number;
  badge(text: string, cls?: string): HTMLSpanElement;
  buildPlayerRows(
    container: HTMLElement,
    players: any[] | null | undefined,
    captainGroup: string
  ): RovPlayerRows;
  logoImage(team: any): HTMLElement;
  sendLogo(teamId: string, file: File): Promise<any>;
  hiddenFilePicker(onPick: (file: File | null) => void): HTMLInputElement;
  on(id: string, event: string, handler: (event: any) => void): HTMLElement | null;
}

interface RovHotkeyUtilsApi {
  MODIFIER_CODES: any;
  DEFAULTS: any;
  ACTIONS: any;
  isModifierBinding(binding: any): boolean;
  codeLabel(code: string): string;
  bindingLabel(binding: any): string;
  matchesBinding(event: any, binding: any): boolean;
  sameBinding(a: any, b: any): boolean;
  bindingFromEvent(event: any): any;
}

/** รูปฮีโร่ของกราฟิกออกอากาศ: เลือกไอคอน/รูปเต็ม และทางถอยเมื่อไฟล์หาย */
interface RovHeroArtApi {
  iconUrl(hero: string): string;
  fullUrl(hero: string): string;
  /** วาดลงช่องที่ใช้ background-image */
  paint(element: HTMLElement | null, hero: string | null): void;
  /** สร้าง <img> พร้อมทางถอย onGone ถูกเรียกเมื่อไม่มีทั้งสองไฟล์ */
  image(hero: string, className?: string, onGone?: (img: HTMLImageElement) => void): HTMLImageElement;
}

/** ของที่กราฟิกออกอากาศทุกหน้าใช้ร่วมกัน (public/js/lib/overlay-common.js) */
interface RovOverlayApi {
  /** อ่านตัวเลขจาก URL ค่าที่อ่านไม่ออกตกไปที่ fallback ไม่ใช่ที่ min */
  intParam(params: URLSearchParams, name: string, fallback: number, min: number, max: number): number;
  /** ข้อความสถานะกลางกระดาน ส่งค่าว่างเพื่อซ่อน */
  note(message: string | null | undefined): void;
}

/** ตัวช่วยร่วมของฉากเต็มจอ VS lower third และสกอร์บอร์ด (public/js/lib/overlay-broadcast.js) */
interface RovBroadcastApi {
  applyTheme(theme: any): void;
  applyFontMode(fonts: any, scene: string): void;
  coloursFor(state: any, scene: string): any;
  logoUrl(teamKey: string, logo: any): string;
  setLogo(img: HTMLImageElement | null, url: string): void;
  /** true ถ้าข้อความเปลี่ยนจริง */
  setText(el: HTMLElement | null, value: unknown): boolean;
  bump(el: HTMLElement): void;
  fitHeadline(el: HTMLElement | null, maxWidth: number): void;
  createBackground(canvas: HTMLCanvasElement | null): (background: any, theme: any) => void;
  backgroundFor(broadcast: any, scene: string): any;
  secondsLeft(countdown: any, now: number): number | null;
  formatClock(totalSeconds: number): string;
  leader(state: any, bestOf?: number): { key: string; team: any } | null;
}

// overlay-layout.js ส่งก้อนนี้ให้ไฟล์ตัวแก้ทั้งสี่ (panel → history → guides → selection) ตามลำดับ
// layout กับ dragKey ถูกแทนค่าทั้งก้อนในไฟล์หลัก จึงอ่านเขียนผ่าน getter/setter ไม่ใช่สำเนา
interface RovLayoutEditorContext {
  body: HTMLElement;
  scene: string;
  th: boolean;
  style: HTMLStyleElement;
  parts(): HTMLElement[];
  partByKey(key: string): HTMLElement | null;
  depthOf(el: HTMLElement): number;
  entryOf(key: string): any;
  isDefault(entry: any): boolean;
  applyPart(el: HTMLElement, entry: any, override?: any): void;
  groupFx(key: string, override?: any): { dx: number; dy: number; k: number; h: boolean } | null;
  groupOfKey(key: string): string | undefined;
  stageHost(): HTMLElement | null;
  hasLook(tx: any): boolean;
  refreshText(): void;
  applyAll(): void;
  releaseClipped(): void;
  layout: Record<string, any>;
  dragKey: string | null;
  /** key ของชิ้นที่เลือกอยู่ */
  selected: string | null;
  drag: any;
  undoStack: any[];
  /** เปิดด้วย &mode=easy: ตัวแก้แบบง่าย (คลิกเลือก ไม่ลาก) */
  easy: boolean;
  /** ที่ไฟล์ตัวแก้ใส่ไว้ให้กัน เช่น T, $, refreshPanel, change, select */
  [name: string]: any;
}

interface Window {
  RovClient: RovClientApi;
  RovI18n: RovI18nApi;
  RovSfx: RovSfxApi;
  /** obs-browser ฝังไว้ให้เฉพาะตอนหน้าถูกเปิดเป็น browser source ใน OBS */
  obsstudio?: { pluginVersion?: string; [key: string]: unknown };
  /** ชื่อเก่าของ AudioContext ยังต้องรองรับเผื่อ CEF รุ่นเก่าใน OBS */
  webkitAudioContext?: typeof AudioContext;
  RovTeamUI: RovTeamUiApi;
  RovTournamentUI: RovTournamentUiApi;
  RovObsSources: RovObsSourcesApi;
  RovHeroArt: RovHeroArtApi;
  RovOverlay: RovOverlayApi;
  RovBroadcast: RovBroadcastApi;
  /** public/js/lib/motion-core.js */
  MotionCore: any;
  HotkeyUtils: RovHotkeyUtilsApi;
  /** overlay-layout.js: วัดขนาดโดยไม่นับชิ้นที่ถูกลากย้าย; editor: ไฟล์ตัวแก้ overlay-layout-*.js ลงชื่อไว้ให้ overlay-layout.js เรียก */
  RovLayout?: {
    measuring: boolean;
    asDesigned<T>(fn: () => T): T;
    editor?: Record<'panel' | 'history' | 'guides' | 'selection' | 'easy', (L: RovLayoutEditorContext) => void>;
  };
  /** overlay-style-editor.js: แท็บ Style ของตัวแก้ layout */
  RovStyleEditor?: {
    mount(box: HTMLElement, ctx: { scene: string; th: boolean }): void;
    fontLists(): Promise<{ bundled: string[]; imported: { family: string; name: string; thai: boolean | null }[]; installed: { family: string; thai: boolean }[] }>;
    pages: Record<string, { colours: string[]; own?: boolean }>;
  };
  RovFonts?: { stack(family: string): string; declare(family: string): void };
  /** overlay-size.js: ย่อตัวหนังสือให้พอดีกล่อง */
  RovFitText?: (el: HTMLElement | null, min?: number) => void;
  // overlay-size.js ตั้งไว้ให้หน้าอื่นเรียก
  applyOverlaySize(size: string): void;
  reapplySkin(): void;
  __lastSkin: any;
  __lastTextureState: any;
}

// สมบัติที่โค้ดแปะไว้บน DOM node เอง
//
// ไม่ใช่ของมาตรฐาน แต่เป็นวิธีที่หน้าเว็บใช้ผูกตัวจับเวลาไว้กับ element
// ประกาศไว้ตรงนี้เพื่อให้ตัวตรวจรู้จัก และเพื่อให้มีที่เดียวที่บอกว่ามีอะไรบ้าง
interface HTMLElement {
  /** ตัวจับเวลาซ่อน toast (lib/app-client.js) */
  _t?: ReturnType<typeof setTimeout>;
  /** ตัวจับเวลาสำรองของอนิเมชัน เผื่อ animationend ไม่ยิง (overlay.js, result.js) */
  _animTimer?: ReturnType<typeof setTimeout>;
  /** handler ที่ผูกไว้กับช่องกรอกฮีโร่ (control.js) */
  _onCommit?: (...args: any[]) => void;
}

// ส่วนของ RovClient ที่ใช้ทำ real-time sync
interface RovDataChange {
  topic: 'teams' | 'tournaments' | 'roster' | 'matches' | 'games' | 'live';
  tournamentId?: string | null;
  teamId?: string | null;
}
interface RovClientApi {
  onDataChange(handler: (change: RovDataChange) => void): void;
  isEditingWithin(root: Element | null): boolean;
  deferWhileEditing(root: Element | null, run: () => void): void;
}

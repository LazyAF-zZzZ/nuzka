const socket = io();

// Connect to server
socket.on('connect', () => {
    console.log('Connected to server');
    // รายงานตัวทุกครั้งที่ต่อติด เซิร์ฟเวอร์ลืมหน้านี้ไปตอนหลุด (S1, overlay-sfx.js)
    RovSfx.connect(socket);
});

// ไฟล์เสียงหรือโหมดของช่องเปลี่ยน: โหลดใหม่ OBS ไม่ต้อง refresh
socket.on('soundsChanged', () => RovSfx.reload());

// "Test on stream" ในแอพ มีเสียงเฉพาะหน้า ?sfx=1
socket.on('sfx:test', (payload) => RovSfx.test(payload && payload.name));

// Update overlay when state changes
socket.on('stateUpdate', (state) => {
    updateOverlay(state);
});

function imageUrl(folder, name) {
    if (!name || typeof name !== 'string') return '';
    return `images/${folder}/${encodeURIComponent(name)}.png`;
}

const LOGO_FILES = { teamBlue: 'blue-team', teamRed: 'red-team' };

// ไอคอนตำแหน่ง (เลน) ที่อยู่เป็นพื้นหลังของช่องพิค
//
// ชื่อไฟล์มาจาก slug ที่เซิร์ฟเวอร์กรองมาแล้วเท่านั้น (ดู server/domain/position.ts)
// state ส่งมาได้แค่ห้าค่านี้หรือค่าว่าง จึงไม่มีทางที่ข้อความจากผู้ใช้จะกลายเป็น path
//
// ชั้นของไอคอนถูกสร้างจาก JS ไม่ได้ใส่ไว้ใน overlay.html / overlay-1440.html
// เพราะสองหน้านั้นมีช่องพิคหน้าละสิบช่อง การแก้มาร์กอัปสองไฟล์ยี่สิบจุด
// แล้ววันหลังลืมแก้ที่ใดที่หนึ่ง คือรูปแบบความผิดพลาดที่ไฟล์ team-ui.js ตั้งใจเลี่ยงอยู่แล้ว
// ทั้งสองหน้าโหลด overlay.js ตัวเดียวกัน แก้ที่นี่ที่เดียวจึงครบทั้งคู่
const POSITION_SLUGS = ['jungle', 'carry', 'midlane', 'offlane', 'support'];

function positionIconUrl(position) {
    if (!POSITION_SLUGS.includes(position)) return '';
    return `images/positions/${position}.png`;
}

// วางไอคอนไว้ใต้ .hero-image ของช่องนั้น
//
// ไม่แตะ background ของ .pick-slot เอง เพราะ CSS ตั้งไล่เฉดสีประจำฝั่งไว้ตรงนั้น
// (.blue-team .pick-slot / .red-team .pick-slot) การเขียนทับด้วย inline style
// จะกินเฉดสีทีมหายไปทั้งช่อง จึงใช้ element ของตัวเองซ้อนเป็นชั้นแทน
function renderPositionIcon(slot, position) {
    const url = positionIconUrl(position);

    let layer = slot.querySelector('.position-icon');
    if (!url) {
        if (layer) layer.remove();
        return;
    }

    if (!layer) {
        layer = document.createElement('div');
        layer.className = 'position-icon';
        // ต้องเป็นลูกคนแรก .hero-image เป็น position: relative จึงวาดทับชั้นนี้เสมอ
        slot.insertBefore(layer, slot.firstChild);
    }

    // แตะ src เฉพาะตอนเปลี่ยนจริง state ถูกส่งมาทุกวินาทีตอนจับเวลา
    // การเขียน background-image ซ้ำทุกครั้งทำให้ภาพกระพริบบนอากาศ (กฎเดียวกับโลโก้ทีม)
    if (layer.dataset.position === position) return;
    layer.dataset.position = position;
    layer.style.backgroundImage = `url("${url}")`;
}

// THEME ----------------------------------------------------------------
// Maps state.theme onto the CSS custom properties declared in :root.
// Values are written on <html> so they override the stylesheet without it
// needing to know anything about the Design page.
//
// Colours arrive validated as #rrggbb from the server, numbers clamped -
// nothing here is interpolated into CSS without having passed that.
/** @type {Record<string, [string, (v: any) => string]>} */
const THEME_VARS = {
    blue: ['--ov-blue', (v) => v],
    red: ['--ov-red', (v) => v],
    accent: ['--ov-accent', (v) => v],
    text: ['--ov-text', (v) => v],
    label: ['--ov-silver', (v) => v],
    // ใช้จริงที่หน้ารายชื่อทีม (overlay-teams.css) ไม่ใช่ที่กระดานดราฟต์
    // แต่เป็นสีของธีมเหมือนกัน จึงต้องมี token กับค่าเริ่มต้นครบชุดเหมือนตัวอื่น
    teamCard: ['--ov-team-card', (v) => v],
    teamCardBg: ['--ov-team-card-bg', (v) => v],
    typeCaption: ['--ov-type-caption', (v) => `${v}px`],
    typePlayer: ['--ov-type-player', (v) => `${v}px`],
    typeTournament: ['--ov-type-tournament', (v) => `${v}px`],
    typeTitle: ['--ov-type-title', (v) => `${v}px`],
    typeScore: ['--ov-type-score', (v) => `${v}px`],
    typeTimer: ['--ov-type-timer', (v) => `${v}px`],
    logoSize: ['--ov-logo-size', (v) => `${v}px`],
    logoInset: ['--ov-logo-inset', (v) => `${v}px`],
    teamCardRadius: ['--ov-team-card-radius', (v) => `${v}px`]
};

// rgb() needs the channels separately for the borders that use alpha
function hexToRgbTriplet(hex) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    return m ? `${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}` : null;
}

function applyTheme(theme) {
    if (!theme || typeof theme !== 'object') return;
    const root = document.documentElement;

    Object.entries(THEME_VARS).forEach(([key, [prop, format]]) => {
        const value = theme[key];
        if (value === undefined || value === null || value === '') return;
        root.style.setProperty(prop, format(value));
    });

    const blueRgb = hexToRgbTriplet(theme.blue);
    const redRgb = hexToRgbTriplet(theme.red);
    if (blueRgb) root.style.setProperty('--ov-blue-rgb', blueRgb);
    if (redRgb) root.style.setProperty('--ov-red-rgb', redRgb);
}

// The first state arrives after the socket connects, which is already a
// frame or two after paint. Setting the hidden class then would play the
// slide-out on a page that should have started off-screen - visible every
// time the OBS source refreshes mid-match. Suppress the transition for
// that one update only.
let overlayVisibleApplied = false;

function applyOverlayVisible(visible) {
    const body = document.body;
    if (overlayVisibleApplied) {
        body.classList.toggle('overlay-hidden', !visible);
        return;
    }

    body.classList.add('no-anim');
    body.classList.toggle('overlay-hidden', !visible);
    void body.offsetWidth; // flush the class change before re-enabling motion
    body.classList.remove('no-anim');
    overlayVisibleApplied = true;
}

// Only touches src when the version actually changes. Reassigning src on
// every state update - and these arrive once a second while the draft
// timer runs - makes the image blink on air in OBS.
// ทีมที่ไม่มีโลโก้: เอาชื่อทีมขึ้นแทนในกล่องเดียวกัน (ผู้ใช้ขอ 2026-09-30)
// ไม่งั้นกล่อง 138px ตรงนั้นว่างเปล่า และกลางจอไม่มีอะไรบอกเลยว่าฝั่งไหนคือทีมไหน
// Fits only when the box just lost its logo or the name changed: this runs on every state update, once a second
// with the draft clock, and each fit measures the name over and over.
function markNoLogo(el, missing) {
    const holder = el && el.parentElement;
    if (!holder) return;
    const was = holder.hasAttribute('data-nologo');
    holder.toggleAttribute('data-nologo', missing);
    const name = /** @type {HTMLElement | null} */ (holder.querySelector('.team-name'));
    if (!missing || !name || !window.RovFitText) return;
    if (was && holder.dataset.fitName === name.textContent) return;
    holder.dataset.fitName = name.textContent || '';
    window.RovFitText(name, 0.5);
}

// Writes only a changed value. The draft clock sends the whole state once a second: rewriting ~20 unchanged texts
// wakes every observer on the page (the watermark's, the layout's) for nothing.
function setText(el, value) {
    const text = String(value ?? '');
    if (el && el.textContent !== text) el.textContent = text;
}
// A style look (css/styles) or a font arriving after the names were fitted changes their width: fit them again
window.addEventListener('rov-fonts', () => document.fonts.ready.then(() => {
    document.querySelectorAll('.team-logo-score[data-nologo] .team-name').forEach((el) => window.RovFitText && window.RovFitText(/** @type {HTMLElement} */ (el), 0.5));
}));

function renderTeamLogo(el, team, logo) {
    if (!el) return;
    const version = logo?.v || 0;
    const ext = logo?.ext || '';

    if (!version || !ext) {
        el.hidden = true;
        el.removeAttribute('src');
        el.dataset.version = '';
        markNoLogo(el, true);
        return;
    }

    // ชื่อไฟล์มาจาก state ไม่ได้เดาจากฝั่ง
    // state บอกเองว่าภาพของทีมนี้อยู่ไฟล์ไหน สลับฝั่งแล้วภาพจึงสลับตาม
    // ไม่มี src (state.json รุ่นก่อน) ก็ถอยไปใช้ชื่อตามฝั่งเหมือนเดิม
    const file = logo?.src || LOGO_FILES[team];

    // src ต้องอยู่ในลายเซ็นด้วย ไม่งั้นสลับฝั่งที่ v กับ ext บังเอิญเท่ากัน
    // จะถูกมองว่า "ไม่มีอะไรเปลี่ยน" แล้วภาพเก่าค้างอยู่
    const stamp = `${version}.${ext}.${file}`;
    if (el.dataset.version === stamp) return;
    el.dataset.version = stamp;

    // If the file is missing the element still holds its 138px box, leaving a
    // hole in the banner on air. State can outlive the file - the images live
    // on disk while the version lives in state.json, so restoring an old state
    // or moving the app between machines can point at art that is not there.
    el.onerror = () => {
        el.hidden = true;
        el.dataset.version = '';
        markNoLogo(el, true);
    };
    el.src = `images/team-logos/${file}.${ext}?v=${version}`;
    el.hidden = false;
    markNoLogo(el, false);
}

// "Saigon Phantom VS PSG Esports : GAME 5 [BO5]" -> "GAME 5 · BO5"
// ชื่อทีมอยู่ที่โลโก้หรือชื่อในกล่องโลโก้แล้ว ชื่อแมตช์เต็มๆ ยาวจนตกสองบรรทัดในกล่องแคบ
// ชื่อที่ผู้ใช้พิมพ์เองในแมตช์เดี่ยวไม่ตรงรูปแบบนี้ ก็ขึ้นตามที่พิมพ์ไว้
function shortMatchTitle(title) {
    const match = /\bGAME\s*(\d+)\s*\[\s*(BO\d+)\s*\]\s*$/i.exec(title || '');
    return match ? `GAME ${match[1]} · ${match[2].toUpperCase()}` : (title || '');
}

// วินาทีล่าสุดที่เล่นเสียงติ๊กไปแล้ว
//
// เสียงเตือนดังทุกวินาทีในสิบวินาทีสุดท้าย (10, 9, ... , 1) ไม่ใช่ครั้งเดียวตอนข้ามเส้น
// ต้องจำ "วินาทีที่เล่นไปแล้ว" ไม่ใช่แค่ธงว่าอยู่ในช่วงเตือนหรือยัง
// เพราะ state ถูกส่งมาทุกครั้งที่มีอะไรเปลี่ยน ไม่ใช่วินาทีละครั้งเป๊ะๆ
// กด pick ระหว่างนับถอยหลังจะได้ state เพิ่มมาในวินาทีเดียวกัน
// ถ้าเล่นทุกครั้งที่ state มา เสียงจะรัวซ้อนกันตอนคนคุมงานกำลังกรอกดราฟต์
// null = ยังไม่อยู่ในช่วงเตือน หรือเฟสจบไปแล้ว
let lastTickSecond = null;

// "00:09" -> 9. รองรับกรณีส่งมาเป็นวินาทีล้วนด้วย
function timerToSeconds(timer) {
    if (!timer) return 0;
    const parts = String(timer).split(':');
    if (parts.length === 2) {
        const minutes = Number(parts[0]);
        const seconds = Number(parts[1]);
        return Number.isFinite(minutes) && Number.isFinite(seconds) ? minutes * 60 + seconds : 0;
    }
    const asNumber = Number(timer);
    return Number.isFinite(asNumber) ? asNumber : 0;
}

// รอบล่าสุดที่วาดไป ใช้ดูว่าอัปเดตนี้คือการสลับรอบหรือเปล่า
let lastRound = null;

// มีกี่ช่องที่กำลังจะมีฮีโร่ "ใหม่" ในอัปเดตนี้
//
// อ่านจาก dataset.hero ของช่องจริง ซึ่งเป็นตัวเดียวกับที่ updateBans/updatePicks
// ใช้ตัดสินใจว่าจะเล่นเสียงไหม การนับกับการเล่นจึงไม่มีทางเห็นไม่ตรงกัน
function countIncomingHeroes(state) {
    let count = 0;
    ['teamBlue', 'teamRed'].forEach((team) => {
        const side = state[team] || {};
        (side.bans || []).forEach((hero, index) => {
            const slot = /** @type {HTMLElement | null} */ (
                document.querySelector(`.ban-slot[data-team="${team}"][data-index="${index}"]`));
            if (hero && slot && slot.dataset.hero !== hero) count += 1;
        });
        (side.picks || []).forEach((hero, index) => {
            const slot = /** @type {HTMLElement | null} */ (
                document.querySelector(`.pick-slot[data-team="${team}"][data-index="${index}"]`));
            if (hero && slot && slot.dataset.hero !== hero) count += 1;
        });
    });
    return count;
}

// กระดานมาทั้งกระดานพร้อมกันหรือเปล่า
//
// เกิดจริงตอนสลับรอบ: รอบที่ดราฟต์ไว้แล้วจะเด้งมาครบทั้งกระดานในอัปเดตเดียว
// แล้วเสียงพิค/แบนจะดังพร้อมกันสิบกว่าเสียง ดังจนใช้งานจริงไม่ได้
//
// ดูสองอย่าง: เลขรอบเปลี่ยน และจำนวนช่องที่เพิ่งมีฮีโร่ ดราฟต์จริงลงทีละช่อง
// (เฟสพิคคู่ก็ยังพิมพ์ทีละตัว) เกินสองช่องในอัปเดตเดียวแปลว่าโหลดกระดาน ไม่ใช่คนกำลังดราฟต์
function isBoardSwap(state) {
    const round = typeof state.round === 'number' ? state.round : null;
    const roundChanged = lastRound !== null && round !== null && round !== lastRound;
    lastRound = round;
    return roundChanged || countIncomingHeroes(state) > 2;
}

// แอนิเมชันของแถบดราฟต์ (ผู้ใช้ขอ 2026-11-26) เป็นแค่ data-fx-* บน body ส่วนท่าทางจริงอยู่ใน overlay.css
// ชั้นแสงกวาดสร้างจากที่นี่ ไม่ใส่ใน overlay.html กับ overlay-1440.html เหตุผลเดียวกับไอคอนตำแหน่ง
function applyDraftFx(fx) {
    const body = document.body;
    const value = fx || {};
    ['pick', 'ban', 'glow', 'sweep'].forEach((key) => {
        const v = typeof value[key] === 'string' ? value[key] : '';
        const attr = 'fx' + key[0].toUpperCase() + key.slice(1);
        if (body.dataset[attr] !== v) body.dataset[attr] = v;
    });
    const bar = document.querySelector('.pick-section');
    if (bar && !bar.querySelector('.fx-sweep')) {
        const sweep = document.createElement('div');
        sweep.className = 'fx-sweep';
        sweep.setAttribute('aria-hidden', 'true');
        bar.appendChild(sweep);
    }
}

function updateOverlay(state) {
    applyDraftFx(state.draftFx);
    // Update team names
    setText(document.getElementById('blueTeamName'), state.teamBlue.name);
    setText(document.getElementById('redTeamName'), state.teamRed.name);
    // แท็กเป็นชิ้นแยก ไม่แทนที่ชื่อ (ผู้ใช้ขอ) ซ่อนเมื่อปิดไว้หรือทีมไม่มีแท็ก
    [['blueTeamTag', state.teamBlue], ['redTeamTag', state.teamRed]].forEach(([id, team]) => {
        const tagEl = document.getElementById(id);
        if (!tagEl) return;
        const tag = state.draftShowTag && team.tag ? team.tag : '';
        if (tagEl.textContent !== tag) tagEl.textContent = tag;
        tagEl.hidden = !tag;
        // มีแท็ก: ชื่อชิดล่างเหนือแท็กพอดี ระยะชื่อถึงแท็กจึงเท่ากันทั้งสองฝั่ง ไม่ว่าชื่อจะกี่บรรทัด
        // (ผู้ใช้ขอ 2026-09-30) พื้นที่ของชื่อเปลี่ยน จึงต้องย่อชื่อให้พอดีใหม่
        const holder = tagEl.parentElement;
        if (holder && holder.hasAttribute('data-tagged') !== Boolean(tag)) {
            holder.toggleAttribute('data-tagged', Boolean(tag));
            if (holder.hasAttribute('data-nologo') && window.RovFitText) window.RovFitText(holder.querySelector('.team-name'), 0.5);
        }
    });
    
    // Update center team names
    setText(document.getElementById('blueCenterName'), state.teamBlue.name);
    setText(document.getElementById('redCenterName'), state.teamRed.name);

    applyTheme(state.theme);

    // ระดับเสียงมากับ state ปรับจากหน้า Control แล้วมีผลทันทีโดยไม่ต้อง Refresh source
    RovSfx.setLevels(state.sfx);

    // สลับรอบทำให้กระดานทั้งกระดานมาพร้อมกัน ถ้าปล่อยไว้เสียงจะดังรัวทั้งกระดาน
    // ปิดเสียงเฉพาะอัปเดตนี้ แล้ว RovSfx.arm() ท้ายฟังก์ชันจะเปิดกลับให้เอง
    // ต้องเรียกก่อนเสียงนาฬิกาและก่อน updateBans/updatePicks ทั้งหมด
    if (isBoardSwap(state)) RovSfx.disarm();

    // Update team logos
    renderTeamLogo(document.getElementById('blueTeamLogo'), 'teamBlue', state.teamBlue.logo);
    renderTeamLogo(document.getElementById('redTeamLogo'), 'teamRed', state.teamRed.logo);

    // Show / hide the whole banner - CSS slides it off the bottom edge.
    // A class on <body> rather than a display change: the layout stays
    // measured, so OBS never sees the source blank and relayout.
    applyOverlayVisible(state.overlayVisible !== false);

    // Update scores
    setText(document.getElementById('blueScore'), state.teamBlue.score);
    setText(document.getElementById('redScore'), state.teamRed.score);
    
    // Update timer + draft label
    const timerEl = document.getElementById('timer');
    const draftLabelEl = document.getElementById('draftLabel');
    // ดราฟต์จบแล้ว (พิคครบสิบ นาฬิกาหยุด) ตัวเลข 00:00 ค้างอยู่ก็ไม่ได้บอกอะไรคนดู
    // ซ่อนแค่ตัวเลข ช่องยังอยู่ ของที่เหลือในกล่องกลางจึงไม่ขยับ
    const picksDone = [state.teamBlue, state.teamRed].every((t) => t.picks.every(Boolean));
    if (timerEl) timerEl.classList.toggle('draft-done', picksDone && !state.draftRunning);
    if (timerEl) {
        if (state.draftLabel === 'coming soon') {
            setText(timerEl, '');
            timerEl.classList.remove('urgent');
            lastTickSecond = null;
        } else {
            setText(timerEl, state.timer || '');
            const seconds = timerToSeconds(state.timer);
            const urgent = seconds > 0 && seconds <= 10;
            timerEl.classList.toggle('urgent', urgent);

            // ติ๊กหนึ่งครั้งต่อหนึ่งวินาที ตลอดสิบวินาทีสุดท้าย
            //
            // ไม่นับ 0 ตั้งใจ: หน้าจอที่ยังไม่ได้เริ่มจับเวลาก็ขึ้น 00:00 เหมือนกัน
            // ถ้าติ๊กที่ 0 ด้วย การกด RESET MATCH จะมีเสียงเตือนดังขึ้นมาเฉยๆ
            if (urgent && seconds !== lastTickSecond) {
                RovSfx.play('timer');
                lastTickSecond = seconds;
            }
            if (!urgent) lastTickSecond = null;
        }
    }
    if (draftLabelEl) {
        setText(draftLabelEl, state.draftLabel || '');
    }
    
    // Update match info
    if (state.matchInfo) {
        setText(document.getElementById('tournamentName'), state.matchInfo.tournament || 'ROV Premier League');
        setText(document.getElementById('matchTitle'), shortMatchTitle(state.matchInfo.title));
    }
    
    // Update player names
    state.teamBlue.players.forEach((player, index) => {
        setText(document.getElementById(`bluePlayer${index}`), player || `Player ${index + 1}`);
    });
    
    state.teamRed.players.forEach((player, index) => {
        setText(document.getElementById(`redPlayer${index}`), player || `Player ${index + 1}`);
    });
    
    // Update active slots highlight
    updateActiveSlots(state.draftActiveSlots || []);

    // Update bans
    updateBans('teamBlue', state.teamBlue.bans);
    updateBans('teamRed', state.teamRed.bans);
    
    // Update picks
    updatePicks('teamBlue', state.teamBlue.picks, state.teamBlue.positions, state.teamBlue.picksPending);
    updatePicks('teamRed', state.teamRed.picks, state.teamRed.positions, state.teamRed.picksPending);

    // state ก้อนแรกคือ "กระดานตอนนี้" ไม่ใช่ "มีอะไรเพิ่งเกิดขึ้น"
    // ทุก pick/ban ที่มีอยู่แล้วเพิ่งถูกนับเป็นการเปลี่ยนแปลงไปเมื่อกี้
    // ปลดล็อกเสียงหลังจากนั้น เปิด source กลางเกมจะได้ไม่มีเสียงรัวทั้งกระดาน
    RovSfx.arm();
}

function updateActiveSlots(activeSlots) {
    // clear all active classes
    document.querySelectorAll('.ban-slot.active, .pick-slot.active').forEach(el => {
        el.classList.remove('active');
    });

    if (!activeSlots || activeSlots.length === 0) return;

    // slotId format: blueBan0, redPick2, etc.
    activeSlots.forEach(slotId => {
        const m = slotId.match(/^(blue|red)(Pick|Ban)(\d)$/);
        if (!m) return;
        const teamAttr = m[1] === 'blue' ? 'teamBlue' : 'teamRed';
        const type = m[2];   // 'Pick' or 'Ban'
        const idx = m[3];    // '0','1',...

        if (type === 'Ban') {
            const slot = document.querySelector(`.ban-slot[data-team="${teamAttr}"][data-index="${idx}"]`);
            if (slot) slot.classList.add('active');
        } else {
            const slot = document.querySelector(`.pick-slot[data-team="${teamAttr}"][data-index="${idx}"]`);
            if (slot) slot.classList.add('active');
        }
    });
}

// เล่นอนิเมชันครั้งเดียวตอนที่ค่าเปลี่ยนจริงๆ
//
// ห้ามพึ่ง animationend อย่างเดียว OBS จะหยุด browser source ตอนที่ scene
// ไม่ได้ออกอากาศ ทำให้อนิเมชันค้างและ animationend ไม่ยิงเลย
// ถ้าไม่มีตัวสำรอง class จะค้างอยู่ถาวรและไปเล่นผิดจังหวะตอน scene กลับมา
const ANIM_CLEANUP_MS = 1200;

function playOnce(element, className) {
    clearTimeout(element._animTimer);
    element.classList.remove(className);
    void element.offsetWidth; // บังคับ reflow เพื่อให้เริ่มอนิเมชันใหม่ได้
    element.classList.add(className);

    const clear = () => {
        clearTimeout(element._animTimer);
        element.classList.remove(className);
    };

    element.addEventListener('animationend', clear, { once: true });
    element._animTimer = setTimeout(clear, ANIM_CLEANUP_MS);
}

function updateBans(team, bans) {
    bans.forEach((hero, index) => {
        const slot = /** @type {HTMLElement} */ (document.querySelector(`.ban-slot[data-team="${team}"][data-index="${index}"]`));
        if (!slot) return;

        // state ถูกส่งมาทุกวินาทีตอนจับเวลา ถ้าสร้าง img ใหม่ทุกครั้ง
        // รูปจะถูกโหลดใหม่ตลอดและอนิเมชันจะเล่นซ้ำไม่หยุด
        // จึงแตะ DOM เฉพาะตอนฮีโร่เปลี่ยนจริงเท่านั้น
        if (slot.dataset.hero === (hero || '')) return;
        slot.dataset.hero = hero || '';
        if (hero) RovSfx.play('ban');

        const oldImg = slot.querySelector('.ban-icon');
        if (oldImg) oldImg.remove();

        if (!hero) {
            slot.classList.remove('filled');
            return;
        }

        slot.classList.add('filled');
        const img = document.createElement('img');
        img.className = 'ban-icon';
        img.src = imageUrl('heroes-icons', hero);
        // ไม่มีไอคอน ใช้รูปเต็มแทน แต่ถอยได้ครั้งเดียวเท่านั้น
        //
        // ของเดิมชี้ src ไปที่รูปเต็มโดยไม่เปลี่ยน onerror ฮีโร่ที่ไม่มีทั้งไอคอนและ
        // รูปเต็ม (ชื่ออยู่ใน heroes.json แต่ไฟล์หายหรือถูกเปลี่ยนชื่อ) จึงวนขอไฟล์เดิม
        // ไม่มีที่สิ้นสุด เพราะการเขียน src ทับด้วยค่าเดิมก็สั่งให้โหลดใหม่อยู่ดี
        //
        // วัดจริงในเบราว์เซอร์: error 1607 ครั้งใน 2.5 วินาที ราว 640 คำขอต่อวินาที
        // ค้างไว้ตลอดรายการ บนกราฟิกที่ออกอากาศอยู่ และไม่มีอะไรบนจอบอกว่าเกิดอะไรขึ้น
        // สิ่งที่หยุดวงจรคือ "ไม่เขียน src อีก" ไม่ใช่ remove()
        // ภาพที่ถูกถอดออกจาก DOM แล้วยังโหลดต่อได้ตามปกติ ตราบใดที่ยังมีใครถือมันอยู่
        // (เห็นมาแล้วตอนทดสอบ: ถอดออกแล้วมันยิงคำขอต่ออีกสองแสนกว่าครั้ง)
        img.onerror = () => {
            img.onerror = () => img.remove();   // รูปเต็มก็ไม่มี เอาออกแล้วเลิกลอง
            img.src = imageUrl('heroes', hero);
        };
        slot.appendChild(img);
        playOnce(slot, 'just-banned');
    });
}

// โหลดรูปให้เสร็จก่อน แล้วค่อยแสดงพร้อมอนิเมชันในเฟรมเดียวกัน
function showHeroArtWhenReady(slot, heroImage, hero, cssUrl) {
    // onload และ decode() อาจยิงทั้งคู่ ถ้าปล่อยให้เรียกซ้ำ
    // อนิเมชันจะถูกรีสตาร์ทกลางทางและดูสะดุด
    let revealed = false;
    const reveal = () => {
        if (revealed) return;
        revealed = true;
        // ถ้าระหว่างรอ มีการเปลี่ยนฮีโร่อีก ให้ทิ้งผลลัพธ์เก่าไป
        if (slot.dataset.hero !== hero) return;
        heroImage.style.backgroundImage = cssUrl;
        playOnce(slot, 'just-picked');
    };

    const preload = new Image();
    preload.onload = () => {
        // decode() ให้ภาพพร้อมวาดจริงก่อนเฟรมแรกของอนิเมชัน
        if (preload.decode) preload.decode().then(reveal).catch(reveal);
        else reveal();
    };
    preload.onerror = reveal; // รูปหายก็ยังต้องเดินต่อ
    preload.src = imageUrl('heroes', hero);
}

// pending = ช่องที่เลือกฮีโร่ไว้แล้วแต่ยังไม่กดยืนยัน
//
// ระหว่างที่ทีมสลับตัวกันไปมา ภาพบนจอเปลี่ยนตามได้เรื่อยๆ แต่ต้องเงียบสนิท
// และไม่มีอนิเมชัน เสียงพิคคือการประกาศว่า "ล็อกแล้ว" ถ้าดังทุกครั้งที่เปลี่ยนใจ
// มันก็ไม่เหลือความหมายอะไร ตอนกดยืนยันถึงจะเล่นเสียงและอนิเมชันตามปกติ
function updatePicks(team, picks, positions, pending) {
    picks.forEach((hero, index) => {
        const slot = /** @type {HTMLElement} */ (document.querySelector(`.pick-slot[data-team="${team}"][data-index="${index}"]`));
        if (slot) {
            // ไอคอนตำแหน่งอยู่หลังภาพฮีโร่ ช่องที่ยังไม่ถูกเลือกจึงบอกได้ว่าเป็นเลนอะไร
            renderPositionIcon(slot, (positions && positions[index]) || '');
            const heroImage = /** @type {HTMLElement} */ (slot.querySelector('.hero-image'));
            const isPending = Boolean(pending && pending[index]);
            const wasPending = slot.dataset.pending === '1';

            if (hero) {
                slot.classList.add('filled');
                const nextImage = `url("${imageUrl('heroes', hero)}")`;
                const changed = slot.dataset.hero !== hero;
                slot.dataset.hero = hero;
                slot.dataset.pending = isPending ? '1' : '';
                // ชั้น CSS ทำให้ภาพที่ยังไม่ยืนยันเป็นขาวดำและจางลง ดูออกทันทีว่ายังไม่ล็อก
                slot.classList.toggle('pending', isPending);

                if (isPending) {
                    // ยังไม่ยืนยัน: ขึ้นภาพให้เห็นเฉยๆ
                    heroImage.style.backgroundImage = nextImage;
                    return;
                }

                // ยืนยันแล้ว ทั้งสองทาง: เพิ่งเปลี่ยนฮีโร่ในช่องที่ยืนยันอยู่แล้ว
                // หรือเพิ่งกดยืนยันฮีโร่ที่ค้างไว้ (ภาพเดิม แต่ pending หายไป)
                if (changed || wasPending) {
                    RovSfx.play('pick');
                    // รอให้รูปโหลดเสร็จก่อนค่อยเริ่มอนิเมชัน
                    // ไม่งั้นกล่องเปล่าจะขยับก่อน แล้วรูปเด้งขึ้นมากลางทาง
                    // ทำให้ดูสะดุด ถ้ารูปอยู่ใน cache แล้วจะเริ่มทันที
                    showHeroArtWhenReady(slot, heroImage, hero, nextImage);
                    return;
                }
                heroImage.style.backgroundImage = nextImage;
            } else {
                slot.classList.remove('filled');
                slot.classList.remove('pending');
                slot.dataset.hero = '';
                slot.dataset.pending = '';
                heroImage.style.backgroundImage = '';
            }
        }
    });
}

// Handle disconnection
socket.on('disconnect', () => {
    console.log('Disconnected from server');
});

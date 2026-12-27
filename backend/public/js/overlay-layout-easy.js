// The overlay editor's Easy mode (Nuzka 4): pick a look, click a part, change it from one small card.
// Loaded before overlay-layout.js and run by it only when the page is opened with ?edit=1 (OBS never runs it), and
// only does anything with &mode=easy, which the app passes from its app-wide Easy/Pro setting.
//
// Easy hides controls; it does not fork the editor. Every change goes through the same calls Pro uses (change,
// editText, the same socket events and upload routes), so a design made in either mode opens in the other, and an
// Easy control only ever writes the value it shows: Size sets the scale alone, Colour sets one colour.
// No X/Y, no hex codes, no blend modes, and Nuzka's own words never say "source", "scene" or "state" here.
window.RovLayout = window.RovLayout || /** @type {any} */ ({});
window.RovLayout.editor = window.RovLayout.editor || {};
/** @param {RovLayoutEditorContext} L */
window.RovLayout.editor.easy = function (L) {
    if (!L.easy) return;
    const { scene, th, style, partByKey, entryOf, undoStack } = L;
    const change = (...a) => L.change(...a);
    const editText = (...a) => L.editText(...a);
    const select = (...a) => L.select(...a);

    const T = th ? {
        undo: 'ย้อนกลับ', startOver: 'เริ่มใหม่', looks: 'เลือกหน้าตา',
        looksHint: 'สีชุดเดียวกันทุกกราฟิก กดแล้วเปลี่ยนทันที ย้อนกลับได้',
        tip: 'แล้วคลิกอะไรก็ได้บนภาพเพื่อเปลี่ยน ลากรูปมาวางบนภาพเพื่อเพิ่มรูป',
        hint: 'คลิกอะไรก็ได้บนภาพเพื่อเปลี่ยน', picked: 'คุณเลือก', back: 'กลับไปเลือกหน้าตา',
        text: 'ข้อความ', colour: 'สี', everyGraphic: 'เปลี่ยนทุกกราฟิก', thisGraphic: 'เปลี่ยนเฉพาะกราฟิกนี้',
        thisPart: 'เปลี่ยนเฉพาะชิ้นนี้', logoColours: 'ใช้สีจากโลโก้ทีม', noLogo: 'ทีมยังไม่มีโลโก้ ใส่โลโก้ก่อนนะ',
        picture: 'รูป', drop: 'ลากรูปมาวางที่นี่', choose: 'เลือกรูป…', size: 'ขนาด', show: 'แสดงบนจอ',
        reset: 'คืนค่าชิ้นนี้', startOverAsk: 'กลับไปเป็นแบบตอนเปิดหน้าแก้ไขนี้ใช่ไหม ทุกอย่างที่เปลี่ยนตั้งแต่เปิดจะหายไป',
        startOverGone: 'ไม่มีสำเนาตอนเปิดแล้ว ปิดหน้าแก้ไขแล้วเปิดใหม่เพื่อเริ่มสำเนาใหม่',
        lookFailed: 'เปลี่ยนหน้าตาไม่ได้: ', logoFailed: 'ใส่โลโก้ไม่ได้: ', dropHere: 'วางรูปที่นี่',
        swatch: 'สี', current: '(ตอนนี้)'
    } : {
        undo: 'Undo', startOver: 'Start over', looks: 'Pick a look',
        looksHint: 'One set of colours for every graphic. It changes straight away, and Undo takes it back.',
        tip: 'Then click anything on the picture to change it. Drop a picture on it to add one.',
        hint: 'Click anything on the picture to change it', picked: 'You picked', back: 'Back to looks',
        text: 'Text', colour: 'Colour', everyGraphic: 'Changes every graphic', thisGraphic: 'Changes this graphic only',
        thisPart: 'Changes this part only', logoColours: 'Use colours from the team logo', noLogo: 'This team has no logo yet. Add one first.',
        picture: 'Picture', drop: 'Drop a picture here', choose: 'Choose picture…', size: 'Size', show: 'Show on screen',
        reset: 'Reset this part', startOverAsk: 'Go back to how everything looked when you opened the editor? Every change since then goes.',
        startOverGone: 'The copy from when you opened the editor is gone. Close the editor and open it again to start a new one.',
        lookFailed: 'Could not change the look: ', logoFailed: 'Could not add the logo: ', dropHere: 'Drop the picture here',
        swatch: 'Colour', current: '(now)'
    };
    // The built-in looks' names, as the app's Overlay screen shows them (Loc.Studio.cs "Look.<id>")
    const LOOK_NAMES = th
        ? { coral: 'Nuzka ปะการัง', neon: 'นีออน', school: 'สีโรงเรียน', clean: 'ขาวสะอาด', classic: 'Nuzka คลาสสิก' }
        : { coral: 'Nuzka Coral', neon: 'Neon', school: 'School colours', clean: 'Clean white', classic: 'Nuzka classic' };
    const PALETTE = ['#4f8df5', '#22d3ee', '#a78bfa', '#34d399', '#facc15', '#fb923c', '#f06464', '#ffffff'];
    const SIZES = [['S', 0.8], ['M', 1], ['L', 1.25], ['XL', 1.5]];
    const TEAM = { blue: 'teamBlue', red: 'teamRed' };

    // ------------------------------------------------------------ what a part is
    const sideOf = (key) => { const m = /^(blue|red)-|^side-(blue|red)$/.exec(key || ''); return m ? m[1] || m[2] : null; };
    // Text the page fills in from the match: edited where the Control panel edits it, never frozen as wording
    const LIVE_TEXT = {
        'blue-name': { get: (s) => s.teamBlue.name, set: (v) => socket.emit('updateTeamName', { team: 'teamBlue', name: v }), max: 24, required: true },
        'red-name': { get: (s) => s.teamRed.name, set: (v) => socket.emit('updateTeamName', { team: 'teamRed', name: v }), max: 24, required: true },
        'blue-tag': { get: (s) => s.teamBlue.tag || '', set: (v) => socket.emit('updateTeamTag', { team: 'teamBlue', tag: v }), max: 6 },
        'red-tag': { get: (s) => s.teamRed.tag || '', set: (v) => socket.emit('updateTeamTag', { team: 'teamRed', tag: v }), max: 6 },
        tournament: { get: (s) => s.matchInfo.tournament || '', set: (v) => socket.emit('updateMatchInfo', { ...state.matchInfo, tournament: v }), max: 50 },
        'match-title': { get: (s) => s.matchInfo.title || '', set: (v) => socket.emit('updateMatchInfo', { ...state.matchInfo, title: v }), max: 80 }
    };

    // Which colour a part shows. A side, or the accent on the timer and its kin, is a colour every graphic shares
    // (state.theme), so changing it says "changes every graphic". A page with colours of its own (VS, lower third,
    // scoreboard, break screens) that already set this one changes only itself: Easy never clears a Pro-only value.
    // Everything else is the part's own text colour (entry.tx.c).
    function colourTarget(key) {
        const page = (window.RovStyleEditor && window.RovStyleEditor.pages[scene]) || { colours: [] };
        const reads = (k) => page.colours.includes(k);
        const side = sideOf(key);
        const theme = side && reads(side) ? side
            : /^(timer|countdown|vs-mark|winner|event-tab|score-line)$/.test(key) && reads('accent') ? 'accent' : null;
        if (!theme) return { own: true };
        const mine = page.own && state && state.broadcast.colours && state.broadcast.colours[scene];
        return mine && mine[theme] ? { theme, pageOnly: true } : { theme };
    }
    function colourNow(key, target) {
        if (target.own) return (entryOf(key).tx || {}).c || '';
        if (!state) return '';
        if (target.pageOnly) return state.broadcast.colours[scene][target.theme];
        return state.theme[target.theme] || '';
    }

    // ------------------------------------------------------------ the server's view
    /** @type {any} */
    let state = null;
    socket.on('stateUpdate', (s) => { state = s; lookSignature(); refresh(); });
    fetch('/api/state').then((r) => r.json()).then((s) => { if (!state) { state = s; refresh(); } }).catch(() => {});
    const post = (url, body, type) => fetch(url, body ? { method: 'POST', headers: { 'content-type': type || 'application/octet-stream' }, body } : { method: 'POST' });

    // ------------------------------------------------------------ chrome
    style.textContent += `
        html.layout-easy { background: #100c0b repeating-conic-gradient(#1d1715 0 25%, #161110 0 50%) 0 0 / 32px 32px; }
        html.layout-easy #layout-editor, html.layout-easy .le-handle { display: none !important; }
        html.layout-easy body { box-shadow: 0 0 0 1px #352a26; }
        html.layout-easy .le-sel { outline: 3px solid #ff6b57; box-shadow: 0 0 0 6px #ff6b5733; border-radius: 6px; }
        html.layout-easy .le-sel > span { background: #ff6b57; color: #1f0702; font: 600 13px Kanit, 'Segoe UI', sans-serif; border-radius: 6px; padding: 2px 8px; }
        html.layout-easy .le-hover { outline: 2px dashed #ffc0b5aa; }
        #easy-editor, .ee-hint, .ee-dropbox { font: 300 15px/1.4 Kanit, 'Segoe UI', sans-serif; color: #faf5f3; }
        #easy-editor { position: fixed; top: 0; right: 0; bottom: 0; width: 400px; z-index: 2147483001; box-sizing: border-box;
            background: #100c0b; border-left: 1px solid #352a26; padding: 16px 20px 20px; display: flex; flex-direction: column; gap: 12px; overflow: auto; }
        #easy-editor * { box-sizing: border-box; font: inherit; color: inherit; }
        #easy-editor button { cursor: pointer; border-radius: 14px; min-height: 46px; padding: 0 16px; font-weight: 500;
            background: #2c2320; border: 1px solid #2c2320; color: #faf5f3; }
        #easy-editor button:hover:not(:disabled) { filter: brightness(1.08); }
        #easy-editor button:disabled { opacity: 0.4; cursor: default; }
        #easy-editor button:focus-visible, #easy-editor input:focus-visible, #easy-editor [tabindex]:focus-visible {
            outline: 2px solid #faf5f3; outline-offset: 2px; box-shadow: 0 0 0 2px #100c0b; }
        #easy-editor .ee-ghost { background: none; border-color: #574540; color: #e0d5d1; }
        #easy-editor .ee-top { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        #easy-editor .ee-top button { min-height: 52px; font-size: 16px; font-weight: 600; }
        #easy-editor .ee-status { margin: 0; font-size: 13px; color: #7fd8a2; display: flex; align-items: center; gap: 8px; }
        #easy-editor .ee-status::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: #5fbf85; flex: 0 0 8px; }
        #easy-editor .ee-status.bad { color: #ffb3c4; }
        #easy-editor .ee-status.bad::before { background: #c8375a; }
        #easy-editor .ee-card { background: #1d1715; border: 1px solid #352a26; border-radius: 20px; padding: 18px 20px; display: flex; flex-direction: column; gap: 18px; }
        #easy-editor [hidden] { display: none !important; }
        #easy-editor h2 { margin: 0; font: 700 24px/1.2 Oxanium, Kanit, sans-serif; }
        #easy-editor h3 { margin: 0 0 8px; font: 600 15px/1.2 Kanit, sans-serif; }
        #easy-editor .ee-kicker, #easy-editor .ee-note, #easy-editor .ee-muted { margin: 0; font-size: 13px; color: #b8a9a4; }
        #easy-editor .ee-note { margin: -4px 0 8px; }
        #easy-editor .ee-note.shared { color: #f7cf86; }
        #easy-editor .ee-note.shared::before { content: '\u25CF '; }
        #easy-editor .ee-looks { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        #easy-editor .ee-look { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; min-height: 84px; padding: 12px 14px;
            background: #241d1a; border: 2px solid #352a26; text-align: left; }
        #easy-editor .ee-look.on { border-color: #ff6b57; background: #3a1c16; }
        #easy-editor .ee-look .ee-dots { display: flex; gap: 6px; }
        #easy-editor .ee-look .ee-dots i { width: 22px; height: 22px; border-radius: 50%; border: 1px solid #00000055; }
        #easy-editor .ee-look span { font-size: 14px; font-weight: 500; line-height: 1.2; }
        #easy-editor .ee-swatches { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
        #easy-editor .ee-swatches[data-logo] { margin-top: 10px; }
        #easy-editor .ee-sw { min-height: 0; height: 42px; padding: 0; border-radius: 12px; border: 2px solid #00000040; }
        #easy-editor .ee-sw.on { outline: 3px solid #ff6b57; outline-offset: 2px; }
        #easy-editor .ee-wide { width: 100%; margin-top: 10px; }
        #easy-editor input[type=text] { width: 100%; height: 48px; border-radius: 14px; border: 1px solid #7a6660; background: #100c0b;
            padding: 0 14px; font-size: 16px; font-weight: 400; }
        #easy-editor .ee-drop { border: 2px dashed #7a6660; border-radius: 14px; padding: 16px; text-align: center; color: #e0d5d1; font-size: 14px; }
        #easy-editor .ee-drop.over { border-color: #ff6b57; background: #3a1c16; }
        #easy-editor .ee-seg { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
        #easy-editor .ee-seg button { font: 700 18px Oxanium, Kanit, sans-serif; }
        #easy-editor .ee-seg button.on { background: #ff6b57; border-color: #ff6b57; color: #1f0702; }
        #easy-editor .ee-switch { display: flex; align-items: center; justify-content: space-between; gap: 12px; cursor: pointer; font-weight: 500; }
        #easy-editor .ee-switch input { appearance: none; width: 60px; height: 34px; border-radius: 17px; background: #574540; position: relative; cursor: pointer; margin: 0; flex: 0 0 60px; }
        #easy-editor .ee-switch input::after { content: ''; position: absolute; left: 4px; top: 4px; width: 26px; height: 26px; border-radius: 50%; background: #faf5f3; transition: left 0.14s; }
        #easy-editor .ee-switch input:checked { background: #5fbf85; }
        #easy-editor .ee-switch input:checked::after { left: 30px; }
        #easy-editor .ee-link { background: none !important; border: none !important; min-height: 0 !important; padding: 0 !important; color: #ffc0b5 !important; text-align: left; font-size: 14px !important; }
        .ee-hint { position: fixed; left: 16px; top: 16px; max-width: calc(100vw - 448px); z-index: 2147483000; display: flex; align-items: center; gap: 10px;
            padding: 10px 18px; border-radius: 14px; background: #3a1c16; color: #ffc0b5; font-size: 15px; font-weight: 400; }
        .ee-hint[hidden] { display: none; }
        .ee-dropbox { position: fixed; pointer-events: none; z-index: 2147483002; display: none; border: 3px dashed #ff6b57; border-radius: 8px; background: #ff6b5722; }
        .ee-dropbox span { position: absolute; left: -3px; bottom: 100%; margin-bottom: 6px; white-space: nowrap; background: #ff6b57; color: #1f0702; font-weight: 600; font-size: 13px; padding: 2px 8px; border-radius: 6px; }
        @media (prefers-reduced-motion: reduce) { #easy-editor .ee-switch input::after { transition: none; } }`;

    const POINTER = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l7 17 2.5-7.5L21 11z"/></svg>';
    const UNDO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px;margin-right:6px"><path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/></svg>';
    const box = document.createElement('div');
    box.id = 'easy-editor';
    box.setAttribute('data-le-chrome', '');
    box.innerHTML = `
        <div class="ee-top">
            <button data-e="undo" title="Ctrl+Z">${UNDO}<span data-t="undo"></span></button>
            <button data-e="startOver" class="ee-ghost"><span data-t="startOver"></span></button>
        </div>
        <p class="ee-status" role="status" data-e-status></p>
        <div class="ee-card" data-e-looks>
            <div><h2 data-t="looks"></h2><p class="ee-muted" data-t="looksHint" style="margin-top:6px"></p></div>
            <div class="ee-looks" data-e-looklist></div>
            <p class="ee-muted" data-t="tip"></p>
        </div>
        <div class="ee-card" data-e-part hidden>
            <div>
                <button class="ee-link" data-e="back">\u2190 <span data-t="back"></span></button>
                <p class="ee-kicker" data-t="picked" style="margin-top:10px"></p>
                <h2 data-e-name></h2>
            </div>
            <section data-e-text><h3 data-t="text"></h3><input type="text" data-e-textbox></section>
            <section data-e-colour>
                <h3 data-t="colour"></h3><p class="ee-note" data-e-scope></p>
                <div class="ee-swatches" data-e-swatches></div>
                <button class="ee-ghost ee-wide" data-e="logoColours"><span data-t="logoColours"></span></button>
                <p class="ee-muted" data-e-nologo hidden style="margin-top:8px"></p>
                <div class="ee-swatches" data-logo data-e-logoswatches hidden></div>
            </section>
            <section data-e-picture>
                <h3 data-t="picture"></h3>
                <div class="ee-drop" data-e-drop><span data-t="drop"></span></div>
                <button class="ee-ghost ee-wide" data-e="choose"><span data-t="choose"></span></button>
                <input type="file" data-e-file accept="image/png,image/jpeg,image/webp,image/gif" hidden>
            </section>
            <section data-e-size><h3 data-t="size"></h3><div class="ee-seg" data-e-sizes></div></section>
            <section data-e-show><label class="ee-switch"><span data-t="show"></span><input type="checkbox" role="switch" data-e-showbox></label></section>
            <button class="ee-ghost" data-e="reset"><span data-t="reset"></span></button>
        </div>`;
    const hint = document.createElement('div');
    hint.className = 'ee-hint';
    hint.setAttribute('data-le-chrome', '');
    hint.innerHTML = `${POINTER}<span></span>`;
    /** @type {HTMLElement} */ (hint.querySelector('span')).textContent = T.hint;
    const dropBox = document.createElement('div');
    dropBox.className = 'ee-dropbox';
    dropBox.appendChild(document.createElement('span'));
    document.documentElement.append(box, hint, dropBox);
    const $ = (sel) => /** @type {HTMLElement} */ (box.querySelector(sel));
    box.querySelectorAll('[data-t]').forEach((n) => { n.textContent = T[/** @type {HTMLElement} */ (n).dataset.t || ''] || ''; });
    $('[data-e-sizes]').innerHTML = SIZES.map(([label, s]) => `<button data-size="${s}" aria-label="${T.size} ${label}">${label}</button>`).join('');
    // The first time only: once someone has clicked a part, they know (more pictures, fewer words)
    try { hint.hidden = localStorage.getItem('nuzkaEasyHintSeen') === '1'; } catch { /* no storage: keep showing it */ }

    // The Pro panel's status line (saved, offline, refused, upload failed) shows here too
    const proStatus = /** @type {HTMLElement} */ (L.$('[data-status]'));
    const status = $('[data-e-status]');
    const copyStatus = () => { status.textContent = proStatus.textContent; status.classList.toggle('bad', proStatus.classList.contains('bad')); };
    new MutationObserver(copyStatus).observe(proStatus, { childList: true, characterData: true, subtree: true, attributes: true });
    copyStatus();
    const say = (text, bad) => L.setStatus(text, bad);

    // ------------------------------------------------------------ Start over: the opening snapshot
    //
    // Taken once when the editor opens (services/design-snapshot.ts, B1's design backup). The app reloads the page
    // when Easy/Pro or the language changes; the tab keeps its copy, so that is still "when the editor opened".
    let opening = '';
    try { opening = sessionStorage.getItem('nuzkaEasyOpening') || ''; } catch { /* no storage: take a new one */ }
    if (!opening) {
        post('/api/design-snapshots').then((r) => (r.ok ? r.json() : null)).then((out) => {
            if (!out || !out.id) return;
            opening = out.id;
            try { sessionStorage.setItem('nuzkaEasyOpening', opening); } catch { /* fine for this page */ }
            refresh();
        }).catch(() => {});
    }
    async function startOver() {
        if (!opening || !window.confirm(T.startOverAsk)) return;
        const res = await post(`/api/design-snapshots/${opening}/restore`).catch(() => null);
        if (!res || !res.ok) { say(T.startOverGone, true); return; }
        // team logos and names are the match, not the design: this editor's own changes to them go back too
        const live = undoStack.filter((s) => s.live).reverse();
        undoStack.length = 0;
        for (const step of live) await step.run();
        select(null);
    }

    // ------------------------------------------------------------ looks
    /** @type {{ builtIn: any[], saved: any[], current: string } | null} */
    let looks = null;
    function loadLooks() {
        fetch('/api/looks').then((r) => r.json()).then((out) => { looks = out; renderLooks(); }).catch(() => {});
    }
    let lastSig = '';
    /** @type {ReturnType<typeof setTimeout> | 0} */
    let looksTimer = 0;
    function lookSignature() {
        const sig = state ? JSON.stringify([state.theme, state.broadcast && state.broadcast.colours]) : '';
        if (sig === lastSig) return;
        lastSig = sig;
        clearTimeout(looksTimer);
        looksTimer = setTimeout(loadLooks, 250);
    }
    function renderLooks() {
        const list = $('[data-e-looklist]');
        if (!looks) return;
        const all = [...looks.builtIn.map((l) => ({ ...l, builtIn: true, label: LOOK_NAMES[l.id] || l.name })), ...looks.saved.map((l) => ({ ...l, label: l.name }))];
        list.innerHTML = all.map((l) => `<button class="ee-look${l.id === looks.current ? ' on' : ''}" data-look="${l.id}" data-built="${l.builtIn ? 1 : 0}" aria-pressed="${l.id === looks.current}">
            <div class="ee-dots">${(l.swatches || []).map((c) => `<i style="background:${/^#[0-9a-f]{6}$/i.test(c) ? c : 'transparent'}"></i>`).join('')}</div><span></span></button>`).join('');
        list.querySelectorAll('.ee-look span').forEach((n, i) => { n.textContent = all[i].label; });
    }
    async function pickLook(id, builtIn) {
        // a look recolours every graphic, so Undo takes the whole design back to just before it
        const before = await post('/api/design-snapshots').then((r) => (r.ok ? r.json() : null)).catch(() => null);
        const res = await post(builtIn ? `/api/looks/${encodeURIComponent(id)}/apply` : `/api/draft-themes/${encodeURIComponent(id)}/apply`).catch(() => null);
        if (!res || !res.ok) { say(T.lookFailed + (res ? res.statusText : ''), true); return; }
        if (before && before.id) undoStack.push({ run: () => post(`/api/design-snapshots/${before.id}/restore`) });
        loadLooks();
        refresh();
    }

    // ------------------------------------------------------------ colour
    function setColour(key, hex) {
        const target = colourTarget(key);
        if (target.own) {
            // gradient text has two ends: both take the colour, so the part really shows it
            editText((t) => { t.c = hex; if (t.g1 && t.g2) { t.g1 = hex; t.g2 = hex; } }, 'c');
            return;
        }
        const old = colourNow(key, target);
        if (target.pageOnly) {
            socket.emit('updateBroadcastColour', { scene, key: target.theme, value: hex });
            undoStack.push({ run: () => socket.emit('updateBroadcastColour', { scene, key: target.theme, value: old }) });
            state.broadcast.colours[scene][target.theme] = hex;
        } else {
            socket.emit('updateTheme', { [target.theme]: hex });
            undoStack.push({ run: () => socket.emit('updateTheme', { [target.theme]: old }) });
            state.theme[target.theme] = hex;
        }
        refresh();
    }

    // The few colours a logo is mostly made of: pixels bucketed by 16 levels a channel, biggest buckets first,
    // near-duplicates and see-through pixels skipped.
    function pickColours(data) {
        /** @type {Map<number, { n: number, r: number, g: number, b: number }>} */
        const buckets = new Map();
        for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 160) continue;
            const k = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
            const b = buckets.get(k) || { n: 0, r: 0, g: 0, b: 0 };
            b.n++; b.r += data[i]; b.g += data[i + 1]; b.b += data[i + 2];
            buckets.set(k, b);
        }
        const picked = [];
        const total = [...buckets.values()].reduce((sum, b) => sum + b.n, 0);
        [...buckets.values()].filter((b) => b.n >= total * 0.02).sort((a, b) => b.n - a.n).forEach((b) => {   // edge blends are tiny
            const c = [b.r / b.n, b.g / b.n, b.b / b.n].map(Math.round);
            if (picked.length < 6 && picked.every((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 56)) picked.push(c);
        });
        return picked.map((c) => '#' + c.map((n) => n.toString(16).padStart(2, '0')).join(''));
    }
    const logoUrl = (team) => {
        const logo = state && state[team] && state[team].logo;
        return logo && logo.ext ? `/images/team-logos/${logo.src || (team === 'teamBlue' ? 'blue-team' : 'red-team')}.${logo.ext}?v=${logo.v}` : '';
    };
    const coloursOf = (url) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const c = document.createElement('canvas');
            c.width = c.height = 48;
            const g = c.getContext('2d', { willReadFrequently: true });
            if (!g) { resolve([]); return; }
            g.drawImage(img, 0, 0, 48, 48);
            resolve(pickColours(g.getImageData(0, 0, 48, 48).data));
        };
        img.onerror = () => resolve([]);
        img.src = url;
    });
    let logoSwatchesFor = '';
    async function showLogoColours(key) {
        const side = sideOf(key);
        const urls = (side ? [TEAM[side]] : ['teamBlue', 'teamRed']).map(logoUrl).filter(Boolean);
        $('[data-e-nologo]').textContent = T.noLogo;
        $('[data-e-nologo]').hidden = urls.length > 0;
        const lists = await Promise.all(urls.map(coloursOf));
        const colours = [...new Set(lists.flat())].slice(0, 12);
        const grid = $('[data-e-logoswatches]');
        grid.innerHTML = swatchButtons(colours, colourNow(key, colourTarget(key)));
        grid.hidden = !colours.length;
        logoSwatchesFor = key;
    }
    const swatchButtons = (colours, now) => colours.map((c) => `<button class="ee-sw${c.toLowerCase() === (now || '').toLowerCase() ? ' on' : ''}" data-colour="${c}"
        style="background:${c}" aria-label="${T.swatch} ${c}${c.toLowerCase() === (now || '').toLowerCase() ? ' ' + T.current : ''}"></button>`).join('');

    // ------------------------------------------------------------ pictures
    const LOGO_PART = /^(blue|red)-(logo|team|name|tag|header)$|^side-(blue|red)$/;
    // The team a dropped picture becomes the logo of: dropped on a side's logo, name or card, on a page that shows logos
    const teamFor = (key) => { const side = sideOf(key); return side && LOGO_PART.test(key || '') && partByKey(`${side}-logo`) ? TEAM[side] : null; };
    async function uploadLogo(team, file) {
        const before = state && state[team] && state[team].logo;
        // the upload overwrites the file, so the logo it replaces is kept here until the editor closes, for Undo
        const old = before && before.ext ? await fetch(logoUrl(team)).then((r) => (r.ok ? r.blob() : null)).catch(() => null) : null;
        const res = await post(`/api/team-logo/${team}`, file, file.type).catch(() => null);
        if (!res || !res.ok) {
            const out = res ? await res.json().catch(() => ({})) : {};
            say(T.logoFailed + (out.error || (res ? res.statusText : '')), true);
            return;
        }
        undoStack.push({ live: true, run: () => (old ? post(`/api/team-logo/${team}`, old, old.type) : fetch(`/api/team-logo/${team}`, { method: 'DELETE' })) });
        say(L.T.saved, false);
        refresh();
    }
    async function placePicture(file, key) {
        const team = teamFor(key);
        if (team) {
            await uploadLogo(team, file);
            const side = team === 'teamBlue' ? 'blue' : 'red';
            select(`${side}-logo`);
        } else {
            L.uploadImage(file, key && entryOf(key).im ? key : null);
        }
    }
    const imageOf = (ev) => {
        const files = ev.dataTransfer ? Array.from(ev.dataTransfer.files || []) : [];
        return files.find((f) => /^image\/(png|jpeg|webp|gif)$/.test(f.type)) || null;
    };
    const carriesFiles = (ev) => !!ev.dataTransfer && Array.from(ev.dataTransfer.types || []).includes('Files');
    // Where a drop would land, drawn while dragging over the picture
    function dropTarget(ev) {
        if (box.contains(/** @type {Node} */ (ev.target))) return null;
        const el = L.partAt(ev.clientX, ev.clientY);
        const key = el ? el.dataset.layout : null;
        const team = teamFor(key);
        const side = team === 'teamBlue' ? 'blue' : team === 'teamRed' ? 'red' : '';
        const shown = team ? partByKey(`${side}-logo`) : key && entryOf(key).im ? el : null;
        return { key, el: shown && shown.getBoundingClientRect().width ? shown : el };
    }
    document.addEventListener('dragover', (ev) => {
        if (!carriesFiles(ev)) return;
        ev.preventDefault();   // without it the browser (and WebView2) would open the file instead of the editor
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
        const t = dropTarget(ev);
        const r = t && t.el ? t.el.getBoundingClientRect() : null;
        $('[data-e-drop]').classList.toggle('over', $('[data-e-drop]').contains(/** @type {Node} */ (ev.target)));
        if (!r || !r.width) { dropBox.style.display = 'none'; return; }
        Object.assign(dropBox.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        /** @type {HTMLElement} */ (dropBox.firstChild).textContent = T.dropHere;
    });
    const endDrag = () => { dropBox.style.display = 'none'; $('[data-e-drop]').classList.remove('over'); };
    document.addEventListener('dragleave', (ev) => { if (!ev.relatedTarget) endDrag(); });
    document.addEventListener('drop', (ev) => {
        if (!carriesFiles(ev)) return;
        ev.preventDefault();
        endDrag();
        const file = imageOf(ev);
        if (!file) return;
        if ($('[data-e-drop]').contains(/** @type {Node} */ (ev.target))) { placePicture(file, L.selected); return; }
        if (box.contains(/** @type {Node} */ (ev.target))) return;
        const t = dropTarget(ev);
        placePicture(file, t ? t.key : null);
    });

    // ------------------------------------------------------------ the card
    const textBox = /** @type {HTMLInputElement} */ ($('[data-e-textbox]'));
    /** @type {{ key: string, was: string, pushed: boolean } | null} */
    let textEdit = null;       // one Undo step per edit of a box: the text before its first keystroke
    /** @type {ReturnType<typeof setTimeout> | 0} */
    let textTimer = 0;
    // The colour a part had when it was picked stays first in the row, so the swatches never move under the pointer
    let startColour = { key: '', colour: '' };
    const isAddedText = (e) => !!e.k && !e.im && !e.gm;

    let shownKey = null;
    function refresh() {
        const key = L.selected;
        // a click on the picture doesn't move focus, so a box still focused would show the last part's text
        if (key !== shownKey && document.activeElement === textBox) textBox.blur();
        shownKey = key;
        if (key) { try { localStorage.setItem('nuzkaEasyHintSeen', '1'); } catch { /* fine */ } hint.hidden = true; }
        /** @type {HTMLButtonElement} */ ($('[data-e="undo"]')).disabled = undoStack.length === 0;
        /** @type {HTMLButtonElement} */ ($('[data-e="startOver"]')).disabled = !opening;
        $('[data-e-looks]').hidden = !!key;
        $('[data-e-part]').hidden = !key;
        if (!key) { renderLooks(); return; }
        const e = entryOf(key);
        $('[data-e-name]').textContent = L.nameOf(key);

        const live = LIVE_TEXT[key];
        $('[data-e-text]').hidden = !(live || isAddedText(e));
        if (document.activeElement !== textBox) {
            textBox.maxLength = live ? live.max : 200;
            textBox.value = live ? (state ? live.get(state) : '') : ((e.tx && e.tx.t) || '');
        }

        const isPicture = !!e.im || /^(blue|red)-logo$/.test(key);
        $('[data-e-colour]').hidden = isPicture || !!e.gm;
        if (!$('[data-e-colour]').hidden) {
            const target = colourTarget(key);
            const now = colourNow(key, target);
            const scopeNote = $('[data-e-scope]');
            scopeNote.textContent = target.own ? T.thisPart : target.pageOnly ? T.thisGraphic : T.everyGraphic;
            scopeNote.classList.toggle('shared', !target.own && !target.pageOnly);
            if (startColour.key !== key) startColour = { key, colour: (now || '').toLowerCase() };
            const first = startColour.colour;
            const colours = first && !PALETTE.includes(first) ? [first, ...PALETTE.slice(0, 7)] : PALETTE;
            const html = swatchButtons(colours, now);
            const grid = $('[data-e-swatches]');
            if (grid.dataset.html !== html) { grid.innerHTML = html; grid.dataset.html = html; }
            if (logoSwatchesFor !== key) { $('[data-e-logoswatches]').hidden = true; $('[data-e-nologo]').hidden = true; }
            else $('[data-e-logoswatches]').querySelectorAll('[data-colour]').forEach((b) => b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.colour === now));
        }

        $('[data-e-picture]').hidden = !isPicture;
        box.querySelectorAll('[data-size]').forEach((b) => {
            const on = Math.abs(Number(/** @type {HTMLElement} */ (b).dataset.size) - e.s) < 0.001;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', String(on));
        });
        /** @type {HTMLInputElement} */ ($('[data-e-showbox]')).checked = !e.h;
        /** @type {HTMLButtonElement} */ ($('[data-e="reset"]')).disabled = L.isDefault(e);
    }
    L.onRefresh = refresh;

    box.addEventListener('click', (ev) => {
        const t = /** @type {HTMLElement} */ (ev.target);
        const key = L.selected;
        const look = /** @type {HTMLElement | null} */ (t.closest('[data-look]'));
        if (look) { pickLook(look.dataset.look || '', look.dataset.built === '1'); return; }
        const sw = /** @type {HTMLElement | null} */ (t.closest('[data-colour]'));
        if (sw && key) { setColour(key, sw.dataset.colour || ''); return; }
        const size = /** @type {HTMLElement | null} */ (t.closest('[data-size]'));
        if (size && key) { change(key, { ...entryOf(key), s: Number(size.dataset.size) }); return; }
        const btn = /** @type {HTMLButtonElement | null} */ (t.closest('[data-e]'));
        if (!btn || btn.disabled) return;
        switch (btn.dataset.e) {
            case 'undo': L.undo(); refresh(); break;
            case 'startOver': startOver(); break;
            case 'back': select(null); break;
            case 'logoColours': if (key) showLogoColours(key); break;
            case 'choose': /** @type {HTMLInputElement} */ ($('[data-e-file]')).click(); break;
            case 'reset': {
                const e = entryOf(key);
                change(key, e.k ? { x: 0, y: 0, s: 1, h: false, k: true, tx: e.tx, im: e.im, gm: e.gm } : { x: 0, y: 0, s: 1, h: false });
                break;
            }
        }
    });
    $('[data-e-file]').addEventListener('change', () => {
        const input = /** @type {HTMLInputElement} */ ($('[data-e-file]'));
        const file = input.files && input.files[0];
        input.value = '';
        if (file && L.selected) placePicture(file, L.selected);
    });
    $('[data-e-showbox]').addEventListener('change', () => {
        if (L.selected) change(L.selected, { ...entryOf(L.selected), h: !(/** @type {HTMLInputElement} */ ($('[data-e-showbox]')).checked) });
    });
    textBox.addEventListener('input', () => {
        const key = L.selected;
        if (!key) return;
        const value = textBox.value;
        const live = LIVE_TEXT[key];
        if (!live) { editText((t) => { t.t = value; }, 't'); return; }
        if (!state) return;
        if (!textEdit || textEdit.key !== key) textEdit = { key, was: live.get(state), pushed: false };
        if (live.required && !value.trim()) return;   // the server keeps the old name for an empty one, as in Control
        const edit = textEdit;
        clearTimeout(textTimer);
        textTimer = setTimeout(() => {
            live.set(value);
            if (!edit.pushed && edit.was !== value) {
                edit.pushed = true;
                undoStack.push({ live: true, run: () => live.set(edit.was) });
            }
            refresh();
        }, 300);
    });
    textBox.addEventListener('blur', () => { textEdit = null; refresh(); });

    loadLooks();
    refresh();
};

// Moved, resized and hidden parts of an overlay, and the editor that moves them.
//
// A page opts in with <body data-layout-scene="draft"> and a data-layout="name" on every
// part that may move. Parts nest: moving a group moves everything in it, and a part inside
// it can still be moved on its own. The offsets live in state.layout[scene] on the server
// (server/domain/layout.ts), so OBS follows every change at once.
//
// Offsets use the CSS `translate` and `scale` properties, not `transform`: those compose
// with the transforms and animations the page already has (the banner's slide, the pick
// entrance) instead of overwriting them. They need Chromium 104, which OBS 31 has.
//
// Pages that build their contents in script (team cards, table rows, columns) mark the
// container with data-layout-items: its children are named here as they appear, "team"
// giving team-1, team-2, ... by position, or a list ("blue-column red-column") naming each.
// A moved "team 3" is the third card, whoever is in it.
//
// Open the page with ?edit=1 (the app's Design screen does) for the editor. Without it the
// page only applies the layout, and nothing here reacts to the mouse.
(function () {
    const body = document.body;
    const scene = body.dataset.layoutScene;
    if (!scene || typeof socket === 'undefined') return;

    // Boards that shrink themselves to fit the screen measure where their cards are. A card
    // the operator moved down would read as overflow and shrink the whole board, so the
    // measuring runs with every part back where it was designed. It is synchronous, so
    // nothing is painted in between; transitions are off meanwhile, or the slots with
    // "transition: all" would animate away and back.
    window.RovLayout = {
        measuring: false,
        asDesigned(fn) {
            const moved = Array.from(document.querySelectorAll('[data-layout]'))
                .map((el) => /** @type {HTMLElement} */ (el))
                .filter((el) => el.style.translate || el.style.scale)
                .map((el) => ({ el, translate: el.style.translate, scale: el.style.scale }));
            const html = document.documentElement;
            const settling = html.hasAttribute('data-layout-settling');
            html.setAttribute('data-layout-settling', '');
            moved.forEach(({ el }) => { el.style.translate = ''; el.style.scale = ''; });
            this.measuring = true;
            try {
                return fn();
            } finally {
                this.measuring = false;
                moved.forEach(({ el, translate, scale }) => { el.style.translate = translate; el.style.scale = scale; });
                void html.offsetWidth;   // settle the restored values while transitions are still off
                if (!settling) html.removeAttribute('data-layout-settling');
            }
        }
    };

    const params = new URLSearchParams(location.search);
    const editing = params.get('edit') === '1';
    const th = params.get('lang') === 'th';

    let layout = {};           // this scene's entries, as the server last sent them
    let dragKey = null;        // the part under the mouse right now; the server's echo waits

    /** @type {() => HTMLElement[]} */
    const parts = () => Array.from(document.querySelectorAll('[data-layout]'));
    /** @type {(key: string) => HTMLElement | null} */
    const partByKey = (key) => document.querySelector(`[data-layout="${key}"]`);
    // Here, not with the editor code below: applyText sorts by it on every page, and OBS (no ?edit=1)
    // returns before the editor part runs. Declared down there, two styled parts threw a TDZ error
    // in OBS and no text style reached air (found 2026-11-26).
    const depthOf = (el) => {
        let d = 0;
        for (let p = el.parentElement; p; p = p.parentElement) if (p.dataset && p.dataset.layout) d++;
        return d;
    };
    const entryOf = (key) => ({ x: 0, y: 0, s: 1, h: false, ...(layout[key] || {}) });
    const isDefault = (e) => e.x === 0 && e.y === 0 && e.s === 1 && !e.h && !(e.tx && Object.keys(e.tx).length) && !e.k;

    // override: { key, entry } for a group being dragged (its entry is not in layout yet), or { none: true } to draw a
    // member without its group's change while measuring.
    function applyPart(el, entry, override) {
        const isGroup = el.classList.contains('nz-group');
        const fx = isGroup ? null : groupFx(el.dataset.layout || '', override);
        const x = entry.x + (fx ? fx.dx : 0);
        const y = entry.y + (fx ? fx.dy : 0);
        const s = entry.s * (fx ? fx.k : 1);
        // A part the operator added is centred by its own translate (-50%), so its offset rides on top of that.
        if (el.hasAttribute('data-nz-custom') && !isGroup) el.style.translate = `calc(-50% + ${x}px) calc(-50% + ${y}px)`;
        else el.style.translate = x || y ? `${x}px ${y}px` : '';
        el.style.scale = s !== 1 ? String(s) : '';
        el.toggleAttribute('data-layout-hidden', entry.h || !!(fx && fx.h));
        // a group's box moved: its members follow at once (a drag sends the server only every 80 ms)
        if (isGroup) {
            const key = el.dataset.layout || '';
            ((layout[key] && layout[key].gm) || []).forEach((m) => {
                const member = partByKey(m);
                if (member && m !== dragKey) applyPart(member, entryOf(m), { key, entry });
            });
        }
    }

    // ---------------------------------------------------------------- groups
    //
    // User's request (2026-12-07): parts grouped, Nuzka's own included. Those cannot leave their place in the page, so a
    // group (grp-N, entry.gm = member keys) holds no elements. Its box (.nz-group, invisible) spans its members and is
    // moved, resized and hidden like any part; each member is drawn with that change added to its own: moved by the
    // group's x/y plus (s - 1) times its distance from the box centre, and scaled by s. Where members sit is measured
    // only when a member's own entry or the membership changes, so the timer's updates on air never measure.
    let geo = {};          // group key -> { box: {left, top, width, height} in stage px, members: { key: {cx, cy, f} } }
    let geoSig = '';
    const groupOfKey = (key) => Object.keys(layout).find((g) => !!layout[g].gm && layout[g].gm.includes(key));

    function groupFx(key, override) {
        if (override && override.none) return null;
        const g = groupOfKey(key);
        const m = g && geo[g] && geo[g].members[key];
        if (!m) return null;
        const ge = override && override.key === g ? override.entry : entryOf(g);
        const b = geo[g].box;
        const ox = m.cx === null ? 0 : (ge.s - 1) * (m.cx - (b.left + b.width / 2));
        const oy = m.cy === null ? 0 : (ge.s - 1) * (m.cy - (b.top + b.height / 2));
        return { dx: (ge.x + ox) / m.f, dy: (ge.y + oy) / m.f, k: ge.s, h: ge.h };
    }

    // True when it turned transitions off for the measuring; applyAll turns them back on once everything is placed.
    function measureGroups() {
        const host = stageHost();
        const groups = Object.keys(layout).filter((g) => layout[g].gm);
        // shortcut: a member that changes size on its own (a longer team name) is not re-measured; that only shifts a
        // resized group's members a little, until the next edit. Measure on every update if it ever shows on air.
        const sig = JSON.stringify(groups.map((g) => [g, layout[g].gm, layout[g].gm.map((m) => layout[m] || 0)])) + parts().length;
        if (sig === geoSig || !host) return false;
        geoSig = sig;
        geo = {};
        if (!groups.length) return false;
        const html = document.documentElement;
        const was = html.hasAttribute('data-layout-settling');
        html.setAttribute('data-layout-settling', '');
        groups.forEach((g) => layout[g].gm.forEach((m) => {
            const el = partByKey(m);
            if (el) applyPart(el, entryOf(m), { none: true });
        }));
        const sr = host.getBoundingClientRect();
        const sk = sr.width / (host.offsetWidth || 1) || 1;
        groups.forEach((g) => {
            const els = layout[g].gm.map(partByKey).filter(Boolean);
            const members = {};
            let box = null;
            els.forEach((el) => {
                // inside another member: it already moves with that one
                if (els.some((other) => other !== el && other.contains(el))) return;
                const parent = el.parentElement;
                const pr = parent ? parent.getBoundingClientRect() : sr;
                const f = parent && parent.offsetWidth ? (pr.width / parent.offsetWidth) / sk || 1 : 1;
                const r = el.getBoundingClientRect();
                if (!r.width || !r.height) { members[el.dataset.layout] = { cx: null, cy: null, f }; return; }
                const o = getComputedStyle(el).transformOrigin.split(' ').map(parseFloat);
                const ox = r.left + (el.offsetWidth && Number.isFinite(o[0]) ? o[0] / el.offsetWidth : 0.5) * r.width;
                const oy = r.top + (el.offsetHeight && Number.isFinite(o[1]) ? o[1] / el.offsetHeight : 0.5) * r.height;
                members[el.dataset.layout] = { cx: (ox - sr.left) / sk, cy: (oy - sr.top) / sk, f };
                const b = { left: (r.left - sr.left) / sk, top: (r.top - sr.top) / sk, right: (r.right - sr.left) / sk, bottom: (r.bottom - sr.top) / sk };
                box = box ? { left: Math.min(box.left, b.left), top: Math.min(box.top, b.top), right: Math.max(box.right, b.right), bottom: Math.max(box.bottom, b.bottom) } : b;
            });
            const b = box || { left: 960, top: 540, right: 960, bottom: 540 };
            geo[g] = { box: { left: b.left, top: b.top, width: b.right - b.left, height: b.bottom - b.top }, members };
            const el = partByKey(g);
            if (el) Object.assign(el.style, { left: b.left + 'px', top: b.top + 'px', width: (b.right - b.left) + 'px', height: (b.bottom - b.top) + 'px' });
        });
        return !was;
    }

    function nameItems() {
        document.querySelectorAll('[data-layout-items]').forEach((box) => {
            const names = (box.getAttribute('data-layout-items') || '').split(/\s+/).filter(Boolean);
            Array.from(box.children).slice(0, 60).forEach((child, i) => {
                const name = names.length > 1 ? names[i] : `${names[0]}-${i + 1}`;
                if (name && child.getAttribute('data-layout') !== name) child.setAttribute('data-layout', name);
            });
        });
    }

    // Anything that clips its contents (the draft banner does, to keep its light sweep
    // inside the frame; some boards clip at the stage) would cut off a part dragged out of
    // it. It lets its contents out only while one of them actually is out. The banner's
    // sweep pauses then, because unclipped it would slide past the banner's ends.
    // Found from the parts' ancestors each time, since boards build their parts late; one
    // already let out is known by its attribute, as its computed overflow no longer says.
    function clippers() {
        const found = new Set();
        parts().forEach((el) => {
            for (let p = el.parentElement; p && p !== body; p = p.parentElement) {
                if (found.has(p)) continue;
                if (p.hasAttribute('data-layout-overflow') || getComputedStyle(p).overflow !== 'visible') found.add(p);
            }
        });
        return found;
    }

    function releaseClipped() {
        clippers().forEach((group) => {
            const box = group.getBoundingClientRect();
            const out = Array.from(group.querySelectorAll('[data-layout]')).some((el) => {
                const r = el.getBoundingClientRect();
                return r.width > 0 && (r.left < box.left - 1 || r.top < box.top - 1
                    || r.right > box.right + 1 || r.bottom > box.bottom + 1);
            });
            group.toggleAttribute('data-layout-overflow', out);
        });
        // The watermark picks a free corner; tell it things have moved (overlay-size.js).
        window.dispatchEvent(new Event('rov-layout'));
    }

    // ---------------------------------------------------------------- text
    //
    // User's request (2026-10-05): every text part adjustable, and text of the operator's own. A part's
    // look and wording live in its layout entry (entry.tx, server/domain/layout.ts); a part the operator
    // added has entry.k and is built here, inside the page's 1080p stage so it scales with the page
    // at 1440p. Nothing here needs the editor: OBS applies it all the same.
    const textStyleEl = document.createElement('style');
    document.head.appendChild(textStyleEl);
    // The page's 1080p stage: the box its own sizes are laid out in, which the page scales by 4/3 at 1440p.
    const STAGES = '[data-layout-host], .overlay-container, .result-container, .pv-stage, .st-stage, .mu-stage, .tl-stage, .an-stage, .bc-stage';
    const stageHost = () => /** @type {HTMLElement | null} */ (document.querySelector(STAGES));
    // Where added pictures go: the page's art box (the draft banner, the box its plates fill, so a picture moves with
    // the banner), else the stage. Their x/y start at that box's centre.
    const artHost = () => document.querySelector('[data-layout-art]') || stageHost();

    const hasLook = (tx) => !!tx && ['f', 'z', 'w', 'c', 'a', 'ls', 'tt', 'ow', 'sb', 'sx', 'sy', 'g1', 'gs', 'en', 'lp'].some((k) => tx[k] !== undefined);

    function textRule(key, tx) {
        const sel = `[data-layout="${key}"], [data-layout="${key}"] *`;
        const p = [];
        if (tx.f) {
            if (window.RovFonts) window.RovFonts.declare(tx.f);
            p.push(`font-family: ${window.RovFonts ? window.RovFonts.stack(tx.f) : '"' + tx.f + '", Kanit, sans-serif'}`);
        }
        if (tx.z !== undefined) p.push(`font-size: ${tx.z}px`);
        if (tx.w !== undefined) p.push(`font-weight: ${tx.w}`);
        if (tx.c) p.push(`color: ${tx.c}`);
        if (tx.a) p.push(`text-align: ${tx.a}`);
        if (tx.ls !== undefined) p.push(`letter-spacing: ${tx.ls}px`);
        if (tx.tt) p.push(`text-transform: ${{ upper: 'uppercase', lower: 'lowercase', title: 'capitalize' }[tx.tt]}`);
        if (tx.ow) p.push(`-webkit-text-stroke: ${tx.ow}px ${tx.oc || '#000000'}`, 'paint-order: stroke fill');
        // Shadow and glow share one list. Text filled with a gradient is transparent, so a text-shadow would show
        // through the letters; it is drawn as a drop-shadow filter on the whole part instead.
        const layers = [];
        if (tx.sb !== undefined || tx.sx !== undefined || tx.sy !== undefined) {
            layers.push([tx.sx || 0, tx.sy || 0, tx.sb || 0, tx.sc || '#000000']);
        }
        if (tx.gs) {
            layers.push([0, 0, tx.gs, tx.gc || '#ffffff'], [0, 0, Math.round(tx.gs * 2.2), tx.gc || '#ffffff']);
        }
        const gradient = !!(tx.g1 && tx.g2);
        if (gradient) p.push('text-shadow: none');
        else if (layers.length) p.push(`text-shadow: ${layers.map((l) => `${l[0]}px ${l[1]}px ${l[2]}px ${l[3]}`).join(', ')}`);
        let css = p.length ? `${sel} { ${p.map((d) => d + ' !important').join('; ')} }` : '';

        // Effects that belong to the part as a whole, not to each piece of text inside it.
        const own = [];
        const images = [];
        const sizes = [];
        const positions = [];
        const shimmer = tx.lp === 'shimmer';
        if (shimmer) {
            images.push('linear-gradient(100deg, transparent 35%, rgba(255, 255, 255, 0.9) 50%, transparent 65%)');
            sizes.push('300% 100%');
            positions.push('100% 0');
        }
        if (gradient) {
            images.push(`linear-gradient(${tx.ga === undefined ? 90 : tx.ga}deg, ${tx.g1}, ${tx.g2})`);
        } else if (shimmer) {
            images.push('linear-gradient(currentColor, currentColor)');
        }
        if (images.length) {
            while (sizes.length < images.length) sizes.push('100% 100%');
            while (positions.length < images.length) positions.push('0 0');
            own.push(`background-image: ${images.join(', ')}`, `background-size: ${sizes.join(', ')}`,
                `background-position: ${positions.join(', ')}`, 'background-repeat: no-repeat',
                '-webkit-background-clip: text', 'background-clip: text', '-webkit-text-fill-color: transparent');
        }
        if (gradient && layers.length) own.push(`filter: ${layers.map((l) => `drop-shadow(${l[0]}px ${l[1]}px ${l[2]}px ${l[3]})`).join(' ')}`);
        const anims = [];
        if (tx.en) anims.push(`nz-in-${tx.en} ${tx.ed || 600}ms ease-out ${tx.edl || 0}ms backwards`);
        if (tx.lp) {
            const seconds = tx.lt || (shimmer ? 2.6 : 2);
            anims.push(`nz-lp-${tx.lp} ${seconds}s ${shimmer ? 'linear' : 'ease-in-out'} infinite`);
        }
        if (anims.length) own.push(`animation: ${anims.join(', ')}`);
        if (own.length) css += ` [data-layout="${key}"] { ${own.map((d) => d + ' !important').join('; ')} }`;
        return css;
    }

    function applyText() {
        const entries = Object.keys(layout).filter((k) => hasLook(layout[k].tx));
        // A group before the parts inside it, so a part styled on its own wins over its group's style.
        const depth = (k) => { const el = partByKey(k); return el ? depthOf(el) : 0; };
        const css = entries.sort((a, b) => depth(a) - depth(b)).map((k) => textRule(k, layout[k].tx)).join(' ');
        if (textStyleEl.textContent !== css) textStyleEl.textContent = css;
    }

    // Parts the operator added: made and removed to match the layout. Text and groups live in the stage, pictures in
    // the art box: first child for the back layer (painted before the cards, which come later and are positioned),
    // z-index 39 for the front (over the cards and the front plate, under the light sweep).
    const kindOf = (e) => (e.gm ? 'nz-group' : e.im ? 'nz-custom-img' : 'nz-custom-text');
    function syncCustom() {
        const host = stageHost();
        const art = artHost();
        const wanted = Object.keys(layout).filter((k) => layout[k].k);
        document.querySelectorAll('[data-nz-custom]').forEach((el) => {
            const key = /** @type {HTMLElement} */ (el).dataset.layout || '';
            if (!wanted.includes(key) || !el.classList.contains(kindOf(layout[key]))) el.remove();
        });
        if (!host || !art) return;
        wanted.forEach((key) => {
            const e = layout[key];
            const kind = kindOf(e);
            let el = /** @type {HTMLElement | null} */ (document.querySelector(`[data-nz-custom][data-layout="${key}"]`));
            if (!el) {
                el = document.createElement(e.im ? 'img' : 'div');
                el.className = kind;
                el.setAttribute('data-nz-custom', '');
                el.setAttribute('data-layout', key);
                // its size is only known once loaded, and its group's box has to include it
                if (e.im) { el.setAttribute('alt', ''); el.setAttribute('draggable', 'false'); el.addEventListener('load', () => { geoSig = ''; applyAll(); }); }
                else host.appendChild(el);
            }
            if (e.im) {
                const layer = e.im.l === 'back' ? 'back' : 'front';
                if (el.dataset.nzLayer !== layer || el.parentElement !== art) {
                    el.dataset.nzLayer = layer;
                    if (layer === 'back') art.prepend(el); else art.appendChild(el);
                }
                const src = `/images/layout/${scene}-${key}.${e.im.e}?v=${e.im.v}`;
                if (el.getAttribute('src') !== src) el.setAttribute('src', src);
            } else if (!e.gm) {
                const words = (e.tx && e.tx.t) || '';
                if (el.textContent !== words) el.textContent = words;
            }
        });
    }

    // New wording for a part the page owns (a label, a heading). Only a part with no elements inside it can
    // be reworded. The page may write its own text into it again later (names, the timer), so a change
    // there is put back to the operator's words before the next paint. The original is kept to restore.
    let wording = false;
    function applyWording() {
        wording = true;
        try {
            parts().forEach((el) => {
                if (el.hasAttribute('data-nz-custom') || el.childElementCount > 0) return;
                const t = layout[el.dataset.layout || ''] && layout[el.dataset.layout || ''].tx && layout[el.dataset.layout || ''].tx.t;
                if (t) {
                    if (el.dataset.nzOrig === undefined) el.dataset.nzOrig = el.textContent || '';
                    if (el.textContent !== t) el.textContent = t;
                } else if (el.dataset.nzOrig !== undefined) {
                    el.textContent = el.dataset.nzOrig;
                    delete el.dataset.nzOrig;
                }
            });
        } finally { wording = false; }
    }
    let wordingQueued = false;
    new MutationObserver(() => {
        if (wording || wordingQueued || !document.querySelector('[data-nz-orig]')) return;
        wordingQueued = true;
        queueMicrotask(() => { wordingQueued = false; applyWording(); });
    }).observe(body, { childList: true, characterData: true, subtree: true });

    function refreshText() { syncCustom(); applyText(); applyWording(); }

    function applyAll() {
        refreshText();
        nameItems();
        const measured = measureGroups();
        parts().forEach((el) => {
            const key = el.dataset.layout;
            if (key !== dragKey) applyPart(el, entryOf(key));
        });
        if (measured) {
            void document.documentElement.offsetWidth;   // place everything before transitions come back
            document.documentElement.removeAttribute('data-layout-settling');
        }
        releaseClipped();
        // Parts with a transition (pick and ban slots) are only where they end up once it has run.
        setTimeout(releaseClipped, 400);
        if (editing) refreshPanel();
    }

    const style = document.createElement('style');
    style.textContent = `
        @keyframes nz-in-fade { from { opacity: 0; } }
        @keyframes nz-in-up { from { opacity: 0; transform: translateY(40px); } }
        @keyframes nz-in-down { from { opacity: 0; transform: translateY(-40px); } }
        @keyframes nz-in-left { from { opacity: 0; transform: translateX(-80px); } }
        @keyframes nz-in-right { from { opacity: 0; transform: translateX(80px); } }
        @keyframes nz-in-pop { from { opacity: 0; transform: scale(0.6); } }
        @keyframes nz-in-blur { from { opacity: 0; filter: blur(14px); } }
        @keyframes nz-lp-pulse { 50% { transform: scale(1.08); opacity: 0.85; } }
        @keyframes nz-lp-float { 50% { transform: translateY(-10px); } }
        @keyframes nz-lp-flicker { 0%, 18%, 22%, 62%, 100% { opacity: 1; } 20%, 60% { opacity: 0.35; } 64% { opacity: 0.7; } 66% { opacity: 1; } }
        @keyframes nz-lp-shimmer { from { background-position: 100% 0, 0 0; } to { background-position: 0% 0, 0 0; } }
        .nz-custom-text { position: absolute; left: 960px; top: 540px; width: max-content; max-width: 1760px;
            white-space: pre-wrap; text-align: center; z-index: 40; pointer-events: none;
            font: 600 48px/1.2 var(--ov-font-body, Kanit, 'Segoe UI', sans-serif); color: #fff;
            text-shadow: 0 2px 6px rgba(0, 0, 0, 0.55); }
        .nz-custom-img { position: absolute; left: 50%; top: 50%; max-width: none; pointer-events: none; }
        .nz-custom-img[data-nz-layer="front"] { z-index: 39; }
        .nz-group { position: absolute; pointer-events: none; }
        [data-layout-hidden] { visibility: hidden !important; }
        [data-layout-settling] [data-layout] { transition: none !important; }
        [data-layout-overflow] { overflow: visible !important; }
        .pick-section[data-layout-overflow]::before, .pick-section[data-layout-overflow]::after { visibility: hidden !important; }`;
    document.head.appendChild(style);

    // The first layout a page gets is where things are, not a move: without this, every
    // refresh of the OBS source slid the moved slots in from their old places (the slots
    // have a transition). A timer, not requestAnimationFrame: OBS may not paint a hidden source.
    let first = true;
    socket.on('stateUpdate', (state) => {
        const next = state && state.layout && state.layout[scene];
        layout = next && typeof next === 'object' ? next : {};
        if (first) document.documentElement.setAttribute('data-layout-settling', '');
        applyAll();
        if (first) {
            first = false;
            setTimeout(() => document.documentElement.removeAttribute('data-layout-settling'), 100);
        }
    });

    // The 400 ms re-check above assumes the transition runs on time. A page nobody is
    // looking at (a background tab; OBS may throttle a source that is not showing) runs it
    // late, so check again whenever a part's move actually finishes.
    document.addEventListener('transitionend', (ev) => {
        const el = /** @type {HTMLElement} */ (ev.target);
        if ((ev.propertyName === 'translate' || ev.propertyName === 'scale') && el.hasAttribute('data-layout')) releaseClipped();
    });

    // A board rebuilt its rows, or a new card appeared: name and place them before they are
    // painted (observer callbacks run before the next frame), so nothing flashes in its old spot.
    new MutationObserver((records) => {
        const relevant = records.some((r) => (r.target instanceof HTMLElement && r.target.hasAttribute('data-layout-items'))
            || Array.from(r.addedNodes).some((n) => n instanceof HTMLElement
                && (n.matches('[data-layout], [data-layout-items]') || !!n.querySelector('[data-layout], [data-layout-items]'))));
        if (relevant) applyAll();
    }).observe(body, { childList: true, subtree: true });

    if (!editing) return;

    // ------------------------------------------------------------------ editor

    const T = th ? {
        title: 'จัดตำแหน่ง overlay', scene: {
            draft: 'หน้าดราฟต์', result: 'หน้าผลดราฟต์', teams: 'รายชื่อทีม', analytics: 'กระดานสถิติ',
            standings: 'ตารางคะแนน', matchup: 'เจอกันมาก่อน', 'team-drafts': 'พิค/แบนของทีม',
            'team-card': 'การ์ดทีม', prev: 'พิค/แบนเกมก่อน',
            scene: 'ฉากคั่นรายการ', vs: 'หน้า VS', 'lower-third': 'แถบชื่อ', scoreboard: 'สกอร์บอร์ด'
        },
        helpTitle: 'วิธีใช้และคีย์ลัด',
        help: [
            'คลิกชิ้นส่วนบนภาพเพื่อเลือก แล้วลากเพื่อย้าย',
            'ลากมุมกรอบสีฟ้าเพื่อย่อหรือขยาย',
            'Alt+คลิก หรือปุ่ม "เลือกทั้งกลุ่ม" เลือกกลุ่มที่ครอบชิ้นนั้นอยู่',
            'ปุ่มลูกศร ขยับทีละ 1 px · Shift+ลูกศร ทีละ 10 px',
            'ระหว่างลากจะดูดเข้าขอบและกึ่งกลาง (เส้นสีชมพู) กด Ctrl ค้างไว้เพื่อลากอิสระ',
            'H ซ่อน/แสดง · Esc เลิกเลือก · Ctrl+Z ย้อนกลับ',
            'คลิกชิ้นที่อยู่ในกลุ่มบนภาพจะเลือกทั้งกลุ่ม เลือกชิ้นเดียวได้จากรายการด้านล่าง'
        ],
        tabLayout: 'ตำแหน่ง', tabStyle: 'สไตล์',
        snap: 'ดูดเข้าเส้นนำ',
        none: 'ยังไม่ได้เลือกชิ้นส่วน', noneHint: 'คลิกที่ภาพทางซ้าย หรือเลือกจากรายการด้านล่าง',
        size: 'ขนาด %', parent: 'เลือกทั้งกลุ่ม', hide: 'ซ่อน', show: 'แสดง', reset: 'คืนที่เดิม',
        parts: 'ชิ้นส่วนทั้งหมด', resetAll: 'คืนค่าเดิมทั้งหน้า', undo: 'ย้อนกลับ',
        confirmReset: 'คืนทุกชิ้นส่วนของหน้านี้กลับตำแหน่งเดิมใช่ไหม',
        saved: 'บันทึกอัตโนมัติ · OBS เปลี่ยนตามทันที',
        offline: 'ไม่ได้เชื่อมต่อ Nuzka ยังไม่ได้บันทึก เปิดแอพไว้แล้วลองใหม่',
        textStyle: 'ปรับแต่งข้อความ', grpText: 'ตัวอักษร สี ขนาด', grpEdge: 'ขอบและเงา', grpFx: 'ไล่สีและเรืองแสง', grpAnim: 'แอนิเมชัน',
        refused: 'เซิร์ฟเวอร์ไม่รับการแก้ไข: ', notShown: 'ตอนนี้ไม่แสดง', moved: 'ย้ายแล้ว',
        text: 'ข้อความ', wording: 'ถ้อยคำ', wordingNote: 'แก้ข้อความของป้าย/หัวข้อ ช่องที่เว็บเขียนทับเองอย่างชื่อทีมให้แก้ที่แท็บ Style หรือหน้า Control',
        font: 'ฟอนต์', fontDefault: 'ตามหน้านี้', fontSize: 'ขนาด (px)', weight: 'ความหนา', colour: 'สี', byPage: 'ตามเดิม',
        align: 'จัดแนว', alignNote: 'มีผลกับข้อความหลายบรรทัดหรือกล่องที่กว้างกว่าตัวอักษร', spacing: 'ระยะห่างตัวอักษร', caseLabel: 'ตัวพิมพ์',
        caseNone: 'ตามเดิม', caseUpper: 'ตัวใหญ่ทั้งหมด', caseLower: 'ตัวเล็กทั้งหมด', caseTitle: 'ขึ้นต้นด้วยตัวใหญ่',
        outline: 'ขอบตัวอักษร', outlineWidth: 'หนา', shadow: 'เงา', shadowBlur: 'เบลอ', shadowX: 'เงา X', shadowY: 'เงา Y',
        weightNames: { 300: 'บาง', 400: 'ปกติ', 500: 'กลาง', 600: 'กึ่งหนา', 700: 'หนา', 800: 'หนามาก', 900: 'หนาที่สุด' },
        resetText: 'คืนสไตล์ข้อความ',
        fxGradient: 'ไล่สีตัวอักษร', fxGradientFrom: 'สีต้น', fxGradientTo: 'สีปลาย', fxAngle: 'มุม (°)',
        fxGlow: 'เรืองแสง', fxGlowStrength: 'ความแรง', fxEntrance: 'ตอนขึ้นจอ', fxNone: 'ไม่มี',
        fxIn: { fade: 'ค่อยๆ ชัด', up: 'เลื่อนขึ้น', down: 'เลื่อนลง', left: 'เลื่อนจากซ้าย', right: 'เลื่อนจากขวา', pop: 'เด้งขึ้น', blur: 'เบลอแล้วชัด' },
        fxDuration: 'ความเร็ว (ms)', fxDelay: 'หน่วง (ms)', fxPreview: 'ดูตัวอย่าง', fxLoop: 'เล่นวน',
        fxLp: { pulse: 'เต้นตุบๆ', shimmer: 'แสงวิ่งผ่าน', float: 'ลอยขึ้นลง', flicker: 'กะพริบ' }, fxPeriod: 'รอบ (วินาที)',
        fxNote: 'เอฟเฟกต์ตอนขึ้นจอเล่นเมื่อโหลดหน้าหรือกดดูตัวอย่าง ใน OBS ให้ตั้ง "รีเฟรชเมื่อฉากถูกเปิด" ถ้าอยากให้เล่นทุกครั้งที่ฉากขึ้น', addText: '+ เพิ่มข้อความ', deleteText: 'ลบ', newText: 'ข้อความใหม่',
        confirmDelete: 'ลบข้อความนี้ใช่ไหม', noHost: 'หน้านี้ยังเพิ่มข้อความเองไม่ได้', customName: 'ข้อความ',
        addImage: '+ เพิ่มภาพ', imageName: 'ภาพ', replaceImage: 'เปลี่ยนภาพ', confirmDeleteImage: 'ลบภาพนี้ใช่ไหม',
        imagesFull: 'หน้านี้มีภาพครบ 20 ภาพแล้ว', uploadFailed: 'อัปโหลดภาพไม่สำเร็จ: ',
        layer: 'ชั้น', layerBack: 'หลังการ์ดและโลโก้', layerFront: 'หน้าการ์ดและภาพฮีโร่',
        group: 'กลุ่ม', groupNone: 'ไม่อยู่ในกลุ่ม', groupNew: '+ กลุ่มใหม่', groupName: 'กลุ่มของฉัน', ungroup: 'ยกเลิกกลุ่ม',
        groupsFull: 'หน้านี้มีกลุ่มครบ 20 กลุ่มแล้ว'
    } : {
        title: 'Edit overlay layout', scene: {
            draft: 'Draft overlay', result: 'Result', teams: 'Team list', analytics: 'Stats board',
            standings: 'Standings', matchup: 'Head to head', 'team-drafts': 'Team picks & bans',
            'team-card': 'Team card', prev: 'Previous picks & bans',
            scene: 'Break scenes', vs: 'VS screen', 'lower-third': 'Lower third', scoreboard: 'Scoreboard'
        },
        helpTitle: 'How to use and shortcuts',
        help: [
            'Click a part on the picture to select it, then drag to move it',
            'Drag a corner of the blue frame to resize',
            'Alt+click or "Select group" picks the group around it',
            'Arrow keys move 1 px · Shift+arrow 10 px',
            'Parts snap to edges and centres (pink lines); hold Ctrl to drag freely',
            'H hide/show · Esc deselect · Ctrl+Z undo',
            'Clicking a grouped part on the picture selects its group; pick a single member from the list below'
        ],
        tabLayout: 'Layout', tabStyle: 'Style',
        snap: 'Snap to guides',
        none: 'Nothing selected', noneHint: 'Click a part on the picture, or pick one from the list below',
        size: 'Size %', parent: 'Select group', hide: 'Hide', show: 'Show', reset: 'Reset',
        parts: 'All parts', resetAll: 'Reset whole overlay', undo: 'Undo',
        confirmReset: 'Put every part of this overlay back where it was?',
        saved: 'Saved automatically · OBS updates right away',
        offline: 'Not connected to Nuzka, so nothing is saved. Keep the app open and try again.',
        textStyle: 'Text style', grpText: 'Font, colour, size', grpEdge: 'Outline and shadow', grpFx: 'Gradient and glow', grpAnim: 'Animation',
        refused: 'The server refused the change: ', notShown: 'not showing now', moved: 'moved',
        text: 'Text', wording: 'Wording', wordingNote: 'Changes a label or heading. Text the page fills in itself, such as team names, is edited on the Style tab or in Control.',
        font: 'Font', fontDefault: 'As the page', fontSize: 'Size (px)', weight: 'Weight', colour: 'Colour', byPage: 'As designed',
        align: 'Align', alignNote: 'Shows on multi-line text or a box wider than its letters', spacing: 'Letter spacing', caseLabel: 'Case',
        caseNone: 'As designed', caseUpper: 'UPPERCASE', caseLower: 'lowercase', caseTitle: 'Capitalise Each Word',
        outline: 'Outline', outlineWidth: 'Width', shadow: 'Shadow', shadowBlur: 'Blur', shadowX: 'Shadow X', shadowY: 'Shadow Y',
        weightNames: { 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Black' },
        resetText: 'Reset text style',
        fxGradient: 'Gradient fill', fxGradientFrom: 'From', fxGradientTo: 'To', fxAngle: 'Angle (°)',
        fxGlow: 'Glow', fxGlowStrength: 'Strength', fxEntrance: 'Entrance', fxNone: 'None',
        fxIn: { fade: 'Fade in', up: 'Slide up', down: 'Slide down', left: 'Slide from left', right: 'Slide from right', pop: 'Pop', blur: 'Blur in' },
        fxDuration: 'Speed (ms)', fxDelay: 'Delay (ms)', fxPreview: 'Preview', fxLoop: 'Loop',
        fxLp: { pulse: 'Pulse', shimmer: 'Shimmer', float: 'Float', flicker: 'Flicker' }, fxPeriod: 'Period (s)',
        fxNote: 'An entrance plays when the page loads or when you press Preview. In OBS, tick "Refresh browser when scene becomes active" if you want it every time the scene comes up.', addText: '+ Add text', deleteText: 'Delete', newText: 'New text',
        confirmDelete: 'Delete this text?', noHost: 'Adding your own text is not available on this page yet', customName: 'Text',
        addImage: '+ Add image', imageName: 'Image', replaceImage: 'Replace picture', confirmDeleteImage: 'Delete this picture?',
        imagesFull: 'This page already has 20 pictures', uploadFailed: 'Could not upload the picture: ',
        layer: 'Layer', layerBack: 'Behind the cards and logos', layerFront: 'In front of the cards and hero art',
        group: 'Group', groupNone: 'No group', groupNew: '+ New group', groupName: 'My group', ungroup: 'Ungroup',
        groupsFull: 'This page already has 20 groups'
    };

    const NAMES = th ? {
        banner: 'แบนเนอร์ทั้งแถบ', center: 'กล่องกลาง', tournament: 'ชื่อทัวร์นาเมนต์', score: 'แถวคะแนน',
        'score-numbers': 'ตัวเลขคะแนน', timer: 'เวลา', 'match-title': 'ชื่อแมตช์',
        divider: 'เส้นแบ่งกลาง', header: 'หัวข้อ (ชื่อ + คำอธิบาย)', title: 'ชื่อหัวข้อ', subtitle: 'คำอธิบายใต้หัวข้อ',
        note: 'ข้อความแจ้ง (ตอนไม่มีข้อมูล)', grid: 'การ์ดทีมทั้งหมด', board: 'ตารางทั้งหมด', summary: 'ตัวเลขสรุป',
        groups: 'ตารางทุกกลุ่ม', scope: 'ขอบเขตข้อมูล', columns: 'คอลัมน์ทั้งหมด', games: 'ทุกเกม',
        logo: 'โลโก้', 'side-label': 'ป้ายฝั่ง', name: 'ชื่อทีม', tiles: 'ช่องตัวเลขทั้งหมด',
        'heroes-column': 'คอลัมน์ฮีโร่', 'players-column': 'คอลัมน์ผู้เล่น',
        'game-tag': 'ป้ายเกมที่เท่าไหร่', meetings: 'ซีรีส์ที่เคยเจอกัน',
        kicker: 'ชื่อทัวร์นาเมนต์ (บรรทัดบน)', headline: 'หัวเรื่องใหญ่', subline: 'บรรทัดใต้หัวเรื่อง',
        countdown: 'นาฬิกานับถอยหลัง', 'score-line': 'คะแนนปัจจุบัน', winner: 'ป้ายผู้ชนะ', 'bottom-bar': 'แถบล่าง',
        'side-blue': 'ฝั่งน้ำเงิน', 'side-red': 'ฝั่งแดง', 'vs-mark': 'ตัวอักษร VS', footer: 'แถบล่าง (รายการ + แมตช์)',
        'lower-third': 'แถบชื่อทั้งหมด', scoreboard: 'สกอร์บอร์ดทั้งแถบ', 'event-tab': 'ป้ายชื่อรายการ'
    } : {
        banner: 'Whole banner', center: 'Centre block', tournament: 'Tournament name', score: 'Score row',
        'score-numbers': 'Score numbers', timer: 'Timer', 'match-title': 'Match title',
        divider: 'Centre divider', header: 'Heading (title + subtitle)', title: 'Title', subtitle: 'Subtitle',
        note: 'Message (when there is no data)', grid: 'All team cards', board: 'Whole table', summary: 'Summary figures',
        groups: 'All groups', scope: 'Data range', columns: 'Both columns', games: 'All games',
        logo: 'Logo', 'side-label': 'Side label', name: 'Team name', tiles: 'All number tiles',
        'heroes-column': 'Heroes column', 'players-column': 'Players column',
        'game-tag': 'Game number tag', meetings: 'Previous meetings',
        kicker: 'Tournament name (top line)', headline: 'Big headline', subline: 'Line under the headline',
        countdown: 'Countdown clock', 'score-line': 'Current score', winner: 'Winner label', 'bottom-bar': 'Bottom bar',
        'side-blue': 'Blue side', 'side-red': 'Red side', 'vs-mark': 'VS mark', footer: 'Bottom bar (event + match)',
        'lower-third': 'All lower thirds', scoreboard: 'Whole scoreboard', 'event-tab': 'Event name tab'
    };

    const ITEMS = th
        ? { team: 'การ์ดทีม', row: 'แถว', group: 'กลุ่ม', tile: 'ช่องตัวเลข', game: 'เกม', card: 'แถบชื่อ' }
        : { team: 'Team card', row: 'Row', group: 'Group', tile: 'Tile', game: 'Game', card: 'Lower third' };

    function nameOf(key) {
        if (NAMES[key]) return NAMES[key];
        const custom = /^text-(\d+)$/.exec(key);
        if (custom && layout[key] && layout[key].k) {
            const words = ((layout[key].tx && layout[key].tx.t) || '').replace(/\s+/g, ' ').trim();
            return `${T.customName} ${custom[1]}${words ? ': ' + (words.length > 24 ? words.slice(0, 24) + '…' : words) : ''}`;
        }
        const added = /^(image|grp)-(\d+)$/.exec(key);
        if (added && layout[key] && layout[key].k) return `${added[1] === 'image' ? T.imageName : T.groupName} ${added[2]}`;
        const item = /^(team|row|group|tile|game|card)-(\d+)$/.exec(key);
        if (item) return `${ITEMS[item[1]]} ${item[2]}`;
        const m = /^(blue|red)-(.+?)(?:-(\d+))?$/.exec(key);
        if (!m) return key;
        const side = th ? (m[1] === 'blue' ? 'น้ำเงิน' : 'แดง') : (m[1] === 'blue' ? 'Blue' : 'Red');
        const n = m[3] ? ' ' + m[3] : '';
        const what = th ? {
            bans: `แบนฝั่ง${side}`, ban: `แบน${side}${n}`, 'ban-label': `ป้าย BAN ฝั่ง${side}`,
            picks: `พิคฝั่ง${side}`, pick: `พิค${side}${n}`, team: `ทีม${side}`, half: `ครึ่งฝั่ง${side}`,
            header: `หัวฝั่ง${side} (ชื่อ + แบน)`, column: `คอลัมน์ฝั่ง${side}`, score: `คะแนนซีรีส์ฝั่ง${side}`,
            logo: `โลโก้ทีม${side}`, name: `ชื่อทีม${side}`, tag: `แท็กทีม${side}`
        } : {
            bans: `${side} bans`, ban: `${side} ban${n}`, 'ban-label': `${side} "BAN" label`,
            picks: `${side} picks`, pick: `${side} pick${n}`, team: `${side} team`, half: `${side} half`,
            header: `${side} header (name + bans)`, column: `${side} column`, score: `${side} series score`,
            logo: `${side} logo`, name: `${side} team name`, tag: `${side} team tag`
        };
        return what[m[2]] || key;
    }

    // The editor's own chrome lives on <html>, outside <body>, so fitting the stage to
    // the window (a transform on <body>) does not shrink it.
    const PANEL_W = 400;
    document.documentElement.classList.add('layout-editing');
    style.textContent += `
        html.layout-editing { overflow: hidden; background: #2b2f36
            repeating-conic-gradient(#30353d 0 25%, #2b2f36 0 50%) 0 0 / 32px 32px; }
        html.layout-editing body { transform-origin: 0 0; box-shadow: 0 0 0 1px #ffffff33; }
        html.layout-editing [data-layout-hidden] { visibility: visible !important; opacity: 0.25; }
        html.layout-editing body.overlay-hidden .pick-section { transform: none !important; }
        html.layout-editing [data-layout].layout-dragging { transition: none !important; }
        .le-box { position: fixed; pointer-events: none; z-index: 2147483000; border-radius: 3px; }
        .le-guide { position: fixed; pointer-events: none; z-index: 2147483001; background: #ff3fd0; display: none; }
        .le-guide.v { width: 1px; }
        .le-handle { position: fixed; z-index: 2147483002; width: 12px; height: 12px; box-sizing: border-box; display: none;
            background: #fff; border: 2px solid #3da5ff; border-radius: 2px; }
        .le-handle[data-corner="nw"], .le-handle[data-corner="se"] { cursor: nwse-resize; }
        .le-handle[data-corner="ne"], .le-handle[data-corner="sw"] { cursor: nesw-resize; }
        .le-guide.h { height: 1px; }
        .le-hover { outline: 1px dashed #ffffffaa; }
        .le-sel { outline: 2px solid #3da5ff; box-shadow: 0 0 0 4px #3da5ff33; }
        .le-sel > span { position: absolute; left: -2px; bottom: 100%; margin-bottom: 4px; white-space: nowrap;
            background: #3da5ff; color: #fff; font: 600 12px 'Segoe UI', Kanit, sans-serif; padding: 2px 6px; border-radius: 3px; }
        #layout-editor { position: fixed; top: 0; right: 0; bottom: 0; width: ${PANEL_W}px; z-index: 2147483001;
            background: #16191e; color: #e6e9ef; font: 14px/1.5 'Segoe UI', Kanit, sans-serif;
            display: flex; flex-direction: column; border-left: 1px solid #2c323b; }
        #layout-editor * { box-sizing: border-box; font: inherit; color: inherit; }
        #layout-editor h1 { font-size: 16px; font-weight: 700; margin: 0; line-height: 1.3; }
        #layout-editor .le-head { padding: 14px 16px 12px; }
        #layout-editor .le-sec { padding: 14px 16px; border-bottom: 1px solid #2c323b; }
        #layout-editor .le-muted { color: #9aa3b2; font-size: 12.5px; margin: 4px 0 0; }
        #layout-editor .le-status { display: flex; gap: 8px; align-items: baseline; font-size: 12.5px; margin: 8px 0 0;
            padding: 6px 10px; border-radius: 6px; background: #14261b; color: #a8e6bd; }
        #layout-editor .le-status::before { content: ''; flex: 0 0 8px; height: 8px; border-radius: 50%; background: #3ecf6e; transform: translateY(-1px); }
        #layout-editor .le-status.bad { background: #4a1d22; color: #ffb4b4; }
        #layout-editor .le-status.bad::before { background: #ff6b6b; }
        /* หัวข้อพับได้ (ผู้ใช้ขอให้หน้าแก้ไขเข้าใจง่าย 2026-12-07): ซ่อนรายละเอียดไว้จนกว่าจะเปิดดู */
        #layout-editor summary { list-style: none; cursor: pointer; display: flex; align-items: center; gap: 8px; user-select: none; }
        #layout-editor summary::-webkit-details-marker { display: none; }
        #layout-editor summary::before { content: ''; flex: 0 0 7px; height: 7px; margin: 0 2px; border-right: 2px solid #9aa3b2;
            border-bottom: 2px solid #9aa3b2; transform: rotate(-45deg); transition: transform 0.15s; }
        #layout-editor details[open] > summary::before { transform: rotate(45deg) translate(-2px, -2px); }
        #layout-editor summary:focus-visible, #layout-editor button:focus-visible { outline: 2px solid #3da5ff; outline-offset: 2px; }
        @media (prefers-reduced-motion: reduce) { #layout-editor summary::before { transition: none; } }
        #layout-editor .le-help { margin-top: 8px; font-size: 12.5px; color: #9aa3b2; }
        #layout-editor .le-help > summary { color: #c9ced8; width: max-content; }
        #layout-editor .le-help ul { margin: 6px 0 0; padding: 8px 10px 8px 26px; background: #1b2027; border-radius: 6px; }
        #layout-editor .le-help li { margin: 3px 0; }
        #layout-editor .le-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin: 0 16px 12px; padding: 4px;
            background: #0f1216; border: 1px solid #2c323b; border-radius: 8px; }
        #layout-editor .le-tabs button { border: none; border-radius: 6px; background: none; padding: 7px 0;
            font-size: 14px; font-weight: 600; color: #9aa3b2; }
        #layout-editor .le-tabs button:hover:not(.on) { background: #1b2027; color: #e6e9ef; }
        #layout-editor .le-tabs button.on { background: #24486f; color: #fff; box-shadow: inset 0 0 0 1px #3da5ff; }
        #layout-editor .le-empty { display: flex; flex-direction: column; gap: 4px; align-items: center; text-align: center;
            padding: 22px 16px; color: #9aa3b2; font-size: 12.5px; }
        #layout-editor .le-empty b { color: #e6e9ef; font-size: 14px; }
        #layout-editor .le-empty[hidden], #layout-editor [data-selsec][hidden] { display: none; }
        #layout-editor .le-selname { font-weight: 700; font-size: 15px; margin-bottom: 10px; }
        #layout-editor .le-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
        #layout-editor label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: #9aa3b2; }
        #layout-editor input, #layout-editor select, #layout-editor textarea { width: 100%; background: #0f1216; border: 1px solid #353c47; border-radius: 5px;
            padding: 5px 7px; color: #e6e9ef; font-size: 13px; }
        #layout-editor input:focus, #layout-editor select:focus, #layout-editor textarea:focus { outline: none; border-color: #3da5ff; box-shadow: 0 0 0 2px #3da5ff40; }
        #layout-editor input:disabled { opacity: 0.45; }
        #layout-editor label.le-snap { flex-direction: row; align-items: center; gap: 6px; cursor: pointer; font-size: 12.5px; color: #c9ced8; }
        #layout-editor label.le-snap input { width: auto; margin: 0; }
        #layout-editor .le-row { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 12px; }
        #layout-editor .le-row[hidden], #layout-editor .le-row label[hidden] { display: none; }
        #layout-editor .le-row label { display: flex; flex-direction: row; align-items: center; gap: 6px; }
        #layout-editor button { background: #262c35; border: 1px solid #3a424e; border-radius: 5px; padding: 6px 12px;
            cursor: pointer; font-size: 12.5px; white-space: nowrap; }
        #layout-editor button:hover:not(:disabled) { background: #313946; }
        #layout-editor button:disabled { opacity: 0.4; cursor: default; }
        #layout-editor button.danger { border-color: #6b2a31; color: #ffb4b4; }
        #layout-editor .le-partshead { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px 6px; }
        #layout-editor .le-partshead b { font-size: 13px; color: #c9ced8; }
        #layout-editor .le-list { flex: 1; overflow: auto; padding: 2px 8px 12px; }
        #layout-editor .le-item { display: flex; align-items: center; gap: 6px; padding: 4px 6px; min-height: 30px; border-radius: 5px; cursor: pointer; font-size: 13px; }
        #layout-editor .le-item:hover { background: #20262e; }
        #layout-editor .le-item.sel { background: #1c3550; box-shadow: inset 2px 0 0 #3da5ff; }
        #layout-editor .le-item .le-n { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        #layout-editor .le-item.off .le-n { opacity: 0.45; text-decoration: line-through; }
        #layout-editor .le-item .le-tag { font-size: 11px; color: #3da5ff; }
        #layout-editor .le-item .le-eye { display: flex; padding: 4px; background: none; border: none; color: #9aa3b2; border-radius: 4px; }
        #layout-editor .le-item .le-eye:hover { color: #e6e9ef; background: #313946; }
        #layout-editor .le-item.off .le-eye { color: #ffb4b4; }
        #layout-editor .le-foot { padding: 10px 16px; border-top: 1px solid #2c323b; display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
        #layout-editor .le-foot .le-snap { margin-right: auto; }
        #layout-editor .le-pane { flex: 1; min-height: 0; display: flex; flex-direction: column; border-top: 1px solid #2c323b; }
        #layout-editor .le-pane[hidden] { display: none; }
        #layout-editor .le-style { flex: 1; overflow: auto; padding-bottom: 16px; }
        #layout-editor .st-sec { border-bottom: 1px solid #2c323b; }
        #layout-editor .st-sec > summary { padding: 12px 16px; font-size: 14px; font-weight: 700; }
        #layout-editor .st-sec > summary:hover { background: #1b2027; }
        #layout-editor .st-sec > :not(summary) { margin-left: 16px; margin-right: 16px; }
        #layout-editor .st-sec[open] { padding-bottom: 14px; }
        #layout-editor .st-hint { color: #9aa3b2; font-size: 12px; margin: 0 0 8px; display: block; }
        #layout-editor .st-row { display: grid; grid-template-columns: 128px 1fr auto; align-items: center; gap: 8px;
            margin: 6px 0; font-size: 12.5px; color: #c9ced8; }
        #layout-editor .st-row.st-check { display: flex; flex-direction: row; justify-content: flex-start; align-items: center; gap: 8px; text-align: left; }
        #layout-editor .st-row.st-check input { order: 0; margin: 0; width: auto; flex: 0 0 auto; } #layout-editor .st-row.st-check .st-label { order: 1; }
        #layout-editor .st-note { grid-column: 2 / 4; color: #9aa3b2; font-size: 11.5px; margin-top: -2px; }
        #layout-editor .st-note:empty { display: none; }
        #layout-editor select.st-input, #layout-editor input.st-input { min-width: 0; font-size: 13px; }
        #layout-editor input.st-input.short { width: 90px; }
        #layout-editor .st-players { display: grid; gap: 4px; margin: 6px 0 8px; }
        #layout-editor .st-colour { width: 44px; height: 28px; padding: 0; border: 1px solid #353c47; border-radius: 5px; background: none; }
        #layout-editor .st-hex { font-family: Consolas, monospace; font-size: 11.5px; color: #9aa3b2; }
        #layout-editor .st-range { width: 100%; padding: 0; border: none; background: none; box-shadow: none; }
        #layout-editor .st-value { min-width: 32px; text-align: right; font-size: 12px; color: #9aa3b2; }
        #layout-editor .st-btn { margin-top: 8px; }
        #layout-editor .st-btn.small { margin-top: 0; padding: 4px 9px; font-size: 12px; }
        #layout-editor .st-lib { margin-top: 8px; display: flex; flex-direction: column; gap: 4px; }
        #layout-editor .st-libitem { display: flex; align-items: center; justify-content: space-between; gap: 8px;
            padding: 4px 8px; background: #1b2027; border-radius: 5px; font-size: 12.5px; }
        #layout-editor .st-libname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        #layout-editor .st-image { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 8px 0;
            padding: 8px 10px; background: #1b2027; border-radius: 6px; font-size: 12.5px; }
        #layout-editor .st-imageinfo { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
        #layout-editor .st-imageinfo .st-hint { margin: 0; }
        #layout-editor .st-buttons { display: flex; gap: 6px; flex-wrap: wrap; }
        #layout-editor .le-top { flex: 0 1 auto; max-height: 62%; overflow: auto; }
        #layout-editor .tx-h { display: flex; align-items: center; justify-content: space-between; font-weight: 700; margin: 0 0 8px; }
        #layout-editor .tx-group { border: 1px solid #2c323b; border-radius: 6px; margin: 6px 0; background: #1a1e24; }
        #layout-editor .tx-group > summary { padding: 8px 10px; font-size: 13px; font-weight: 600; }
        #layout-editor .tx-group > :not(summary) { margin-left: 10px; margin-right: 10px; }
        #layout-editor .tx-group[open] { padding-bottom: 8px; }
        /* จุดสีฟ้า = กลุ่มนี้มีค่าที่ตั้งเองอยู่ */
        #layout-editor .tx-group.set > summary::after { content: ''; width: 7px; height: 7px; border-radius: 50%; background: #3da5ff; margin-left: auto; }
        #layout-editor .tx-row { display: grid; grid-template-columns: 104px 1fr; align-items: center; gap: 8px; margin: 6px 0; font-size: 12.5px; color: #c9ced8; }
        #layout-editor .tx-row > .tx-l { color: #9aa3b2; }
        #layout-editor .tx-row select, #layout-editor .tx-row input[type=number], #layout-editor .tx-row textarea { min-width: 0; padding: 4px 6px; }
        #layout-editor .tx-row textarea { resize: vertical; min-height: 44px; font-family: inherit; }
        #layout-editor .tx-pair { display: flex; align-items: center; gap: 6px; }
        #layout-editor .tx-pair > * { flex: 1; min-width: 0; }
        #layout-editor .tx-pair > button { flex: 0 0 auto; padding: 3px 7px; font-size: 11.5px; }
        #layout-editor input[type=color].tx-colour { width: 40px; flex: 0 0 40px; height: 26px; padding: 0; border: 1px solid #353c47; border-radius: 5px; background: none; }
        #layout-editor .tx-seg { display: flex; gap: 4px; }
        #layout-editor .tx-seg button { flex: 1; padding: 3px 0; }
        #layout-editor .tx-seg button.on { background: #1c3550; border-color: #3da5ff; }
        #layout-editor .tx-note { grid-column: 1 / 3; color: #9aa3b2; font-size: 11.5px; margin-top: -2px; }
        #layout-editor [data-a="previewFx"] { margin: 4px 0 2px; }
    `;

    const hoverBox = Object.assign(document.createElement('div'), { className: 'le-box le-hover' });
    const selBox = Object.assign(document.createElement('div'), { className: 'le-box le-sel' });
    selBox.appendChild(document.createElement('span'));
    const panel = document.createElement('div');
    panel.id = 'layout-editor';
    panel.innerHTML = `
        <div class="le-head">
            <h1></h1>
            <p class="le-status" data-status role="status"></p>
            <details class="le-help"><summary data-helptitle></summary><ul data-help></ul></details>
        </div>
        <div class="le-tabs" role="tablist">
            <button data-tab="layout" class="on" role="tab"></button>
            <button data-tab="style" role="tab"></button>
        </div>
        <div class="le-pane" data-pane="layout">
        <div class="le-top">
        <div class="le-sec le-empty" data-empty><b data-emptytitle></b><span data-emptyhint></span></div>
        <div class="le-sec" data-selsec hidden>
            <div class="le-selname" data-selname></div>
            <div class="le-grid">
                <label>X <input type="number" data-f="x" step="1"></label>
                <label>Y <input type="number" data-f="y" step="1"></label>
                <label><span data-sizelabel></span><input type="number" data-f="s" step="5" min="5" max="400"></label>
            </div>
            <div class="le-row">
                <button data-a="parent"></button>
                <button data-a="hide"></button>
                <button data-a="reset"></button>
                <button data-a="deleteText" class="danger" hidden></button>
            </div>
            <div class="le-row" data-imgrow hidden>
                <button data-a="replaceImage"></button>
                <label><span data-layerlabel></span> <select data-layer>
                    <option value="back"></option><option value="front"></option></select></label>
            </div>
            <div class="le-row" data-grouprow>
                <label><span data-grouplabel></span> <select data-group></select></label>
                <button data-a="ungroup" hidden></button>
            </div>
        </div>
        <div class="le-sec" data-textsec hidden></div>
        </div>
        <div class="le-partshead"><b data-partstitle></b><button data-a="addText"></button><button data-a="addImage"></button>
            <input type="file" data-imagefile accept="image/png,image/jpeg,image/webp,image/gif" hidden></div>
        <div class="le-list" data-list></div>
        <div class="le-foot">
            <label class="le-snap"><input type="checkbox" data-snap> <span data-snaplabel></span></label>
            <button data-a="undo" title="Ctrl+Z"></button>
            <button data-a="resetAll" class="danger"></button>
        </div>
        </div>
        <div class="le-pane" data-pane="style" hidden><div class="le-style" data-style></div></div>`;
    // เส้นนำตอนลาก แบบ Photoshop/OBS (ผู้ใช้ขอ 2026-09-30): แนวตั้งหนึ่งเส้น แนวนอนหนึ่งเส้น
    const guideV = Object.assign(document.createElement('div'), { className: 'le-guide v' });
    const guideH = Object.assign(document.createElement('div'), { className: 'le-guide h' });
    // มุมจับสำหรับย่อขยาย (ผู้ใช้ขอ 2026-09-30) ขนาดเป็นสัดส่วนเดียว (s) จึงมีแค่สี่มุม ไม่มีขอบ
    const handles = ['nw', 'ne', 'sw', 'se'].map((corner) => {
        const h = document.createElement('div');
        h.className = 'le-handle';
        h.dataset.corner = corner;
        return h;
    });
    document.documentElement.append(hoverBox, selBox, guideV, guideH, ...handles, panel);

    const $ = (sel) => panel.querySelector(sel);
    $('h1').textContent = `${T.title} · ${T.scene[scene] || scene}`;
    $('[data-helptitle]').textContent = T.helpTitle;
    T.help.forEach((tip) => $('[data-help]').appendChild(Object.assign(document.createElement('li'), { textContent: tip })));
    $('[data-emptytitle]').textContent = T.none;
    $('[data-emptyhint]').textContent = T.noneHint;
    $('[data-sizelabel]').textContent = T.size;
    $('[data-partstitle]').textContent = T.parts;
    $('[data-a="parent"]').textContent = T.parent;
    $('[data-a="reset"]').textContent = T.reset;
    $('[data-a="undo"]').textContent = T.undo;
    $('[data-a="resetAll"]').textContent = T.resetAll;
    $('[data-a="addText"]').textContent = T.addText;
    $('[data-a="deleteText"]').textContent = T.deleteText;
    $('[data-a="addImage"]').textContent = T.addImage;
    $('[data-a="replaceImage"]').textContent = T.replaceImage;
    $('[data-a="ungroup"]').textContent = T.ungroup;
    $('[data-layerlabel]').textContent = T.layer;
    $('[data-grouplabel]').textContent = T.group;
    $('[data-layer] option[value="back"]').textContent = T.layerBack;
    $('[data-layer] option[value="front"]').textContent = T.layerFront;
    $('[data-snaplabel]').textContent = T.snap;
    // เปิดไว้เป็นค่าเริ่มต้น จำค่าไว้ในเบราว์เซอร์นี้ (เป็นความสะดวกของคนแก้ ไม่ใช่ข้อมูลของงาน)
    const snapBox = /** @type {HTMLInputElement} */ ($('[data-snap]'));
    try { snapBox.checked = localStorage.getItem('nuzkaLayoutSnap') !== 'off'; } catch { snapBox.checked = true; }
    snapBox.addEventListener('change', () => {
        try { localStorage.setItem('nuzkaLayoutSnap', snapBox.checked ? 'on' : 'off'); } catch { /* ไม่มีที่เก็บก็ใช้ได้ต่อ */ }
    });

    let selected = null;       // key
    let hovered = null;        // element
    const undoStack = [];      // { key, entry } or { all: {...} }
    let lastNudge = { key: null, at: 0 };

    function setStatus(text, bad) {
        const el = $('[data-status]');
        el.textContent = text;
        el.classList.toggle('bad', !!bad);
    }
    setStatus(socket.connected ? T.saved : T.offline, !socket.connected);
    socket.on('connect', () => setStatus(T.saved, false));
    socket.on('disconnect', () => setStatus(T.offline, true));
    socket.on('controlError', (e) => setStatus(T.refused + ((e && e.message) || ''), true));

    // Fit the 1920x1080 (or 2560x1440) page into the space left of the panel.
    function fit() {
        body.style.transform = '';
        const w = body.offsetWidth || 1920;
        const h = body.offsetHeight || 1080;
        const room = { w: window.innerWidth - PANEL_W - 32, h: window.innerHeight - 48 };
        const k = Math.min(room.w / w, room.h / h, 1);
        const ox = 16 + (room.w - w * k) / 2;
        const oy = 24 + (room.h - h * k) / 2;
        body.style.transform = `translate(${ox}px, ${oy}px) scale(${k})`;
    }
    window.addEventListener('resize', fit);
    new MutationObserver(fit).observe(body, { attributes: true, attributeFilter: ['data-size'] });
    fit();

    function send(key, entry) {
        socket.emit('updateLayout', { scene, key, value: isDefault(entry) ? null : entry });
    }

    // Changes the part here at once and tells the server; the echo then agrees.
    function change(key, entry, { remember = true } = {}) {
        if (remember) undoStack.push({ key, entry: entryOf(key) });
        if (isDefault(entry)) delete layout[key]; else layout[key] = entry;
        refreshText();
        const el = partByKey(key);
        if (el) applyPart(el, entry);
        releaseClipped();
        setTimeout(releaseClipped, 400);
        send(key, entry);
        refreshPanel();
    }

    function undo() {
        const step = undoStack.pop();
        if (!step) return;
        if (step.multi) {
            step.multi.forEach((m) => change(m.key, m.entry, { remember: false }));
            applyAll();
        } else if (step.all) {
            Object.keys({ ...layout, ...step.all }).forEach((key) => {
                change(key, { x: 0, y: 0, s: 1, h: false, ...(step.all[key] || {}) }, { remember: false });
            });
        } else {
            change(step.key, step.entry, { remember: false });
        }
    }

    /** @type {(el: HTMLElement | null) => HTMLElement | null} */
    const parentPart = (el) => (el && el.parentElement && el.parentElement.closest('[data-layout]')) || null;

    // Our own hit test instead of the event target: parts can have pointer-events: none,
    // and a hidden part must still be grabbable while editing.
    function partAt(x, y) {
        let best = null;
        let bestDepth = -1;
        parts().forEach((el) => {
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height || x < r.left || x > r.right || y < r.top || y > r.bottom) return;
            const d = depthOf(el);
            if (d >= bestDepth) { best = el; bestDepth = d; }
        });
        return best;
    }

    // How many screen pixels one of this part's own offset pixels is: the fit, 1440p's
    // 4/3 and any group it sits in that has been resized.
    function screenScale(el) {
        const parent = el.parentElement;
        if (!parent || !parent.offsetWidth) return 1;
        return parent.getBoundingClientRect().width / parent.offsetWidth || 1;
    }

    function select(key) {
        selected = key;
        refreshPanel();
        if (key) {
            const row = panel.querySelector(`.le-item[data-key="${key}"]`);
            if (row) row.scrollIntoView({ block: 'nearest' });
        }
    }

    // ------------------------------------------------------------ text controls
    //
    // The section shows for any selected part. A group's look reaches every text inside it. Wording is only
    // offered where a part has no elements inside it (a label, a heading) or is one the operator added.
    const textSec = $('[data-textsec]');
    const WEIGHTS = [300, 400, 500, 600, 700, 800, 900];
    /** @type {HTMLInputElement[]} */
    const colourInputs = [];
    /** @type {Record<string, HTMLElement>} */
    const tx = {};

    const mk = (tag, cls, text) => {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    // ตัวเลือกข้อความแบ่งเป็นกลุ่มพับได้ (2026-12-07) แถวใหม่ลงกลุ่มที่เปิดล่าสุด
    /** @type {HTMLElement} */
    let txGroup = textSec;
    const group = (title) => {
        const d = mk('details', 'tx-group');
        d.appendChild(mk('summary', '', title));
        textSec.appendChild(d);
        txGroup = d;
    };
    const txRow = (label, ...content) => {
        const row = mk('div', 'tx-row');
        row.appendChild(mk('span', 'tx-l', label));
        const pair = mk('div', 'tx-pair');
        pair.append(...content);
        row.appendChild(pair);
        txGroup.appendChild(row);
        return row;
    };
    const numberBox = (field, min, max, step) => {
        const input = /** @type {HTMLInputElement} */ (mk('input'));
        input.type = 'number'; input.min = String(min); input.max = String(max); input.step = String(step);
        input.dataset.tx = field;
        tx[field] = input;
        return input;
    };
    const colourBox = (field) => {
        const input = /** @type {HTMLInputElement} */ (mk('input', 'tx-colour'));
        input.type = 'color'; input.dataset.tx = field;
        tx[field] = input;
        colourInputs.push(input);
        const clear = mk('button', '', T.byPage);
        clear.dataset.txClear = field;
        return [input, clear];
    };

    const resetText = mk('button', '', T.resetText);
    resetText.dataset.a = 'resetText';
    const txHead = mk('div', 'tx-h');
    txHead.append(mk('span', '', T.textStyle), resetText);
    textSec.appendChild(txHead);
    group(T.grpText);
    const wordingBox = /** @type {HTMLTextAreaElement} */ (mk('textarea'));
    wordingBox.dataset.tx = 't'; wordingBox.rows = 2; wordingBox.maxLength = 200;
    tx.t = wordingBox;
    const wordingRow = txRow(T.wording, wordingBox);
    const wordingNoteRow = mk('div', 'tx-note', T.wordingNote);
    txGroup.appendChild(wordingNoteRow);

    const fontSel = /** @type {HTMLSelectElement} */ (mk('select'));
    fontSel.dataset.tx = 'f'; tx.f = fontSel;
    txRow(T.font, fontSel);
    txRow(T.fontSize, numberBox('z', 6, 400, 1));
    const weightSel = /** @type {HTMLSelectElement} */ (mk('select'));
    weightSel.dataset.tx = 'w'; tx.w = weightSel;
    const wDefault = mk('option', '', T.byPage); wDefault.value = '';
    weightSel.appendChild(wDefault);
    WEIGHTS.forEach((w) => { const o = mk('option', '', `${w} ${T.weightNames[w]}`); o.value = String(w); weightSel.appendChild(o); });
    txRow(T.weight, weightSel);
    txRow(T.colour, ...colourBox('c'));

    const seg = mk('div', 'tx-seg');
    [['left', '⟸'], ['center', '↔'], ['right', '⟹']].forEach(([value, glyph]) => {
        const b = mk('button', '', glyph); b.dataset.txAlign = value; seg.appendChild(b);
    });
    const alignClear = mk('button', '', T.byPage); alignClear.dataset.txClear = 'a';
    txRow(T.align, seg, alignClear);
    txGroup.appendChild(mk('div', 'tx-note', T.alignNote));

    txRow(T.spacing, numberBox('ls', -5, 40, 0.5));
    const caseSel = /** @type {HTMLSelectElement} */ (mk('select'));
    caseSel.dataset.tx = 'tt'; tx.tt = caseSel;
    [['', T.caseNone], ['upper', T.caseUpper], ['lower', T.caseLower], ['title', T.caseTitle]].forEach(([value, label]) => {
        const o = mk('option', '', label); o.value = value; caseSel.appendChild(o);
    });
    txRow(T.caseLabel, caseSel);
    group(T.grpEdge);
    txRow(T.outline, ...colourBox('oc'));
    txRow(T.outlineWidth, numberBox('ow', 0, 20, 0.5));
    txRow(T.shadow, ...colourBox('sc'));
    txRow(T.shadowBlur, numberBox('sb', 0, 60, 1));
    txRow(T.shadowX, numberBox('sx', -60, 60, 1));
    txRow(T.shadowY, numberBox('sy', -60, 60, 1));
    // effects
    group(T.grpFx);
    txRow(T.fxGradientFrom, ...colourBox('g1'));
    txRow(T.fxGradientTo, ...colourBox('g2'));
    txRow(T.fxAngle, numberBox('ga', 0, 360, 5));
    txRow(T.fxGlow, ...colourBox('gc'));
    txRow(T.fxGlowStrength, numberBox('gs', 0, 60, 1));
    const choice = (field, label, options) => {
        const sel = /** @type {HTMLSelectElement} */ (mk('select'));
        sel.dataset.tx = field; tx[field] = sel;
        const none = mk('option', '', T.fxNone); none.value = ''; sel.appendChild(none);
        Object.keys(options).forEach((value) => { const o = mk('option', '', options[value]); o.value = value; sel.appendChild(o); });
        txRow(label, sel);
    };
    group(T.grpAnim);
    choice('en', T.fxEntrance, T.fxIn);
    txRow(T.fxDuration, numberBox('ed', 100, 3000, 50));
    txRow(T.fxDelay, numberBox('edl', 0, 5000, 50));
    const previewBtn = mk('button', '', T.fxPreview);
    previewBtn.dataset.a = 'previewFx';
    txGroup.appendChild(previewBtn);
    choice('lp', T.fxLoop, T.fxLp);
    txRow(T.fxPeriod, numberBox('lt', 0.5, 10, 0.1));
    txGroup.appendChild(mk('div', 'tx-note', T.fxNote));

    // The font list: bundled, imported and installed fonts, the same as the Style tab's.
    let fontLists = null;
    function fillFonts(value) {
        fontSel.textContent = '';
        const add = (parent, family, label) => { const o = mk('option', '', label); o.value = family; parent.appendChild(o); };
        add(fontSel, '', T.fontDefault);
        const lists = fontLists || { bundled: [], imported: [], installed: [] };
        const group = (label, items) => {
            if (!items.length) return;
            const g = mk('optgroup'); g.label = label;
            items.forEach(([family, text]) => add(g, family, text));
            fontSel.appendChild(g);
        };
        group(th ? 'มากับ Nuzka' : 'Included with Nuzka', lists.bundled.map((f) => [f, f]));
        group(th ? 'นำเข้า' : 'Imported', lists.imported.map((f) => [f.family, f.name]));
        group(th ? 'ลงไว้ในเครื่อง' : 'Installed on this PC', lists.installed.map((f) => [f.family, f.family]));
        if (value && !Array.from(fontSel.options).some((o) => o.value === value)) add(fontSel, value, value);
        fontSel.value = value || '';
    }
    function loadFontLists() {
        if (!window.RovStyleEditor || !window.RovStyleEditor.fontLists) return;
        window.RovStyleEditor.fontLists().then((lists) => { fontLists = lists; refreshPanel(); });
    }
    loadFontLists();
    window.addEventListener('focus', loadFontLists);

    const rgbHex = (css) => {
        const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(css || '');
        return m ? '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('') : '#ffffff';
    };

    // A control shows the part's own value when the operator set one, else what the page does now.
    function refreshTextControls() {
        const key = selected;
        textSec.hidden = !key;
        if (!key) return;
        const el = partByKey(key);
        const e = entryOf(key);
        const own = e.tx || {};
        const cs = el ? getComputedStyle(el) : null;
        const leaf = !!el && (el.hasAttribute('data-nz-custom') || (el.childElementCount === 0 && el.tagName !== 'IMG'));
        wordingRow.hidden = wordingNoteRow.hidden = !leaf;
        wordingNoteRow.hidden = !leaf || !!e.k;
        const idle = (node) => document.activeElement !== node;
        if (idle(wordingBox)) wordingBox.value = own.t !== undefined ? own.t : (el && leaf ? (el.dataset.nzOrig !== undefined ? el.dataset.nzOrig : el.textContent) || '' : '');
        if (idle(fontSel)) fillFonts(own.f || '');
        if (idle(weightSel)) weightSel.value = own.w !== undefined ? String(own.w) : '';
        if (idle(caseSel)) caseSel.value = own.tt || '';
        const num = (field, value, fallback) => {
            const input = /** @type {HTMLInputElement} */ (tx[field]);
            if (!idle(input)) return;
            input.value = value !== undefined ? String(value) : '';
            input.placeholder = fallback === undefined ? '' : String(fallback);
        };
        num('z', own.z, cs ? Math.round(parseFloat(cs.fontSize)) : undefined);
        num('ls', own.ls, cs && cs.letterSpacing !== 'normal' ? Math.round(parseFloat(cs.letterSpacing) * 10) / 10 : 0);
        num('ow', own.ow, 0);
        num('sb', own.sb, 0);
        num('sx', own.sx, 0);
        num('sy', own.sy, 0);
        const setColour = (field, value, fallback) => {
            const input = /** @type {HTMLInputElement} */ (tx[field]);
            if (idle(input)) input.value = value || fallback;
            const clear = textSec.querySelector(`[data-tx-clear="${field}"]`);
            if (clear) clear.disabled = !value;
            input.style.opacity = value ? '1' : '0.55';
        };
        setColour('c', own.c, rgbHex(cs && cs.color));
        setColour('oc', own.oc, '#000000');
        setColour('sc', own.sc, '#000000');
        setColour('g1', own.g1, '#ffffff');
        setColour('g2', own.g2, '#ff8800');
        setColour('gc', own.gc, '#ffffff');
        num('ga', own.ga, 90);
        num('gs', own.gs, 0);
        num('ed', own.ed, 600);
        num('edl', own.edl, 0);
        num('lt', own.lt, own.lp === 'shimmer' ? 2.6 : 2);
        if (idle(tx.en)) /** @type {HTMLSelectElement} */ (tx.en).value = own.en || '';
        if (idle(tx.lp)) /** @type {HTMLSelectElement} */ (tx.lp).value = own.lp || '';
        seg.querySelectorAll('[data-tx-align]').forEach((b) => b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.txAlign === own.a));
        const aClear = textSec.querySelector('[data-tx-clear="a"]');
        if (aClear) aClear.disabled = !own.a;
        resetText.disabled = !hasLook(own);
        textSec.querySelectorAll('.tx-group').forEach((d) => d.classList.toggle('set',
            Array.from(d.querySelectorAll('[data-tx]')).some((n) => own[/** @type {HTMLElement} */ (n).dataset.tx || ''] !== undefined)
            || (!!own.a && !!d.querySelector('[data-tx-align]'))));
    }

    // Edits go through here: applied at once, undone as a run (typing is one step), sent a moment later.
    let lastTx = { key: null, field: null, at: 0 };
    /** @type {ReturnType<typeof setTimeout> | 0} */
    let txTimer = 0;
    function editText(mutate, field) {
        const key = selected;
        if (!key) return;
        const e = entryOf(key);
        const next = { ...(e.tx || {}) };
        mutate(next);
        Object.keys(next).forEach((k) => { if (next[k] === undefined || next[k] === '' || next[k] === null) delete next[k]; });
        const now = performance.now();
        if (lastTx.key !== key || lastTx.field !== field || now - lastTx.at > 1200) undoStack.push({ key, entry: e });
        lastTx = { key, field, at: now };
        const entry = { ...e };
        if (Object.keys(next).length) entry.tx = next; else delete entry.tx;
        if (isDefault(entry)) delete layout[key]; else layout[key] = entry;
        refreshText();
        refreshPanel();
        clearTimeout(txTimer);
        txTimer = setTimeout(() => send(key, entry), 120);
    }

    // Plays the part's entrance again: its animation is switched off for a frame, then back to the page's rule.
    function replayEntrance(key) {
        const el = key ? partByKey(key) : null;
        if (!el) return;
        el.style.setProperty('animation', 'none', 'important');
        void el.offsetWidth;
        el.style.removeProperty('animation');
    }

    function addText() {
        if (!stageHost()) return;
        let n = 1;
        while (layout['text-' + n]) n++;
        if (n > 30) return;
        const key = 'text-' + n;
        undoStack.push({ key, entry: entryOf(key) });
        const entry = { x: 0, y: 0, s: 1, h: false, k: true, tx: { t: T.newText } };
        layout[key] = entry;
        refreshText();
        send(key, entry);
        select(key);
    }

    // Delete an added text, picture or group. A picture's file stays so Undo can bring it back; the next picture
    // added under the same name overwrites it. A group is ungrouped first, so its members stay where they are.
    function deleteText(key) {
        const e = entryOf(key);
        if (!key || !e.k) return;
        if (e.gm) { ungroup(key); return; }
        if (!window.confirm(e.im ? T.confirmDeleteImage : T.confirmDelete)) return;
        const g = groupOfKey(key);
        if (g) setGroup(key, '');
        change(key, { x: 0, y: 0, s: 1, h: false }, { remember: !g });
        if (g) { const step = undoStack[undoStack.length - 1]; if (step && step.multi) step.multi.push({ key, entry: e }); }
        select(null);
    }

    // ------------------------------------------------------------ pictures
    const imageFile = /** @type {HTMLInputElement} */ ($('[data-imagefile]'));
    let imageTarget = null;    // the part a picked file goes to; null = a new picture
    function pickImage(key) {
        imageTarget = key;
        imageFile.value = '';
        imageFile.click();
    }
    imageFile.addEventListener('change', async () => {
        const file = imageFile.files && imageFile.files[0];
        if (!file) return;
        let key = imageTarget;
        if (!key) {
            // a deleted picture's file waits for Undo, so its name is not reused while Undo can still bring it back
            // (only while a free name is left: 20 pictures may exist at once however long the history is)
            const inUndo = (k) => undoStack.some((s) => s.key === k || (s.multi || []).some((m) => m.key === k) || !!(s.all && s.all[k]));
            const free = (skipUndo) => { let n = 1; while (layout['image-' + n] || (skipUndo && inUndo('image-' + n))) n++; return n; };
            let n = free(true);
            if (n > 20) n = free(false);
            if (n > 20) { setStatus(T.imagesFull, true); return; }
            key = 'image-' + n;
        }
        const adding = !layout[key];
        // taken before the upload: the server's stateUpdate echo can land before the reply and fill layout[key] already,
        // which made Undo of a new picture put the picture back instead of removing it
        const before = entryOf(key);
        try {
            const res = await fetch(`/api/layout-image/${scene}/${key}${adding ? '?layer=front' : ''}`, {
                method: 'POST', headers: { 'content-type': file.type || 'application/octet-stream' }, body: file
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(body.error || res.statusText);
            if (adding) undoStack.push({ key, entry: before });
            layout[key] = body.entry;
            applyAll();
            select(key);
            setStatus(T.saved, false);
        } catch (err) {
            setStatus(T.uploadFailed + /** @type {Error} */ (err).message, true);
        }
    });

    // ------------------------------------------------------------ groups (editor side)
    //
    // The group's change written into a member's own entry, so leaving the group keeps it where it is on screen.
    function baked(key) {
        const e = entryOf(key);
        const fx = groupFx(key);
        if (!fx) return e;
        return { ...e, x: Math.round(e.x + fx.dx), y: Math.round(e.y + fx.dy), s: Math.round(e.s * fx.k * 1000) / 1000, h: e.h || fx.h };
    }

    // Moves key into group target ('' = none, 'new' = a new group). One undo step for all of it.
    function setGroup(key, target) {
        const old = groupOfKey(key);
        if ((old || '') === target) return;
        let n = 1;
        if (target === 'new') {
            while (layout['grp-' + n]) n++;
            if (n > 20) { setStatus(T.groupsFull, true); refreshPanel(); return; }
        }
        const multi = [];
        const write = (k, entry) => { multi.push({ key: k, entry: entryOf(k) }); change(k, entry, { remember: false }); };
        if (old) {
            write(key, baked(key));
            const rest = entryOf(old).gm.filter((m) => m !== key);
            if (rest.length) write(old, { ...entryOf(old), gm: rest });
            else write(old, { x: 0, y: 0, s: 1, h: false });   // an empty group goes
        }
        if (target === 'new') write('grp-' + n, { x: 0, y: 0, s: 1, h: false, k: true, gm: [key] });
        else if (target) write(target, { ...entryOf(target), gm: [...entryOf(target).gm, key] });
        undoStack.push({ multi: multi.reverse() });
        applyAll();
    }

    function ungroup(g) {
        const members = entryOf(g).gm || [];
        const multi = [];
        members.forEach((m) => { multi.push({ key: m, entry: entryOf(m) }); change(m, baked(m), { remember: false }); });
        multi.push({ key: g, entry: entryOf(g) });
        change(g, { x: 0, y: 0, s: 1, h: false }, { remember: false });
        undoStack.push({ multi: multi.reverse() });
        select(null);
        applyAll();
    }

    function refreshPanel() {
        const entry = selected ? entryOf(selected) : null;
        $('[data-selname]').textContent = selected ? nameOf(selected) : '';
        $('[data-empty]').hidden = !!selected;
        $('[data-selsec]').hidden = !selected;
        ['x', 'y', 's'].forEach((f) => {
            const input = $(`[data-f="${f}"]`);
            input.disabled = !selected;
            if (document.activeElement === input) return;
            input.value = !entry ? '' : f === 's' ? Math.round(entry.s * 100) : entry[f];
        });
        $('[data-a="parent"]').disabled = !selected || !parentPart(partByKey(selected));
        $('[data-a="hide"]').disabled = !selected;
        $('[data-a="hide"]').textContent = entry && entry.h ? T.show : T.hide;
        $('[data-a="reset"]').disabled = !selected || isDefault(entry);
        const isCustom = !!entry && !!entry.k;
        const isGroup = !!entry && !!entry.gm;
        $('[data-a="deleteText"]').hidden = !isCustom || isGroup;
        $('[data-a="hide"]').hidden = false;
        $('[data-a="addText"]').disabled = !stageHost();
        $('[data-a="addText"]').title = stageHost() ? '' : T.noHost;
        $('[data-a="addImage"]').disabled = !stageHost();
        $('[data-a="addImage"]').title = stageHost() ? '' : T.noHost;
        $('[data-imgrow]').hidden = !(entry && entry.im);
        const layerSel = /** @type {HTMLSelectElement} */ ($('[data-layer]'));
        if (entry && entry.im && document.activeElement !== layerSel) layerSel.value = entry.im.l;
        $('[data-a="ungroup"]').hidden = !isGroup;
        const groupSel = /** @type {HTMLSelectElement} */ ($('[data-group]'));
        /** @type {HTMLElement} */ (groupSel.parentElement).hidden = isGroup;
        if (selected && !isGroup && document.activeElement !== groupSel) {
            const opts = [['', T.groupNone], ...Object.keys(layout).filter((g) => layout[g].gm).map((g) => [g, nameOf(g)]), ['new', T.groupNew]];
            const html = opts.map(([v, label]) => `<option value="${v}">${label}</option>`).join('');
            if (groupSel.dataset.html !== html) { groupSel.innerHTML = html; groupSel.dataset.html = html; }
            groupSel.value = groupOfKey(selected) || '';
        }
        refreshTextControls();
        // pictures and groups have no text of their own
        if (entry && (entry.im || entry.gm)) textSec.hidden = true;
        $('[data-a="undo"]').disabled = undoStack.length === 0;
        $('[data-a="resetAll"]').disabled = Object.keys(layout).length === 0;

        const list = $('[data-list]');
        const rows = parts().map((el) => {
            const key = el.dataset.layout;
            const e = entryOf(key);
            const shown = el.getBoundingClientRect().width > 0;
            return `<div class="le-item${key === selected ? ' sel' : ''}${e.h ? ' off' : ''}" data-key="${key}"
                style="padding-left:${6 + depthOf(el) * 14}px">
                <span class="le-n">${nameOf(key)}${shown ? '' : ` <i style="opacity:.6">(${T.notShown})</i>`}</span>
                ${e.x || e.y || e.s !== 1 ? `<span class="le-tag">${T.moved}</span>` : ''}
                <button class="le-eye" data-eye="${key}" title="${e.h ? T.show : T.hide}" aria-label="${e.h ? T.show : T.hide}">${e.h ? EYE_OFF : EYE}</button>
            </div>`;
        }).join('');
        if (list.dataset.html !== rows) {
            list.innerHTML = rows;
            list.dataset.html = rows;
        }
    }

    const EYE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const EYE_OFF = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/></svg>';

    function drawBox(box, el, label) {
        if (!el) { box.style.display = 'none'; return; }
        const r = el.getBoundingClientRect();
        if (!r.width) { box.style.display = 'none'; return; }
        Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        if (label !== undefined) box.firstChild.textContent = label;
    }
    // ประกาศก่อน frame(): frame เรียกตัวเองทันที และอ่าน drag เพื่อซ่อนมุมจับระหว่างลากย้าย
    /** @type {any} */
    let drag = null;
    (function frame() {
        const sel = selected ? partByKey(selected) : null;
        drawBox(selBox, sel, selected ? nameOf(selected) : '');
        // มุมจับย่อขยาย ซ่อนระหว่างลากย้าย
        const r = sel && !(drag && drag.mode === 'move') ? sel.getBoundingClientRect() : null;
        handles.forEach((h) => {
            if (!r || !r.width) { h.style.display = 'none'; return; }
            const c = h.dataset.corner || '';
            h.style.display = 'block';
            h.style.left = (c[1] === 'w' ? r.left : r.right) - 6 + 'px';
            h.style.top = (c[0] === 'n' ? r.top : r.bottom) - 6 + 'px';
        });
        drawBox(hoverBox, hovered && hovered !== sel ? hovered : null);
        requestAnimationFrame(frame);
    })();

    // --- mouse on the stage
    document.addEventListener('pointermove', (ev) => {
        if (panel.contains(/** @type {Node} */ (ev.target))) { hovered = null; return; }
        if (!drag) { hovered = partAt(ev.clientX, ev.clientY); return; }
        if (drag.mode === 'resize') { resizeTo(ev); return; }

        let dx = (ev.clientX - drag.startX) / drag.scale;
        let dy = (ev.clientY - drag.startY) / drag.scale;
        if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        let x = Math.round(drag.from.x + dx);
        let y = Math.round(drag.from.y + dy);
        const snapped = snapBox.checked && !ev.ctrlKey
            ? snapTo(x, y, ev.shiftKey && dx === 0, ev.shiftKey && dy === 0)
            : { x: null, y: null };
        if (snapped.x) x = snapped.x.value;
        else if (Math.abs(x) <= 6) x = 0;   // back home snaps into place
        if (snapped.y) y = snapped.y.value;
        else if (Math.abs(y) <= 6) y = 0;
        drag.entry = { ...drag.from, x, y };
        showGuides(snapped);
        applyPart(drag.el, drag.entry);
        releaseClipped();
        const now = performance.now();
        if (now - drag.sentAt > 80) { drag.sentAt = now; send(drag.key, drag.entry); }
        refreshPanelSoon();
    }, true);

    // --- smart guides
    //
    // เป้าหมายเก็บไว้ครั้งเดียวตอนเริ่มลาก ชิ้นอื่นไม่ขยับระหว่างนั้น: ขอบซ้าย/กลาง/ขวา และบน/กลาง/ล่าง
    // ของจอและของทุกชิ้นที่มองเห็น ยกเว้นตัวที่ลาก ลูกของมัน และกลุ่มที่ครอบมันอยู่ (ขอบของกลุ่มอาจเลื่อนตาม
    // ตัวที่ลาก ดูดเข้าหามันจึงวิ่งไล่กันเอง)
    // ระยะดูดคิดเป็นพิกเซลบนจอ ไม่ใช่บน overlay: ย่อหน้าต่างเล็กแค่ไหนก็ดูดที่ระยะมือเท่าเดิม
    const SNAP_PX = 7;
    function collectTargets(el) {
        const xs = [];
        const ys = [];
        const add = (r, stage) => {
            xs.push({ at: r.left, r, stage }, { at: (r.left + r.right) / 2, r, stage }, { at: r.right, r, stage });
            ys.push({ at: r.top, r, stage }, { at: (r.top + r.bottom) / 2, r, stage }, { at: r.bottom, r, stage });
        };
        const stage = body.getBoundingClientRect();
        add(stage, true);
        const members = ((layout[el.dataset.layout || ''] || {}).gm || []).map(partByKey).filter(Boolean);
        parts().forEach((other) => {
            if (other === el || el.contains(other) || other.contains(el) || other.hasAttribute('data-layout-hidden')) return;
            if (members.some((m) => m === other || m.contains(other) || other.contains(m))) return;
            const r = other.getBoundingClientRect();
            if (r.width < 2 || r.height < 2) return;
            add(r, false);
        });
        return { xs, ys, stage };
    }

    // x, y คือค่าที่จะตั้ง (พิกเซลของ overlay) คืนค่าที่ดูดแล้วพร้อมเป้าที่ตรงกัน หรือ null ถ้าไม่มีอะไรใกล้พอ
    function snapTo(x, y, lockX, lockY) {
        const r0 = drag.rect0;
        const k = drag.scale;
        const left = r0.left + (x - drag.from.x) * k;
        const top = r0.top + (y - drag.from.y) * k;
        const mine = (start, size) => [start, start + size / 2, start + size];
        const best = (edges, targets) => {
            let found = null;
            edges.forEach((edge) => targets.forEach((t) => {
                const d = t.at - edge;
                if (Math.abs(d) <= SNAP_PX && (!found || Math.abs(d) < Math.abs(found.d))) found = { d, t };
            }));
            return found;
        };
        const bx = lockX ? null : best(mine(left, r0.width), drag.targets.xs);
        const by = lockY ? null : best(mine(top, r0.height), drag.targets.ys);
        return {
            x: bx && { value: Math.round(x + bx.d / k), line: bx.t.at, t: bx.t },
            y: by && { value: Math.round(y + by.d / k), line: by.t.at, t: by.t }
        };
    }

    // เส้นจากชิ้นที่ลากไปถึงชิ้นที่ตรงกัน แบบ Photoshop ถ้าตรงกับจอ ลากเต็มความสูง/กว้างของจอ แบบ OBS
    function showGuides(snapped) {
        const place = (guide, hit, vertical) => {
            if (!hit || !drag) { guide.style.display = 'none'; return; }
            const r = drag.el.getBoundingClientRect();
            const stage = drag.targets.stage;
            const t = hit.t.r;
            const from = hit.t.stage ? (vertical ? stage.top : stage.left)
                : Math.min(vertical ? r.top : r.left, vertical ? t.top : t.left);
            const to = hit.t.stage ? (vertical ? stage.bottom : stage.right)
                : Math.max(vertical ? r.bottom : r.right, vertical ? t.bottom : t.right);
            Object.assign(guide.style, vertical
                ? { display: 'block', left: Math.round(hit.line) + 'px', top: from + 'px', height: (to - from) + 'px', width: '' }
                : { display: 'block', top: Math.round(hit.line) + 'px', left: from + 'px', width: (to - from) + 'px', height: '' });
        };
        place(guideV, snapped.x, true);
        place(guideH, snapped.y, false);
    }
    // --- resize from a corner
    //
    // ขนาดขยายรอบ transform-origin ของชิ้นนั้น (ปกติคือกึ่งกลาง) จุดนั้นอยู่กับที่ ขอบทั้งสี่จึงขยับพร้อมกัน
    // ขนาดคิดจากการฉายตำแหน่งเมาส์ลงแนวทแยงจากจุดนั้นไปมุมที่จับ ลากเฉียงไปทางไหนก็ได้ผลลื่นๆ
    function startResize(ev, corner) {
        const el = selected ? partByKey(selected) : null;
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const origin = getComputedStyle(el).transformOrigin.split(' ').map(parseFloat);
        const fx = r.left + (el.offsetWidth && Number.isFinite(origin[0]) ? origin[0] / el.offsetWidth : 0.5) * r.width;
        const fy = r.top + (el.offsetHeight && Number.isFinite(origin[1]) ? origin[1] / el.offsetHeight : 0.5) * r.height;
        const key = el.dataset.layout;
        drag = {
            mode: 'resize', key, el, from: entryOf(key), entry: entryOf(key), sentAt: 0,
            rect0: r, fx, fy,
            cx: corner[1] === 'w' ? r.left : r.right, cy: corner[0] === 'n' ? r.top : r.bottom,
            targets: collectTargets(el)
        };
        dragKey = key;
        el.classList.add('layout-dragging');
    }

    function resizeTo(ev) {
        const vx = drag.cx - drag.fx;
        const vy = drag.cy - drag.fy;
        const along = ((ev.clientX - drag.fx) * vx + (ev.clientY - drag.fy) * vy) / (vx * vx + vy * vy || 1);
        const [min, max] = [0.05, 4];
        let s = Math.min(max, Math.max(min, drag.from.s * along));
        const hit = snapBox.checked && !ev.ctrlKey ? snapScale(s) : null;
        if (hit && hit.s >= min && hit.s <= max) s = hit.s;
        s = Math.round(s * 1000) / 1000;
        drag.entry = { ...drag.from, s };
        applyPart(drag.el, drag.entry);
        releaseClipped();
        showGuides({ x: hit && hit.axis === 'x' ? hit : null, y: hit && hit.axis === 'y' ? hit : null });
        const now = performance.now();
        if (now - drag.sentAt > 80) { drag.sentAt = now; send(drag.key, drag.entry); }
        refreshPanelSoon();
    }

    // ขอบไหนก็ได้ในสี่ขอบที่เข้าใกล้เส้นนำที่สุด แปลงกลับเป็นขนาดที่ทำให้ขอบนั้นทับเส้นพอดี
    function snapScale(s) {
        const k = s / drag.from.s;
        const r0 = drag.rect0;
        const edges = [
            { axis: 'x', at: drag.fx, dist: drag.fx - r0.left, sign: -1 },
            { axis: 'x', at: drag.fx, dist: r0.right - drag.fx, sign: 1 },
            { axis: 'y', at: drag.fy, dist: drag.fy - r0.top, sign: -1 },
            { axis: 'y', at: drag.fy, dist: r0.bottom - drag.fy, sign: 1 }
        ];
        let best = null;
        edges.forEach((e) => {
            if (e.dist < 1) return;
            const pos = e.at + e.sign * e.dist * k;
            (e.axis === 'x' ? drag.targets.xs : drag.targets.ys).forEach((t) => {
                const d = t.at - pos;
                if (Math.abs(d) > SNAP_PX || (best && Math.abs(d) >= Math.abs(best.d))) return;
                const k2 = e.sign * (t.at - e.at) / e.dist;
                if (k2 > 0) best = { d, s: drag.from.s * k2, axis: e.axis, line: t.at, t };
            });
        });
        return best;
    }

    const hideGuides = () => { guideV.style.display = 'none'; guideH.style.display = 'none'; };

    /** @type {ReturnType<typeof setTimeout> | 0} */
    let panelTimer = 0;
    function refreshPanelSoon() {
        if (panelTimer) return;
        panelTimer = setTimeout(() => {
            panelTimer = 0;
            if (drag) { layout[drag.key] = drag.entry; refreshPanel(); }
        }, 60);
    }

    document.addEventListener('pointerdown', (ev) => {
        if (panel.contains(/** @type {Node} */ (ev.target)) || ev.button !== 0) return;
        ev.preventDefault();
        const handle = handles.find((h) => h === ev.target);
        if (handle) { startResize(ev, handle.dataset.corner || 'se'); return; }
        let el = partAt(ev.clientX, ev.clientY);
        if (!el) { select(null); return; }
        // คลิกชิ้นส่วนบนภาพตอนอยู่แท็บสไตล์: พาไปแท็บตำแหน่ง ให้เห็นว่าเลือกอะไรอยู่
        if ($('[data-pane="layout"]').hidden) showTab('layout');
        const current = selected ? partByKey(selected) : null;
        if (ev.altKey) el = (current && current.contains(el) ? parentPart(current) : parentPart(el)) || el;
        else if (current && current.contains(el)) el = current;   // keep dragging the chosen group
        else {
            // a part in one of the operator's groups (or inside one) selects that group
            for (let p = el; p; p = parentPart(p)) {
                const g = groupOfKey(p.dataset.layout || '');
                const box = g ? partByKey(g) : null;
                if (box) { el = box; break; }
            }
        }
        const key = el.dataset.layout;
        select(key);
        drag = {
            mode: 'move', key, el, from: entryOf(key), entry: entryOf(key),
            startX: ev.clientX, startY: ev.clientY, scale: screenScale(el), sentAt: 0,
            rect0: el.getBoundingClientRect(), targets: collectTargets(el)
        };
        dragKey = key;
        el.classList.add('layout-dragging');
        document.documentElement.setPointerCapture?.(ev.pointerId);
    }, true);

    function endDrag() {
        if (!drag) return;
        const { key, el, from, entry } = drag;
        drag = null;
        dragKey = null;
        hideGuides();
        el.classList.remove('layout-dragging');
        if (entry.x !== from.x || entry.y !== from.y || entry.s !== from.s) {
            undoStack.push({ key, entry: from });
            if (isDefault(entry)) delete layout[key]; else layout[key] = entry;
            send(key, entry);
        }
        refreshPanel();
    }
    document.addEventListener('pointerup', endDrag, true);
    document.addEventListener('pointercancel', endDrag, true);

    // --- panel
    // แท็บ Layout (ย้าย/ย่อ/ซ่อนชิ้นส่วน) กับ Style (สี ฟอนต์ ภาพ ค่าของหน้า: ที่เคยอยู่หน้า Design ของแอพ)
    $('[data-tab="layout"]').textContent = T.tabLayout;
    $('[data-tab="style"]').textContent = T.tabStyle;
    if (window.RovStyleEditor) window.RovStyleEditor.mount(/** @type {HTMLElement} */ ($('[data-style]')), { scene, th });
    function showTab(name) {
        panel.querySelectorAll('[data-tab]').forEach((b) => {
            const on = /** @type {HTMLElement} */ (b).dataset.tab === name;
            b.classList.toggle('on', on);
            b.setAttribute('aria-selected', String(on));
        });
        panel.querySelectorAll('[data-pane]').forEach((p) => { /** @type {HTMLElement} */ (p).hidden = /** @type {HTMLElement} */ (p).dataset.pane !== name; });
        if (name === 'style') select(null);
    }
    if (params.get('tab') === 'style') showTab('style');

    panel.addEventListener('click', (ev) => {
        const tab = /** @type {HTMLElement} */ (ev.target).closest('[data-tab]');
        if (tab) { showTab(/** @type {HTMLElement} */ (tab).dataset.tab || 'layout'); return; }
        const target = /** @type {HTMLElement} */ (ev.target);
        const eye = /** @type {HTMLElement | null} */ (target.closest('[data-eye]'));
        if (eye) {
            const key = eye.dataset.eye;
            change(key, { ...entryOf(key), h: !entryOf(key).h });
            return;
        }
        const clear = /** @type {HTMLElement | null} */ (target.closest('[data-tx-clear]'));
        if (clear) {
            const f = clear.dataset.txClear;
            editText((t) => { t[f] = undefined; if (f === 'g1' || f === 'g2') { t.g1 = undefined; t.g2 = undefined; t.ga = undefined; } }, f);
            return;
        }
        const alignBtn = /** @type {HTMLElement | null} */ (target.closest('[data-tx-align]'));
        if (alignBtn) { editText((t) => { t.a = alignBtn.dataset.txAlign; }, 'a'); return; }
        const row = /** @type {HTMLElement | null} */ (target.closest('.le-item'));
        if (row) { select(row.dataset.key); return; }
        const action = /** @type {HTMLButtonElement | null} */ (target.closest('[data-a]'));
        if (!action || action.disabled) return;
        switch (action.dataset.a) {
            case 'parent': {
                const p = parentPart(partByKey(selected));
                if (p) select(p.dataset.layout);
                break;
            }
            case 'hide': change(selected, { ...entryOf(selected), h: !entryOf(selected).h }); break;
            case 'reset': {
                // an added part keeps what makes it exist (it used to be deleted by Reset)
                const e = entryOf(selected);
                change(selected, e.k ? { x: 0, y: 0, s: 1, h: false, k: true, tx: e.tx, im: e.im, gm: e.gm } : { x: 0, y: 0, s: 1, h: false });
                break;
            }
            case 'undo': undo(); break;
            case 'addText': addText(); break;
            case 'addImage': pickImage(null); break;
            case 'replaceImage': pickImage(selected); break;
            case 'ungroup': ungroup(selected); break;
            case 'previewFx': replayEntrance(selected); break;
            case 'deleteText': deleteText(selected); break;
            case 'resetText': editText((t) => { const keep = t.t; Object.keys(t).forEach((k) => delete t[k]); if (entryOf(selected).k && keep) t.t = keep; }, 'reset'); break;
            case 'resetAll':
                if (!window.confirm(T.confirmReset)) return;
                undoStack.push({ all: { ...layout } });
                layout = {};
                socket.emit('resetLayout', { scene });
                applyAll();
                break;
        }
    });

    // Text controls: every box applies as it is edited, not when it loses focus.
    function onTextInput(ev) {
        const node = /** @type {HTMLInputElement} */ (ev.target);
        const field = node.dataset && node.dataset.tx;
        if (!field || !selected) return;
        const raw = node.value;
        editText((t) => {
            if (field === 't') { t.t = raw; return; }
            if (['f', 'tt', 'en', 'lp'].includes(field)) { t[field] = raw || undefined; return; }
            if (['c', 'oc', 'sc', 'gc'].includes(field)) { t[field] = raw; return; }
            // a gradient is two colours: choosing one gives the other a starting value
            if (field === 'g1' || field === 'g2') {
                t[field] = raw;
                if (!t.g1) t.g1 = '#ffffff';
                if (!t.g2) t.g2 = '#ff8800';
                return;
            }
            if (raw === '') { t[field] = undefined; return; }
            const n = Number(raw);
            if (Number.isFinite(n)) t[field] = field === 'w' ? n : n;
        }, field);
    }
    panel.addEventListener('input', (ev) => {
        const node = /** @type {HTMLElement} */ (ev.target);
        if (node.dataset && node.dataset.tx && node.tagName !== 'SELECT') onTextInput(ev);
    });
    panel.addEventListener('change', (ev) => {
        const node = /** @type {HTMLElement} */ (ev.target);
        if (node.dataset && node.dataset.tx) { onTextInput(ev); return; }
        if (node.matches('[data-layer]') && selected && entryOf(selected).im) {
            const e = entryOf(selected);
            change(selected, { ...e, im: { ...e.im, l: /** @type {HTMLSelectElement} */ (node).value } });
            return;
        }
        if (node.matches('[data-group]') && selected) { setGroup(selected, /** @type {HTMLSelectElement} */ (node).value); return; }
        const input = /** @type {HTMLInputElement} */ (ev.target);
        const f = input.dataset && input.dataset.f;
        if (!f || !selected) return;
        const n = Number(input.value);
        if (!Number.isFinite(n)) { refreshPanel(); return; }
        const value = f === 's' ? Math.min(400, Math.max(5, n)) / 100 : Math.round(n);
        change(selected, { ...entryOf(selected), [f]: value });
    });

    // --- keyboard
    document.addEventListener('keydown', (ev) => {
        // ปุ่มลูกศรในช่องกรอกหรือกล่องเลือก (แท็บ Style) เป็นของช่องนั้น ไม่ใช่การขยับชิ้นส่วน
        if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement
            || ev.target instanceof HTMLTextAreaElement) return;
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); undo(); return; }
        if (!selected) return;
        const step = ev.shiftKey ? 10 : 1;
        const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (moves[ev.key]) {
            ev.preventDefault();
            const e = entryOf(selected);
            // A run of nudges on one part is one undo step.
            const now = performance.now();
            const remember = lastNudge.key !== selected || now - lastNudge.at > 800;
            lastNudge = { key: selected, at: now };
            change(selected, { ...e, x: e.x + moves[ev.key][0], y: e.y + moves[ev.key][1] }, { remember });
        } else if (ev.key === 'Escape') {
            select(null);
        } else if (ev.key.toLowerCase() === 'h') {
            change(selected, { ...entryOf(selected), h: !entryOf(selected).h });
        }
    });

    refreshPanel();
})();

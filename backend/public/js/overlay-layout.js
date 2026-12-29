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
// page only applies the layout, and nothing here reacts to the mouse. The editor itself is in
// overlay-layout-panel.js, -history.js, -guides.js, -selection.js and -easy.js, which every page loads
// before this file; they only register on window.RovLayout.editor until the start-up at the end
// of this file runs them. This file stays the page's last script (tests/layout.test.ts).
(function () {
    const body = document.body;
    const scene = body.dataset.layoutScene;
    // The editor files made window.RovLayout already; without asDesigned the boards would call a missing function.
    if (!scene || typeof socket === 'undefined') { delete window.RovLayout; return; }

    // Boards that shrink themselves to fit the screen measure where their cards are. A card
    // the operator moved down would read as overflow and shrink the whole board, so the
    // measuring runs with every part back where it was designed. It is synchronous, so
    // nothing is painted in between; transitions are off meanwhile, or the slots with
    // "transition: all" would animate away and back.
    window.RovLayout = Object.assign(window.RovLayout || {}, {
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
    });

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
        const seen = new Set();   // an ancestor already checked has had all of its own ancestors checked too
        parts().forEach((el) => {
            for (let p = el.parentElement; p && p !== body; p = p.parentElement) {
                if (seen.has(p)) break;
                seen.add(p);
                if (p.hasAttribute('data-layout-overflow') || getComputedStyle(p).overflow !== 'visible') found.add(p);
            }
        });
        return found;
    }

    let placedSig = '';
    function releaseClipped() {
        const flags = [];
        clippers().forEach((group) => {
            const box = group.getBoundingClientRect();
            const out = Array.from(group.querySelectorAll('[data-layout]')).some((el) => {
                const r = el.getBoundingClientRect();
                return r.width > 0 && (r.left < box.left - 1 || r.top < box.top - 1
                    || r.right > box.right + 1 || r.bottom > box.bottom + 1);
            });
            group.toggleAttribute('data-layout-overflow', out);
            flags.push(out ? 1 : 0);
        });
        // The watermark picks a free corner; tell it things have moved (overlay-size.js). Only when something did:
        // this runs twice on every state update (once a second with the draft clock), and each event made the
        // watermark measure every element on the page. Layout is already fresh here, so reading the boxes is cheap.
        const sig = flags.join('') + '|' + parts().map((el) => {
            const r = el.getBoundingClientRect();
            return Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width) + ',' + Math.round(r.height);
        }).join(';');
        if (sig === placedSig) return;
        placedSig = sig;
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
    //
    // The editor is in overlay-layout-panel.js, -history.js, -guides.js, -selection.js and -easy.js, which load before this file
    // and only register themselves. They run here, in this order, sharing this context: the on-air parts they use
    // (layout and dragKey are reassigned here, so they are reached through accessors) and the editor's own state.
    /** @type {RovLayoutEditorContext} */
    const L = {
        body, scene, th, style, parts, partByKey, depthOf, entryOf, isDefault, applyPart, groupFx, groupOfKey,
        stageHost, hasLook, refreshText, applyAll, releaseClipped,
        get layout() { return layout; },
        set layout(value) { layout = value; },
        get dragKey() { return dragKey; },
        set dragKey(value) { dragKey = value; },
        selected: null,        // key
        drag: null,
        undoStack: [],         // { key, entry } or { all: {...} } or { multi: [...] } or { run } (Easy: colours, looks, pictures)
        // Easy mode (Nuzka 4): the app passes its app-wide Easy/Pro setting as &mode=; a link without it opens Pro, as before
        easy: params.get('mode') === 'easy'
    };
    // applyAll (above) calls this on every update while editing.
    function refreshPanel() { L.refreshPanel(); }
    ['panel', 'history', 'guides', 'selection', 'easy'].forEach((name) => window.RovLayout.editor[name](L));

    if (params.get('tab') === 'style') L.showTab('style');
    refreshPanel();
})();

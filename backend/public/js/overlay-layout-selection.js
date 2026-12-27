// The overlay layout editor: picking a part, dragging, resizing, the keyboard.
// Loaded before overlay-layout.js and run by it only when the page is opened with ?edit=1 (OBS never runs it).
// Shared state and the on-air helpers arrive in L; see RovLayoutEditorContext in types/web.d.ts.
window.RovLayout = window.RovLayout || /** @type {any} */ ({});
window.RovLayout.editor = window.RovLayout.editor || {};
/** @param {RovLayoutEditorContext} L */
window.RovLayout.editor.selection = function (L) {
    const { parts, depthOf, partByKey, entryOf, isDefault, applyPart, releaseClipped, groupOfKey, undoStack } = L;
    const { panel, $, selBox, hoverBox, handles, snapBox, nameOf, refreshPanel, showTab } = L;
    const { send, change, undo } = L;
    const { collectTargets, snapTo, showGuides, snapScale, hideGuides } = L;

    let hovered = null;        // element
    let lastNudge = { key: null, at: 0 };
    // The editor's own chrome: the Pro panel, and in Easy mode its panel and hint (overlay-layout-easy.js)
    const inChrome = (t) => panel.contains(t) || (t instanceof Element && !!t.closest('[data-le-chrome]'));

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
        L.selected = key;
        refreshPanel();
        if (key) {
            const row = panel.querySelector(`.le-item[data-key="${key}"]`);
            if (row) row.scrollIntoView({ block: 'nearest' });
        }
    }

    function drawBox(box, el, label) {
        if (!el) { box.style.display = 'none'; return; }
        const r = el.getBoundingClientRect();
        if (!r.width) { box.style.display = 'none'; return; }
        Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        if (label !== undefined) box.firstChild.textContent = label;
    }
    (function frame() {
        const sel = L.selected ? partByKey(L.selected) : null;
        drawBox(selBox, sel, L.selected ? nameOf(L.selected) : '');
        // มุมจับย่อขยาย ซ่อนระหว่างลากย้าย
        const r = sel && !(L.drag && L.drag.mode === 'move') ? sel.getBoundingClientRect() : null;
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
        if (inChrome(ev.target)) { hovered = null; return; }
        if (!L.drag) { hovered = partAt(ev.clientX, ev.clientY); return; }
        if (L.drag.mode === 'resize') { resizeTo(ev); return; }

        let dx = (ev.clientX - L.drag.startX) / L.drag.scale;
        let dy = (ev.clientY - L.drag.startY) / L.drag.scale;
        if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        let x = Math.round(L.drag.from.x + dx);
        let y = Math.round(L.drag.from.y + dy);
        const snapped = snapBox.checked && !ev.ctrlKey
            ? snapTo(x, y, ev.shiftKey && dx === 0, ev.shiftKey && dy === 0)
            : { x: null, y: null };
        if (snapped.x) x = snapped.x.value;
        else if (Math.abs(x) <= 6) x = 0;   // back home snaps into place
        if (snapped.y) y = snapped.y.value;
        else if (Math.abs(y) <= 6) y = 0;
        L.drag.entry = { ...L.drag.from, x, y };
        showGuides(snapped);
        applyPart(L.drag.el, L.drag.entry);
        releaseClipped();
        const now = performance.now();
        if (now - L.drag.sentAt > 80) { L.drag.sentAt = now; send(L.drag.key, L.drag.entry); }
        refreshPanelSoon();
    }, true);

    // --- resize from a corner
    //
    // ขนาดขยายรอบ transform-origin ของชิ้นนั้น (ปกติคือกึ่งกลาง) จุดนั้นอยู่กับที่ ขอบทั้งสี่จึงขยับพร้อมกัน
    // ขนาดคิดจากการฉายตำแหน่งเมาส์ลงแนวทแยงจากจุดนั้นไปมุมที่จับ ลากเฉียงไปทางไหนก็ได้ผลลื่นๆ
    function startResize(ev, corner) {
        const el = L.selected ? partByKey(L.selected) : null;
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const origin = getComputedStyle(el).transformOrigin.split(' ').map(parseFloat);
        const fx = r.left + (el.offsetWidth && Number.isFinite(origin[0]) ? origin[0] / el.offsetWidth : 0.5) * r.width;
        const fy = r.top + (el.offsetHeight && Number.isFinite(origin[1]) ? origin[1] / el.offsetHeight : 0.5) * r.height;
        const key = el.dataset.layout;
        L.drag = {
            mode: 'resize', key, el, from: entryOf(key), entry: entryOf(key), sentAt: 0,
            rect0: r, fx, fy,
            cx: corner[1] === 'w' ? r.left : r.right, cy: corner[0] === 'n' ? r.top : r.bottom,
            targets: collectTargets(el)
        };
        L.dragKey = key;
        el.classList.add('layout-dragging');
    }

    function resizeTo(ev) {
        const vx = L.drag.cx - L.drag.fx;
        const vy = L.drag.cy - L.drag.fy;
        const along = ((ev.clientX - L.drag.fx) * vx + (ev.clientY - L.drag.fy) * vy) / (vx * vx + vy * vy || 1);
        const [min, max] = [0.05, 4];
        let s = Math.min(max, Math.max(min, L.drag.from.s * along));
        const hit = snapBox.checked && !ev.ctrlKey ? snapScale(s) : null;
        if (hit && hit.s >= min && hit.s <= max) s = hit.s;
        s = Math.round(s * 1000) / 1000;
        L.drag.entry = { ...L.drag.from, s };
        applyPart(L.drag.el, L.drag.entry);
        releaseClipped();
        showGuides({ x: hit && hit.axis === 'x' ? hit : null, y: hit && hit.axis === 'y' ? hit : null });
        const now = performance.now();
        if (now - L.drag.sentAt > 80) { L.drag.sentAt = now; send(L.drag.key, L.drag.entry); }
        refreshPanelSoon();
    }

    /** @type {ReturnType<typeof setTimeout> | 0} */
    let panelTimer = 0;
    function refreshPanelSoon() {
        if (panelTimer) return;
        panelTimer = setTimeout(() => {
            panelTimer = 0;
            if (L.drag) { L.layout[L.drag.key] = L.drag.entry; refreshPanel(); }
        }, 60);
    }

    document.addEventListener('pointerdown', (ev) => {
        if (inChrome(ev.target) || ev.button !== 0) return;
        ev.preventDefault();
        const handle = handles.find((h) => h === ev.target);
        if (handle && !L.easy) { startResize(ev, handle.dataset.corner || 'se'); return; }
        let el = partAt(ev.clientX, ev.clientY);
        if (!el) { select(null); return; }
        // Easy mode: a click selects the one part under it, never its group, and never starts a drag (moving is Pro)
        if (L.easy) { select(el.dataset.layout); return; }
        // คลิกชิ้นส่วนบนภาพตอนอยู่แท็บสไตล์: พาไปแท็บตำแหน่ง ให้เห็นว่าเลือกอะไรอยู่
        if ($('[data-pane="layout"]').hidden) showTab('layout');
        const current = L.selected ? partByKey(L.selected) : null;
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
        L.drag = {
            mode: 'move', key, el, from: entryOf(key), entry: entryOf(key),
            startX: ev.clientX, startY: ev.clientY, scale: screenScale(el), sentAt: 0,
            rect0: el.getBoundingClientRect(), targets: collectTargets(el)
        };
        L.dragKey = key;
        el.classList.add('layout-dragging');
        document.documentElement.setPointerCapture?.(ev.pointerId);
    }, true);

    function endDrag() {
        if (!L.drag) return;
        const { key, el, from, entry } = L.drag;
        L.drag = null;
        L.dragKey = null;
        hideGuides();
        el.classList.remove('layout-dragging');
        if (entry.x !== from.x || entry.y !== from.y || entry.s !== from.s) {
            undoStack.push({ key, entry: from });
            if (isDefault(entry)) delete L.layout[key]; else L.layout[key] = entry;
            send(key, entry);
        }
        refreshPanel();
    }
    document.addEventListener('pointerup', endDrag, true);
    document.addEventListener('pointercancel', endDrag, true);

    // --- keyboard
    document.addEventListener('keydown', (ev) => {
        // ปุ่มลูกศรในช่องกรอกหรือกล่องเลือก (แท็บ Style) เป็นของช่องนั้น ไม่ใช่การขยับชิ้นส่วน
        if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement
            || ev.target instanceof HTMLTextAreaElement) return;
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); undo(); return; }
        if (!L.selected) return;
        const step = ev.shiftKey ? 10 : 1;
        const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (moves[ev.key] && !L.easy) {
            ev.preventDefault();
            const e = entryOf(L.selected);
            // A run of nudges on one part is one undo step.
            const now = performance.now();
            const remember = lastNudge.key !== L.selected || now - lastNudge.at > 800;
            lastNudge = { key: L.selected, at: now };
            change(L.selected, { ...e, x: e.x + moves[ev.key][0], y: e.y + moves[ev.key][1] }, { remember });
        } else if (ev.key === 'Escape') {
            select(null);
        } else if (ev.key.toLowerCase() === 'h') {
            change(L.selected, { ...entryOf(L.selected), h: !entryOf(L.selected).h });
        }
    });

    Object.assign(L, { select, parentPart, partAt });
};

// The overlay layout editor: the smart guides a dragged or resized part snaps to.
// Loaded before overlay-layout.js and run by it only when the page is opened with ?edit=1 (OBS never runs it).
// Shared state and the on-air helpers arrive in L; see RovLayoutEditorContext in types/web.d.ts.
window.RovLayout = window.RovLayout || /** @type {any} */ ({});
window.RovLayout.editor = window.RovLayout.editor || {};
/** @param {RovLayoutEditorContext} L */
window.RovLayout.editor.guides = function (L) {
    const { body, parts, partByKey } = L;
    const { guideV, guideH } = L;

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
        const members = ((L.layout[el.dataset.layout || ''] || {}).gm || []).map(partByKey).filter(Boolean);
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
        const r0 = L.drag.rect0;
        const k = L.drag.scale;
        const left = r0.left + (x - L.drag.from.x) * k;
        const top = r0.top + (y - L.drag.from.y) * k;
        const mine = (start, size) => [start, start + size / 2, start + size];
        const best = (edges, targets) => {
            let found = null;
            edges.forEach((edge) => targets.forEach((t) => {
                const d = t.at - edge;
                if (Math.abs(d) <= SNAP_PX && (!found || Math.abs(d) < Math.abs(found.d))) found = { d, t };
            }));
            return found;
        };
        const bx = lockX ? null : best(mine(left, r0.width), L.drag.targets.xs);
        const by = lockY ? null : best(mine(top, r0.height), L.drag.targets.ys);
        return {
            x: bx && { value: Math.round(x + bx.d / k), line: bx.t.at, t: bx.t },
            y: by && { value: Math.round(y + by.d / k), line: by.t.at, t: by.t }
        };
    }

    // เส้นจากชิ้นที่ลากไปถึงชิ้นที่ตรงกัน แบบ Photoshop ถ้าตรงกับจอ ลากเต็มความสูง/กว้างของจอ แบบ OBS
    function showGuides(snapped) {
        const place = (guide, hit, vertical) => {
            if (!hit || !L.drag) { guide.style.display = 'none'; return; }
            const r = L.drag.el.getBoundingClientRect();
            const stage = L.drag.targets.stage;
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

    // ขอบไหนก็ได้ในสี่ขอบที่เข้าใกล้เส้นนำที่สุด แปลงกลับเป็นขนาดที่ทำให้ขอบนั้นทับเส้นพอดี
    function snapScale(s) {
        const k = s / L.drag.from.s;
        const r0 = L.drag.rect0;
        const edges = [
            { axis: 'x', at: L.drag.fx, dist: L.drag.fx - r0.left, sign: -1 },
            { axis: 'x', at: L.drag.fx, dist: r0.right - L.drag.fx, sign: 1 },
            { axis: 'y', at: L.drag.fy, dist: L.drag.fy - r0.top, sign: -1 },
            { axis: 'y', at: L.drag.fy, dist: r0.bottom - L.drag.fy, sign: 1 }
        ];
        let best = null;
        edges.forEach((e) => {
            if (e.dist < 1) return;
            const pos = e.at + e.sign * e.dist * k;
            (e.axis === 'x' ? L.drag.targets.xs : L.drag.targets.ys).forEach((t) => {
                const d = t.at - pos;
                if (Math.abs(d) > SNAP_PX || (best && Math.abs(d) >= Math.abs(best.d))) return;
                const k2 = e.sign * (t.at - e.at) / e.dist;
                if (k2 > 0) best = { d, s: L.drag.from.s * k2, axis: e.axis, line: t.at, t };
            });
        });
        return best;
    }

    const hideGuides = () => { guideV.style.display = 'none'; guideH.style.display = 'none'; };

    Object.assign(L, { collectTargets, snapTo, showGuides, snapScale, hideGuides });
};

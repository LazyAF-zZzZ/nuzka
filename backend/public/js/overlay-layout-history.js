// The overlay layout editor: every edit: sent to the server, kept for Undo; added text, pictures and groups.
// Loaded before overlay-layout.js and run by it only when the page is opened with ?edit=1 (OBS never runs it).
// Shared state and the on-air helpers arrive in L; see RovLayoutEditorContext in types/web.d.ts.
window.RovLayout = window.RovLayout || /** @type {any} */ ({});
window.RovLayout.editor = window.RovLayout.editor || {};
/** @param {RovLayoutEditorContext} L */
window.RovLayout.editor.history = function (L) {
    const { scene, entryOf, isDefault, refreshText, partByKey, applyPart, releaseClipped, groupFx, groupOfKey, stageHost, applyAll, undoStack } = L;
    const { T, $, setStatus, refreshPanel } = L;
    const select = (...a) => L.select(...a);

    function send(key, entry) {
        socket.emit('updateLayout', { scene, key, value: isDefault(entry) ? null : entry });
    }

    // Changes the part here at once and tells the server; the echo then agrees.
    function change(key, entry, { remember = true } = {}) {
        if (remember) undoStack.push({ key, entry: entryOf(key) });
        if (isDefault(entry)) delete L.layout[key]; else L.layout[key] = entry;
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
        if (step.run) {
            step.run();
        } else if (step.multi) {
            step.multi.forEach((m) => change(m.key, m.entry, { remember: false }));
            applyAll();
        } else if (step.all) {
            Object.keys({ ...L.layout, ...step.all }).forEach((key) => {
                change(key, { x: 0, y: 0, s: 1, h: false, ...(step.all[key] || {}) }, { remember: false });
            });
        } else {
            change(step.key, step.entry, { remember: false });
        }
    }

    // Edits go through here: applied at once, undone as a run (typing is one step), sent a moment later.
    let lastTx = { key: null, field: null, at: 0 };
    /** @type {ReturnType<typeof setTimeout> | 0} */
    let txTimer = 0;
    function editText(mutate, field) {
        const key = L.selected;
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
        if (isDefault(entry)) delete L.layout[key]; else L.layout[key] = entry;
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
        while (L.layout['text-' + n]) n++;
        if (n > 30) return;
        const key = 'text-' + n;
        undoStack.push({ key, entry: entryOf(key) });
        const entry = { x: 0, y: 0, s: 1, h: false, k: true, tx: { t: T.newText } };
        L.layout[key] = entry;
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
    imageFile.addEventListener('change', () => {
        const file = imageFile.files && imageFile.files[0];
        if (file) uploadImage(file, imageTarget);
    });
    // Also Easy mode's drag and drop. key null = a new picture. Resolves to the part's key, or null when it failed.
    async function uploadImage(file, target) {
        let key = target;
        if (!key) {
            // a deleted picture's file waits for Undo, so its name is not reused while Undo can still bring it back
            // (only while a free name is left: 20 pictures may exist at once however long the history is)
            const inUndo = (k) => undoStack.some((s) => s.key === k || (s.multi || []).some((m) => m.key === k) || !!(s.all && s.all[k]));
            const free = (skipUndo) => { let n = 1; while (L.layout['image-' + n] || (skipUndo && inUndo('image-' + n))) n++; return n; };
            let n = free(true);
            if (n > 20) n = free(false);
            if (n > 20) { setStatus(T.imagesFull, true); return; }
            key = 'image-' + n;
        }
        const adding = !L.layout[key];
        // taken before the upload: the server's stateUpdate echo can land before the reply and fill layout[key] already,
        // which made Undo of a new picture put the picture back instead of removing it
        const before = entryOf(key);
        const post = (blob) => fetch(`/api/layout-image/${scene}/${key}${adding ? '?layer=front' : ''}`, {
            method: 'POST', headers: { 'content-type': blob.type || 'application/octet-stream' }, body: blob
        });
        try {
            // The upload overwrites the file, so the picture it replaces is kept here until the editor closes: Undo
            // sends it back (P4: undo covers pictures too). A new picture's Undo removes the part, as before.
            const old = !adding && before.im ? await fetch(`/images/layout/${scene}-${key}.${before.im.e}?v=${before.im.v}`).then((r) => (r.ok ? r.blob() : null)).catch(() => null) : null;
            const res = await post(file);
            const body = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(body.error || res.statusText);
            if (adding) undoStack.push({ key, entry: before });
            else if (old) undoStack.push({ run: async () => { await post(old).catch(() => null); change(key, before, { remember: false }); } });
            L.layout[key] = body.entry;
            applyAll();
            select(key);
            setStatus(T.saved, false);
            return key;
        } catch (err) {
            setStatus(T.uploadFailed + /** @type {Error} */ (err).message, true);
            return null;
        }
    }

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
            while (L.layout['grp-' + n]) n++;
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

    Object.assign(L, { send, change, undo, editText, replayEntrance, addText, deleteText, pickImage, uploadImage, setGroup, ungroup });
};

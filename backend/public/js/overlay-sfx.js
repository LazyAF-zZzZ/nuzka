// เสียงเอฟเฟกต์ของ overlay
//
// ปิดไว้เป็นค่าเริ่มต้น เปิดด้วย ?sfx=1 ต่อท้าย URL ของ browser source
//
// ที่ต้องเปิดทีละ source เพราะ overlay 1080p, 1440p และหน้า result
// รับ state ชุดเดียวกันหมด ถ้าเปิดพร้อมกันสองอัน เสียงจะดังซ้อนกันสองครั้ง
// เหลื่อมกันนิดหน่อย ซึ่งฟังออกชัดมากบนสตรีม
// ให้ source ที่ "มีเสียง" มีได้อันเดียว อันที่เหลือปล่อยเงียบไว้
//
// พารามิเตอร์:
//   ?sfx=1        เปิดเสียง
//   &vol=0.5      ระดับเสียง 0 ถึง 1 (ไม่ใส่ = 1 คือดังเต็มไฟล์)
//   &v=2          ไม่ใช้แล้ว (S1) ลิงก์เก่าที่มีอยู่ยังใช้ได้ แค่ไม่มีผลอะไร
//
// ไฟล์ที่จะเล่นมาจาก /api/sounds ทุกครั้ง (url มี ?v=<mtime>-<size> ของไฟล์จริง) เซิร์ฟเวอร์เลือกตามโหมด
// ของแต่ละช่อง: เสียงของ Nuzka, ไฟล์ของผู้ใช้ (%APPDATA%\Nuzka4\sounds) หรือปิด
// ไฟล์เปลี่ยนหรือโหมดเปลี่ยน เซิร์ฟเวอร์ส่ง soundsChanged แล้ว overlay.js เรียก RovSfx.reload()
// OBS จึงได้เสียงใหม่โดยไม่ต้อง refresh และไม่ต้องบวก &v= เอง
//
// หน้านี้รายงานตัวทาง socket (sfx:report): อยู่ใน OBS ไหม, OBS โชว์อยู่ไหม, โหลดเสียงได้ไหม
// แอพใช้นับว่ามีกราฟิกที่มีเสียงกี่อัน และตัดสินว่าเสียงใช้ได้จริงไหม (server/domain/sound-status.ts)
//
// ใช้ Web Audio ไม่ใช่ <audio> ตั้งใจ และเป็นเรื่องที่เสียเวลาไปมากกว่าจะรู้
//
// บนเครื่องของผู้ใช้จริง <audio> ค้างอยู่ที่ readyState 0 ตลอดกาล
// ไม่ error ไม่เล่น ไม่มีอะไรบอกสักอย่าง ทั้งที่ไฟล์โหลดผ่าน fetch ได้ปกติ
// (ลองเล่นจาก blob ในหน่วยความจำก็ค้างเหมือนกัน จึงไม่ใช่เรื่องเน็ตหรือ Range)
// แต่ AudioContext ทำงานปกติ decode ไฟล์เดียวกันได้ และนาฬิกาของมันเดินจริง
//
// Web Audio ยังดีกว่าตรงอื่นด้วย: เสียงซ้อนกันได้ฟรีเพราะแต่ละครั้งเป็น
// BufferSource คนละตัว ไม่ต้องโคลน element และหน่วงต่ำกว่าเพราะ decode ไว้แล้ว
// ห้ามเปลี่ยนกลับไปใช้ <audio> เพราะดูโค้ดสั้นกว่า มันพังมาแล้ว

(function (global) {
  const params = new URLSearchParams(global.location.search);
  const enabled = params.get('sfx') === '1';

  // ค่าเริ่มต้นคือดังเต็มไฟล์ ไม่ใช่ 0.7
  //
  // ระดับเสียงจริงมีตัวหรี่อยู่หลายชั้นแล้ว: Volume Mixer ของ Windows ต่อ
  // ระดับเสียงหลักของเครื่อง ต่อมิกเซอร์ของ OBS ถ้าแอพหรี่ลงมาอีกชั้น
  // มันจะเบาจนหาสาเหตุไม่เจอ (เคยเจอมาแล้ว: Chrome ถูกตั้งไว้ 19% ในมิกเซอร์
  // คูณกับ 47% ของเครื่อง คูณกับ 0.7 ของตรงนี้ เหลือราว 6% เบาจนนึกว่าไม่ดัง)
  // ที่ที่ควรหรี่คือมิกเซอร์ ซึ่งเป็นที่ที่คนคุมงานมองหาอยู่แล้ว
  // ระวัง params.get() คืน null เมื่อไม่มีพารามิเตอร์ และ Number(null) คือ 0
  // ไม่ใช่ NaN ถ้าเขียน Number(params.get('vol')) ตรงๆ แล้วเช็คแค่ช่วง 0..1
  // ค่าที่ได้ตอนไม่ได้ใส่ &vol= จะเป็น 0 พอดี = เงียบสนิททั้งที่ทุกอย่างทำงานถูก
  // บั๊กนี้ทำให้ overlay เงียบอยู่หลายรอบ ขณะที่หน้า /sfx-test ดังปกติ
  // เพราะหน้านั้นต่อ source เข้า destination ตรงๆ ไม่ผ่าน gain ตัวนี้
  const volume = (() => {
    const given = params.get('vol');
    if (given === null || given === '') return 1;
    const raw = Number(given);
    return Number.isFinite(raw) && raw >= 0 && raw <= 1 ? raw : 1;
  })();

  // สามเหตุการณ์ ชื่อไฟล์จริงมาจากเซิร์ฟเวอร์ (/api/sounds) ซึ่งเลือกจากตารางตายตัวใน domain/media.ts
  const NAMES = ['pick', 'ban', 'timer'];

  // เปิดอยู่ใน OBS หรือในเบราว์เซอร์ธรรมดา
  //
  // obs-browser ฝัง window.obsstudio ไว้ให้เสมอ ใช้แยกสองกรณีนี้ได้ตรงๆ
  // ป้าย "กดเพื่อเปิดเสียง" ห้ามโผล่ใน OBS เด็ดขาด มันจะไปนั่งอยู่บนจอคนดู
  // ตลอดรายการ เพราะใน OBS ไม่มีใครคลิก ป้ายจึงไม่มีวันหายไปเอง
  const inOBS = typeof global.obsstudio === 'object' && global.obsstudio !== null;

  // OBS กำลังโชว์ source นี้อยู่ไหม obs-browser บอกผ่าน obsSourceActiveChanged ตอนเปลี่ยนเท่านั้น
  // ก่อนได้ยินอะไรถือว่าโชว์อยู่ (ปกติ source ที่เพิ่งเปิดคือ source ใน scene ที่ใช้อยู่)
  let active = true;

  // ผลการโหลดแต่ละช่อง ส่งไปกับรายงาน: ok / error (decode ไม่ได้) / none (ไม่มีไฟล์) / off
  /** @type {Record<string, string>} */
  const decoded = {};

  /** @type {{ emit: (event: string, payload?: unknown) => unknown } | null} */
  let socket = null;

  /** @type {AudioContext | null} */
  let ctx = null;
  /** @type {Record<string, AudioBuffer>} */
  const buffers = {};

  // ระดับเสียงแยกต่อเหตุการณ์ มาจาก state.sfx ซึ่งปรับได้จากหน้า Control ระหว่างงาน
  // ตัวคูณจาก &vol= ยังอยู่ เป็นตัวหรี่รวมของ source นั้นๆ ทับอีกชั้น
  /** @type {Record<string, GainNode>} */
  const gains = {};
  let levels = { pick: 1, ban: 1, timer: 1 };

  function applyLevels() {
    Object.keys(gains).forEach((name) => {
      const level = Number.isFinite(levels[name]) ? levels[name] : 1;
      gains[name].gain.value = level * volume;
    });
  }

  // overlay.js เรียกทุกครั้งที่ state มาถึง ค่าจึงตามการปรับสไลเดอร์แบบทันที
  // เรียกก่อน load() เสร็จก็ได้ ค่าจะถูกเก็บไว้แล้วเอาไปใช้ตอนสร้าง gain
  function setLevels(next) {
    if (!next || typeof next !== 'object') return;
    ['pick', 'ban', 'timer'].forEach((name) => {
      const n = Number(next[name]);
      if (Number.isFinite(n) && n >= 0 && n <= 1) levels[name] = n;
    });
    applyLevels();
  }

  let badge = null;

  // หน้านี้เคยถูกแตะหรือยัง เบราว์เซอร์ปลดล็อกเสียงจากตรงนี้ ไม่ใช่จาก ctx.state
  function hasBeenActive() {
    return Boolean(global.navigator.userActivation && global.navigator.userActivation.hasBeenActive);
  }

  function showBadge() {
    if (inOBS || badge || !document.body) return;

    // หน้า overlay ไม่โหลด i18n.js (คนดูเห็นภาษาอังกฤษเสมอ) ป้ายนี้จึงเขียนสองภาษาไว้ตรงนี้เลย
    // คนที่เห็นป้ายคือคนคุมงานที่เปิดแท็บเบราว์เซอร์ ไม่ใช่คนดู (ใน OBS ไม่มีวันขึ้น)
    badge = document.createElement('div');
    badge.textContent = 'Click once to turn on sound · คลิกหนึ่งครั้งเพื่อเปิดเสียง';
    badge.setAttribute('style', [
      'position:fixed', 'left:16px', 'bottom:16px', 'z-index:99999',
      'padding:10px 16px', 'border-radius:8px',
      'background:rgba(0,0,0,0.82)', 'color:#f2f1ee',
      'border:1px solid rgba(215,178,106,0.6)',
      "font-family:'Segoe UI',system-ui,Arial,sans-serif", 'font-size:14px',
      'font-weight:600', 'cursor:pointer', 'user-select:none'
    ].join(';'));
    badge.addEventListener('click', unlock);
    document.body.appendChild(badge);
  }

  function hideBadge() {
    if (!badge) return;
    badge.remove();
    badge = null;
  }

  // เบราว์เซอร์เปิด AudioContext มาในสถานะ suspended จนกว่าผู้ใช้จะแตะหน้าสักครั้ง
  // resume() ต้องถูกเรียกในจังหวะของ event จริงๆ ถ้า await อะไรก่อนจะสายเกินไป
  // OBS ไม่มีข้อห้ามนี้ context จึง running ตั้งแต่แรกและป้ายไม่เคยขึ้น
  //
  // ห้ามรอผลของ resume() และห้ามใช้ ctx.state เป็นเงื่อนไขว่าจะเล่นหรือไม่
  //
  // บนเครื่องของผู้ใช้จริง resume() คืน promise ที่ไม่ resolve และไม่ reject เลย
  // ทั้งที่เสียงเล่นได้ปกติ (หน้า /sfx-test พิสูจน์แล้ว มันสั่ง resume แบบไม่รอ
  // แล้ว start() ทันที) ถ้ารอผลหรือเช็ค state ก่อน จะไม่มีวันได้เล่นสักครั้ง
  function unlock() {
    if (!ctx) return;
    ctx.resume().catch(() => { /* ขอไว้เฉยๆ ไม่ต้องรู้ผล */ });
    hideBadge();
    report();
  }

  // รายงานตัวให้เซิร์ฟเวอร์ ทุกหน้าดราฟต์รายงาน (มีเสียงหรือไม่ก็ได้) วงแหวนหน้า Home ใช้ว่ากราฟิกอยู่ใน OBS แล้ว
  // แต่นับเป็นหน้าที่มีเสียงเฉพาะหน้าที่เปิดด้วย ?sfx=1
  function report() {
    if (!socket) return;
    socket.emit('sfx:report', {
      page: global.location.pathname,
      sfx: enabled,
      inObs: inOBS,
      active,
      audio: ctx ? ctx.state : 'none',
      decoded: enabled ? decoded : {}
    });
  }

  // overlay.js เรียกตอนต่อติดทุกครั้ง (ห้องและรายงานไม่รอดข้ามการต่อใหม่)
  function connect(next) {
    socket = next;
    report();
  }

  // โหลดและ decode ไว้ล่วงหน้า ตอนเปิดหน้า และทุกครั้งที่เซิร์ฟเวอร์บอกว่าเสียงเปลี่ยน (reload)
  //
  // decode ไว้ก่อน ตอนเล่นจริงจึงไม่มีดีเลย์ ดราฟต์รอไม่ได้
  // ไฟล์ไหนไม่มีก็ข้ามไป เหตุการณ์นั้นจะเงียบ ส่วนที่เหลือยังทำงาน
  // โหลดใหม่ทับของเดิมทีละช่องหลัง decode เสร็จ ระหว่างโหลดเสียงเก่ายังเล่นได้
  let loading = 0;

  async function fetchSounds() {
    const run = ++loading;
    /** @type {{ sounds?: Record<string, { url: string }>, slots?: Record<string, { mode: string }> }} */
    let list = {};
    try {
      const res = await fetch('/api/sounds', { cache: 'no-store' });
      if (res.ok) list = await res.json();
    } catch (error) {
      return;   // เซิร์ฟเวอร์ไม่ตอบ เก็บเสียงเดิมไว้ ต่อติดแล้วจะได้ soundsChanged/รายงานใหม่
    }
    /** @type {Record<string, AudioBuffer | null>} */
    const next = {};
    /** @type {Record<string, string>} */
    const result = {};
    await Promise.all(NAMES.map(async (name) => {
      const found = list.sounds && list.sounds[name];
      if (!found) {
        next[name] = null;
        result[name] = list.slots && list.slots[name] && list.slots[name].mode === 'off' ? 'off' : 'none';
        return;
      }
      try {
        const res = await fetch(found.url);
        if (!res.ok) throw new Error(String(res.status));
        next[name] = await ctx.decodeAudioData(await res.arrayBuffer());
        result[name] = 'ok';
      } catch (error) {
        // โหลดไม่ได้หรือ Chromium decode ไฟล์นี้ไม่ได้ (WAV บางแบบ) การ์ด Sound บอกว่า "เล่นไฟล์นี้ไม่ได้"
        next[name] = null;
        result[name] = 'error';
      }
    }));
    if (run !== loading) return;   // มีการโหลดรอบใหม่กว่าแล้ว
    NAMES.forEach((name) => {
      if (next[name]) buffers[name] = next[name];
      else delete buffers[name];
      decoded[name] = result[name];
    });
    report();
  }

  function reload() {
    if (ctx) return fetchSounds();
    return Promise.resolve();
  }

  async function load() {
    const Ctor = global.AudioContext || global.webkitAudioContext;
    if (!Ctor) return;

    ctx = new Ctor();
    ctx.addEventListener('statechange', report);

    // gain แยกต่อเหตุการณ์ เพื่อให้หรี่ pick โดยไม่กระทบ ban ได้
    NAMES.forEach((name) => {
      const node = ctx.createGain();
      node.connect(ctx.destination);
      gains[name] = node;
    });
    applyLevels();

    await fetchSounds();

    // ขึ้นป้ายเฉพาะตอนที่ยังไม่มีใครแตะหน้านี้เลยจริงๆ
    //
    // ctx.state อย่างเดียวเชื่อไม่ได้: บนเครื่องที่ resume() ไม่ resolve
    // state จะค้างเป็น suspended ตลอดกาลทั้งที่เสียงออกปกติ ถ้าดูแค่ state
    // ป้ายจะขึ้นค้างไว้ตลอดรายการแล้วบอกให้คลิกทั้งที่ไม่ต้องคลิกอะไรแล้ว
    if (ctx.state === 'suspended' && !hasBeenActive()) showBadge();
  }

  // ก่อน arm() เสียงทุกอย่างถูกกลืนทิ้ง
  //
  // state ก้อนแรกที่มาถึงคือดราฟต์ทั้งกระดานพร้อมกัน ไม่ใช่การเปลี่ยนแปลง
  // ถ้าไม่กั้นไว้ เปิด OBS source กลางเกมทีเดียวจะได้เสียง pick รัวสิบกว่าครั้ง
  // overlay.js เรียก arm() ท้าย updateOverlay ครั้งแรก หลังวาดกระดานเสร็จแล้ว
  let armed = false;

  function arm() {
    armed = true;
  }

  // กลืนเสียงของอัปเดตรอบนี้ทิ้ง แล้ว arm() ท้าย updateOverlay จะเปิดกลับให้เอง
  //
  // ใช้ตอนกระดานมาทั้งกระดานพร้อมกัน เช่นสลับรอบไปรอบที่ดราฟต์ไว้แล้ว
  // เหตุผลเดียวกับ state ก้อนแรก: นั่นคือ "กระดานตอนนี้" ไม่ใช่ "เพิ่งมีอะไรเกิดขึ้น"
  function disarm() {
    armed = false;
  }

  function play(name) {
    if (!armed) return;
    test(name);
  }

  // "Test on stream" จากแอพ: เล่นทันทีไม่สน arm (แต่ยังต้องเป็นหน้า ?sfx=1)
  function test(name) {
    if (!enabled || !ctx || !gains[name]) return;

    const buffer = buffers[name];
    if (!buffer) return;

    // ยังไม่ running ก็ขอปลดล็อกไว้ แล้วเล่นต่อไปเลย ไม่รอ ไม่ return
    // ถ้าเบราว์เซอร์ไม่ยอมจริงๆ start() จะเงียบไปเอง ซึ่งเสียหายน้อยกว่า
    // การไม่ยอมเล่นทั้งที่เล่นได้
    if (ctx.state !== 'running') ctx.resume().catch(() => { /* ขอไว้เฉยๆ */ });

    // แต่ละครั้งเป็น source ใหม่ ใช้ buffer ก้อนเดิม
    // pick สองครั้งติดกันเร็วๆ จึงดังซ้อนกันได้ ไม่ใช่ครั้งที่สองไปตัดครั้งแรก
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gains[name]);
    source.start();

    // ถ้าเคยมีคนแตะหน้านี้แล้ว ป้ายที่บอกให้คลิกก็หมดหน้าที่
    //
    // ห้ามซ่อนเพียงเพราะ start() ถูกเรียก: บน context ที่ยัง suspended
    // start() ไม่ error แต่ก็ไม่มีเสียงออก ซ่อนป้ายตอนนั้นคือโกหกผู้ใช้
    // ว่าเสียงทำงานแล้ว ทั้งที่ยังต้องคลิกอยู่
    if (hasBeenActive()) hideBadge();
  }

  if (inOBS) {
    global.addEventListener('obsSourceActiveChanged', (event) => {
      const detail = /** @type {CustomEvent<{ active?: boolean }>} */ (event).detail;
      active = !(detail && detail.active === false);
      report();
    });
  }

  if (enabled) {
    // คลิกที่ไหนก็ได้บนหน้าถือว่าอนุญาตแล้ว ไม่จำเป็นต้องกดที่ป้าย
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('keydown', unlock);
    load();
  }

  global.RovSfx = { enabled, play, test, arm, disarm, setLevels, reload, connect };
})(window);

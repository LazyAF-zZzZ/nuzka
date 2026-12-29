import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';

// กราฟิกบน OBS ต้องไม่ทำงานซ้ำทุกวินาทีที่นาฬิกาดราฟต์เดิน (audit 2026-12-29 ข้อ 11-14)
//
// วัดบนหน้าจริงก่อนแก้ (10 วินาที นาฬิกาเดิน): /overlay ขอไฟล์ skin ที่หายไป 80 ครั้ง วัดขนาด 2980 ครั้ง
// อ่าน style 3460 ครั้ง ยิง rov-layout 20 ครั้ง หลังแก้เหลือ 0 / 1560 / 280 / 0
// สคริปต์ฝั่งเบราว์เซอร์ทดสอบตรง ๆ ไม่ได้ (ไม่มี DOM ใน node) จึงคุมที่ตัวกลไก แบบเดียวกับ overlay-sfx.test.ts

const js = (name: string) =>
  fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', name), 'utf8');

const body = (src: string, head: string) => {
  const at = src.indexOf(head);
  assert.ok(at >= 0, `missing: ${head}`);
  const end = src.indexOf('\n    }\n', at);
  return src.slice(at, end < 0 ? undefined : end);
};

test('a missing skin file is looked for once per version, not every tick', () => {
  const find = body(js('overlay-size.js'), 'function findSkinUrl(');
  // ผลถูกจำทั้งที่เจอและไม่เจอ: จำ promise ไว้ ไม่ใช่จำเฉพาะ url ที่เจอ
  assert.match(find, /if \(!resolved\[cacheKey\]\)/);
  assert.doesNotMatch(find, /if \(url\) resolved/);
});

test('the watermark is not placed while it is hidden', () => {
  const size = js('overlay-size.js');
  assert.match(body(size, 'function placeWatermark()'), /if \(watermark\.hidden\) return;/);
  // ไม่ได้วางตอนซ่อน จึงต้องวางทันทีตอนโผล่ ไม่งั้นโผล่ที่มุมเริ่มต้นก่อนแล้วค่อยกระโดด
  assert.match(size, /if \(!watermark\.hidden\) placeWatermark\(\);/);
});

test('rov-layout fires only when an overflow flag or a part box changed', () => {
  const release = body(js('overlay-layout.js'), 'function releaseClipped()');
  const compare = release.indexOf('if (sig === placedSig) return;');
  assert.ok(compare >= 0, 'releaseClipped must compare a signature');
  assert.ok(release.indexOf("dispatchEvent(new Event('rov-layout'))") > compare, 'and dispatch only after it');
});

test('the draft overlay writes texts and fits no-logo names only on change', () => {
  const overlay = js('overlay.js');
  const update = overlay.slice(overlay.indexOf('function updateOverlay('));
  assert.doesNotMatch(update.slice(0, update.indexOf('updateActiveSlots(')), /\.textContent = (state|player|`)/,
    'updateOverlay must write through setText');
  assert.match(overlay, /holder\.dataset\.fitName === name\.textContent\) return;/);
});

test('the result screen writes its texts only on change', () => {
  const update = js('result.js').split('function updateResult(')[1] || '';
  assert.doesNotMatch(update.split('\n}\n')[0], /\.textContent = (String|gameTag|player)/);
});

test('boards with ?refresh= skip a redraw when the data is the same', () => {
  for (const name of ['overlay-standings.js', 'overlay-analytics.js']) {
    const src = js(name);
    const render = src.slice(src.indexOf('function render('));
    const check = render.indexOf('if (signature === lastSignature) return;');
    assert.ok(check >= 0, `${name} must compare a signature`);
    assert.ok(render.indexOf("classList.remove('settled')") > check, `${name} must compare before it clears the board`);
    // ข้อความ "โหลดไม่ได้" จากรอบก่อนต้องถูกล้าง แม้ข้อมูลรอบนี้จะเท่าเดิม (บทเรียนของ overlay-matchup.js)
    assert.ok(render.indexOf('RovOverlay.note(') < check, `${name} must set its note before the signature check`);
  }
});

test('a lower third mid-swap to the same text is left alone by the clock', () => {
  const update = body(js('overlay-lower-third.js'), 'function update(card, lt)');
  const keep = update.indexOf('if (card.timer && card.pending === next) return;');
  assert.ok(keep >= 0, 'update must keep a pending swap');
  assert.ok(update.indexOf('clearTimeout(card.timer)') > keep, 'before clearing its timer');
});

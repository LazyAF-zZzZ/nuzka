import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { PAGES } from '../server/http/pages';

const packScript = fs.readFileSync(
  path.join(__dirname, '..', '..', '..', 'scripts', 'pack.ps1'), 'utf8'
);

const publicDir = path.join(__dirname, '..', '..', 'public');

// หน้าคนคุมงานแบบ HTML ของ v2 ถูกลบออกจาก repo แล้ว (มีหน้าจอในแอพแทน)
// ตัวติดตั้งคัดลอก public/ ทั้งโฟลเดอร์ ถ้าไฟล์งอกกลับมา มันจะถูกส่งไปทุกเครื่องเงียบๆ
// เส้นทางเก่าตอบ 410 (tournament-api.test.ts)
test('the retired v2 operator pages stay deleted, so the installer cannot ship them', () => {
  ['home.html', 'control.html', 'teams.html', 'team.html', 'tournament.html',
    'tournament-drafts.html', 'bracket.html', 'analytics.html', 'design.html',
    'hotkeys.html'].forEach((page) => {
    assert.ok(!fs.existsSync(path.join(publicDir, page)), `${page} has a native screen and must not come back`);
  });
});

// overlay ทุกหน้าที่ OBS โหลด ดึงจากตารางเส้นทางจริง ไม่ได้พิมพ์ซ้ำไว้ที่นี่
// ไฟล์หายหนึ่งไฟล์ = OBS ของทุกคนจอดำ โดยที่แอพยังดูปกติดี
test('every routed page ships, the overlays OBS loads included', () => {
  const overlayFiles = Object.values(PAGES)
    .filter((file) => file.startsWith('overlay') || file === 'result.html');
  assert.ok(overlayFiles.length >= 9, 'the overlay list came out suspiciously short');

  Object.values(PAGES).forEach((file) => {
    assert.ok(fs.existsSync(path.join(publicDir, file)), `${file} is routed but missing from public/`);
  });

  // หน้าตรวจเสียงเป็นเครื่องมือแก้ปัญหา ไม่มีหน้าจอในแอพมาแทน
  // คู่มือก็ต้องอยู่: หน้าคู่มือในแอพมีปุ่มเปิด /guide ในเบราว์เซอร์ ไว้เปิดอ่านบนจออีกตัว
  assert.strictEqual(PAGES['/sfx-test'], 'sfx-test.html', 'the sound check page must keep shipping');
  assert.strictEqual(PAGES['/guide'], 'guide.html', 'the manual must keep shipping: the app links to it');
});

// เสียง: ส่งไปเฉพาะสามไฟล์ของ Nuzka ใน sounds-builtin และไม่ส่งอะไรจากโฟลเดอร์เก่า (3.4.1)
// โฟลเดอร์เก่า public/images/sounds ในเครื่องที่ build อาจมีไฟล์หรือ README ของคน build อยู่
test('the installer ships only Nuzka\'s three sounds, and nothing from the old sound folder', () => {
  const listed = /\$shippedSounds\s*=\s*@\(([^)]*)\)/.exec(packScript);
  assert.ok(listed, 'pack.ps1 must list the sounds it ships');
  const names = [...listed[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(names, ['pick.mp3', 'ban.mp3', 'timer-warning.mp3']);
  names.forEach((name) => {
    assert.ok(fs.existsSync(path.join(publicDir, 'sounds-builtin', name)), `${name} must exist in public/sounds-builtin`);
  });
  assert.match(packScript, /\$shippedSounds -notcontains \$_\.Name \} \| Remove-Item/,
    'pack.ps1 must remove anything else from sounds-builtin');
  assert.match(packScript, /\$oldSounds = Join-Path \$backend 'public\\images\\sounds'\s*\r?\nif \(Test-Path \$oldSounds\) \{ Remove-Item \$oldSounds -Recurse/,
    'pack.ps1 must drop public\\images\\sounds from the stage');
});

// หน้า Guide ในแอพอ่าน backend\docs\USER_GUIDE.md (GuideViewModel.cs) ถ้าไม่แพ็กไปด้วย
// ทุกเครื่องที่ติดตั้งจะเห็น "The guide file could not be read" (พบ 2026-12-25 แก้ใน 3.4.1)
test('the installer carries the guide the native Guide screen reads', () => {
  assert.ok(fs.existsSync(path.join(__dirname, '..', '..', 'docs', 'USER_GUIDE.md')), 'backend/docs/USER_GUIDE.md exists');
  assert.match(packScript, /Copy-Item \(Join-Path \$root 'backend\\docs\\USER_GUIDE\.md'\) -Destination \(Join-Path \$backend 'docs'\)/,
    'pack.ps1 must copy backend\\docs\\USER_GUIDE.md into the stage\'s backend\\docs');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';

// The release pipeline and the shared notices feed. Two apps read one notices.json and release
// from different repos, so the names that keep them apart must agree in every file that holds them.

const repo = path.join(__dirname, '..', '..', '..');
const read = (...parts: string[]) => fs.readFileSync(path.join(repo, ...parts), 'utf8');

const releaseScript = read('scripts', 'release.ps1');
const packScript = read('scripts', 'pack.ps1');
const updates = read('desktop', 'RovOverlay.Desktop', 'Services', 'Updates.cs');

type Notice = { id?: string; minVersion?: string; maxVersion?: string; channel?: string };
const major = (v: string) => Number(v.split('.')[0]);

test('every notice reaches one app only: maxVersion 3.x (Nuzka 3) or minVersion 4.x (Nuzka 4)', () => {
  // Every 3.x build reads this file from main for ever and knows nothing of `channel`,
  // so the version range alone has to keep a notice in its own app.
  const notices = JSON.parse(read('notices.json')) as Notice[];
  assert.ok(notices.length > 0);
  for (const n of notices) {
    const nuzka3Only = n.maxVersion !== undefined && major(n.maxVersion) <= 3;
    const nuzka4Only = n.minVersion !== undefined && major(n.minVersion) >= 4;
    assert.ok(nuzka3Only !== nuzka4Only,
      `${n.id}: give it "maxVersion": "3.99.99" (Nuzka 3) or "minVersion": "4.0.0-beta.1" (Nuzka 4)`);
    if (n.channel !== undefined) {
      assert.ok(nuzka4Only, `${n.id}: channel narrows Nuzka 4 notices only; 3.x ignores it`);
      assert.ok(['stable', 'beta'].includes(n.channel), `${n.id}: channel is "stable" or "beta"`);
    }
  }
});

function row(app: string): string {
  const m = new RegExp(`${app} = @\\{([^}]*)\\}`).exec(releaseScript);
  assert.ok(m, `release.ps1 must have an identity row for ${app}`);
  return m[1];
}
const field = (r: string, name: string) => new RegExp(`${name} = '([^']+)'`).exec(r)?.[1];

test('release.ps1 knows Nuzka 4 by the same names as pack.ps1 and Updates.cs', () => {
  const n4 = row('Nuzka4');
  assert.equal(field(n4, 'Branch'), 'main');
  assert.match(packScript, new RegExp(`--packId ${field(n4, 'PackId')} `));
  assert.match(packScript, new RegExp(`\\$releases = Join-Path \\$root '${field(n4, 'Out')}'`));
  assert.match(packScript, new RegExp(
    `\\$vpkChannel = if \\(\\$Channel -eq 'beta'\\) \\{ '${field(n4, 'Beta')}' \\} else \\{ '${field(n4, 'Stable')}' \\}`));
  assert.match(updates, new RegExp(`StableChannel = "${field(n4, 'Stable')}"`));
  assert.match(updates, new RegExp(`BetaChannel = "${field(n4, 'Beta')}"`));
});

test('Nuzka 4 never releases into Nuzka 3\'s repo, channels or output folder', () => {
  const n3 = row('Nuzka3');
  const n4 = row('Nuzka4');
  assert.equal(field(n3, 'Branch'), 'nuzka-3');
  assert.equal(field(n3, 'PackId'), 'RovOverlayTool3');
  for (const name of ['PackId', 'Out', 'Stable', 'Beta']) {
    assert.notEqual(field(n3, name), field(n4, name), `${name} must differ between the apps`);
  }
  const nuzka3Repo = /\$nuzka3Repo = '([^']+)'/.exec(releaseScript)?.[1];
  assert.equal(nuzka3Repo, 'https://github.com/LazyAF-zZzZ/nuzka');
  const nuzka4Repo = /RepoUrl = "([^"]+)"/.exec(updates)?.[1];
  assert.ok(nuzka4Repo && nuzka4Repo.replace(/\/$/, '') !== nuzka3Repo,
    'Velopack reads only a repo\'s 10 newest releases: Nuzka 4 betas there would hide 3.x updates');
  // The guards themselves: Nuzka 3's channel names refused for Nuzka 4, a pushed branch, the node floor.
  assert.match(releaseScript, /\$App -eq 'Nuzka4' -and \$Channel -in 'win', 'beta'/);
  assert.match(releaseScript, /merge-base --is-ancestor HEAD/);
  assert.match(releaseScript, /Compare-SemVer \$nodeVersion '22\.13\.0'/);
});

test('pack.ps1 ships the release notes the app shows as "What\'s new"', () => {
  assert.match(packScript, /Copy-Item \$notesFile -Destination \(Join-Path \$app 'release-notes\.md'\)/);
  assert.match(read('desktop', 'RovOverlay.Desktop', 'ViewModels', 'ShellViewModel.cs'), /"release-notes\.md"/);
});

test('engines asks for the Node that node:sqlite needs, and the server checks it at start', () => {
  const pkg = JSON.parse(read('backend', 'package.json')) as { engines: { node: string } };
  assert.equal(pkg.engines.node, '>=22.13');
  assert.match(read('backend', 'server.js'), /major === 22 && minor < 13/);
});

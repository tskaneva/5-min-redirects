const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

test('published site contains every configured card, redirect, image and styles', () => {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'subjects.json'), 'utf8'));
  const entries = [...config.subjects, ...(config.temporary ? [config.temporary] : [])];
  const dist = path.join(root, 'dist');
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  assert.ok(fs.statSync(path.join(dist, 'assets', 'site.css')).isFile());
  assert.ok(fs.statSync(path.join(dist, 'assets', 'fonts', 'raleway-cyrillic-400-normal.woff2')).isFile());
  for (const item of entries) {
    const version = createHash('sha256').update(item.url).digest('hex').slice(0, 12);
    assert.ok(html.includes(`href="${item.id}/?v=${version}"`));
    const page = fs.readFileSync(path.join(dist, item.id, 'index.html'), 'utf8');
    const destination = escapeHtml(new URL(item.url).href);
    assert.ok(page.includes(`content="0; url=${destination}"`));
    assert.ok(page.includes(`href="${destination}"`));
    if (item.image) assert.deepEqual(fs.readFileSync(path.join(dist, item.image)), fs.readFileSync(path.join(root, item.image)));
  }
});

test('generator rejects invalid data and removes stale generated pages', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'redirect-build-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  fs.copyFileSync(path.join(root, 'generate-site.cjs'), path.join(temp, 'generate-site.cjs'));
  const valid = { subjects: [{ id: 'example', name: 'Example', url: 'https://example.com/?a=1&b=2' }] };
  const run = config => {
    fs.writeFileSync(path.join(temp, 'subjects.json'), JSON.stringify(config));
    return spawnSync(process.execPath, ['generate-site.cjs'], { cwd: temp, encoding: 'utf8' });
  };
  assert.equal(run(valid).status, 0);
  assert.ok(fs.readFileSync(path.join(temp, 'dist/example/index.html'), 'utf8').includes('a=1&amp;b=2'));
  fs.mkdirSync(path.join(temp, 'dist/old'), { recursive: true });
  fs.writeFileSync(path.join(temp, 'dist/old/index.html'), 'stale');
  assert.equal(run(valid).status, 0);
  assert.equal(fs.existsSync(path.join(temp, 'dist/old')), false);
  for (const entry of [
    { ...valid.subjects[0], image: 'missing/background.jpeg' },
    { ...valid.subjects[0], url: 'javascript:alert(1)' },
    { ...valid.subjects[0], id: '../escape' },
  ]) assert.notEqual(run({ subjects: [entry] }).status, 0);
  assert.notEqual(run({ subjects: [valid.subjects[0], valid.subjects[0]] }).status, 0);
});

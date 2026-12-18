const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { readTextConfig } = require('../scripts/site-config.cjs');

const root = path.resolve(__dirname, '..');
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

test('published site contains every configured card, redirect, image and styles', () => {
  const { subjects, extraLinks } = readTextConfig(fs.readFileSync(path.join(root, 'subjects.txt'), 'utf8'));
  const entries = [...subjects, ...extraLinks];
  const dist = path.join(root, 'dist');
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  assert.ok(fs.statSync(path.join(dist, 'assets', 'site.css')).isFile());
  assert.ok(html.includes('href="assets/favicon.png"'));
  assert.deepEqual(fs.readFileSync(path.join(dist, 'assets', 'favicon.png')), fs.readFileSync(path.join(root, 'assets', 'favicon.png')));
  assert.ok(fs.statSync(path.join(dist, 'assets', 'fonts', 'raleway-cyrillic-400-normal.woff2')).isFile());
  for (const item of entries) {
    const version = createHash('sha256').update(item.url).digest('hex').slice(0, 12);
    assert.ok(html.includes(`href="${item.id}/?v=${version}"`));
    const page = fs.readFileSync(path.join(dist, item.id, 'index.html'), 'utf8');
    const destination = escapeHtml(new URL(item.url).href);
    assert.ok(page.includes(`content="0; url=${destination}"`));
    assert.ok(page.includes(`href="${destination}"`));
    const image = item.image ?? `links/${item.id}/background.jpeg`;
    if (fs.existsSync(path.join(root, image))) {
      assert.deepEqual(fs.readFileSync(path.join(dist, image)), fs.readFileSync(path.join(root, image)));
      assert.ok(html.includes(`url('${image}')`));
    }
  }
});

test('generator rejects invalid data and removes stale generated pages', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'redirect-build-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const valid = { subjects: [{ id: 'example', name: 'Example', url: 'https://example.com/?a=1&b=2' }] };
  const run = config => {
    fs.writeFileSync(path.join(temp, 'subjects.json'), typeof config === 'string' ? config : JSON.stringify(config));
    return spawnSync(process.execPath, [path.join(root, 'scripts', 'generate-site.cjs')], { cwd: temp, encoding: 'utf8' });
  };
  assert.equal(run(valid).status, 0);
  assert.ok(fs.readFileSync(path.join(temp, 'dist/example/index.html'), 'utf8').includes('a=1&amp;b=2'));
  fs.mkdirSync(path.join(temp, 'dist/old'), { recursive: true });
  fs.writeFileSync(path.join(temp, 'dist/old/index.html'), 'stale');
  assert.equal(run(valid).status, 0);
  assert.equal(fs.existsSync(path.join(temp, 'dist/old')), false);
  assert.equal(run({
    ...valid,
    temporary: { id: 'temporary', name: 'Изпит', url: 'https://example.com/temporary' },
    form: 'https://example.com/form',
  }).status, 0);
  const html = fs.readFileSync(path.join(temp, 'dist/index.html'), 'utf8');
  assert.match(html, /Изпит/);
  assert.match(html, /Липсва име/);
  assert.match(fs.readFileSync(path.join(temp, 'dist/form/index.html'), 'utf8'), /https:\/\/example\.com\/form/);
  assert.ok(fs.existsSync(path.join(temp, 'dist/temporary/index.html')));
  for (const temporary of [{}, { id: 'temporary', name: ' ', url: '' }, null]) {
    assert.equal(run({ ...valid, temporary }).status, 0);
    assert.equal(fs.existsSync(path.join(temp, 'dist/temporary')), false);
    assert.equal(fs.existsSync(path.join(temp, 'dist/form')), false);
  }
  assert.notEqual(run({ ...valid, form: 'javascript:alert(1)' }).status, 0);
  assert.equal(run({
    subjects: [{ ...valid.subjects[0], name: ' ' }],
    temporary: { url: 'https://example.com/temporary' },
    form: { name: null, url: 'https://example.com/form' },
  }).status, 0);
  const unnamed = fs.readFileSync(path.join(temp, 'dist/index.html'), 'utf8');
  assert.equal(unnamed.match(/>Липсва име</g)?.length, 3);
  const compact = run(`{
    // A single URL is sufficient.
    "subjects": { "compact": "https://example.com/compact", },
    "temporary": "",
  }`);
  assert.equal(compact.status, 0, compact.stderr);
  assert.ok(fs.existsSync(path.join(temp, 'dist/compact/index.html')));
  const duplicate = run('{"subjects": {"same": "https://example.com/a", "same": "https://example.com/b"}}');
  assert.notEqual(duplicate.status, 0);
  assert.match(duplicate.stderr, /duplicate key "same"/);
  for (const entry of [
    { ...valid.subjects[0], image: 'missing/background.jpeg' },
    { ...valid.subjects[0], url: 'javascript:alert(1)' },
    { ...valid.subjects[0], id: '../escape' },
  ]) assert.notEqual(run({ subjects: [entry] }).status, 0);
  assert.notEqual(run({ subjects: [valid.subjects[0], valid.subjects[0]] }).status, 0);
});

test('Text config skips malformed rows in previews and blocks publishing', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'redirect-lines-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const config = path.join(temp, 'subjects.txt');
  const run = (...args) => spawnSync(process.execPath, [path.join(root, 'scripts', 'generate-site.cjs'), ...args], {
    cwd: temp,
    encoding: 'utf8',
    env: { ...process.env, GITHUB_ACTIONS: '' },
  });
  fs.writeFileSync(config, [
    'previous https://example.com/previous',
    'domain | example.com/quiz',
    'both example.com:8443/path | Заглавие',
  ].join('\n'));
  assert.equal(run('--strict').status, 0);
  assert.match(fs.readFileSync(path.join(temp, 'dist/domain/index.html'), 'utf8'), /https:\/\/example\.com\/quiz/);
  assert.match(fs.readFileSync(path.join(temp, 'dist/both/index.html'), 'utf8'), /https:\/\/example\.com:8443\/path/);
  assert.match(fs.readFileSync(path.join(temp, 'dist/index.html'), 'utf8'), />Заглавие</);
  fs.writeFileSync(config, [
    'first | https://example.com/first | Първи | пример',
    'broken',
    'third | https://example.com/third',
    'first | https://example.com/duplicate',
    'invalid-url | javascript:alert(1)',
    'temporary |',
    'form | https://example.com/form',
  ].join('\n'));
  const strict = run('--strict');
  assert.notEqual(strict.status, 0);
  assert.match(strict.stderr, /subjects\.txt:2:/);
  assert.ok(fs.existsSync(path.join(temp, 'dist/previous/index.html')));
  const preview = run();
  assert.equal(preview.status, 0, preview.stderr);
  for (const line of [2, 4, 5]) assert.ok(preview.stderr.includes(`subjects.txt:${line}:`));
  for (const id of ['first', 'third', 'form']) assert.ok(fs.existsSync(path.join(temp, 'dist', id, 'index.html')));
  for (const id of ['broken', 'invalid-url', 'temporary', 'previous']) assert.ok(!fs.existsSync(path.join(temp, 'dist', id)));
  assert.match(fs.readFileSync(path.join(temp, 'dist/index.html'), 'utf8'), /Първи \| пример/);
});

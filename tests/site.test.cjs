const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { runInNewContext } = require('node:vm');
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
    const version = createHash('sha256').update([item.url, item.availableAt, item.availableUntil].filter(Boolean).join('\n')).digest('hex').slice(0, 12);
    assert.ok(html.includes(`href="${item.id}/?v=${version}"`));
    const page = fs.readFileSync(path.join(dist, item.id, 'index.html'), 'utf8');
    const destination = escapeHtml(new URL(item.url).href);
    if (item.availableAt) {
      assert.ok(html.includes(`data-available-at="${item.availableAt}"`));
      if (item.availableUntil) assert.ok(html.includes(`data-available-until="${item.availableUntil}" hidden`));
      assert.ok(page.includes(`data-redirect="${destination}"`));
      assert.ok(!page.includes('http-equiv="refresh"'));
    } else {
      assert.ok(page.includes(`content="0; url=${destination}"`));
      assert.ok(page.includes(`href="${destination}"`));
    }
    const image = item.image ?? `links/${item.id}/background.jpeg`;
    if (fs.existsSync(path.join(root, image))) {
      assert.deepEqual(fs.readFileSync(path.join(dist, image)), fs.readFileSync(path.join(root, image)));
      assert.ok(html.includes(`url('${image}')`));
    }
  }
});

test('generator validates legacy JSON and removes stale generated pages', {
  skip: !fs.existsSync(path.join(root, 'node_modules', 'jsonc-parser')),
}, t => {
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

test('ordinary and temporary links use the HTTP Date header to open and close', async t => {
  const script = fs.readFileSync(path.join(root, 'assets', 'scheduled-link.js'), 'utf8');
  const config = [
    'cv | https://example.com/cv | 2026-12-18T14:30+02:00 | 2026-12-18T14:30:10+02:00 | Компютърно зрение',
    'db | https://example.com/db | Бази данни',
    'temporary | https://example.com/quiz | 2026-12-18T14:30+02:00 | 2026-12-18T14:30:10+02:00 | Упражнение',
  ].join('\n');
  const { subjects, extraLinks, warnings } = readTextConfig(config);
  assert.deepEqual(warnings, []);
  const { availableAt, availableUntil } = extraLinks[0];
  assert.equal(availableAt, '2026-12-18T12:30:00.000Z');
  assert.equal(availableUntil, '2026-12-18T12:30:10.000Z');
  assert.equal(subjects[0].availableAt, availableAt);
  assert.equal(subjects[0].availableUntil, availableUntil);
  assert.equal(subjects[1].availableAt, undefined);
  assert.equal(extraLinks[0].name, 'Упражнение');
  const openEnded = readTextConfig('cv | https://example.com/cv | 2026-12-18T14:30+02:00 | | Компютърно зрение');
  assert.deepEqual(openEnded.warnings, []);
  assert.equal(openEnded.subjects[0].availableAt, availableAt);
  assert.equal(openEnded.subjects[0].availableUntil, undefined);
  assert.equal(openEnded.subjects[0].name, 'Компютърно зрение');
  assert.match(readTextConfig('cv | https://example.com/cv | 2026-12-18T14:30').warnings[0], /часово отместване/);
  const reversed = readTextConfig('temporary | https://example.com/quiz\n@temporary | 2026-12-18T14:30+02:00 | 2026-12-18T14:29+02:00');
  assert.match(reversed.warnings[0], /Крайният час трябва да е след началния/);
  assert.match(readTextConfig('@temporary | 2026-12-18T14:30').warnings[0], /subjects\.txt:1:/);
  assert.match(readTextConfig('@temporary | 2026-12-18T14:30+02:00').warnings[0], /задайте адрес/);

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'redirect-schedule-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  fs.writeFileSync(path.join(temp, 'subjects.txt'), config);
  fs.cpSync(path.join(root, 'links', 'cv'), path.join(temp, 'links', 'cv'), { recursive: true });
  const build = spawnSync(process.execPath, [path.join(root, 'scripts', 'generate-site.cjs'), '--strict'], {
    cwd: temp,
    encoding: 'utf8',
  });
  assert.equal(build.status, 0, build.stderr);
  const index = fs.readFileSync(path.join(temp, 'dist/index.html'), 'utf8');
  assert.match(index, /href="cv\/\?v=[^"]+"[^>]+url\('links\/cv\/background\.jpeg'\)[^>]+data-available-until="[^"]+" hidden/);
  assert.match(index, /href="cv\/\?v=[^"]+"[^>]+ hidden>\s*<span class="overlay"><\/span>\s*<span class="label">Компютърно зрение<\/span>/);
  assert.match(fs.readFileSync(path.join(temp, 'dist/cv/index.html'), 'utf8'), /data-redirect="https:\/\/example\.com\/cv"/);
  assert.match(fs.readFileSync(path.join(temp, 'dist/db/index.html'), 'utf8'), /http-equiv="refresh"/);
  assert.ok(fs.existsSync(path.join(temp, 'dist/links/cv/background.jpeg')));

  const card = { dataset: { availableAt, availableUntil }, hidden: true };
  const page = { dataset: { availableAt, availableUntil, redirect: extraLinks[0].url } };
  let date = 'Fri, 18 Dec 2026 12:29:55 GMT';
  const requests = [];
  const redirects = [];
  const timers = [];
  runInNewContext(script, {
    document: {
      currentScript: { src: 'https://example.com/assets/scheduled-link.js' },
      querySelectorAll: () => [card, page],
    },
    location: { replace: url => redirects.push(url) },
    fetch: async (url, options) => {
      requests.push([url.href, options.method, options.cache]);
      return { ok: true, headers: { get: name => name === 'Date' ? date : null } };
    },
    setTimeout: (callback, delay) => timers.push({ callback, delay }),
    URL,
    AbortSignal,
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(card.hidden, true);
  assert.deepEqual(redirects, []);
  assert.equal(timers[0]?.delay, 5000);
  assert.match(requests[0][0], /^https:\/\/example\.com\/assets\/scheduled-link\.js\?clock=/);
  assert.deepEqual(requests[0].slice(1), ['HEAD', 'no-store']);

  date = 'Fri, 18 Dec 2026 12:30:00 GMT';
  await timers.shift().callback();
  assert.equal(card.hidden, false);
  assert.deepEqual(redirects, ['https://example.com/quiz']);
  assert.equal(timers[0]?.delay, 10000);

  date = 'Fri, 18 Dec 2026 12:30:10 GMT';
  await timers.shift().callback();
  assert.equal(card.hidden, true);
  assert.match(page.textContent, /вече е затворена/);
  assert.deepEqual(redirects, ['https://example.com/quiz']);
  assert.equal(timers.length, 0);
});

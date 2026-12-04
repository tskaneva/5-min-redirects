const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');

const config = JSON.parse(fs.readFileSync('subjects.json', 'utf8'));
const subjects = config.subjects;
const entries = [...subjects, ...(config.temporary ? [config.temporary] : [])];
const ids = new Set();
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

for (const item of entries) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(item.id) || ids.has(item.id)) throw new Error(`Invalid or duplicate subject id: ${item.id}`);
  ids.add(item.id);
  const url = new URL(item.url);
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error(`Invalid URL for ${item.id}`);
  if (typeof item.name !== 'string' || !item.name.trim()) throw new Error(`Missing name for ${item.id}`);
  if (item.image && !/^[a-zA-Z0-9_./-]+$/.test(item.image)) throw new Error(`Invalid image path for ${item.id}`);
  const destination = escapeHtml(url.href);
  fs.mkdirSync(item.id, { recursive: true });
  fs.writeFileSync(path.join(item.id, 'index.html'), `<!DOCTYPE html>
<html lang="bg">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="refresh" content="0; url=${destination}">
    <title>Пренасочване…</title>
</head>
<body>
    <p>Пренасочване… Ако страницата не се отвори, <a href="${destination}">отворете връзката</a>.</p>
</body>
</html>
`);
}

function card(item) {
  const version = createHash('sha256').update(item.url).digest('hex').slice(0, 12);
  const image = item.image ? ` style="background-image: url('${escapeHtml(item.image)}');"` : '';
  return `            <a href="${encodeURIComponent(item.id)}/?v=${version}" class="card"${image}>
                <span class="overlay"></span>
                <span class="label">${escapeHtml(item.name)}</span>
            </a>`;
}
const generatedAt = new Intl.DateTimeFormat('bg-BG', { timeZone: 'Europe/Sofia', dateStyle: 'medium', timeStyle: 'short' }).format(new Date());
const temporary = config.temporary ? `\n        <div class="cards">\n${card(config.temporary)}\n        </div>` : '';
fs.writeFileSync('index.html', `<!DOCTYPE html>
<html lang="bg">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Tsvetelina Kaneva's 5 min exercises</title>
    <link rel="stylesheet" href="assets/site.css">
</head>
<body>
    <h1 class="text-center font-bold">Tsvetelina Kaneva's 5 min questions</h1>
    <div class="cards">
${subjects.map(card).join('\n')}
    </div>${temporary}
    <footer>
        <div>Последно генериране: ${escapeHtml(generatedAt)} (София)</div>
        <button class="refresh" type="button" onclick="window.location.href = window.location.pathname + '?refresh=' + new Date().getTime();">Обнови страницата</button>
    </footer>
</body>
</html>
`);

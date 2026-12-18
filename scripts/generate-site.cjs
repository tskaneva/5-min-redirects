const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { isSubjectId, readSiteConfig, readTextConfig } = require('./site-config.cjs');

const usesTextConfig = fs.existsSync('subjects.txt');
const { subjects, extraLinks, warnings = [] } = usesTextConfig
  ? readTextConfig(fs.readFileSync('subjects.txt', 'utf8'))
  : readSiteConfig(fs.readFileSync('subjects.json', 'utf8'));
for (const warning of warnings) console.warn(warning);
if (warnings.length && (process.argv.includes('--strict') || process.env.GITHUB_ACTIONS === 'true')) {
  throw new Error('Публикуването изисква всички редове в subjects.txt да са валидни.');
}
const entries = [...subjects, ...extraLinks];
const ids = new Set();
const output = 'dist';
const images = new Set();
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const isScheduled = item => usesTextConfig && Boolean(item.availableAt);
const scheduleAttributes = item => `data-available-at="${item.availableAt}"${item.availableUntil ? ` data-available-until="${item.availableUntil}"` : ''}`;
const sofiaTime = new Intl.DateTimeFormat('bg-BG', {
  timeZone: 'Europe/Sofia',
  dateStyle: 'medium',
  timeStyle: 'medium',
});

for (const item of entries) {
  if (!item || typeof item !== 'object' || !isSubjectId(item.id) || ids.has(item.id)) throw new Error(`Invalid or duplicate subject id: ${item?.id}`);
  ids.add(item.id);
  if (typeof item.url !== 'string') throw new Error(`Missing URL for ${item.id}`);
  const url = new URL(item.url);
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error(`Invalid URL for ${item.id}`);
  if (typeof item.name !== 'string' || !item.name.trim()) throw new Error(`Missing name for ${item.id}`);
  const defaultImage = `links/${item.id}/background.jpeg`;
  if (item.image === undefined && fs.existsSync(defaultImage)) item.image = defaultImage;
  if (item.image !== undefined) {
    if (typeof item.image !== 'string' || !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_.-]+)*$/.test(item.image) || item.image.split('/').includes('..') || item.image.split('/').includes('.') || ['assets', 'dist', 'node_modules'].includes(item.image.split('/')[0])) throw new Error(`Invalid image path for ${item.id}`);
    if (!fs.existsSync(item.image) || !fs.statSync(item.image).isFile()) throw new Error(`Image not found for ${item.id}: ${item.image}`);
    const resolved = fs.realpathSync(item.image);
    if (!resolved.startsWith(fs.realpathSync('.') + path.sep)) throw new Error(`Image outside repository: ${item.image}`);
    images.add(item.image);
  }
}

// Clean only the dedicated output directory, never source directories.
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
for (const image of images) {
  const dest = path.join(output, image);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(image, dest);
}
for (const item of entries) {
  const url = new URL(item.url);
  const destination = escapeHtml(url.href);
  const scheduled = isScheduled(item);
  fs.mkdirSync(path.join(output, item.id), { recursive: true });
  fs.writeFileSync(path.join(output, item.id, 'index.html'), `<!DOCTYPE html>
<html lang="bg">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    ${scheduled ? '<script src="../assets/scheduled-link.js" defer></script>' : `<meta http-equiv="refresh" content="0; url=${destination}">`}
    <title>Пренасочване…</title>
</head>
<body>
    ${scheduled
    ? `<p ${scheduleAttributes(item)} data-redirect="${destination}">Връзката се отваря на ${escapeHtml(sofiaTime.format(new Date(item.availableAt)))} (София).</p>`
    : `<p>Пренасочване… Ако страницата не се отвори, <a href="${destination}">отворете връзката</a>.</p>`}
</body>
</html>
`);
}

function card(item) {
  const scheduled = isScheduled(item);
  const versionInput = scheduled ? [item.url, item.availableAt, item.availableUntil].filter(Boolean).join('\n') : item.url;
  const version = createHash('sha256').update(versionInput).digest('hex').slice(0, 12);
  const image = item.image ? ` style="background-image: url('${escapeHtml(item.image)}');"` : '';
  return `            <a href="${encodeURIComponent(item.id)}/?v=${version}" class="card"${image}${scheduled ? ` ${scheduleAttributes(item)} hidden` : ''}>
                <span class="overlay"></span>
                <span class="label">${escapeHtml(item.name)}</span>
            </a>`;
}
const generatedAt = new Date();
const revision = /^[0-9a-f]{7,40}$/.test(process.env.GITHUB_SHA ?? '') ? process.env.GITHUB_SHA.slice(0, 7) : '';
const extraCards = extraLinks.length ? `\n        <div class="cards">\n${extraLinks.map(card).join('\n')}\n        </div>` : '';
fs.writeFileSync(path.join(output, 'index.html'), `<!DOCTYPE html>
<html lang="bg">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Цветелина Кънева | Петминутни упражнения</title>
    <meta name="description" content="Петминутни упражнения от Цветелина Кънева (Tsvetelina Kaneva), преподавател в Русенския университет „Ангел Кънчев“.">
    <meta name="author" content="Цветелина Кънева">
    <link rel="canonical" href="https://5-mins.tskaneva.com/">
    <meta property="og:type" content="website">
    <meta property="og:locale" content="bg_BG">
    <meta property="og:title" content="Цветелина Кънева | Петминутни упражнения">
    <meta property="og:description" content="Петминутни упражнения от Цветелина Кънева (Tsvetelina Kaneva), преподавател в Русенския университет „Ангел Кънчев“.">
    <meta property="og:url" content="https://5-mins.tskaneva.com/">
    <script type="application/ld+json">
    {
        "@context": "https://schema.org",
        "@type": "WebSite",
        "name": "Цветелина Кънева | Петминутни упражнения",
        "url": "https://5-mins.tskaneva.com/",
        "inLanguage": "bg",
        "creator": {
            "@type": "Person",
            "name": "Цветелина Кънева",
            "alternateName": "Tsvetelina Kaneva",
            "url": "https://tskaneva.com/",
            "sameAs": "https://e-organisation.uni-ruse.bg/services/api/View/Person/tskaneva?language=en"
        }
    }
    </script>
    <link rel="icon" type="image/png" href="assets/favicon.png">
    <link rel="stylesheet" href="assets/site.css">
    ${entries.some(isScheduled) ? '<script src="assets/scheduled-link.js" defer></script>' : ''}
</head>
<body>
    <h1 class="text-center font-bold">Петминутни упражнения</h1>
    <div class="cards">
${subjects.map(card).join('\n')}
    </div>${extraCards}
    <div class="page-controls">
        <div>Последно генериране: <time datetime="${generatedAt.toISOString()}">${escapeHtml(sofiaTime.format(generatedAt))}</time> (София)${revision ? ` · Версия ${revision}` : ''}</div>
        <button class="refresh" type="button" onclick="window.location.href = window.location.pathname + '?refresh=' + new Date().getTime();">Обнови страницата</button>
    </div>
    <footer>
        <div class="footer-credits">
            <p>Автор: <a href="https://tskaneva.com/">Цветелина Кънева</a>, преподавател в Русенския университет „Ангел Кънчев“.</p>
            <p class="project-link"><a href="https://github.com/tskaneva/5-min-redirects">Код на проекта в GitHub</a></p>
        </div>
    </footer>
</body>
</html>
`);

const fs = require('fs');
if (!fs.existsSync('dist/index.html')) throw new Error('Generate the pages before preparing the site');
if (!fs.existsSync('.site-assets/site.css') || !fs.existsSync('.site-assets/fonts')) throw new Error('Build or restore styles and fonts first');
fs.cpSync('.site-assets', 'dist/assets', { recursive: true });
fs.copyFileSync('assets/favicon.png', 'dist/assets/favicon.png');
fs.copyFileSync('assets/scheduled-link.js', 'dist/assets/scheduled-link.js');

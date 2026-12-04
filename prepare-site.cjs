const fs = require('fs');
if (!fs.existsSync('dist/index.html')) throw new Error('Generate the pages before preparing the site');
if (!fs.existsSync('assets/site.css') || !fs.existsSync('assets/fonts')) throw new Error('Build or restore styles and fonts first');
fs.cpSync('assets', 'dist/assets', { recursive: true });

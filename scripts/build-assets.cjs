const fs = require('fs');
const path = require('path');

const output = path.join('.site-assets', 'fonts');
fs.mkdirSync(output, { recursive: true });
for (const subset of ['latin', 'cyrillic']) {
  for (const weight of [400, 500, 700]) {
    for (const format of ['woff2', 'woff']) {
      const file = `raleway-${subset}-${weight}-normal.${format}`;
      fs.copyFileSync(path.join('node_modules', '@fontsource', 'raleway', 'files', file), path.join(output, file));
    }
  }
}

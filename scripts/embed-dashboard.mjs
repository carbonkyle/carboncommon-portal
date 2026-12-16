// Turns dashboard/index.html and board/index.html into TypeScript string modules the server can send (run before dev and build).
import { readFileSync, writeFileSync } from 'node:fs';
const embed = (src, out, name) => {
  const html = readFileSync(new URL(src, import.meta.url), 'utf8');
  writeFileSync(new URL(out, import.meta.url), `// Generated from ${src.replace('../', '')} by scripts/embed-dashboard.mjs. Edit that file, not this one.\nexport const ${name} = ${JSON.stringify(html)};\n`);
  console.log(name, 'embedded', html.length, 'chars');
};
embed('../dashboard/index.html', '../lib/dashboard-html.ts', 'DASHBOARD_HTML');
embed('../board/index.html', '../lib/board-html.ts', 'BOARD_HTML');

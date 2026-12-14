// Turns dashboard/index.html into a TypeScript string module the server can send (run before dev and build).
import { readFileSync, writeFileSync } from 'node:fs';
const html = readFileSync(new URL('../dashboard/index.html', import.meta.url), 'utf8');
writeFileSync(new URL('../lib/dashboard-html.ts', import.meta.url), `// Generated from dashboard/index.html by scripts/embed-dashboard.mjs. Edit that file, not this one.\nexport const DASHBOARD_HTML = ${JSON.stringify(html)};\n`);
console.log('dashboard embedded', html.length, 'chars');

// בונה את v2/ui-bundle.js מהקבצים שב-v2/ui (להריץ אחרי כל שינוי בממשק): node v2/build-ui.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const d = new URL('./ui/', import.meta.url);
const r = (f) => readFileSync(new URL(f, d), 'utf8');
writeFileSync(new URL('./ui-bundle.js', import.meta.url),
  '// נוצר אוטומטית מ-v2/ui על ידי v2/build-ui.mjs - לא לערוך ידנית\n'
  + `export const UI_HTML = ${JSON.stringify(r('index.html'))};\n`
  + `export const UI_CSS = ${JSON.stringify(r('app.css'))};\n`
  + `export const UI_JS = ${JSON.stringify(r('app.js'))};\n`);
console.log('v2/ui-bundle.js built');

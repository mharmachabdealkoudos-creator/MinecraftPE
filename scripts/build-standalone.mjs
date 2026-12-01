/* يبني نسخة اللعبة في ملف HTML واحد يعمل بالنقر المزدوج (بدون سيرفر) */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, 'public', 'download');
fs.mkdirSync(outDir, { recursive: true });

const tmpBundle = path.join(outDir, '.game.bundle.js');

// دمج three.js + game.js في ملف واحد IIFE (بدون import/export حتى يعمل من file://)
execFileSync(
  'bun',
  ['build', path.join(root, 'public', 'game.js'), '--format=iife', '--minify', '--target=browser', `--outfile=${tmpBundle}`],
  { stdio: 'inherit' }
);

let bundle = fs.readFileSync(tmpBundle, 'utf8').replace(/<\/script/gi, '<\\/script');
fs.unlinkSync(tmpBundle);

let html = fs.readFileSync(path.join(root, 'public', 'game.html'), 'utf8');

// لا سيرفر في النسخة المحمولة: نحذف socket.io ونضع الكود المدمج مكان module
html = html.replace(/\s*<script src="\/socket\.io\/socket\.io\.js"><\/script>/, () => '');
const inlineTag = `<script>window.__craftStandalone = true;</script>\n<script>\n${bundle}\n</script>`;
// دالة إرجاع بدل نص عادي: الكود المدمج يحتوي $& و $` التي يفسّرها replace كأنماط
html = html.replace('<script type="module" src="/game.js"></script>', () => inlineTag);
html = html.replace('<title>Craft — اللعبة</title>', '<title>Craft — اللعبة (نسخة أوفلاين محمولة)</title>');

const outFile = path.join(outDir, 'craft-offline.html');
fs.writeFileSync(outFile, html);

const kb = (n) => `${(n / 1024).toFixed(0)}KB`;
console.log(`✓ ${path.relative(root, outFile)} — ${kb(fs.statSync(outFile).size)}`);
if (!/window\.__craftStandalone/.test(html) || /src="\/game\.js"/.test(html)) {
  console.error('✗ لم يتم استبدال سكربت اللعبة كما هو متوقع');
  process.exit(1);
}

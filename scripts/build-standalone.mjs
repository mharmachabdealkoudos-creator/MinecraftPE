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

const bundle = fs.readFileSync(tmpBundle, 'utf8').replace(/<\/script/gi, '<\\/script');
fs.unlinkSync(tmpBundle);

let html = fs.readFileSync(path.join(root, 'public', 'game.html'), 'utf8');

// لا سيرفر في النسخة المحمولة: نستبدل كتلة الإقلاع (التي تحمّل socket.io في وضع السيرفر)
// بكود مدمج يفرض الوضع الفردي دائماً.
const START = '<!--GAME_BOOT_START-->';
const END = '<!--GAME_BOOT_END-->';
const a = html.indexOf(START);
const b = html.indexOf(END);

if (a === -1 || b === -1) {
  console.error('✗ لم أجد علامات إقلاع اللعبة (GAME_BOOT_START/END) في game.html');
  process.exit(1);
}

const boot = [
  START,
  '<script>window.__craftStandalone = true; window.__CRAFT_MODE__ = \'offline\'; document.documentElement.setAttribute(\'data-mode\', \'offline\');</script>',
  '<script>',
  bundle,
  '</script>',
  END,
].join('\n');

html = html.slice(0, a) + boot + html.slice(b + END.length);
html = html.replace('<title>Craft — اللعبة</title>', '<title>Craft — لعب فردي (نسخة محمولة بدون سيرفر)</title>');
html = html.replace('<title>Craft — لعب فردي</title>', '<title>Craft — لعب فردي (نسخة محمولة بدون سيرفر)</title>');

const outFile = path.join(outDir, 'craft-offline.html');
fs.writeFileSync(outFile, html);

const kb = (n) => `${(n / 1024).toFixed(0)}KB`;
console.log(`✓ ${path.relative(root, outFile)} — ${kb(fs.statSync(outFile).size)}`);
if (
  !/window\.__craftStandalone/.test(html) ||
  /src="\/game\.js"/.test(html) ||
  /src="\/socket\.io/.test(html)
) {
  console.error('✗ النسخة المحمولة ما زالت تشير إلى السيرفر أو لم تُدمج اللعبة');
  process.exit(1);
}

/*
 * فحص انحدار لسلوك الحفظ في اللعبة:
 *  1) بناء في اللعب الفردي يُحفظ على الجهاز ويبقى بعد إعادة التحميل.
 *  2) بناء في عالم السيرفر يُحفظ على الخادم ويبقى بعد إعادة التحميل.
 *  3) لا يتسرّب أي بناء بين الوضعين (فردي ↔ سيرفر).
 * يستخدم خادماً محلياً وملف عالم مؤقتاً حتى لا يُلمس عالم المستخدم المنشور.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

function loadPlaywright() {
  for (const candidate of ['playwright', '/opt/appjet/browser/node_modules/playwright']) {
    try { return require(candidate); } catch { /* جرّب التالي */ }
  }
  throw new Error('playwright غير متوفر في هذه البيئة');
}

const PORT = process.env.TEST_PORT || '3123';
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_FILE = '/tmp/craft-world-isolation-test.json';
const SOLO_KEY = 'craft_world_solo_v1';
const SERVER_KEY = 'craft_world_server_cache_v1';

const fails = [];
function check(name, ok, extra) {
  if (ok) console.log('PASS', name);
  else {
    console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra));
    fails.push(name);
  }
}
const waitReady = page => page.waitForFunction(
  () => window.__craft && window.__craft.ready, null, { timeout: 25000 }
);

(async () => {
  const { chromium } = loadPlaywright();
  try { fs.unlinkSync(WORLD_FILE); } catch { /* لا يوجد ملف سابق */ }

  const server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT, WORLD_FILE },
    stdio: 'ignore',
  });
  let browser;
  try {
    let up = false;
    for (let i = 0; i < 80; i++) {
      try {
        const r = await fetch(`${BASE}/health`);
        if (r.ok) { up = true; break; }
      } catch { /* لم يبدأ بعد */ }
      await new Promise(r => setTimeout(r, 250));
    }
    if (!up) throw new Error('الخادم المحلي لم يبدأ');

    browser = await chromium.launch({ args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(e.message));

    /* ---------- 1) اللعب الفردي ---------- */
    await page.goto(`${BASE}/single.html`, { waitUntil: 'load' });
    await waitReady(page);
    await page.evaluate(() => { window.__craft.setBlock(48, 25, 48, 1); window.__craft.saveNow(); });

    const soloBuilt = await page.evaluate(() => document.getElementById('worldInfo').textContent.trim());
    check('بناء في اللعب الفردي يظهر في عدّاد العالم', soloBuilt.includes('1 مكعب'), soloBuilt);

    const soloStore = await page.evaluate(k => localStorage.getItem(k), SOLO_KEY);
    check('بناء الفردي محفوظ في مفتاح الجهاز ' + SOLO_KEY,
      !!soloStore && soloStore.includes('48,25,48'), soloStore);

    await page.reload({ waitUntil: 'load' });
    await waitReady(page);
    const soloReload = await page.evaluate(() => document.getElementById('worldInfo').textContent.trim());
    check('بناء الفردي يبقى بعد الخروج والعودة', soloReload.includes('1 مكعب'), soloReload);

    /* ---------- 2) عالم السيرفر عبر بروتوكول socket الحقيقي ---------- */
    await page.goto(`${BASE}/server.html`, { waitUntil: 'load' });
    await waitReady(page);

    // شاشة كتابة الاسم تسبق الدخول للسيرفر
    const gateText = await page.locator('#nameGate').innerText().catch(() => '');
    check('شاشة كتابة الاسم تظهر قبل الدخول للسيرفر', gateText.includes('اكتب اسمك'), gateText.trim().slice(0, 60));
    await page.fill('#nameInput', 'ستيف');
    await page.click('#nameGo');
    await page.waitForSelector('#nameGate', { state: 'detached', timeout: 10000 }).catch(() => {});
    await page.evaluate(() => new Promise((resolve, reject) => {
      const s = io();
      s.on('connect', () => {
        s.emit('game:data', { type: 'block', x: 60, y: 30, z: 60, b: 1 });
        setTimeout(() => { s.close(); resolve(true); }, 400);
      });
      s.on('connect_error', () => reject(new Error('تعذر الاتصال بالخادم')));
      setTimeout(() => reject(new Error('مهلة اتصال socket')), 9000);
    }));
    await new Promise(r => setTimeout(r, 900));

    const apiWorld = await (await fetch(`${BASE}/api/world`)).json();
    check('الخادم حفظ تعديل عالم السيرفر', apiWorld.blocks >= 1, apiWorld);

    await page.reload({ waitUntil: 'load' });
    await waitReady(page);
    // بعد كل دخول للسيرفر نكتب الاسم من جديد
    await page.waitForSelector('#nameGate', { timeout: 10000 }).catch(() => {});
    if (await page.locator('#nameInput').count()) {
      await page.fill('#nameInput', 'ستيف');
      await page.click('#nameGo');
    }
    // ننتظر وصول لقطة عالم السيرفر بعد الاتصال بدل مدة ثابتة
    await page.waitForFunction(() => {
      const el = document.getElementById('worldInfo');
      return !!el && el.textContent.includes('1 مكعب');
    }, null, { timeout: 20000 }).catch(() => {});
    const serverReload = await page.evaluate(() => document.getElementById('worldInfo').textContent.trim());
    check('بناء السيرفر يبقى بعد الخروج والعودة', serverReload.includes('1 مكعب'), serverReload);

    /* ---------- 3) العزل بين الوضعين ---------- */
    const serverStore = await page.evaluate(k => localStorage.getItem(k), SERVER_KEY);
    check('تعديل السيرفر لا يُكتب في تخزين الفردي',
      !serverStore || !serverStore.includes('60,30,60'), serverStore);

    await page.goto(`${BASE}/single.html`, { waitUntil: 'load' });
    await waitReady(page);
    const soloFinal = await page.evaluate(() => document.getElementById('worldInfo').textContent.trim());
    check('عالم الفردي لا يعرض تعديل السيرفر',
      soloFinal.includes('1 مكعب') && !soloFinal.includes('2 مكعب'), soloFinal);

    const soloStore2 = await page.evaluate(k => localStorage.getItem(k), SOLO_KEY);
    check('تخزين الفردي لم يتغيّر بعد زيارة السيرفر',
      !!soloStore2 && soloStore2.includes('48,25,48') && !soloStore2.includes('60,30,60'), soloStore2);

    const soloHasSocket = await page.evaluate(
      () => typeof window.io !== 'undefined' || !!document.querySelector('script[src*="socket.io"]'));
    check('صفحة اللعب الفردي لا تحمّل socket.io إطلاقاً', soloHasSocket === false);

    check('لا أخطاء JavaScript في الصفحات', pageErrors.length === 0, pageErrors.slice(0, 3));
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill('SIGKILL');
    try { fs.unlinkSync(WORLD_FILE); } catch { /* تنظيف */ }
  }

  if (fails.length) {
    console.log('\nFAILED: ' + fails.join(' | '));
    process.exit(1);
  }
  console.log('\nALL_ISOLATION_CHECKS_PASSED');
})().catch(e => {
  console.log('SCRIPT_ERROR', e.message);
  process.exit(1);
});

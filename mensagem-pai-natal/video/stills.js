// Gera imagens de teste em momentos-chave: node stills.js 2.5 12.5 45 ...
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + __dirname + '/render.html');
  const ok = await p.evaluate(async () => {
    await document.fonts.load("700 92px 'Mountains of Christmas'"); await document.fonts.load('800 58px Nunito');
    return [document.fonts.check("700 92px 'Mountains of Christmas'"), document.fonts.check('800 58px Nunito')];
  });
  console.log('fonts', ok);
  const ts = process.argv.slice(2).map(Number);
  for (const t of ts) {
    const ms = await p.evaluate(t => { const a = performance.now(); renderFrame(Math.round(t * DATA.fps)); return performance.now() - a; }, t);
    const b64 = await p.evaluate(() => grab(.9));
    require('fs').writeFileSync(`${__dirname}/still_${t}.jpg`, Buffer.from(b64, 'base64'));
    console.log(t, ms.toFixed(1) + 'ms');
  }
  console.log('errs', errs);
  await b.close();
})();

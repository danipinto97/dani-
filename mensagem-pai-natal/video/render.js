// Gera o vídeo: node render.js saida.mp4 audio.mp3
const { chromium } = require('playwright');
const { spawn } = require('child_process');
(async () => {
  const [out, audio] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + __dirname + '/render.html');
  const fonts = await p.evaluate(async () => { await document.fonts.load("700 92px 'Mountains of Christmas'"); await document.fonts.load('800 58px Nunito'); return document.fonts.check('800 58px Nunito') && document.fonts.check("700 92px 'Mountains of Christmas'"); });
  if (!fonts) throw new Error('fonts não carregaram');
  const nf = await p.evaluate(() => DATA.nf);
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-i', audio,
    '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', '22', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.1',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-shortest', '-movflags', '+faststart',
    '-metadata', 'title=Mensagem do Pai Natal para a Alice', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let f = 0; f < nf; f += 10) {
    const frames = await p.evaluate(([f, nf]) => { const a = []; for (let i = f; i < Math.min(nf, f + 10); i++) { renderFrame(i); a.push(grab(.93)); } return a; }, [f, nf]);
    for (const b64 of frames) { if (!ff.stdin.write(Buffer.from(b64, 'base64'))) await new Promise(r => ff.stdin.once('drain', r)); }
    if (f % 300 === 0) console.log(`frame ${f}/${nf}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  console.log('done', ((Date.now() - t0) / 1000).toFixed(0) + 's', 'errs', errs);
  await b.close();
})();

// Gera demo/academia-suriso-demo.html (versão de demonstração num único ficheiro)
const fs = require('fs'), path = require('path');
const r = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const icon = 'data:image/svg+xml;base64,' + Buffer.from(r('public/icon.svg')).toString('base64');
let out = r('demo/shell.html')
  .replace('/*STYLE*/', () => r('public/style.css'))
  .replace('/*MOCK*/', () => r('demo/mock.js'))
  .replace('/*APP*/', () => r('public/app.js'))
  .replaceAll('__ICON__', icon);
fs.writeFileSync(path.join(__dirname, 'academia-suriso-demo.html'), out);
console.log('ok', out.length);

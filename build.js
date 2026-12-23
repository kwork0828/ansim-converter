// 여러 파일을 한 장짜리 HTML로 묶는다. 스크립트마다 해시를 CSP에 적어 다른 코드는 실행되지 않게 한다.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const R = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');
const out = process.argv[2] || path.join(__dirname, '교육생_안심변환기.html');
const safe = (s, n) => { if (/<\/script|<!--/i.test(s)) { s = s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'); console.log('치환:', n); } return s.replace(/\r\n/g, '\n').replace(/\n?\/\/# sourceMappingURL=.*$/gm, ''); };
const cmaps = {}; for (const f of fs.readdirSync(path.join(__dirname, 'lib/cmaps'))) if (/\.bcmap$/.test(f)) cmaps[f.replace('.bcmap', '')] = fs.readFileSync(path.join(__dirname, 'lib/cmaps', f)).toString('base64');
const parts = [
  ['fflate (MIT) https://github.com/101arrowz/fflate\n' + R('lib/fflate.LICENSE').trim(), R('lib/fflate.js')],
  ['PDF.js (Apache License 2.0) https://github.com/mozilla/pdf.js', R('lib/pdf.min.js')],
  ['PDF.js 한글 글자표(Adobe CMap, BSD)', 'window.SafeCMaps=' + JSON.stringify(cmaps) + ';'],
  ['이름 사전', R('src/names.js')], ['엔진', R('src/engine.js')], ['파일', R('src/files.js')], ['화면', R('src/app.js')],
];
const hash = (s) => "'sha256-" + crypto.createHash('sha256').update(s, 'utf8').digest('base64') + "'";
const css = R('src/style.css').replace(/\r\n/g, '\n'), js = parts.map(([n, s]) => [n, '\n' + safe(s, n) + '\n']);
const csp = ["default-src 'none'", 'script-src ' + js.map(([, s]) => hash(s)).join(' '), 'style-src ' + hash(css), 'worker-src blob:', 'img-src data:', "connect-src 'none'", "form-action 'none'", "base-uri 'none'", "object-src 'none'", "frame-src 'none'"].join('; ');
const scripts = '<script type="text/plain" id="pdfw">' + safe(R('lib/pdf.worker.min.js'), 'worker') + '</script>\n' + js.map(([n, s]) => '<!-- ' + n.replace(/--/g, '- -') + ' -->\n<script>' + s + '</script>').join('\n');
let html = R('src/index.tpl.html').replace(/\r\n/g, '\n'); for (const [k, v] of [['__CSP__', csp], ['__CSS__', css], ['__SCRIPTS__', scripts]]) html = html.replace(k, () => v);
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html);
console.log('만듦:', path.basename(out), Math.round(Buffer.byteLength(html) / 1024) + 'KB');

// 보이지 않는 크롬/엣지를 별도 프로필로 띄워 file:// 화면을 조작한다.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const BIN = { chrome: 'C:/Program Files/Google/Chrome/Application/chrome.exe', edge: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(file, { browser = 'chrome', w = 1366, h = 720, prof = 'prof_' + browser + '_' + process.pid, dl } = {}) {
  const dir = path.join(__dirname, prof); fs.mkdirSync(dir, { recursive: true }); const portFile = path.join(dir, 'DevToolsActivePort'); try { fs.unlinkSync(portFile); } catch (e) { /* 없음 */ }
  const url = 'file:///' + encodeURI(path.resolve(file).replace(/\\/g, '/')).replace(/#/g, '%23');
  const p = spawn(BIN[browser], ['--headless=new', '--user-data-dir=' + dir, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--hide-scrollbars=false', `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });
  let port = 0; for (let i = 0; i < 100 && !port; i++) { await sleep(150); try { port = +fs.readFileSync(portFile, 'utf8').split('\n')[0]; } catch (e) { /* 대기 */ } }
  if (!port) throw new Error('브라우저가 안 떠요');
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(), tab = list.find((t) => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map(), logs = [], nets = [], dialogs = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { const w2 = wait.get(d.id); wait.delete(d.id); d.error ? w2[1](new Error(JSON.stringify(d.error))) : w2[0](d.result); } else if (d.method === 'Runtime.exceptionThrown') logs.push('예외: ' + (d.params.exceptionDetails.exception || {}).description); else if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) logs.push(d.params.type + ': ' + d.params.args.map((a) => a.value || a.description).join(' ')); else if (d.method === 'Log.entryAdded') logs.push('로그: ' + d.params.entry.text); else if (d.method === 'Network.requestWillBeSent') nets.push(d.params.request.url.slice(0, 90)); else if (d.method === 'Page.javascriptDialogOpening') { dialogs.push(d.params.type); send('Page.handleJavaScriptDialog', { accept: true }); } };
  const send = (method, params) => new Promise((r, j) => { const i = ++id; wait.set(i, [r, j]); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  for (const d of ['Page', 'Runtime', 'Log', 'Network', 'DOM']) await send(d + '.enable');
  if (dl) { fs.mkdirSync(dl, { recursive: true }); await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.resolve(dl) }); }
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }); await send('Page.bringToFront'); await send('Page.navigate', { url }); await sleep(900);
  const ev = async (code) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text); return r.result.value; };
  const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(path.dirname(name), { recursive: true }); fs.writeFileSync(name, Buffer.from(r.data, 'base64')); };
  const files = async (paths) => { const { root } = await send('DOM.getDocument', {}); const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#file' }); await send('DOM.setFileInputFiles', { nodeId, files: paths.map((x) => path.resolve(x)) }); };
  const size = (W, H) => send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  const mouse = async (x, y, x2, y2) => { await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); if (x2 != null) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x2, y: y2, button: 'left', buttons: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2 == null ? x : x2, y: y2 == null ? y : y2, button: 'left', clickCount: 1 }); };
  const close = async () => { try { await send('Browser.close'); } catch (e) { /* 이미 닫힘 */ } await sleep(300); try { p.kill(); } catch (e) { /* 무시 */ } };
  // 화면에서 글자로 단추 찾기
  await send('Page.addScriptToEvaluateOnNewDocument', { source: '' });
  const click = (t, scope) => ev(`const L=[...document.querySelectorAll(${JSON.stringify((scope || '') + ' button')})].filter(b=>b.offsetParent&&(b.textContent.trim()===${JSON.stringify(t)}||b.getAttribute('aria-label')===${JSON.stringify(t)}));if(!L.length)throw new Error('단추 없음: '+${JSON.stringify(t)});L[0].click();return L.length`);
  return { send, ev, shot, files, size, mouse, click, close, logs, nets, dialogs, sleep, url };
}
module.exports = { open, sleep };

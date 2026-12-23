// 실제 쓰는 순서대로 화면을 끝까지 돌린다(가상 인물만).
const path = require('path'), fs = require('fs'), { open } = require('./cdp.js');
const E = require('../src/engine.js'), F = require('../src/files.js'), fflate = require('../lib/fflate.js');
const HTML = process.argv[3] || path.join(__dirname, '../교육생_안심변환기.html'), SH = path.join(__dirname, 'shots'), SM = path.join(__dirname, 'samples'), DL = path.join(__dirname, 'dl_' + (process.argv[2] || 'chrome'));
let pass = 0, fail = 0; const ok = (n, c, m) => { if (c) { pass++; console.log('✓', n); } else { fail++; console.log('✗', n, m === undefined ? '' : '\n    ' + String(m).slice(0, 700)); } };
(async () => {
  fs.rmSync(DL, { recursive: true, force: true });
  const b = await open(HTML, { browser: process.argv[2] || 'chrome', dl: DL }), { ev, click, sleep, shot } = b;
  const txt = (s) => ev(`const n=document.querySelector(${JSON.stringify(s)});return n?n.innerText:null`), out = () => ev('const n=document.querySelector(".out");return n?n.textContent:""'), clip = () => ev('return navigator.clipboard.readText()');
  const waitDl = async (re) => { for (let i = 0; i < 40; i++) { const f = fs.existsSync(DL) && fs.readdirSync(DL).find((x) => re.test(x) && !/crdownload/.test(x)); if (f) return path.join(DL, f); await sleep(150); } return null; };
  try {
    /* 1. 카톡 → 문장 빼기 → 복사 → 되돌리기 */
    await ev('document.querySelector("#mine").value="오하늬";document.querySelector("#mine").dispatchEvent(new Event("change"))'); await click('카톡 상담'); await sleep(400);
    ok('원본 칸에 글이 보임', (await ev('return document.querySelector(".src").value')).includes('한가온'));
    await click('이 문장 빼기'); await sleep(300); ok('민감 문장 빼기', !(await out()).includes('공황') && (await out()).includes('교육생01: [민감한 내용 뺌]\n컨설턴트01: 목요일'), await out());
    await click('실행 취소'); await sleep(300); ok('실행 취소', (await out()).includes('공황')); await click('이 문장 빼기'); await sleep(300);
    // 색칠된 글자 누르기
    await ev('const m=[...document.querySelectorAll("#out mark")].find(x=>x.textContent==="인물01");m.click()'); await sleep(150); ok('이름표 창', /서도담/.test(await txt('#pop')) && /부르는 말/.test(await txt('#pop')), await txt('#pop')); await shot(SH + '/4_pop.png');
    await ev('const s=document.querySelector("#pop select");s.value="student";s.dispatchEvent(new Event("change"))'); await sleep(350); ok('부르는 말 바꾸기', /교육생02이랑 같이|교육생02랑 같이/.test(await out()), await out());
    // 드래그해서 가리기
    const box = await ev('const w=document.createTreeWalker(document.querySelector(".out"),NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode())){const i=n.data.indexOf("컴퓨터공학과");if(i>=0){const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+6);const c=r.getBoundingClientRect();return [c.left+1,c.top+c.height/2,c.right-1,c.top+c.height/2]}}');
    await b.mouse(...box); await sleep(250); ok('드래그 도구', /‘컴퓨터공학과’ 가리기/.test(await txt('#pop') || ''), await txt('#pop')); await shot(SH + '/5_sel.png'); await click('그 밖'); await sleep(350); ok('드래그해서 가리기', (await out()).includes('[비공개1]') && !(await out()).includes('컴퓨터공학과'));
    await ev('const s=document.querySelector("#send select");s.value="log";s.dispatchEvent(new Event("change"))'); await sleep(100); await click('요청문 보기'); await sleep(150); await shot(SH + '/6_send.png'); await click('복사하기'); await sleep(300);
    const c = await clip(); ok('복사한 글: 요청문+안내+본문', /상담신청내용: 자기소개서 코칭/.test(c) && /개인정보를 가린 표시/.test(c) && /교육생01: 안녕하세요/.test(c), c); ok('복사한 글에 실명 없음', !/한가온|가온|오하늬|하늬|서도담|도담|010-1234|gaon|공황|부경대/.test(c), c); ok('대응표 표시', /대응표 3명 · 임시/.test(await txt('#vaultBtn')), await txt('#vaultBtn'));
    await click('되돌리기'); await sleep(150); const ans = '1) 상담신청내용: 삼성SDS_면접코칭\n2) 현황: 교육생01은 [학교1] [비공개1]를 졸업, 교육생02와 결제 프로젝트를 진행함\n3) 상담진행내용: 컨설턴트01가 역할 구분을 안내함\n4) 기타: 연락처 [전화1], 교육생09 확인 필요';
    await ev(`const t=document.querySelector("#ans");t.value=${JSON.stringify(ans)};t.dispatchEvent(new Event("input"))`); await sleep(150); const back = await ev('return document.querySelector(".res").textContent');
    ok('되돌리기', back.includes('한가온은 부경대 컴퓨터공학과를 졸업') && back.includes('서도담과 결제 프로젝트를 진행함') && back.includes('오하늬가 역할') && back.includes('010-1234-5678'), back); ok('모르는 표시 알림', /교육생09/.test(await txt('#bout .note'))); await shot(SH + '/7_back.png');
    await ev('const c=document.querySelector("#p-back input[type=checkbox]");c.click()'); await sleep(100); ok('성 빼고 이름만', (await ev('return document.querySelector(".res").textContent')).includes('가온은 부경대'));
    /* 2. 파일들 */
    await click('가리기'); await click('비우기'); await sleep(150); await b.files(['한가온_이력서.docx', '이력서_한가온.pdf', '포트폴리오.pptx', '상담일지_가상.xlsx'].map((f) => path.join(SM, f))); await sleep(2500);
    await ev('[...document.querySelectorAll("#chips .chip button:first-child")].find(b=>/xlsx/.test(b.title)).click()'); await sleep(700);
    ok('파일 4개', (await ev('return document.querySelectorAll("#chips .chip").length')) === 4, await txt('#chips')); ok('엑셀 숨은 정보 알림', /메모 1개/.test(await txt('#src .note') || ''), await txt('#src .note')); await shot(SH + '/8_xlsx.png');
    ok('숨은 행 빼고 보기', /3행/.test(await txt('#stat')), await txt('#stat')); await ev('const s=[...document.querySelectorAll("#src select")].find(x=>x.getAttribute("aria-label")==="행 범위");s.value="a";s.dispatchEvent(new Event("change"))'); await sleep(400); ok('숨은 행까지', /4행/.test(await txt('#stat')), await txt('#stat'));
    await ev('const s=document.querySelector("#src input[list]");s.value="서도담";s.dispatchEvent(new Event("input"))'); await sleep(700); ok('한 사람만', /1행/.test(await txt('#stat')), await txt('#stat')); await ev('const s=document.querySelector("#src input[list]");s.value="";s.dispatchEvent(new Event("input"))'); await sleep(700);
    await click('엑셀로 저장'); const x = await waitDl(/\.xlsx$/); ok('엑셀 저장', !!x, fs.existsSync(DL) && fs.readdirSync(DL)); if (x) { const z = fflate.unzipSync(new Uint8Array(fs.readFileSync(x))), all = Object.values(z).map((u) => Buffer.from(u).toString('utf8')).join('\n'); ok('저장한 엑셀에 실명 없음', !/한가온|서도담|오하늬|하늬|홍길동|문다온|1512399|01012345678/.test(all) && /교육생0\d/.test(all)); console.log('    파일 이름:', path.basename(x)); }
    const names = await ev('return [...document.querySelectorAll("#chips .chip button:first-child")].map(b=>b.title)');
    for (let i = 0; i < 3; i++) { await ev(`document.querySelectorAll("#chips .chip")[${i}].querySelector("button").click()`); await sleep(700); const t = await out(); ok('문서 가리기: ' + names[i], t.length > 40 && !/한가온|서도담|오하늬|Gaon|gaon|1234-5678|센텀중앙로|부경대/.test(t), t); if (i === 1) await shot(SH + '/9_pdf.png'); }
    await click('모두 저장(zip)'); const zf = await waitDl(/\.zip$/); ok('묶음 저장', !!zf); if (zf) { const z = fflate.unzipSync(new Uint8Array(fs.readFileSync(zf))); console.log('    묶음:', Object.keys(z).join(' | ')); ok('묶음 파일 이름에 실명 없음', !/한가온/.test(Object.keys(z).join()) && Object.keys(z).length === 4); }
    /* 3. AI가 만든 파일 되돌리기 */
    const vis = await ev('return 1'); await click('되돌리기'); await click('파일 되돌리기'); fs.copyFileSync(x, path.join(SM, 'ai_result.xlsx')); await b.files([path.join(SM, 'ai_result.xlsx')]); const bx = await waitDl(/실명\.xlsx$/); ok('엑셀 되돌리기', !!bx, await txt('#toast')); if (bx) { const r = await F.readFile('a.xlsx', new Uint8Array(fs.readFileSync(bx))); ok('되돌린 엑셀 실명', r.tables[0].rows.some((q) => q.includes('서도담')), JSON.stringify(r.tables[0].rows[1])); }
    /* 4. 명단·설정, 암호 저장, 다시 열기 */
    await click('명단·설정'); await sleep(200); await shot(SH + '/10_prefs.png'); await click('암호로 이 PC에 저장'); await sleep(150); await ev('const p=[...document.querySelectorAll("#dlg input")];p[0].value="test1234!";p[1].value="test1234!"'); await shot(SH + '/11_pw.png'); await click('저장', '#dlg'); await sleep(2600); ok('암호 저장', /저장됨/.test(await txt('#vaultBtn')), await txt('#vaultBtn'));
    const raw = await ev('return JSON.stringify({...localStorage})'); ok('저장소에 평문 실명 없음(내 이름 제외)', !/한가온|서도담|홍길동|010-?1234|15123/.test(raw) && /ansim\.vault/.test(raw), raw.slice(0, 300));
    await b.send('Page.reload'); await sleep(1200); ok('다시 열면 잠김', /잠김/.test(await txt('#vaultBtn')), await txt('#vaultBtn')); await shot(SH + '/12_locked.png'); await click('대응표 열기'); await sleep(150); await ev('document.querySelector("#dlg input").value="틀린암호"'); await click('열기', '#dlg'); await sleep(1500); ok('틀린 암호', /맞지 않아요/.test(await txt('#dlg'))); await ev('document.querySelector("#dlg input").value="test1234!"'); await click('열기', '#dlg'); await sleep(1500); ok('대응표 열기', /저장됨/.test(await txt('#vaultBtn')), await txt('#vaultBtn'));
    await click('되돌리기'); await ev('const t=document.querySelector("#ans");t.value="교육생01은 준비 완료";t.dispatchEvent(new Event("input"))'); await sleep(100); ok('다시 연 뒤 되돌리기', (await ev('return document.querySelector(".res").textContent')) === '한가온은 준비 완료', await txt('.res'));
    /* 5. 명단 불러오기 */
    await click('명단·설정'); await click('명단 파일 열기'); const csv = path.join(SM, '명단.csv'); fs.writeFileSync(csv, '\ufeff이름,학번,핸드폰\n남궁솔,1512777,010-7777-8888\n표지원,1512778,010-7777-9999\n'); await b.files([csv]); await sleep(800); ok('명단 올리기', /새로 2명/.test(await txt('#toast')), await txt('#toast')); await click('가리기'); await ev('const t=document.querySelector("#first");t.value="지원님이 지원동기를 고쳤고 솔이는 결석. 학번 1512778";t.dispatchEvent(new Event("input"))'); await sleep(500); ok('명단으로 찾기 ', /지원동기를 고쳤고/.test(await out()) && !/지원님|1512778/.test(await out()), await out());
    /* 6. 남은 개인정보 경고 */
    await click('비우기'); await click('상담일지 엑셀'); await sleep(500); await ev('const s=[...document.querySelectorAll("#src .cols select")].find(x=>x.getAttribute("aria-label")==="핸드폰 처리 방법");s.value="keep";s.dispatchEvent(new Event("change"))'); await sleep(500); ok('그대로 둔 전화 경고', /아직 남아 있는 개인정보 4건/.test(await txt('#rev')), await txt('#rev')); await click('표 복사'); await sleep(200); ok('복사 전 막아 묻기', /아직 개인정보가 남아 있어요/.test(await txt('#dlg'))); await shot(SH + '/13_gate.png'); await click('모두 가리기', '#dlg'); await sleep(900); const c2 = await clip(); ok('모두 가리고 복사', /\| 상담일 \|/.test(c2) && !/010-\d{4}/.test(c2) && !/한가온|서도담/.test(c2), c2.slice(0, 600));
  } catch (e) { fail++; console.log('시험 중단:', e.stack); await shot(SH + '/err.png').catch(() => {}); }
  console.log('콘솔 기록:', b.logs, '| 외부 요청:', b.nets.filter((u) => !/^(?:file|data|blob):/.test(u))); console.log(`화면 시험 통과 ${pass} / 실패 ${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})();

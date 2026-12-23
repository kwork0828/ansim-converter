/* 교육생 안심변환기 화면. 모든 처리는 이 페이지 안에서만 하고 바깥으로 보내지 않는다. */
(function () {
  'use strict';
  const E = window.SafeEngine, F = window.SafeFiles, T = E.TYPES, ROLE = E.ROLE_LABEL;
  const $ = (s, r) => (r || document).querySelector(s);

  /* ───────── 작은 도구 ───────── */
  const IC = {
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    save: '<path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14"/>', open: '<path d="M4 19V6a1 1 0 0 1 1-1h5l2 2.5h7a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>', ok: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', warn: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5m0 2.6v.1"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5m0-8.3v.1"/>', plus: '<path d="M12 5v14M5 12h14"/>', undo: '<path d="M9 7 4.5 11.5 9 16"/><path d="M5 11.5h9a5 5 0 0 1 0 10h-2"/>',
  };
  function ic(name, size) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size || 17, height: size || 17, class: 'ic', 'aria-hidden': 'true' })) s.setAttribute(k, v);
    s.innerHTML = IC[name]; return s;
  }
  function el(tag, a, ...kids) {
    const n = document.createElement(tag);
    for (const k in a || {}) {
      const v = a[k]; if (v == null || v === false) continue;
      if (k === 'value') continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (typeof v !== 'string' && k in n) n[k] = v; else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) n.append(c.nodeType ? c : String(c));
    if (a && a.value != null) { if (tag === 'option') n.setAttribute('value', a.value); else n.value = a.value; }
    return n;
  }
  const btn = (label, on, cls, icon, extra) => el('button', { type: 'button', class: 'btn ' + (cls || ''), onclick: on, ...extra }, icon && ic(icon), label);
  const sel = (opts, val, on, extra) => { const s = el('select', { onchange: (e) => on(e.target.value), ...extra }, opts.map(([v, t]) => el('option', { value: v, text: t }))); s.value = val; return s; };
  const note = (kind, icon, ...kids) => el('div', { class: 'note ' + kind }, ic(icon, 18), el('div', {}, kids));
  const num = (n) => Number(n || 0).toLocaleString('ko-KR');
  const short = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);
  const tick = () => new Promise((r) => setTimeout(r));
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const joinT = (segs) => segs.map((x) => x.t).join('');

  /* ───────── 상태 ───────── */
  const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* 무시 */ } } };
  const PREF = 'ansim.pref', VAULT = 'ansim.vault';
  const NOTE = '※ 교육생01, 컨설턴트01, [전화1]처럼 적힌 부분은 개인정보를 가린 표시입니다. 실제 값을 추측하지 말고, 답변에도 이 표시를 똑같이 써 주세요.';
  const PURPOSE = {
    none: ['요청문 없이 글만', ''],
    log: ['상담일지로 정리', '아래 상담 대화를 상담일지로 정리해 주세요.\n- 네 항목을 번호 그대로, 빈 줄 없이 한 줄씩 씁니다.\n1) 상담신청내용: 자기소개서 코칭 / 자소서컨설팅 / 면접코칭 / 팔로업상담 / 중기상담 / 진로관련 상담 중 하나만 씁니다. 기업 한 곳에 관한 상담이면 ‘기업명_면접코칭’처럼 씁니다.\n2) 현황:\n3) 상담진행내용:\n4) 기타:\n- 대화에 있는 사실만 간결한 과거형 업무 문체로 쓰고, 확실하지 않은 것은 ‘확인 필요’로 적습니다.'],
    essay: ['자소서 첨삭', '아래 자기소개서를 첨삭해 주세요.\n1) 문항이 묻는 것에 답하고 있는지\n2) 근거(역할·수치·결과)가 약한 문장과 이유\n3) 고친 문장: 원문 → 수정안\n4) 면접에서 되물을 만한 부분\n- 없는 경험이나 수치를 지어내지 말고, 본인 확인이 필요한 곳은 ‘확인 필요’로 표시합니다.'],
    interview: ['면접 코칭 노트', '아래 자료를 바탕으로 면접 코칭 노트를 만들어 주세요.\n1) 총평과 면접관이 확인하려는 점\n2) 예상 질문 6개와 질문마다 꼬리 질문 2~3개\n3) 답변 구조와 수정 예시: 결론부터, 일반 답변 약 30초, 자기소개 40~50초, 지원동기 약 40초\n4) 조심할 점과 본인에게 확인할 점\n- 지원동기에는 그 회사만의 근거를 2개 이상 넣습니다.\n- 경험·수치·역할을 지어내지 않습니다.'],
    reply: ['카톡 답장 초안', '아래 내용을 바탕으로 교육생에게 보낼 카톡 답장을 써 주세요.\n- ‘교육생01님’처럼 가명 표시로 부르며 시작합니다. 친근한 해요체로 짧게 쓰고, ‘~’나 ‘ㅎㅎ’는 한두 번만 섞습니다. 표와 굵은 글씨는 쓰지 않습니다.\n- 바로 할 일은 하이픈(-)으로 3개 이내로 정리합니다.\n- 자료에 없는 내용은 쓰지 않습니다.'],
    report: ['상담 기록 요약', '아래 상담 기록을 요약해 주세요.\n1) 상담 건수와 상담 유형별 건수\n2) 많이 나온 고민과 요청\n3) 후속 연락이 필요한 교육생과 이유\n4) 월보고에 쓸 요약 5줄\n- 기록에 있는 내용만 쓰고, 세어 본 숫자는 계산 근거를 함께 적습니다.'],
    my: ['직접 쓴 요청문', ''],
  };
  const pref = Object.assign({ my: [], opts: {}, purpose: 'none', purposeT: 'none', prompts: {} }, ls.get(PREF) || {});
  const savePref = () => ls.set(PREF, pref);
  const S = { tab: 'mask', V: null, W: null, items: [], cur: 0, res: null, sheet: 0, marks: [], showPrompt: false, given: false, answer: '', store: { key: null, salt: null, locked: !!ls.get(VAULT) }, q: '' };

  const cloneVault = (v) => { const o = {}; for (const k in v) if (k[0] !== '_') o[k] = v[k] && typeof v[k] === 'object' ? JSON.parse(JSON.stringify(v[k])) : v[k]; return o; };
  function applyPref(V) { V.opts = Object.assign({}, E.DEFAULT_OPTS, V.opts, pref.opts); V.my = pref.my.slice(); for (const n of V.my) { const p = E.addPerson(V, { name: n, role: 'staff' }); if (p.role !== 'staff') E.setRole(V, p, 'staff'); } return V; }
  const freshVault = () => applyPref(E.createVault());
  S.V = freshVault();
  const hasCodes = (V) => V.people.some((p) => p.no) || Object.values(V.ents).some((l) => l.length);
  const cur = () => S.items[S.cur] || null;

  // 불러온 표의 이름을 모두 익힌 상태를 만들어 두고, 변환할 때마다 복사해서 쓴다
  let base = null;
  function workVault() {
    if (!base) { base = cloneVault(S.V); for (const it of S.items) if (it.kind === 'table') for (const t of it.tables) E.learnFromTable(base, t.header, t.rows, t.types); }
    return cloneVault(base);
  }
  function setVault(V) { S.V = V; base = null; }
  function commit() { if (!S.W || !S.res) return; if (S.V !== S.W) setVault(S.W); persist(); drawVault(); }

  /* ───────── 변환 ───────── */
  const newAcc = () => ({ n: {}, likely: new Map(), maybe: new Map(), amb: new Map(), people: new Map(), sens: [] });
  function around(segs, i) {
    let a = '', b = ''; for (let k = i - 1; k >= 0 && a.length < 18; k--) a = segs[k].t + a; for (let k = i + 1; k < segs.length && b.length < 22; k++) b += segs[k].t;
    return [a.split('\n').pop().slice(-18), b.split('\n')[0].slice(0, 22)];
  }
  function collect(segs, acc) {
    segs.forEach((s, i) => {
      if (!s.type || s.type === 'cut') return;
      if (!s.maybe) { acc.n[s.type] = (acc.n[s.type] || 0) + 1; if (s.person) acc.people.set(s.person, (acc.people.get(s.person) || 0) + 1); }
      const g = s.maybe ? acc.maybe : s.level === 'likely' ? acc.likely : null;
      if (g) { let x = g.get(s.orig); if (!x) g.set(s.orig, (x = { v: s.orig, type: s.type, tok: s.t, why: s.why, n: 0, ctx: around(segs, i) })); x.n++; }
      if (s.amb) { const x = acc.amb.get(s.orig); if (x) x.n++; else acc.amb.set(s.orig, { v: s.orig, tok: s.t, n: 1, id: s.person, ids: s.amb }); }
    });
  }
  const sig = (t) => t.replace(/(교육생|컨설턴트|인물|전화|이메일|링크|주소|학번|학교|회사|비공개)\d+/g, '$1#').replace(/\s+/g, ' ').trim();
  function cutSegs(segs, ranges) {
    const out = []; let p = 0, r = 0, done = -1;
    const put = (s, i, j) => { if (s.type) { if (i === 0 && j === s.t.length) out.push(s); } else if (j > i) out.push({ t: s.t.slice(i, j) }); };
    for (const s of segs) {
      const a = p, b = p + s.t.length; p = b; let x = a;
      while (x < b) {
        while (r < ranges.length && ranges[r].e <= x) r++;
        const q = ranges[r]; if (!q || q.s >= b) { put(s, x - a, b - a); break; }
        if (q.s > x) { put(s, x - a, q.s - a); x = q.s; }
        if (done !== r) { const last = out.length ? out[out.length - 1].t : ''; if (last && !/\s$/.test(last)) out.push({ t: ' ' }); out.push({ t: '[민감한 내용 뺌]', type: 'cut', orig: q.text, k: q.k }); done = r; }
        x = Math.min(b, q.e);
      }
    }
    return out;
  }
  function sensPass(m, it, acc) {
    if (m.text.length < 6) return m; const cuts = [];
    for (const q of E.sensitive(m.text)) {
      const head = m.text.slice(q.s, q.e).match(/^\s*(?:교육생|컨설턴트|인물)\d+: /), s = q.s + (head ? head[0].length : 0), e = m.text[q.e - 1] === '\n' ? q.e - 1 : q.e, text = m.text.slice(s, e).trim(), k = sig(text), off = it.cut.has(k);
      if (!acc.sens.some((x) => x.k === k)) acc.sens.push({ k, text, words: [...new Set(q.words)], off });
      if (off) cuts.push({ s, e, text, k });
    }
    if (!cuts.length) return m; const segs = cutSegs(m.segs, cuts); return { ...m, segs, text: joinT(segs) };
  }
  function convText(it, W) {
    const acc = newAcc(); let m = E.convertText(it.text, W, { from: it.from, to: it.to }); m = sensPass(m, it, acc); collect(m.segs, acc);
    return { kind: 'text', segs: m.segs, text: m.text, kakao: m.kakao, acc, leaks: E.leakCheck(m.text, W) };
  }
  function pickRows(t) {
    let ix = t.rows.map((_, i) => i); if (!t.all) ix = ix.filter((i) => !t.hidden.has(i));
    if (t.who && t.cName >= 0) ix = ix.filter((i) => (t.rows[i][t.cName] || '').includes(t.who));
    const d = (i) => (t.rows[i][t.cDate] || '').slice(0, 10);
    if (t.cDate >= 0) { if (t.from) ix = ix.filter((i) => d(i) >= t.from); if (t.to) ix = ix.filter((i) => d(i) && d(i) <= t.to); }
    if (t.last && ix.length > t.last) { if (t.cDate >= 0) { const k = new Set(ix.slice().sort((a, b) => d(b).localeCompare(d(a)) || b - a).slice(0, t.last)); ix = ix.filter((i) => k.has(i)); } else ix = ix.slice(-t.last); }
    return ix;
  }
  const sliceSegs = (segs, a, b) => { const out = []; let p = 0; for (const s of segs) { const x = p, y = p + s.t.length; p = y; if (y <= a || x >= b) continue; if (s.type) { if (x >= a && y <= b) out.push(s); } else out.push({ t: s.t.slice(Math.max(0, a - x), Math.min(y, b) - x) }); } return out; };
  // 상담내용의 '1) 상담신청내용: … 2) 현황: …' 양식을 알아본다
  function findForm(t) {
    let best = null;
    t.header.forEach((_, c) => {
      const v = t.rows.map((r) => r[c]).filter((x) => x && x.length > 12); if (!v.length || (best && best.n >= v.length)) return;
      const hit = v.filter((x) => /(?:^|\n)\s*1\s?[).]/.test(x) && /\n\s*2\s?[).]/.test(x)); if (hit.length < 2 || hit.length / v.length < 0.4) return;
      const cnt = {}; for (const x of hit) for (const q of x.matchAll(/(?:^|\n)\s*([1-9])\s?[).]\s*([가-힣][가-힣 ·/]{1,11}?)\s*[:：]/g)) { const m = cnt[q[1]] || (cnt[q[1]] = {}); m[q[2]] = (m[q[2]] || 0) + 1; }
      const labels = []; for (let i = 1; cnt[i]; i++) { const e = Object.entries(cnt[i]).sort((a, b) => b[1] - a[1])[0]; if (e[1] < 2) break; labels.push(e[0]); } if (labels.length >= 2) best = { c, labels, n: hit.length };
    });
    return best;
  }
  function splitForm(m, n) {
    const marks = []; let want = 1; for (const q of m.text.matchAll(/(^|\n)[ \t]*([1-9])\s?[).][ \t]*(?:[가-힣][가-힣 ·/]{1,11}?\s*[:：][ \t]*)?/g)) if (+q[2] === want && want <= n) { marks.push([q.index, q.index + q[0].length]); want++; }
    const part = (a, b) => { const x = m.text.slice(a, b), l = x.length - x.trimStart().length, segs = sliceSegs(m.segs, a + l, a + x.trimEnd().length); return { segs, text: joinT(segs) }; }; const none = { segs: [], text: '' };
    if (!marks.length) return [m, ...Array(n - 1).fill(none)]; const out = []; for (let i = 0; i < n; i++) out.push(i < marks.length ? part(marks[i][1], i + 1 < marks.length ? marks[i + 1][0] : m.text.length) : none);
    const pre = m.text.slice(0, marks[0][0]).trim(); if (pre) out[0] = { segs: [...sliceSegs(m.segs, 0, marks[0][0]), { t: ' ' }, ...out[0].segs], text: pre + ' ' + out[0].text }; return out;
  }
  let seq = 0;
  async function convTable(it, W, my) {
    const acc = newAcc(), sheets = [], plan = it.tables.filter((t) => t.use).map((t) => ({ t, ix: pickRows(t) })), all = plan.reduce((a, p) => a + p.ix.length, 0); let n = 0;
    for (const { t, ix } of plan) {
      const cols = t.how.map((h, i) => (h === 'drop' ? -1 : i)).filter((i) => i >= 0);
      const sf = t.split && t.form && cols.includes(t.form.c) ? t.form : null, sh = { name: E.mask(t.name, W).text, header: cols.flatMap((c) => (sf && c === sf.c ? sf.labels : [E.mask(t.header[c], W).text])), rows: [], prev: [] };
      for (const r of ix) {
        if (++n % 100 === 0) { progress(n / all); await tick(); if (my !== seq) return null; }
        const row = t.rows[r], owner = E.ownerOf(W, row, t.types); let any = false;
        const ms = cols.flatMap((c) => {
          const v = row[c] || '', h = t.how[c], z = sf && c === sf.c; if (!v) return z ? sf.labels.map(() => ({ segs: [], text: '' })) : { segs: [], text: '' };
          let m = h === 'keep' ? { segs: [{ t: v }], text: v } : h === 'text' ? E.mask(v, W, { owner, cell: E.cellKind(t.header[c], t.cols[c].named) }) : E.maskCell(v, h, W, { owner, force: 1 });
          m = sensPass(m, it, acc); collect(m.segs, acc); if (m.text.trim()) any = true; return z ? splitForm(m, sf.labels.length) : m;
        });
        if (!any) continue; sh.rows.push(ms.map((m) => m.text)); if (sh.prev.length < 30) sh.prev.push(ms.map((m) => m.segs));
      }
      sheets.push(sh);
    }
    const text = sheets.map((s) => [s.name, s.header.join('\t'), ...s.rows.map((r) => r.join('\t'))].join('\n')).join('\n\n');
    return { kind: 'table', sheets, acc, text, leaks: E.leakCheck(text, W) };
  }
  let timer = 0;
  const runSoon = (ms) => { clearTimeout(timer); timer = setTimeout(run, ms == null ? 180 : ms); };
  async function run() {
    clearTimeout(timer); const my = ++seq, it = cur(); if (!it) return null;
    const big = it.kind === 'table' || it.text.length > 60000; if (big) { progress(0.04); await tick(); await tick(); if (my !== seq) return null; }
    try {
      const W = workVault(), go = () => (it.kind === 'text' ? convText(it, W) : convTable(it, W, my)); let r = await go();
      if (r && my === seq && r.leaks.some((x) => x.type === 'person')) r = await go(); // 뒤쪽에서 알게 된 이름을 앞쪽에도 적용
      if (!r || my !== seq) return null; S.W = W; S.res = r; progress(null); drawResult(); return r;
    } catch (e) { progress(null); console.error(e); toast('변환하다가 문제가 생겼어요: ' + e.message); return null; }
  }
  function progress(v) { const b = $('#busy'); if (!b) return; b.hidden = v == null; if (v != null) b.style.setProperty('--p', Math.round(4 + v * 96) + '%'); }

  // 내 결정(되돌릴 수 있게 직전 상태를 기억)
  function act(fn, msg) {
    const before = cloneVault(S.V), it = cur(), bc = it && new Set(it.cut); fn(); base = null; closePop(); run(); persist(); if (S.tab === 'prefs') drawPrefs();
    if (msg) toast(msg, () => { S.V = before; if (it) it.cut = bc; base = null; run(); persist(); if (S.tab === 'prefs') drawPrefs(); });
  }
  const decide = (v, how) => act(() => { S.V.decide[v] = how; if (how === 'keep') S.V.hide = S.V.hide.filter((x) => x.w !== v); }, how === 'keep' ? `‘${short(v, 14)}’은(는) 그대로 둘게요.` : `‘${short(v, 14)}’을(를) 가렸어요.`);
  function hideWord(w, type) {
    act(() => {
      delete S.V.decide[w]; S.V.keep = S.V.keep.filter((x) => x !== w);
      if (type === 'person') { E.addPerson(S.V, { name: w, role: 'student' }); if (E.mask(w, cloneVault(S.V)).text !== w) return; }
      if (!S.V.hide.some((x) => x.w === w)) S.V.hide.push({ w, type: T[type] && T[type].token ? type : 'custom' });
    }, `‘${short(w, 14)}’을(를) 가렸어요.`);
  }

  /* ───────── 파일 넣기 ───────── */
  let uid = 0;
  const textItem = (text, name, extra) => ({ id: ++uid, kind: 'text', name: name || '붙여넣은 글', text, report: [], cut: new Set(), ...extra });
  function tableItem(name, r) {
    const act0 = r.tables.findIndex((t) => t.active && t.rows.length && !t.hiddenSheet), first = act0 >= 0 ? act0 : Math.max(0, r.tables.findIndex((t) => t.rows.length && !t.hiddenSheet));
    r.tables.forEach((t, i) => {
      t.use = i === first; t.all = false; t.who = ''; t.from = ''; t.to = ''; t.last = 0; t.cName = t.types.indexOf('name');
      t.cDate = t.header.findIndex((_, c) => { const v = t.rows.map((x) => x[c]).filter(Boolean).slice(0, 80); return v.length > 1 && v.filter((x) => /^\d{4}-\d\d-\d\d/.test(x)).length / v.length > 0.7 && t.types[c] !== 'birth'; });
      t.how = t.types.map((ty, c) => (!t.cols[c].filled || t.cols[c].hidden || E.COL_DROP.has(ty) ? 'drop' : ['company', 'cohort', 'age'].includes(ty) && !S.V.opts[ty] ? 'text' : ty));
      if (t.rows.length && t.hidden.size >= t.rows.length) t.all = true; t.form = findForm(t); t.split = false;
    });
    return { id: ++uid, kind: 'table', name, tables: r.tables, report: r.report || [], file: true, cut: new Set() };
  }
  // 엑셀에서 두 행 이상 복사한 것이면 표로 본다
  function asTable(text) {
    if (!/\t/.test(text) || !/\n/.test(text.trim()) || E.parseKakao(text)) return null; const rows = F.parseCsv(text.replace(/\r\n?/g, '\n'), '\t'), w = Math.max(0, ...rows.map((r) => r.length));
    if (rows.length < 2 || w < 2 || rows.filter((r) => r.length === w).length / rows.length < 0.8) return null; const t = F.toTable({ name: '붙여넣은 표', rows, hiddenRows: new Set(), hiddenCols: new Set(), active: true, hidden: false, formulas: 0 }); return t.rows.length ? { ...tableItem('붙여넣은 표', { tables: [t], report: [] }), file: false, raw: text } : null;
  }
  function putText(v, i) { const t = asTable(v), it = t || textItem(v); S.items[i] = it; S.cur = i; S.res = null; S.sheet = 0; base = null; drawMask(); if (t) { run(); toast(`${num(t.tables[0].rows.length)}행짜리 표로 읽었어요. 왼쪽에서 열을 고를 수 있어요.`); } else { const s = $('.src'); s.focus(); s.setSelectionRange(v.length, v.length); s.scrollTop = 0; runSoon(0); } }
  async function readFiles(files) {
    const got = [], bad = [];
    for (const f of files) {
      try { if (f.size > 120e6) throw new F.FileError('파일이 너무 커요(120MB까지).'); const r = await F.readFile(f.name, new Uint8Array(await f.arrayBuffer())); if (r.kind === 'text' && !r.text.trim()) throw new F.FileError(r.report.some((x) => x.k === 'scan') ? '글자가 없는 스캔 문서예요. 글자로 복사해서 붙여넣어 주세요.' : '읽을 글자가 없어요.'); got.push({ f, r }); }
      catch (e) { if (!(e instanceof F.FileError)) console.error(e); bad.push({ name: f.name, why: e instanceof F.FileError ? e.message : '파일을 읽지 못했어요. 다른 형식으로 저장해서 넣어 주세요.' }); }
    }
    return { got, bad };
  }
  async function addFiles(files) {
    if (!files.length) return; toast('파일을 읽는 중이에요…', null, 60000); await tick(); const { got, bad } = await readFiles(files); hideToast();
    for (const { f, r } of got) S.items.push(r.kind === 'table' ? tableItem(f.name, r) : textItem(r.text, f.name, { report: r.report || [], file: true }));
    if (got.length) { S.items = S.items.filter((x) => x.file || x.text.trim()); S.cur = S.items.length - got.length; S.res = null; S.sheet = 0; base = null; drawMask(); run(); }
    if (bad.length) await ask({ title: bad.length === 1 ? '이 파일은 열지 못했어요' : `${bad.length}개 파일을 열지 못했어요`, body: [el('ul', { class: 'list' }, bad.map((b) => el('li', {}, el('b', { text: b.name }), el('br'), b.why)))], acts: [['확인', 'ok', 'pri']] });
  }
  let pickMode = 'add';
  const DOCS = '.xlsx,.xlsm,.xls,.csv,.tsv,.docx,.pptx,.pdf,.hwpx,.hwp,.txt,.md,.html,.htm';
  function pickFile(mode, accept) { pickMode = mode; const f = $('#file'); f.accept = accept || DOCS; f.multiple = mode !== 'vault'; f.value = ''; f.click(); }
  const takeFiles = (files, mode) => ({ add: addFiles, back: restoreFiles, roster: rosterFiles, vault: (l) => importVault(l[0]) })[mode](files);

  /* ───────── 가리기 화면 ───────── */
  function drawMask() { const p = $('#p-mask'); p.replaceChildren(cur() ? workView() : startView()); if (cur()) { drawSource(); drawResult(); } }
  function startView() {
    const ta = el('textarea', { id: 'first', 'aria-label': '가릴 글', placeholder: '카톡 대화, 상담 메모, 자소서, 엑셀에서 복사한 표를 여기에 붙여넣으세요 (Ctrl+V)', oninput: (e) => { const v = e.target.value; if (v) { S.items = []; putText(v, 0); } } });
    const mine = el('input', { type: 'text', id: 'mine', autocomplete: 'off', placeholder: '예: 오하늬', value: pref.my.join(', '), onchange: (e) => { setMine(e.target.value); toast(pref.my.length ? `${pref.my.join(', ')} 이름은 ‘컨설턴트’로 바꿀게요.` : '내 이름을 지웠어요.'); } });
    return el('div', { class: 'start' },
      el('h1', { text: '교육생 정보를 가려서 AI에 넣을 글로 바꿉니다' }), el('p', { class: 'lead', text: '이름과 연락처는 교육생01, [전화1]로 바뀌고, AI 답변은 다시 실제 이름으로 되돌릴 수 있어요.' }),
      S.store.locked && el('div', { class: 'gap' }, note('', 'lock', '저장해 둔 대응표가 있어요. 열어 두면 전에 쓰던 가명을 이어서 씁니다. ', btn('대응표 열기', unlock, 'sm'))),
      el('div', { class: 'dropbox' }, ta, el('div', { class: 'bar' }, btn('파일 열기', () => pickFile('add'), 'pri', 'open'), el('span', { text: '엑셀 · 워드 · 한글 · PDF · PPT · 카톡 저장 파일. 여러 개를 끌어다 놓아도 돼요.' }))),
      el('div', { class: 'mine' }, el('label', { for: 'mine', text: '내 이름' }), mine, el('span', { text: '대화 속 내 이름이 ‘컨설턴트01’로 바뀌어요. 이 PC에만 기억해요.' })),
      el('div', { class: 'try' }, '처음이면 가상 인물 자료로 연습해 보세요', btn('카톡 상담', () => sample('kakao'), 'sm'), btn('상담일지 엑셀', () => sample('table'), 'sm'), btn('자소서', () => sample('essay'), 'sm')),
      el('p', { class: 'rule', text: '가명으로 바꾼 글도 대응표와 합치면 누구인지 알 수 있어 여전히 개인정보로 다룹니다. 외부 AI에 넣어도 되는지는 회사 규정을 먼저 확인하세요.' }));
  }
  function workView() {
    return el('div', { class: 'work' + (cur().kind === 'table' ? ' tbl' : '') },
      el('div', { class: 'pane l' }, el('header', {}, el('h2', { text: '원본' }), el('div', { class: 'grow' }), btn('글', () => { S.items.push(textItem('')); S.cur = S.items.length - 1; S.res = null; drawMask(); $('.src').focus(); }, 'txt sm', 'plus', { 'aria-label': '글 추가' }), btn('파일', () => pickFile('add'), 'txt sm', 'plus', { 'aria-label': '파일 추가' }), btn('비우기', () => { S.items = []; S.cur = 0; S.res = null; base = null; seq++; drawMask(); }, 'txt sm')), el('div', { class: 'chips', id: 'chips' }), el('div', { class: 'body', id: 'src' }), el('div', { class: 'kbar', id: 'kbar', hidden: true })),
      el('div', { class: 'pane m' }, el('header', {}, el('h2', { text: 'AI에 넣을 글' }), el('div', { class: 'stat grow', id: 'stat' })), el('div', { class: 'busy', id: 'busy', hidden: true }), el('div', { class: 'stabs', id: 'stabs', hidden: true }), el('div', { class: 'body', id: 'out' }), el('footer', { class: 'send', id: 'send' })),
      el('div', { class: 'pane r' }, el('header', {}, el('h2', { text: '확인할 것' })), el('div', { class: 'body' }, el('div', { class: 'rev', id: 'rev' }))));
  }
  function drawSource() {
    const it = cur(), chips = $('#chips'), src = $('#src'); if (!it) return;
    chips.hidden = S.items.length < 2 && !it.file && it.kind === 'text';
    chips.replaceChildren(...S.items.map((x, i) => el('span', { class: 'chip' + (i === S.cur ? ' on' : '') }, el('button', { type: 'button', title: x.name, text: x.name, onclick: () => { S.cur = i; S.res = null; S.sheet = 0; drawMask(); run(); } }), el('button', { type: 'button', class: 'ibtn', 'aria-label': x.name + ' 빼기', onclick: () => { S.items.splice(i, 1); if (S.cur >= i) S.cur = Math.max(0, S.cur - 1); S.res = null; base = null; seq++; drawMask(); if (cur()) run(); } }, ic('x', 14)))));
    const kids = []; if (it.report.length) kids.push(hiddenNote(it));
    if (it.kind === 'text') { if (kids.length) kids[0].classList.add('padb'); src.replaceChildren(...kids, el('textarea', { class: 'src', spellcheck: 'false', 'aria-label': '원본 글', value: it.text, oninput: (e) => { const was = it.text; it.text = e.target.value; if (!was.trim() && !it.file && asTable(it.text)) return putText(it.text, S.cur); runSoon(); } })); if (kids.length) $('.src').style.height = 'calc(100% - ' + (kids[0].offsetHeight + 4) + 'px)'; } else src.replaceChildren(...kids, tableSettings(it));
  }
  function hiddenNote(it) {
    const big = it.report.some((r) => r.big && r.k !== 'scan'), scan = it.report.filter((r) => r.k === 'image' || r.k === 'scan'), hid = it.report.filter((r) => r.k !== 'image' && r.k !== 'scan');
    const out = []; if (hid.length) out.push(big ? el('b', { text: '원본에 화면에 안 보이는 개인정보가 들어 있어요' }) : el('b', { text: '원본에 숨은 정보가 있어요' }), el('ul', {}, hid.map((r) => el('li', { text: r.t }))), big ? '새 파일에는 옮기지 않아요. 원본 파일은 AI나 메일에 그대로 올리지 마세요.' : '새 글에는 옮기지 않아요.');
    if (scan.length) out.push(el('ul', {}, scan.map((r) => el('li', { text: r.t }))));
    return el('div', { class: 'pad' }, note(big ? 'bad' : hid.length ? 'warn' : '', big || hid.length ? 'warn' : 'info', out));
  }
  const HOW = [['text', '글 속 정보만 가리기'], ['name', '교육생 → 가명'], ['staff', '컨설턴트 → 가명'], ['sid', '학번·번호 → 표시'], ['phone', '전화 → 표시'], ['email', '이메일 → 표시'], ['birth', '생년월일 → 연도만'], ['school', '학교 → 표시'], ['company', '회사 → 표시'], ['address', '주소 → 시·도만'], ['link', '링크 → 표시'], ['age', '나이 → 연령대'], ['cohort', '반 → 숨김'], ['drop', '빼기'], ['keep', '그대로 두기']];
  function tableSettings(it) {
    const redo = (keep) => { const top = $('#src').scrollTop; if (!keep) base = null; drawSource(); $('#src').scrollTop = top; run(); }, t = it.tables.filter((x) => x.use)[S.sheet] || it.tables.find((x) => x.use) || it.tables[0], box = el('div', { class: 'set' });
    if (it.raw) box.append(el('div', { class: 'gap flush' }, btn('표 말고 글로 보기', () => { S.items[S.cur] = textItem(it.raw); S.res = null; base = null; drawMask(); run(); }, 'sm txt')));
    if (it.tables.length > 1) box.append(el('h3', {}, '시트', el('small', { text: '체크한 것만 새 파일에 넣어요' })), ...it.tables.map((x) => el('label', { class: 'sheet' }, el('input', { type: 'checkbox', checked: x.use, onchange: (e) => { x.use = e.target.checked; if (!it.tables.some((y) => y.use)) x.use = true; const u = it.tables.filter((y) => y.use); S.sheet = x.use ? u.indexOf(x) : 0; redo(1); } }), x.name, el('span', { text: num(x.rows.length) + '행' + (x.hiddenSheet ? ' · 숨은 시트' : '') }))));
    box.append(el('h3', {}, '행', it.tables.length > 1 && el('small', { text: t.name })));
    const f = el('div', { class: 'filt' }), row = (l, ...c) => f.append(el('label', { text: l }), el('div', {}, c));
    if (t.hidden.size) row('범위', sel([['v', `보이는 행만 (${num(t.rows.length - t.hidden.size)}행)`], ['a', `숨은 행까지 (${num(t.rows.length)}행)`]], t.all ? 'a' : 'v', (v) => { t.all = v === 'a'; run(); }, { 'aria-label': '행 범위' }));
    if (t.cName >= 0) { const names = [...new Set(t.rows.map((r) => (r[t.cName] || '').trim()).filter(Boolean))].sort(); row('사람', el('input', { type: 'text', list: 'dl', placeholder: '전체 (이름을 넣으면 그 사람만)', value: t.who, 'aria-label': '사람', autocomplete: 'off', oninput: (e) => { t.who = e.target.value.trim(); runSoon(350); } }), el('datalist', { id: 'dl' }, names.map((n) => el('option', { value: n })))); }
    if (t.cDate >= 0) row('기간', el('input', { type: 'date', value: t.from, 'aria-label': '시작일', onchange: (e) => { t.from = e.target.value; run(); } }), '~', el('input', { type: 'date', value: t.to, 'aria-label': '끝일', onchange: (e) => { t.to = e.target.value; run(); } }));
    row('개수', sel([[0, '전체'], [10, '최근 10건'], [30, '최근 30건'], [100, '최근 100건']], t.last, (v) => { t.last = +v; run(); }, { 'aria-label': '개수' })); box.append(f);
    const shown = t.header.map((_, i) => i).filter((i) => t.cols[i].filled), empty = t.header.length - shown.length;
    box.append(el('h3', {}, '열', el('small', { text: '번호·연락처는 AI에 필요 없어 처음부터 뺐어요' })), el('ul', { class: 'cols' }, shown.map((i) => el('li', { class: t.how[i] === 'drop' ? 'off' : '' }, el('div', { title: t.header[i] }, t.header[i], t.cols[i].hidden && el('small', { text: '숨은 열' })), sel(HOW, HOW.some((h) => h[0] === t.how[i]) ? t.how[i] : 'drop', (v) => { t.how[i] = v; if (v !== 'drop') t.types[i] = v === 'keep' ? (t.types[i] === 'name' || t.types[i] === 'staff' ? 'text' : t.types[i]) : v; t.cName = t.types.indexOf('name'); redo(); }, { 'aria-label': t.header[i] + ' 처리 방법' })))));
    if (t.form && t.how[t.form.c] !== 'drop') box.append(el('label', { class: 'sheet split' }, el('input', { type: 'checkbox', checked: t.split, onchange: (e) => { t.split = e.target.checked; run(); } }), el('div', {}, `‘${t.header[t.form.c]}’의 1)~${t.form.labels.length}) 항목을 열로 나누기`, el('small', { text: t.form.labels.join(' · ') }))));
    if (empty) box.append(el('p', { class: 'more', text: `빈 열 ${empty}개는 뺐어요.` })); return box;
  }

  const colorOf = (s) => (s.type === 'cut' ? 'danger' : (T[s.type] || {}).color || 'custom');
  function paint(segs, budget) {
    const f = document.createDocumentFragment(); let n = 0;
    for (const s of segs) { if (budget && n > budget) return { f, cut: true }; n += s.t.length; if (!s.type) f.append(s.t); else f.append(el('mark', { class: s.maybe ? 'ask' : 'tk c-' + colorOf(s) + (s.level === 'likely' ? ' soft' : ''), 'data-k': String(S.marks.push(s) - 1), text: s.t })); }
    return { f, cut: false };
  }
  let budget = 60000;
  function drawResult() {
    const out = $('#out'); if (!out) return; const r = S.res, it = cur(); S.marks = []; closePop();
    if (!r) { out.replaceChildren(el('p', { class: 'empty', text: it && it.kind === 'text' && !it.text.trim() ? '왼쪽에 글을 붙여넣으면 여기에 가려진 글이 나와요.' : '변환하는 중이에요…' })); $('#stat').replaceChildren(); $('#send').hidden = true; $('#rev').replaceChildren(el('p', { class: 'empty', text: '글을 넣으면 살펴볼 것만 골라 보여 드려요.' })); $('#stabs').hidden = true; $('#kbar').hidden = true; return; }
    $('#stabs').hidden = r.kind !== 'table' || r.sheets.length < 2;
    if (r.kind === 'text') {
      const { f, cut: more } = paint(r.segs, budget); const top = out.scrollTop;
      out.replaceChildren(r.text.trim() ? el('div', { class: 'out' }, f) : el('p', { class: 'empty', text: it.text.trim() ? '고른 기간에 대화가 없어요.' : '왼쪽에 글을 붙여넣으면 여기에 가려진 글이 나와요.' }));
      if (more) out.append(el('div', { class: 'more' }, `글이 길어 앞부분만 보여 드려요(전체 ${num(r.text.length)}자). 복사와 저장에는 모두 들어가요. `, btn('더 보기', () => { budget *= 3; drawResult(); }, 'sm'))); out.scrollTop = top;
    } else {
      if (S.sheet >= r.sheets.length) S.sheet = 0; const sh = r.sheets[S.sheet];
      $('#stabs').replaceChildren(...r.sheets.map((s, i) => el('button', { type: 'button', 'aria-pressed': String(i === S.sheet), text: s.name, onclick: () => { S.sheet = i; drawResult(); drawSource(); } })));
      const tb = el('tbody', {}, sh.prev.map((row) => el('tr', {}, row.map((segs) => { const len = segs.reduce((a, s) => a + s.t.length, 0); return el('td', {}, el('div', { class: len > 40 ? 'long' : '' }, paint(segs).f)); }))));
      out.replaceChildren(sh.rows.length ? el('div', { class: 'gridwrap' }, el('table', { class: 'grid' }, el('thead', {}, el('tr', {}, sh.header.map((h) => el('th', { text: h })))), tb), sh.rows.length > sh.prev.length && el('p', { class: 'more', text: `앞 ${sh.prev.length}행만 미리 보여 드려요. 저장과 복사에는 ${num(sh.rows.length)}행이 모두 들어가요.` })) : el('p', { class: 'empty', text: '조건에 맞는 행이 없어요. 왼쪽에서 범위를 바꿔 보세요.' }));
    }
    const order = ['person', 'phone', 'email', 'link', 'address', 'sid', 'birth', 'school', 'company', 'cohort', 'age', 'custom', 'secret', 'rrn', 'account'], cnt = order.filter((k) => r.acc.n[k]);
    $('#stat').replaceChildren(...(r.kind === 'table' ? [el('span', {}, el('b', { text: num(r.sheets.reduce((a, s) => a + s.rows.length, 0)) + '행' }))] : []), ...(cnt.length ? cnt.map((k) => { const i = el('i'); i.className = 'c-' + T[k].color; return el('span', {}, i, T[k].label + ' ', el('b', { text: num(r.acc.n[k]) })); }) : [el('span', { text: '가릴 개인정보를 찾지 못했어요' })]));
    drawKakao(); drawReview(); drawSend();
  }
  function drawKakao() {
    const b = $('#kbar'), k = S.res && S.res.kakao, it = cur(); b.hidden = !k; if (!k) return;
    const D = k.days, kids = [el('span', { class: 'full', text: `카톡 ${num(k.used)}건` + (k.dropped ? ` · 사진·이모티콘 ${num(k.dropped)}건 뺌` : '') })];
    if (D.length > 1) { const o = D.map((d) => [d, d.slice(2).replace(/-/g, '.')]); kids.push('기간', sel([['', '처음부터'], ...o], it.from || '', (v) => { it.from = v; run(); }, { 'aria-label': '대화 시작일' }), '~', sel([['', '끝까지'], ...o], it.to || '', (v) => { it.to = v; run(); }, { 'aria-label': '대화 끝일' })); }
    b.replaceChildren(...kids);
  }

  /* 확인할 것 */
  function drawReview() {
    const r = S.res, a = r.acc, box = $('#rev'), out = []; const ctx = (x) => el('small', {}, '…' + x.ctx[0], el('em', { text: x.tok }), x.ctx[1] + '…'); const LIM = 12;
    const group = (title, n, hint, items, render, tail) => { if (!items.length) return; out.push(el('div', {}, el('h3', {}, title, el('span', { text: num(n) })), hint && el('p', { class: 'hint', text: hint }), el('ul', {}, items.slice(0, LIM).map(render)), items.length > LIM && el('p', { class: 'hint', text: `외 ${num(items.length - LIM)}건은 본문에서 노란 밑줄로 볼 수 있어요.` }), tail)); };
    const maybe = [...a.maybe.values()].sort((x, y) => y.n - x.n), likely = [...a.likely.values()].sort((x, y) => y.n - x.n), amb = [...[...a.amb.values()].reduce((m, x) => { const k = x.ids.join(), y = m.get(k); if (!y) m.set(k, { ...x }); else { y.n += x.n; if (x.v.length > y.v.length) Object.assign(y, { v: x.v, id: x.id }); } return m; }, new Map()).values()], off = a.sens.filter((s) => s.off);
    if (r.leaks.length) out.push(el('div', {}, note('bad', 'warn', el('b', { text: `아직 남아 있는 개인정보 ${r.leaks.length}건` }), el('ul', {}, r.leaks.slice(0, 8).map((x) => el('li', { text: `${T[x.type].label}: ${short(x.v, 30)}` }))), btn('모두 가리기', () => fixLeaks(), 'sm bad'))));
    else out.push(el('p', { class: 'okline' }, ic('ok', 19), '명단에 있는 이름과 전화·메일은 남지 않았어요'));
    group('이름인지 정해 주세요', maybe.length, '확실하지 않아 가리지 않고 그대로 뒀어요.', maybe, (x) => el('li', {}, el('div', { class: 'q' }, el('em', { text: short(x.v, 24) }), x.n > 1 && ` ${x.n}번`, ctx(x)), el('div', { class: 'do' }, btn('가리기', () => decide(x.v, 'mask'), 'sm'), btn('두기', () => decide(x.v, 'keep'), 'sm txt'))));
    group('가렸지만 애매해요', likely.length, '개인정보가 아니면 ‘두기’를 누르세요.', likely, (x) => el('li', {}, el('div', { class: 'q' }, el('em', { text: short(x.v, 24) }), x.n > 1 && ` ${x.n}번`, ctx(x)), el('div', { class: 'do' }, btn('두기', () => decide(x.v, 'keep'), 'sm'))));
    group('같은 이름이 여러 명이에요', amb.length, '누구인지 골라 주세요. 지금은 먼저 나온 사람으로 바꿨어요.', amb, (x) => el('li', { class: 'wide' }, el('div', { class: 'q' }, el('em', { text: x.v }), x.n > 1 && ` ${x.n}번`), samePick(x.v, x.ids, x.id)));
    group('민감한 내용', a.sens.length, '건강·가족·경제 사정으로 보여요. AI에 필요 없으면 빼세요.', a.sens, (x) => el('li', { class: 'wide' }, el('div', { class: 'q', text: short(x.text, 90) }), el('div', { class: 'do' }, x.off ? btn('되살리기', () => act(() => cur().cut.delete(x.k)), 'sm', 'undo') : btn('이 문장 빼기', () => act(() => cur().cut.add(x.k), '문장을 뺐어요.'), 'sm'))), a.sens.length > 1 && off.length < a.sens.length && btn(`${a.sens.length}개 모두 빼기`, () => act(() => a.sens.forEach((x) => cur().cut.add(x.k)), '민감한 문장을 모두 뺐어요.'), 'sm'));
    const ppl = [...a.people.entries()].sort((x, y) => y[1] - x[1]).map(([id]) => S.W.people.find((p) => p.id === id)).filter(Boolean);
    if (ppl.length) out.push(el('div', {}, el('h3', {}, '이 글의 이름표', el('span', { text: num(ppl.length) })), el('dl', { class: 'who' }, ppl.slice(0, 10).map((p) => [el('dt', {}, el('span', { class: 'tag c-person', text: ROLE[p.role] + String(p.no).padStart(2, '0') })), el('dd', { text: p.name + (p.mark || '') })])), ppl.length > 10 && el('p', { class: 'hint', text: `외 ${num(ppl.length - 10)}명. 전체는 명단·설정에서 볼 수 있어요.` }), el('p', { class: 'hint', text: '이 이름표는 복사되지 않아요. 본문의 색칠된 글자를 누르면 고칠 수 있고, 빠진 글자는 드래그해서 가리면 돼요.' })));
    box.replaceChildren(...out);
  }
  function samePick(word, ids, now) { const L = ids.map((id) => S.W.people.find((p) => p.id === id)).filter(Boolean); return sel(L.map((p) => [E.personKey(p), p.name + (p.mark || '') + (p.sid ? ` (학번 ${p.sid})` : p.sid4 ? ` (끝자리 ${p.sid4})` : '') + (p.no ? ` · ${ROLE[p.role]}${String(p.no).padStart(2, '0')}` : '')]), E.personKey(L.find((p) => p.id === now) || L[0]), (k) => act(() => { S.V.prefer = S.V.prefer || {}; S.V.prefer[word] = k; }, '고른 사람으로 바꿨어요.'), { 'aria-label': word + ' 고르기' }); }
  async function fixLeaks() { act(() => { for (const x of S.res.leaks) { delete S.V.decide[x.v]; if (x.type === 'person') E.addPerson(S.V, { name: x.v, role: 'student' }); if (!S.V.hide.some((h) => h.w === x.v)) S.V.hide.push({ w: x.v, type: T[x.type].token ? x.type : 'custom' }); } const it = cur(); if (it.kind === 'table') for (const t of it.tables) t.how = t.how.map((h, i) => (h === 'keep' ? (t.types[i] === 'text' ? 'text' : E.COL_DROP.has(t.types[i]) ? t.types[i] : 'text') : h)); }, '남은 개인정보를 가렸어요.'); if (cur().kind === 'table') drawSource(); }

  /* 보내기 */
  const pk = () => (cur() && cur().kind === 'table' ? 'purposeT' : 'purpose'), purp = () => (PURPOSE[pref[pk()]] ? pref[pk()] : 'none');
  const promptText = () => (pref.prompts[purp()] != null ? pref.prompts[purp()] : PURPOSE[purp()][1]);
  function headText() { const p = promptText().trim(), out = []; if (p) out.push(E.mask(p, S.W).text); if (Object.keys(S.res.acc.n).length) out.push(NOTE); return out.join('\n\n'); }
  function drawSend() {
    const box = $('#send'), r = S.res, tb = r.kind === 'table', empty = !r.text.trim(); box.hidden = false;
    const kids = [el('div', { class: 'row' }, el('span', { class: 'lab', text: '함께 보낼 말' }), sel(Object.entries(PURPOSE).map(([k, v]) => [k, v[0]]), purp(), (v) => { pref[pk()] = v; savePref(); if (v === 'my') S.showPrompt = true; drawSend(); }, { 'aria-label': '함께 보낼 요청문' }), purp() !== 'none' && btn(S.showPrompt ? '요청문 접기' : '요청문 보기', () => { S.showPrompt = !S.showPrompt; drawSend(); }, 'sm txt'))];
    if (S.showPrompt && purp() !== 'none') kids.push(el('textarea', { 'aria-label': '요청문', value: promptText(), placeholder: 'AI에 부탁할 말을 적어 두면 복사할 때 글 앞에 붙어요.', oninput: (e) => { pref.prompts[purp()] = e.target.value; savePref(); } }), pref.prompts[purp()] != null && PURPOSE[purp()][1] ? btn('처음 문구로', () => { delete pref.prompts[purp()]; savePref(); drawSend(); }, 'sm txt') : null);
    if (tb) kids.push(el('div', { class: 'row' }, btn('엑셀로 저장', () => saveOut('xlsx'), 'pri', 'save', { disabled: empty }), btn('표 복사', () => copyOut(), '', 'copy', { disabled: empty }), btn('CSV', () => saveOut('csv'), '', '', { disabled: empty }), btn('요청문만 복사', () => copyHead(), 'txt'), S.items.length > 1 && btn('모두 저장(zip)', saveAll, 'txt')));
    else kids.push(el('div', { class: 'row' }, btn('복사하기', () => copyOut(), 'pri', 'copy', { disabled: empty }), btn('글 파일로 저장', () => saveOut('txt'), '', 'save', { disabled: empty }), S.items.length > 1 && btn('모두 저장(zip)', saveAll, 'txt')));
    box.replaceChildren(...kids.filter(Boolean));
  }
  const bodyText = (r) => (r.kind === 'text' ? r.text : r.sheets.map((s) => (r.sheets.length > 1 ? '## ' + s.name + '\n' : '') + F.toMd(s)).join('\n\n'));
  async function gate() {
    if (!S.res || !S.res.leaks.length) return true; const L = S.res.leaks;
    const a = await ask({ title: '아직 개인정보가 남아 있어요', body: [el('ul', { class: 'list' }, L.slice(0, 30).map((x) => el('li', { text: `${T[x.type].label}: ${short(x.v, 40)}` }))), el('p', { text: '가리고 내보낼까요?' })], acts: [['취소', '', ''], ['그대로 내보내기', 'raw', 'bad'], ['모두 가리기', 'fix', 'pri']] });
    if (a.v === 'fix') { await fixLeaks(); await run(); return !!S.res; } return a.v === 'raw';
  }
  async function toClip(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { const a = el('textarea', { value: t, 'aria-hidden': 'true' }); a.style.cssText = 'position:fixed;left:-99px;top:0;width:9px'; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { /* 무시 */ } a.remove(); return ok; } }
  async function copyOut() {
    if (!(await gate())) return; const h = headText(), b = bodyText(S.res), t = h ? h + '\n\n' + (h.includes('\n') || S.res.kind === 'table' ? '---\n' : '') + b : b;
    if (!(await toClip(t))) return toast('복사가 막혀 있어요. 결과 글을 드래그해서 Ctrl+C로 복사해 주세요.'); commit();
    toast(t.length > 60000 ? `복사했어요. ${num(t.length)}자라서 AI가 다 못 받을 수 있어요. 파일로 저장해 올리는 편이 나아요.` : '복사했어요. AI에 붙여넣고, 답은 ‘되돌리기’에 넣으세요.');
  }
  async function copyHead() { const h = headText() || NOTE; if (await toClip(h)) { commit(); toast('요청문을 복사했어요. 저장한 엑셀과 함께 AI에 넣으세요.'); } }
  const badName = (s) => s.replace(/[\\/:*?"<>|\n\t]/g, ' ').replace(/\s+/g, ' ').trim();
  const outName = (it, W) => (it.file ? badName(E.mask(it.name.replace(/\.[^.]+$/, ''), W).text) : '상담글_' + today()) + '_가명';
  function download(name, data, mime) { const u = URL.createObjectURL(new Blob([data], { type: mime || 'application/octet-stream' })), a = el('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); }
  const X = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', BOM = '\ufeff';
  async function saveOut(kind) {
    if (!(await gate())) return; const r = S.res, n = outName(cur(), S.W);
    if (kind === 'xlsx') download(n + '.xlsx', F.writeXlsx(r.sheets), X); else if (kind === 'csv') download(n + '.csv', F.toCsv(r.sheets[S.sheet] || r.sheets[0]), 'text/csv;charset=utf-8');
    else { const h = headText(); download(n + '.txt', BOM + (h ? h + '\n\n---\n' : '') + r.text, 'text/plain;charset=utf-8'); }
    commit(); toast(`${n}.${kind} 파일로 저장했어요.`);
  }
  async function saveAll() {
    if (!S.items.length) return; const files = {}, W = workVault(), my = ++seq, leaks = []; toast('모두 변환하는 중이에요…', null, 60000);
    for (const it of S.items) {
      if (it.kind === 'text' && !it.text.trim()) continue; const r = it.kind === 'text' ? convText(it, W) : await convTable(it, W, my); if (!r) return; if (r.leaks.length) leaks.push(it.name + ' ' + r.leaks.length + '건');
      let n = outName(it, W), k = n, i = 2; const ext = r.kind === 'table' ? '.xlsx' : '.txt'; while (files[k + ext]) k = n + ' (' + i++ + ')'; files[k + ext] = r.kind === 'table' ? F.writeXlsx(r.sheets) : new TextEncoder().encode(BOM + r.text); await tick();
    }
    hideToast(); progress(null);
    if (leaks.length) { const a = await ask({ title: '아직 개인정보가 남은 파일이 있어요', body: [el('ul', { class: 'list' }, leaks.map((x) => el('li', { text: x })))], acts: [['취소', '', ''], ['그대로 저장', 'raw', 'bad']] }); if (a.v !== 'raw') return; }
    download('안심본_' + today() + '.zip', F.zip(files), 'application/zip'); setVault(W); persist(); drawVault(); run(); toast(`${Object.keys(files).length}개 파일을 묶어 저장했어요.`);
  }

  /* 글자 눌러 고치기 · 드래그해서 가리기 */
  const pop = $('#pop'); const closePop = () => { pop.hidden = true; };
  function openPop(rect, cls, kids) { pop.className = 'pop ' + cls; pop.replaceChildren(...kids); pop.hidden = false; const w = pop.offsetWidth, h = pop.offsetHeight; pop.style.left = Math.max(8, Math.min(rect.left, innerWidth - w - 8)) + 'px'; pop.style.top = (rect.bottom + h + 14 > innerHeight ? Math.max(8, rect.top - h - 8) : rect.bottom + 7) + 'px'; }
  const toV = (p) => (S.V === S.W ? p : E.addPerson(S.V, { name: p.name, mark: p.mark, sid: p.sid, sid4: p.sid4, phone: (p.phones || [])[0], role: p.role }));
  function tokPop(s, rect) {
    const p = s.person ? S.W.people.find((x) => x.id === s.person) : null, kids = [el('div', {}, el('small', { text: '원래 글자' }), el('div', { class: 'orig', text: short(s.orig || '', 120) }))];
    if (s.type === 'cut') return openPop(rect, '', [...kids, el('div', { class: 'do' }, btn('되살리기', () => act(() => cur().cut.delete(s.k)), 'sm', 'undo'))]);
    if (s.maybe) return openPop(rect, '', [...kids, el('small', { text: (s.why || '확실하지 않은 글자') + '. 가리지 않고 두었어요.' }), el('div', { class: 'do' }, btn('가리기', () => decide(s.orig, 'mask'), 'sm pri'), btn('그대로 두기', () => decide(s.orig, 'keep'), 'sm'))]);
    if (p) {
      if (p.name !== s.orig && !s.sender) kids.push(el('small', { text: '대응표 이름: ' + p.name + (p.mark || '') })); kids.push(el('div', {}, el('small', { text: '부르는 말' }), sel(Object.entries(ROLE), p.role, (v) => act(() => E.setRole(S.V, toV(p), v), `${p.name} → ${ROLE[v]}`), { 'aria-label': '부르는 말' })));
      const twin = S.W.people.filter((x) => !x.off && !x.guess && x.name === p.name); if (twin.length > 1 && !s.sender) kids.push(el('div', {}, el('small', { text: '같은 이름 중에서' }), samePick(s.orig, twin.map((x) => x.id), p.id)));
      const others = [...S.res.acc.people.keys()].filter((id) => id !== p.id).map((id) => S.W.people.find((x) => x.id === id)).filter(Boolean).slice(0, 60);
      if (others.length && others.length < 60) kids.push(el('div', {}, el('small', { text: '다른 사람과 같은 사람이면' }), sel([['', '고르기'], ...others.map((x) => [String(x.id), x.name + (x.mark || '')])], '', (v) => { const o = others.find((x) => x.id === +v); if (o) act(() => { const a = toV(o); (a.alias = a.alias || []).push(p.name); for (const x of S.V.people) if (x !== a && x.name === p.name) x.off = 1; E.touch(S.V); }, `${p.name}과(와) ${o.name}을(를) 같은 사람으로 묶었어요.`); }, { 'aria-label': '같은 사람으로 묶기' })));
    } else if (s.why) kids.push(el('small', { text: s.why }));
    if (!s.sender) kids.push(el('div', { class: 'do' }, btn('가리지 않기', () => decide(s.orig, 'keep'), 'sm'))); openPop(rect, '', kids);
  }
  document.addEventListener('click', (e) => { const m = e.target.closest && e.target.closest('mark[data-k]'); if (m && String(getSelection()).length < 1) { tokPop(S.marks[+m.dataset.k], m.getBoundingClientRect()); return; } if (!pop.hidden && !pop.contains(e.target) && !(pop.classList.contains('sel') && String(getSelection()).trim())) closePop(); });
  document.addEventListener('mouseup', (e) => {
    if (!e.target.closest || !e.target.closest('#out')) return;
    setTimeout(() => { const g = getSelection(), t = String(g).trim(); if (!t || t.length > 40 || /[\n\t]/.test(t) || !g.rangeCount) return; const rg = g.getRangeAt(0); if (rg.cloneContents().querySelector && rg.cloneContents().querySelector('mark.tk')) return; if (rg.startContainer.parentElement.closest('mark.tk')) return; openPop(rg.getBoundingClientRect(), 'sel', [el('b', { text: `‘${short(t, 16)}’ 가리기` }), btn('이름', () => hideWord(t, 'person'), 'sm'), btn('회사', () => hideWord(t, 'company'), 'sm'), btn('학교', () => hideWord(t, 'school'), 'sm'), btn('그 밖', () => hideWord(t, 'custom'), 'sm')]); });
  });
  document.addEventListener('copy', (e) => { if (e.target && e.target.closest && e.target.closest('#out') && S.res) commit(); });

  /* ───────── 되돌리기 ───────── */
  function drawBack() {
    const none = !hasCodes(S.V);
    $('#p-back').replaceChildren(el('div', { class: 'back' },
      el('div', { class: 'pane' }, el('header', {}, el('h2', { text: 'AI가 준 답' }), el('div', { class: 'grow' }), btn('파일 되돌리기', () => pickFile('back', '.xlsx,.docx,.pptx,.hwpx,.txt,.csv,.md'), 'sm', 'open')), el('div', { class: 'body' }, el('textarea', { class: 'src', id: 'ans', 'aria-label': 'AI 답변', placeholder: 'AI 답변을 여기에 붙여넣으세요. AI가 만든 엑셀·워드·PPT 파일은 끌어다 놓으면 모양 그대로 되돌려요.', value: S.answer, oninput: (e) => { S.answer = e.target.value; drawBackOut(); } }))),
      el('div', { class: 'pane' }, el('header', {}, el('h2', { text: '실제 이름으로 되돌린 글' }), el('div', { class: 'grow' }), el('label', { class: 'sw' }, el('input', { type: 'checkbox', checked: S.given, onchange: (e) => { S.given = e.target.checked; drawBackOut(); } }), '성 빼고 이름만')), el('div', { class: 'body', id: 'bout' }), el('footer', { class: 'send' }, el('div', { class: 'row' }, btn('복사하기', async () => { const t = E.restore(S.answer, S.V, { given: S.given }).text; if (await toClip(t)) toast('실제 이름이 든 글을 복사했어요. AI에는 다시 붙여넣지 마세요.'); }, 'pri', 'copy', { id: 'bcopy' }), el('span', { class: 'stat', id: 'bstat' }))))));
    drawBackOut(); if (none && S.store.locked) $('#bout').prepend(el('div', { class: 'pad' }, note('', 'lock', '저장해 둔 대응표가 잠겨 있어요. ', btn('대응표 열기', unlock, 'sm'))));
  }
  function drawBackOut() {
    const b = $('#bout'); if (!b) return; const none = !hasCodes(S.V); $('#bcopy').disabled = !S.answer.trim();
    if (!S.answer.trim()) { $('#bstat').textContent = ''; b.replaceChildren(el('p', { class: 'empty', text: none ? '아직 대응표가 비어 있어요. ‘가리기’에서 글을 복사하거나 저장하면 가명과 실제 이름이 짝지어집니다.' : '교육생01 같은 가명이 실제 이름으로 바뀌고, 조사(은/는, 이/가)도 맞춰집니다.' })); return; }
    const r = E.restore(S.answer, S.V, { given: S.given }), f = document.createDocumentFragment(); for (const s of r.segs) f.append(s.tok ? el('mark', { class: 'rs', title: s.tok, text: s.t }) : s.t);
    b.replaceChildren(...(r.unknown.length ? [el('div', { class: 'pad' }, note('warn', 'warn', el('b', { text: '대응표에 없는 표시: ' + r.unknown.slice(0, 8).join(', ') }), el('br'), 'AI가 지어냈거나 다른 때 만든 글일 수 있어요. 그대로 두었습니다.'))] : []), el('div', { class: 'res' }, f)); $('#bstat').textContent = r.count ? `${num(r.count)}곳을 되돌렸어요` : '되돌릴 표시가 없어요';
  }
  async function restoreFiles(files) {
    if (!files.length) return; if (!hasCodes(S.V)) return toast(S.store.locked ? '먼저 저장해 둔 대응표를 열어 주세요.' : '대응표가 비어 있어 되돌릴 수 없어요.'); const bad = []; let n = 0, last = null;
    for (const f of files) { try { const r = F.restoreFile(f.name, new Uint8Array(await f.arrayBuffer()), S.V, {}); last = r; const stem = f.name.replace(/\.[^.]+$/, ''), ext = f.name.slice(stem.length); download(badName(E.restore(stem, S.V).text.replace(/_가명$/, '')) + '_실명' + ext, r.bytes); n += r.count; } catch (e) { bad.push(f.name + ': ' + (e instanceof F.FileError ? e.message : '읽지 못했어요.')); } }
    if (bad.length) await ask({ title: '되돌리지 못한 파일이 있어요', body: [el('ul', { class: 'list' }, bad.map((x) => el('li', { text: x })))], acts: [['확인', 'ok', 'pri']] }); else toast(n ? `${num(n)}곳을 되돌려 새 파일로 저장했어요.` + (last.unknown.length ? ` 모르는 표시 ${last.unknown.length}개는 그대로 뒀어요.` : '') : '되돌릴 표시가 없는 파일이에요.');
  }

  /* ───────── 명단·설정 ───────── */
  function setMine(v) { pref.my = [...new Set(String(v).split(/[,\s/]+/).map((x) => x.trim()).filter((x) => x.length >= 2))]; savePref(); S.V.my = pref.my.slice(); applyPref(S.V); base = null; if (cur()) run(); persist(); }
  const KINDS = [['person', '이름', '교육생01, 컨설턴트01로'], ['phone', '전화번호', ''], ['email', '이메일', ''], ['link', '링크·계정', '깃허브, 블로그, SNS'], ['address', '주소', '시·도만 남겨요'], ['sid', '학번·수험번호', ''], ['birth', '생년월일', '태어난 해만 남겨요'], ['school', '학교 이름', '[학교1]로'], ['rrn', '주민·면허·여권번호', '지우고 되돌리지 않아요'], ['account', '계좌·카드번호', '지우고 되돌리지 않아요'], ['secret', '비밀번호·인증키', '지우고 되돌리지 않아요']];
  const KINDS2 = [['company', '회사 이름', '(주)가 붙은 회사와 직접 지정한 회사'], ['cohort', '기수·반', '15기 1반 → ○기 ○반'], ['age', '나이', '27세 → 20대 후반']], KINDS3 = [['guess', '명단에 없는 이름도 찾기', '애매하면 확인할 것에 올려요'], ['kakaoClean', '카톡 정리', '시간·사진·이모티콘 줄을 덜어내요']];
  function drawPrefs() {
    const V = S.V, kind = ([k, l, d]) => el('label', {}, el('input', { type: 'checkbox', checked: !!V.opts[k], onchange: (e) => { V.opts[k] = e.target.checked; pref.opts[k] = e.target.checked; savePref(); base = null; if (cur()) run(); persist(); } }), el('span', {}, l, d && el('small', { text: d })));
    const list = V.people.filter((p) => !p.off && !p.guess && (!S.q || (p.name + (p.sid || '') + (p.no ? ROLE[p.role] + String(p.no).padStart(2, '0') : '')).includes(S.q))).sort((a, b) => (b.no > 0) - (a.no > 0) || a.role.localeCompare(b.role) || a.no - b.no || a.name.localeCompare(b.name)), total = V.people.filter((p) => !p.off && !p.guess).length;
    const word = (title, hint, arr, add, del) => { const i = el('input', { type: 'text', placeholder: hint, 'aria-label': title, autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing && i.value.trim()) add(i.value.trim()); } }); return [el('div', { class: 'row' }, el('b', { text: title }), i, btn('추가', () => i.value.trim() && add(i.value.trim()), 'sm')), arr.length ? el('div', { class: 'words' }, arr.map((w) => el('span', { class: 'chip' }, short(w, 24), el('button', { type: 'button', class: 'ibtn', 'aria-label': w + ' 지우기', onclick: () => del(w) }, ic('x', 14))))) : null]; };
    const keeps = [...new Set([...V.keep, ...Object.keys(V.decide).filter((k) => V.decide[k] === 'keep')])], hides = [...new Set([...V.hide.map((x) => x.w), ...Object.keys(V.decide).filter((k) => V.decide[k] === 'mask')])];
    const saved = !!S.store.key, locked = S.store.locked;
    const paste = el('textarea', { placeholder: '홍길동 1512345\n이름과 학번을 한 줄에 한 명씩, 또는 엑셀에서 복사한 칸 그대로', 'aria-label': '명단 붙여넣기' }); paste.style.cssText = 'width:100%;height:92px;margin-top:10px';
    const view = el('div', { class: 'prefs' },
      el('div', {},
        el('div', { class: 'box', id: 'box-list' }, el('h2', { text: '교육생 명단' }), el('p', { text: '명단이 있으면 드문 이름이나 성을 뺀 이름(길동님)도 정확히 찾아요. 이름·학번·전화 열이 있는 엑셀이면 됩니다.' }),
          el('div', { class: 'row' }, btn('명단 파일 열기', () => pickFile('roster', '.xlsx,.xlsm,.csv,.xls,.txt'), 'pri', 'open'), btn('붙여넣은 명단 추가', () => rosterText(paste.value), '')), paste,
          total ? [el('div', { class: 'row' }, el('b', { text: `${num(total)}명` }), el('input', { type: 'search', placeholder: '이름, 학번, 가명으로 찾기', value: S.q, 'aria-label': '명단 검색', oninput: (e) => { S.q = e.target.value.trim(); clearTimeout(timer2); timer2 = setTimeout(() => { drawPrefs(); const n = $('#box-list input[type=search]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 200); } })),
            el('table', { class: 'ppl' }, el('thead', {}, el('tr', {}, ['가명', '이름', '학번', '부르는 말', ''].map((h) => el('th', { text: h })))), el('tbody', {}, list.slice(0, 60).map((p) => el('tr', {}, el('td', {}, p.no ? el('span', { class: 'tag c-person', text: ROLE[p.role] + String(p.no).padStart(2, '0') }) : el('small', { text: '아직 안 씀' })), el('td', { text: p.name + (p.mark || '') }), el('td', { text: p.sid || p.sid4 || '' }), el('td', {}, sel(Object.entries(ROLE), p.role, (v) => { E.setRole(V, p, v); base = null; persist(); drawPrefs(); if (cur()) run(); }, { 'aria-label': p.name + ' 부르는 말' })), el('td', {}, el('button', { type: 'button', class: 'ibtn', 'aria-label': p.name + ' 빼기', onclick: () => act(() => { p.off = 1; E.touch(V); }, `${p.name}을(를) 명단에서 뺐어요.`) }, ic('x', 15))))))), list.length > 60 && el('p', { class: 'more', text: `외 ${num(list.length - 60)}명. 검색해서 찾으세요.` })] : null)),
      el('div', {},
        el('div', { class: 'box' }, el('h2', { text: '내 이름' }), el('div', { class: 'row' }, el('input', { type: 'text', value: pref.my.join(', '), placeholder: '예: 오하늬', 'aria-label': '내 이름', autocomplete: 'off', onchange: (e) => { setMine(e.target.value); drawPrefs(); toast('내 이름을 기억했어요.'); } })), el('p', { text: '‘컨설턴트’로 바뀝니다. 이 PC에만 기억해요.' })),
        el('div', { class: 'box', id: 'box-vault' }, el('h2', { text: '대응표 보관' }), el('p', { text: '가명과 실제 이름의 짝입니다. 되돌리기에 꼭 필요하고, 유출되면 가린 효과가 사라지니 AI나 메일에 올리지 마세요.' }),
          el('div', { class: 'gap' }, locked ? note('', 'lock', '저장해 둔 대응표가 잠겨 있어요.') : saved ? note('', 'ok', '암호로 잠가 이 PC에 저장하고 있어요. 새로 가린 이름도 자동으로 저장돼요.') : note(hasCodes(V) ? 'warn' : '', hasCodes(V) ? 'warn' : 'info', '지금은 임시 보관이라 창을 닫으면 사라져요. 나중에 되돌릴 일이 있으면 암호로 저장해 두세요.')),
          el('div', { class: 'row' }, locked && btn('대응표 열기', unlock, 'pri', 'lock'), !locked && !saved && btn('암호로 이 PC에 저장', saveVault, 'pri', 'lock'), saved && btn('저장 끄기', stopVault, ''), !locked && btn('파일로 내보내기', exportVault, '', 'save'), btn('파일 불러오기', () => pickFile('vault', '.json,.ansim'), '', 'open'), btn('모두 지우기', wipe, 'bad'))),
        el('div', { class: 'box' }, el('h2', { text: '무엇을 가릴까요' }), el('div', { class: 'kinds' }, KINDS.map(kind), el('div', { class: 'full', text: '아래는 AI가 내용을 이해하는 데 필요할 때가 많아 처음에는 꺼 두었어요.' }), KINDS2.map(kind), el('div', { class: 'full', text: '찾는 방법' }), KINDS3.map(kind))),
        el('div', { class: 'box' }, el('h2', { text: '내가 정한 낱말' }), word('항상 가리기', '예: 프로젝트 이름', hides, (w) => hideWord(w, 'custom'), (w) => act(() => { V.hide = V.hide.filter((x) => x.w !== w); delete V.decide[w]; })), word('가리지 않기', '예: 이진 탐색', keeps, (w) => act(() => { if (!V.keep.includes(w)) V.keep.push(w); V.hide = V.hide.filter((x) => x.w !== w); }), (w) => act(() => { V.keep = V.keep.filter((x) => x !== w); delete V.decide[w]; }))),
        el('div', { class: 'box' }, el('h2', { text: '알아두세요' }), el('p', { text: '사진·캡처·스캔 속 글자는 읽지 못합니다. 명단에 없는 드문 이름은 놓칠 수 있으니 보내기 전에 결과를 한 번 훑어보세요. 이 창은 AI 브라우저가 아닌 크롬이나 엣지에서 여는 편이 안전합니다.' }), el('p', { text: '포함한 공개 소프트웨어: fflate(MIT), PDF.js(Apache 2.0).' }))));
    const top = $('#p-prefs').scrollTop; $('#p-prefs').replaceChildren(view); $('#p-prefs').scrollTop = top;
  }
  let timer2 = 0;
  async function rosterFiles(files) {
    const { got, bad } = await readFiles(files); let a = S.V.people.length, st = 0;
    for (const { r } of got) { if (r.kind === 'table') for (const t of r.tables) E.learnFromTable(S.V, t.header, t.rows, t.types); else rosterText(r.text, 1); }
    base = null; st = S.V.people.length - a; persist(); drawPrefs(); if (cur()) run();
    if (bad.length) await ask({ title: '열지 못한 파일이 있어요', body: [el('ul', { class: 'list' }, bad.map((b) => el('li', { text: b.name + ': ' + b.why })))], acts: [['확인', 'ok', 'pri']] }); else toast(st ? `새로 ${num(st)}명을 명단에 올렸어요.` : '새로 올릴 이름을 찾지 못했어요. 제목 줄에 ‘이름’이 있는지 확인해 주세요.');
  }
  function rosterText(text, quiet) {
    const a = S.V.people.length; for (const l of text.split(/\n/)) { const cells = l.split(/[\t,]|\s{2,}/).flatMap((c) => c.trim().split(/\s+/)).filter(Boolean); const nm = cells.map(E.parseNameCell).find((q) => q && /^[가-힣]{2,5}$/.test(q.name) && !E.N.ROLE.has(q.name) && !/^(?:이름|성명|학번|번호|기수|캠퍼스|연락처)$/.test(q.name)); if (!nm) continue; E.addPerson(S.V, { ...nm, role: 'student', roster: 1, sid: cells.find((c) => /^\d{6,10}$/.test(c)) || '', phone: E.normPhone(cells.find((c) => /^0?1[016789][-.\d]{7,}$/.test(c)) || '') }); }
    if (quiet) return; base = null; const n = S.V.people.length - a; persist(); drawPrefs(); if (cur()) run(); toast(n ? `${num(n)}명을 명단에 올렸어요.` : text.trim() ? '새로 올릴 이름을 찾지 못했어요.' : '위 칸에 명단을 먼저 붙여넣어 주세요.');
  }

  /* 대응표 잠금 보관 */
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), ITER = 600000;
  async function deriveKey(pw, salt, iter) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
  async function seal(V, key, salt) { const iv = crypto.getRandomValues(new Uint8Array(12)), data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(cloneVault(V))))); return { app: 'ansim', v: 1, iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(data) }; }
  async function unseal(o, pw) { const salt = un64(o.salt), key = await deriveKey(pw, salt, o.iter); const V = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(o.iv) }, key, un64(o.data)))); return { V: Object.assign(E.createVault(), V), key, salt }; }
  let perT = 0;
  function persist() { if (!S.store.key) return; clearTimeout(perT); perT = setTimeout(async () => { try { if (!ls.set(VAULT, await seal(S.V, S.store.key, S.store.salt))) throw 0; } catch (e) { toast('대응표를 저장하지 못했어요. ‘파일로 내보내기’를 써 주세요.'); } }, 120); }
  const canLock = () => { if (window.crypto && crypto.subtle) return true; toast('이 창에서는 암호 저장을 쓸 수 없어요. 파일을 크롬이나 엣지에서 직접 열어 주세요.'); return false; };
  const newPw = (title, msg) => ask({ title, body: [el('p', { text: msg })], pw: 2, acts: [['취소', '', ''], ['저장', 'ok', 'pri']] });
  async function saveVault() { if (!canLock()) return; if (ls.get(VAULT) && S.store.locked) { const a = await ask({ title: '이미 저장된 대응표가 있어요', body: [el('p', { text: '새로 저장하면 전에 저장한 대응표는 사라져요.' })], acts: [['취소', '', ''], ['새로 저장', 'ok', 'bad']] }); if (a.v !== 'ok') return; } const a = await newPw('대응표를 암호로 저장', '이 암호를 잊으면 대응표를 다시 열 수 없어요. 8자 이상으로 정해 주세요.'); if (a.v !== 'ok') return; const salt = crypto.getRandomValues(new Uint8Array(16)); S.store = { key: await deriveKey(a.pw, salt, ITER), salt, locked: false }; persist(); drawVault(); drawTab(); toast('암호로 잠가 이 PC에 저장했어요.'); }
  async function stopVault() { const a = await ask({ title: '저장을 끌까요?', body: [el('p', { text: '이 PC에 저장한 대응표를 지웁니다. 지금 열려 있는 대응표는 창을 닫을 때까지 쓸 수 있어요.' })], acts: [['취소', '', ''], ['지우고 끄기', 'ok', 'bad']] }); if (a.v !== 'ok') return; clearTimeout(perT); ls.del(VAULT); S.store = { key: null, salt: null, locked: false }; drawVault(); drawTab(); }
  async function openSealed(o, title) { if (!canLock()) return null; let err = ''; for (;;) { const a = await ask({ title, body: [el('p', { text: '저장할 때 정한 암호를 넣어 주세요.' })], pw: 1, err, acts: [['취소', '', ''], ['열기', 'ok', 'pri']] }); if (a.v !== 'ok') return null; try { return await unseal(o, a.pw); } catch (e) { err = '암호가 맞지 않아요.'; } } }
  async function replaceOk() { if (!hasCodes(S.V)) return true; const a = await ask({ title: '지금 대응표를 바꿀까요?', body: [el('p', { text: '방금 만든 가명은 사라져서, 이미 복사해 둔 글은 되돌릴 수 없게 돼요.' })], acts: [['취소', '', ''], ['바꾸기', 'ok', 'bad']] }); return a.v === 'ok'; }
  async function unlock() { const o = ls.get(VAULT); if (!o) { S.store.locked = false; drawVault(); return; } if (!(await replaceOk())) return; const r = await openSealed(o, '저장해 둔 대응표 열기'); if (!r) return; S.store = { key: r.key, salt: r.salt, locked: false }; setVault(applyPref(r.V)); drawVault(); drawTab(); if (cur()) run(); toast(`대응표를 열었어요. ${num(S.V.people.filter((p) => !p.off && !p.guess).length)}명이 들어 있어요.`); }
  async function exportVault() { if (!canLock()) return; const a = await newPw('대응표를 파일로 내보내기', '파일도 암호로 잠급니다. 8자 이상으로 정해 주세요. 다른 PC에서 이 파일과 암호로 열 수 있어요.'); if (a.v !== 'ok') return; const salt = crypto.getRandomValues(new Uint8Array(16)); download('안심대응표_' + today() + '.ansim', JSON.stringify(await seal(S.V, await deriveKey(a.pw, salt, ITER), salt))); toast('대응표를 암호로 잠근 파일로 저장했어요.'); }
  async function importVault(f) { let o; try { o = JSON.parse(await f.text()); if (o.app !== 'ansim') throw 0; } catch (e) { return toast('이 프로그램에서 내보낸 대응표 파일이 아니에요.'); } if (!(await replaceOk())) return; const r = await openSealed(o, '대응표 파일 열기'); if (!r) return; setVault(applyPref(r.V)); persist(); drawVault(); drawTab(); if (cur()) run(); toast('대응표를 불러왔어요.'); }
  async function wipe() { const a = await ask({ title: '모두 지울까요?', body: [el('p', { text: '명단, 대응표, 이 PC에 저장한 내용, 지금 열어 둔 글을 모두 지웁니다. 되돌릴 수 없어요.' })], acts: [['취소', '', ''], ['모두 지우기', 'ok', 'bad']] }); if (a.v !== 'ok') return; clearTimeout(perT); ls.del(VAULT); ls.del(PREF); Object.assign(pref, { my: [], opts: {}, purpose: 'none', purposeT: 'none', prompts: {} }); S.store = { key: null, salt: null, locked: false }; S.items = []; S.cur = 0; S.res = null; S.W = null; S.answer = ''; S.q = ''; setVault(freshVault()); drawVault(); drawMask(); drawTab(); toast('모두 지웠어요.'); }
  function drawVault() {
    const n = S.V.people.filter((p) => p.no && !p.off).length, b = $('#vaultBtn'), l = S.store.locked, k = S.store.key, has = hasCodes(S.V);
    b.replaceChildren(l ? ic('lock', 15) : el('span', { class: 'dot ' + (k ? 'ok' : has ? 'warn' : '') }), l ? '대응표 잠김' : k ? `대응표 ${num(n)}명 · 저장됨` : has ? `대응표 ${num(n)}명 · 임시` : '대응표 비어 있음'); b.title = l ? '눌러서 열기' : k ? '암호로 이 PC에 저장 중' : '창을 닫으면 사라져요. 눌러서 저장하기';
  }

  /* ───────── 공통 창 ───────── */
  let toastT = 0; const hideToast = () => { $('#toast').hidden = true; };
  function toast(msg, undo, ms) { const t = $('#toast'); t.replaceChildren(el('span', { text: msg }), undo ? el('button', { type: 'button', text: '실행 취소', onclick: () => { hideToast(); undo(); } }) : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(hideToast, ms || (undo ? 6500 : 4200)); }
  function ask({ title, body, acts, pw, err }) {
    return new Promise((done) => {
      const d = $('#dlg'), e1 = el('p', { class: 'err', role: 'alert', text: err || '' }), p1 = pw && el('input', { type: 'password', placeholder: '암호', autocomplete: pw === 2 ? 'new-password' : 'current-password', 'aria-label': '암호' }), p2 = pw === 2 && el('input', { type: 'password', placeholder: '암호 한 번 더', autocomplete: 'new-password', 'aria-label': '암호 한 번 더' }); let val = '';
      const go = (v) => { if (pw && v === 'ok') { if (pw === 2 && p1.value.length < 8) { e1.textContent = '8자 이상으로 정해 주세요.'; p1.focus(); return; } if (pw === 2 && p1.value !== p2.value) { e1.textContent = '두 암호가 달라요.'; p2.focus(); return; } if (!p1.value) return; } val = v; d.close(); };
      const enter = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (p2 && e.target === p1) p2.focus(); else go('ok'); } }; if (p1) p1.addEventListener('keydown', enter); if (p2) p2.addEventListener('keydown', enter);
      d.replaceChildren(el('h2', { text: title }), ...body, ...(pw ? [p1, p2 || '', e1] : []), el('div', { class: 'acts' }, acts.map(([l, v, c]) => btn(l, () => go(v), c)))); d.addEventListener('close', () => { const r = { v: val, pw: p1 ? p1.value : '' }; if (p1) p1.value = ''; d.replaceChildren(); done(r); }, { once: true }); hideToast(); d.showModal(); (p1 || $('.btn.pri', d) || $('.btn', d)).focus();
    });
  }

  /* ───────── 탭·끌어놓기 ───────── */
  function drawTab() { if (S.tab === 'back') drawBack(); if (S.tab === 'prefs') drawPrefs(); if (S.tab === 'mask' && !cur()) drawMask(); }
  function go(tab) { if (tab === 'back' && S.res && S.W && !S.V.people.some((p) => p.no)) commit(); S.tab = tab; /* 복사 단추를 안 쓰고 옮긴 글도 되돌릴 수 있게 */ closePop(); for (const t of ['mask', 'back', 'prefs']) { $('#t-' + t).setAttribute('aria-selected', String(t === tab)); $('#t-' + t).tabIndex = t === tab ? 0 : -1; $('#p-' + t).hidden = t !== tab; } drawTab(); if (tab === 'back') $('#ans').focus(); }
  for (const t of ['mask', 'back', 'prefs']) $('#t-' + t).addEventListener('click', () => go(t));
  $('.tabs').addEventListener('keydown', (e) => { const L = ['mask', 'back', 'prefs'], d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const t = L[(L.indexOf(S.tab) + d + 3) % 3]; go(t); $('#t-' + t).focus(); } });
  $('#vaultBtn').addEventListener('click', () => { if (S.store.locked) return unlock(); go('prefs'); $('#box-vault').scrollIntoView({ block: 'center' }); });
  $('#file').addEventListener('change', (e) => { const l = [...e.target.files]; if (l.length) takeFiles(l, pickMode); });
  let drag = 0; const isFile = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files'), over = $('#over');
  addEventListener('dragenter', (e) => { if (isFile(e)) { drag++; over.hidden = false; } }); addEventListener('dragleave', (e) => { if (isFile(e) && --drag <= 0) { drag = 0; over.hidden = true; } }); addEventListener('dragover', (e) => { if (isFile(e)) e.preventDefault(); });
  addEventListener('drop', (e) => { if (!isFile(e)) return; e.preventDefault(); drag = 0; over.hidden = true; const l = [...e.dataTransfer.files]; if (l.length) takeFiles(l, { mask: 'add', back: 'back', prefs: l.length === 1 && /\.(ansim|json)$/i.test(l[0].name) ? 'vault' : 'roster' }[S.tab]); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closePop(); }); addEventListener('scroll', closePop, true); addEventListener('resize', closePop);
  addEventListener('beforeunload', (e) => { if (hasCodes(S.V) && !S.store.key) { e.preventDefault(); e.returnValue = ''; } });

  /* ───────── 연습용 자료(모두 지어낸 인물) ───────── */
  function sample(kind) {
    if (!pref.my.length) { S.V.my = ['오하늬']; E.addPerson(S.V, { name: '오하늬', role: 'staff' }); base = null; }
    if (kind === 'table') {
      const rows = [['상담일', '학번', '이름', '기수', '캠퍼스', '반', '핸드폰', '상담방법', '컨설턴트', '상담내용', '잡매칭1'],
        ['2026-12-14', '1512399', '한가온', '15기', '부울경', '1', '010-1234-5678', '화상', '오하늬', '1) 상담신청내용: 삼성SDS_면접코칭\n2) 현황: 서도담과 결제 프로젝트를 함께함\n3) 상담진행내용: 가온님 자기소개를 결론부터 말하도록 수정함\n4) 기타: 모의면접 예정', '삼성SDS'],
        ['2026-12-15', '1512400', '서도담', '15기', '부울경', '1', '010-2222-3333', '유선', '오하늬', '1) 상담신청내용: 자소서컨설팅\n2) 현황: 부산대 졸업, 최근 공황 증상으로 병원 진료를 받음\n3) 상담진행내용: 지원동기에 회사 근거를 보완함\n4) 기타: 도담님이 금요일까지 수정본을 보내기로 함', ''],
        ['2026-12-16', '1512401', '문다온', '15기', '부울경', '2', '010-3333-4444', '대면', '오하늬', '1) 상담신청내용: 진로관련 상담\n2) 현황: 백엔드와 데이터 직무 사이에서 고민함\n3) 상담진행내용: 한가온의 준비 순서를 예로 들어 설명함\n4) 기타: 확인 필요', ''],
        ['2026-12-17', '1512402', '배시온', '15기', '부울경', '2', '010-4444-5555', '화상', '오하늬', '1) 상담신청내용: LG CNS_자소서컨설팅\n2) 현황: 문다온과 스터디 중\n3) 상담진행내용: 캐시 적용으로 1,200ms를 180ms로 줄인 경험을 앞에 배치함\n4) 기타: 다음 주 재상담', 'LG CNS']];
      const t = F.toTable({ name: '일일상담일지', rows, hiddenRows: new Set(), hiddenCols: new Set(), active: true, hidden: false, formulas: 0 }); S.items = [tableItem('연습용 상담일지.xlsx', { tables: [t], report: [] })];
    } else if (kind === 'essay') S.items = [textItem('이름: 문다온\n연락처: 010-3333-4444 / daon.moon@example.com\n학교: 동아대학교 산업공학과\n포트폴리오: https://github.com/daon-moon\n\n[지원동기]\n안녕하세요. 저는 문다온입니다. 물류 데이터를 다루는 백엔드 개발자를 희망합니다. 개발자 교육과정에서 배시온과 함께 배송 추적 서비스를 만들었고, 조회 API에 캐시를 적용해 응답 시간을 1,200ms에서 180ms로 줄였습니다.\n\n[갈등 경험]\n팀장 배시온님은 기능을 먼저 늘리자고 했고 저는 장애 대응이 먼저라고 보았습니다. 로그를 근거로 우선순위를 다시 정했습니다. 당시 아버지가 수술을 받아 참여 시간이 줄었지만, 맡은 배치 작업은 기한 안에 끝냈습니다.')];
    else S.items = [textItem('15기1반_한가온_2399 님과 카카오톡 대화\n저장한 날짜 : 2026-12-15 21:35:11\n\n--------------- 2026년 12월 14일 월요일 ---------------\n[15기1반_한가온_2399] [오후 3:12] 안녕하세요 컨설턴트님! 15기 한가온입니다\n[15기1반_한가온_2399] [오후 3:12] 이번 주 금요일이 삼성SDS 면접이라 여쭤봐요\n[오하늬] [오후 3:15] 가온님 안녕하세요. 자기소개랑 지원동기 먼저 보내주세요\n[15기1반_한가온_2399] [오후 3:31] 네! 부경대 컴퓨터공학과 나왔고, 서도담이랑 같이 한 결제 프로젝트를 앞에 두려고요\n[15기1반_한가온_2399] [오후 3:32] 제 번호는 010-1234-5678이고 메일은 gaon.han@example.com 입니다\n[오하늬] [오후 3:40] 도담님과 나눈 역할을 구분해서 말하면 좋아요. 캐시로 1,200ms를 180ms로 줄인 얘기를 맨 앞에 두세요\n[오하늬] [오후 3:41] 사진\n--------------- 2026년 12월 15일 화요일 ---------------\n[15기1반_한가온_2399] [오전 10:04] 사실 지난달에 공황 증상이 있어서 말이 빨라질까 걱정이에요\n[오하늬] [오전 10:20] 목요일 저녁 7시에 모의면접 한 번 해요. 지원동기는 제가 다시 볼게요\n[15기1반_한가온_2399] [오전 10:21] 이모티콘')];
    S.cur = 0; S.sheet = 0; S.res = null; base = null; drawMask(); run();
  }

  /* ───────── 시작 ───────── */
  $('#net').append(ic('lock', 16), el('span', { text: '인터넷에 연결하지 않고 이 PC에서만 처리' }));
  if (window.pdfjsLib) {
    let port = null; const maps = window.SafeCMaps || {};
    F.setPdf((data) => {
      if (!port) port = new Worker(URL.createObjectURL(new Blob([$('#pdfw').textContent], { type: 'text/javascript' })));
      class CM { async fetch({ name }) { if (!maps[name]) throw new Error('CMap 없음: ' + name); return { cMapData: un64(maps[name]), compressionType: 1 }; } } class SF { async fetch() { throw new Error('글꼴 없음'); } }
      return window.pdfjsLib.getDocument({ data, worker: window.pdfjsLib.PDFWorker.fromPort({ port }), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, useWorkerFetch: false, CMapReaderFactory: CM, StandardFontDataFactory: SF, verbosity: 0 }).promise;
    });
  }
  { const B = navigator.userAgentData && navigator.userAgentData.brands; if (B && !B.some((b) => /Google Chrome|Microsoft Edge|HeadlessChrome|Whale|Brave|Opera|Samsung/i.test(b.brand))) { const w = $('#warnbar'); w.hidden = false; w.append(ic('warn', 18), el('span', { text: '크롬이나 엣지가 아닌 브라우저로 보여요. AI 브라우저라면 AI가 화면 속 원본을 읽을 수 있으니, 실제 자료는 크롬이나 엣지에서 열어 넣으세요.' })); } }
  drawVault(); drawMask();
})();

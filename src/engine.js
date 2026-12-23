/* 교육생 안심변환기 엔진: 찾기 → 가명 부여 → 되돌리기. 화면과 무관하게 동작한다. */
(function (root, factory) {
  const N = (typeof module === 'object' && module.exports) ? require('./names.js') : root.SafeNames;
  const api = factory(N);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SafeEngine = api;
})(typeof self !== 'undefined' ? self : this, function (N) {
  'use strict';

  /* ───────── 기본 도구 ───────── */
  const H = '가-힣';
  const isHangul = (c) => c >= '가' && c <= '힣';
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\\/-]/g, '\\$&');
  const digits = (s) => String(s).replace(/\D/g, '');
  const pad2 = (n) => (n < 10 ? '0' + n : '' + n);

  const TYPES = {
    person: { label: '이름', color: 'person' },
    phone: { label: '전화', color: 'contact', token: '전화' },
    email: { label: '이메일', color: 'contact', token: '이메일' },
    link: { label: '링크·계정', color: 'contact', token: '링크' },
    address: { label: '주소', color: 'contact', token: '주소' },
    sid: { label: '학번·번호', color: 'id', token: '학번' },
    birth: { label: '생년월일', color: 'id' },
    school: { label: '학교', color: 'school', token: '학교' },
    company: { label: '회사', color: 'school', token: '회사' },
    cohort: { label: '기수·반', color: 'id' },
    age: { label: '나이', color: 'id' },
    custom: { label: '직접 지정', color: 'custom', token: '비공개' },
    secret: { label: '비밀번호·키', color: 'danger' },
    rrn: { label: '주민번호', color: 'danger' },
    account: { label: '계좌·카드', color: 'danger' },
  };
  const ROLE_LABEL = { student: '교육생', staff: '컨설턴트', other: '인물' };

  const DEFAULT_OPTS = {
    person: true, phone: true, email: true, link: true, address: true, sid: true, birth: true, school: true,
    secret: true, rrn: true, account: true,
    company: false, cohort: false, age: false,
    guess: true,        // 명단에 없는 이름도 추정해서 가리기
    kakaoClean: true,   // 카톡 대화 정리
  };

  /* ───────── 조사 맞추기 ───────── */
  // 끝소리: 0 없음, 8 ㄹ, 그 외 받침 있음
  function endSound(word) {
    let i = word.length - 1;
    while (i >= 0 && /[\])}"'’”*_`\s]/.test(word[i])) i--;
    if (i < 0) return -1;
    const c = word[i];
    if (isHangul(c)) return (c.charCodeAt(0) - 0xac00) % 28;
    if (/\d/.test(c)) return { 0: 21, 1: 8, 3: 16, 6: 1, 7: 8, 8: 8 }[c] || 0;
    if (/[lrLR]/.test(c)) return 8;
    if (/[mnMN]/.test(c)) return 16;
    return 0;
  }
  const JOSA_PAIRS = [
    ['으로부터', '로부터'], ['으로서', '로서'], ['으로써', '로써'], ['으로는', '로는'], ['으로도', '로도'], ['으로', '로'],
    ['이라고', '라고'], ['이라는', '라는'], ['이라서', '라서'], ['이라면', '라면'], ['이라도', '라도'], ['이라', '라'],
    ['이에요', '예요'], ['이었', '였'], ['이지만', '지만'], ['이랑', '랑'], ['이나', '나'],
    ['은', '는'], ['이', '가'], ['을', '를'], ['과', '와'], ['아', '야'],
  ];
  const JOSA_FREE = new Set(['이었', '였']); // 뒤에 한글이 바로 이어져도 되는 것
  function fixJosa(word, after) {
    // word 뒤에 붙은 조사를 word 끝소리에 맞게 바꾼다. 반환 {cut, add}
    const es = endSound(word);
    if (es < 0 || !after || !isHangul(after[0])) return { cut: 0, add: '' };
    for (const [A, B] of JOSA_PAIRS) {
      for (const f of [A, B]) {
        if (!after.startsWith(f)) continue;
        const rest = after.slice(f.length);
        if (!JOSA_FREE.has(f) && rest && isHangul(rest[0]) && !/^(의|도|만|는|요|서)(?![가-힣])/.test(rest)) continue;
        const ro = A.startsWith('으로');
        const want = ro ? (es === 0 || es === 8 ? B : A) : es === 0 ? B : A;
        return want === f ? { cut: 0, add: '' } : { cut: f.length, add: want };
      }
    }
    return { cut: 0, add: '' };
  }

  /* ───────── 영문 이름 ───────── */
  const R_SUR = { 김: 'kim|gim', 이: 'lee|yi|rhee|li|ri|yee', 박: 'park|bak|pak|bahk', 최: 'choi|choe|choy', 정: 'jung|jeong|chung|cheong|joung|jeoung', 강: 'kang|gang', 조: 'cho|jo|joe', 윤: 'yoon|yun|youn', 장: 'jang|chang', 임: 'lim|im|rim|yim', 한: 'han|hahn', 오: 'oh|o', 서: 'seo|suh|so|sur|su', 신: 'shin|sin', 권: 'kwon|gwon', 황: 'hwang|whang', 안: 'ahn|an', 송: 'song', 류: 'ryu|yoo|yu|lyu|ryoo', 유: 'yoo|yu|ryu|you|ryoo', 전: 'jeon|jun|chun|chon|jeun', 홍: 'hong', 고: 'ko|go|koh|goh', 문: 'moon|mun', 양: 'yang', 손: 'son|sohn', 배: 'bae|bai|pae', 백: 'baek|paik|baik|back|paek', 허: 'heo|hur|huh|her|hoh', 남: 'nam', 심: 'shim|sim', 노: 'noh|no|roh|ro', 하: 'ha|hah', 곽: 'kwak|gwak|kwag', 성: 'sung|seong', 차: 'cha', 주: 'joo|ju|chu', 우: 'woo|wu|u', 구: 'koo|gu|ku|goo', 민: 'min', 진: 'jin|chin', 지: 'ji|chi|jee', 엄: 'eom|um|uhm|eum', 채: 'chae|chai', 원: 'won', 천: 'cheon|chun|chon', 방: 'bang|pang', 공: 'kong|gong', 현: 'hyun|hyeon', 함: 'ham', 변: 'byun|byeon|pyun|byoun', 염: 'yeom|yum|youm', 여: 'yeo|yuh|yo', 추: 'choo|chu', 도: 'do|doh', 소: 'so|soh', 석: 'seok|suk|sok', 선: 'sun|seon', 설: 'seol|sul', 나: 'na|ra|nah', 라: 'ra|la|na', 남궁: 'nam ?gung|nam ?koong|nam ?goong|nam ?kung', 황보: 'hwang ?bo', 제갈: 'je ?gal', 선우: 'sun ?woo|seon ?u', 독고: 'dok ?go|dok ?ko' };
  const R_I = ['g|k', 'kk|gg|k', 'n|r', 'd|t', 'tt|dd', 'r|l', 'm', 'b|p', 'pp|bb', 's|sh', 'ss|s', '', 'j|ch|z', 'jj', 'ch|c', 'k', 't', 'p', 'h'];
  const R_M = ['ah?', 'ae|e|ai|ay', 'ya', 'yae|ye', 'eo|uh?|o|eu|er', 'e|ae|ay', 'yeo|you|yu|yo|yuh|yeu', 'ye|yea|yae|e', 'oh?', 'wa', 'wae|we|oe', 'oe|oi|we', 'yo', 'u|oo|woo|wu|ou', 'weo|wo|uo', 'we', 'wi|ui|wee|ee', 'yu|yoo|you|u', 'eu|u|e|oo', 'ui|eui|yi|ee|i|hee', 'i|ee|y|yi|ie'];
  const R_F = { 0: '', 1: 'k|g|c|ck', 2: 'k', 4: 'n', 7: 't|d', 8: 'l|r|ll', 16: 'm', 17: 'p|b', 19: 't|s', 20: 't|s', 21: 'ng|n', 22: 't|j', 23: 't|ch', 25: 't', 26: 'p', 27: 't|h|' };
  const g_ = (x) => (x ? (/\|/.test(x) ? '(?:' + x + ')' : x) : '');
  function romanGiven(g) { return [...g].map((c) => { const k = c.charCodeAt(0) - 0xac00; const f = R_F[k % 28]; return g_(R_I[Math.floor(k / 588)]) + g_(R_M[Math.floor((k % 588) / 28)]) + g_(f === undefined ? 't' : f); }).join('[-\\s]?'); }
  function romanOf(name) { // {full, given} 정규식 조각
    if (!/^[가-힣]{2,5}$/.test(name)) return null;
    const L = N.surLen(name), sur = R_SUR[name.slice(0, L)], giv = romanGiven(name.slice(L)); if (!giv) return null;
    const sr = sur ? g_(sur) : romanGiven(name.slice(0, L));
    return { full: sr + ',?\\s*' + giv + '|' + giv + '\\s*' + sr, given: name.length - L >= 2 ? giv : '' };
  }
  const RE_ROMAN = /^(?:(?:kk|tt|pp|ss|jj|ch|sh|[gndrlmbsjkthpycwz])?(?:yeo|yae|eui|wae|weo|yoo|you|woo|eo|eu|ae|oe|wa|wo|we|wi|ui|ya|yu|yo|ye|oo|ee|ou|ah|uh|oh|a|e|i|o|u)(?:ng|[nlmkgptbr])?-?){1,3}$/i;

  /* ───────── 보관함(명단·대응표) ───────── */
  function createVault() {
    return {
      v: 2, people: [], ents: {}, seq: { student: 0, staff: 0, other: 0 }, pid: 0,
      hide: [], keep: [], decide: {}, my: [], opts: { ...DEFAULT_OPTS },
    };
  }
  function idx(vault) {
    // 빠른 찾기용 색인(저장하지 않음)
    if (vault._idx && vault._idx.n === vault.people.length && vault._idx.rev === (vault._rev || 0)) return vault._idx;
    const guessGiven = new Map(), byName = new Map(), byGiven = new Map(), bySid = new Map(), byPhone = new Map(), byEmail = new Map();
    const push = (m, k, p) => { if (!k) return; const a = m.get(k); if (a) { if (!a.includes(p)) a.push(p); } else m.set(k, [p]); };
    for (const p of vault.people) {
      if (p.off) continue;
      push(byName, p.name, p);
      for (const a of p.alias || []) push(byName, a, p);
      if (!p.guess && /^[가-힣]{3,5}$/.test(p.name)) push(byGiven, N.givenOf(p.name), p);
      if (p.guess && /^[가-힣]{2,5}$/.test(p.name)) push(guessGiven, p.name.length > 2 ? N.givenOf(p.name) : p.name, p);
      if (p.sid) bySid.set(p.sid, p);
      for (const x of p.phones || []) byPhone.set(x, p);
      for (const x of p.emails || []) byEmail.set(x, p);
    }
    const known = new Set(); for (const p of vault.people) if (!p.off && !p.guess) { known.add(p.name); for (const a of p.alias || []) known.add(a); }
    const I = { n: vault.people.length, rev: vault._rev || 0, byName, byGiven, bySid, byPhone, byEmail, known, guessGiven };
    let rx = null; const lazy = (k) => Object.defineProperty(I, k, { get: () => (rx || (rx = build()))[k] }); ['reLong', 'reSpaced', 'reShort', 'reOdd', 'reGiven'].forEach(lazy);
    vault._idx = I; return I;
    function build() {
    const full = [...known].filter((n) => n.length >= 2).sort((a, b) => b.length - a.length);
    const long = full.filter((n) => /^[가-힣]{3,5}$/.test(n));
    const short = full.filter((n) => /^[가-힣]{2}$/.test(n));
    const odd = full.filter((n) => !/^[가-힣]+$/.test(n));
    const given = [...byGiven.keys()].filter((g) => g.length >= 2).sort((a, b) => b.length - a.length);
    const alt = (a) => a.map(esc).join('|');
    const spaced = (n) => { const L = N.surLen(n); const s = n.slice(0, L), g = n.slice(L); return [...s].join('\\s?') + '\\s?' + [...g].join('\\s?'); };
    return {
      reLong: long.length ? new RegExp('(' + alt(long) + ')', 'g') : null,
      reSpaced: long.length ? new RegExp('(?<![' + H + '])(' + long.map(spaced).join('|') + ')(?![' + H + ']{0}[' + H + ']{4})', 'g') : null,
      reShort: short.length ? new RegExp('(?<![' + H + '])(' + alt(short) + ')', 'g') : null,
      reOdd: odd.length ? new RegExp('(' + alt(odd) + ')', 'gi') : null,
      reGiven: given.length ? new RegExp('(?<![' + H + '])(' + alt(given) + ')', 'g') : null,
    };
    }
  }
  function romanIdx(vault) { // 영문 글자가 있을 때만 만든다
    const I = idx(vault); if (I.roman) return I.roman;
    const list = []; for (const p of vault.people) { if (p.off || p.guess) continue; const r = romanOf(p.name); if (r) list.push({ p, full: new RegExp('^(?:' + r.full + ')$', 'i'), given: r.given ? new RegExp('^(?:' + r.given + ')$', 'i') : null }); }
    return (I.roman = list);
  }
  const touch = (vault) => { vault._rev = (vault._rev || 0) + 1; };

  // "홍길동A", "홍길동2", "홍길동(퇴소)", "15기1반_홍길동_4821" → 이름과 덧붙은 표시를 나눈다
  const RE_COHORT_NAME = /(\d{1,2}\s?기)[\s_\-]*(\d{1,2}\s?반)?[\s_\-]*([가-힣]{2,5})([A-Za-z0-9]?)(?:[\s_\-]+(\d{4}))?(?![가-힣A-Za-z0-9])/;
  function parseNameCell(raw) {
    const s = String(raw).replace(/\u00a0/g, ' ').trim();
    if (!s) return null;
    let m = s.match(/^([가-힣]{2,5})\s?([A-Za-z0-9])?$/);
    if (m) return { name: m[1], mark: m[2] || '' };
    m = s.match(/^([가-힣]{2,5})\s?([A-Za-z0-9])?\s*[(（\[]([^)）\]]{1,20})[)）\]]$/);
    if (m) return { name: m[1], mark: m[2] || '', note: m[3] };
    m = s.match(new RegExp('^' + RE_COHORT_NAME.source));
    if (m && m[0].length === s.length) return { name: m[3], mark: m[4] || '', sid4: m[5] || '' };
    m = s.match(/^([가-힣])\s([가-힣]{1,2})$|^([가-힣])\s([가-힣])\s([가-힣])$/);
    if (m) return { name: s.replace(/\s/g, ''), mark: '' };
    m = s.match(/^[A-Za-z][A-Za-z .,'-]{2,40}$/);
    if (m) return { name: s, mark: '' };
    return null;
  }

  function addPerson(vault, info) {
    const name = (info.name || '').trim();
    if (!name) return null;
    const sid = info.sid ? String(info.sid).trim() : '';
    const ph = info.phone ? digits(info.phone) : '';
    const em = info.email ? String(info.email).trim().toLowerCase() : '';
    const I = idx(vault);
    const same = I.byName.get(name) || [];
    let p = null;
    if (sid && I.bySid.get(sid)) { const q = I.bySid.get(sid); if (q.name === name) p = q; }
    if (!p && !sid && info.sid4) p = same.find((x) => (x.sid && x.sid.endsWith(info.sid4)) || (x.phones || []).some((t) => t.endsWith(info.sid4))) || same.find((x) => x.sid4 === info.sid4);
    if (!p && ph) p = same.find((x) => (x.phones || []).includes(ph));
    if (!p && sid) p = same.find((x) => !x.sid && (!x.sid4 || sid.endsWith(x.sid4) || (ph && ph.endsWith(x.sid4))) && (!info.role || x.role === info.role));
    if (!p && !sid && !info.sid4 && same.length) p = same.find((x) => (x.mark || '') === (info.mark || '')) || same[0];
    if (!p) {
      p = { id: ++vault.pid, name, role: info.role || 'other', no: 0, mark: info.mark || '', sid, sid4: info.sid4 || '', phones: [], emails: [], src: info.src || '' };
      if (info.guess) p.guess = 1;
      vault.people.push(p); touch(vault);
    }
    if (sid && !p.sid) { p.sid = sid; touch(vault); }
    if (info.sid4 && !p.sid4) p.sid4 = info.sid4;
    if (ph && ph.length >= 9 && !p.phones.includes(ph)) { p.phones.push(ph); touch(vault); }
    if (em && /@/.test(em) && !p.emails.includes(em)) { p.emails.push(em); touch(vault); }
    if (info.role && info.role !== 'other' && p.role === 'other' && !p.no) p.role = info.role;
    if (p.guess && !info.guess) { delete p.guess; touch(vault); }
    if (info.roster) p.roster = 1;
    return p;
  }
  function personToken(vault, p) {
    if (!p.no) p.no = ++vault.seq[p.role];
    return ROLE_LABEL[p.role] + pad2(p.no);
  }
  function setRole(vault, p, role) {
    if (p.role === role) return;
    p.role = role; p.no = 0; touch(vault);
  }
  function entToken(vault, type, value, keyOverride) {
    const key = keyOverride || normEnt(type, value);
    const list = vault.ents[type] || (vault.ents[type] = []);
    let e = list.find((x) => x.k === key);
    if (!e) { e = { k: key, v: value, no: list.length + 1 }; list.push(e); }
    return '[' + TYPES[type].token + e.no + ']';
  }
  function normEnt(type, v) {
    v = String(v).trim();
    if (type === 'phone') { let d = digits(v); if (d.startsWith('82')) d = '0' + d.slice(2).replace(/^0/, ''); return d; }
    if (type === 'email') return v.toLowerCase();
    if (type === 'link') return v.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '').toLowerCase();
    if (type === 'school') return v.replace(/\s+/g, '').replace(/대학교$/, '대').replace(/고등학교$/, '고');
    return v.replace(/\s+/g, ' ');
  }

  /* ───────── 찾기 규칙 ───────── */
  const SCHOOLS_SHORT = ('서울대 연세대 고려대 서강대 성균관대 한양대 중앙대 경희대 한국외대 외대 서울시립대 시립대 건국대 동국대 홍익대 숙명여대 이화여대 이대 국민대 숭실대 세종대 단국대 광운대 명지대 상명대 가톨릭대 덕성여대 동덕여대 성신여대 서울여대 한성대 서경대 삼육대 인하대 인천대 아주대 가천대 경기대 경동대 수원대 용인대 강남대 한신대 안양대 성결대 협성대 평택대 한경대 한국공학대 산기대 한국항공대 항공대 한세대 차의과학대 '
    + '부산대 부경대 동아대 해양대 한국해양대 경성대 동의대 동서대 신라대 동명대 부산외대 부산외국어대 부산가톨릭대 부산교대 고신대 영산대 인제대 창원대 국립창원대 경상대 경상국립대 경남대 경남과기대 울산대 울산과학대 유니스트 '
    + '경북대 영남대 계명대 대구대 대구가톨릭대 대가대 금오공대 안동대 국립안동대 경일대 대구한의대 동양대 위덕대 한동대 포항공대 포스텍 디지스트 김천대 경운대 '
    + '충남대 충북대 한밭대 공주대 순천향대 호서대 선문대 백석대 남서울대 나사렛대 상지대 한남대 배재대 목원대 우송대 대전대 건양대 을지대 중부대 청주대 서원대 세명대 극동대 한국교통대 교통대 한국교원대 교원대 한국기술교육대 한기대 코리아텍 고려대세종 홍익대세종 '
    + '전남대 전북대 조선대 광주대 호남대 동신대 목포대 순천대 군산대 원광대 우석대 전주대 광주과기원 지스트 여수대 남부대 광주여대 초당대 '
    + '강원대 한림대 강릉원주대 가톨릭관동대 관동대 연세대원주 춘천교대 제주대 제주국제대 서울교대 경인교대 대구교대 진주교대 공주교대 청주교대 전주교대 광주교대 '
    + '육사 해사 공사 방송대 방통대 한국방송통신대 폴리텍대 폴리텍 카이스트 한예종 과기대 서울과기대 서울과학기술대').split(/\s+/);
  const SCHOOL_EN = 'KAIST|POSTECH|UNIST|DGIST|GIST';
  const SCHOOL_GENERIC = /^(?:지방|국립|사립|일반|전문|해당|우리|타|모교|명문|종합|외국|해외|같은|다른|본|각|전|출신|졸업|재학|희망|목표|사이버|특성화|마이스터|인문계|실업계|공립|여자|남자|거점국립|지거국|수도권|인서울|상위권|중위권|하위권|일류|유명|최종|이|그|저|어느|모든|여러|주요|관내|지역|국내|부설|부속|평생교육|원격|일부|대부분|공과|의과|치과|한의과|약학|신학|산업|교육|거점|도립|시립|군립|특수|대안|자율형|과학|외국어|예술|체육|국제|영재|정보|기술|농업|상업|공업)+$/;
  // "○○과학고", "○○여고"처럼 줄여 쓴 고등학교. 공고·예고처럼 다른 뜻이 있는 말은 졸업·출신이 붙을 때만
  const RE_SCHOOL_HS = /(?<![가-힣])([가-힣]{2,10}?)(과학고|외고|여고|체고|국제고|영재고|마이스터고|농고|소프트웨어고|과고|정보고|공고|상고|예고)(?=(\s?(?:졸업|출신|재학|동문|동창|입학|자퇴|나왔|나온|다니|다녔))|(?:은|는|이|가|을|를|의|에|와|과|도)?(?![가-힣]))/g;
  const RE_SCHOOL_FULL = new RegExp('(?<![가-힣\\d])([가-힣A-Za-z]{2,12}?)\\s?(대학교|대학원|고등학교|중학교|초등학교|과학기술원|전문학교)(?:\\s?(?:[가-힣]{1,4}캠퍼스))?', 'g');
  const RE_SCHOOL_SHORT = new RegExp('(?<![가-힣])(' + [...new Set(SCHOOLS_SHORT)].sort((a, b) => b.length - a.length).map(esc).join('|') + ')(?=(?:학교)?(?:[^가-힣]|$|은|는|이|가|을|를|의|에|와|과|도|만|로|출신|졸업|재학|휴학|학생|생|학부|대학원|컴공|전자|기계|산공|공대|입학|편입|나왔|나온|다니|다녔|석사|박사|병원|축제|선배|후배|동문|앞|근처|수료|중퇴))', 'g');
  const RE_SCHOOL_EN = new RegExp('(?<![A-Za-z])(' + SCHOOL_EN + ')(?![A-Za-z])', 'g');

  const SIDO = '서울(?:특별시|시)?|부산(?:광역시|시)?|대구(?:광역시|시)?|인천(?:광역시|시)?|광주(?:광역시|시)?|대전(?:광역시|시)?|울산(?:광역시|시)?|세종(?:특별자치시|시)?|경기(?:도)?|강원(?:특별자치도|도)?|충청?[북남](?:도)?|충북|충남|전라?[북남](?:도)?|전북(?:특별자치도)?|전남|경상?[북남](?:도)?|경북|경남|제주(?:특별자치도|도)?';
  const SGG = '(?:' + ('종로 중 용산 성동 광진 동대문 중랑 성북 강북 도봉 노원 은평 서대문 마포 양천 강서 구로 금천 영등포 동작 관악 서초 강남 송파 강동 서 동 영도 부산진 동래 남 북 해운대 사하 금정 연제 수영 사상 기장 수성 달서 달성 군위 미추홀 연수 남동 부평 계양 강화 옹진 광산 유성 대덕 울주 '
    + '수원 성남 의정부 안양 부천 광명 평택 동두천 안산 고양 과천 구리 남양주 오산 시흥 군포 의왕 하남 용인 파주 이천 안성 김포 화성 광주 양주 포천 여주 연천 가평 양평 장안 권선 팔달 영통 수정 중원 분당 만안 동안 상록 단원 덕양 일산동 일산서 처인 기흥 수지 원미 소사 오정 '
    + '춘천 원주 강릉 동해 태백 속초 삼척 홍천 횡성 영월 평창 정선 철원 화천 양구 인제 고성 양양 청주 충주 제천 보은 옥천 영동 증평 진천 괴산 음성 단양 상당 서원 흥덕 청원 천안 공주 보령 아산 서산 논산 계룡 당진 금산 부여 서천 청양 홍성 예산 태안 동남 서북 '
    + '전주 군산 익산 정읍 남원 김제 완주 진안 무주 장수 임실 순창 고창 부안 완산 덕진 목포 여수 순천 나주 광양 담양 곡성 구례 고흥 보성 화순 장흥 강진 해남 영암 무안 함평 영광 장성 완도 진도 신안 포항 경주 김천 안동 구미 영주 영천 상주 문경 경산 의성 청송 영양 영덕 청도 고령 성주 칠곡 예천 봉화 울진 울릉 '
    + '창원 진주 통영 사천 김해 밀양 거제 양산 의령 함안 창녕 남해 하동 산청 함양 거창 합천 의창 성산 마산합포 마산회원 진해 제주 서귀포 세종 부산 대구 인천 대전 울산').split(/\s+/).sort((a, b) => b.length - a.length).join('|') + ')(?:시|군|구)';
  const NOT_ADDR = /으로\s?\d|(?:^|\s)(?:그|이|저|맘|마음|순서|사실|계획|예정|절차|기준|생각|원|본|멋|되는|하는|있는)대로\s?\d|(?:활동|이동|운동|행동|작동|구동|연동|자동|수동|공동|변동|감동|노동|협동|시동|진동|가동|아동|정리|처리|관리|자리|거리|분리|논리|원리|심리|대리|권리|수리|우리|화면|장면|측면|정면|전면|반면|표면|양면|단면|국면|내면|하면|되면|보면|오면|가면|으면|라면|다면)\s+\d/;
  const RE_ADDR = new RegExp(
    '(?:\\(우?\\s?\\d{5}\\)\\s*|\\b\\d{5}\\s+)?' +
    '((?<![가-힣])(?:' + SIDO + ')\\s+)?' +
    '((?<![가-힣])' + SGG + '\\s+(?:[가-힣]{1,4}구\\s+)?)?' +
    '((?:[가-힣0-9]{1,8}(?:읍|면|동|리|가)\\s+)?' +
    '(?:(?<![가-힣])[가-힣0-9·]{1,12}(?:대로|로|길)\\s?\\d{1,4}(?:번?가?길\\s?\\d{0,4})?(?:-\\d{1,4})?(?:\\s?번지)?|(?<![가-힣])[가-힣0-9]{1,8}(?:동|리|읍|면)\\s+(?:산\\s?)?\\d{1,4}(?:-\\d{1,4})?(?:\\s?번지)?)' +
    ')' +
    '(?:\\s*[,(]?\\s*(?:[가-힣A-Za-z0-9]{1,15}(?:아파트|빌라|오피스텔|타워|맨션|주공|힐스테이트|자이|푸르지오|래미안|더샵|아이파크|롯데캐슬|e편한세상|원룸|하우스|빌딩|타운|팰리스|캐슬|파크|뷰)\\s*)?(?:제?\\d{1,4}동\\s*)?(?:제?\\d{1,5}호)?(?:\\s*\\d{1,2}층)?\\s*\\)?)?', 'g');
  const RE_ADDR_DONG = new RegExp('((?<![가-힣])(?:' + SIDO + ')\\s+)((?:' + SGG + '\\s+){1,2}[가-힣0-9]{1,6}?(?:동|읍|면|리))(?=[^가-힣]|$|에|이|은|을|의|으로|로|인|거주|소재|쪽)', 'g');
  const RE_ADDR_UNIT = /(?<![\d가-힣])\d{2,4}동\s?\d{2,5}호/g;
  const RE_ADDR_LABEL = /((?:집|자택|현)?\s?주소|거주지|주민등록지)\s*[:：|\t]\s*([^\n|\t]{4,60})/g;

  const DATE_ANY = '(?:19|20)\\d{2}\\s?[.\\-/년]\\s?\\d{1,2}\\s?[.\\-/월]\\s?\\d{1,2}\\s?일?';
  const RE_BIRTH_LABEL = new RegExp('(생년\\s?월일|생일|출생(?:일자?|년도|연도)?|birth\\s?(?:day|date)?|date of birth|DOB)(\\s*[:：|\\t]?\\s*)(' + DATE_ANY + '|(?:19|20)\\d{6}|\\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])(?!\\d)|\\d{2}[.\\-/]\\s?\\d{1,2}[.\\-/]\\s?\\d{1,2})', 'gi');
  const RE_BIRTH_BORN = new RegExp('(' + DATE_ANY + '|(?<!\\d)\\d{6}|(?<!\\d)\\d{2}[.\\-/]\\s?\\d{1,2}[.\\-/]\\s?\\d{1,2})\\s?(?=생(?![가-힣]*(?:성|각|산|활|기|명))|출생)', 'g');
  const RE_BIRTH_BARE = /(?<![\d.\-/])((?:19[5-9]\d|200[0-7])\s?[.\-/년]\s?(?:0?[1-9]|1[0-2])\s?[.\-/월]\s?(?:0?[1-9]|[12]\d|3[01])\s?일?)(?![\d.\-/]*\s?[~∼–])/g;

  const RE_PHONE = /(?<![\d-])(?:\+?82[-.\s]?\(?0?\)?|\(?0)1[016789]\)?[-.\s·]{0,2}(?:\d{3,4}|[*xX]{3,4})[-.\s·]{0,2}\d{4}(?!\d)/g;
  const RE_TEL = /(?<![\d-])\(?0(?:2|3[1-3]|4[1-4]|5[1-5]|6[1-4]|70|50\d)\)?[-.\s]{1,2}\d{3,4}[-.\s]{1,2}\d{4}(?!\d)/g;
  const RE_EMAIL = /[A-Za-z0-9][A-Za-z0-9._%+-]*\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
  const RE_URL = /(?:https?:\/\/|www\.)[^\s<>"'`|\\]+/gi;
  const RE_SITE = /(?<![\w@.\/-])(?:(?:github|gitlab|velog|linkedin|instagram|facebook|threads|x|twitter|brunch|youtube|behance|figma|notion|kakao|naver|open\.kakao|pf\.kakao|blog\.naver|cafe\.naver|m\.blog\.naver|programmers|solved|acmicpc|leetcode|hackerrank|codepen|docs\.google|drive\.google)\.(?:com|io|net|co\.kr|kr|org|ac|so|me)\/[^\s<>"'`|\\]+|[A-Za-z0-9-]+\.(?:tistory\.com|github\.io|notion\.site|vercel\.app|netlify\.app|blogspot\.com|wordpress\.com|medium\.com|oopy\.io)(?:\/[^\s<>"'`|\\]*)?)/gi;
  const RE_HANDLE = /((?:인스타(?:그램)?|카톡|카카오톡?|텔레그램|깃허브|깃헙|github|디스코드|라인|트위터|스레드|인스타그램|instagram|linkedin|링크드인|velog|블로그)\s*(?:아이디|ID|id|계정|닉네임)?\s*[:：]\s*)(@?[A-Za-z0-9][A-Za-z0-9._\-]{2,30})/gi;
  const RE_RRN = /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\s?[-–—]?\s?[1-8](?:\d{6}|[*xX●○•]{6})(?!\d)/g;
  const RE_CARD = /(?<!\d)\d{4}[-\s]\d{4}[-\s]\d{4}[-\s]\d{4}(?!\d)/g;
  const RE_ACCOUNT = /((?:계좌(?:번호)?|입금(?:처|계좌)?|[가-힣]{2,6}은행|농협|신협|새마을금고|우체국|카카오뱅크|토스뱅크|케이뱅크)\s*(?:예금주)?\s*[:：]?\s*(?:[가-힣]{2,6}(?:은행|뱅크)?\s*)?)(\d{2,6}(?:[-\s]\d{2,7}){1,4})(?!\d)/g;
  const RE_ACCOUNT_NOSEP = /((?:계좌(?:번호)?|[가-힣]{2,6}은행|농협|카카오뱅크|토스뱅크)\s*[:：]?\s*)(\d{10,14})(?!\d)/g;
  const RE_LICENSE = /(?<!\d)\d{2}-\d{2}-\d{6}-\d{2}(?!\d)/g;
  const RE_PASSPORT = /((?:여권(?:번호)?|passport(?: no\.?)?)\s*[:：]?\s*)([MSRODG]\d{8}|[MSRODG]\d{3}[A-Z]\d{4})/gi;
  const RE_SECRET = /((?:비밀번호|비번|패스워드|password|passwd|pwd|(?<![A-Za-z])pw|(?:api|access|secret)[ _-]?(?:key|token))\s*[:=：]\s*["']?)([^\s"',]{4,80})/gi;
  const RE_KEY = /(?<![A-Za-z0-9])(?:sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|xox[abprs]-[A-Za-z0-9-]{10,})/g;
  const RE_SID_LABEL = /((?:학번|교육생\s?번호|수험\s?번호|사번|지원\s?번호|접수\s?번호|회원\s?번호|응시\s?번호)\s*[:：|\t]?\s*)([A-Za-z]{0,3}-?\d[\dA-Za-z-]{3,14})/g;
  const RE_AGE = /(?:만\s?)?(?<!\d)([1-6]\d)\s?(?:세|살)(?![가-힣]*(?:대|기))/g;
  const RE_COHORT = /(?<!\d)(\d{1,2})\s?기\s?(?:[_\-\s]?\s?(\d{1,2})\s?반)(?!\d)|(?<![\d가-힣])(\d{1,2})\s?반(?=\s|$|[,.)_]|\s?교육생|이고|입니다|이에요)/g;
  const RE_COMPANY = /(?:주식회사|㈜|\(주\)|（주）)\s?([가-힣A-Za-z0-9&.·]{2,20})|([가-힣A-Za-z0-9&·]{2,20})\s?(?:주식회사|㈜|\(주\)|（주）)/g;

  /* ───────── 이름 문맥 ───────── */
  const JOSA = '(?:에게서|에게|한테서|한테|께서|께|으로|로|이랑|랑|하고|부터|까지|처럼|보다|이라고|라고|이라는|라는|입니다|이에요|예요|이고|이며|이다|이었|였|이가|이는|이도|이를|이의|이한테|이에게|이랑|은|는|이|가|을|를|의|와|과|도|만|아|야)';
  const HON_TIGHT = '\\s?(?:님|씨(?![앗름줄눈알족암])|쌤|샘(?![플터물솟나내]))';
  const HON_NOUN = '\\s?(?:교육생|수료생|학생|지원자|후보자|컨설턴트|컨설|프로|강사|코치|멘토|교수|대표|팀장|매니저|선생|과장|차장|부장|대리|사원|주임|실장|이사|원장|책임|선임|수석|연구원|반장|조장|팀원|조원|동기|형|누나|언니|오빠|군|양|부모|어머니|아버지|보호자|담임)(?:님|들)?(?=(?:' + JOSA + '|께서|께)(?![' + H + '])|[^' + H + ']|$)';
  const NAME_LABEL = '(?:이름|성명|성함|지원자(?:명)?|교육생(?:명)?|학생(?:명)?|수강생(?:명)?|작성자|신청자|보호자|대표자|예금주|담당자|담당\\s?컨설(?:턴트)?|컨설턴트|멘토|강사(?:명)?|면접자|상담자|내담자|추천인|참석자|발표자|팀장|팀원|본인|Name|name|NAME)';
  const RE_LABEL_NAME = new RegExp('(' + NAME_LABEL + ')(\\s*(?:\\([^)]{1,8}\\))?\\s*[:：|\\t]\\s*)([가-힣]{2,5}|[가-힣]\\s[가-힣]\\s[가-힣]|[가-힣]\\s[가-힣]{2})([A-Za-z0-9]?)(?![가-힣])', 'g');
  const RE_LABEL_EN = /((?:영문\s?(?:이름|성명|명)|English\s?name|이름|성명|Name)\s*[:：|\t]\s*)([A-Z][A-Za-z'-]+[,\s]+[A-Z][A-Za-z'-]+(?:[\s-][A-Za-z'-]+)?)/g;
  const RE_NIM = new RegExp('(?<![' + H + '])([' + H + ']{2})(?=\\s?(?:님|씨|쌤|샘)(?:들)?(?:(?:' + JOSA + '|께서|께|께도)(?![' + H + '])|[^' + H + ']|$))', 'g');
  const NOT_NIM = new Set(('고객 회원 선배 후배 동료 부모 어머 아버 할머 할아 아드 며느 사위 이모 고모 삼촌 숙모 형수 선생 교수 강사 코치 멘토 멘티 대표 사장 회장 부장 차장 과장 대리 주임 사원 팀장 실장 이사 상무 전무 감사 원장 소장 국장 총장 학장 교장 교감 손글 반장 조장 단장 점장 기사 작가 감독 배우 가수 의사 약사 판사 검사 목사 신부 수녀 전도 집사 권사 장로 성도 교우 하나 하느 예수 주인 이웃 독자 위원 의원 장관 총리 시장 군수 선임 후임 책임 수석 팀원 조원 학생 학우 동기 친구 신입 사모 도련 마나 서방 공주 왕자 임금 용왕 산신 담당 상담 면접 지기 누구 모든 여러 마음 아저 아가 옹달 프로 컨설 쪽지 스승 부처 보살 처사 조교 사감 총무 간사 회계 서기 통장 이장 동장 구청 시청 본부 지점 직원 점주 업주 상사 부하 임원 간부').split(' '));
  // 성 없이 부른 이름: "수민이가", "준호 형이", "민지랑"
  const NOT_GIVEN = new Set(('우린 세상 말은 동안 일은 병원 나랑 가진 자식 요원 다신 창문 종양 보안 의식 행성 해결 종일 재판 형은 내용 다행 신은 해본 보일 화성 광산 애인 모건 비용 명은 말인 일인 하길 열정 점은 중인 종종 일정 세금 세월 재산 보상 기름 문은 보석 요정 규정 주실 해안 시동 경관 병신 슬슬 양은 내린 의원 한건 소린 균형 나름 소령 자란 충성 익숙 대형 동일 수건 병실 명심 자정 모인 강철 나선 대원 열린 미칠 해칠 다름 풍선 보실 소름 보관 한판 로건 세명 말란 구원 보신 주길 건은 보길 선한 다칠 애정 해선 하란 광경 무선 미행 풍경 병동 평균 세울 일원 협정 필은 귀환 완성 건진 세운 순진 회진 보진 구린 태울 구슬 노린 상병 병은 해온 의용 시집 만찬 병든 경은 온건 성령 자선 희한 수년 말린 한은 찬성 해병 만성 구식 도일 고인 사준 승산 미린 행진 기금 동성 해산 다중 나란 부근 명복 하일 장은 철학 보인 매형 자석 상원 기린 재정 혜성 무식 동정 승상 산은 선은 규율 동상 혜택 상은 가란 소울 순경 무인 강은 해석 치인 금은 만은 별은 성문 상한 부은 광란 소동 근성 세탁 복용 광선 보건 유익 세심 해명 명중 한병 다한 열은 차린 세균 부순 하원 주석 말건 심은 미상 성병 동식 명인 경솔 원은 사슬 관은 여린 하건 보복 일진 만진 다일 세일 종결 상심 소관 정황 가선 응원 소심 비율 나인 인순 찬란 판정 행정 미천 회원 해양 보란 구형 익은 난민 이은 삼은 동풍 보충 종신 철철 동원 슬림 남근 건국 일환 순환 자택 보든 병균 세실 요석 복원 철창 내건 대인 별건 지칠 근원 동결 승선 국선 병명 건달 해상 길진 빈민 요건 기동 점원 덕택 도관 병상 재건 형인 아주 해요 일이 아이 말이 준비 아기 해서 매우 다리 말하 보자 보지 무기 나라 의미 건지 나무 이지 나서 보기 만나 보이 일하 나오 신이 아나 재미 명이 보호 건배 무지 원치 해라 문이 나요 승리 애기 대기 나치 매기 다녀 종이 하라 종교 지루 도리 양이 나리 사기 의지 두지 나아 아서 미치 점이 내기 창녀 나지 병이 말아 열이 점수 순수 다요 예요 동기 나나 해주 남지 동무 중지 오우 아하 초기 내지 재수 아우 매주 아아 도나 규모 필이 자지 가나 하비 수녀 다해 다루 하하 재주 비서 보아 열지 구나 내서 보라 사지 향수 치지 보수 자아 리지 세기 예이 성이 미미 보조 열기 신나 대지 향하 사나 건요 해제 순서 가호 안아 나비 보모 대하 해나 금이 별이 다오 삼아 말지 동지 고아 창자 귀하 선이 보세 향기 이나 허지 승자 하치 차서 나기 다치 차나 산이 만지 치아 이이 서요 일기 동화 세세 미세 성자 서지 치우 강이 아미 차우 보소 일지 해치 만이 보나 자서 모이 오호 우표 온지 호모 하구 대우 건이 지기 관이 자하 마미 복이 동이 하아 윤이 경례 라지 우후 희미 다하 남이 필수 치기 국수 세례 일수 시지 별수 서세 태치 세우 새우 규제 예예 창조 시주 예기 원이 요기 말기 호세 안지 세지 무수 완수 연이 중이 서자 상수 향이 진이 하세 하녀 길지 심기 유후 향후 창이 보유 세라 주오 풍기 다이 판이 세서 미수 동요 기이 행하 사주 소소 세요 봉지 효소 인이 치이 삼지 자나 회수 백이 구호 비우 자수 송이 두수 건조 보비 보구 복지 점호 광기 주교 두기 지라 기미 여서 선례 덕후 철제 고이 해수 가하 별일 소나 의수 고기 유의 지게 예랑 예신 안나 평온 비지 준지 범주 요하 필기 난이 준하 준주 비정 비선 준중 관리 대화 사양 초소 중소 어린 고양 호랑 움직 망설 반짝 끄덕 속삭 기울 서성 뒤척 들썩 번득 글썽 헐떡 어른 젊은 늙은 재현 재학 재무 동아 경진 복학 대학 행동 지인 동문 현직 인성 적성 전공 영상 성적 지원 현장 이론 기준 경영 인원 정원 수업 기업 시연 구현 인연 지연 유연 기본 기술 지식 신입 경력 시간 수학 인문 경제 배포 서버 운영 기획 영업 인사 총무 회계 임원 실무 토론 발표 과제 코테 서류 최종 합격 면접 역량 직무 자소 이력 포폴 학점 학벌 스펙 자격 어학 토익 오픽 인턴 정규 계약 연봉 연차 이직 퇴사 입사 연수 교육 과정 수료 졸업 휴학 편입 대외 활동 봉사 수상 공모 특허 논문 연구 실험 설계 개발 구축 도입 적용 개선 성능 최적 응답 메모 캐시 쿼리 리액 자바 파이 공고 우대 우수 채용 이수 유지 이슈 회고 기조 기아 사수 자료 주소 재지 전기 전자 기계 화학 건축 산업 소재 재료 공정 품질 생산 구매 물류 유통 무역 금융 은행 보험 증권 회사 공사 공단 재단 협회 학회 소속 부서 조직 상사 동료 선배 후배 신규 기존 해당 담당 전문 수석 상주 전임 전담 사촌 사내 국내 해외 지방 수도 서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주 구미 포항 창원 진주 여수 순천 원주 춘천 청주 천안 안산 수원 용인 성남 안양 부천 의정 김포 파주 이천 평택 오산 시흥 하남 양주 동탄 판교 강남 서초 마포 종로 용산 영등 구로 가산 여의 해운 사상 기장 양산 김해 거제 통영 밀양 온라 유선 화상 대면 전화 문자 카톡 메일 이메 주중 주말 오전 오후 저녁 아침 새벽 내일 오늘 어제 모레 이번 다음 지난 올해 내년 작년 상반 하반 연말 연초 월말 월초 매일 매번 가끔 자주 항상 이미 아직 벌써 이제 지금 나중 먼저 우선 일단 혹시 만약 아마 정말 진짜 너무 조금 많이 거의 전부 모두 다들 저희 우리 본인 자기 자신 남자 여자 부모 자녀 형제 자매 누구 아무 사람 인간').split(' '));
  // 낱말이기도 하고 이름이기도 한 것: 사람을 부르는 꼴일 때만 물어본다
  const BOTH = new Set('지우 현지 예지 재현 하늘 주원 지은 유정 주영 한결 미진 지혜 은혜 지원 수정 유진 다정 보람 초원 보라 이슬 아름 소망 사랑 온유 다운 도원 정원 지수 시원 기쁨'.split(' '));
  const RE_P = /^(?:한테|에게)/, RE_PERSONAL = /^(?:가|하고|랑|한테|에게)/;
  const hasJong = (c) => (c.charCodeAt(0) - 0xac00) % 28 > 0;
  const JOSA_P = '(?:한테(?:서|는|도)?|에게(?:서|는|도)?)';
  const RE_CALL_I = new RegExp('(?<![' + H + '])([' + H + ']{2})이(?=(가|는|도|를|의|네|하고|랑(?:은|도|만)?|' + JOSA_P + ')(?![' + H + ']))', 'g');
  const RE_CALL_KIN = new RegExp('(?<![' + H + '])([' + H + ']{2})(?=\\s?(?:형|누나|언니|오빠)(?:(?:' + JOSA + '|들)(?![' + H + '])|[^' + H + ']|$))', 'g');
  const RE_CALL_NOUN = new RegExp('(?<![' + H + '])([' + H + ']{2})(?=\\s(?:교육생|수료생|학생|지원자|선배|후배|동기|친구|프로|컨설턴트|강사|코치|멘토|매니저|팀장)(?:(?:' + JOSA + '|들)(?![' + H + '])|[^' + H + ']|$))', 'g');
  const RE_CALL_V = new RegExp('(?<![' + H + '])([' + H + ']{2})(?=(가|는|도|랑(?:은|도|만)?|야|' + JOSA_P + ')(?![' + H + ']))', 'g');
  const DOC_WORD = '(?:이력서|자기소개서|자소서|경력기술서|포트폴리오|지원서|입사지원서|프로필|성적증명서|졸업증명서)';
  const RE_DOC_NAME = new RegExp('(?:^|[\\n_\\-(\\[/])\\s*([' + H + ']{3,4})[\\s_\\-]?(?:의\\s)?' + DOC_WORD + '|' + DOC_WORD + '[_\\-(\\[]\\s?([' + H + ']{3,4})(?![' + H + '])', 'g');
  const RE_IAM = /((?:저는|제\s?이름은|안녕하세요[,.!~]?\s*(?:저는\s*)?|안녕하십니까[,.!~]?\s*(?:저는\s*)?|지원자|지원한|개발자|교육생|컨설턴트)\s+)([가-힣]{2,4})(?=입니다|이라고|라고|이에요|예요|이고|올시다)/g;
  const RE_SIGN = /(?:^|\n|[.!?]\s*)\s*([가-힣]{2,4})\s?(?=드림|올림|배상)(?=(?:드림|올림|배상)\s*(?:$|\n|[.)]))/g;
  const RE_CAND = new RegExp('(?<![' + H + '])([' + H + ']{3,4})', 'g');
  const EN_SUR = '(?:Kim|Lee|Park|Choi|Jung|Jeong|Kang|Cho|Yoon|Yun|Jang|Lim|Han|Oh|Seo|Shin|Kwon|Hwang|Ahn|Song|Yoo|Ryu|Hong|Jeon|Ko|Moon|Yang|Bae|Baek|Heo|Nam|Noh|Kwak|Sung|Cha|Joo|Koo|Chae|Bang|Byun)';
  const RE_EN_NAME = new RegExp('(?<![A-Za-z])(?:' + EN_SUR + ',?\\s[A-Z][a-z]+(?:[- ]?[A-Za-z][a-z]+)?|[A-Z][a-z]+(?:-[A-Za-z]?[a-z]+)?\\s' + EN_SUR + ')(?![A-Za-z])', 'g');

  const SENSITIVE = /우울증?|우울감|공황|불안\s?장애|정신과|정신\s?건강|심리\s?상담|자살|자해|극단적\s?선택|수술|입원|항암|암\s?(?:진단|투병|치료|환자)|투병|희귀\s?질환|지병|장애\s?(?:등급|판정|인\s?등록)|장애인|임신|출산|유산했|이혼|별거|가정\s?(?:폭력|불화|형편)|부친상|모친상|조모상|조부상|돌아가[셨신]|사망|기초\s?생활|차상위|개인\s?회생|파산|신용\s?불량|채무|대출금|전과|범죄|고소|성추행|성희롱|폭행|군\s?면제|의병\s?제대|종교|신앙|노조|정당\s?가입/g;

  /* ───────── 찾기 ───────── */
  // 반환: [{s,e,type,value,level:'sure'|'likely'|'maybe', person?, out?, why}]
  function detect(text, vault, ctx) {
    ctx = ctx || {};
    const o = vault.opts, hits = [], I = idx(vault);
    const add = (h) => { if (h.e > h.s) hits.push(h); };
    const each = (re, fn) => { re.lastIndex = 0; let m; while ((m = re.exec(text))) { if (m[0] === '') { re.lastIndex++; continue; } const nx = fn(m); if (nx > 0) re.lastIndex = m.index + nx; } };
    const keepSet = vault._keep || (vault._keep = new Set(vault.keep));

    // 0) 사용자가 직접 지정한 낱말
    if (vault.hide.length) {
      if (!vault._hideRe || vault._hideN !== vault.hide.length) {
        const ws = vault.hide.slice().sort((a, b) => b.w.length - a.w.length);
        vault._hideRe = new RegExp(ws.map((x) => esc(x.w)).join('|'), 'gi'); vault._hideN = vault.hide.length;
        vault._hideMap = new Map(ws.map((x) => [x.w.toLowerCase(), x.type]));
      }
      each(vault._hideRe, (m) => add({ s: m.index, e: m.index + m[0].length, type: vault._hideMap.get(m[0].toLowerCase()) || 'custom', value: m[0], level: 'sure', pr: 95, why: '직접 지정' }));
    }

    // 1) 되돌리지 않고 지우는 것
    if (o.secret) {
      each(RE_SECRET, (m) => { if (!/[\d!@#$%^&*]/.test(m[2]) || /^(?:string|varchar|text|null|true|false)/i.test(m[2])) return; const s = m.index + m[1].length; add({ s, e: s + m[2].length, type: 'secret', value: m[2], level: 'sure', pr: 100, out: '[비밀번호 삭제]' }); });
      each(RE_KEY, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'secret', value: m[0], level: 'sure', pr: 100, out: '[인증키 삭제]' }));
    }
    if (o.rrn) {
      each(RE_RRN, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'rrn', value: m[0], level: 'sure', pr: 99, out: '[주민번호 삭제]' }));
      each(RE_LICENSE, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'rrn', value: m[0], level: 'sure', pr: 98, out: '[면허번호 삭제]' }));
      each(RE_PASSPORT, (m) => { const s = m.index + m[1].length; add({ s, e: s + m[2].length, type: 'rrn', value: m[2], level: 'sure', pr: 98, out: '[여권번호 삭제]' }); });
    }
    if (o.account) {
      each(RE_CARD, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'account', value: m[0], level: 'sure', pr: 97, out: '[카드번호 삭제]' }));
      const acc = (m) => { const d = digits(m[2]); if (d.length < 10 || d.length > 16 || /^(?:19|20)\d{2}[-\s]\d{1,2}[-\s]\d{1,2}/.test(m[2]) || /^01[016789]/.test(d) && d.length <= 11) return; const s = m.index + m[1].length; add({ s, e: s + m[2].length, type: 'account', value: m[2], level: 'sure', pr: 96, out: '[계좌 삭제]' }); };
      each(RE_ACCOUNT, acc); each(RE_ACCOUNT_NOSEP, acc);
    }

    // 2) 링크·메일·전화
    if (o.link) {
      const cutUrl = (u) => {
        let i = 0; for (; i < u.length; i++) if (isHangul(u[i]) && !/[\/\-_=.%가-힣]/.test(u[i - 1] || '')) break;
        // "…/abc입니다" 처럼 한글이 붙은 경우: 첫 한글 앞 글자가 / - _ = 가 아니면 자른다
        u = u.slice(0, i);
        return u.replace(/[.,;:!?)\]}>'"’”~]+$/, '');
      };
      const url = (m) => { const u = cutUrl(m[0]); if (u.length > 6) add({ s: m.index, e: m.index + u.length, type: 'link', value: u, level: 'sure', pr: 90 }); };
      each(RE_URL, url); each(RE_SITE, url);
      each(RE_HANDLE, (m) => { if (/^(?:https?|www)/i.test(m[2])) return; const s = m.index + m[1].length; add({ s, e: s + m[2].length, type: 'link', value: m[2], level: 'sure', pr: 80 }); });
    }
    if (o.email) each(RE_EMAIL, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'email', value: m[0], level: 'sure', pr: 91 }));
    if (o.phone) {
      each(RE_PHONE, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'phone', value: m[0], level: 'sure', pr: 89 }));
      each(RE_TEL, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'phone', value: m[0], level: 'sure', pr: 88 }));
    }

    // 3) 학번·생일·나이·기수
    if (o.sid) {
      each(RE_SID_LABEL, (m) => { const s = m.index + m[1].length; add({ s, e: s + m[2].length, type: 'sid', value: m[2], level: 'sure', pr: 85 }); });
      if (I.bySid.size) each(/(?<![\dA-Za-z,.])[A-Za-z]{0,2}\d{5,12}(?![\d,]|\.\d)/g, (m) => { if (I.bySid.has(m[0])) add({ s: m.index, e: m.index + m[0].length, type: 'sid', value: m[0], level: 'sure', pr: 86 }); });
      else each(/(?<![\dA-Za-z,.\-])(?:0[89]|1\d)[1-9]\d{4}(?!\d|\.\d|,|\s?(?:원|명|건|개|회|만|천|억|km|m|kg|%|번))/g, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'sid', value: m[0], level: /[\t\n]/.test(text[m.index - 1] || '\n') && /[\t\n]/.test(text[m.index + m[0].length] || '\n') ? 'likely' : 'maybe', pr: 30, why: '학번처럼 보이는 7자리 번호' }));
    }
    if (o.birth) {
      const yearOut = (v) => { const y = birthYear(v); return y ? y + '년생' : '[생년월일 삭제]'; };
      each(RE_BIRTH_LABEL, (m) => { const s = m.index + m[1].length + m[2].length; let e = s + m[3].length; if (text.startsWith('생', e) && !isHangul(text[e + 1] || ' ')) e++; add({ s, e, type: 'birth', value: m[3], level: 'sure', pr: 84, out: yearOut(m[3]) }); });
      each(RE_BIRTH_BORN, (m) => { const y = birthYear(m[1]); if (!y || y > 2015) return; let e = m.index + m[0].length; if (text[e] === '생') e++; else if (text.startsWith('출생', e)) e += 2; add({ s: m.index, e, type: 'birth', value: m[1], level: 'sure', pr: 84, out: yearOut(m[1]) }); });
      each(RE_BIRTH_BARE, (m) => { const v = m[1].trim(); add({ s: m.index + m[0].indexOf(v), e: m.index + m[0].indexOf(v) + v.length, type: 'birth', value: v, level: 'likely', pr: 60, out: yearOut(v), why: '생일로 보이는 날짜' }); });
    }
    if (o.age) each(RE_AGE, (m) => { const a = +m[1]; add({ s: m.index, e: m.index + m[0].length, type: 'age', value: m[0], level: 'sure', pr: 50, out: ageBand(a) }); });
    if (o.cohort) each(RE_COHORT, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'cohort', value: m[0], level: 'sure', pr: 40, out: m[1] ? (m[2] ? '○기 ○반' : '○기') : '○반' }));

    // 4) 주소
    if (o.address) {
      each(RE_ADDR_LABEL, (m) => { const v = m[2].replace(/\s+$/, ''); if (!/[가-힣]/.test(v) || /@|https?:/.test(v)) return; const s = m.index + m[0].length - m[2].length; const r = v.match(new RegExp('^(?:\\(?\\d{5}\\)?\\s*)?(' + SIDO + ')')); add({ s, e: s + v.length, type: 'address', value: v, level: 'sure', pr: 83, region: r ? r[1] : '' }); });
      each(RE_ADDR, (m) => {
        const has = m[1] || m[2]; const v = m[0].replace(/[\s,(]+$/, '');
        const core = m[3] || '';
        if (!has && !/\d+동\s?\d+호|아파트|빌라|오피스텔|번길|번지/.test(v)) return;
        if (/^(?:으로|로|길)\s?\d/.test(core) || NOT_ADDR.test(core)) return;
        const s = m.index + (m[0].length - m[0].trimStart().length);
        add({ s, e: m.index + v.length, type: 'address', value: text.slice(s, m.index + v.length), level: 'sure', pr: 82, region: (m[1] || '').trim() });
      });
      each(RE_ADDR_DONG, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'address', value: m[0], level: 'sure', pr: 81, region: m[1].trim() }));
      each(/(?:^|\n)[ \t]*((?:제?\d{1,4}동\s*)?제?\d{2,5}호)[ \t]*\)?(?=\n|$)/g, (m) => { const s = m.index + m[0].indexOf(m[1]); add({ s, e: s + m[1].length, type: 'address', value: m[1], level: 'likely', pr: 70, why: '동·호수' }); });
      each(RE_ADDR_UNIT, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'address', value: m[0], level: 'likely', pr: 70, why: '동·호수' }));
    }

    // 5) 학교
    if (o.school) {
      each(RE_SCHOOL_FULL, (m) => {
        let pre = m[1], s = m.index; const suf = m[2];
        const ws = pre.search(/\S/); if (ws > 0) { pre = pre.slice(ws); s += ws; }
        if (SCHOOL_GENERIC.test(pre) || pre.length < 2 || N.W2.has(pre) && !/^(?:서울|부산|인천|강원|제주|경상|경남|경북|전남|전북|충남|충북|신라|영남|호남|조선|창원|한국|국민|명지|동국|동아|고려)/.test(pre)) return;
        if (/(?:은|는|이|가|을|를|의|에서|에|로|한|인|던|된|할|며|고|서)$/.test(pre) && pre.length >= 4 && !/(?:한국|이화|서울|부산)/.test(pre)) return;
        if (suf === '대학원' && !/대$|대학교?$/.test(pre) && !/과학|기술|신학|경영|국제/.test(pre)) return;
        add({ s, e: m.index + m[0].length, type: 'school', value: text.slice(s, m.index + m[0].length), level: 'sure', pr: 72 });
      });
      each(RE_SCHOOL_SHORT, (m) => {
        const w = m[1]; if (/^(?:공사|해사|육사|이대|외대)$/.test(w) && !/^(?:출신|졸업|재학|생|\s?출신|\s?졸업)/.test(text.slice(m.index + w.length))) return;
        let e = m.index + w.length; if (text.startsWith('학교', e)) e += 2;
        add({ s: m.index, e, type: 'school', value: text.slice(m.index, e), level: 'sure', pr: 71 });
      });
      each(RE_SCHOOL_HS, (m) => { if (SCHOOL_GENERIC.test(m[1]) || (!m[3] && /^(?:과고|정보고|공고|상고|예고)$/.test(m[2])) || /^(?:채용|모집|구인|입찰|신입|경력|인턴|지원|합격|수시|상시)/.test(m[1])) return; add({ s: m.index, e: m.index + m[0].length, type: 'school', value: m[0], level: 'sure', pr: 70 }); });
      each(RE_SCHOOL_EN, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'school', value: m[0], level: 'sure', pr: 71 }));
    }
    if (o.company) each(RE_COMPANY, (m) => add({ s: m.index, e: m.index + m[0].length, type: 'company', value: m[0], level: 'sure', pr: 45 }));

    // 6) 이름
    if (o.person) detectPeople(text, vault, ctx, I, add, each);

    // 정리: 살려 두기로 한 것 제외 → 겹침 해소
    const ok = [];
    for (const h of hits) {
      const d = vault.decide[h.value]; // 'keep' | 'mask'
      if (d === 'keep' || keepSet.has(h.value)) continue;
      if (d === 'mask' && h.level !== 'sure') { h.level = 'sure'; h.decided = 1; }
      ok.push(h);
    }
    ok.sort((a, b) => (a.level === 'maybe') - (b.level === 'maybe') || b.pr - a.pr || (b.e - b.s) - (a.e - a.s) || a.s - b.s);
    const taken = [], res = [];
    for (const h of ok) {
      if (taken.some((t) => h.s < t.e && t.s < h.e)) continue;
      taken.push(h); res.push(h);
    }
    return res.sort((a, b) => a.s - b.s);
  }

  function birthYear(v) {
    const t = String(v).trim(); let m;
    if ((m = t.match(/^((?:19|20)\d{2})/))) { const y = +m[1]; return y >= 1930 && y <= 2020 ? y : 0; }
    if ((m = t.match(/^(\d{2})(?=\d{4}$|[.\-\/])/))) { const y = +m[1]; return y <= 15 ? 2000 + y : 1900 + y; }
    return 0;
  }
  const ageBand = (a) => (Math.floor(a / 10) * 10) + '대 ' + (a % 10 <= 3 ? '초반' : a % 10 <= 6 ? '중반' : '후반');

  const personKey = (p) => p.name + '|' + (p.sid || p.sid4 || p.mark || '');
  function pick(list, ctx, vault, word) {
    if (!list || !list.length) return null;
    if (ctx.owner && list.includes(ctx.owner)) return { p: ctx.owner };
    if (list.length < 2) return { p: list[0] };
    const pf = vault.prefer; if (pf) { const q = (word && pf[word] && list.find((p) => personKey(p) === pf[word])) || list.find((p) => pf[p.name] === personKey(p)); if (q) return { p: q }; }
    return { p: list[0], amb: list.map((p) => p.id) };
  }

  function detectPeople(text, vault, ctx, I, add, each) {
    const o = vault.opts;
    const after = (e) => text.slice(e, e + 14);
    const reJ = new RegExp('^' + JOSA + '(?![' + H + '])'), reHT = new RegExp('^' + HON_TIGHT), reHN = new RegExp('^' + HON_NOUN);
    const bound = (e) => !isHangul(text[e] || ' ');
    const right = (e) => { const a = after(e); return bound(e) ? (reHT.test(a) ? 'hon' : reHN.test(a) ? 'noun' : 'end') : reHT.test(a) ? 'hon' : reHN.test(a) ? 'noun' : reJ.test(a) ? 'josa' : /^이(?=가|는|를|도|한테|랑|의|네)/.test(a) ? 'josa' : ''; };
    const person = (s, e, p, level, extra) => add({ s, e, type: 'person', value: text.slice(s, e), person: p, level, pr: 65, ...extra });

    // 6-1) "15기1반_홍길동_4821" 형태(카톡 저장 이름)
    each(new RegExp(RE_COHORT_NAME.source, 'g'), (m) => {
      const nm = m[3]; const list = I.byName.get(nm);
      const strict = /[_]/.test(m[0]) || m[5];
      if (!list && !(strict || (N.scoreName(nm) >= 7 && !N.isCommonWord(nm)))) return;
      if (!list && /^(?:교육생|수료생|학생|합격|모집|입학|졸업|과정|캠퍼스|서울|부산|부울경|광주|대전|구미)/.test(nm)) return;
      const c = m.index + m[0].indexOf(nm);
      if (strict) add({ s: m.index, e: m.index + m[0].length, type: 'person', value: m[0], level: 'sure', pr: 78, mk: { name: nm, mark: m[4], sid4: m[5], role: 'student' } });
      else add({ s: c, e: c + nm.length + (m[4] ? m[4].length : 0), type: 'person', value: nm + (m[4] || ''), level: 'sure', pr: 66, mk: { name: nm, mark: m[4], role: 'student' } });
    });

    // 6-2) 명단에 있는 이름 (성까지)
    if (I.reLong) {
      each(I.reLong, (m) => {
        const s = m.index; let e = s + m[0].length; const L = text[s - 1], pk = pick(I.byName.get(m[0]), ctx, vault, m[0]);
        const mk = (pk.p.mark && text.startsWith(pk.p.mark, e)) ? pk.p.mark.length : /^[A-Z0-9](?![A-Za-z0-9])/.test(text.slice(e, e + 2)) && (I.byName.get(m[0]).some((x) => x.mark === text[e])) ? 1 : 0;
        if (mk) { const q = I.byName.get(m[0]).find((x) => x.mark === text.slice(e, e + mk)); if (q) { pk.p = q; pk.amb = false; } e += mk; }
        const r = right(e);
        if (L && isHangul(L) && !r) { add({ s, e, type: 'person', value: m[0], person: pk.p, level: 'maybe', pr: 20, why: '낱말 속 글자일 수 있음' }); return; }
        person(s, e, pk.p, 'sure', { amb: pk.amb, roster: 1 });
      });
      each(I.reSpaced, (m) => { if (!/\s/.test(m[0]) || /\n/.test(m[0])) return; const nm = m[1].replace(/\s/g, ''); const pk = pick(I.byName.get(nm), ctx, vault); if (pk && right(m.index + m[0].length)) person(m.index, m.index + m[0].length, pk.p, 'sure', { amb: pk.amb, roster: 1 }); });
    }
    if (I.reShort) each(I.reShort, (m) => {
      const s = m.index, e = s + m[0].length, r = right(e), pk = pick(I.byName.get(m[0]), ctx, vault);
      if (!r) return;
      const cw = N.W2.has(m[0]) || m[0] === '이진';
      const strong = r === 'hon' || (!cw && (r === 'noun' || pk.p === ctx.owner));
      person(s, e, pk.p, strong ? 'sure' : cw ? 'maybe' : 'likely', { amb: pk.amb, roster: 1, why: '두 글자 이름' });
    });
    if (I.reOdd) each(I.reOdd, (m) => { const pk = pick(I.byName.get(m[0]) || [...I.byName.entries()].filter(([k]) => k.toLowerCase() === m[0].toLowerCase()).map(([, v]) => v)[0], ctx, vault); if (pk) person(m.index, m.index + m[0].length, pk.p, 'sure', { roster: 1 }); });

    // 6-3) 성을 뺀 이름 ("길동님", "길동이가")
    if (I.reGiven) each(I.reGiven, (m) => {
      const g = m[0], s = m.index; let e = s + g.length; const list = I.byGiven.get(g), pk = pick(list, ctx, vault, g);
      const commonWord = N.W2.has(g) || /^(?:지원|수정|유진|이상|정도|현재|기록|주의|소리|하나|나라|보라|사랑|민주|정상|기본|우리|한글|가을|아름|이슬|바다|하늘|새벽|미소|예지|은혜|지혜|다운|시원|지수|재미|세상|성공|시작|진행|주말|이해|한결|해결|미래|기쁨|소망|온유|영광|찬양|로운|다솜|태양|보배)$/.test(g);
      const r = right(e), tail = after(e);
      if (!r) return;
      if (r === 'josa' && /^이(?=가|는|를|도|한테|랑|의|네)/.test(tail)) e += 1; // "길동이가" → "길동이" 까지
      let level;
      if (r === 'hon') level = 'sure';
      else if (r === 'noun') { if (commonWord && !/^(?:교육생|수료생|학생|프로|컨설턴트|강사|멘토)/.test(tail)) return; level = commonWord ? 'maybe' : 'sure'; }
      else if (commonWord) return;
      else if (pk.p === ctx.owner) level = 'sure';
      else level = r === 'josa' ? 'likely' : 'likely';
      if (level === 'likely' && list.length > 6) return;
      person(s, e, pk.p, level, { amb: pk.amb, given: 1, pr: 55, why: '성을 뺀 이름' });
    });

    if (o.guess) {
      each(RE_NIM, (m) => {
        const g = m[1], s = m.index; if (I.byGiven.has(g) || I.known.has(g) || NOT_NIM.has(g) || N.ROLE.has(g)) return;
        const list = I.guessGiven.get(g), pl = N.scoreName('김' + g), ok = list || (pl >= 7 && !N.W2.has(g));
        if (!ok && pl < 4 && N.isCommonWord(g)) return;
        const x = { s, e: s + 2, type: 'person', value: g, level: ok ? 'sure' : 'likely', pr: 54, given: 1, why: '호칭이 붙은 이름' };
        if (list) x.person = list[0]; else x.mk = { name: g, role: 'student', guess: 1 }; add(x);
      });
      const FREE = /^(?:지호|성호|민호|준호|진호)$/, both = (g) => BOTH.has(g), notG = (g) => !FREE.test(g) && !both(g) && (N.W2.has(g) || NOT_NIM.has(g) || NOT_GIVEN.has(g) || N.ROLE.has(g)), had = (g) => I.byGiven.has(g) || I.known.has(g);
      const call = (g, s, e, level) => { const list = I.guessGiven.get(g), x = { s, e, type: 'person', value: g, level: list ? 'likely' : level, pr: level === 'maybe' && !list ? 18 : 50, given: 1, why: '성 없이 부른 이름' }; if (list) x.person = list[0]; else x.mk = { name: g, role: 'other', guess: 1 }; add(x); };
      each(RE_CALL_I, (m) => {
        const g = m[1], q = N.scoreName('김' + g), loose = /^(?:랑|네)/.test(m[2]); if (had(g) || !hasJong(g[1]) || q < 5 || NOT_NIM.has(g) || N.ROLE.has(g)) return;
        if (loose ? notG(g) : NOT_GIVEN.has(g) && !both(g)) return; call(g, m.index, m.index + 3, q >= 7 && !N.W2.has(g) && !(loose && both(g)) ? 'likely' : 'maybe');
      });
      each(RE_CALL_KIN, (m) => { const g = m[1], q = N.scoreName('김' + g); const tight = text[m.index + 2] === '형'; if (had(g) || q < (tight ? 7 : 5) || notG(g) || (tight && both(g))) return; call(g, m.index, m.index + 2, q >= 7 && !tight ? 'likely' : 'maybe'); });
      each(RE_CALL_NOUN, (m) => { const g = m[1], q = N.scoreName('김' + g); if (had(g) || q < 7 || notG(g)) return; call(g, m.index, m.index + 2, q >= 9 && !both(g) ? 'likely' : 'maybe'); });
      each(RE_CALL_V, (m) => { const g = m[1], q = N.scoreName('김' + g), p = RE_P.test(m[2]); if (had(g) || (hasJong(g[1]) && !p) || q < 7 || notG(g) || (both(g) && !RE_PERSONAL.test(m[2]))) return; call(g, m.index, m.index + 2, q >= 9 && !both(g) ? 'likely' : 'maybe'); });
      if (I.guessGiven.size) each(/(?<![가-힣])([가-힣]{2})이(?=(?:가|는|랑|한테|도|를|네)(?![가-힣]))/g, (m) => { const list = I.guessGiven.get(m[1]); if (!list || N.W2.has(m[1])) return; add({ s: m.index, e: m.index + 3, type: 'person', value: m[1], person: list[0], level: 'likely', pr: 53, given: 1, why: '성을 뺀 이름' }); });
    }

    if (ctx.cell === 2 || /\t/.test(text)) each(/(?:^|[\t\n])"?([가-힣]{2})(?="?(?:[\t\n]|$))/g, (m) => {
      const nm = m[1]; if (I.known.has(nm) || N.ROLE.has(nm) || N.W2.has(nm) || N.isCommonWord(nm) || !N.isSurname(nm[0])) return 1;
      const s = m.index + m[0].indexOf(nm); add({ s, e: s + 2, type: 'person', value: nm, level: 'maybe', pr: 19, mk: { name: nm, role: 'student' }, why: '두 글자 이름만 든 칸일 수 있음' }); return 1;
    });
    if (ctx.cell || /\t/.test(text)) each(/(?:^|[\t\n])"?([가-힣]{3,4})([A-Za-z0-9]?)(?="?(?:[\t\n]|$))/g, (m) => {
      const nm = m[1]; if (I.known.has(nm) || N.ROLE.has(nm) || N.isCommonWord(nm) || (nm.length === 4 && !N.SUR_2SYL.has(nm.slice(0, 2))) || !N.isSurname(nm[0]) || N.scoreName(nm) < (ctx.cell === 1 ? 5 : 4)) return 1;
      const s = m.index + m[0].indexOf(nm); add({ s, e: s + nm.length + m[2].length, type: 'person', value: nm + m[2], level: ctx.cell === 1 ? (N.scoreName(nm) >= 7 ? 'likely' : 'maybe') : N.scoreName(nm) >= 7 ? 'sure' : 'likely', pr: 51, mk: { name: nm, mark: m[2], role: 'student' }, why: '이름만 든 칸' }); return 1;
    });

    // 6-4) "이름: ○○○", "저는 ○○○입니다", "○○○ 드림"
    const mkRole = (lab) => (/컨설|멘토|강사|담당|상담자/.test(lab) ? 'staff' : /보호자|추천인|예금주|대표자|팀장|팀원|참석자|발표자|작성자/.test(lab) ? 'other' : 'student');
    each(RE_LABEL_NAME, (m) => {
      const raw = m[3], nm = raw.replace(/\s/g, ''); if (I.known.has(nm)) return;
      if (N.ROLE.has(nm) || N.scoreName(nm) < 4 || (nm.length === 2 && N.W2.has(nm))) return;
      if (nm.length > 4 && !N.SUR_2SYL.has(nm.slice(0, 2))) return;
      const s = m.index + m[1].length + m[2].length;
      add({ s, e: s + raw.length + m[4].length, type: 'person', value: raw + m[4], level: 'sure', pr: 64, mk: { name: nm, mark: m[4], role: mkRole(m[1]) } });
    });
    each(RE_DOC_NAME, (m) => { const nm = m[1] || m[2]; if (!nm || I.known.has(nm) || N.ROLE.has(nm) || N.scoreName(nm) < 3 || N.isCommonWord(nm) || (nm.length === 2 && N.W2.has(nm))) return; const s = m.index + m[0].indexOf(nm); add({ s, e: s + nm.length, type: 'person', value: nm, level: N.scoreName(nm) >= 6 ? 'sure' : 'likely', pr: 62, mk: { name: nm, role: 'student' }, why: '문서 제목에 있는 이름' }); });
    each(RE_LABEL_EN, (m) => { const s = m.index + m[1].length; add({ s, e: s + m[2].length, type: 'person', value: m[2], level: 'sure', pr: 64, mk: { name: m[2].trim(), role: 'student' }, en: 1 }); });
    if (o.guess) {
      each(RE_IAM, (m) => { const nm = m[2]; if (I.known.has(nm) || N.ROLE.has(nm) || N.scoreName(nm) < 5 || N.W2.has(nm)) return; const s = m.index + m[1].length; add({ s, e: s + nm.length, type: 'person', value: nm, level: N.isCommonWord(nm) ? 'maybe' : 'sure', pr: 63, mk: { name: nm, role: /컨설턴트/.test(m[1]) ? 'staff' : 'student' } }); });
      each(RE_SIGN, (m) => { const nm = m[1]; if (I.known.has(nm) || N.scoreName(nm) < 5 || N.isCommonWord(nm)) return; const s = m.index + m[0].lastIndexOf(nm); add({ s, e: s + nm.length, type: 'person', value: nm, level: 'sure', pr: 63, mk: { name: nm, role: 'other' } }); });

      // 6-5) 명단에 없는 이름 추정
      each(RE_CAND, (m) => {
        const run = m[1]; const s = m.index;
        for (const L of (N.SUR_2SYL.has(run.slice(0, 2)) ? [4, 3] : [3])) {
          const nm = run.slice(0, L); if (nm.length < L || /요$/.test(nm)) continue; // '오세요·마세요'
          if (I.known.has(nm)) return;
          const sc = N.scoreName(nm); if (sc < 5) continue;
          const e = s + L, r = right(e); if (!r) continue;
          const role = roleFromRight(after(e));
          if (N.ROLE.has(nm)) return;
          let level = null;
          if (r === 'hon') level = sc >= 6 && !N.W3.has(nm) ? 'sure' : sc >= 5 ? 'likely' : null;
          else if (r === 'noun') {
            if (N.W3.has(nm) || (N.isCommonWord(nm) && !N.G2_A.has(nm[2])) || (N.isCommonWord(nm) && /[한할된인는]/.test(nm[2]))) return;
            level = sc >= 7 && !N.isCommonWord(nm) ? 'sure' : 'likely';
          } else {
            if (N.isCommonWord(nm)) return;
            const z = nm[2], af = after(e);
            if (z === '하' && /^(?:고|며|면|는|도|라|였|여|지|기|게|시|신|세|던|거|겠|자|나|네|니)/.test(af)) return;
            if (/[리하지기이]/.test(z) && /^는/.test(af)) return;
            const near = /[,·、\/]\s?$/.test(text.slice(Math.max(0, s - 3), s)) || /^\s?[,·、\/]\s?[가-힣]{3}(?![가-힣])/.test(after(e));
            if (sc >= 7 || (near && sc >= 6) || /^(?:이?랑|이?한테|에게|께서?|이(?=가|는))/.test(after(e)) && sc >= 6) level = 'likely';
            else if (sc >= 6) level = 'maybe';
          }
          if (!level) return;
          add({ s, e, type: 'person', value: nm, level, pr: level === 'sure' ? 52 : 35, mk: { name: nm, role, guess: level !== 'sure' }, why: '이름으로 보이는 낱말' });
          return;
        }
      });
      each(RE_EN_NAME, (m) => { const w = m[0].split(/[,\s]+/), sFirst = new RegExp('^' + EN_SUR + '$').test(w[0]), giv = (sFirst ? w.slice(1) : w.slice(0, -1)).join('-'); add({ s: m.index, e: m.index + m[0].length, type: 'person', value: m[0], level: RE_ROMAN.test(giv) ? 'likely' : 'maybe', pr: 25, mk: { name: m[0], role: 'other', guess: 1 }, en: 1, why: '영문 이름으로 보임' }); });
    }
    // 6-6) 명단에 있는 사람의 영문 이름
    if (/[A-Za-z]{2}/.test(text)) {
      const R = romanIdx(vault); if (R.length) {
        const cache = I.romanCache || (I.romanCache = new Map());
        each(/(?<![A-Za-z@.\/_\-])[A-Za-z]{1,12}(?:[-,\s]{1,2}[A-Za-z]{1,12}){0,2}(?![A-Za-z@_])/g, (m) => {
          const parts = [...m[0].matchAll(/[A-Za-z]+/g)]; let done = -1;
          for (let i = 0; i < parts.length; i++) for (let j = parts.length - 1; j >= i; j--) {
            if (i <= done) continue; const a = parts[i].index, b = parts[j].index + parts[j][0].length, w = m[0].slice(a, b); if (/\n/.test(w) || w.length < 4) continue;
            let q = cache.get(w); if (q === undefined) { const cap = /^[A-Z]/.test(w); const f = cap || i !== j || /^[a-z]{6,}$/.test(w) ? R.filter((x) => x.full.test(w)) : []; const g = !f.length && cap && i === j && w.length >= 4 ? R.filter((x) => x.given && x.given.test(w)) : []; q = f.length ? { l: f, lv: cap ? 'sure' : 'likely' } : g.length && g.length <= 3 ? { l: g, lv: 'likely' } : null; cache.set(w, q); }
            if (!q) continue; const pk = pick(q.l.map((x) => x.p), ctx, vault, w); done = j;
            add({ s: m.index + a, e: m.index + b, type: 'person', value: w, person: pk.p, level: q.lv, pr: 58, amb: pk.amb, en: 1, why: '명단에 있는 사람의 영문 이름' }); break;
          }
          if (parts.length > 1) return parts[1].index;
        });
      }
    }
  }
  function roleFromRight(a) {
    if (/^\s?(?:교육생|수료생|학생|지원자|후보자)/.test(a)) return 'student';
    if (/^\s?(?:컨설턴트|컨설|강사|코치|멘토|프로)/.test(a)) return 'staff';
    return 'other';
  }

  /* ───────── 바꾸기 ───────── */
  // 반환 {segs:[{t, type?, orig?, level?, person?}], text}
  function mask(text, vault, ctx) {
    text = String(text == null ? '' : text);
    const hits = detect(text, vault, ctx);
    const segs = []; let pos = 0;
    for (const h of hits) {
      if (h.level === 'maybe') { // 가리지 않고 표시만
        if (h.s > pos) segs.push({ t: text.slice(pos, h.s) });
        segs.push({ t: text.slice(h.s, h.e), type: h.type, maybe: 1, orig: h.value, why: h.why });
        pos = h.e; continue;
      }
      if (h.s > pos) segs.push({ t: text.slice(pos, h.s) });
      let tok, person = null;
      if (h.type === 'person') {
        person = h.person || addPerson(vault, { ...h.mk, src: 'text' });
        if (vault.my.includes(person.name) && person.role !== 'staff' && !person.no) person.role = 'staff';
        tok = personToken(vault, person);
      } else if (h.out) tok = h.out;
      else if (h.type === 'sid') { const p = idx(vault).bySid.get(h.value); tok = p ? '[' + personToken(vault, p) + ' 학번]' : entToken(vault, 'sid', h.value); }
      else if (h.type === 'address') tok = (h.region ? h.region + ' ' : '') + entToken(vault, 'address', h.value);
      else tok = entToken(vault, h.type, h.value);
      segs.push({ t: tok, type: h.type, orig: h.value, level: h.level, person: person ? person.id : 0, amb: h.amb || 0, given: h.given ? 1 : 0, why: h.why, en: h.en });
      pos = h.e;
      const jf = fixJosa(tok, text.slice(pos, pos + 8));
      if (jf.cut) { segs.push({ t: jf.add }); pos += jf.cut; }
    }
    if (pos < text.length) segs.push({ t: text.slice(pos) });
    return { segs, text: segs.map((x) => x.t).join('') };
  }

  /* ───────── 되돌리기 ───────── */
  const COUNT_AFTER = /^\s?(?:여\s?)?(?:명|인(?![가-힣])|차(?![가-힣])|기(?![가-힣])|반(?![가-힣])|회(?![가-힣])|번째|주차|개(?![가-힣])|팀|개월|시간|분(?![가-힣])|년|월|일(?![가-힣])|단계|위(?![가-힣]))/;
  function restore(text, vault, opt) {
    opt = opt || {}; text = String(text == null ? '' : text);
    const byTok = new Map();
    for (const p of vault.people) if (p.no) byTok.set(ROLE_LABEL[p.role] + p.no, p);
    const labels = Object.values(ROLE_LABEL).join('|'), ents = Object.keys(TYPES).filter((k) => TYPES[k].token);
    const entByLabel = {}; for (const k of ents) entByLabel[TYPES[k].token] = k;
    const re = new RegExp('\\[(' + labels + ')\\s?0*(\\d{1,4})\\s?학번\\]|\\[?(' + labels + ')(\\s?)(0*)(\\d{1,4})(\\]?)(?!\\d)|\\[(' + Object.keys(entByLabel).join('|') + ')\\s?0*(\\d{1,4})\\]|(?<![가-힣])(' + Object.keys(entByLabel).join('|') + ')(\\d{1,4})(?![\\d가-힣])', 'g');
    const segs = []; let pos = 0, n = 0; const unknown = new Set(); let m;
    const push = (t, s, e, x) => { if (t || x) segs.push({ t, s, e, ...x }); };
    while ((m = re.exec(text))) {
      let out = null, kind = 'person';
      const e = m.index + m[0].length;
      if (m[1]) { const p = byTok.get(m[1] + +m[2]); out = p && p.sid ? p.sid : null; kind = 'sid'; }
      else if (m[3]) {
        const p = byTok.get(m[3] + +m[6]);
        if ((m[4] || !m[5]) && COUNT_AFTER.test(text.slice(e, e + 6)) && !m[7]) continue; // "교육생 3명"
        if (m[4] && !m[5] && !p) continue;
        if (p) out = opt.given && /^[가-힣]{3,5}$/.test(p.name) ? N.givenOf(p.name) : p.name + (opt.mark && p.mark ? p.mark : '');
      } else { const lab = m[8] || m[10], no = +(m[9] || m[11]); const k = entByLabel[lab]; const x = (vault.ents[k] || []).find((y) => y.no === no); if (x) out = x.v; else if (m[10]) continue; kind = k; }
      if (out == null) { unknown.add(m[0]); continue; }
      push(text.slice(pos, m.index), pos, m.index); push(out, m.index, e, { type: kind, tok: m[0], rep: 1 }); pos = e; n++;
      const jf = fixJosa(out, text.slice(pos, pos + 8));
      if (jf.cut) { push(jf.add, pos, pos + jf.cut, { rep: 1 }); pos += jf.cut; }
      re.lastIndex = Math.max(re.lastIndex, pos);
    }
    push(text.slice(pos), pos, text.length);
    return { segs, text: segs.map((x) => x.t).join(''), count: n, unknown: [...unknown] };
  }

  /* ───────── 남은 개인정보 점검 ───────── */
  function leakCheck(text, vault) {
    const I = idx(vault), found = [], o = vault.opts;
    const keep = new Set([...vault.keep, ...Object.keys(vault.decide).filter((k) => vault.decide[k] === 'keep')]);
    const seen = (type, v) => { if (!keep.has(v) && !found.some((x) => x.v === v)) found.push({ type, v }); };
    if (o.person && I.reLong) {
      I.reLong.lastIndex = 0; let m;
      while ((m = I.reLong.exec(text))) {
        const L = text[m.index - 1] || ' ', R = text.slice(m.index + m[0].length, m.index + m[0].length + 8);
        const insideWord = isHangul(L) && isHangul(R[0] || ' ') && !new RegExp('^(?:' + JOSA + '|' + HON_TIGHT + '|' + HON_NOUN + ')').test(R);
        if (!insideWord) seen('person', m[0]);
      }
    }
    if (o.person && I.reGiven) { I.reGiven.lastIndex = 0; let m; while ((m = I.reGiven.exec(text))) if (/^\s?(?:님|씨|쌤)(?![가-힣]{2})/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 5)) && !NOT_NIM.has(m[0])) seen('person', m[0]); }
    const scan = (type, re, map) => { re.lastIndex = 0; let m; while ((m = re.exec(text))) { if (map && !map(m)) continue; seen(type, m[0]); } };
    if (o.phone) { scan('phone', RE_PHONE); scan('phone', RE_TEL); }
    if (o.email) scan('email', RE_EMAIL);
    if (o.rrn) scan('rrn', RE_RRN);
    if (o.link) scan('link', RE_SITE);
    if (o.sid && I.bySid.size) scan('sid', /(?<![\dA-Za-z])[A-Za-z]{0,2}\d{5,12}(?!\d)/g, (m) => I.bySid.has(m[0]));
    return found;
  }

  function sensitive(text) {
    const out = []; SENSITIVE.lastIndex = 0; let m;
    while ((m = SENSITIVE.exec(text))) {
      if (/^장애/.test(m[0]) === false && /장애$/.test(m[0]) && /대응|처리|복구|발생/.test(text.slice(m.index, m.index + 14))) continue;
      const s = Math.max(text.lastIndexOf('\n', m.index), text.lastIndexOf('. ', m.index), text.lastIndexOf('? ', m.index), text.lastIndexOf('! ', m.index)) + 1;
      let e = text.slice(m.index).search(/[.?!](?=\s|$)|\n/); e = e < 0 ? text.length : m.index + e + 1;
      if (out.length && out[out.length - 1].s === s) { out[out.length - 1].words.push(m[0]); continue; }
      out.push({ s, e, words: [m[0]], text: text.slice(s, e).trim() });
    }
    return out;
  }

  /* ───────── 카카오톡 대화 ───────── */
  const KP_PC = /^\[([^\]\n]{1,40})\] \[(오전|오후) ?(\d{1,2}):(\d{2})\] ?(.*)$/;
  const KP_MO = /^(\d{4})[.년]\s?(\d{1,2})[.월]\s?(\d{1,2})[.일]\s?(오전|오후)?\s?(\d{1,2}):(\d{2}),\s?(.{1,40}?)\s:\s?(.*)$/;
  const KP_DAY = /^-{3,}\s*(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일\s*(\S*)\s*-{3,}\s*$|^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일\s*(\S요일)(?:\s*(?:오전|오후)\s*\d{1,2}:\d{2})?\s*$/;
  const KP_MODAY = /^(\d{4})\.\s?(\d{1,2})\.\s?(\d{1,2})\.\s?(?:(?:오전|오후)\s?\d{1,2}:\d{2})?\s*$/;
  const KP_TITLE = /^(.{1,60}?) ?님과 (?:카카오톡 )?대화\s*$/;
  const KP_SYS = /^(?:.{1,40}님이 (?:들어왔|나갔|나가셨|.{1,40}님을 초대).*|.{1,40}님을 (?:내보냈|초대했).*|채팅방 관리자가 메시지를 가렸습니다\.?|삭제된 메시지입니다\.?|저장한 날짜 ?: ?.*)$/;
  const KP_MEDIA = /^(?:사진(?: \d+장)?|동영상|이모티콘|음성메시지|보이스톡(?: 해요.*| 취소| 부재중.*| .*)?|페이스톡(?:.*)?|그룹콜.*|통화 .*|연락처|지도: .*|샵검색: .*|선물: .*|투표: .*|일정: .*|캡처한 사진|라이브톡.*)$/;
  function parseKakao(text) {
    const lines = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n');
    let title = '', date = '', cur = null, hit = 0; const msgs = [];
    const mk = (y, mo, d, w) => `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` + (w ? ` (${w[0]})` : '');
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; let m;
      if ((m = l.match(KP_PC))) { cur = { who: m[1].trim(), date, text: m[5] }; msgs.push(cur); hit++; continue; }
      if ((m = l.match(KP_MO))) { cur = { who: m[7].trim(), date: mk(m[1], m[2], m[3]), text: m[8] }; msgs.push(cur); hit++; continue; }
      if ((m = l.match(KP_DAY))) { date = m[1] ? mk(m[1], m[2], m[3], m[4]) : mk(m[5], m[6], m[7], m[8]); cur = null; continue; }
      if (KP_MODAY.test(l)) { cur = null; continue; }
      if (i < 4 && (m = l.match(KP_TITLE))) { title = m[1].trim(); continue; }
      if (KP_SYS.test(l)) { cur = null; continue; }
      if (cur) cur.text += '\n' + l; else if (l.trim()) msgs.push({ who: '', date, text: l });
    }
    if (hit < 2) return null;
    return { title, msgs, people: [...new Set(msgs.map((x) => x.who).filter(Boolean))] };
  }
  function maskKakao(text, vault, ctx) {
    const k = parseKakao(text); if (!k) return null; const from = (ctx && ctx.from) || '', to = (ctx && ctx.to) || '';
    const days = [...new Set(k.msgs.map((m) => m.date.slice(0, 10)).filter(Boolean))];
    const o = vault.opts, who = new Map(), I0 = idx(vault);
    const parse = (raw) => parseNameCell(raw) || { name: raw, mark: '' };
    const titleP = k.title ? parse(k.title) : null;
    const isMine = (raw) => vault.my.some((n) => raw === n || raw.includes(n));
    const others = k.people;
    for (const raw of others) {
      const q = parse(raw), known = (I0.byName.get(q.name) || [])[0];
      let role = isMine(raw) ? 'staff' : known ? known.role : (titleP && titleP.name === q.name) || q.sid4 || /\d{1,2}\s?기/.test(raw) ? 'student' : (titleP || others.some((x) => x !== raw && (/\d{1,2}\s?기/.test(x) || (I0.byName.get(parse(x).name) || []).some((p) => p.role === 'student')))) && others.length === 2 ? 'staff' : 'other';
      if (role === 'other' && others.length === 2 && known && known.role === 'other') role = 'other';
      const p = addPerson(vault, { ...q, role, src: 'kakao' });
      if (p.role === 'other' && role !== 'other' && !p.no) p.role = role;
      if (raw !== p.name && !(p.alias || []).includes(raw) && raw.length >= 2) { (p.alias = p.alias || []).push(raw); touch(vault); }
      who.set(raw, p);
    }
    if (titleP && !who.has(k.title)) { const p = addPerson(vault, { ...titleP, role: 'student', src: 'kakao' }); who.set(k.title, p); }
    const students = [...who.values()].filter((p) => p.role === 'student');
    const owner = students.length === 1 ? students[0] : null;
    { const pre = k.msgs.filter((m) => { const d = m.date.slice(0, 10); return !(d && ((from && d < from) || (to && d > to))); }).map((m) => m.text).join('\n'); learnHits(detect(pre, vault, { owner }), vault); }
    const segs = []; let lastDate = null, lastWho = null, dropped = 0, used = 0;
    const nl = () => { if (segs.length) segs.push({ t: '\n' }); };
    for (const m of k.msgs) {
      const dy = m.date.slice(0, 10); if (dy && ((from && dy < from) || (to && dy > to))) continue;
      let body = m.text.replace(/\s+$/, ''); used++;
      if (o.kakaoClean) {
        if (KP_MEDIA.test(body.trim())) { dropped++; continue; }
        const f = body.match(/^파일: (.*)$/); if (f) { body = '(파일을 보냄' + (/\.(\w{2,5})$/.test(f[1]) ? ': ' + RegExp.$1 : '') + ')'; }
      }
      if (!body.trim()) continue;
      if (m.date && m.date !== lastDate) { nl(); if (segs.length) segs.push({ t: '\n' }); segs.push({ t: '■ ' + m.date }); lastDate = m.date; lastWho = null; }
      const p = who.get(m.who), res = mask(body, vault, { owner });
      if (o.kakaoClean && m.who && m.who === lastWho) { segs.push({ t: '\n  ' }); }
      else { nl(); if (p) { segs.push({ t: personToken(vault, p), type: 'person', orig: m.who, level: 'sure', person: p.id, sender: 1 }, { t: ': ' }); } }
      segs.push(...res.segs); lastWho = m.who;
    }
    return { segs, text: segs.map((x) => x.t).join(''), kakao: { count: k.msgs.length, used, people: who.size, dropped, days } };
  }

  // 찾은 이름을 미리 익힌다. 성까지 있는 이름을 먼저 올려 '도담님'과 '서도담'이 같은 가명을 받게 한다
  function learnHits(hits, vault) {
    const L = hits.filter((h) => h.type === 'person' && h.mk && h.level !== 'maybe').sort((a, b) => (a.given || 0) - (b.given || 0));
    for (const h of L) { if (h.given) { const I = idx(vault); if (I.guessGiven.has(h.mk.name) || I.byGiven.has(h.mk.name)) continue; } addPerson(vault, { ...h.mk, src: 'text' }); }
  }

  /* ───────── 글 한 덩어리 처리 ───────── */
  function convertText(text, vault, ctx) {
    text = String(text || '').replace(/\r\n?/g, '\n');
    const k = maskKakao(text, vault, ctx);
    if (k) return k;
    learnFromTsv(text, vault);
    // 두 번 돌려서, 뒤에서 알게 된 이름이 앞쪽 글에도 적용되게 한다
    const first = detect(text, vault, ctx);
    learnHits(first, vault);
    const people = first.some((h) => h.amb) ? [] : first.filter((h) => h.type === 'person' && h.level === 'sure').map((h) => h.person || (idx(vault).byName.get((h.mk || {}).name) || [])[0]).filter((p) => p && p.role === 'student');
    const uniq = [...new Set(people)];
    return mask(text, vault, { ...(ctx || {}), owner: (ctx && ctx.owner) || (uniq.length === 1 ? uniq[0] : null) });
  }
  // 엑셀에서 복사해 붙인 표: 이름 열을 알아본다
  function learnFromTsv(text, vault) {
    const rows = text.split('\n').filter((l) => l.includes('\t')).map((l) => l.split('\t')); if (rows.length < 2) return;
    const w = Math.max(...rows.map((r) => r.length));
    for (let c = 0; c < w; c++) {
      const vals = rows.map((r) => (r[c] || '').trim()).filter(Boolean); if (vals.length < 2) continue;
      const head = colType(rows[0][c] || '', vals.slice(1));
      const names = vals.map(parseNameCell).filter((q) => q && /^[가-힣]{2,4}$/.test(q.name) && N.scoreName(q.name) >= 4 && !N.ROLE.has(q.name) && !N.isCommonWord(q.name));
      if (head === 'name' || head === 'staff' || names.length / vals.length >= 0.7) {
        const distinct = new Set(names.map((q) => q.name)).size; if (head !== 'name' && head !== 'staff' && distinct < Math.min(3, names.length)) continue;
        for (const q of names) addPerson(vault, { ...q, role: head === 'staff' ? 'staff' : 'student', src: 'table' });
      }
    }
  }

  /* ───────── 표 ───────── */
  const COL_RULES = [
    ['rrn', /주민(?:등록)?번호/], ['staff', /컨설(?:턴트)?|담당자|강사|멘토|코치|작성자|입력자|확인자|상담자|면접관/],
    ['name', /^(?:.*(?:교육생|학생|수료생|지원자|신청자|표시|성함|한글))?\s*(?:이름|성명|성함)(?:\(.*\))?$|^(?:교육생|수료생|학생|지원자)(?:명)?$/],
    ['sid', /학번|교육생\s?번호|수험\s?번호|사번|회원\s?번호|접수\s?번호|지원\s?번호|^ID$|아이디/i],
    ['phone', /핸드폰|휴대폰|휴대\s?전화|전화|연락처|HP|H\.P|모바일|비상\s?연락/i], ['email', /메일|e-?mail/i],
    ['birth', /생년\s?월일|생일|출생/], ['address', /주소|거주지|우편번호/], ['link', /깃허브|github|블로그|링크|URL|포트폴리오\s?주소|노션/i],
    ['school', /^(?:최종|출신)?\s*학교(?:명)?$|^대학(?:교)?(?:명)?$|출신\s?대/], ['account', /계좌|예금주/],
    ['company', /취업처|취업\s?기업|기업명|회사명?$|합격\s?기업|재직\s?회사|잡매칭/], ['cohort', /^반$|^분반$|^학반$/], ['age', /^(?:만\s?)?나이$|연령/],
  ];
  function colType(header, vals) {
    const h = String(header).replace(/\s+/g, ' ').trim();
    if (h.length <= 24) for (const [t, re] of COL_RULES) if (re.test(h)) { if (t === 'company' && /구분|규모|분류/.test(h)) continue; if (t === 'school' && /구분/.test(h)) continue; if (t === 'staff' && /의견|내용|메모|방법/.test(h)) continue; if (t === 'phone' && /여부|결과|상태|횟수|내용/.test(h)) continue; return t; }
    const v = vals.filter((x) => String(x).trim()).slice(0, 200); if (!v.length || (h && v.length < 2)) return 'text';
    const rate = (f) => v.filter(f).length / v.length;
    if (rate((x) => /^(?:0?1[016789])[-. ]?\d{3,4}[-. ]?\d{4}$/.test(String(x).trim())) > 0.7) return 'phone';
    if (rate((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(x).trim())) > 0.7) return 'email';
    if (rate((x) => /^\d{6}-?[1-8]\d{6}$/.test(String(x).trim())) > 0.7) return 'rrn';
    if (rate((x) => /^(?:19[5-9]\d|200\d|201[0-2])(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/.test(String(x).trim())) > 0.8) return 'birth';
    if (!h && rate((x) => /^(?:0[89]|1\d)[1-9]\d{4}$/.test(String(x).trim())) > 0.8) return 'sid';
    if (!h) { // 제목이 없으면 두 글자 이름이 섞여 있어도 이름 열로 본다
      const q = v.map((x) => parseNameCell(x)).filter((x) => x && /^[가-힣]{2,4}$/.test(x.name) && N.isSurname(x.name[0]) && !N.isCommonWord(x.name) && !N.W2.has(x.name) && !N.ROLE.has(x.name) && (x.name.length === 2 || N.scoreName(x.name) >= 4)), full = q.filter((x) => x.name.length > 2);
      if (full.length && q.length / v.length > 0.75 && new Set(q.map((x) => x.name)).size >= Math.min(3, v.length)) return 'name';
    }
    if (v.length >= 3 || !h) {
      const nm = v.map((x) => parseNameCell(x)).filter((q) => q && /^[가-힣]{2,4}$/.test(q.name) && N.scoreName(q.name) >= (h ? 6 : 4) && (h || (q.name.length > 2 && N.isSurname(q.name[0]))) && !N.isCommonWord(q.name) && !N.ROLE.has(q.name));
      if (nm.length / v.length > 0.75 && new Set(nm.map((q) => q.name)).size >= Math.min(3, h ? 3 : v.length)) return 'name';
    }
    return 'text';
  }
  const COL_LABEL = { name: '교육생 이름', staff: '컨설턴트·담당자', sid: '학번·번호', phone: '전화', email: '이메일', birth: '생년월일', rrn: '주민번호', address: '주소', link: '링크', school: '학교', company: '회사', cohort: '반', age: '나이', account: '계좌', text: '글·그 밖' };
  const COL_DROP = new Set(['sid', 'phone', 'email', 'birth', 'rrn', 'address', 'link', 'account']); // AI에 필요 없는 열은 처음부터 뺀다

  function learnFromTable(vault, header, rows, types) {
    // 표에서 사람 정보를 모아 명단에 올린다(다른 칸·다른 시트에도 적용되게)
    const at = (t) => types.indexOf(t); const cN = at('name'), cS = at('sid'), cP = at('phone'), cE = at('email');
    let n = 0;
    if (cN >= 0) for (const r of rows) {
      const raw = r[cN]; if (!raw) continue;
      const q = parseNameCell(raw); if (!q) continue;
      if (/^[가-힣]+$/.test(q.name) && (N.ROLE.has(q.name) || q.name.length > 5)) continue;
      const before = vault.people.length;
      addPerson(vault, { ...q, sid: cS >= 0 ? r[cS] : '', phone: cP >= 0 ? normPhone(r[cP]) : '', email: cE >= 0 ? r[cE] : '', role: 'student', src: 'table', roster: 1 });
      n += vault.people.length - before;
    }
    types.forEach((t, c) => {
      if (t !== 'staff') return;
      for (const r of rows) { const q = parseNameCell(r[c] || ''); if (q && /^[가-힣]{2,4}$/.test(q.name) && (N.scoreName(q.name) >= 4 || (q.name.length === 3 && N.isSurname(q.name[0]) && !N.isCommonWord(q.name) && !/[됨함중음임정]$/.test(q.name))) && !N.ROLE.has(q.name) && !N.W3.has(q.name) && !(q.name.length === 2 && N.W2.has(q.name))) { const b = vault.people.length; addPerson(vault, { ...q, role: 'staff', src: 'table', roster: 1 }); n += vault.people.length - b; } }
    });
    return n;
  }
  function normPhone(v) { let d = digits(v || ''); if (/^1[016789]\d{7,8}$/.test(d)) d = '0' + d; return d; }

  function ownerOf(vault, row, types) {
    const c = types.indexOf('name'), s = types.indexOf('sid'); if (c < 0 || !row[c]) return null;
    const q = parseNameCell(row[c]); if (!q) return null; const I = idx(vault);
    if (s >= 0 && row[s] && I.bySid.get(String(row[s]).trim())) return I.bySid.get(String(row[s]).trim());
    const list = I.byName.get(q.name) || []; return list.find((p) => (p.mark || '') === (q.mark || '')) || list[0] || null;
  }
  const RE_NOT_PERSON_COL = /전공|학과|학력|직무|직군|직종|직업|분야|지역|거주|근무지|상태|구분|유형|방법|방식|형태|결과|회사|기업|업체|기관|과목|트랙|캠퍼스|요일|종류|분류|등급|평가|여부|사유|기술|언어|자격|단계|현황/;
  const cellKind = (header, named) => (!named ? 2 : RE_NOT_PERSON_COL.test(String(header)) ? 0 : 1);
  // 칸 하나 바꾸기
  function maskCell(raw, type, vault, ctx) {
    const s = String(raw == null ? '' : raw); if (!s.trim()) return { segs: [{ t: s }], text: s };
    const one = (t, ty, person) => ({ segs: [{ t, type: ty, orig: s, level: 'sure', person: person ? person.id : 0 }], text: t });
    const o = ctx && ctx.force ? new Proxy(vault.opts, { get: () => true }) : vault.opts; // 열마다 직접 고른 처리 방법을 우선한다
    if (vault.decide[s] === 'keep') return { segs: [{ t: s }], text: s };
    if (type === 'name' && o.person) {
      const p = ctx.owner || (() => { const q = parseNameCell(s); return q ? (idx(vault).byName.get(q.name) || [])[0] : null; })();
      if (p) return one(personToken(vault, p), 'person', p);
      const r = mask(s, vault, ctx); if (r.text !== s) return r;
      if (/^[가-힣]{2,4}$/.test(s.trim()) && !N.W2.has(s.trim()) && !N.ROLE.has(s.trim())) { const q = addPerson(vault, { name: s.trim(), role: 'student', src: 'table' }); return one(personToken(vault, q), 'person', q); }
      return r;
    }
    if (type === 'staff' && o.person) { const q = parseNameCell(s), p = q && (idx(vault).byName.get(q.name) || []).find((x) => x.role === 'staff') || (q && (idx(vault).byName.get(q.name) || [])[0]); if (p) return one(personToken(vault, p), 'person', p); }
    if (type === 'sid' && o.sid) { const p = ctx.owner && ctx.owner.sid === s.trim() ? ctx.owner : idx(vault).bySid.get(s.trim()); return one(p ? '[' + personToken(vault, p) + ' 학번]' : entToken(vault, 'sid', s.trim()), 'sid', p); }
    if (type === 'phone' && o.phone && digits(s).length >= 8) return one(entToken(vault, 'phone', s, normPhone(s)), 'phone');
    if (type === 'email' && o.email && /@/.test(s)) return one(entToken(vault, 'email', s), 'email');
    if (type === 'birth' && o.birth) { const y = birthYear(s); return one(y ? y + '년생' : '[생년월일 삭제]', 'birth'); }
    if (type === 'rrn') return one('[주민번호 삭제]', 'rrn');
    if (type === 'account' && o.account) return one('[계좌 삭제]', 'account');
    if (type === 'address' && o.address) { const r = s.match(new RegExp('^\\s*(?:\\(?\\d{5}\\)?\\s*)?(' + SIDO + ')')); return one((r ? r[1] + ' ' : '') + entToken(vault, 'address', s), 'address'); }
    if (type === 'link' && o.link) return one(entToken(vault, 'link', s), 'link');
    if (type === 'school' && o.school) return one(entToken(vault, 'school', s), 'school');
    if (type === 'company' && o.company) return one(entToken(vault, 'company', s), 'company');
    if (type === 'cohort' && o.cohort) return one('○', 'cohort');
    if (type === 'age' && o.age) { const a = parseInt(digits(s), 10); return one(a ? ageBand(a) : s, 'age'); }
    return mask(s, vault, ctx);
  }

  return {
    TYPES, ROLE_LABEL, DEFAULT_OPTS, COL_LABEL, COL_DROP, createVault, addPerson, setRole, personKey, romanOf, personToken, entToken, touch, idx,
    detect, mask, convertText, maskKakao, parseKakao, restore, leakCheck, sensitive, fixJosa,
    parseNameCell, colType, cellKind, learnFromTable, ownerOf, maskCell, birthYear, normPhone, N,
  };
});

// 가상 인물·가상 연락처만 사용한다.
const E = require('../src/engine.js');
let pass = 0, fail = 0;
const show = process.argv.includes('-v');
function t(name, input, { gone = [], stay = [], has = [], vault, ctx, restoreTo } = {}) {
  const v = vault || E.createVault();
  const r = E.convertText(input, v, ctx);
  const probs = [];
  for (const g of gone) if (r.text.includes(g)) probs.push('남음: ' + g);
  for (const k of stay) if (!r.text.includes(k)) probs.push('사라짐: ' + k);
  for (const k of has) if (!r.text.includes(k)) probs.push('없음: ' + k);
  if (restoreTo !== undefined) { const b = E.restore(r.text, v); if (b.text !== restoreTo) probs.push('되돌리기 불일치:\n   기대 ' + restoreTo + '\n   실제 ' + b.text); }
  if (probs.length) { fail++; console.log('✗ ' + name + '\n   ' + probs.join('\n   ') + '\n   결과: ' + r.text.replace(/\n/g, '\n         ')); }
  else { pass++; if (show) console.log('✓ ' + name + '\n   ' + r.text.replace(/\n/g, '\n   ')); }
  return { r, v };
}
const roster = (list) => { const v = E.createVault(); for (const [name, sid, phone, mark] of list) E.addPerson(v, { name, sid, phone, mark, role: 'student', roster: 1 }); return v; };

/* 1. 연락처류 */
t('휴대폰 여러 꼴', '연락처는 010-1234-5678, 01098765432, +82 10-2222-3333, 010.4444.5555 입니다.', { gone: ['1234-5678', '98765432', '2222-3333', '4444.5555'], stay: ['연락처는', '입니다.'] });
t('유선·일반 숫자 구분', '사무실 051-123-4567, 매출 1,200,000원, 2026-12-23, 3.5/4.5, 버전 17.0.2, TPS 1200', { gone: ['051-123-4567'], stay: ['1,200,000원', '2026-12-23', '3.5/4.5', '17.0.2', '1200'] });
t('메일·링크', '메일 gildong.hong@example.com / 깃허브 https://github.com/gildong-hong 입니다. 블로그: velog.io/@gildong', { gone: ['gildong'], stay: ['깃허브', '입니다'] });
t('한글이 붙은 링크', '포트폴리오는 https://gildong.notion.site/abc123입니다. 확인 부탁드려요', { gone: ['gildong'], stay: ['입니다. 확인 부탁드려요'] });
t('주민번호·계좌·카드', '주민번호 990101-1234567, 국민은행 123456-01-234567, 카드 1234-5678-1234-5678', { gone: ['1234567', '234567', '5678-1234'], has: ['[주민번호 삭제]', '[계좌 삭제]', '[카드번호 삭제]'] });
t('계좌 아닌 날짜', '우리은행 2026-10-12 면접, 하나은행 2차 면접은 11-20', { stay: ['2026-10-12', '11-20', '우리은행'] });
t('비밀번호·키', '비밀번호: abcd1234! / DB_PASSWORD 는 별도. api key = sk-abcdefghijklmnop1234', { gone: ['abcd1234!', 'sk-abcdef'] });
t('비밀번호 설명문은 유지', '비밀번호는 BCrypt로 암호화했고 password: string 타입입니다', { stay: ['BCrypt로 암호화', 'password: string'] });
t('생년월일', '생년월일: 1999.03.15 / 생일 990315 / 99.03.15생 / 1999년 3월 15일생', { gone: ['03.15', '990315', '3월 15일'], has: ['1999년생'] });
t('생일 아닌 날짜', '2024.03.02 ~ 2024.12.20 교육 과정, 2025년 7월 1일 입과', { stay: ['2024.03.02', '2024.12.20', '2025년 7월 1일'] });
t('주소', '주소: 부산광역시 해운대구 센텀중앙로 97, 101동 1203호\n거주는 부산 남구 용호동이고 부산 근무 희망', { gone: ['센텀중앙로', '1203호', '용호동'], stay: ['부산 근무 희망'] });
t('주소 아닌 것', '서울 근무 가능, 경로 3개 비교, 2번으로 10분, 진로 1순위, 대로변', { stay: ['서울 근무 가능', '경로 3개 비교', '2번으로 10분', '진로 1순위'] });
t('학교', '부산대학교 컴퓨터공학과 졸업, 부경대 재학, 동아대 출신, KAIST 석사', { gone: ['부산대', '부경대', '동아대', 'KAIST'], stay: ['컴퓨터공학과 졸업', '재학', '출신', '석사'] });
t('학교 아닌 것', '시대와 세대, 현대 면접, 20대 후반, 최대 처리량, 기대 효과, 4년제 대학교 졸업, 지방대학교, 확대 적용, 상대 평가, 우대 사항, 연대기', { stay: ['시대와 세대', '현대 면접', '20대 후반', '최대 처리량', '기대 효과', '4년제 대학교', '지방대학교', '확대 적용', '상대 평가', '우대 사항', '연대기'] });
t('학번 라벨', '학번: 1512345, 수험번호 A-20261234', { gone: ['1512345', '20261234'] });

/* 2. 이름: 명단 없이 */
t('라벨 이름', '이름: 홍길동\n성명 : 한 가 온\n지원자명: 남궁솔', { gone: ['홍길동', '한 가 온', '남궁솔'] });
t('존칭 이름', '오늘 서도담님과 상담했고 한지민 교육생도 참석. 배시온 학생은 결석', { gone: ['서도담', '한지민', '배시온'], stay: ['오늘 ', '상담했고', '결석'] });
t('자기소개', '안녕하세요. 저는 문다온입니다. 백엔드 개발자를 희망합니다.', { gone: ['문다온'], stay: ['백엔드 개발자를 희망합니다', '안녕하세요'] });
t('일반 낱말 보존', '이력서와 자소서의 지원동기를 수정했고, 전공자 우대 조건을 정리했다. 최종 면접은 정보처리기사 가산점이 있다. 한국전력 인턴 지원은 이번 주까지다. 사용자 인증과 이미지 업로드, 성능 최적화를 담당했다. 안정적인 서비스 운영을 위해 노력했다.', { stay: ['이력서와 자소서의 지원동기를 수정했고', '전공자 우대 조건을 정리했다', '최종 면접은 정보처리기사', '한국전력 인턴 지원은 이번 주까지다', '사용자 인증과 이미지 업로드, 성능 최적화를 담당했다', '안정적인 서비스 운영을 위해 노력했다'] });
t('역할 낱말 보존', '지원자님, 담당자님께 문의하세요. 선생님과 팀장님, 고객님 응대. 우수한 학생과 성실한 교육생이 많다. 신입 사원 대상', { stay: ['지원자님', '담당자님께', '선생님과', '팀장님', '고객님', '우수한 학생과', '성실한 교육생이', '신입 사원'] });
t('개발 용어 보존', '이진 탐색과 이진수 변환, 정렬 알고리즘, 조회 성능 개선, 배포 자동화, 전역 상태 관리, 한글 처리, 유지보수성을 높였다. @Transactional 과 @Override 사용', { stay: ['이진 탐색과 이진수 변환', '정렬 알고리즘', '조회 성능 개선', '배포 자동화', '전역 상태 관리', '한글 처리', '유지보수성을 높였다', '@Transactional', '@Override'] });

/* 3. 이름: 명단 있음 */
{
  const v = roster([['표지원', '1512345', '01011112222'], ['박수정', '1512346', ''], ['이진', '1512347', ''], ['한초롱', '1412348', ''], ['홍길동', '1312349', '', 'A'], ['홍길동', '1312350', '', 'B']]);
  t('명단: 흔한 낱말과 겹치는 이름', '표지원 교육생은 삼성전자 지원을 고민 중. 지원님이 지원동기를 수정했다. 수정님도 자소서 수정 완료. 지원 회사 3곳.', { vault: v, gone: ['표지원', '지원님', '수정님'], stay: ['삼성전자 지원을 고민', '지원동기를 수정했다', '자소서 수정 완료', '지원 회사 3곳'] });
  t('명단: 두 글자 이름', '이진님은 이진 탐색을 설명했다. 이진수 변환도 했다.', { vault: v, gone: ['이진님'], stay: ['이진 탐색을', '이진수 변환'] });
  t('명단: 성 뺀 이름과 조사', '초롱님, 금요일 면접 준비했나요~ 초롱이가 정리한 걸 초롱이한테 다시 보냄', { vault: v, gone: ['초롱'], stay: ['금요일 면접 준비했나요~'] });
  t('명단: 학번으로 찾기', '1512346 학생 확인. 1512345는 결석', { vault: v, gone: ['1512346', '1512345'] });
  const a = t('명단: 동명이인 구분', '홍길동A와 홍길동B는 다른 사람이다', { vault: v, gone: ['홍길동'] });
  const toks = a.r.text.match(/교육생\d+/g); if (new Set(toks).size !== 2) { fail++; console.log('✗ 동명이인 코드가 같음', a.r.text); } else pass++;
}
/* 4. 카톡 */
{
  const v = E.createVault();
  const kakao = `15기1반_한가온_4821 님과 카카오톡 대화
저장한 날짜 : 2026-12-14 21:35:11

--------------- 2026년 12월 14일 월요일 ---------------
[15기1반_한가온_4821] [오후 3:12] 안녕하세요 컨설턴트님 한가온입니다!
[15기1반_한가온_4821] [오후 3:12] 금요일 면접 관련해서요
제 번호는 010-1234-5678 이에요
[오하늬] [오후 3:13] 가온님 안녕하세요 ㅎㅎ
[오하늬] [오후 3:13] 사진
[오하늬] [오후 3:14] 파일: 한가온_이력서_최종.pdf
[15기1반_한가온_4821] [오후 3:20] 이모티콘
[15기1반_한가온_4821] [오후 3:21] 서도담이랑 같이 준비해도 될까요?`;
  const { r } = t('카톡 PC 내보내기', kakao, { vault: v, gone: ['한가온', '가온님', '오하늬', '1234-5678', '4821', '서도담', '이력서_최종', '이모티콘', '오후 3:12'], stay: ['금요일 면접 관련해서요', '안녕하세요 컨설턴트님'], has: ['컨설턴트01', '교육생01', '(파일을 보냄: pdf)', '■ 2026-12-14 (월)'] });
  if (!r.kakao) { fail++; console.log('✗ 카톡으로 인식 못함'); }
  t('카톡 모바일 내보내기', `한가온 님과 카카오톡 대화
저장한 날짜 : 2026년 12월 14일 오후 9:35

2026년 12월 14일 오후 3:12
2026년 12월 14일 오후 3:12, 한가온 : 안녕하세요
2026년 12월 14일 오후 3:13, 오하늬 : 가온님 반가워요~
2026년 12월 14일 오후 3:14, 한가온 : 네 감사합니다`, { gone: ['한가온', '오하늬', '가온님'], has: ['교육생01: 안녕하세요', '컨설턴트01: 교육생01님 반가워요~'] });
}
/* 5. 되돌리기와 조사 */
{
  const v = roster([['한초롱', '1412348', ''], ['오하늬', '', ''], ['서도담', '', '']]);
  const src = '한초롱은 부산대학교를 졸업했다. 오하늬가 서도담을 도왔다. 연락처는 010-1234-5678이다.';
  t('왕복', src, { vault: v, gone: ['한초롱', '오하늬', '서도담', '부산대', '1234'], restoreTo: src });
  const chk = (inp, exp, opt) => { const g = E.restore(inp, v, opt).text; if (g !== exp) { fail++; console.log('✗ 되돌리기 "' + inp + '"\n   기대 ' + exp + '\n   실제 ' + g); } else pass++; };
  chk('교육생01은 준비가 됐고 교육생02는 아직입니다.', '한초롱은 준비가 됐고 오하늬는 아직입니다.');
  chk('교육생02이 교육생01를 추천', '오하늬가 한초롱을 추천');
  chk('**교육생01**님, 이번 주 교육생 3명 상담 예정', '**한초롱**님, 이번 주 교육생 3명 상담 예정');
  chk('교육생 01님 화이팅', '한초롱님 화이팅');
  chk('교육생01님 안녕하세요 ㅎㅎ', '초롱님 안녕하세요 ㅎㅎ', { given: true });
  chk('[교육생03]과 [학교1]', '서도담과 부산대학교');
  chk('교육생1차 상담은 12월', '교육생1차 상담은 12월');
  const u = E.restore('교육생77과 [전화9]', v); if (u.unknown.length !== 2) { fail++; console.log('✗ 모르는 표시', u); } else pass++;
}
/* 6. 표 붙여넣기 */
t('엑셀에서 복사한 표', '이름\t학번\t상담내용\n한가온\t1512399\t한가온 자소서 첨삭. 서도담과 스터디\n서도담\t1512400\t도담님 면접 준비\n문다온\t1512401\t취업처 미정', { gone: ['한가온', '서도담', '문다온', '도담님'], stay: ['자소서 첨삭', '면접 준비', '취업처 미정'] });
/* 6-2. 영문 이름 */
{
  const v = roster([['한가온','',''],['서도담','',''],['박보람','',''],['이현우','',''],['정예은','','']]);
  t('영문 이름(명단)', 'Gaon Han / Han, Ga-on / BORAM PARK / Hyunwoo Lee / Yi Hyeonu / Yeeun Jung / Jeong Ye-eun', { vault: v, gone: ['Gaon','Ga-on','BORAM','Hyunwoo','Hyeonu','Yeeun','Ye-eun','PARK','Lee','Jung','Jeong'] });
  t('영문 낱말 보존', 'Spring Boot, React Native, Hana Bank, Open Source, Java Script, Redis Cache, Jira, Git Flow, Kafka Streams, Samsung SDS, LG CNS, Linux Kernel, Machine Learning, Data Science, main branch, Docker Compose, User Service, Do It, He is, Woori Bank, Github Actions, TOEIC Speaking, OPIc IH', { vault: v, stay: ['Spring Boot','React Native','Hana Bank','Open Source','Java Script','Redis Cache','Jira','Git Flow','Kafka Streams','Samsung SDS','LG CNS','Linux Kernel','Machine Learning','Data Science','main branch','Docker Compose','User Service','Woori Bank','Github Actions','TOEIC Speaking','OPIc IH'] });
}
t('영문 이름(명단 없음)', '이름: 문다온 (Daon Moon)\n이력서_배시온\n한가온 포트폴리오', { gone: ['문다온','Daon','배시온','한가온'] });
t('줄이 갈라진 주소', '부산광역시 해운대구 센텀중앙로 97, 101동\n주소\n1203호\n학교', { gone: ['센텀중앙로','1203호'], stay: ['학교'] });
t('명단 없이 부르는 말', '도담님과 나눈 역할, 지원님 안녕하세요, 하늬 씨가 말함, 가온쌤!', { gone: ['도담', '지원님', '하늬', '가온'], stay: ['과 나눈 역할', '안녕하세요'] });
t('부르는 말 아닌 것', '하나님께 감사, 부모님과 상의, 고객님 응대, 선배님께, 교수님이 추천, 아저씨가, 마음씨가 곱다, 멘토님, 담당님, 여러분, 면접관님, 주인님, 이웃님들', { stay: ['하나님께', '부모님과', '고객님', '선배님께', '교수님이', '아저씨가', '마음씨가', '멘토님', '담당님', '여러분', '면접관님', '주인님', '이웃님들'] });
{ const r = t('카톡: 뒤에 나온 성 뺀 이름', '--------------- 2026년 12월 14일 월요일 ---------------\n[한가온] [오후 3:12] 도담님이 알려줬어요\n[오하늬] [오후 3:13] 네 가온님\n[한가온] [오후 3:31] 서도담이랑 같이 했어요\n[오하늬] [오후 3:32] 도담이가 잘하네요', { gone: ['도담', '가온'] }); if (new Set(r.r.text.match(/인물\d+|교육생\d+/g)).size !== 3) { fail++; console.log('✗ 같은 사람인데 가명이 다름', r.r.text); } else pass++; }
t('주소 아닌 것 2', '캐시 적용으로 1,200ms를 180ms로, 다시 이동 2시간, 서울 이동 2시간, 부산 그대로 10분, 혹시 처리 3건, 역시 관리 2명, 경기 활동 3회', { stay: ['캐시 적용으로 1,200ms를 180ms로', '다시 이동 2시간', '서울 이동 2시간', '부산 그대로 10분', '혹시 처리 3건', '경기 활동 3회'] });
t('주소 여러 꼴', '경기도 성남시 분당구 판교역로 235, 서울 강남구 테헤란로 152 빌딩, 창원시 의창구 원이대로 362, 해운대구 우동 1408번지, 부산시 강서구 명지동 살아요', { gone: ['판교역로', '테헤란로', '원이대로', '우동 1408', '명지동'] });
{ // 카톡 이름 끝자리로 잇기: 학번 끝자리, 전화 끝자리
  const v = E.createVault(); E.addPerson(v, { name: '한가온', sid: '1512399', phone: '01012345678', role: 'student' }); const a = E.addPerson(v, { name: '한가온', sid4: '2399', role: 'student' }), b = E.addPerson(v, { name: '한가온', sid4: '5678', role: 'student' }), c = E.addPerson(v, { name: '한가온', sid4: '1111', role: 'student' }); if (a !== b || a === c) { fail++; console.log('✗ 끝자리로 잇기'); } else pass++;
  const w = E.createVault(), k = E.addPerson(w, { name: '한가온', sid4: '5678', role: 'student' }), k2 = E.addPerson(w, { name: '한가온', sid: '1512399', phone: '01012345678', role: 'student' }); if (k !== k2) { fail++; console.log('✗ 끝자리로 잇기(명단이 나중)'); } else pass++;
}
{ const v = roster([['홍길동', '1312349', ''], ['홍길동', '1312350', '']]); if (!E.convertText('홍길동 교육생 상담. 길동님 확인', v).segs.some((s) => s.amb)) { fail++; console.log('✗ 붙여넣은 글의 동명이인 알림'); } else pass++; }
{ const v = roster([['홍길동', '1312349', ''], ['홍길동', '1312350', '']]); const a = E.mask('홍길동 확인, 길동님 안녕', v); if (!a.segs.some((s) => s.amb)) { fail++; console.log('✗ 동명이인 알림', a.segs); } else pass++; v.prefer = { 홍길동: '홍길동|1312350' }; const b = E.mask('홍길동 확인, 길동님 안녕', v), id = v.people.find((p) => p.sid === '1312350').id; if (b.segs.some((s) => s.amb) || !b.segs.filter((s) => s.type).every((s) => s.person === id)) { fail++; console.log('✗ 동명이인 고르기', b.segs); } else pass++; }
t('한 행만 복사', '2026-12-14\t1512399\t한가온\t15기\t부울경\t1\t온라인\t"1) 상담신청내용: 자소서컨설팅\n2) 현황: 가온님 준비 중"\t미취업', { gone: ['한가온', '1512399', '가온님'], stay: ['부울경', '온라인', '미취업', '15기', '자소서컨설팅'] });
{ const c = (vals) => E.colType('', vals); if (c(['한가온', '서도담']) !== 'name' || c(['1512399', '1512400']) !== 'sid' || c(['부울경', '부울경']) !== 'text' || c(['온라인', '대면']) !== 'text' || E.colType('조회수', ['1512399', '1512400']) !== 'text') { fail++; console.log('✗ 제목 없는 열', c(['한가온', '서도담']), c(['1512399', '1512400']), c(['부울경', '부울경']), c(['온라인', '대면'])); } else pass++; }
{ const c = (vals) => E.colType('', vals), bad = []; // 두 글자 이름이 섞인 제목 없는 열
  if (c(['한봄', '문다온']) !== 'name') bad.push('한봄'); if (c(['서울', '구미', '대전']) !== 'text') bad.push('지역'); if (c(['유선', '화상', '대면']) !== 'text') bad.push('방법'); if (c(['취업', '미취업', '조기취업']) !== 'text') bad.push('상태'); if (c(['전공', '비전공']) !== 'text') bad.push('전공');
  const v = E.createVault(), a = E.mask('문다온', v, { cell: 2 }).text, b = E.mask('한봄', E.createVault(), { cell: 2 }).segs.some((s) => s.maybe), d = ['미취업', '구직중', '온라인', '유선', '서울', '조기취업', '한화', '신한', '현대', '우리은행', '서류합격', '최종합격'].filter((w) => [1, 2].some((k) => E.mask(w, E.createVault(), { cell: k }).text !== w));
  if (a === '문다온') bad.push('칸 이름'); if (E.cellKind('전공', true) !== 0 || E.cellKind('비고', true) !== 1 || E.cellKind('C열', false) !== 2) bad.push('열 구분'); if (!b) bad.push('두 글자 묻기'); if (d.length) bad.push('과한 가림 ' + d.join()); if (bad.length) { fail++; console.log('✗ 이름만 든 칸:', bad.join(' / ')); } else pass++; }
{ // 성 없이 부른 이름이 이어지는지
  const bad = [], go = (s, v) => E.convertText(s, v || E.createVault(), {}).text, tok = (s) => [...s.matchAll(/(?:교육생|인물|컨설턴트)\d+/g)].map((m) => m[0]);
  const a = go('어제 수민이가 추천해줬고 수민이랑 준호 형이랑 스터디해요. 수민이는 합격했대요'), ta = tok(a); if (/수민|준호/.test(a) || ta.length !== 4 || ta[0] !== ta[1] || ta[0] !== ta[3] || ta[0] === ta[2]) bad.push('1 ' + a);
  const b = go('수민이가 정리했고 김수민 교육생이 발표함'), tb = tok(b); if (/수민/.test(b) || tb.length !== 2 || tb[0] !== tb[1]) bad.push('2 ' + b);
  const c = go('[15기1반_한가온_4821] [오후 3:12] 민지가 알려줬는데 도담이랑 같이 준비하래요\n[오하늬] [오후 3:15] 민지랑 도담이도 같이 오라고 해요~'), tc = tok(c.replace(/^(?:교육생|컨설턴트|인물)\d+:/gm, '')); if (/민지|도담|가온/.test(c) || tc.length !== 4 || tc[0] !== tc[2] || tc[1] !== tc[3]) bad.push('3 ' + c);
  const d = '동기랑 같이 준비했고 과제가 많아서 자료는 주말에 정리, 보안이랑 재무가 어렵대요. 비정형 데이터랑 대화형 서비스, 현지는 비가 와요. 서버가 느려서 응답 속도랑 메모리가 문제'; if (go(d) !== d) bad.push('4 ' + go(d));
  const v = E.createVault(), e = go('수민이가 추천', v); if (E.restore(e, v).text !== '수민이 추천') bad.push('5 ' + e + ' → ' + E.restore(e, v).text);
  if (bad.length) { fail++; console.log('✗ 성 없이 부른 이름:', bad.join('\n   ')); } else pass++; }
t('줄여 쓴 고등학교', '경남과학고 졸업했고 동생은 부산여고 다녀요. 친구는 경남공고 출신', { gone: ['경남과학고', '부산여고', '경남공고'], stay: ['졸업했고', '동생은', '친구는'] });
{ const keep = ['일부 대학교에서 진행', '공과대학교', '채용공고 보고 지원했어요', '모집공고 나왔어요', '마이스터고 졸업', '특성화고등학교 졸업', '일반고 출신', '휴학하고 졸업했어요', '이점은 샘플 코드', '손글씨 인식 모델', '가용성이랑 동시성 제어', '내일 2시에 오세요~', '걱정하지 마세요', '확인해 하세요', '안정성과 신뢰성을 높였고 가독성도 개선', '기하학 문제', '오차율 5%'], bad = keep.filter((s) => E.convertText(s, E.createVault(), {}).text !== s); if (bad.length) { fail++; console.log('✗ 그대로 둘 말:', bad.map((s) => s + ' → ' + E.convertText(s, E.createVault(), {}).text).join(' / ')); } else pass++; }
/* 7. 민감 내용 */
{ const s = E.sensitive('취업 준비 중. 최근 우울증으로 병원 진료를 받았다고 함. 장애 대응 경험이 있음.\n아버지가 수술을 받아 연락이 늦음'); if (s.length !== 2) { fail++; console.log('✗ 민감', s); } else pass++; }
/* 8. 누출 점검 함수 */
{ const v = roster([['한가온', '1512399', '01012345678']]); const L = E.leakCheck('한가온 010-1234-5678 a@b.com 1512399', v); if (L.length !== 4) { fail++; console.log('✗ 점검', L); } else pass++; }

console.log(`통과 ${pass} / 실패 ${fail}`);
process.exitCode = fail ? 1 : 0;

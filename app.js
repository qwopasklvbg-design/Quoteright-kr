/* ============================================================
   견적라이트 (QuoteRight KR) — 한국 1인 프리랜서 견적·실수령 워크플로우
   100% 브라우저 로컬 연산, 서버 통신 없음, 개인정보 수집 없음.
   ============================================================ */
(() => {
  'use strict';

  /* ------------------------- 상수 ------------------------- */
  const STORE_KEY = 'quoteright_kr.v1';        // 현재 작성 중인 견적(일감) 상태
  const PROFILE_KEY = 'quoteright_kr.profile.v1'; // 내 고정 정보
  const LAST_KEY = 'quoteright_kr.last.v1';      // [새 견적] 직전 자동 보관 1건
  const HISTORY_KEY = 'quoteright_kr.history.v1'; // 저장한 견적 목록
  const PRESETS_KEY = 'quoteright_kr.presets.v1'; // 맞춤 단가 프리셋
  const ASSETS_KEY = 'quoteright_kr.assets.v1';   // 견적이 참조하는 이미지(서명) 1벌 저장소
  const LICENSE_KEY = 'quoteright_kr.license';
  const QUOTENO_KEY = 'quoteright_kr.quoteno';
  const MIN_WAGE_2026 = 10320; // 2026년 최저시급 (원, 고용노동부 고시 10,320원)

  // 무료/PRO 보관 한도
  const FREE_HISTORY_LIMIT = 4;
  const PRO_HISTORY_LIMIT = 100;
  const FREE_PRESET_LIMIT = 1;
  const PRO_PRESET_LIMIT = 20;

  // 발급된 PRO 라이선스 키(QRKR-XXXX-XXXX) 20개의 SHA-256 해시.
  // 원본 키는 공개 저장소에 두지 않고 발급자만 따로 보관한다.
  const LICENSE_HASHES = [
    '84e24931d4edfce8ab4a593035236b2b6d4691ef33a927ee8fdf9d1a4a28c526',
    '5da0d35021122db11a375279174c5913530264d26f59b63b276914e6eb871e56',
    'b7e35063dbbcf15fb1ebbb41a25ba7111ccbd445891c1acd364855084bd57f66',
    'c2e9dbb76868de1291e22b2f96c81a09f4dbd9c2b72418eca38a3aba1c96b179',
    'd506dc94702c78add6ed86d6c82d08ff41eac9996317ba5dc05787d55c120dda',
    '3af5a6dc3ec82da0a300027c3856a581b8e6e86db765b993a67c23dd39b87f7a',
    'bd1ecdcdd872ead0e55dd4e9ddbaa5922090e8cd85143abb1b7a3d87c5e9aa0a',
    'c079bc090b1c8fd1630fdc4db6cc6ba7cca7cc0f4dc2bf924763e7ac19de9109',
    '39593c0de36aa443f9c3bde2c3ce52dde2168c418840e6f23bd395d90413be5f',
    '57400fa2fc05f1ff843c378d8cf74176fbbf6e9012257fafe288d27143072b9e',
    '8951b296f7b189d13d995300f4ccd20523afe1928fb95d0e2a09f44149169aeb',
    '939085744b7dbfa16eb28502e675797094891313b5544a4a5ac4018169c81911',
    '3676ebc2cf452c777016b4a53f26ffd267b32a015f447542dfc06d994341a339',
    'a9343bba4688cd0b48aa0e92b5af98c64b80926130247e2ed731155faa72e024',
    'ce0f988d02a18c6a86130d99494c189242eeebfcd9f323824880ecbed7451970',
    'e2508f1f25ecf658db47646d61078b443b996554722dfe7bb39e54e672c32868',
    'd283918b47f64ad12197d5551167051befee9911c36b3301b5f55a8cc260c316',
    'db69815e8f76c35ba72f4330574259e8bc4a9fd41002c834b2e9e418d57c2ceb',
    'f087b7cc4338c958f713ecdfb3a3c4a2a1949e3278c95aca5f1fed7ebd656d16',
    'a1df622eac8cba1ca55d001cdb02ef18d6a74d3004748a70243c84d20689cdf0'
  ];
  const PAY_ACCOUNT = '1002-158-231418';
  const VALID_DAYS_OPTIONS = [7, 14, 30];

  const FIELDS = [
    'bizName', 'bizPhone', 'bizEmail', 'bizBank', 'clientName', 'clientContactName', 'clientPhone', 'jobTitle',
    'quoteNoInput', 'validDays',
    'hours', 'hourlyRate', 'revisions', 'revHours', 'directCost',
    'targetNet', 'targetHours',
    'taxType', 'platformFee', 'platformLeadCost', 'plannedBudget', 'budgetVatMode', 'scopeNotes'
  ];

  // 견적서 상호 로고 설정 (견적별이 아니라 내 정보에 저장)
  // 2026-12-10: 업종 아이콘 선택을 없애고 '상호명만' / '내 로고 이미지(PRO)' 2가지만 남겼다.
  const LOGO_TYPES = ['text', 'upload'];
  const LOGO_FIELDS = ['logoType', 'logoImage'];
  const LOGO_ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
  const LOGO_MAX_FILE_BYTES = 5 * 1024 * 1024;   // 원본 파일 허용 한도
  const LOGO_MAX_DIM = 512;                      // 저장 이미지 가로/세로 최대
  const LOGO_MAX_DATA_BYTES = 100 * 1024;        // 저장 Data URL 목표 상한

  // 내 고정 정보로 분리 저장하는 항목 (재방문·[새 견적]에서도 유지)
  const PROFILE_FIELDS = ['bizName', 'bizPhone', 'bizEmail', 'bizBank', 'taxType', 'platformFee', 'platformLeadCost', 'hourlyRate', 'scopeNotes'].concat(LOGO_FIELDS);
  // 견적을 불러올 때도 현재 내 정보로 유지할 신원 항목
  const IDENTITY_FIELDS = ['bizName', 'bizPhone', 'bizEmail', 'bizBank'];
  // 일감·고객 정보 = [새 견적]에서 비우는 항목
  const JOB_FIELDS = ['clientName', 'clientContactName', 'clientPhone', 'jobTitle', 'hours', 'revisions', 'revHours', 'directCost', 'targetNet', 'targetHours', 'plannedBudget', 'budgetVatMode'];
  const JOB_RESET = {
    clientName: '', clientContactName: '', clientPhone: '', jobTitle: '',
    hours: '', revisions: '', revHours: '', directCost: '',
    targetNet: '', targetHours: '', plannedBudget: '', budgetVatMode: 'included'
  };
  // 맞춤 단가 프리셋에 담는 항목
  const PRESET_FIELDS = ['hourlyRate', 'taxType', 'platformFee', 'platformLeadCost', 'revisions', 'revHours', 'scopeNotes'];

  const DEFAULTS = {
    bizName: '',
    bizPhone: '',
    bizEmail: '',
    bizBank: '',
    clientName: '',
    clientContactName: '',
    clientPhone: '',
    jobTitle: '브랜드 UI/UX 디자인 & 상세페이지',
    quoteNoInput: '',
    validDays: '14',
    hours: 20,
    hourlyRate: 50000,
    revisions: 2,
    revHours: 1.5,
    directCost: 30000,
    targetNet: 1150000,
    targetHours: 23,
    taxType: 'free_33', // free_33, vat_taxable, vat_exempt
    platformFee: 10,    // 0, 10, 13, 21.7, 25 (%)
    platformLeadCost: 0, // 숨고캐시 등 건당 발송비 (원)
    plannedBudget: 700000,
    budgetVatMode: 'included', // 일반과세자 제시 예산: included(부가세 포함) | excluded(부가세 별도)
    scopeNotes: '작업 착수 시 착수금 50%, 최종 완료 시 잔금 50% 지급 기준입니다. 기본 수정 2회 포함, 추가 수정은 시급 기준 별도 청구됩니다.',
    logoType: 'text',   // text(상호명만) | upload(PRO 이미지)
    logoImage: '',
    signature: '',      // 현재 견적에만 적용되는 발신자 서명 (Data URL)
    accent: '#0E7C66'
  };

  const PRESETS = {
    design: {
      label: '디자인 (UI/UX)',
      hint: 'UI/UX·상세페이지: 기본 시급 5만 원 + 무료 수정 2회 + 플랫폼 수수료 10%',
      values: {
        hours: 20, hourlyRate: 50000, revisions: 2, revHours: 1.5, directCost: 30000,
        taxType: 'free_33', platformFee: 10, plannedBudget: 700000
      },
      jobTitle: '브랜드 UI/UX 디자인 & 상세페이지',
      scopeNotes: '작업 착수 시 착수금 50%, 최종 완료 시 잔금 50% 지급 기준입니다. 기본 2회 수정 포함(추가 수정 시급 정산).'
    },
    video: {
      label: '영상 편집·모션',
      hint: '영상 편집·모션: 기본 시급 5만 원 + 무료 수정 2회 + 플랫폼 수수료 10%',
      values: {
        hours: 12, hourlyRate: 50000, revisions: 2, revHours: 1.0, directCost: 20000,
        taxType: 'free_33', platformFee: 10, plannedBudget: 500000
      },
      jobTitle: '유튜브·모션 영상 편집 (컷·자막·모션)',
      scopeNotes: '가편집·본편집 포함 기본 2회 수정(추가 수정 시급 정산). 폰트 및 BGM 상업용 라이선스 포함.'
    },
    photo: {
      label: '사진촬영·보정',
      hint: '사진촬영·보정: 기본 일당 40만 원(8시간, 시급 5만 원) + 무료 수정 2회 + 플랫폼 수수료 10%',
      values: {
        hours: 8, hourlyRate: 50000, revisions: 2, revHours: 1.5, directCost: 50000,
        taxType: 'vat_taxable', platformFee: 10, plannedBudget: 350000
      },
      jobTitle: '상업 촬영 및 보정 (1일 일당 40만 원 기준)',
      scopeNotes: '촬영 원본 및 정밀보정 포함. 기본 2회 수정 포함, 출장비 및 장비비 반영.'
    },
    dev: {
      label: '개발',
      hint: '웹·앱 개발: 기본 시급 6만 원 + 무료 수정 2회 + 플랫폼 수수료 10%',
      values: {
        hours: 25, hourlyRate: 60000, revisions: 2, revHours: 2.0, directCost: 20000,
        taxType: 'free_33', platformFee: 10, plannedBudget: 1200000
      },
      jobTitle: '랜딩페이지 및 웹 기능 개발',
      scopeNotes: '크로스 브라우징 및 모바일 반응형 포함. 기본 QA 수정 2회 포함(추가 기능/수정 시급 정산).'
    },
    copy: {
      label: '원고·카피',
      hint: '원고·카피: 기본 시급 4.5만 원(2,000자 10만 원 기준) + 무료 수정 2회 + 플랫폼 수수료 10%',
      values: {
        hours: 4, hourlyRate: 45000, revisions: 2, revHours: 1.0, directCost: 0,
        taxType: 'free_33', platformFee: 10, plannedBudget: 100000
      },
      jobTitle: '브랜드 원고·카피라이팅 (2,000자 기준)',
      scopeNotes: '기획 및 리서치 포함. 기본 2회 수정 포함(추가 수정 시급 정산).'
    }
  };

  /* ------------------------- 유틸 ------------------------- */
  const $ = (id) => document.getElementById(id);
  const clamp = (n, lo, hi) => Math.min(Math.max(Number.isFinite(n) ? n : 0, lo), hi);
  const num = (v) => v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? 0 : Number(v);
  const won = (n) => `${Math.round(Number.isFinite(n) ? n : 0).toLocaleString('ko-KR')}원`;
  const hrs = (n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));
  const pad2 = (n) => String(n).padStart(2, '0');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 이미 이스케이프된 문장 안의 금액(700,000원)을 줄바꿈되지 않는 조각으로 감싼다.
  const nowrapAmounts = (text) => String(text).replace(/(\d[\d,]*원)/g, '<span class="amt">$1</span>');
  const safeFileName = (s) => String(s).replace(/[\\/:*?"<>|\r\n\t]/g, '').trim();

  // 고객 담당자 전화번호: 010 11자리만 자동 하이픈(010-XXXX-XXXX). 02·070 등 다른 번호는 원문 그대로 둔다.
  function formatPhone(value) {
    const raw = String(value || '');
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 11 && digits.slice(0, 3) === '010') {
      return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
    }
    return raw;
  }

  // 입력할 때 자동으로 다듬는 필드 (지금은 고객 담당자 전화번호만)
  const FIELD_FORMATTERS = { clientPhone: formatPhone };

  // 예전 1칸 '고객 담당자 연락처' 값을 담당자명 / 전화번호로 나눈다. 나누지 못하면 통째로 이름에 둔다.
  function splitContact(raw) {
    const text = String(raw || '').trim();
    if (!text) return { name: '', phone: '' };
    const found = text.match(/(\+?\d[\d\-\s.]{5,}\d)/);
    if (!found) return { name: text, phone: '' };
    const digits = found[1].replace(/\D/g, '');
    if (digits.length < 7) return { name: text, phone: '' };
    const name = text.replace(found[1], ' ').replace(/[,/\u00b7|:()\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
    return { name, phone: formatPhone(found[1].trim()) };
  }

  // 예전 형태로 저장된 견적을 지금 폼 구조에 맞춘다 (1칸 담당자 연락처 → 2칸, 서명 필드 보장).
  function normalizeState(s) {
    if (!s || typeof s !== 'object') return s;
    if (s.clientContactName === undefined || s.clientContactName === null) s.clientContactName = '';
    if (s.clientPhone === undefined || s.clientPhone === null) s.clientPhone = '';
    const legacy = String(s.clientContact || '').trim();
    if (legacy) {
      if (!String(s.clientContactName).trim() && !String(s.clientPhone).trim()) {
        const parts = splitContact(legacy);
        s.clientContactName = parts.name;
        s.clientPhone = parts.phone;
      }
      delete s.clientContact;
    }
    if (typeof s.signature !== 'string') s.signature = '';
    if (typeof s.signatureOff !== 'boolean') s.signatureOff = false;
    // 예전 통합 값(면세·간이과세)은 면세사업자로 옮긴다. 계산 결과는 그대로(부가세 없음)다.
    if (s.taxType === 'vat_exempt') s.taxType = 'tax_free';
    return s;
  }

  /* ------------------------- 라이선스 검증 (SHA-256) ------------------------- */
  // 입력 키를 정규화(공백 제거 + 대문자)한 뒤 해시로만 비교한다. 원본 키는 코드에 없다.
  const normLicense = (v) => String(v || '').replace(/\s+/g, '').toUpperCase();

  async function sha256Hex(text) {
    const data = new TextEncoder().encode(text);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function isValidLicense(raw) {
    const key = normLicense(raw);
    if (!key) return false;
    // crypto.subtle 은 HTTPS(localhost 포함)에서만 제공된다. github.io Pages 는 HTTPS라 항상 사용 가능.
    if (!(window.crypto && window.crypto.subtle)) return false;
    try {
      const hex = await sha256Hex(key);
      return LICENSE_HASHES.indexOf(hex) !== -1;
    } catch (_) {
      return false;
    }
  }

  /* ------------------------- 상태 ------------------------- */
  let quoteStamp = '';
  let dayKey = '';
  let isPro = false;
  let currentMode = 'rate';
  let toastTimer = null;
  let storageWarned = false;
  let currentSignature = '';  // 지금 작성 중인 견적의 발신자 서명 (Data URL)
  let savedSignature = '';    // 저장 파일에 남아 있던 서명 (PRO 확인 뒤 되살림)
  let signatureSuppressed = false; // 이번 견적에서 서명을 뺐는지 (새로고침해도 되살리지 않음)
  let scopeNotesDirty = false; // 특약 문구를 사용자가 직접 고쳤는지 (true면 수정 횟수 연동으로 덮어쓰지 않음)
  let targetHoursTouched = false; // 목표 모드의 투입 시간을 사용자가 직접 입력했는지 (탭 전환 연동에서 덮어쓰지 않음)
  let targetNetTouched = false;   // 목표 실수령액을 사용자가 직접 입력했는지
  let profile = {};      // 내 고정 정보
  let lastQuote = null;  // [새 견적] 직전에 자동 보관한 최근 1건
  let history = [];      // 저장한 견적 (무료 4 / PRO 100)
  let presets = [];      // 맞춤 단가 프리셋 (무료 1 / PRO 20)
  let historyAssets = {}; // 견적이 참조하는 이미지(서명) 1벌 저장소 — 100건을 저장해도 같은 서명은 한 번만
  let editingHistoryId = null; // 지금 목록에서 불러와 고치고 있는 저장 견적 id (있으면 저장은 그 자리를 갱신)

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const v = JSON.parse(raw);
      return v === null || v === undefined ? fallback : v;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      // 용량이 꽉 차면 화면을 막지 않고 토스트로만 알린다.
      warnStorageFull();
      return false;
    }
  }

  function warnStorageFull() {
    if (storageWarned) return;
    storageWarned = true;
    showToast('저장 공간이 가득 찼습니다. 오래된 견적을 지우면 다시 저장할 수 있습니다.');
  }

  function pick(source, keys) {
    const out = {};
    keys.forEach((k) => { if (source && source[k] !== undefined) out[k] = source[k]; });
    return out;
  }

  function ymd(d) {
    return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
  }

  function todayStamp() {
    const now = new Date();
    return `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일`;
  }

  function uid() {
    return `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  }

  // 오늘 날짜 기준 문서번호 QR-YYYYMMDD-XX. forceNew면 같은 날 다음 번호로 채번한다.
  function makeQuoteNumber(forceNew) {
    const now = new Date();
    const key = ymd(now);
    const saved = loadJson(QUOTENO_KEY, null);
    if (!forceNew && saved && saved.dayKey === key && /^QR-\d{8}-\d{2}$/.test(String(saved.no || ''))) return saved.no;
    // seq가 없는 구버전 저장값은 문서번호 끝 두 자리에서 이어받는다.
    const storedSeq = saved && saved.dayKey === key
      ? (Number(saved.seq) || Number(String(saved.no || '').slice(-2)) || 0)
      : 0;
    const seq = Math.min(storedSeq + 1, 99);
    const no = `QR-${key}-${String(seq).padStart(2, '0')}`;
    saveJson(QUOTENO_KEY, { dayKey: key, no, seq });
    return no;
  }

  function readForm() {
    const s = {};
    FIELDS.forEach((k) => {
      const el = $(k);
      if (!el) return;
      s[k] = el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value;
    });
    s.mode = currentMode;
    s.signature = currentSignature;
    s.signatureOff = signatureSuppressed;
    s.accent = DEFAULTS.accent;
    return s;
  }

  function validDaysOf(s) {
    const d = Number(s.validDays);
    return VALID_DAYS_OPTIONS.indexOf(d) !== -1 ? d : 14;
  }

  function validUntil(days) {
    const d = new Date(Date.now() + days * 86400000);
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
  }

  /* ------------------------- 기본 특약 ↔ 수정 횟수 연동 ------------------------- */
  // 수정 횟수를 바꾸면 기본 특약의 ‘기본 수정 N회’만 따라 바뀐다.
  // 사용자가 특약 입력란을 직접 고친 뒤에는(scopeNotesDirty) 한 글자도 건드리지 않는다.
  function defaultScopeNotes(count) {
    const n = clamp(num(count), 0, 20);
    const phrase = n > 0 ? `기본 수정 ${n}회 포함` : '기본 수정 미포함';
    return `작업 착수 시 착수금 50%, 최종 완료 시 잔금 50% 지급 기준입니다. ${phrase}, 추가 수정은 시급 기준 별도 청구됩니다.`;
  }

  function withRevisionCount(text, count) {
    const n = clamp(num(count), 0, 20);
    const src = String(text || '');
    if (!src.trim()) return defaultScopeNotes(n);
    // 0회로 바꿨다가 다시 늘리는 경우: ‘기본 수정 미포함’을 숫자 문구로 되돌린다
    let out = src;
    if (n > 0) out = out.replace(/기본\s*수정\s*미포함/g, `기본 수정 ${n}회 포함`);
    // ‘기본 수정 2회’, ‘기본 QA 수정 2회’
    out = out.replace(/(기본\s*(?:QA\s*)?수정\s*)\d+\s*회(\s*포함)?/g, (m, head, incl) => (
      n > 0 ? `${head}${n}회${incl || ''}` : '기본 수정 미포함'
    ));
    // ‘기본 2회 수정’, ‘기본 2회 수정 포함’
    out = out.replace(/(기본\s*)\d+\s*회\s*수정(\s*포함)?/g, (m, head, incl) => (
      n > 0 ? `${head}${n}회 수정${incl || ''}` : '기본 수정 미포함'
    ));
    return out;
  }

  function syncScopeNotesToRevisions(force) {
    const ta = $('scopeNotes');
    const rev = $('revisions');
    if (!ta || !rev) return false;
    // 입력 중 칸을 비운 순간(빈 문자열)에는 문구를 건드리지 않는다 (0회는 명시적으로 0을 입력했을 때만)
    if (String(rev.value).trim() === '') return false;
    if (scopeNotesDirty && !force) return false;
    const next = withRevisionCount(ta.value, rev.value);
    scopeNotesDirty = false; // 사용자가 [문구 맞추기]로 확인한 뒤에는 다시 수정 횟수를 따라간다
    if (next === ta.value) { renderScopeConflict(); return false; }
    ta.value = next;
    return true;
  }

  // 특약 문구 안의 ‘기본 수정 N회’를 읽는다. 해당 문구가 없으면 null.
  function notesRevisionCount(text) {
    const src = String(text || '');
    if (/기본\s*수정\s*미포함/.test(src)) return 0;
    let m = src.match(/기본\s*(?:QA\s*)?수정\s*(\d+)\s*회/);
    if (m) return Number(m[1]);
    m = src.match(/기본\s*(\d+)\s*회\s*수정/);
    if (m) return Number(m[1]);
    return null;
  }

  // 특약에 적힌 수정 횟수와 품목 계산에 쓰는 수정 횟수가 어긋났는지
  function scopeConflict() {
    const ta = $('scopeNotes');
    const rev = $('revisions');
    if (!ta || !rev) return null;
    if (String(rev.value).trim() === '') return null;
    const notes = notesRevisionCount(ta.value);
    if (notes === null) return null;
    const revisions = clamp(num(rev.value), 0, 20);
    if (notes === revisions) return null;
    return { notes, revisions };
  }

  // 특약 입력란 아래·내보내기 버튼 위에 같은 경고를 띄운다.
  // 직접 고친 특약은 보존되지만, 두 숫자가 다르다는 사실은 내보내기 전에 반드시 보여야 한다.
  function renderScopeConflict() {
    const info = scopeConflict();
    const notesText = info ? (info.notes > 0 ? `기본 수정 ${info.notes}회` : '기본 수정 미포함') : '';
    const revText = info ? (info.revisions > 0 ? `수정 ${info.revisions}회` : '수정 미포함') : '';
    const syncLabel = info
      ? (info.revisions > 0 ? `특약 문구를 ${info.revisions}회로 맞추기` : '특약 문구를 ‘미포함’으로 맞추기')
      : '';
    const btn = info ? `<button type="button" class="btn btn-outline btn-xs scope-sync-btn" data-scope-sync="1">${syncLabel}</button>` : '';
    const why = scopeNotesDirty
      ? '직접 고치신 특약은 덮어쓰지 않았습니다.'
      : '특약 문구와 위의 수정 횟수가 다릅니다.';

    const htmls = {
      scopeNotesWarn: info
        ? `<strong>⚠️ 특약 문구는 ‘${notesText}’, 계산은 ${revText} 기준입니다.</strong><span>${why} 견적서에는 특약 그대로 ‘${notesText}’가 찍히고, 항목 금액과 투입 시간은 ${revText}로 계산됩니다.</span>${btn}`
        : '',
      exportWarn: info
        ? `<strong>⚠️ 내보내기 전 확인</strong><span>특약 ‘${notesText}’ ≠ ${revText}. 이대로 카톡·PDF로 나가면 두 숫자가 함께 표시됩니다.</span>${btn}`
        : ''
    };
    Object.keys(htmls).forEach((id) => {
      const el = $(id);
      if (!el) return;
      const html = htmls[id];
      el.hidden = !html;
      // 같은 내용이면 다시 그리지 않는다. (다시 그리면 누르려던 버튼이 사라져 첫 클릭이 먹통이 된다)
      if (el.dataset.warnHtml === html) return;
      el.dataset.warnHtml = html;
      el.innerHTML = html;
    });
  }

  /* ------------------------- 계산 로직 ------------------------- */
  function compute(s) {
    const mode = s.mode === 'target' ? 'target' : 'rate';
    const taxType = s.taxType || 'free_33';
    const platformFee = clamp(num(s.platformFee), 0, 25);
    const platformLeadCost = clamp(num(s.platformLeadCost), 0, 1000000);
    const directCost = clamp(num(s.directCost), 0, 99999999);

    let hours = 0;
    let hourlyRate = 0;
    let revisions = 0;
    let revHours = 0;
    let revisionTotalHours = 0;
    let totalHours = 0;
    let baseLabor = 0;   // 내 인건비 성격의 순수 작업 가치
    let desiredNet = 0;  // 목표 실수령액 모드에서 사용자가 원하는 통장 입금액

    if (mode === 'rate') {
      hours = clamp(num(s.hours), 0, 999);
      hourlyRate = clamp(num(s.hourlyRate), 0, 9999999);
      revisions = clamp(num(s.revisions), 0, 20);
      revHours = clamp(num(s.revHours), 0, 50);
      revisionTotalHours = revisions * revHours;
      totalHours = hours + revisionTotalHours;
      baseLabor = totalHours * hourlyRate;
    } else {
      desiredNet = clamp(num(s.targetNet), 0, 999999999);
      totalHours = clamp(num(s.targetHours), 0, 999);
      hours = totalHours;
      revisionTotalHours = 0;
      baseLabor = desiredNet;
    }

    // 직접비용 + 건당 플랫폼 발송비(숨고캐시 등)를 회수해야 하는 금액까지 더한 목표치
    const targetNet = baseLabor + directCost + platformLeadCost;

    // 플랫폼 수수료율 인자
    const feeRatio = 1 - (platformFee / 100);

    let clientQuote = 0; // 견적서 표기 최종 청구금액
    let supplyValue = 0; // 공급가액
    let vatAmount = 0;   // 부가세
    let taxWithheld = 0; // 원천징수 3.3% 공제액
    let actualNet = 0;   // 통장에 들어오는 실제 실수령액(경비 회수분 제외)

    if (taxType === 'free_33') {
      // 3.3% 원천징수 대상 프리랜서:
      // 실수령 = 세전 청구금액 * feeRatio * (1 - 0.033) - 직접비용 - 건당 발송비
      // 세전 청구금액 = targetNet / (feeRatio * (1 - 0.033))
      clientQuote = Math.round(targetNet / (feeRatio * 0.967));
      supplyValue = clientQuote;
      vatAmount = 0;
      const payout = clientQuote * feeRatio; // 플랫폼 수수료를 뗀 지급액에 3.3%를 원천징수한다
      taxWithheld = Math.round(payout * 0.033);
      actualNet = Math.round(payout - taxWithheld - directCost - platformLeadCost);
    } else if (taxType === 'vat_taxable') {
      // 일반과세자 (세금계산서 발행):
      // 공급가액 = targetNet / feeRatio, 부가세 10% 별도 추가
      supplyValue = Math.round(targetNet / feeRatio);
      vatAmount = Math.round(supplyValue * 0.1);
      clientQuote = supplyValue + vatAmount; // 합계금액 (VAT 포함)
      actualNet = Math.round(supplyValue * feeRatio - directCost - platformLeadCost);
    } else {
      // 면세 / 간이과세 (VAT 없음)
      supplyValue = Math.round(targetNet / feeRatio);
      vatAmount = 0;
      clientQuote = supplyValue;
      actualNet = Math.round(supplyValue * feeRatio - directCost - platformLeadCost);
    }

    const platformFeeAmount = Math.round(supplyValue * (platformFee / 100));
    const effectiveHourly = totalHours > 0 ? Math.round(actualNet / totalHours) : 0;
    const impliedHourly = totalHours > 0 ? Math.round(baseLabor / totalHours) : 0;

    return {
      mode, hours, hourlyRate, revisions, revHours, revisionTotalHours, totalHours,
      directCost, taxType, platformFee, platformLeadCost, platformFeeAmount,
      baseLabor, targetNet, supplyValue, vatAmount, taxWithheld,
      clientQuote, actualNet, effectiveHourly, impliedHourly, desiredNet
    };
  }

  /* ------------------------- Underpricing 진단 ------------------------- */
  function analyze(c, plannedRaw, vatMode) {
    // 예산을 비우면(빈 문자열) 손해·마진 진단을 아예 띄우지 않는다
    const raw = String(plannedRaw === null || plannedRaw === undefined ? '' : plannedRaw).trim();
    const planned = clamp(num(raw), 0, 999999999);
    if (!raw || !(planned > 0)) return null;

    // 일반과세자에서만 '부가세 별도'가 의미를 가진다. 다른 세무 유형에서는 부가세 포함으로 본다.
    const vatExcluded = c.taxType === 'vat_taxable' && vatMode === 'excluded';

    // 만약 클라이언트가 제시한 금액(planned)으로 수락했을 때:
    const feeRatio = 1 - (c.platformFee / 100);
    let plannedNet = 0;
    let plannedSupply = planned;  // 제시 금액의 공급가액
    let plannedTotal = planned;   // 제시 금액의 부가세 포함 합계
    if (c.taxType === 'free_33') {
      const plannedPayout = planned * feeRatio;
      const plannedWithheld = Math.round(plannedPayout * 0.033);
      plannedNet = Math.round(plannedPayout - plannedWithheld - c.directCost - c.platformLeadCost);
    } else if (c.taxType === 'vat_taxable') {
      // 부가세 포함: 제시 금액이 합계 → 공급가액은 ÷1.1 / 부가세 별도: 제시 금액이 공급가액 → 합계는 ×1.1
      if (vatExcluded) {
        plannedSupply = planned;
        plannedTotal = Math.round(planned * 1.1);
      } else {
        plannedSupply = Math.round(planned / 1.1);
        plannedTotal = planned;
      }
      plannedNet = Math.round(plannedSupply * feeRatio - c.directCost - c.platformLeadCost);
    } else {
      plannedNet = Math.round(planned * feeRatio - c.directCost - c.platformLeadCost);
    }

    const plannedHourly = c.totalHours > 0 ? Math.round(plannedNet / c.totalHours) : 0;
    const gap = c.clientQuote - plannedTotal; // 적정 견적가(부가세 포함 합계)와 같은 기준으로 비교

    if (plannedHourly < MIN_WAGE_2026) {
      return {
        level: 'loss',
        planned,
        plannedSupply,
        plannedTotal,
        vatExcluded,
        plannedHourly,
        gap,
        minWageGap: MIN_WAGE_2026 - plannedHourly,
        msg: `최저시급 미달 경고! 총 ${hrs(c.totalHours)}시간 투입 시 시급 ${won(plannedHourly)}꼴로 2026년 최저시급(${won(MIN_WAGE_2026)})보다 낮습니다.`
      };
    }
    if (gap > 0) {
      return {
        level: 'low',
        planned,
        plannedSupply,
        plannedTotal,
        vatExcluded,
        plannedHourly,
        gap,
        msg: `적정 견적가보다 ${won(gap)} 낮습니다. 수수료와 세금을 빼면 시급은\u00A0${won(plannedHourly)}입니다.`
      };
    }
    return {
      level: 'good',
      planned,
      plannedSupply,
      plannedTotal,
      vatExcluded,
      plannedHourly,
      gap,
      gain: plannedTotal - c.clientQuote,
      msg: `충분한 마진입니다! 총 ${hrs(c.totalHours)}시간 기준 실수령 시급은\u00A0${won(plannedHourly)}입니다.`
    };
  }

  /* ------------------------- UI 렌더링 ------------------------- */
  function render(s) {
    const c = compute(s);
    const vatMode = s.budgetVatMode === 'excluded' ? 'excluded' : 'included';
    const diag = analyze(c, s.plannedBudget, vatMode);
    renderBudgetVatToggle(c, vatMode);

    // 접힌 ‘2. 기본 정보’ 헤더에 현재 상호명을 보여 준다
    const bizChip = $('bizNameChip');
    if (bizChip) {
      const name = String(s.bizName || '').trim();
      bizChip.textContent = name || '상호명 미입력';
      bizChip.classList.toggle('is-empty', !name);
    }

    // 견적서 헤더 & 메타
    const feeVal = $('platformFeeVal');
    if (feeVal) feeVal.textContent = `${c.platformFee}%`;
    const previewTotal = $('previewTotal');
    if (previewTotal) previewTotal.textContent = won(c.clientQuote);

    const netAmountEl = $('netAmount');
    if (netAmountEl) netAmountEl.textContent = won(c.actualNet);

    const effHourlyEl = $('effHourly');
    if (effHourlyEl) effHourlyEl.textContent = `${won(c.effectiveHourly)}/시간`;

    const totalHoursEl = $('totalHours');
    if (totalHoursEl) {
      totalHoursEl.textContent = `${hrs(c.totalHours)}시간`;
      $('hoursDetail').textContent = c.mode === 'rate'
        ? `기본 ${hrs(c.hours)}시간 + 수정 ${hrs(c.revisionTotalHours)}시간`
        : '직접 입력';
    }

    // 목표 실수령액 모드 안내 (실효 시급 / 최저시급 진단)
    const targetWarn = $('targetWarn');
    if (targetWarn) {
      if (c.mode === 'target' && c.totalHours > 0 && c.desiredNet > 0) {
        if (c.effectiveHourly < MIN_WAGE_2026) {
          targetWarn.className = 'inline-warn is-loss';
          targetWarn.innerHTML = `실효 시급 <strong><span class="amt">${won(c.effectiveHourly)}</span></strong> — 2026년 최저시급 <span class="amt">${won(MIN_WAGE_2026)}</span>보다 <strong><span class="amt">${won(MIN_WAGE_2026 - c.effectiveHourly)}</span></strong> 낮습니다. 목표 실수령액을 올리거나 투입 시간을 줄여 보세요.`;
        } else {
          targetWarn.className = 'inline-warn is-ok';
          targetWarn.innerHTML = `실효 시급 <strong><span class="amt">${won(c.effectiveHourly)}</span></strong> — 2026년 최저시급보다 <strong><span class="amt">${won(c.effectiveHourly - MIN_WAGE_2026)}</span></strong> 높습니다.`;
        }
        targetWarn.style.display = 'block';
      } else {
        targetWarn.style.display = 'none';
      }
    }

    // 언더프라이싱 진단 카드
    const diagBox = $('diagBox');
    if (diagBox) {
      if (diag) {
        const ratio = diag.plannedHourly / MIN_WAGE_2026 * 100;
        const below = ratio < 100;
        const heading = { loss: '⚠ 고객 제시 금액 손해 경고', low: '고객 제시 금액 마진 부족', good: '고객 제시 금액 적정 마진' };
        diagBox.className = `diag-box is-${diag.level}`;
        diagBox.innerHTML = `
          <h3>${heading[diag.level]}</h3>
          <dl class="result-grid budget-grid">
            <div><dt>고객 제시 금액</dt><dd>${won(diag.planned)}</dd>${diag.vatExcluded ? `<small>부가세 포함 ${won(diag.plannedTotal)}</small>` : ''}</div>
            <div><dt>적정 견적 대비 ${diag.gap > 0 ? '부족' : '여유'} 금액</dt><dd>${won(Math.abs(diag.gap))}</dd></div>
            <div><dt>제시 금액 기준 예상 시급</dt><dd>약 ${won(diag.plannedHourly)}</dd></div>
            <div><dt>2026년 최저시급</dt><dd>${won(MIN_WAGE_2026)}</dd></div>
          </dl>
          <div class="wage-compare">
            <strong>최저시급 대비 ${ratio === 100 ? '동일한 수준' : `약 ${Math.abs(100 - ratio).toFixed(1)}% ${below ? '낮은' : '높은'} 수준`}</strong>
            <progress aria-label="최저시급 대비 예상 시급" value="${Math.max(0, Math.min(ratio, 100))}" max="100"></progress>
            <div><span>예상 시급 ${ratio.toFixed(1)}%</span><span>최저시급 100%</span></div>
          </div>
          <p class="budget-note">${diag.level === 'good' ? '현재 제시 금액으로 목표 견적을 충족합니다.' : '투입 시간 대비 수익성을 고려해 견적 금액 재협상을 권장합니다.'}</p>`;
        diagBox.style.display = 'block';
      } else {
        diagBox.style.display = 'none';
        diagBox.innerHTML = '';
      }
    }

    // 견적서 시트 본문 렌더링
    renderPreviewSheet(s, c);
    refreshSignatureUi();
    renderScopeConflict();
  }

  // 일반과세자에서만 '부가세 포함 / 부가세 별도' 선택을 보여 준다 (간이·면세에서는 숨김)
  function renderBudgetVatToggle(c, vatMode) {
    const row = $('budgetVatRow');
    if (!row) return;
    const show = c.taxType === 'vat_taxable';
    row.hidden = !show;
    document.querySelectorAll('[data-budget-vat]').forEach((btn) => {
      const on = btn.getAttribute('data-budget-vat') === vatMode;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const note = $('budgetVatNote');
    if (note) {
      note.hidden = !show;
      note.textContent = vatMode === 'excluded'
        ? '제시 금액을 공급가액으로 보고, 부가세 10%를 더한 합계로 적정가와 비교합니다.'
        : '제시 금액을 부가세 포함 합계로 보고, 공급가액(÷1.1)으로 실수령을 계산합니다.';
    }
  }

  function renderPreviewSheet(s, c) {
    const sheet = $('quoteSheet');
    if (!sheet) return;

    const biz = (s.bizName || '').trim() || '프리랜서 상호 / 성명';
    const phone = (s.bizPhone || '').trim();
    const email = (s.bizEmail || '').trim();
    const client = (s.clientName || '').trim() || '클라이언트 / 고객사명';
    const contactName = (s.clientContactName || '').trim();
    const contactPhone = (s.clientPhone || '').trim();
    const contactLine = contactName
      ? (contactPhone ? `${contactName} ${contactPhone}` : contactName)
      : (contactPhone ? `연락처 ${contactPhone}` : '');
    const signature = String(s.signature || '');
    const title = (s.jobTitle || '').trim() || '프로젝트 작업명';
    const docNo = (s.quoteNoInput || '').trim() || 'QR-00000000-00';
    const days = validDaysOf(s);

    let taxBadge = '';
    if (c.taxType === 'free_33') taxBadge = '사업소득 3.3% 원천징수 대상';
    else if (c.taxType === 'vat_taxable') taxBadge = '일반과세 (세금계산서 발행 / VAT 10% 별도)';
    else if (c.taxType === 'simple_tax') taxBadge = '간이과세자 (부가세 별도 없음)';
    else taxBadge = '면세사업자 (부가세 없음)';

    // 견적서 항목 금액은 실제 청구 금액(공급가액)과 합이 맞도록 표시한다.
    // 단가·직접 경비 모두 같은 역산 배율(수수료·원천징수)을 적용하므로 ‘내 시급 ÷ 배율’로 독립 검산된다.
    // 생기는 몇 원의 반올림 차이는 마지막 인건비 행이 흡수한다.
    const b = quoteBreakdown(c);
    const items = quoteLineItems(s, c, b);

    const lines = items.map((it) => `
          <tr>
            <td>
              <strong>${esc(it.name)}</strong>
              <div class="sheet-subdesc">${esc(it.desc)}</div>
            </td>
            <td class="cell-center">${esc(it.qtyText)}</td>
            <td class="cell-right col-price">${won(it.unitPrice)}</td>
            <td class="cell-right"><strong>${won(it.amount)}</strong></td>
          </tr>`);

    if (!lines.length) {
      lines.push('<tr><td colspan="4" class="cell-center sheet-empty">금액과 일정을 입력하면 이곳에 항목별 내역이 자동으로 표시됩니다.</td></tr>');
    }

    sheet.innerHTML = `
      <div class="sheet-header">
        <div class="sheet-biz">
          ${sheetLogoHtml(biz)}
          <div class="sheet-biz-info">
            <h2 class="sheet-biz-name">${esc(biz)}</h2>
            ${phone ? `<div class="sheet-biz-contact"><span class="sheet-contact-label">연락처</span> ${esc(phone)}</div>` : ''}
            ${email ? `<div class="sheet-biz-contact"><span class="sheet-contact-label">이메일</span> ${esc(email)}</div>` : ''}
          </div>
        </div>
        <div class="sheet-meta">
          <h1 class="sheet-title">견 적 서</h1>
          <div class="sheet-no">문서번호: ${esc(docNo)}</div>
          <div class="sheet-date">발행일: ${esc(quoteStamp)}</div>
          <div class="sheet-valid">유효기간: ${esc(validUntil(days))}까지</div>
        </div>
      </div>

      <div class="sheet-recipient">
        <div class="sheet-label">수신 (귀하)</div>
        <div class="sheet-client-name">${esc(client)} 님</div>
        ${contactLine ? `<div class="sheet-client-contact">담당: ${esc(contactLine)}</div>` : ''}
        <div class="sheet-project-title"><strong>프로젝트:</strong> ${esc(title)}</div>
        <div class="sheet-tax-badge">${esc(taxBadge)}</div>
      </div>

      <table class="sheet-table">
        <thead>
          <tr>
            <th class="col-item">항목 및 내역</th>
            <th class="col-qty"><span class="th-long">${c.mode === 'rate' ? '수량 / 시간' : '수량'}</span><span class="th-short">수량</span></th>
            <th class="col-price">단가</th>
            <th class="col-amount">금액</th>
          </tr>
        </thead>
        <tbody>${lines.join('')}
        </tbody>
      </table>

      <div class="sheet-summary">
        <div class="sheet-summary-box">
          <div class="sheet-sum-row">
            <span>공급가액</span>
            <strong>${won(c.supplyValue)}</strong>
          </div>
          ${c.vatAmount > 0 ? `
          <div class="sheet-sum-row">
            <span>부가가치세 (10%)</span>
            <strong>${won(c.vatAmount)}</strong>
          </div>` : ''}
          <div class="sheet-sum-total">
            <span>총 견적금액 (청구액)</span>
            <em>${won(c.clientQuote)}</em>
          </div>
        </div>
      </div>

      <div class="sheet-terms">
        <h4>작업 범위 및 특약 사항</h4>
        <p>${esc(s.scopeNotes || '착수금 50%, 잔금 50% 지급 기준.')}</p>
        ${s.bizBank ? `<p class="sheet-bank"><strong>입금 계좌:</strong> ${esc(s.bizBank)}</p>` : ''}
      </div>

      <div class="sheet-footer">
        <p class="sheet-footer-note">위와 같이 견적합니다.</p>
        <p class="sheet-footer-sign"><strong>${esc(biz)}</strong>${signature ? `<img class="sheet-sign-img" src="${esc(signature)}" alt="발신자 서명">` : ''}</p>
      </div>

      ${!isPro ? `<div class="sheet-watermark">PREVIEW 견적라이트</div>` : ''}
    `;

    bindSheetLogoFallback();
    renderSheetCalcNote(c, b);
  }

  // 견적서 품목 줄과 금액을 한 곳에서 계산해 화면과 엑셀 장부가 같은 숫자를 쓰게 한다.
  function quoteBreakdown(c) {
    const grossFactor = c.targetNet > 0 ? c.supplyValue / c.targetNet : 1;
    const costInput = c.directCost + c.platformLeadCost;
    const hasCostRow = costInput > 0;
    const costAmount = hasCostRow ? Math.round(costInput * grossFactor) : 0;
    const unitRate = c.totalHours > 0 ? Math.round((c.baseLabor * grossFactor) / c.totalHours) : 0;

    const hoursShown = c.mode === 'rate' ? c.hours : c.totalHours;
    const revHoursShown = c.mode === 'rate' ? c.revisionTotalHours : 0;
    let amountBasic = unitRate * hoursShown;
    let amountRev = unitRate * revHoursShown;
    const amountCost = costAmount;
    const restGap = c.supplyValue - amountBasic - amountRev - amountCost;
    if (restGap !== 0) {
      if (revHoursShown > 0) amountRev += restGap;
      else amountBasic += restGap;
    }
    return { grossFactor, costInput, hasCostRow, costAmount, unitRate, hoursShown, revHoursShown, amountBasic, amountRev, amountCost };
  }

  // 품목 줄 목록 (화면 표·단건 엑셀·전체 엑셀 품목 상세가 공유)
  function quoteLineItems(s, c, b) {
    const items = [];
    const title = (s.jobTitle || '').trim() || '프로젝트 작업명';
    if (c.totalHours > 0) {
      if (c.mode === 'rate') {
        items.push({
          name: '기본 작업 및 기획',
          desc: `${title} 본작업 수행`,
          qty: c.hours, qtyText: `${hrs(c.hours)}시간`, unit: '시간',
          unitPrice: b.unitRate, amount: b.amountBasic
        });
        if (c.revisions > 0) {
          items.push({
            name: '피드백 및 수정 작업',
            desc: `기본 포함 · 보완 수정 ${c.revisions}회`,
            qty: c.revisionTotalHours, qtyText: `${hrs(c.revisionTotalHours)}시간`, unit: '시간',
            unitPrice: b.unitRate, amount: b.amountRev
          });
        }
      } else {
        items.push({
          name: '프로젝트 작업비',
          desc: '기획·작업·검수까지 포함한 일괄 견적',
          qty: 1, qtyText: '1식', unit: '식',
          unitPrice: b.amountBasic, amount: b.amountBasic
        });
      }
    }

    if (b.amountCost !== 0) {
      const costParts = [];
      if (c.directCost > 0) costParts.push('라이선스·스톡·출장 실비');
      if (c.platformLeadCost > 0) costParts.push('견적 발송 실비');
      items.push({
        name: '직접 경비',
        desc: `${costParts.join(' · ') || '제반 실비'} (수수료·세금 포함)`,
        qty: 1, qtyText: '1건', unit: '건',
        unitPrice: b.amountCost, amount: b.amountCost
      });
    }
    return items;
  }

  // 견적서 단가가 왜 내 시급보다 높게 보이는지(세금·수수료 역산) 화면에서만 설명한다. 인쇄물에는 들어가지 않는다.
  function renderSheetCalcNote(c, info) {
    const el = $('sheetCalcNote');
    if (!el) return;
    const baseUnit = c.totalHours > 0 ? Math.round(c.baseLabor / c.totalHours) : 0;
    const shownUnit = info && info.unitRate ? info.unitRate : 0;
    if (!(c.totalHours > 0 && shownUnit > 0 && baseUnit > 0 && c.targetNet > 0)) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    const parts = [];
    if (c.taxType === 'free_33') parts.push('원천징수 3.3%');
    if (c.platformFee > 0) parts.push(`플랫폼 수수료 ${c.platformFee}%`);
    const divisor = info && info.grossFactor > 0 ? (1 / info.grossFactor) : 1;
    const divisorText = Number.isFinite(divisor) ? divisor.toFixed(4) : '1';
    const grossLine = parts.length
      ? `견적서 단가 ${won(shownUnit)} = 내 시급 ${won(baseUnit)} ÷ ${divisorText} (${parts.join(' · ')})`
      : `견적서 단가 ${won(shownUnit)} = 내 시급 ${won(baseUnit)}`;
    const costLine = info.costInput > 0
      ? ` 직접 경비 ${won(info.costInput)}도 같은 배율로 <strong>${won(info.costAmount)}</strong>으로 청구해, 수수료·세금을 떼고 나면 실비가 그대로 돌아옵니다.`
      : '';
    el.hidden = false;
    el.innerHTML = `<strong>단가 계산 근거 (화면 전용 · 인쇄물에는 안 나감)</strong>`
      + `<span>단가가 내 시급보다 높게 보이는 건 세금·수수료를 역산한 값이기 때문입니다. ${grossLine}</span>`
      + `<span>${costLine ? costLine.trim() + ' ' : ''}반올림 때문에 마지막 항목 금액이 단가×수량과 몇 원 다를 수 있지만, 합계는 공급가액과 정확히 일치합니다.</span>`;
  }

  /* ------------------------- 견적서 상호 로고 ------------------------- */
  // 저장된 설정(logoType): upload(PRO 이미지)이면 upload, 그 밖에는 상호명만.
  function storedLogoType() {
    return profile.logoType === 'upload' ? 'upload' : 'text';
  }

  // 실제로 화면·인쇄에 적용할 로고 방식 (무료 상태에서는 업로드를 상호명만으로 안전 폴백)
  function effectiveLogoType() {
    return (storedLogoType() === 'upload' && isPro && profile.logoImage) ? 'upload' : 'text';
  }

  function sheetLogoHtml(biz) {
    if (effectiveLogoType() === 'upload') {
      return `<img class="sheet-logo sheet-logo-img" data-logo-img="1" src="${esc(String(profile.logoImage))}" alt="${esc(biz)} 로고">`;
    }
    return '';
  }

  // 이미지 로드 실패 시 자동으로 '상호명만'으로 안전 폴백
  function bindSheetLogoFallback() {
    const sheet = $('quoteSheet');
    if (!sheet) return;
    const img = sheet.querySelector('[data-logo-img]');
    if (!img) return;
    img.addEventListener('error', () => {
      profile.logoType = 'text';
      profile.logoImage = '';
      saveJson(PROFILE_KEY, profile);
      renderLogoControls();
      showToast('저장된 로고 이미지를 불러오지 못해 상호명만 표시로 되돌렸습니다.');
      render(readForm());
    }, { once: true });
  }

  function logoSizeKb(dataUrl) {
    return Math.max(1, Math.round(String(dataUrl || '').length / 1024));
  }

  // 로고 방식(상호명만 / 내 로고 이미지 PRO) 선택과 업로드 상자를 그림
  function renderLogoControls() {
    const stored = storedLogoType();
    const shown = (stored === 'upload' && !isPro) ? 'text' : stored;

    document.querySelectorAll('.logo-option').forEach((btn) => {
      const t = btn.getAttribute('data-logo-type');
      btn.classList.toggle('is-active', t === shown);
      btn.setAttribute('aria-checked', t === shown ? 'true' : 'false');
      btn.classList.toggle('is-locked', t === 'upload' && !isPro);
    });

    const uploadBox = $('logoUploadBox');
    if (uploadBox) {
      uploadBox.hidden = shown !== 'upload';
      const prev = $('logoPreview');
      if (prev) {
        if (profile.logoImage) { prev.src = profile.logoImage; prev.hidden = false; }
        else { prev.removeAttribute('src'); prev.hidden = true; }
      }
      const clearBtn = $('logoClearBtn');
      if (clearBtn) clearBtn.disabled = !profile.logoImage;
      const fileLabel = $('logoFileLabel');
      if (fileLabel) fileLabel.textContent = profile.logoImage ? '이미지 교체' : '이미지 선택';
    }

    renderLogoSummary();
  }

  // 내 정보 모달의 로고 요약 칩 (지금 고른 모양 그대로 + 메인 카드에서 바로 변경)
  function renderLogoSummary() {
    const el = $('logoSummaryValue');
    if (!el) return;
    const stored = storedLogoType();
    el.textContent = stored === 'upload'
      ? ((isPro && profile.logoImage) ? '내 로고 이미지 (PRO)' : '내 로고 이미지 (PRO) · 무료에서는 상호명만 표시')
      : '상호명만';

    const prev = $('logoSummaryPreview');
    if (!prev) return;
    if (effectiveLogoType() === 'upload') {
      prev.innerHTML = `<img data-logo-summary-img="1" src="${esc(String(profile.logoImage))}" alt="">`;
      prev.title = '내 로고 이미지 (PRO)';
      const img = prev.querySelector('[data-logo-summary-img]');
      if (img) img.addEventListener('error', () => { img.style.display = 'none'; }, { once: true });
    } else {
      prev.innerHTML = '<span class="logo-summary-glyph">상호명</span>';
      prev.title = '상호명만';
    }
  }

  // 업로드 이미지를 canvas 로 축소·압축해 Data URL(100KB 이하 목표)로 만든다.
  function compressLogo(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      const cleanup = () => { try { URL.revokeObjectURL(url); } catch (_) { } };
      image.onload = () => {
        try {
          const srcW = image.naturalWidth || image.width;
          const srcH = image.naturalHeight || image.height;
          if (!srcW || !srcH) throw new Error('empty');
          let probe = '';
          try {
            const c = document.createElement('canvas');
            c.width = 1; c.height = 1;
            probe = c.toDataURL('image/webp');
          } catch (_) { probe = ''; }
          const supportsWebp = probe.indexOf('data:image/webp') === 0;
          const mime = supportsWebp ? 'image/webp' : 'image/jpeg';
          const baseScale = Math.min(1, LOGO_MAX_DIM / Math.max(srcW, srcH));
          const dimSteps = [1, 0.82, 0.66, 0.52, 0.4, 0.3];
          const qualitySteps = supportsWebp ? [0.92, 0.84, 0.76, 0.68, 0.6, 0.5] : [0.9, 0.82, 0.74, 0.66, 0.58];
          let last = null;
          for (const d of dimSteps) {
            const w = Math.max(1, Math.round(srcW * baseScale * d));
            const h = Math.max(1, Math.round(srcH * baseScale * d));
            const canvas = document.createElement('canvas');
            canvas.width = w; canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('canvas');
            if (mime === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); }
            ctx.drawImage(image, 0, 0, w, h);
            for (const q of qualitySteps) {
              const dataUrl = canvas.toDataURL(mime, q);
              last = { dataUrl, w, h };
              if (dataUrl.length <= LOGO_MAX_DATA_BYTES) { cleanup(); resolve(last); return; }
            }
          }
          cleanup();
          resolve(last || { dataUrl: '', w: 0, h: 0 });
        } catch (err) {
          cleanup();
          reject(err);
        }
      };
      image.onerror = () => { cleanup(); reject(new Error('decode')); };
      image.src = url;
    });
  }

  async function handleLogoFile(file) {
    if (!isPro) { openProGate('logo'); return; }
    if (!file) return;
    const typeOk = LOGO_ALLOWED_TYPES.indexOf(file.type) !== -1 || /\.(png|jpe?g|webp)$/i.test(String(file.name || ''));
    if (!typeOk) { showToast('PNG · JPG · WebP 이미지 파일만 올릴 수 있습니다.'); return; }
    if (file.size > LOGO_MAX_FILE_BYTES) { showToast('파일이 너무 큽니다. 5MB 이하 이미지를 올려 주세요.'); return; }

    try {
      const out = await compressLogo(file);
      if (!out || !out.dataUrl) throw new Error('encode');
      profile.logoImage = out.dataUrl;
      profile.logoType = 'upload';
      saveJson(PROFILE_KEY, profile);
      renderLogoControls();
      render(readForm());
      const tooBig = out.dataUrl.length > LOGO_MAX_DATA_BYTES;
      showToast(tooBig
        ? `이미지를 더 줄이지 못했습니다 (${logoSizeKb(out.dataUrl)}KB). 투명 배경 PNG·WebP로 다시 시도해 주세요.`
        : `로고를 저장했습니다 (${out.w}×${out.h}px · 약 ${logoSizeKb(out.dataUrl)}KB)`);
    } catch (_) {
      showToast('이미지를 처리하지 못했습니다. 다른 PNG·JPG·WebP 파일로 다시 시도해 주세요.');
      renderLogoControls();
    }
  }

  function clearLogoImage() {
    profile.logoImage = '';
    if (profile.logoType === 'upload') profile.logoType = 'text';
    saveJson(PROFILE_KEY, profile);
    renderLogoControls();
    render(readForm());
    showToast('로고 이미지를 지웠습니다. 이제 상호명만 표시됩니다.');
  }

  /* ------------------------- 발신자 서명 (캔버스 패드) ------------------------- */
  // 무료: 그리기 + 이번 견적에 한 번 적용. PRO: 내 정보에 저장해 새 견적에서도 재사용.
  const SIGN_MAX_WIDTH = 600;   // 저장하는 서명 이미지의 최대 가로 픽셀
  const SIGN_INK = '#1A202C';
  let signStrokes = [];         // [[{x, y}, ...], ...] 캔버스 CSS 좌표
  let signDrawing = false;
  let signPadSize = { w: 0, h: 0 };

  function signPadDpr() {
    return Math.max(2, Math.min(3, Number(window.devicePixelRatio) || 1));
  }

  function initSignPad() {
    const pad = $('signPad');
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = signPadDpr();
    signPadSize = { w: rect.width, h: rect.height };
    pad.width = Math.round(rect.width * dpr);
    pad.height = Math.round(rect.height * dpr);
    const ctx = pad.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSignStrokes();
  }

  function paintStrokes(ctx) {
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = SIGN_INK;
    ctx.fillStyle = SIGN_INK;
    signStrokes.forEach((stroke) => {
      if (!stroke.length) return;
      if (stroke.length === 1) {
        // 점만 찍은 경우도 보이게
        ctx.beginPath();
        ctx.arc(stroke[0].x, stroke[0].y, 1.1, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      ctx.beginPath();
      stroke.forEach((pt2, i) => { if (i === 0) ctx.moveTo(pt2.x, pt2.y); else ctx.lineTo(pt2.x, pt2.y); });
      ctx.stroke();
    });
  }

  function drawSignStrokes() {
    const pad = $('signPad');
    if (!pad) return;
    const ctx = pad.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, signPadSize.w || pad.width, signPadSize.h || pad.height);
    paintStrokes(ctx);
    const hint = $('signPadHint');
    if (hint) hint.hidden = signStrokes.length > 0;
  }

  function signPointFromEvent(e) {
    const pad = $('signPad');
    const rect = pad.getBoundingClientRect();
    return {
      x: Math.min(Math.max(e.clientX - rect.left, 0), rect.width),
      y: Math.min(Math.max(e.clientY - rect.top, 0), rect.height)
    };
  }

  function clearSignPad() {
    signStrokes = [];
    drawSignStrokes();
  }

  function signHasInk() {
    return signStrokes.some((s) => s.length > 0);
  }

  // 그린 서명에서 여백을 잘라내고 가로 600px 이내 PNG(투명 배경)로 만든다.
  function exportSignature() {
    if (!signHasInk()) return '';
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    signStrokes.forEach((stroke) => stroke.forEach((p) => {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }));
    const padW = signPadSize.w || 1;
    const padH = signPadSize.h || 1;
    const margin = 5;
    minX = Math.max(0, minX - margin);
    minY = Math.max(0, minY - margin);
    maxX = Math.min(padW, maxX + margin);
    maxY = Math.min(padH, maxY + margin);
    const cropW = Math.max(8, maxX - minX);
    const cropH = Math.max(8, maxY - minY);
    const dpr = signPadDpr();
    const scale = Math.min(1, SIGN_MAX_WIDTH / (cropW * dpr));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(cropW * dpr * scale));
    canvas.height = Math.max(1, Math.round(cropH * dpr * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const k = dpr * scale;
    ctx.setTransform(k, 0, 0, k, -minX * k, -minY * k);
    paintStrokes(ctx);
    try { return canvas.toDataURL('image/png'); } catch (_) { return ''; }
  }

  function setSignMsg(type, text) {
    const el = $('signMsg');
    if (!el) return;
    if (!text) {
      el.style.display = 'none';
      el.textContent = '';
      el.className = 'license-msg';
      return;
    }
    el.className = `license-msg is-${type}`;
    el.textContent = text;
    el.style.display = 'block';
  }

  // 견적서 하단 상태 줄과 모달 안 버튼 표시를 지금 상태에 맞춘다.
  function refreshSignatureUi() {
    const saved = String(profile.signature || '');
    const applied = !!currentSignature;
    const isSaved = applied && !!saved && currentSignature === saved;

    const status = $('signStatus');
    if (status) {
      if (!applied) status.textContent = '서명 없음 · 하단에 서명 없이 출력됩니다';
      else if (isSaved) status.textContent = '저장된 서명 사용 중 · 새 견적에도 그대로 적용됩니다';
      else if (isPro) status.textContent = '이번 견적에만 적용됨 · 내 정보에 저장하면 매번 쓸 수 있습니다';
      else status.textContent = '서명 적용됨 · 이번 견적에만 적용됩니다 (새 견적에서는 사라짐)';
    }
    const openBtn = $('signatureBtn');
    if (openBtn) openBtn.classList.toggle('is-applied', applied);

    const savedBox = $('signSavedBox');
    if (savedBox) {
      const showSaved = isPro && !!saved;
      savedBox.hidden = !showSaved;
      const img = $('signSavedPreview');
      if (img) {
        if (showSaved) img.src = saved;
        else img.removeAttribute('src');
      }
    }
    const saveBtn = $('signSaveBtn');
    if (saveBtn) saveBtn.hidden = !(applied && !isSaved);
    const proHint = $('signProHint');
    if (proHint) {
      const showHint = applied && !isSaved;
      proHint.hidden = !showHint;
      if (showHint) {
        proHint.textContent = isPro
          ? '내 정보에 저장하면 새 견적에서 다시 그리지 않아도 됩니다.'
          : '무료는 이번 견적에만 적용됩니다. PRO는 서명을 내 정보에 저장해 새 견적에서도 그대로 씁니다.';
      }
    }
    const removeBtn = $('signRemoveBtn');
    if (removeBtn) removeBtn.hidden = !applied;
  }

  function openSignatureModal() {
    signDrawing = false;
    signStrokes = [];
    setSignMsg(null);
    showModal('signatureModal');
    refreshSignatureUi();
    requestAnimationFrame(() => {
      initSignPad();
      const pad = $('signPad');
      if (pad) { try { pad.focus({ preventScroll: true }); } catch (_) { pad.focus(); } }
    });
  }

  function applySignatureToQuote() {
    if (!signHasInk()) {
      setSignMsg('error', '서명을 먼저 그려 주세요.');
      return;
    }
    const dataUrl = exportSignature();
    if (!dataUrl) {
      setSignMsg('error', '서명을 저장하지 못했습니다. 다시 그려 주세요.');
      return;
    }
    currentSignature = dataUrl;
    signatureSuppressed = false;
    saveState();
    render(readForm());
    hideModal('signatureModal');
    showToast('이번 견적에 발신자 서명을 넣었습니다.');
  }

  function saveSignatureToProfile() {
    if (!currentSignature) {
      setSignMsg('error', '먼저 서명을 그리고 [이번 견적에 적용]을 눌러 주세요.');
      return;
    }
    if (!isPro) { openProGate('signature'); return; }
    const before = String(profile.signature || '');
    profile.signature = currentSignature;
    if (saveJson(PROFILE_KEY, profile)) {
      setSignMsg('ok', '내 정보에 저장했습니다. 새 견적에도 이 서명이 그대로 들어갑니다.');
      showToast('서명을 내 정보에 저장했습니다');
      refreshSignatureUi();
    } else {
      profile.signature = before;
      setSignMsg('error', '저장 공간이 가득 차 서명을 저장하지 못했습니다. 오래된 견적을 지운 뒤 다시 시도해 주세요.');
    }
  }

  function removeSignatureFromQuote() {
    currentSignature = '';
    signatureSuppressed = true;
    saveState();
    render(readForm());
    refreshSignatureUi();
    setSignMsg('ok', '이번 견적에서 서명을 뺐습니다. 저장된 서명은 그대로 남아 있습니다.');
  }

  function bindSignatureEvents() {
    const pad = $('signPad');
    if (pad) {
      pad.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        try { pad.setPointerCapture(e.pointerId); } catch (_) { }
        signDrawing = true;
        signStrokes.push([signPointFromEvent(e)]);
        drawSignStrokes();
        setSignMsg(null);
      });
      pad.addEventListener('pointermove', (e) => {
        if (!signDrawing) return;
        e.preventDefault();
        const stroke = signStrokes[signStrokes.length - 1];
        if (!stroke) return;
        stroke.push(signPointFromEvent(e));
        drawSignStrokes();
      });
      const endStroke = (e) => {
        if (!signDrawing) return;
        signDrawing = false;
        try { pad.releasePointerCapture(e.pointerId); } catch (_) { }
      };
      pad.addEventListener('pointerup', endStroke);
      pad.addEventListener('pointercancel', endStroke);
      // 캔버스 밖으로 나가도 그리던 선은 마무리한다
      window.addEventListener('pointerup', () => { signDrawing = false; });
    }

    const btn = $('signatureBtn');
    if (btn) btn.addEventListener('click', openSignatureModal);
    const clearBtn = $('signClearBtn');
    if (clearBtn) clearBtn.addEventListener('click', () => { clearSignPad(); setSignMsg(null); });
    const applyBtn = $('signApplyBtn');
    if (applyBtn) applyBtn.addEventListener('click', applySignatureToQuote);
    const saveBtn = $('signSaveBtn');
    if (saveBtn) saveBtn.addEventListener('click', saveSignatureToProfile);
    const removeBtn = $('signRemoveBtn');
    if (removeBtn) removeBtn.addEventListener('click', removeSignatureFromQuote);

    const useSaved = $('signSavedUseBtn');
    if (useSaved) useSaved.addEventListener('click', () => {
      if (!profile.signature) return;
      currentSignature = profile.signature;
      signatureSuppressed = false;
      saveState();
      render(readForm());
      hideModal('signatureModal');
      showToast('저장된 서명을 이번 견적에 적용했습니다.');
    });
    const delSaved = $('signSavedDelBtn');
    if (delSaved) delSaved.addEventListener('click', () => {
      if (!profile.signature) return;
      profile.signature = '';
      saveJson(PROFILE_KEY, profile);
      refreshSignatureUi();
      setSignMsg('ok', '저장된 서명을 삭제했습니다. 이번 견적에 넣은 서명은 그대로 남아 있습니다.');
    });

    window.addEventListener('resize', () => {
      const modal = $('signatureModal');
      if (modal && modal.style.display !== 'none') initSignPad();
    });
  }

  /* ------------------------- 토스트 / 클립보드 ------------------------- */
  function showToast(message) {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-show');
      toastTimer = null;
    }, 2400);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) { }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  /* ------------------------- 카카오톡 텍스트 복사 ------------------------- */
  async function copyKakaoText(s) {
    const c = compute(s);
    const biz = (s.bizName || '').trim() || '프리랜서';
    const client = (s.clientName || '').trim() || '고객';
    const title = (s.jobTitle || '').trim() || '프로젝트';
    const days = validDaysOf(s);
    const validStr = validUntil(days);

    let taxDesc = '';
    if (c.taxType === 'free_33') taxDesc = '(원천징수 3.3% 공제 전 금액)';
    else if (c.taxType === 'vat_taxable') taxDesc = `(공급가액 ${won(c.supplyValue)} + VAT 10% ${won(c.vatAmount)})`;
    else taxDesc = '(부가세 면세)';

    const includeLines = c.mode === 'rate'
      ? [` - 본작업 (${hrs(c.hours)}시간)`, ` - 기본 피드백 및 수정 ${c.revisions}회 포함`]
      : [` - 총 예상 투입 ${hrs(c.totalHours)}시간`];

    const txt = `안녕하세요, ${client}님! ${biz}입니다.
의뢰해 주신 [${title}] 견적 안내드립니다.

■ 견적 금액: ${won(c.clientQuote)} ${taxDesc}
■ 작업 일정: 총 예상 소요 ${hrs(c.totalHours)}시간
■ 포함 사항:
${includeLines.join('\n')}
${c.directCost > 0 ? ` - 유료 라이선스/에셋 비용 포함\n` : ''}■ 특약 조건:
 - 착수금 50%, 납품 후 잔금 50%
 - 견적 유효기간: ${validStr}까지
${s.bizBank ? ` - 입금 계좌: ${s.bizBank}\n` : ''}
상세 내역은 첨부해 드리는 PDF 견적서를 확인해 주시기 바랍니다.
감사합니다!`;

    const btn = $('copyKakaoBtn');
    if (btn && !btn.dataset.idleLabel) btn.dataset.idleLabel = btn.innerHTML;
    const original = btn ? btn.dataset.idleLabel : '';
    const ok = await copyText(txt);

    if (btn) {
      if (ok) {
        btn.textContent = '복사 완료 ✓';
        setTimeout(() => { btn.innerHTML = original; }, 2000);
      }
    }

    if (ok) showToast('카카오톡 견적 요약이 복사되었습니다');
    else showToast('복사에 실패했습니다. 견적서 시트의 내용을 직접 선택해 주세요.');
  }

  /* ------------------------- PDF 발행 전 누락 확인 ------------------------- */
  // 계산·미리보기는 자유롭게 두고, 인쇄 직전에만 실제 필드(발신자 상호·고객사명·청구 금액)를 확인한다.
  function printMissingFields(s) {
    const c = compute(s);
    const missing = [];
    if (!String(s.bizName || '').trim()) missing.push({ id: 'bizName', label: '발신자 상호 / 성명이 비어 있습니다.' });
    if (!String(s.clientName || '').trim()) missing.push({ id: 'clientName', label: '고객사(클라이언트)명이 비어 있습니다.' });
    if (!(c.clientQuote > 0)) {
      missing.push({
        id: c.mode === 'target' ? 'targetNet' : 'hours',
        label: '청구 금액이 0원입니다. 시간·시급 또는 목표 실수령액을 입력해 주세요.'
      });
    }
    return missing;
  }

  function requestPrint() {
    const s = readForm();
    const missing = printMissingFields(s);
    if (missing.length) {
      renderPrintCheck(missing);
      showModal('printCheckModal');
      return;
    }
    doPrint(s);
  }

  function renderPrintCheck(missing) {
    const list = $('printCheckList');
    if (list) list.innerHTML = missing.map((m) => `<li>${esc(m.label)}</li>`).join('');
    const first = missing[0] || {};
    const fillBtn = $('printCheckFillBtn');
    if (fillBtn) {
      fillBtn.onclick = () => {
        hideModal('printCheckModal');
        const card = $('basicInfoCard');
        if ((first.id === 'bizName' || first.id === 'clientName') && card && 'open' in card) card.open = true;
        const el = $(first.id);
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => { try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); } }, 250);
      };
    }
  }

  function doPrint(s) {
    const prevTitle = document.title;
    const docNo = (s.quoteNoInput || '').trim() || 'QR';
    const client = (s.clientName || '').trim() || '고객사';
    const newTitle = safeFileName(`${docNo}_${client}_견적서`) || '견적서';

    // 인쇄 창이 문서 제목을 파일명으로 쓰므로, 인쇄 직전에 제목을 바꾸고 인쇄가 끝난 뒤 되돌린다.
    const restore = () => {
      document.title = prevTitle;
      window.removeEventListener('afterprint', onAfterPrint);
      window.removeEventListener('pointerdown', restore);
      window.removeEventListener('keydown', restore);
    };
    const onAfterPrint = () => setTimeout(restore, 3000);
    window.addEventListener('afterprint', onAfterPrint);
    // 인쇄 직후 다음 조작이 시작되면 바로 원래 제목으로 돌린다.
    document.title = newTitle;
    window.print();
    setTimeout(() => {
      window.addEventListener('pointerdown', restore, { once: true });
      window.addEventListener('keydown', restore, { once: true });
    }, 1200);
    // afterprint 를 지원하지 않는 브라우저를 위한 안전장치
    setTimeout(restore, 20000);
  }

  /* ------------------------- 모드 탭 ------------------------- */
  // 수정 횟수 × 수정 시간 = 수정 작업에 들어가는 시간
  function revisionBlockHours() {
    const r = $('revisions');
    const rh = $('revHours');
    return clamp(num(r ? r.value : 0), 0, 20) * clamp(num(rh ? rh.value : 0), 0, 50);
  }

  // 탭을 바꿔도 한 탭에서 만진 시간·목표액이 다른 탭에서 초기값으로 돌아가지 않게 이어 준다.
  // 사용자가 직접 고친 칸(targetHours·targetNet)은 덮어쓰지 않는다.
  function carryModeValues(toMode) {
    const h = $('hours');
    const rate = $('hourlyRate');
    const tH = $('targetHours');
    const tN = $('targetNet');
    if (toMode === 'target') {
      const total = (h ? clamp(num(h.value), 0, 999) : 0) + revisionBlockHours();
      if (tH && !targetHoursTouched && total > 0) tH.value = String(Math.round(total * 10) / 10);
      if (tN && !targetNetTouched) {
        const base = (h ? clamp(num(h.value), 0, 999) : 0) * (rate ? clamp(num(rate.value), 0, 9999999) : 0);
        if (base > 0) tN.value = String(Math.round(base / 10000) * 10000);
      }
    } else {
      const t = tH ? clamp(num(tH.value), 0, 999) : 0;
      if (h && t > 0) h.value = String(Math.max(0, Math.round((t - revisionBlockHours()) * 10) / 10));
    }
  }

  function applyMode(mode, opts) {
    const next = mode === 'target' ? 'target' : 'rate';
    const changed = next !== currentMode;
    currentMode = next;
    if (changed && opts && opts.carry) carryModeValues(currentMode);
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      const active = tab.dataset.mode === currentMode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.mode-panel').forEach((panel) => {
      panel.hidden = panel.dataset.panel !== currentMode;
    });
    render(readForm());
    saveState();
  }

  /* ------------------------- 라이선스 UI ------------------------- */
  function setLicenseMsg(type, text) {
    const el = $('licenseMsg');
    if (!el) return;
    if (!text) {
      el.style.display = 'none';
      el.textContent = '';
      el.className = 'license-msg';
      return;
    }
    el.className = `license-msg is-${type}`;
    el.textContent = text;
    el.style.display = 'block';
  }

  function markPro() {
    const btn = $('unlockProBtn');
    if (btn) {
      btn.textContent = '⚡ PRO 활성화됨';
      btn.classList.add('is-pro');
    }
    refreshToolUi();
    renderQuoteLists();
    renderPresetList();
    renderLogoControls();
    // PRO로 저장해 둔 서명(또는 PRO로 저장한 견적의 서명)이 있으면 바로 불러온다
    if (!currentSignature && !signatureSuppressed) {
      const restore = savedSignature || profile.signature || '';
      if (restore) {
        currentSignature = restore;
        saveState();
        render(readForm());
      }
    }
  }

  /* ------------------------- 초기화 및 이벤트 ------------------------- */
  function init() {
    const now = new Date();
    quoteStamp = todayStamp();
    dayKey = ymd(now);

    // 로컬 스토리지 라이선스 확인 (해시 검증은 비동기라 확인되는 대로 다시 렌더링)
    let savedLicense = null;
    try { savedLicense = localStorage.getItem(LICENSE_KEY); } catch (_) { }
    if (savedLicense) {
      isValidLicense(savedLicense).then((ok) => {
        if (ok) {
          isPro = true;
          markPro();
          render(readForm());
        } else {
          // 검증을 통과하지 못한 값(구버전 테스트 키 등)은 여기서 제거된다.
          try { localStorage.removeItem(LICENSE_KEY) } catch (_) { }
        }
      });
    }

    // 기본값 로드
    const saved = loadJson(STORE_KEY, {});
    const state = normalizeState(Object.assign({}, DEFAULTS, saved || {}));

    // 내 고정 정보: 저장된 프로필이 없으면 기존 일감 상태에서 이관(마이그레이션)
    const storedProfile = loadJson(PROFILE_KEY, null);
    profile = Object.assign({}, pick(DEFAULTS, PROFILE_FIELDS), storedProfile || pick(saved, PROFILE_FIELDS));
    if (profile.taxType === 'vat_exempt') profile.taxType = 'tax_free'; // 예전 통합 값 마이그레이션
    if (profile.logoType !== 'upload') profile.logoType = 'text';  // 업종 아이콘 설정은 없어졌다
    if (typeof profile.signature !== 'string') profile.signature = '';
    PROFILE_FIELDS.forEach((k) => {
      if (profile[k] !== undefined && profile[k] !== null) state[k] = profile[k];
    });
    // 무료로 남은 서명은 되살리지 않는다. PRO 확인 후 markPro()에서 저장본을 불러온다.
    savedSignature = String(state.signature || '');
    signatureSuppressed = !!state.signatureOff;
    currentSignature = '';

    // 최근 견적·저장한 견적·맞춤 프리셋
    lastQuote = loadJson(LAST_KEY, null);
    if (!lastQuote || typeof lastQuote !== 'object' || !lastQuote.state) lastQuote = null;
    history = loadJson(HISTORY_KEY, []);
    if (!Array.isArray(history)) history = [];
    history = history.filter((h) => h && h.state && h.id).slice(0, PRO_HISTORY_LIMIT);
    presets = loadJson(PRESETS_KEY, []);
    if (!Array.isArray(presets)) presets = [];
    presets = presets.filter((p) => p && p.values && p.id).slice(0, PRO_PRESET_LIMIT);
    historyAssets = loadJson(ASSETS_KEY, {});
    if (!historyAssets || typeof historyAssets !== 'object' || Array.isArray(historyAssets)) historyAssets = {};
    editingHistoryId = null;

    // 예전에 견적마다 통째로 저장해 둔 서명을 공용 저장소로 옮긴다 (용량절약·한 번만)
    let migrated = false;
    const migrateSignature = (item) => {
      if (item && item.state && item.state.signature && !item.sigKey) {
        const key = assetKeyFor(item.state.signature);
        if (key) { item.sigKey = key; item.state.signature = ''; migrated = true; }
      }
    };
    history.forEach(migrateSignature);
    migrateSignature(lastQuote);
    if (migrated) {
      saveJson(HISTORY_KEY, history);
      if (lastQuote) saveJson(LAST_KEY, lastQuote);
    }
    pruneAssets();

    FIELDS.forEach((k) => {
      const el = $(k);
      if (!el) return;
      if (state[k] !== undefined && state[k] !== null) el.value = state[k];
      el.addEventListener('input', () => {
        const fmt = FIELD_FORMATTERS[k];
        if (fmt) {
          const next = fmt(el.value);
          if (next !== el.value) el.value = next;
        }
        if (k === 'targetHours') targetHoursTouched = true;
        if (k === 'targetNet') targetNetTouched = true;
        saveState();
        render(readForm());
      });
      el.addEventListener('change', () => {
        saveState();
        render(readForm());
      });
    });

    // 수정 횟수 ↔ 기본 특약 연동: 사용자가 특약을 직접 고치기 전까지만 숫자를 따라간다
    const revisionsEl = $('revisions');
    if (revisionsEl) {
      ['input', 'change'].forEach((ev) => {
        revisionsEl.addEventListener(ev, () => {
          if (syncScopeNotesToRevisions()) {
            saveState();
            render(readForm());
          } else {
            renderScopeConflict();
          }
        });
      });
    }
    const scopeNotesEl = $('scopeNotes');
    if (scopeNotesEl) {
      scopeNotesEl.addEventListener('input', () => { scopeNotesDirty = true; renderScopeConflict(); });
    }

    // 문서번호가 비어 있으면 오늘 날짜 기준 번호를 자동 발급
    if (!($('quoteNoInput') || {}).value) {
      $('quoteNoInput').value = makeQuoteNumber();
      saveState();
    }

    // 모드 탭 (시급×시간 / 목표 실수령액)
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => applyMode(tab.dataset.mode, { carry: true }));
    });

    // 모드 탭 복원
    applyMode(state.mode === 'target' ? 'target' : 'rate');

    // 프리셋 버튼
    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.preset;
        const p = PRESETS[key];
        if (!p) return;
        document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        Object.keys(p.values).forEach((k) => {
          const el = $(k);
          if (el) el.value = p.values[k];
        });
        if (p.jobTitle && $('jobTitle')) $('jobTitle').value = p.jobTitle;
        if (p.scopeNotes && $('scopeNotes')) $('scopeNotes').value = p.scopeNotes;
        scopeNotesDirty = false; // 업종 프리셋의 기본 특약은 다시 수정 횟수를 따라간다
        targetHoursTouched = false;
        targetNetTouched = false;
        const hours = num(p.values.hours);
        const totalH = hours + num(p.values.revisions) * num(p.values.revHours);
        if ($('targetHours')) $('targetHours').value = totalH;
        if ($('targetNet')) {
          const guess = Math.round((totalH * num(p.values.hourlyRate)) / 10000) * 10000;
          $('targetNet').value = guess;
        }
        const hint = $('presetHint');
        if (hint) hint.textContent = p.hint;
        saveState();
        render(readForm());
      });
    });

    // 플랫폼 수수료 프리셋 버튼 (직접거래/숨고/크몽)
    document.querySelectorAll('.platform-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fee = btn.dataset.fee;
        const lead = btn.dataset.lead;
        if ($('platformFee') && fee !== undefined) $('platformFee').value = fee;
        if ($('platformLeadCost') && lead !== undefined) $('platformLeadCost').value = lead;
        saveState();
        render(readForm());
      });
    });

    // 카톡 복사 버튼
    const copyBtn = $('copyKakaoBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => copyKakaoText(readForm()));
    }

    // PDF 저장 / 인쇄 버튼 — 누락 확인을 거친 뒤, 파일명이 자동으로 잡히도록 인쇄 직전 제목을 바꾼다
    const printBtn = $('printPdfBtn');
    if (printBtn) {
      printBtn.addEventListener('click', requestPrint);
    }
    const printAnywayBtn = $('printAnywayBtn');
    if (printAnywayBtn) {
      printAnywayBtn.addEventListener('click', () => {
        hideModal('printCheckModal');
        doPrint(readForm());
      });
    }
    // 프로 언락 모달
    const unlockBtn = $('unlockProBtn');
    const pricingBtn = $('pricingProBtn');
    const modal = $('unlockModal');
    const modalClose = $('modalClose');
    const licenseInput = $('licenseInput');
    const applyLicense = $('applyLicense');

    const openModal = () => {
      if (!modal) return;
      setLicenseMsg(null);
      modal.style.display = 'flex';
      refreshScrollHints();
      setTimeout(() => { if (licenseInput) licenseInput.focus(); }, 60);
    };

    if (unlockBtn && modal) unlockBtn.addEventListener('click', openModal);
    if (pricingBtn && modal) pricingBtn.addEventListener('click', openModal);
    if (modalClose && modal) {
      modalClose.addEventListener('click', () => {
        modal.style.display = 'none';
        setLicenseMsg(null);
        hideModal('unlockModal');
      });
    }
    document.addEventListener('scroll', refreshScrollHints, true);
    window.addEventListener('resize', refreshScrollHints);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          modal.style.display = 'none';
          setLicenseMsg(null);
        }
      });
    }
    if (licenseInput) {
      licenseInput.addEventListener('input', () => setLicenseMsg(null));
      licenseInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && applyLicense) applyLicense.click();
      });
    }
    if (applyLicense && licenseInput) {
      applyLicense.addEventListener('click', async () => {
        const val = normLicense(licenseInput.value);
        if (!val) {
          setLicenseMsg('error', '라이선스 키를 입력해 주세요.');
          licenseInput.focus();
          return;
        }
        const prevLabel = applyLicense.textContent;
        applyLicense.disabled = true;
        applyLicense.textContent = '확인 중…';
        setLicenseMsg(null);
        const ok = await isValidLicense(val);
        applyLicense.disabled = false;
        applyLicense.textContent = prevLabel;
        if (ok) {
          isPro = true;
          try { localStorage.setItem(LICENSE_KEY, val) } catch (_) { }
          setLicenseMsg('ok', '프로 라이선스가 활성화되었습니다. 워터마크가 제거됩니다.');
          markPro();
          licenseInput.value = '';
          render(readForm());
          setTimeout(() => {
            if (modal) modal.style.display = 'none';
            setLicenseMsg(null);
          }, 1400);
        } else {
          setLicenseMsg('error', '유효하지 않은 라이선스 키입니다. 결제 후 받으신 QRKR-XXXX-XXXX 형식 키를 정확히 입력해 주세요.');
          licenseInput.focus();
          licenseInput.select();
        }
      });
    }

    // 계좌번호 원클릭 복사
    const copyAccountBtn = $('copyAccountBtn');
    if (copyAccountBtn) {
      copyAccountBtn.addEventListener('click', async () => {
        const ok = await copyText(PAY_ACCOUNT);
        const prev = copyAccountBtn.textContent;
        if (ok) {
          copyAccountBtn.textContent = '복사 완료 ✓';
          showToast('입금 계좌번호가 복사되었습니다');
          setTimeout(() => { copyAccountBtn.textContent = prev; }, 1600);
        } else {
          showToast('복사에 실패했습니다. 계좌번호를 직접 선택해 주세요.');
        }
      });
    }

    /* --- 내 견적 도구: 새 견적 / 저장 / 불러오기 / 프리셋 / 백업 --- */
    const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };

    on('newQuoteBtn', 'click', startNewQuote);
    on('saveQuoteBtn', 'click', saveQuoteToHistory);
    on('savedQuotesBtn', 'click', openQuotesModal);
    on('presetsBtn', 'click', openPresetModal);
    on('myInfoBtn', 'click', openInfoModal);
    on('exportXlsxBtn', 'click', exportCurrentQuoteXlsx);
    on('exportAllXlsxBtn', 'click', exportAllQuotesXlsx);

    // 내 정보 모달: 직접 입력해 저장 (profile.v1 + 입력 폼 동기화)
    on('infoSaveBtn', 'click', (e) => { e.preventDefault(); saveInfoForm(); });
    const infoForm = $('infoForm');
    if (infoForm) {
      infoForm.addEventListener('submit', (e) => { e.preventDefault(); saveInfoForm(); });
      // 고치기 시작하면 이전 저장·오류 안내는 지운다
      infoForm.addEventListener('input', () => { setInfoSaveMsg(null); });
    }

    // 로고 방식: 상호명만(무료·기본) / 내 로고 이미지(PRO)
    document.querySelectorAll('.logo-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.getAttribute('data-logo-type');
        if (t === 'upload' && !isPro) { openProGate('logo'); return; }
        profile.logoType = LOGO_TYPES.indexOf(t) !== -1 ? t : 'text';
        saveJson(PROFILE_KEY, profile);
        renderLogoControls();
        render(readForm());
      });
    });
    on('logoFileInput', 'change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) handleLogoFile(f);
      e.target.value = '';
    });
    on('logoClearBtn', 'click', clearLogoImage);
    on('logoJumpBtn', 'click', () => {
      hideModal('infoModal');
      const card = $('basicInfoCard');
      if (card && 'open' in card) card.open = true; // 접힘 상태면 펼쳐서 로고 칸을 보여 준다
      const box = $('logoBox');
      if (!box) return;
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const first = box.querySelector('.logo-option.is-active') || box.querySelector('.logo-option');
      if (first) setTimeout(() => { try { first.focus({ preventScroll: true }); } catch (_) { first.focus(); } }, 300);
    });
    on('modalSaveBtn', 'click', () => { saveQuoteToHistory(); renderQuoteLists(); });

    // 고객 제시 예산: 부가세 포함 / 부가세 별도 토글 (일반과세자에서만 보임)
    document.querySelectorAll('[data-budget-vat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-budget-vat') === 'excluded' ? 'excluded' : 'included';
        const field = $('budgetVatMode');
        if (field && field.value !== mode) {
          field.value = mode;
          saveState();
          render(readForm());
        }
      });
    });

    // 발신자 서명 모달 (캔버스 패드)
    bindSignatureEvents();

    // PRO 안내 모달 → 라이선스 안내 모달
    on('quotesProBtn', 'click', () => { hideModal('quotesModal'); openProGate('history'); });
    on('presetProBtn', 'click', () => { hideModal('presetModal'); openProGate('preset'); });
    on('proGateCta', 'click', () => { hideModal('proGateModal'); if (modal) { setLicenseMsg(null); modal.style.display = 'flex'; refreshScrollHints(); } });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => hideModal(btn.getAttribute('data-close-modal')));
    });
    ['quotesModal', 'presetModal', 'infoModal', 'proGateModal'].forEach((id) => {
      const m = $(id);
      if (m) m.addEventListener('click', (e) => { if (e.target === m) hideModal(id); });
    });

    // 목록에서 불러오기 / 삭제 (이벤트 위임)
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      const loadBtn = t.closest('[data-load-quote]');
      if (loadBtn) {
        const id = loadBtn.getAttribute('data-load-quote');
        const item = id === 'last' ? lastQuote : history.find((h) => h.id === id);
        loadQuote(item, false);
        return;
      }
      const copyBtn = t.closest('[data-copy-quote]');
      if (copyBtn) {
        const id = copyBtn.getAttribute('data-copy-quote');
        const item = history.find((h) => h.id === id);
        loadQuote(item, true);
        return;
      }
      const delBtn = t.closest('[data-del-quote]');
      if (delBtn) { deleteHistory(delBtn.getAttribute('data-del-quote')); return; }
      const syncBtn = t.closest('[data-scope-sync]');
      if (syncBtn) {
        if (syncScopeNotesToRevisions(true)) {
          saveState();
          render(readForm());
          showToast('특약 문구의 수정 횟수를 지금 설정에 맞췄습니다.');
        }
        renderScopeConflict();
        return;
      }
      const applyBtn = t.closest('[data-apply-preset]');
      if (applyBtn) { applyPreset(applyBtn.getAttribute('data-apply-preset')); return; }
      const delPresetBtn = t.closest('[data-del-preset]');
      if (delPresetBtn) { deletePreset(delPresetBtn.getAttribute('data-del-preset')); return; }
    });

    // 맞춤 단가 프리셋 저장
    on('presetSaveBtn', 'click', () => {
      const input = $('presetNameInput');
      if (savePreset(input ? input.value : '') && input) input.value = '';
    });
    on('presetNameInput', 'keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const b = $('presetSaveBtn'); if (b) b.click(); }
    });

    // JSON 백업 / 불러오기
    on('exportBtn', 'click', exportBackup);
    on('importFile', 'change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) importBackup(file);
      e.target.value = '';
    });

    renderQuoteLists();
    renderPresetList();

    renderLogoControls();
    render(readForm());
  }

  function saveState() {
    const s = readForm();
    // 무료로 그린 발신자 서명은 이 기기에 남기지 않는다 (새로고침하면 사라짐)
    const stored = Object.assign({}, s);
    if (!isPro) stored.signature = '';
    saveJson(STORE_KEY, stored);
    // 내 고정 정보는 일감 상태와 분리해 따로 보관한다. (로고 설정은 폼 필드가 아니라 profile 에 남긴다)
    profile = Object.assign({}, profile, pick(s, PROFILE_FIELDS));
    saveJson(PROFILE_KEY, profile);
  }

  /* ------------------------- 내 고정 정보 / 견적 보관 ------------------------- */
  // 저장 공간(localStorage 약 5MB)을 아끼기 위해 견적마다 반복되는 이미지(발신자 서명)는
  // 한 벌만 저장하고, 저장한 견적은 키(sigKey)만 참조한다. 로고는 profile.v1 에 1번만 저장되며
  // 견적 스냅샷에는 들어가지 않는다.
  function strHash(text) {
    const s = String(text || '');
    let a = 5381;
    let b = 52711;
    for (let i = 0; i < s.length; i += 1) {
      const code = s.charCodeAt(i);
      a = ((a * 33) ^ code) >>> 0;
      b = ((b * 31) ^ code) >>> 0;
    }
    return `${a.toString(36)}${b.toString(36)}`;
  }

  function assetKeyFor(dataUrl) {
    const data = String(dataUrl || '');
    if (!data) return '';
    const key = `sig_${strHash(data)}_${data.length}`;
    if (historyAssets[key] === data) return key;
    // 같은 이미지가 이미 다른 키로 저장되어 있으면 그 키를 다시 쓴다 (이미지는 한 벌만)
    let existing = '';
    Object.keys(historyAssets).forEach((k) => { if (!existing && historyAssets[k] === data) existing = k; });
    if (existing) return existing;
    const before = historyAssets[key];
    historyAssets[key] = data;
    if (!saveJson(ASSETS_KEY, historyAssets)) {
      if (before === undefined) delete historyAssets[key];
      else historyAssets[key] = before;
      return '';
    }
    return key;
  }

  // 아무 견적도 참조하지 않는 이미지는 지운다 (삭제·수정으로 남은 조각 정리)
  function pruneAssets() {
    const used = new Set();
    const collect = (item) => { if (item && item.sigKey) used.add(item.sigKey); };
    history.forEach(collect);
    collect(lastQuote);
    let changed = false;
    Object.keys(historyAssets).forEach((k) => {
      if (!used.has(k)) { delete historyAssets[k]; changed = true; }
    });
    if (changed) saveJson(ASSETS_KEY, historyAssets);
  }

  // 저장용 스냅샷: 서명 원본은 빼고 키만 남긴다 (무료는 서명을 저장하지 않는다)
  function toStoredState(s) {
    const state = Object.assign({}, s);
    const sig = String(state.signature || '');
    state.signature = '';
    return { state, sigKey: (isPro && sig) ? assetKeyFor(sig) : '' };
  }

  function storedSignature(item) {
    if (!item) return '';
    if (item.sigKey && historyAssets[item.sigKey]) return historyAssets[item.sigKey];
    return String((item.state && item.state.signature) || ''); // 예전에 통째로 저장된 견적
  }

  // 같은 견적인지 알아보는 지문 (서명·문서번호는 빼고 비교)
  function quoteContentKey(s) {
    const copy = Object.assign({}, s);
    delete copy.signature;
    delete copy.signatureOff;
    delete copy.accent;
    delete copy.quoteNoInput;
    return strHash(JSON.stringify(copy));
  }

  function applyProfileToForm() {
    PROFILE_FIELDS.forEach((k) => {
      const el = $(k);
      if (!el) return;
      el.value = (profile[k] !== undefined && profile[k] !== null) ? profile[k] : DEFAULTS[k];
    });
    // 내 정보의 기본 특약은 문구 템플릿이라 수정 횟수 연동을 다시 허용한다
    scopeNotesDirty = false;
  }

  function quoteHasContent(s) {
    if (!s) return false;
    if ((s.clientName || '').trim() || (s.clientContactName || '').trim() || (s.clientPhone || '').trim() || (s.jobTitle || '').trim()) return true;
    return num(s.hours) > 0 || num(s.targetNet) > 0 || num(s.directCost) > 0 || num(s.plannedBudget) > 0 || num(s.revisions) > 0;
  }

  function fmtWhen(ts) {
    const t = Number(ts);
    if (!t || !Number.isFinite(t)) return '';
    const d = new Date(t);
    const now = new Date();
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    return sameDay ? `오늘 ${time}` : `${d.getMonth() + 1}월 ${d.getDate()}일 ${time}`;
  }

  function taxLabel(t) {
    if (t === 'vat_taxable') return '일반과세자 (VAT 10%)';
    if (t === 'simple_tax') return '간이과세자 (부가세 별도 없음)';
    if (t === 'tax_free') return '면세사업자 (부가세 없음)';
    if (t === 'vat_exempt') return '면세·간이과세 (부가세 없음)';
    return '비사업자 3.3%';
  }

  function showModal(id) {
    const m = $(id);
    if (m) m.style.display = 'flex';
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(refreshScrollHints);
  }

  function hideModal(id) {
    const m = $(id);
    if (m) m.style.display = 'none';
    const card = m && m.querySelector('.modal-card');
    if (card) card.classList.remove('is-scrollable');
  }

  // 모달 본문이 아래로 더 남아 있을 때만 하단 페이드와 '아래로 스크롤' 힌트를 보인다.
  function refreshScrollHints() {
    document.querySelectorAll('.modal-overlay').forEach((ov) => {
      const card = ov.querySelector('.modal-card');
      const body = ov.querySelector('.modal-body');
      if (!card || !body) return;
      const open = ov.style.display && ov.style.display !== 'none';
      const more = open && (body.scrollHeight - body.clientHeight > 8) &&
        (body.scrollTop + body.clientHeight < body.scrollHeight - 8);
      card.classList.toggle('is-scrollable', more);
    });
  }

  function openProGate(kind) {
    const titles = { history: '견적 저장 · 히스토리', preset: '내 단가표', backup: '백업 파일로 내보내기 / 가져오기', logo: '견적서 로고 이미지 업로드', signature: '발신자 서명 저장', xlsx: '전체 견적 장부 내보내기' };
    const descs = {
      history: `무료 버전은 견적을 ${FREE_HISTORY_LIMIT}건까지 저장합니다(지금 ${history.length}건). PRO는 최대 ${PRO_HISTORY_LIMIT}건까지 보관하며, 목록에서 불러와 고치거나 복제하고 개별 삭제할 수 있습니다. 무료에서 더 저장하려면 목록에서 오래된 견적을 지우면 됩니다.`,
      preset: `무료 버전은 내 단가표를 ${FREE_PRESET_LIMIT}개까지 저장할 수 있습니다. PRO는 최대 ${PRO_PRESET_LIMIT}개를 저장해 두고 이름만 보고 원클릭으로 적용할 수 있습니다.`,
      backup: '내 정보·내 단가표·견적 히스토리를 백업 파일 하나로 내려받고, 다른 기기나 브라우저에서 그대로 가져오는 기능은 PRO에 포함됩니다.',
      logo: '내 로고 이미지 업로드는 PRO에 포함됩니다. PNG·JPG·WebP 파일을 512px·100KB 이하로 자동 변환해 저장하며, 무료 버전에서도 상호명만 표시로 견적서를 깔끔하게 쓸 수 있습니다.',
      signature: '서명을 그리고 이번 견적에 적용하는 것은 무료입니다. PRO는 서명을 내 정보에 저장해 두고 새 견적에서도 다시 그릴 필요 없이 그대로 쓸 수 있습니다.',
      xlsx: `전체 견적 장부(.xlsx) 내보내기는 PRO에 포함됩니다. 무료는 지금 작성 중인 견적 1건을 단건 .xlsx로 내보낼 수 있고, PRO는 저장한 견적 전부를 ‘견적 목록’·‘품목 상세’ 2시트 장부 하나로 받습니다.`
    };
    const t = $('proGateTitle');
    if (t) t.textContent = `⚡ ${titles[kind] || 'PRO 전용 기능'}`;
    const d = $('proGateDesc');
    if (d) d.textContent = descs[kind] || '이 기능은 PRO 라이선스에 포함됩니다.';
    showModal('proGateModal');
  }

  function refreshToolUi() {
    const hLimit = isPro ? PRO_HISTORY_LIMIT : FREE_HISTORY_LIMIT;
    const available = history.length + (lastQuote ? 1 : 0);
    const cnt = $('savedQuotesCount');
    if (cnt) { cnt.textContent = String(available); cnt.hidden = available === 0; }
    const savedBtn = $('savedQuotesBtn');
    if (savedBtn) {
      savedBtn.title = `불러올 수 있는 견적 ${available}건 (직접 저장 ${history.length}건 + 자동 보관 ${lastQuote ? 1 : 0}건)`;
    }
    const pc = $('presetCount');
    if (pc) { pc.textContent = String(presets.length); pc.hidden = presets.length === 0; }
    const st = $('toolStatus');
    if (st) {
      st.textContent = isPro ? 'PRO' : '무료';
      st.title = `직접 저장 ${history.length}건 · 자동 보관 ${lastQuote ? 1 : 0}건 · 단가표 ${presets.length}개`;
    }
    const cs = $('toolChipSaved');
    if (cs) {
      cs.textContent = `저장 ${history.length}/${hLimit}`;
      cs.title = `직접 저장 ${history.length}/${hLimit} · 자동 보관 ${lastQuote ? 1 : 0}/1`;
    }
    const cp = $('toolChipPreset');
    if (cp) {
      cp.textContent = `단가표 ${presets.length}/${isPro ? PRO_PRESET_LIMIT : FREE_PRESET_LIMIT}`;
    }
    // 불러와 고치는 중이면 저장 버튼이 같은 자리를 갱신한다고 알린다
    const editing = !!(editingHistoryId && history.some((h) => h.id === editingHistoryId));
    const saveBtn = $('saveQuoteBtn');
    if (saveBtn) {
      saveBtn.innerHTML = editing ? '<span class="btn-icon">💾</span> 수정 저장' : '<span class="btn-icon">💾</span> 직접 저장';
      saveBtn.title = editing ? '불러온 견적을 같은 자리에 덮어씁니다.' : '지금 견적을 새 자리로 저장합니다.';
    }
    document.querySelectorAll('.pro-chip').forEach((el) => { el.style.display = isPro ? 'none' : ''; });
  }

  function quoteRowHtml(item, opts) {
    opts = opts || {};
    const s = item.state || {};
    const client = (s.clientName || '').trim() || '고객사 미입력';
    const title = (s.jobTitle || '').trim() || '프로젝트명 미입력';
    const total = Number.isFinite(item.total) ? item.total : compute(s).clientQuote;
    const docNo = (s.quoteNoInput || '').trim();
    const editing = item.id === editingHistoryId;
    return `<div class="quote-row${editing ? ' is-editing' : ''}">
      <div class="quote-row-main">
        <div class="quote-row-client">${esc(client)}${editing ? ' <span class="quote-row-editing">수정 중</span>' : ''}</div>
        <div class="quote-row-title">${esc(title)}</div>
        <div class="quote-row-meta"><strong>${won(total)}</strong><span>${esc(fmtWhen(item.savedAt))}</span>${docNo ? `<span>${esc(docNo)}</span>` : ''}</div>
      </div>
      <div class="quote-row-actions">
        <button type="button" class="btn btn-primary" data-load-quote="${esc(item.id)}">불러오기</button>
        ${opts.copyable ? `<button type="button" class="btn btn-outline" data-copy-quote="${esc(item.id)}">복제</button>` : ''}
        ${opts.deletable ? `<button type="button" class="btn btn-ghost" data-del-quote="${esc(item.id)}">삭제</button>` : ''}
      </div>
    </div>`;
  }

  function renderQuoteLists() {
    const lastEl = $('lastQuoteList');
    if (lastEl) {
      lastEl.innerHTML = lastQuote
        ? quoteRowHtml(lastQuote, { deletable: false })
        : '<p class="empty-note">아직 보관된 견적이 없습니다. [새 견적]을 누르면 그 전에 작성하던 견적이 여기에 자동 보관됩니다.</p>';
    }
    const lc = $('lastQuoteCount');
    if (lc) lc.textContent = `자동 보관 ${lastQuote ? 1 : 0}/1`;

    const histEl = $('historyList');
    const hLimit = isPro ? PRO_HISTORY_LIMIT : FREE_HISTORY_LIMIT;
    if (histEl) {
      histEl.innerHTML = history.length
        ? history.map((h) => quoteRowHtml(h, { deletable: true, copyable: true })).join('')
        : '<p class="empty-note">저장한 견적이 없습니다. 아래 <strong>지금 작성 중인 견적 저장</strong>을 누르면 여기에 보관됩니다.</p>';
    }
    const hc = $('historyCount');
    if (hc) hc.textContent = `직접 저장 ${history.length} / ${hLimit}`;
    const hn = $('historyNote');
    if (hn) {
      hn.classList.remove('is-warn');
      hn.textContent = isPro
        ? `PRO: 최대 ${PRO_HISTORY_LIMIT}건까지 저장됩니다. [불러오기]는 그 자리를 고치는 것이고, [복제]는 새 자리를 차지합니다.`
        : `무료는 저장 ${FREE_HISTORY_LIMIT}건까지 보관됩니다. [불러오기]는 그 자리를 고치고, [복제]는 새 자리를 차지합니다. 오래된 견적을 지우면 새로 저장할 수 있습니다.`;
    }
    const totalEl = $('historyTotal');
    if (totalEl) {
      totalEl.textContent = history.length
        ? `${history.length}건 견적 합계 ${won(history.reduce((sum, h) => sum + (Number.isFinite(h.total) ? h.total : compute(h.state).clientQuote), 0))}`
        : '';
    }
    const qp = $('quotesProBtn');
    if (qp) qp.style.display = isPro ? 'none' : '';
    refreshToolUi();
  }

  function renderPresetList() {
    const el = $('presetList');
    const limit = isPro ? PRO_PRESET_LIMIT : FREE_PRESET_LIMIT;
    if (el) {
      el.innerHTML = presets.length
        ? presets.map((p) => `<div class="quote-row">
            <div class="quote-row-main">
              <div class="quote-row-client">${esc(p.name)}</div>
              <div class="quote-row-title">시급 ${won(num(p.values.hourlyRate))} · ${esc(taxLabel(p.values.taxType))} · 수수료 ${num(p.values.platformFee)}% · 수정 ${num(p.values.revisions)}회</div>
            </div>
            <div class="quote-row-actions">
              <button type="button" class="btn btn-primary" data-apply-preset="${esc(p.id)}">적용</button>
              <button type="button" class="btn btn-ghost" data-del-preset="${esc(p.id)}">삭제</button>
            </div>
          </div>`).join('')
        : '<p class="empty-note">저장된 단가표가 없습니다. 지금 설정한 시급·세무·수수료·수정 횟수·특약 문구를 이름을 붙여 저장해 보세요.</p>';
    }
    const pc = $('presetListCount');
    if (pc) pc.textContent = `${presets.length} / ${limit}`;
    const pp = $('presetProBtn');
    if (pp) pp.style.display = isPro ? 'none' : '';
    refreshToolUi();
  }

  /* ------------------------- 내 정보 모달 (직접 편집) ------------------------- */
  const INFO_FIELD_MAP = [
    ['infoBizName', 'bizName', 'text'],
    ['infoBizPhone', 'bizPhone', 'text'],
    ['infoBizEmail', 'bizEmail', 'text'],
    ['infoBizBank', 'bizBank', 'text'],
    ['infoTaxType', 'taxType', 'text'],
    ['infoHourlyRate', 'hourlyRate', 'number'],
    ['infoPlatformFee', 'platformFee', 'number'],
    ['infoPlatformLeadCost', 'platformLeadCost', 'number'],
    ['infoScopeNotes', 'scopeNotes', 'text']
  ];

  function syncInfoFormFromProfile() {
    INFO_FIELD_MAP.forEach(([id, key]) => {
      const el = $(id);
      if (!el) return;
      const v = profile[key];
      el.value = (v === undefined || v === null) ? '' : v;
    });
  }

  function setInfoSaveMsg(type, text) {
    const el = $('infoSaveMsg');
    if (!el) return;
    if (!text) {
      el.style.display = 'none';
      el.textContent = '';
      el.className = 'license-msg';
      return;
    }
    el.className = `license-msg is-${type}`;
    el.textContent = text;
    el.style.display = 'block';
  }

  function saveInfoForm() {
    const emailEl = $('infoBizEmail');
    const email = String(emailEl ? emailEl.value : '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setInfoSaveMsg('error', '이메일 형식을 확인해 주세요. 예: name@example.com');
      if (emailEl) emailEl.focus();
      return;
    }
    INFO_FIELD_MAP.forEach(([id, key, kind]) => {
      const el = $(id);
      if (!el) return;
      profile[key] = kind === 'number' ? (el.value === '' ? 0 : Number(el.value)) : el.value;
    });
    profile.bizName = String(profile.bizName || '').trim();
    profile.hourlyRate = Math.max(0, num(profile.hourlyRate));
    profile.platformFee = clamp(num(profile.platformFee), 0, 25);
    profile.platformLeadCost = Math.max(0, num(profile.platformLeadCost));
    if (['free_33', 'vat_taxable', 'vat_exempt', 'simple_tax', 'tax_free'].indexOf(profile.taxType) === -1) profile.taxType = 'free_33';
    saveJson(PROFILE_KEY, profile);
    // 입력 폼과 미리보기도 같은 값으로 맞춘다
    applyProfileToForm();
    saveState();
    render(readForm());
    setInfoSaveMsg('ok', '내 정보를 저장했습니다. 입력 폼과 견적서 미리보기에 바로 반영됩니다.');
    showToast('내 정보를 저장했습니다');
  }

  function openQuotesModal() { renderQuoteLists(); showModal('quotesModal'); }
  function openPresetModal() {
    renderPresetList();
    const m = $('presetMsg');
    if (m) { m.style.display = 'none'; m.textContent = ''; m.className = 'license-msg'; }
    showModal('presetModal');
  }
  function openInfoModal() {
    syncInfoFormFromProfile();
    renderLogoControls();
    setInfoSaveMsg(null);
    const m = $('infoMsg');
    if (m) { m.style.display = 'none'; m.textContent = ''; m.className = 'license-msg'; }
    showModal('infoModal');
  }

  function startNewQuote() {
    const s = readForm();
    // 누르기 전 작성 중이던 견적은 최근 1건으로 자동 보관 (무료 포함)
    if (quoteHasContent(s)) {
      const stored = toStoredState(s);
      lastQuote = {
        id: 'last', savedAt: Date.now(), total: compute(s).clientQuote,
        state: stored.state, sigKey: stored.sigKey
      };
      if (!saveJson(LAST_KEY, lastQuote)) lastQuote = null;
    }
    editingHistoryId = null;
    JOB_FIELDS.forEach((k) => { const el = $(k); if (el) el.value = JOB_RESET[k]; });
    document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('is-active'));
    applyProfileToForm();
    // 새 견적에서도 PRO로 저장해 둔 서명은 그대로 다시 쓴다.
    signatureSuppressed = false;
    currentSignature = isPro && profile.signature ? profile.signature : '';
    targetHoursTouched = false;
    targetNetTouched = false;
    quoteStamp = todayStamp();
    if ($('quoteNoInput')) $('quoteNoInput').value = makeQuoteNumber(true);
    saveState();
    render(readForm());
    renderQuoteLists();
    pruneAssets();
    showToast('새 견적을 시작했습니다. 내 정보는 그대로 유지되고, 이전 자동 보관본은 방금 견적으로 교체됩니다.');
  }

  // 목록에서 견적을 연다. asCopy면 같은 내용이어도 새 자리(복제본)로 저장된다.
  function loadQuote(item, asCopy) {
    if (!item || !item.state) return;
    const snapshot = normalizeState(item.state);
    FIELDS.forEach((k) => {
      const el = $(k);
      if (!el) return;
      if (snapshot[k] !== undefined && snapshot[k] !== null) el.value = snapshot[k];
    });
    // 상호·연락처 등 신원 정보는 현재 내 고정 정보를 유지한다
    IDENTITY_FIELDS.forEach((k) => {
      const el = $(k);
      if (el && profile[k]) el.value = profile[k];
    });
    // 서명: 그 견적에 찍혔던 서명이 있으면 그대로, 없으면 PRO 저장 서명을 쓴다.
    const storedSig = storedSignature(item);
    signatureSuppressed = !!snapshot.signatureOff;
    currentSignature = storedSig || ((isPro && !signatureSuppressed) ? (profile.signature || '') : '');
    // 문서번호·발행일·유효기간은 오늘 기준으로 새로 채번
    quoteStamp = todayStamp();
    if ($('quoteNoInput')) $('quoteNoInput').value = makeQuoteNumber(true);
    currentMode = snapshot.mode === 'target' ? 'target' : 'rate';
    applyMode(currentMode);
    // 불러온 견적의 특약은 그때 쓴 문서 그대로 둔다 (수정 횟수 연동으로 덮어쓰지 않는다)
    scopeNotesDirty = true;
    targetHoursTouched = false;
    targetNetTouched = false;
    // 불러오기(수정)는 그 자리를 고치고, 복제는 새 자리를 차지한다
    editingHistoryId = (!asCopy && item.id !== 'last' && history.some((h) => h.id === item.id)) ? item.id : null;
    hideModal('quotesModal');
    renderQuoteLists();
    showToast(asCopy
      ? '견적을 복제했습니다. 저장하면 새 자리를 차지하고, 문서번호·발행일은 오늘 기준으로 다시 채번됩니다.'
      : (editingHistoryId
        ? '견적을 불러왔습니다. [수정 저장]을 누르면 이 자리에 그대로 저장됩니다.'
        : '견적을 불러왔습니다. 문서번호·발행일·유효기간이 오늘 기준으로 새로 채번됐습니다.'));
  }

  function saveQuoteToHistory() {
    const s = readForm();
    if (!quoteHasContent(s)) {
      showToast('저장할 견적 내용을 먼저 입력해 주세요.');
      return;
    }
    const c = compute(s);
    const contentKey = quoteContentKey(s);
    let stored = toStoredState(s);
    const limit = isPro ? PRO_HISTORY_LIMIT : FREE_HISTORY_LIMIT;
    const stamp = Date.now();
    const entryOf = (id) => ({
      id,
      savedAt: stamp,
      clientName: (s.clientName || '').trim(),
      jobTitle: (s.jobTitle || '').trim(),
      total: c.clientQuote,
      contentKey,
      state: stored.state,
      sigKey: stored.sigKey
    });

    // 1) 같은 견적을 고치고 있는 경우(불러와 수정·방금 저장한 견적) → 그 자리를 갱신한다
    let index = -1;
    if (editingHistoryId) index = history.findIndex((h) => h.id === editingHistoryId);
    if (index === -1) index = history.findIndex((h) => h.contentKey === contentKey);
    const previous = history.slice();
    if (index !== -1) {
      const id = history[index].id;
      const next = entryOf(id);
      const rest = history.filter((h) => h.id !== id);
      history = [next].concat(rest);
      if (!saveJson(HISTORY_KEY, history)) {
        history = previous;
        openHistoryFull('저장 공간이 가득 찼습니다');
        return;
      }
      editingHistoryId = id;
      pruneAssets();
      renderQuoteLists();
      showToast(`견적을 이 자리에 저장했습니다. (${history.length}/${limit})`);
      return;
    }

    // 2) 새 자리 — 한도까지 찼다면 안내하고 정리를 유도한다
    if (history.length >= limit) {
      if (!isPro) openProGate('history');
      else openHistoryFull(`${limit}건이 모두 찼습니다`);
      return;
    }

    // 이미 다른 저장 견적이 쓰는 문서번호라면 새 번호를 채번해 장부에서 구분되게 한다
    for (let i = 0; i < 5 && s.quoteNoInput && history.some((h) => (h.state.quoteNoInput || '') === s.quoteNoInput); i += 1) {
      s.quoteNoInput = makeQuoteNumber(true);
    }
    if ($('quoteNoInput') && $('quoteNoInput').value !== s.quoteNoInput) $('quoteNoInput').value = s.quoteNoInput;
    stored = toStoredState(s); // 새로 채번한 번호가 저장본에도 들어가게 다시 뜬다

    history = [entryOf(uid())].concat(history);
    if (!saveJson(HISTORY_KEY, history)) {
      history = previous;
      openHistoryFull('저장 공간이 가득 찼습니다');
      return;
    }
    // 새로 저장한 견적은 '수정 중'이 아니다. 이어서 내용을 바꿔 저장하면 새 자리를 쓴다.
    editingHistoryId = null;
    pruneAssets();
    renderQuoteLists();
    showToast(`견적을 저장했습니다. (${history.length}/${limit})`);
  }

  // 한도가 찼을 때: 목록을 열어 바로 정리할 수 있게 한다
  function openHistoryFull(reason) {
    const limit = isPro ? PRO_HISTORY_LIMIT : FREE_HISTORY_LIMIT;
    openQuotesModal();
    const note = $('historyNote');
    if (note) {
      note.textContent = `${reason}. 저장 한도는 ${limit}건입니다. 아래 목록에서 오래된 견적의 [삭제]를 누르면 새 견적을 저장할 수 있습니다.`;
      note.classList.add('is-warn');
    }
    showToast(`${reason}. 오래된 견적을 지운 뒤 다시 저장해 주세요.`);
  }

  function deleteHistory(id) {
    const before = history.length;
    history = history.filter((h) => h.id !== id);
    if (history.length === before) return;
    if (editingHistoryId === id) editingHistoryId = null;
    saveJson(HISTORY_KEY, history);
    pruneAssets();
    renderQuoteLists();
    showToast('저장한 견적을 삭제했습니다.');
  }

  function savePreset(name) {
    const clean = String(name || '').trim();
    const m = $('presetMsg');
    const setMsg = (type, text) => {
      if (!m) return;
      if (!text) { m.style.display = 'none'; m.textContent = ''; return; }
      m.className = `license-msg is-${type}`;
      m.textContent = text;
      m.style.display = 'block';
    };
    if (!clean) { setMsg('error', '단가표 이름을 입력해 주세요. 예: 디자인 단가'); return false; }
    const limit = isPro ? PRO_PRESET_LIMIT : FREE_PRESET_LIMIT;
    if (presets.length >= limit) {
      if (!isPro) openProGate('preset');
      else setMsg('error', `단가표는 최대 ${PRO_PRESET_LIMIT}개까지 저장됩니다.`);
      return false;
    }
    if (presets.some((p) => p.name === clean)) {
      setMsg('error', '같은 이름의 단가표가 이미 있습니다. 다른 이름을 써 주세요.');
      return false;
    }
    presets.push({ id: uid(), name: clean, savedAt: Date.now(), values: pick(readForm(), PRESET_FIELDS) });
    saveJson(PRESETS_KEY, presets);
    renderPresetList();
    setMsg('ok', `‘${clean}’ 단가표를 저장했습니다. 이제 어느 견적에서나 원클릭으로 적용할 수 있습니다.`);
    return true;
  }

  function applyPreset(id) {
    const p = presets.find((x) => x.id === id);
    if (!p) return;
    Object.keys(p.values || {}).forEach((k) => {
      const el = $(k);
      if (el) el.value = p.values[k];
    });
    scopeNotesDirty = false; // 저장해 둔 단가표의 기본 특약은 수정 횟수를 따라간다
    saveState();
    render(readForm());
    hideModal('presetModal');
    showToast(`‘${p.name}’ 단가표를 적용했습니다.`);
  }

  function deletePreset(id) {
    const before = presets.length;
    presets = presets.filter((p) => p.id !== id);
    if (presets.length === before) return;
    saveJson(PRESETS_KEY, presets);
    renderPresetList();
    showToast('단가표를 삭제했습니다.');
  }

  function exportBackup() {
    if (!isPro) { openProGate('backup'); return; }
    const data = {
      app: 'QuoteRight KR',
      type: 'quoteright-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: Object.assign({}, pick(readForm(), PROFILE_FIELDS), pick(profile, LOGO_FIELDS.concat(['signature']))),
      presets,
      history,
      assets: historyAssets,
      lastQuote
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quoteright-backup-${ymd(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('백업 파일을 내려받았습니다.');
  }

  function importBackup(file) {
    const m = $('infoMsg');
    const setMsg = (type, text) => {
      if (!m) return;
      m.className = `license-msg is-${type}`;
      m.textContent = text;
      m.style.display = 'block';
    };
    const reader = new FileReader();
    reader.onload = () => {
      let data = null;
      try { data = JSON.parse(String(reader.result || '')); } catch (_) { }
      if (!data || data.type !== 'quoteright-backup') {
        setMsg('error', '견적라이트 백업 파일이 아닙니다. ‘백업 파일로 내보내기’로 받은 파일을 선택해 주세요.');
        return;
      }
      let addedHistory = 0;
      let addedPresets = 0;
      if (data.assets && typeof data.assets === 'object') {
        Object.keys(data.assets).forEach((k) => {
          if (!historyAssets[k] && typeof data.assets[k] === 'string') historyAssets[k] = data.assets[k];
        });
        saveJson(ASSETS_KEY, historyAssets);
      }
      if (data.profile && typeof data.profile === 'object') {
        profile = Object.assign({}, profile, pick(data.profile, PROFILE_FIELDS.concat(['signature'])));
        saveJson(PROFILE_KEY, profile);
        applyProfileToForm();
        renderLogoControls();
      }
      if (Array.isArray(data.presets)) {
        const names = new Set(presets.map((p) => p.name));
        data.presets.forEach((p) => {
          if (!p || !p.values || !p.name || names.has(p.name) || presets.length >= PRO_PRESET_LIMIT) return;
          names.add(p.name);
          presets.push({
            id: p.id || uid(),
            name: String(p.name).slice(0, 24),
            savedAt: Number(p.savedAt) || Date.now(),
            values: pick(p.values, PRESET_FIELDS)
          });
          addedPresets += 1;
        });
        saveJson(PRESETS_KEY, presets);
        renderPresetList();
      }
      if (Array.isArray(data.history)) {
        const ids = new Set(history.map((h) => h.id));
        data.history.forEach((h) => {
          if (!h || !h.state || !h.id || ids.has(h.id) || history.length >= PRO_HISTORY_LIMIT) return;
          ids.add(h.id);
          history.push({
            id: h.id,
            savedAt: Number(h.savedAt) || Date.now(),
            clientName: h.clientName || '',
            jobTitle: h.jobTitle || '',
            total: Number(h.total) || 0,
            contentKey: h.contentKey || '',
            sigKey: h.sigKey || '',
            state: h.state
          });
          addedHistory += 1;
        });
        history.sort((a, b) => b.savedAt - a.savedAt);
        saveJson(HISTORY_KEY, history);
        renderQuoteLists();
      }
      if (data.lastQuote && data.lastQuote.state) {
        lastQuote = data.lastQuote;
        saveJson(LAST_KEY, lastQuote);
        renderQuoteLists();
      }
      saveState();
      render(readForm());
      setMsg('ok', `가져오기 완료 — 내 정보 반영, 히스토리 ${addedHistory}건 · 단가표 ${addedPresets}개 추가.`);
    };
    reader.onerror = () => setMsg('error', '파일을 읽지 못했습니다. 다른 백업 파일로 다시 시도해 주세요.');
    reader.readAsText(file);
  }

  /* ============================================================
     엑셀 견적 장부 (.xlsx) — 외부 라이브러리·CDN 없이 직접 만든 ZIP + OOXML
     - ZIP: 무압축(store) + CRC32
     - XLSX: 최소 SpreadsheetML (워크북·스타일·워크시트)
     금액은 숫자, 날짜는 날짜 형식으로 써서 엑셀에서 바로 합계·정렬할 수 있다.
     ============================================================ */
  const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8Bytes(text) { return new TextEncoder().encode(String(text)); }

  // 여러 파일을 ZIP(무압축)으로 묶는다
  function zipStore(files) {
    const now = new Date();
    const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2)) & 0xFFFF;
    const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
    const chunks = [];
    const central = [];
    let offset = 0;

    files.forEach((file) => {
      const nameBytes = utf8Bytes(file.name);
      const data = file.data;
      const crc = crc32(data);

      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);         // version needed
      lv.setUint16(6, 0x0800, true);     // UTF-8 파일명 플래그
      lv.setUint16(8, 0, true);          // 무압축
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      const cd = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);         // version made by
      cv.setUint16(6, 20, true);         // version needed
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);

      chunks.push(local, data);
      central.push(cd);
      offset += local.length + data.length;
    });

    const cdSize = central.reduce((sum, c) => sum + c.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const all = chunks.concat(central, [end]);
    const total = all.reduce((sum, c) => sum + c.length, 0);
    const out = new Uint8Array(total);
    let pos = 0;
    all.forEach((c) => { out.set(c, pos); pos += c.length; });
    return out;
  }

  function xmlEsc(text) {
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function colLetter(n) {
    let s = '';
    let x = n;
    while (x > 0) {
      const r = (x - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      x = Math.floor((x - 1) / 26);
    }
    return s;
  }

  // 'YYYY-MM-DD' → 엑셀 날짜 일련번호(1900 체계)
  function excelSerial(isoDate) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || ''));
    if (!m) return null;
    return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000) + 25569;
  }

  const XS = { TEXT: 2, NUM: 3, DATE: 4, TOTAL: 5, TITLE: 6, LABEL: 7, HEAD: 1 };
  const xText = (v) => ({ v: String(v === undefined || v === null ? '' : v), s: XS.TEXT });
  const xNum = (v) => ({ v: Number(v) || 0, n: true, s: XS.NUM });
  const xDate = (iso) => ({ v: iso, d: true, s: XS.DATE });
  const xLabel = (v) => ({ v: String(v), s: XS.LABEL });
  const xTitle = (v) => ({ v: String(v), s: XS.TITLE });
  const xHead = (v) => ({ v: String(v), s: XS.HEAD });
  const xTotal = (v) => ({ v: Number(v) || 0, n: true, s: XS.TOTAL });

  function cellXml(ref, cell) {
    if (!cell) return '';
    const style = cell.s ? ` s="${cell.s}"` : '';
    if (cell.n) {
      const v = Number(cell.v);
      if (!Number.isFinite(v)) return '';
      return `<c r="${ref}"${style}><v>${v}</v></c>`;
    }
    if (cell.d) {
      const serial = excelSerial(cell.v);
      if (serial === null) return '';
      return `<c r="${ref}"${style}><v>${serial}</v></c>`;
    }
    return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(cell.v)}</t></is></c>`;
  }

  function sheetXml(rows, opts) {
    const options = opts || {};
    const cols = Array.isArray(options.widths) && options.widths.length
      ? `<cols>${options.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
      : '';
    const body = rows.map((cells, i) => {
      if (!cells || !cells.length) return `<row r="${i + 1}"/>`;
      const inner = cells.map((cell, j) => cellXml(`${colLetter(j + 1)}${i + 1}`, cell)).join('');
      return `<row r="${i + 1}">${inner}</row>`;
    }).join('');
    const pane = options.freeze
      ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
      : '';
    const filter = options.autoFilter ? `<autoFilter ref="${options.autoFilter}"/>` : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + `<sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>`
      + cols
      + `<sheetData>${body}</sheetData>`
      + filter
      + '</worksheet>';
  }

  function stylesXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd"/></numFmts>'
      + '<fonts count="4">'
      + '<font><sz val="10"/><name val="맑은 고딕"/></font>'
      + '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="맑은 고딕"/></font>'
      + '<font><b/><sz val="14"/><color rgb="FF0E7C66"/><name val="맑은 고딕"/></font>'
      + '<font><b/><sz val="10"/><name val="맑은 고딕"/></font>'
      + '</fonts>'
      + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FF0E7C66"/><bgColor indexed="64"/></patternFill></fill></fills>'
      + '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>'
      + '<border><left style="thin"><color rgb="FFD5E3DE"/></left><right style="thin"><color rgb="FFD5E3DE"/></right>'
      + '<top style="thin"><color rgb="FFD5E3DE"/></top><bottom style="thin"><color rgb="FFD5E3DE"/></bottom><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="8">'
      + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      + '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
      + '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>'
      + '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>'
      + '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>'
      + '<xf numFmtId="164" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>'
      + '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
      + '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
      + '</cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
      + '</styleSheet>';
  }

  function buildXlsx(sheets, docTitle) {
    const sheetFiles = sheets.map((sh, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: utf8Bytes(sheetXml(sh.rows, sh.opts))
    }));
    const sheetOverrides = sheets.map((sh, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
    const sheetEntries = sheets.map((sh, i) => `<sheet name="${xmlEsc(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
    const sheetRels = sheets.map((sh, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('');
    const nowIso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');

    const files = [
      {
        name: '[Content_Types].xml',
        data: utf8Bytes('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
          + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
          + '<Default Extension="xml" ContentType="application/xml"/>'
          + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
          + sheetOverrides
          + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
          + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
          + '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
          + '</Types>')
      },
      {
        name: '_rels/.rels',
        data: utf8Bytes('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
          + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
          + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
          + '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>'
          + '</Relationships>')
      },
      {
        name: 'docProps/core.xml',
        data: utf8Bytes('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
          + `<dc:title>${xmlEsc(docTitle || '견적 장부')}</dc:title><dc:creator>견적라이트</dc:creator><cp:lastModifiedBy>견적라이트</cp:lastModifiedBy>`
          + `<dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified>`
          + '</cp:coreProperties>')
      },
      {
        name: 'docProps/app.xml',
        data: utf8Bytes('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>견적라이트</Application></Properties>')
      },
      {
        name: 'xl/workbook.xml',
        data: utf8Bytes('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
          + `<sheets>${sheetEntries}</sheets></workbook>`)
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        data: utf8Bytes('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
          + sheetRels
          + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
          + '</Relationships>')
      },
      { name: 'xl/styles.xml', data: utf8Bytes(stylesXml()) }
    ].concat(sheetFiles);

    return zipStore(files);
  }

  function downloadBytes(bytes, filename) {
    const blob = new Blob([bytes], { type: XLSX_MIME });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function taxBadgeText(t) {
    if (t === 'free_33') return '사업소득 3.3% 원천징수';
    if (t === 'vat_taxable') return '일반과세 (VAT 10% 별도)';
    if (t === 'simple_tax') return '간이과세자 (부가세 별도 없음)';
    return '면세사업자 (부가세 없음)';
  }

  function isoFromTs(ts) {
    const d = new Date(Number(ts) || Date.now());
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  // 지금 작성 중인 견적 → 단건 견적 장부 (내부 실효 시급·투입 시간은 넣지 않는다)
  function exportCurrentQuoteXlsx() {
    const s = readForm();
    const c = compute(s);
    const b = quoteBreakdown(c);
    const items = quoteLineItems(s, c, b);
    const docNo = (s.quoteNoInput || '').trim() || 'QR';
    const client = (s.clientName || '').trim() || '고객사 미입력';
    const title = (s.jobTitle || '').trim() || '프로젝트명 미입력';
    const days = validDaysOf(s);
    const issuedIso = (() => {
      const m = /^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일$/.exec(String(quoteStamp || '').trim());
      return m ? `${m[1]}-${pad2(Number(m[2]))}-${pad2(Number(m[3]))}` : isoFromTs(Date.now());
    })();
    const contact = [(s.clientContactName || '').trim(), (s.clientPhone || '').trim()].filter(Boolean).join(' ');

    const rows = [
      [xTitle('견적 장부')],
      [xLabel('문서번호'), xText(docNo)],
      [xLabel('발행일'), xDate(issuedIso)],
      [xLabel('고객사'), xText(client)],
      [xLabel('담당자'), xText(contact || '-')],
      [xLabel('프로젝트'), xText(title)],
      [xLabel('세무 유형'), xText(taxBadgeText(c.taxType))],
      [xLabel('견적 유효기간'), xText(`${days}일`)],
      [],
      [xHead('항목'), xHead('수량'), xHead('단위'), xHead('단가'), xHead('금액')]
    ];
    items.forEach((it) => rows.push([xText(it.name), xNum(it.qty), xText(it.unit), xNum(it.unitPrice), xNum(it.amount)]));
    if (!items.length) rows.push([xText('금액과 일정을 입력하면 항목이 기록됩니다.')]);
    rows.push([]);
    rows.push([xLabel('공급가액'), '', '', '', xTotal(c.supplyValue)]);
    if (c.vatAmount > 0) rows.push([xLabel('부가가치세 (10%)'), '', '', '', xNum(c.vatAmount)]);
    rows.push([xLabel('견적 합계'), '', '', '', xTotal(c.clientQuote)]);

    const bytes = buildXlsx([{ name: '견적 장부', rows, opts: { widths: [26, 12, 8, 16, 18] } }], `${docNo} 견적 장부`);
    downloadBytes(bytes, `${safeFileName(`견적장부_${docNo}_${client}`) || '견적장부'}.xlsx`);
    showToast('단건 견적 장부를 .xlsx로 내려받았습니다.');
  }

  // 저장한 견적 전부 → 전체 견적 장부 (견적 목록 + 품목 상세). PRO 전용.
  function exportAllQuotesXlsx() {
    if (!isPro) { openProGate('xlsx'); return; }
    if (!history.length) {
      showToast('저장한 견적이 없습니다. 먼저 견적을 저장해 주세요.');
      return;
    }

    const listHead = ['견적번호', '고유 ID', '고객사', '담당자', '프로젝트', '발행일', '유효기간(일)', '세무 유형',
      '공급가액', '부가세', '견적 합계', '순수 실수령액', '실효 시급', '총 투입 시간', '직접비', '플랫폼 수수료(%)', '저장일'];
    const itemHead = ['견적번호', '고유 ID', '고객사', '항목', '상세', '수량', '단위', '단가', '금액'];
    const listRows = [listHead.map(xHead)];
    const itemRows = [itemHead.map(xHead)];

    history.forEach((entry) => {
      const s = normalizeState(Object.assign({}, DEFAULTS, entry.state || {}));
      const c = compute(s);
      const b = quoteBreakdown(c);
      const items = quoteLineItems(s, c, b);
      const docNo = (s.quoteNoInput || '').trim() || entry.id;
      const client = (s.clientName || '').trim() || '고객사 미입력';
      const contact = [(s.clientContactName || '').trim(), (s.clientPhone || '').trim()].filter(Boolean).join(' ');
      const itemSum = items.reduce((sum, it) => sum + Number(it.amount || 0), 0);
      listRows.push([
        xText(docNo), xText(entry.id), xText(client), xText(contact || '-'),
        xText((s.jobTitle || '').trim() || '프로젝트명 미입력'),
        xDate(isoFromTs(entry.savedAt)), xNum(validDaysOf(s)), xText(taxBadgeText(c.taxType)),
        xNum(itemSum), xNum(c.vatAmount), xNum(itemSum + c.vatAmount),
        xNum(c.actualNet), xNum(c.effectiveHourly), xNum(c.totalHours),
        xNum(c.directCost), xNum(c.platformFee), xDate(isoFromTs(entry.savedAt))
      ]);
      items.forEach((it) => itemRows.push([
        xText(docNo), xText(entry.id), xText(client), xText(it.name), xText(it.desc),
        xNum(it.qty), xText(it.unit), xNum(it.unitPrice), xNum(it.amount)
      ]));
    });

    const bytes = buildXlsx([
      { name: '견적 목록', rows: listRows, opts: { freeze: true, autoFilter: `A1:Q${listRows.length}`, widths: [16, 16, 20, 14, 28, 12, 12, 22, 14, 12, 14, 14, 12, 12, 12, 14, 12] } },
      { name: '품목 상세', rows: itemRows, opts: { freeze: true, autoFilter: `A1:I${itemRows.length}`, widths: [16, 16, 20, 20, 34, 10, 8, 14, 14] } }
    ], `견적 장부 (${history.length}건)`);
    downloadBytes(bytes, `견적장부_전체_${ymd(new Date())}.xlsx`);
    showToast(`저장한 견적 ${history.length}건을 전체 견적 장부로 내려받았습니다.`);
  }

  document.addEventListener('DOMContentLoaded', init);
})();

/* ============================================================
   견적라이트 (QuoteRight KR) — 한국 1인 프리랜서 견적·실수령 워크플로우
   100% 브라우저 로컬 연산, 서버 통신 없음, 개인정보 수집 없음.
   ============================================================ */
(() => {
  'use strict';

  /* ------------------------- 상수 ------------------------- */
  const STORE_KEY = 'quoteright_kr.v1';
  const LICENSE_KEY = 'quoteright_kr.license';
  const QUOTENO_KEY = 'quoteright_kr.quoteno';
  const MIN_WAGE_2026 = 10030; // 2026년 최저시급 (원)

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
    'bizName', 'bizPhone', 'bizEmail', 'bizBank', 'clientName', 'jobTitle',
    'quoteNoInput', 'validDays',
    'hours', 'hourlyRate', 'revisions', 'revHours', 'directCost',
    'targetNet', 'targetHours',
    'taxType', 'platformFee', 'platformLeadCost', 'plannedBudget', 'scopeNotes'
  ];

  const DEFAULTS = {
    bizName: '',
    bizPhone: '',
    bizEmail: '',
    bizBank: '',
    clientName: '',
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
    scopeNotes: '작업 착수 시 착수금 50%, 최종 완료 시 잔금 50% 지급 기준입니다. 기본 수정 2회 포함, 추가 수정은 시급 기준 별도 청구됩니다.',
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
  const safeFileName = (s) => String(s).replace(/[\\/:*?"<>|\r\n\t]/g, '').trim();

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

  function makeQuoteNumber() {
    const now = new Date();
    const key = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(QUOTENO_KEY) || 'null'); } catch (_) { }
    if (saved && saved.dayKey === key && /^QR-\d{8}-\d{2}$/.test(String(saved.no || ''))) return saved.no;
    const seq = String(Math.floor(Math.random() * 90) + 10);
    const no = `QR-${key}-${seq}`;
    try { localStorage.setItem(QUOTENO_KEY, JSON.stringify({ dayKey: key, no })) } catch (_) { }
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
  function analyze(c, plannedRaw) {
    const planned = clamp(num(plannedRaw), 0, 999999999);
    if (!(planned > 0)) return null;

    // 만약 클라이언트가 제시한 금액(planned)으로 수락했을 때:
    const feeRatio = 1 - (c.platformFee / 100);
    let plannedNet = 0;
    if (c.taxType === 'free_33') {
      const plannedPayout = planned * feeRatio;
      const plannedWithheld = Math.round(plannedPayout * 0.033);
      plannedNet = Math.round(plannedPayout - plannedWithheld - c.directCost - c.platformLeadCost);
    } else if (c.taxType === 'vat_taxable') {
      // 클라이언트가 부른 금액이 VAT 포함인지 별도인지에 따라 다르지만 보통 합계 제시
      const supply = Math.round(planned / 1.1);
      plannedNet = Math.round(supply * feeRatio - c.directCost - c.platformLeadCost);
    } else {
      plannedNet = Math.round(planned * feeRatio - c.directCost - c.platformLeadCost);
    }

    const plannedHourly = c.totalHours > 0 ? Math.round(plannedNet / c.totalHours) : 0;
    const gap = c.clientQuote - planned;

    if (plannedHourly < MIN_WAGE_2026) {
      return {
        level: 'loss',
        planned,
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
        plannedHourly,
        gap,
        msg: `적정 견적가보다 ${won(gap)} 낮습니다. 수수료와 세금을 빼면 시급은 ${won(plannedHourly)}입니다.`
      };
    }
    return {
      level: 'good',
      planned,
      plannedHourly,
      gain: planned - c.clientQuote,
      msg: `충분한 마진입니다! 총 ${hrs(c.totalHours)}시간 기준 실수령 시급은 ${won(plannedHourly)}입니다.`
    };
  }

  /* ------------------------- UI 렌더링 ------------------------- */
  function render(s) {
    const c = compute(s);
    const diag = analyze(c, s.plannedBudget);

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
      totalHoursEl.textContent = c.mode === 'rate'
        ? `${hrs(c.totalHours)}시간 (기본 ${hrs(c.hours)}시간 + 수정 ${hrs(c.revisionTotalHours)}시간)`
        : `${hrs(c.totalHours)}시간 (직접 입력)`;
    }

    // 목표 실수령액 모드 안내 (실효 시급 / 최저시급 진단)
    const targetWarn = $('targetWarn');
    if (targetWarn) {
      if (c.mode === 'target' && c.totalHours > 0 && c.desiredNet > 0) {
        if (c.effectiveHourly < MIN_WAGE_2026) {
          targetWarn.className = 'inline-warn is-loss';
          targetWarn.innerHTML = `실효 시급 <strong>${won(c.effectiveHourly)}</strong> — 2026년 최저시급 ${won(MIN_WAGE_2026)}보다 <strong>${won(MIN_WAGE_2026 - c.effectiveHourly)}</strong> 낮습니다. 목표 실수령액을 올리거나 투입 시간을 줄여 보세요.`;
        } else {
          targetWarn.className = 'inline-warn is-ok';
          targetWarn.innerHTML = `실효 시급 <strong>${won(c.effectiveHourly)}</strong> — 2026년 최저시급보다 <strong>${won(c.effectiveHourly - MIN_WAGE_2026)}</strong> 높습니다.`;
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
        diagBox.className = `diag-box is-${diag.level}`;
        diagBox.innerHTML = `
          <div class="diag-header">
            <span class="diag-badge">${diag.level === 'loss' ? '🚨 손해 경고' : (diag.level === 'low' ? '⚠️ 마진 부족' : '✅ 적정 마진')}</span>
            <span class="diag-target">고객 제시: ${won(diag.planned)}</span>
          </div>
          <p class="diag-body">${esc(diag.msg)}</p>
          <div class="diag-diff">적정 견적가 대비 <strong>${diag.gap > 0 ? '-' + won(diag.gap) : '+' + won(Math.abs(diag.gap))}</strong></div>
        `;
        diagBox.style.display = 'block';
      } else {
        diagBox.style.display = 'none';
      }
    }

    // 견적서 시트 본문 렌더링
    renderPreviewSheet(s, c);
  }

  function renderPreviewSheet(s, c) {
    const sheet = $('quoteSheet');
    if (!sheet) return;

    const biz = (s.bizName || '').trim() || '프리랜서 상호 / 성명';
    const phone = (s.bizPhone || '').trim();
    const email = (s.bizEmail || '').trim();
    const client = (s.clientName || '').trim() || '클라이언트 / 고객사명';
    const title = (s.jobTitle || '').trim() || '프로젝트 작업명';
    const docNo = (s.quoteNoInput || '').trim() || 'QR-00000000-00';
    const days = validDaysOf(s);

    let taxBadge = '';
    if (c.taxType === 'free_33') taxBadge = '사업소득 3.3% 원천징수 대상';
    else if (c.taxType === 'vat_taxable') taxBadge = '일반과세 (세금계산서 발행 / VAT 10% 별도)';
    else taxBadge = '면세 / 영수증 발행';

    // 견적서 항목 금액은 실제 청구 금액(공급가액)과 합이 맞도록 표시한다.
    // 플랫폼 수수료·원천징수·직접경비를 반영한 배율로 단가를 역산하고, 반올림 차이는 마지막 항목이 흡수한다.
    const grossFactor = c.targetNet > 0 ? c.supplyValue / c.targetNet : 1;
    const hasCostRow = (c.directCost + c.platformLeadCost) > 0;
    const unitRate = c.totalHours > 0 ? Math.round((c.baseLabor * grossFactor) / c.totalHours) : 0;

    const hoursShown = c.mode === 'rate' ? c.hours : c.totalHours;
    const revHoursShown = c.mode === 'rate' ? c.revisionTotalHours : 0;
    let amountBasic = unitRate * hoursShown;
    let amountRev = unitRate * revHoursShown;
    let amountCost = 0;
    const rest = c.supplyValue - amountBasic - amountRev;
    if (hasCostRow) {
      amountCost = rest;
    } else if (rest !== 0) {
      if (revHoursShown > 0) amountRev += rest;
      else amountBasic += rest;
    }

    const lines = [];
    if (c.totalHours > 0) {
      if (c.mode === 'rate') {
        lines.push(`
          <tr>
            <td>
              <strong>기본 작업 및 기획</strong>
              <div class="sheet-subdesc">${esc(title)} 본작업 수행</div>
            </td>
            <td class="cell-center">${hrs(c.hours)}시간</td>
            <td class="cell-right col-price">${won(unitRate)}</td>
            <td class="cell-right"><strong>${won(amountBasic)}</strong></td>
          </tr>`);
        if (c.revisions > 0) {
          lines.push(`
          <tr>
            <td>
              <strong>피드백 및 수정 작업</strong>
              <div class="sheet-subdesc">기본 포함 · 보완 수정 ${c.revisions}회</div>
            </td>
            <td class="cell-center">${hrs(c.revisionTotalHours)}시간</td>
            <td class="cell-right col-price">${won(unitRate)}</td>
            <td class="cell-right"><strong>${won(amountRev)}</strong></td>
          </tr>`);
        }
      } else {
        lines.push(`
          <tr>
            <td>
              <strong>프로젝트 작업비</strong>
              <div class="sheet-subdesc">총 ${hrs(c.totalHours)}시간 투입 기준 · 실효 시급 ${won(c.impliedHourly)}</div>
            </td>
            <td class="cell-center">1식</td>
            <td class="cell-right col-price">${won(amountBasic)}</td>
            <td class="cell-right"><strong>${won(amountBasic)}</strong></td>
          </tr>`);
      }
    }

    if (amountCost !== 0) {
      const costParts = [];
      if (c.directCost > 0) costParts.push('라이선스·스톡·출장 실비');
      if (c.platformLeadCost > 0) costParts.push('견적 발송 실비');
      lines.push(`
          <tr>
            <td>
              <strong>직접 경비</strong>
              <div class="sheet-subdesc">${esc(costParts.join(' · ') || '제반 실비')}</div>
            </td>
            <td class="cell-center">1건</td>
            <td class="cell-right col-price">${won(amountCost)}</td>
            <td class="cell-right"><strong>${won(amountCost)}</strong></td>
          </tr>`);
    }

    sheet.innerHTML = `
      <div class="sheet-header">
        <div class="sheet-biz">
          <div class="sheet-logo-placeholder">${esc(biz.slice(0, 2))}</div>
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
        <div class="sheet-project-title"><strong>프로젝트:</strong> ${esc(title)}</div>
        <div class="sheet-tax-badge">${esc(taxBadge)}</div>
      </div>

      <table class="sheet-table">
        <thead>
          <tr>
            <th class="col-item">항목 및 내역</th>
            <th class="col-qty"><span class="th-long">수량 / 시간</span><span class="th-short">수량</span></th>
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
        <p class="sheet-footer-sign"><strong>${esc(biz)}</strong> (인)</p>
      </div>

      ${!isPro ? `<div class="sheet-watermark">PREVIEW 견적라이트</div>` : ''}
    `;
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
    }, 2600);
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

  /* ------------------------- 모드 탭 ------------------------- */
  function applyMode(mode) {
    currentMode = mode === 'target' ? 'target' : 'rate';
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
  }

  /* ------------------------- 초기화 및 이벤트 ------------------------- */
  function init() {
    const now = new Date();
    quoteStamp = `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일`;
    dayKey = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;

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
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') } catch (_) { }
    const state = Object.assign({}, DEFAULTS, saved);

    FIELDS.forEach((k) => {
      const el = $(k);
      if (!el) return;
      if (state[k] !== undefined && state[k] !== null) el.value = state[k];
      el.addEventListener('input', () => {
        saveState();
        render(readForm());
      });
      el.addEventListener('change', () => {
        saveState();
        render(readForm());
      });
    });

    // 문서번호가 비어 있으면 오늘 날짜 기준 번호를 자동 발급
    if (!($('quoteNoInput') || {}).value) {
      $('quoteNoInput').value = makeQuoteNumber();
      saveState();
    }

    // 모드 탭 (시급×시간 / 목표 실수령액)
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => applyMode(tab.dataset.mode));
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

    // PDF 저장 / 인쇄 버튼 — 파일명이 자동으로 잡히도록 인쇄 직전 제목을 바꾼다
    const printBtn = $('printPdfBtn');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        const s = readForm();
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
      setTimeout(() => { if (licenseInput) licenseInput.focus(); }, 60);
    };

    if (unlockBtn && modal) unlockBtn.addEventListener('click', openModal);
    if (pricingBtn && modal) pricingBtn.addEventListener('click', openModal);
    if (modalClose && modal) {
      modalClose.addEventListener('click', () => {
        modal.style.display = 'none';
        setLicenseMsg(null);
      });
    }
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

    render(readForm());
  }

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(readForm()));
    } catch (_) { }
  }

  document.addEventListener('DOMContentLoaded', init);
})();

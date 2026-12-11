/* CHICKEN WAVE - 화면, 저장, 계정, 마을 */
'use strict';

/* ================= 공통 도구 ================= */
const $ = (id) => document.getElementById(id);
const qsa = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
const lerp = (a, b, t) => a + (b - a) * t;
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/* ================= 저장소 ================= */
const KEY = {
  accounts: 'cw_accounts_v1',
  session: 'cw_session_v1',
  settings: 'cw_settings_v1',
  save: (owner, file) => 'cw_save_v1_' + owner + '_' + file
};

const Store = {
  get(k, fallback) {
    try {
      const raw = localStorage.getItem(k);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; }
    catch (e) { return false; }
  },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* 무시 */ } }
};

function hashPw(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) { h = ((h << 5) + h) + str.charCodeAt(i); h |= 0; }
  return 'h' + (h >>> 0).toString(36);
}

let accounts = Store.get(KEY.accounts, {}) || {};
let account = Store.get(KEY.session, null);
if (account && !accounts[account]) account = null;

const settings = Object.assign({ sfx: 0.7, bgm: 0.6 }, Store.get(KEY.settings, {}) || {});

const DIFF = {
  easy: { key: 'easy', label: '쉬움', hp: 0.75, dmg: 0.65, spawn: 0.8, gold: 0.85 },
  normal: { key: 'normal', label: '보통', hp: 1, dmg: 1, spawn: 1, gold: 1 },
  hard: { key: 'hard', label: '어려움', hp: 1.45, dmg: 1.3, spawn: 1.25, gold: 1.3 }
};

function ownerId() { return account || 'guest'; }

/* ================= 사운드 ================= */
const Sound = {
  ctx: null, sfxGain: null, bgmGain: null,
  track: null, timer: null, step: 0,

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain.connect(this.ctx.destination);
      this.bgmGain.connect(this.ctx.destination);
      this.apply();
    } catch (e) { this.ctx = null; }
  },
  resume() {
    if (!this.ctx) this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfxGain.gain.setTargetAtTime(settings.sfx * 0.9, t, 0.02);
    this.bgmGain.gain.setTargetAtTime(settings.bgm * 0.3, t, 0.02);
  },
  tone(freq, dur, type, vol, delay, slideTo) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.sfxGain);
    o.start(t0); o.stop(t0 + dur + 0.03);
  },
  sfx(name) {
    if (!this.ctx || settings.sfx <= 0.005) return;
    switch (name) {
      case 'swing': this.tone(660, 0.11, 'triangle', 0.14, 0, 220); break;
      case 'hit': this.tone(190, 0.08, 'square', 0.15, 0, 90); break;
      case 'kill': this.tone(330, 0.14, 'triangle', 0.12, 0, 560); break;
      case 'hurt': this.tone(160, 0.26, 'sawtooth', 0.2, 0, 60); break;
      case 'click': this.tone(540, 0.05, 'sine', 0.09); break;
      case 'coin': this.tone(880, 0.07, 'square', 0.07); this.tone(1320, 0.09, 'square', 0.06, 0.06); break;
      case 'relic': [660, 880, 1100].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.11, i * 0.08)); break;
      case 'boss': this.tone(96, 0.7, 'sawtooth', 0.22, 0, 42); break;
      case 'clear': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.13, i * 0.09)); break;
      case 'lose': [440, 330, 220].forEach((f, i) => this.tone(f, 0.36, 'sine', 0.15, i * 0.16)); break;
      case 'gacha': this.tone(700, 0.06, 'square', 0.07); break;
    }
  },
  tracks: {
    village: { notes: [523, 587, 659, 784, 659, 587, 523, 494], beat: 0.44, type: 'sine', vol: 0.16 },
    wave: { notes: [392, 440, 523, 440, 392, 330, 392, 523], beat: 0.3, type: 'triangle', vol: 0.15 },
    boss: { notes: [196, 196, 233, 196, 175, 196, 262, 233], beat: 0.24, type: 'sawtooth', vol: 0.12 }
  },
  music(name) {
    if (this.track === name) return;
    this.stopMusic();
    if (!name) return;
    this.init();
    if (!this.ctx) return;
    const tr = this.tracks[name];
    if (!tr) return;
    this.track = name; this.step = 0;
    const tick = () => {
      if (this.track !== name || !this.ctx) return;
      this.bgmTone(tr.notes[this.step % tr.notes.length], tr.beat * 0.92, tr.type, tr.vol);
      this.step++;
    };
    tick();
    this.timer = setInterval(tick, tr.beat * 1000);
  },
  bgmTone(freq, dur, type, vol) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.bgmGain);
    o.start(t0); o.stop(t0 + dur + 0.04);
  },
  stopMusic() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null; this.track = null;
  }
};

/* ================= 화면 / UI ================= */
let currentScreen = 'startScreen';
let settingsReturn = 'startScreen';

function setScreen(id) {
  qsa('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  currentScreen = id;
  if (id === 'villageScreen') requestAnimationFrame(resizeVillage);
  if (id === 'waveScreen') requestAnimationFrame(resizeBattle);
}

function openModal(opts) {
  closeModal();
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  const box = document.createElement('div');
  box.className = 'modal';
  const actions = (opts.actions || []).map((a, i) => `<button class="btn ${a.cls || 'btn-white'}" data-i="${i}">${a.label}</button>`).join('');
  box.innerHTML = (opts.title ? `<h2>${opts.title}</h2>` : '') +
    (opts.html ? `<div class="modal-body">${opts.html}</div>` : '') +
    (actions ? `<div class="modal-actions">${actions}</div>` : '');
  wrap.appendChild(box);
  if (opts.dismissible !== false) {
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeModal(); });
  }
  $('modalRoot').appendChild(wrap);
  (opts.actions || []).forEach((a, i) => {
    const btn = box.querySelector('[data-i="' + i + '"]');
    if (!btn) return;
    btn.addEventListener('click', () => {
      Sound.sfx('click');
      if (!a.keepOpen) closeModal();
      if (a.onClick) a.onClick();
    });
  });
  if (opts.onMount) opts.onMount(box);
  return box;
}
function closeModal() { $('modalRoot').innerHTML = ''; }

function toast(text, type) {
  const el = document.createElement('div');
  el.className = 'toast ' + (type || '');
  el.textContent = text;
  $('toasts').appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 320);
  }, 1900);
}

function confirmModal(title, text, yesLabel, onYes, danger) {
  openModal({
    title: title,
    html: `<p class="center">${text}</p>`,
    actions: [
      { label: yesLabel, cls: danger ? 'btn-dark' : 'btn-yellow', onClick: onYes },
      { label: '취소', cls: 'btn-ghost' }
    ]
  });
}

/* ================= 계정 ================= */
let authMode = 'login';

function refreshAccountLabel() {
  const el = $('accountLabel');
  if (account) {
    el.innerHTML = '<b>' + esc(account) + '</b> 님으로 로그인됨 · <button id="logoutBtn" class="link">로그아웃</button>';
    const out = $('logoutBtn');
    if (out) out.addEventListener('click', logout);
    $('btnAuth').textContent = '계정 전환';
  } else {
    el.textContent = '로그인 안 됨 · 게스트로 플레이 중';
    $('btnAuth').textContent = '로그인 / 회원가입';
  }
}

function logout() {
  account = null;
  Store.del(KEY.session);
  refreshAccountLabel();
  toast('로그아웃했습니다.');
  Sound.sfx('click');
}

function showAuth(mode) {
  authMode = mode || 'login';
  const wasLogged = !!account;
  renderAuth();
  setScreen('authScreen');
  if (wasLogged) {
    $('authName').value = account;
    $('authMsg').textContent = '다른 계정을 쓰려면 이름과 비밀번호를 입력하세요.';
    $('authMsg').className = 'form-msg ok';
  } else {
    $('authName').value = '';
    $('authPw').value = '';
  }
}

function renderAuth() {
  $('authTitle').textContent = authMode === 'login' ? '로그인' : '회원가입';
  $('authSubmit').textContent = authMode === 'login' ? '로그인' : '회원가입';
  qsa('.tab').forEach((t) => t.classList.toggle('active', t.dataset.auth === authMode));
  $('authPw').autocomplete = authMode === 'login' ? 'current-password' : 'new-password';
  setPwMeter($('authPw').value);
}

function setPwMeter(v) {
  const score = v.length >= 12 ? 100 : v.length >= 8 ? 65 : v.length >= 4 ? 35 : 0;
  const bar = $('pwBar');
  bar.style.width = score + '%';
  bar.style.background = score >= 90 ? '#2fbe57' : score >= 60 ? '#ffb020' : '#ff7a6b';
}

function authError(msg) {
  $('authMsg').textContent = msg;
  $('authMsg').className = 'form-msg';
}

function submitAuth() {
  const name = $('authName').value.trim();
  const pw = $('authPw').value;
  if (name.length < 2) { authError('이름을 2자 이상 입력해 주세요.'); return; }
  if (!/^[가-힣a-zA-Z0-9_ ]{2,12}$/.test(name)) { authError('이름은 한글, 영어, 숫자, 밑줄만 12자까지 쓸 수 있어요.'); return; }
  if (pw.length < 8) { authError('비밀번호는 8자 이상이어야 해요.'); return; }

  if (authMode === 'signup') {
    if (accounts[name]) { authError('이미 있는 이름이에요. 로그인하거나 다른 이름을 쓰세요.'); return; }
    accounts[name] = { pw: hashPw(pw), created: Date.now() };
    Store.set(KEY.accounts, accounts);
  } else {
    if (!accounts[name]) { authError('없는 계정이에요. 회원가입을 먼저 해 주세요.'); return; }
    if (accounts[name].pw !== hashPw(pw)) { authError('비밀번호가 맞지 않아요.'); return; }
  }

  account = name;
  Store.set(KEY.session, name);
  refreshAccountLabel();
  renderFiles();
  setScreen('fileScreen');
  Sound.resume();
  Sound.sfx('coin');
  toast(authMode === 'signup' ? name + ' 님, 회원가입 완료!' : name + ' 님, 로그인 완료!', 'good');
}

/* ================= 세이브 ================= */
const COMPANIONS = [
  { id: 'warrior', name: '전사닭', emoji: '🐔', color: '#f4b942', desc: '가까운 적을 베어요', dmg: 1.15 },
  { id: 'archer', name: '궁수닭', emoji: '🏹', color: '#7ed957', desc: '화살을 쏴요', dmg: 1.0 },
  { id: 'mage', name: '마법사닭', emoji: '✨', color: '#8fb8ff', desc: '마법 구슬을 쏴요', dmg: 1.25 },
  { id: 'fire', name: '파이어치킨', emoji: '🔥', color: '#ff7a45', desc: '불꽃을 날려요', dmg: 1.35 },
  { id: 'bomber', name: '봄버치킨', emoji: '💣', color: '#aab4c0', desc: '폭탄을 던져요', dmg: 1.5 },
  { id: 'angel', name: '수호천사 치킨', emoji: '😇', color: '#ffe680', desc: '든든한 지원닭', dmg: 1.45 },
  { id: 'necro', name: '네크로치킨', emoji: '💀', color: '#b06bff', desc: '시크릿 동료!', dmg: 1.9, secret: true }
];

const RELICS = [
  { id: 'book', name: '마법의 서', emoji: '📖', desc: '공격력 +6' },
  { id: 'statue', name: '용사석상', emoji: '🗿', desc: '최대 체력 +15' },
  { id: 'bow', name: '속사활', emoji: '🏹', desc: '공격 속도 +12%' }
];

function defaultState(owner, file, mode, diff) {
  return {
    v: 1, owner: owner, file: file,
    mode: mode || 'normal', diff: diff || 'normal',
    wave: 1, gold: 100, xpGreen: 0, xpBlue: 0,
    relics: { book: 0, statue: 0, bow: 0 },
    weaponPlus: 0, hpLevel: 0, speedLevel: 0,
    companions: [], bossCleared: 0, kills: 0, bestWave: 1,
    updated: Date.now()
  };
}

function normalizeSave(d, file) {
  const s = Object.assign(defaultState(ownerId(), file), d);
  s.relics = Object.assign({ book: 0, statue: 0, bow: 0 }, d.relics || {});
  s.companions = Array.isArray(d.companions) ? d.companions.filter((id) => COMPANIONS.some((c) => c.id === id)) : [];
  if (!DIFF[s.diff]) s.diff = 'normal';
  if (s.mode !== 'infinite') s.mode = 'normal';
  return s;
}

function readSave(file) {
  const d = Store.get(KEY.save(ownerId(), file), null);
  if (!d || typeof d !== 'object') return null;
  return normalizeSave(d, file);
}

let S = null;

function saveCurrent() {
  if (!S) return;
  S.updated = Date.now();
  S.bestWave = Math.max(S.bestWave || 1, S.wave);
  Store.set(KEY.save(ownerId(), S.file), S);
  updateFileOwner();
}

function updateFileOwner() {
  $('fileOwner').textContent = account ? account + ' 님의 파일' : '게스트 파일 (이 브라우저에 저장)';
}

function timeLabel(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function renderFiles() {
  updateFileOwner();
  const list = $('fileList');
  list.innerHTML = '';
  for (let i = 1; i <= 3; i++) {
    const data = readSave(i);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'file-card' + (data ? ' has-save' : '');
    if (data) {
      card.innerHTML =
        '<div class="file-top"><b>파일 ' + i + '</b><em>저장됨</em></div>' +
        '<div class="file-meta">🌊 웨이브 ' + data.wave + ' · ' + (data.mode === 'infinite' ? '무한' : '일반') + ' · ' + DIFF[data.diff].label +
        (data.bossCleared ? ' · 보스 ' + data.bossCleared + '회' : '') + '</div>' +
        '<div class="file-time">' + timeLabel(data.updated) + ' 저장</div>';
    } else {
      card.innerHTML =
        '<div class="file-top"><b>파일 ' + i + '</b><em>비어 있음</em></div>' +
        '<div class="file-meta">새 게임을 시작하세요</div>' +
        '<div class="file-time">모드와 난이도를 고르면 시작합니다</div>';
    }
    card.addEventListener('click', () => onFilePick(i, data));
    list.appendChild(card);
  }
}

function onFilePick(file, data) {
  Sound.resume();
  Sound.sfx('click');
  if (data) {
    openModal({
      title: '파일 ' + file,
      html: '<div class="reward-list">' +
        '<div>🌊 웨이브 ' + data.wave + '</div>' +
        '<div>🎮 ' + (data.mode === 'infinite' ? '무한 웨이브' : '일반 웨이브') + ' · ' + DIFF[data.diff].label + '</div>' +
        '<div>💰 ' + data.gold + ' 골드 · 💚 ' + data.xpGreen + ' · 💙 ' + data.xpBlue + '</div>' +
        '<div>🐤 동료 ' + data.companions.length + '명 · 👑 보스 ' + data.bossCleared + '회</div>' +
        '</div>',
      actions: [
        { label: '이어하기', cls: 'btn-yellow', onClick: () => continueGame(file) },
        { label: '파일 삭제', cls: 'btn-ghost', onClick: () => deleteFile(file) },
        { label: '취소', cls: 'btn-ghost' }
      ]
    });
  } else {
    openNewGame(file);
  }
}

function deleteFile(file) {
  confirmModal('파일 삭제', '파일 ' + file + '을(를) 지울까요? 되돌릴 수 없어요.', '삭제', () => {
    Store.del(KEY.save(ownerId(), file));
    renderFiles();
    toast('파일 ' + file + '을(를) 지웠습니다.');
  }, true);
}

function openNewGame(file) {
  let mode = 'normal';
  let diff = 'normal';
  const box = openModal({
    title: '새 게임 · 파일 ' + file,
    dismissible: true,
    html:
      '<div class="section-label">모드</div>' +
      '<div class="mode-pick">' +
      '<button type="button" class="mode-btn sel" data-mode="normal"><b>일반 웨이브</b><small>마을에서 정비하고 한 웨이브씩 진행</small></button>' +
      '<button type="button" class="mode-btn" data-mode="infinite"><b>무한 웨이브</b><small>마을 없이 끝없이 이어지는 논스톱 전투</small></button>' +
      '</div>' +
      '<div class="section-label">난이도 (한 번 고르면 고정)</div>' +
      '<div class="diff-pick">' +
      '<button type="button" class="diff-btn" data-diff="easy"><b>쉬움</b><small>적이 약하고 천천히 나와요</small></button>' +
      '<button type="button" class="diff-btn sel" data-diff="normal"><b>보통</b><small>기본 난이도</small></button>' +
      '<button type="button" class="diff-btn" data-diff="hard"><b>어려움</b><small>적이 강하고 많이 나와요</small></button>' +
      '</div>',
    actions: [
      { label: '이 파일로 시작', cls: 'btn-yellow', onClick: () => startNewGame(file, mode, diff) },
      { label: '취소', cls: 'btn-ghost' }
    ]
  });
  qsa('.mode-btn', box).forEach((b) => b.addEventListener('click', () => {
    mode = b.dataset.mode;
    qsa('.mode-btn', box).forEach((x) => x.classList.toggle('sel', x === b));
    Sound.sfx('click');
  }));
  qsa('.diff-btn', box).forEach((b) => b.addEventListener('click', () => {
    diff = b.dataset.diff;
    qsa('.diff-btn', box).forEach((x) => x.classList.toggle('sel', x === b));
    Sound.sfx('click');
  }));
}

function startNewGame(file, mode, diff) {
  S = defaultState(ownerId(), file, mode, diff);
  saveCurrent();
  closeModal();
  if (mode === 'infinite') startWave();
  else goVillage();
}

function continueGame(file) {
  S = readSave(file);
  if (!S) { toast('파일을 읽지 못했어요.', 'bad'); renderFiles(); return; }
  closeModal();
  if (S.mode === 'infinite') startWave();
  else goVillage();
}

/* ================= 마을 ================= */
const WEAPON_NAMES = ['나뭇가지', '낡은 검', '강철 검', '은빛 검', '황금 검', '전설의 검'];
function weaponName() {
  if (!S) return WEAPON_NAMES[0];
  const idx = clamp(Math.floor((S.weaponPlus || 0) / 2), 0, WEAPON_NAMES.length - 1);
  return WEAPON_NAMES[idx];
}
function maxHp() { return 100 + (S ? S.hpLevel * 15 + S.relics.statue * 15 : 0); }
function playerDamage() { return 10 + (S ? S.weaponPlus * 4 + S.relics.book * 6 : 0); }
function playerSpeed() { return 225 + (S ? S.speedLevel * 16 : 0); }
function attackCooldown() {
  const bonus = S ? Math.min(0.55, S.relics.bow * 0.12) : 0;
  return Math.max(0.16, 0.44 * (1 - bonus));
}

function weaponCost() { return 60 + (S ? S.weaponPlus : 0) * 45; }
function hpCost() { return 1 + Math.floor((S ? S.hpLevel : 0) / 2); }
function speedCost() { return 8 + (S ? S.speedLevel : 0) * 8; }

function goVillage() {
  if (!S) { renderFiles(); setScreen('fileScreen'); return; }
  closeModal();
  if (battle) { battle.running = false; battle.paused = false; }
  Sound.resume();
  Sound.music('village');
  renderVillageHud();
  setScreen('villageScreen');
}

function renderVillageHud() {
  if (!S) return;
  $('villageHud').innerHTML =
    '🐔 ' + weaponName() + ' +' + S.weaponPlus +
    ' · 💰 ' + S.gold +
    ' · 🌊 ' + S.wave +
    '<br>' + (S.mode === 'infinite' ? '무한 웨이브' : '일반 웨이브') + ' · ' + DIFF[S.diff].label +
    ' · ❤️ ' + maxHp();
  const startBtn = $('villageStartBtn');
  if (S.wave % 10 === 0) startBtn.textContent = '👑 보스 웨이브 시작';
  else startBtn.textContent = '⚔️ 웨이브 ' + S.wave + ' 시작';
}

const VILLAGE_LINES = [
  '어, 용사님! 오늘도 왔네!',
  '보스는 10웨이브마다 나와. 준비 단단히 해!',
  '초록 XP로 무기를 강화할 수 있어.',
  '파란 XP는 값비싼 훈련에 쓰인대.',
  '적에게 붙으면 아파! 거리를 두고 싸워.'
];

function villageMessage() {
  if (!S) return;
  const name = account || '용사';
  $('villageMsg').textContent = S.wave % 10 === 0
    ? '보스 웨이브야! ' + name + '님, 조심해!'
    : pickOne(VILLAGE_LINES);
}

function openUpgrade() {
  if (!S) return;
  const box = openModal({
    title: '강화',
    html: '<div class="up-list" id="upList"></div><p class="tiny">적을 잡아 얻은 XP와 골드로 강화합니다.</p>',
    actions: [{ label: '닫기', cls: 'btn-dark' }]
  });
  renderUpgrades(box.querySelector('#upList'));
}

function renderUpgrades(list) {
  if (!list || !S) return;
  const rows = [
    {
      title: '무기 강화 · ' + weaponName() + ' +' + S.weaponPlus,
      desc: '공격력 +4 (지금 ' + playerDamage() + ')',
      cost: '💰 ' + weaponCost(),
      can: S.gold >= weaponCost(),
      buy: () => { S.gold -= weaponCost(); S.weaponPlus++; saveCurrent(); }
    },
    {
      title: '체력 단련 · Lv.' + S.hpLevel,
      desc: '최대 체력 +15 (지금 ' + maxHp() + ')',
      cost: '💙 ' + hpCost(),
      can: S.xpBlue >= hpCost(),
      buy: () => { S.xpBlue -= hpCost(); S.hpLevel++; saveCurrent(); }
    },
    {
      title: '날렵한 발 · Lv.' + S.speedLevel,
      desc: '이동 속도 +16 (지금 ' + playerSpeed() + ')',
      cost: '💚 ' + speedCost(),
      can: S.xpGreen >= speedCost(),
      buy: () => { S.xpGreen -= speedCost(); S.speedLevel++; saveCurrent(); }
    }
  ];
  list.innerHTML = '';
  rows.forEach((r) => {
    const row = document.createElement('div');
    row.className = 'up-row';
    row.innerHTML = '<div class="up-info"><b>' + r.title + '</b><small>' + r.desc + '</small></div>' +
      '<button type="button" class="up-buy"' + (r.can ? '' : ' disabled') + '>' + r.cost + '</button>';
    const btn = row.querySelector('.up-buy');
    btn.addEventListener('click', () => {
      if (!r.can) return;
      r.buy();
      Sound.sfx('coin');
      toast('강화 완료!', 'good');
      renderVillageHud();
      renderUpgrades(list);
    });
    list.appendChild(row);
  });
}

function openParty() {
  if (!S) return;
  const html = S.companions.length
    ? '<div class="party-list">' + S.companions.map((id) => {
        const c = COMPANIONS.find((x) => x.id === id);
        return c ? '<div class="party-row"><span class="em">' + c.emoji + '</span><div><b>' + c.name + '</b><small>' + c.desc + '</small></div></div>' : '';
      }).join('') + '</div>'
    : '<p class="center">아직 동료가 없어요.<br>10웨이브마다 나오는 보스를 잡으면 <b>보스 상자</b>에서 동료를 뽑을 수 있어요.</p>';
  openModal({ title: '동료 (' + S.companions.length + '/7)', html: html, actions: [{ label: '닫기', cls: 'btn-dark' }] });
}

/* ================= 설정 ================= */
function syncVolume() {
  $('sfxVol').value = Math.round(settings.sfx * 100);
  $('bgmVol').value = Math.round(settings.bgm * 100);
  $('sfxVal').textContent = Math.round(settings.sfx * 100);
  $('bgmVal').textContent = Math.round(settings.bgm * 100);
}

function openSettings(from) {
  settingsReturn = from || currentScreen;
  if (settingsReturn === 'waveScreen') battle.paused = true;
  syncVolume();
  $('settingsSaveState').textContent = '설정은 자동으로 저장됩니다.';
  setScreen('settingsScreen');
}

function closeSettings() {
  Store.set(KEY.settings, settings);
  if (settingsReturn === 'waveScreen') {
    setScreen('waveScreen');
    battle.paused = false;
  } else if (settingsReturn === 'villageScreen') {
    setScreen('villageScreen');
  } else {
    setScreen('startScreen');
  }
}

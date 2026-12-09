// Pahlawan Malaysia — enjin game lawan
'use strict';

const WORLD_W = 1000;
const STEP_MS = 1000 / 60;
const ROUND_FRAMES = 60 * 60;
const WINS_NEEDED = 2;
const HERO_SCALE = 1.25;
const MAX_HP = 1000;

// ======================= Bunyi (WebAudio, tanpa fail) =======================
const Sfx = {
  ctx: null,
  init() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  tone(freq, dur, type, vol, slide) {
    const c = this.ctx; if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, c.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), c.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.15, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + dur);
  },
  noise(dur, vol, hp) {
    const c = this.ctx; if (!c) return;
    const len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp || 600;
    s.buffer = buf; g.gain.value = vol || 0.25; s.connect(f); f.connect(g); g.connect(c.destination); s.start();
  },
  play(name) {
    switch (name) {
      case 'whoosh': this.noise(0.12, 0.08, 1800); break;
      case 'punch': this.noise(0.08, 0.35, 400); this.tone(140, 0.08, 'square', 0.12, 0.5); break;
      case 'kick': this.noise(0.14, 0.4, 250); this.tone(90, 0.14, 'square', 0.15, 0.4); break;
      case 'block': this.tone(900, 0.1, 'triangle', 0.12, 0.7); break;
      case 'ult': this.tone(220, 0.6, 'sawtooth', 0.12, 4); this.noise(0.5, 0.15, 800); break;
      case 'boom': this.noise(0.35, 0.5, 120); this.tone(70, 0.35, 'square', 0.2, 0.4); break;
      case 'ko': this.tone(400, 0.9, 'sawtooth', 0.15, 0.2); break;
      case 'bell': this.tone(880, 0.4, 'triangle', 0.15); this.tone(1320, 0.4, 'triangle', 0.08); break;
      case 'jump': this.tone(300, 0.12, 'triangle', 0.08, 2); break;
      case 'click': this.tone(600, 0.05, 'triangle', 0.08); break;
    }
  }
};

// ======================= Simulasi =======================
function heroStats(h) {
  return { spd: 3.2 + h.laju / 40, atk: 0.75 + h.kuasa / 300, def: 1.25 - h.tahan / 200 };
}

function makeFighter(heroId, side) {
  const h = HERO_BY_ID[heroId];
  return {
    hero: heroId, side, x: side === 0 ? 300 : 700, y: 0, vx: 0, vy: 0, face: side === 0 ? 1 : -1,
    hp: MAX_HP, pw: 0, st: 'idle', stT: 0, cdK: 0, cdB: 0, cdD: 0, inv: 0, combo: 0, hitDone: false,
    last: { j: 0, p: 0, k: 0, b: 0, d: 0, u: 0 }, stats: heroStats(h), queuePunch: false
  };
}

function newMatch(h1, h2) {
  return {
    f: [makeFighter(h1, 0), makeFighter(h2, 1)], pr: [], ph: 'intro', pt: 0, rd: 1, tm: ROUND_FRAMES,
    w: [0, 0], winner: -1, ev: [], frame: 0
  };
}

function resetRound(sim) {
  sim.f = sim.f.map(f => { const n = makeFighter(f.hero, f.side); n.last = f.last; return n; });
  sim.pr = []; sim.ph = 'intro'; sim.pt = 0; sim.tm = ROUND_FRAMES;
}

const EMPTY_IN = { mx: 0, my: 0, j: 0, p: 0, k: 0, b: 0, d: 0, u: 0 };

function emit(sim, e) { sim.ev.push(e); }

function setSt(f, st) { f.st = st; f.stT = 0; f.hitDone = false; }

function canAct(f) { return f.st === 'idle' || f.st === 'walk'; }

function stepSim(sim, inputs) {
  sim.frame++;
  const [a, b] = sim.f;
  const pressed = [{}, {}];
  for (let i = 0; i < 2; i++) {
    const f = sim.f[i], inp = inputs[i] || EMPTY_IN;
    for (const k of ['j', 'p', 'k', 'b', 'd', 'u']) { pressed[i][k] = inp[k] !== f.last[k]; f.last[k] = inp[k]; }
  }

  if (sim.ph === 'intro') {
    sim.pt++;
    if (sim.pt === 1) emit(sim, { e: 'round', r: sim.rd });
    if (sim.pt === 70) emit(sim, { e: 'fight' });
    if (sim.pt >= 100) { sim.ph = 'fight'; sim.pt = 0; }
    for (const f of sim.f) idleFace(f, f === a ? b : a);
    return;
  }
  if (sim.ph === 'ko') {
    sim.pt++;
    for (let i = 0; i < 2; i++) physics(sim.f[i]);
    if (sim.pt >= 150) {
      if (sim.w[0] >= WINS_NEEDED || sim.w[1] >= WINS_NEEDED) { sim.ph = 'over'; sim.pt = 0; emit(sim, { e: 'over', w: sim.winner }); }
      else { sim.rd++; resetRound(sim); }
    }
    return;
  }
  if (sim.ph === 'over') { sim.pt++; for (let i = 0; i < 2; i++) physics(sim.f[i]); return; }

  // ---- fasa bertarung ----
  sim.tm--;
  for (let i = 0; i < 2; i++) control(sim, sim.f[i], sim.f[1 - i], inputs[i] || EMPTY_IN, pressed[i]);
  for (let i = 0; i < 2; i++) resolveAttack(sim, sim.f[i], sim.f[1 - i]);
  for (let i = 0; i < 2; i++) physics(sim.f[i]);
  separate(a, b);
  stepProjectiles(sim);

  // tamat pusingan
  let ended = false;
  if (a.hp <= 0 || b.hp <= 0) {
    ended = true;
    const loser = a.hp <= 0 && b.hp <= 0 ? -1 : (a.hp <= 0 ? 0 : 1);
    if (loser >= 0) { setSt(sim.f[loser], 'ko'); sim.f[loser].hp = 0; sim.w[1 - loser]++; sim.winner = 1 - loser; }
    emit(sim, { e: 'ko', l: loser });
  } else if (sim.tm <= 0) {
    ended = true;
    const pa = a.hp / MAX_HP, pb = b.hp / MAX_HP;
    if (pa !== pb) { const win = pa > pb ? 0 : 1; sim.w[win]++; sim.winner = win; }
    emit(sim, { e: 'time' });
  }
  if (ended) {
    sim.ph = 'ko'; sim.pt = 0; sim.pr = [];
    for (const f of sim.f) if (f.st !== 'ko') { setSt(f, sim.winner === f.side ? 'win' : 'idle'); f.vx = 0; }
  }
}

function idleFace(f, o) { if (f.y <= 0 && (f.st === 'idle' || f.st === 'walk')) f.face = o.x >= f.x ? 1 : -1; }

function control(sim, f, o, inp, pr) {
  f.stT++;
  if (f.cdK > 0) f.cdK--; if (f.cdB > 0) f.cdB--; if (f.cdD > 0) f.cdD--; if (f.inv > 0) f.inv--;
  f.pw = Math.min(100, f.pw + 0.05);
  const grounded = f.y <= 0;
  const s = f.stats;

  // tamat keadaan bermasa
  const dur = { punch: 20, kick: 28, block: 70, dodge: 16, ult: 42, hit: f.hitstun || 16, land: 6 };
  if (dur[f.st] !== undefined && f.stT >= dur[f.st]) setSt(f, 'idle');
  if (f.st === 'ko') return;

  // combo tumbuk: simpan tekanan semasa tumbukan
  if (pr.p && f.st === 'punch' && f.stT >= 10) f.queuePunch = true;
  if (f.st === 'punch' && f.queuePunch && f.stT >= 14) { f.queuePunch = false; setSt(f, 'punch'); emit(sim, { e: 'sfx', s: 'whoosh' }); return; }

  if (canAct(f) || (f.st === 'jump')) {
    idleFace(f, o);
    if (pr.u && f.pw >= 100 && grounded) {
      setSt(f, 'ult'); f.vx = 0; f.pw = 0; emit(sim, { e: 'ult', i: f.side, h: f.hero }); return;
    }
    if (pr.d && f.cdD <= 0) {
      const dir = Math.abs(inp.mx) > 0.25 ? Math.sign(inp.mx) : f.face;
      setSt(f, 'dodge'); f.vx = dir * 15; f.inv = 13; f.cdD = 150; emit(sim, { e: 'sfx', s: 'whoosh' }); return;
    }
    if (pr.b && f.cdB <= 0 && grounded) { setSt(f, 'block'); f.vx = 0; f.cdB = 240; emit(sim, { e: 'sfx', s: 'block' }); return; }
    if (pr.k && f.cdK <= 0) { setSt(f, 'kick'); f.cdK = 60; if (grounded) f.vx = 0; emit(sim, { e: 'sfx', s: 'whoosh' }); return; }
    if (pr.p) { setSt(f, 'punch'); if (grounded) f.vx = 0; f.queuePunch = false; emit(sim, { e: 'sfx', s: 'whoosh' }); return; }
    if ((pr.j || inp.my > 0.6 && !f.jumpHeld) && grounded) {
      f.vy = 15.5; f.y = 0.1; setSt(f, 'jump'); emit(sim, { e: 'sfx', s: 'jump' });
    }
    f.jumpHeld = inp.my > 0.6;
    if (f.st !== 'jump' || true) {
      const mx = Math.abs(inp.mx) > 0.2 ? inp.mx : 0;
      if (grounded) {
        f.vx = mx * s.spd;
        if (f.st !== 'jump') f.st = mx !== 0 ? 'walk' : 'idle';
      } else {
        f.vx += (mx * s.spd - f.vx) * 0.08;
      }
    }
  } else {
    f.jumpHeld = inp.my > 0.6;
  }

  // ult lancar projektil
  if (f.st === 'ult' && f.stT === 16) {
    const h = HERO_BY_ID[f.hero];
    const low = h.element === 'Bumi';
    sim.pr.push({ o: f.side, h: f.hero, x: f.x + f.face * 60, y: low ? 10 : 115, vx: f.face * 11, life: 100, hit: false });
    emit(sim, { e: 'sfx', s: 'boom' });
  }
}

function physics(f) {
  if (f.y > 0 || f.vy > 0) {
    f.vy -= 0.8; f.y += f.vy;
    if (f.y <= 0) { f.y = 0; f.vy = 0; if (f.st === 'jump') setSt(f, 'idle'); }
  }
  f.x += f.vx;
  if (f.st === 'dodge' || f.st === 'hit' || f.st === 'ko') f.vx *= 0.86;
  f.x = Math.max(60, Math.min(WORLD_W - 60, f.x));
}

function separate(a, b) {
  const minD = 58, dx = b.x - a.x;
  if (Math.abs(dx) < minD && Math.abs(a.y - b.y) < 100 && a.st !== 'ko' && b.st !== 'ko') {
    const push = (minD - Math.abs(dx)) / 2 * (dx >= 0 ? 1 : -1);
    a.x -= push; b.x += push;
    a.x = Math.max(60, Math.min(WORLD_W - 60, a.x)); b.x = Math.max(60, Math.min(WORLD_W - 60, b.x));
  }
}

const MOVES = {
  punch: { from: 5, to: 9, reach: 105, dmg: 45, stun: 16, push: 4, pw: 7, kind: 'punch' },
  kick:  { from: 9, to: 14, reach: 130, dmg: 80, stun: 22, push: 10, pw: 9, kind: 'kick' }
};

function resolveAttack(sim, f, o) {
  const m = MOVES[f.st];
  if (!m || f.hitDone || f.stT < m.from || f.stT > m.to) return;
  const dx = (o.x - f.x) * f.face;
  if (dx > -10 && dx < m.reach && Math.abs(o.y - f.y) < 110 && o.inv <= 0 && o.st !== 'ko') {
    f.hitDone = true;
    applyHit(sim, f, o, m.dmg, m.stun, m.push, m.kind, m.pw);
  }
}

function applyHit(sim, f, o, dmg, stun, push, kind, pwGain) {
  const blocked = o.st === 'block';
  let d = dmg * f.stats.atk * o.stats.def;
  if (blocked) d *= 0.2;
  d = Math.max(1, Math.round(d));
  o.hp = Math.max(0, o.hp - d);
  f.combo = (o.st === 'hit') ? f.combo + 1 : 1;
  f.pw = Math.min(100, f.pw + pwGain);
  o.pw = Math.min(100, o.pw + (blocked ? 6 : 4));
  if (!blocked) { setSt(o, 'hit'); o.hitstun = stun; o.vx = f.face * push; if (kind === 'ult') o.vy = 8, o.y = 0.1; }
  else { o.vx = f.face * push * 0.5; }
  emit(sim, { e: 'hit', x: o.x - f.face * 10, y: o.y + (kind === 'kick' ? 90 : 130), d, k: blocked ? 'block' : kind, c: f.combo, v: o.side, h: f.hero });
}

function stepProjectiles(sim) {
  for (const p of sim.pr) {
    p.x += p.vx; p.life--;
    const o = sim.f[1 - p.o], f = sim.f[p.o];
    if (!p.hit && o.inv <= 0 && o.st !== 'ko' && Math.abs(p.x - o.x) < 50) {
      const low = p.y < 50;
      if (low ? o.y < 40 : o.y < 170) {
        p.hit = true; p.life = Math.min(p.life, 6);
        applyHit(sim, f, o, 230, 40, 14, 'ult', 0);
      }
    }
  }
  sim.pr = sim.pr.filter(p => p.life > 0 && p.x > -50 && p.x < WORLD_W + 50);
}

// ======================= CPU =======================
const CPU_LEVELS = {
  mudah:     { name: 'Mudah',     think: [16, 34], dodgeProj: 0.02, block: 0.08, atk: 0.35, kick: 0.15, approach: 0.55, combo: 0,    punish: 0,    antiAir: 0,    ultClose: 0.1, dmg: 0.8 },
  sederhana: { name: 'Sederhana', think: [6, 18],  dodgeProj: 0.08, block: 0.35, atk: 0.5,  kick: 0.25, approach: 0.85, combo: 0.3,  punish: 0.3,  antiAir: 0.2,  ultClose: 0.3, dmg: 1.0 },
  sukar:     { name: 'Sukar',     think: [2, 7],   dodgeProj: 0.25, block: 0.65, atk: 0.6,  kick: 0.3,  approach: 1.0,  combo: 0.85, punish: 0.8,  antiAir: 0.6,  ultClose: 0.7, dmg: 1.12 }
};
function makeCpu(level) { return { inp: { mx: 0, my: 0, j: 0, p: 0, k: 0, b: 0, d: 0, u: 0 }, think: 0, L: CPU_LEVELS[level] || CPU_LEVELS.sederhana }; }
function cpuStep(cpu, sim, me, o) {
  const inp = cpu.inp, L = cpu.L, R = Math.random;
  if (sim.ph !== 'fight') { inp.mx = 0; return inp; }
  const dist = Math.abs(o.x - me.x), dir = Math.sign(o.x - me.x) || 1;
  // elak projektil yang datang
  for (const p of sim.pr) {
    if (p.o !== me.side && Math.abs(p.x - me.x) < 240 && Math.sign(me.x - p.x) === Math.sign(p.vx) && R() < L.dodgeProj) {
      if (p.y < 50 || R() < 0.5) inp.j++; else if (me.cdD <= 0) inp.d++; else if (me.cdB <= 0) inp.b++;
    }
  }
  // sambung combo tumbukan (pantas, tanpa tunggu fikir)
  if (me.st === 'punch' && me.stT === 11 && R() < L.combo) inp.p++;
  if (--cpu.think > 0) return inp;
  cpu.think = L.think[0] + Math.floor(R() * (L.think[1] - L.think[0]));
  const attacking = (o.st === 'punch' || o.st === 'kick' || o.st === 'ult') && o.stT < 10;
  const recovering = (o.st === 'punch' && o.stT > 10) || (o.st === 'kick' && o.stT > 15) || o.st === 'dodge' && o.stT > 10;
  // kuasa
  if (me.pw >= 100 && (dist > 180 || (dist < 140 && R() < L.ultClose) || o.st === 'hit')) { inp.mx = 0; inp.u++; return inp; }
  // tahan serangan
  if (attacking && dist < 160 && me.cdB <= 0 && R() < L.block) { inp.mx = 0; inp.b++; return inp; }
  // lawan melompat dekat: tendang ke atas
  if (o.y > 30 && dist < 140 && R() < L.antiAir) { if (me.cdK <= 0) inp.k++; else inp.p++; return inp; }
  // hukum lawan yang baru habis menyerang
  if (recovering && dist < 140 && R() < L.punish) { if (me.cdK <= 0 && dist > 95) inp.k++; else inp.p++; return inp; }
  if (dist > 115) {
    inp.mx = R() < L.approach ? dir * (0.7 + R() * 0.3) : 0;
    if (R() < 0.04) inp.j++;
    if (R() < 0.05 && me.cdD <= 0) inp.d++;
    if (dist < 135 && me.cdK <= 0 && R() < L.kick) inp.k++;
  } else {
    inp.mx = R() < 0.15 ? -dir : 0;
    const r = R();
    if (r < L.atk) inp.p++;
    else if (r < L.atk + L.kick && me.cdK <= 0) inp.k++;
    else if (r < L.atk + L.kick + 0.07 && me.cdD <= 0) { inp.mx = -dir; inp.d++; }
    else if (r < L.atk + L.kick + 0.12) inp.j++;
  }
  return inp;
}

// ======================= Rangkaian =======================
const Net = {
  kind: null, isHost: false, conn: null, peer: null, connected: false,
  send(o) {
    if (!this.connected) return;
    try {
      if (this.kind === 'online' && this.conn) this.conn.send(o);
      else if (this.kind === 'bt' && window.AndroidNearby) window.AndroidNearby.send(JSON.stringify(o));
    } catch (e) {}
  },
  close() {
    try { this.send({ t: 'bye' }); } catch (e) {}
    this.connected = false;
    try { if (this.conn) this.conn.close(); } catch (e) {}
    try { if (this.peer) this.peer.destroy(); } catch (e) {}
    try { if (this.kind === 'bt' && window.AndroidNearby) window.AndroidNearby.stop(); } catch (e) {}
    this.conn = null; this.peer = null; this.kind = null;
  }
};

function randCode() { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }

function onlineHost() {
  if (typeof Peer === 'undefined') { lobbyStatus('Pustaka online tidak dimuatkan.'); return; }
  Net.close(); Net.kind = 'online'; Net.isHost = true;
  const code = randCode();
  $('room-code').textContent = code;
  lobbyStatus('Menyambung ke pelayan...');
  const peer = new Peer('pmy-' + code, { debug: 0 });
  Net.peer = peer;
  peer.on('open', () => lobbyStatus('Bilik dicipta. Tunggu kawan sertai dengan kod ' + code + '...'));
  peer.on('connection', c => { if (Net.conn) { c.close(); return; } Net.conn = c; wireConn(c); });
  peer.on('error', e => lobbyStatus(e.type === 'unavailable-id' ? 'Kod bertembung, cuba Cipta lagi.' : 'Ralat sambungan: ' + (e.type || e)));
}
function onlineJoin(code) {
  if (typeof Peer === 'undefined') { lobbyStatus('Pustaka online tidak dimuatkan.'); return; }
  code = (code || '').trim().toUpperCase();
  if (code.length !== 5) { lobbyStatus('Kod mesti 5 huruf.'); return; }
  Net.close(); Net.kind = 'online'; Net.isHost = false;
  lobbyStatus('Mencari bilik ' + code + '...');
  const peer = new Peer({ debug: 0 });
  Net.peer = peer;
  peer.on('open', () => { const c = peer.connect('pmy-' + code, { reliable: true }); Net.conn = c; wireConn(c); });
  peer.on('error', e => lobbyStatus(e.type === 'peer-unavailable' ? 'Bilik tidak dijumpai. Semak kod.' : 'Ralat sambungan: ' + (e.type || e)));
}
function wireConn(c) {
  c.on('open', () => netConnected());
  c.on('data', d => netMessage(d));
  c.on('close', () => netLost());
  c.on('error', () => netLost());
}

// Bluetooth melalui jambatan Android (Nearby Connections)
function btAvailable() { return !!window.AndroidNearby; }
function btHost() {
  if (!btAvailable()) { lobbyStatus('Bluetooth hanya berfungsi dalam app Android.'); return; }
  Net.close(); Net.kind = 'bt'; Net.isHost = true;
  $('room-code').textContent = 'HOS';
  lobbyStatus('Menunggu lawan berdekatan...');
  window.AndroidNearby.host(HERO_BY_ID[App.myHero].name);
}
function btJoin() {
  if (!btAvailable()) { lobbyStatus('Bluetooth hanya berfungsi dalam app Android.'); return; }
  Net.close(); Net.kind = 'bt'; Net.isHost = false;
  lobbyStatus('Mencari tuan rumah berdekatan...');
  window.AndroidNearby.join(HERO_BY_ID[App.myHero].name);
}
// dipanggil oleh kod Android
window.nearbyEvent = function (type, data) {
  if (Net.kind !== 'bt') return;
  if (type === 'status') lobbyStatus(data);
  else if (type === 'connected') netConnected();
  else if (type === 'message') { try { netMessage(JSON.parse(data)); } catch (e) {} }
  else if (type === 'disconnected') netLost();
  else if (type === 'error') lobbyStatus('Ralat: ' + data);
};

function netConnected() {
  Net.connected = true;
  lobbyStatus('Bersambung! Menyediakan perlawanan...');
  if (!Net.isHost) Net.send({ t: 'hello', hero: App.myHero });
}
function netLost() {
  if (!Net.connected && !Net.kind) return;
  const wasPlaying = App.screen === 'fight' || App.screen === 'result';
  Net.connected = false;
  if (wasPlaying || App.screen === 'lobby') { toast('Sambungan lawan terputus.'); Net.close(); goMenu(); }
}
function netMessage(m) {
  if (!m || !m.t) return;
  if (Net.isHost) {
    if (m.t === 'hello') { App.oppHero = m.hero; hostStart(); }
    else if (m.t === 'in') App.remoteIn = { mx: m.i[0], my: m.i[1], j: m.i[2], p: m.i[3], k: m.i[4], b: m.i[5], d: m.i[6], u: m.i[7] };
    else if (m.t === 'again') hostStart();
    else if (m.t === 'bye') netLost();
  } else {
    if (m.t === 'start') { App.oppHero = m.h[0]; startFight('guest', m.h[0], m.h[1]); }
    else if (m.t === 'st') applySnapshot(m.s);
    else if (m.t === 'bye') netLost();
  }
}
function hostStart() {
  Net.send({ t: 'start', h: [App.myHero, App.oppHero] });
  startFight('host', App.myHero, App.oppHero);
}

function snapshot(sim) {
  return {
    ph: sim.ph, pt: sim.pt, rd: sim.rd, tm: sim.tm, w: sim.w, wn: sim.winner,
    f: sim.f.map(f => [Math.round(f.x), Math.round(f.y), f.face, f.hp, Math.round(f.pw), f.st, f.stT, f.cdK, f.cdB, f.cdD, f.inv, f.combo, Math.round(f.vx)]),
    pr: sim.pr.map(p => [p.o, p.h, Math.round(p.x), Math.round(p.y), p.vx, p.hit ? 1 : 0]),
    ev: App.netEv.splice(0)
  };
}
function applySnapshot(s) {
  const sim = App.sim; if (!sim) return;
  sim.ph = s.ph; sim.pt = s.pt; sim.rd = s.rd; sim.tm = s.tm; sim.w = s.w; sim.winner = s.wn;
  s.f.forEach((a, i) => {
    const f = sim.f[i];
    [f.x, f.y, f.face, f.hp, f.pw, f.st, f.stT, f.cdK, f.cdB, f.cdD, f.inv, f.combo, f.vx] = a;
  });
  sim.pr = s.pr.map(a => ({ o: a[0], h: a[1], x: a[2], y: a[3], vx: a[4], hit: !!a[5], life: 10 }));
  for (const e of s.ev) handleEvent(e);
}

// ======================= Aplikasi / UI =======================
const $ = id => document.getElementById(id);
const App = {
  screen: 'menu', mode: 'cpu', level: (function () { try { return localStorage.getItem('pm-level') || 'sederhana'; } catch (e) { return 'sederhana'; } })(), myHero: 'bayu', oppHero: 'weilong', sim: null, role: 'cpu', cpu: null,
  localIn: { mx: 0, my: 0, j: 0, p: 0, k: 0, b: 0, d: 0, u: 0 }, remoteIn: null, paused: false,
  netEv: [], lastSent: '', sendTick: 0, mySide: 0
};

function showScreen(name) {
  App.screen = name;
  document.querySelectorAll('.scr').forEach(s => s.classList.remove('show'));
  const el = $('scr-' + name); if (el) el.classList.add('show');
  $('controls').classList.toggle('hidden', name !== 'fight');
  $('pause').classList.add('hidden');
}
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), 2600); }
function lobbyStatus(msg) { $('lobby-status').textContent = msg; }
function goMenu() { App.sim = null; showScreen('menu'); }

// ---- Menu ----
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
  Sfx.init(); Sfx.play('click');
  App.mode = b.dataset.mode;
  $('sel-mode').textContent = { cpu: 'Lawan Komputer', bt: 'Bluetooth', online: 'Online' }[App.mode];
  $('level-row').classList.toggle('hidden', App.mode !== 'cpu');
  showScreen('select'); buildSelect(); refreshLevel();
}));
document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => { Sfx.play('click'); showScreen(b.dataset.back); }));
$('btn-help').addEventListener('click', () => { Sfx.init(); showScreen('help'); });

// ---- Pilih hero ----
let selBuilt = false;
function buildSelect() {
  const grid = $('hero-grid');
  if (!selBuilt) {
    HEROES.forEach(h => {
      const b = document.createElement('button');
      b.className = 'hcard'; b.dataset.id = h.id;
      b.innerHTML = `<canvas></canvas><div><b>${h.name}</b><small>${h.origin}</small><em style="color:${h.color}">${h.art} · ${h.element}</em></div>`;
      b.addEventListener('click', () => { Sfx.play('click'); App.myHero = h.id; refreshSelect(); });
      grid.appendChild(b);
    });
    selBuilt = true;
  }
  requestAnimationFrame(refreshSelect);
}
function refreshSelect() {
  const h = HERO_BY_ID[App.myHero];
  document.querySelectorAll('.hcard').forEach(c => {
    const on = c.dataset.id === h.id;
    c.classList.toggle('on', on); c.style.borderColor = on ? HERO_BY_ID[c.dataset.id].color : '#2A3150';
    renderHeroThumb(c.querySelector('canvas'), HERO_BY_ID[c.dataset.id]);
  });
  $('preview').style.borderColor = h.color;
  $('pv-name').textContent = h.name; $('pv-origin').textContent = h.origin;
  $('pv-tag').textContent = h.art + ' · ' + h.element; $('pv-tag').style.color = h.color;
  $('pv-special').textContent = h.special;
  $('pv-stats').innerHTML = [['Kuasa', h.kuasa], ['Kelajuan', h.laju], ['Pertahanan', h.tahan]]
    .map(([n, v]) => `<div class="stat"><span>${n}</span><div class="bar"><i style="width:${v}%;background:${h.color}"></i></div></div>`).join('');
  renderHeroThumb($('pv-cv'), h);
}
function refreshLevel() {
  document.querySelectorAll('#level-row [data-lvl]').forEach(b => b.classList.toggle('on', b.dataset.lvl === App.level));
}
document.querySelectorAll('#level-row [data-lvl]').forEach(b => b.addEventListener('click', () => {
  Sfx.play('click'); App.level = b.dataset.lvl; try { localStorage.setItem('pm-level', App.level); } catch (e) {} refreshLevel();
}));
$('btn-pick').addEventListener('click', () => {
  Sfx.play('click');
  if (App.mode === 'cpu') {
    const others = HEROES.filter(h => h.id !== App.myHero);
    App.oppHero = others[Math.floor(Math.random() * others.length)].id;
    startFight('cpu', App.myHero, App.oppHero);
  } else openLobby();
});

// ---- Lobi ----
function openLobby() {
  const bt = App.mode === 'bt';
  $('lobby-title').textContent = bt ? 'BLUETOOTH' : 'ONLINE';
  $('lobby-hero').textContent = HERO_BY_ID[App.myHero].name;
  $('host-h').textContent = bt ? 'Jadi Tuan Rumah' : 'Cipta Bilik';
  $('host-p').textContent = bt ? 'Telefon ini tunggu lawan berdekatan.' : 'Kawan anda masukkan kod ini.';
  $('btn-host').textContent = bt ? 'Hos' : 'Cipta';
  $('join-h').textContent = bt ? 'Cari Lawan' : 'Sertai Bilik';
  $('join-p').textContent = bt ? 'Cari telefon tuan rumah berdekatan.' : 'Masukkan kod bilik kawan.';
  $('join-code').classList.toggle('hidden', bt);
  $('btn-join').textContent = bt ? 'Cari' : 'Sertai';
  $('room-code').textContent = bt ? '' : '-----';
  lobbyStatus(bt && !btAvailable() ? 'Bluetooth hanya berfungsi dalam app Android.' : (bt ? 'Hidupkan Bluetooth & Lokasi pada kedua-dua telefon.' : 'Pilih satu.'));
  showScreen('lobby');
}
$('btn-host').addEventListener('click', () => { Sfx.play('click'); App.mode === 'bt' ? btHost() : onlineHost(); });
$('btn-join').addEventListener('click', () => { Sfx.play('click'); App.mode === 'bt' ? btJoin() : onlineJoin($('join-code').value); });
$('lobby-back').addEventListener('click', () => { Net.close(); showScreen('select'); });

// ---- Keputusan ----
$('btn-again').addEventListener('click', () => {
  Sfx.play('click');
  if (App.role === 'cpu') startFight('cpu', App.myHero, App.oppHero);
  else if (App.role === 'host') hostStart();
  else { Net.send({ t: 'again' }); $('res-status').textContent = 'Menunggu tuan rumah...'; }
});
$('btn-menu').addEventListener('click', () => { Net.close(); goMenu(); });
$('btn-pause').addEventListener('click', () => { if (App.role === 'cpu') App.paused = true; $('pause').classList.remove('hidden'); });
$('btn-resume').addEventListener('click', () => { App.paused = false; $('pause').classList.add('hidden'); });
$('btn-quit').addEventListener('click', () => { App.paused = false; Net.close(); goMenu(); });

// ======================= Mula perlawanan =======================
function startFight(role, h1, h2) {
  Sfx.init();
  App.role = role; App.sim = newMatch(h1, h2); App.cpu = role === 'cpu' ? makeCpu(App.level) : null;
  if (App.cpu) App.sim.f[1].stats.atk *= App.cpu.L.dmg;
  App.mySide = role === 'guest' ? 1 : 0;
  App.remoteIn = null; App.netEv = []; App.fx = []; App.nums = []; App.banner = null; App.shake = 0; App.flash = 0;
  App.poses = [null, null]; App.paused = false; App.overShown = false;
  $('res-status').textContent = '';
  showScreen('fight');
}

// ======================= Kawalan sentuh =======================
(function setupControls() {
  const joy = $('joy'), knob = $('joy-knob');
  let jid = null;
  const R = 50;
  function upd(e) {
    const r = joy.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy); if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    App.localIn.mx = dx / R; App.localIn.my = -dy / R;
  }
  joy.addEventListener('pointerdown', e => { jid = e.pointerId; joy.setPointerCapture(jid); upd(e); e.preventDefault(); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === jid) upd(e); });
  const end = e => { if (e.pointerId !== jid) return; jid = null; knob.style.transform = ''; App.localIn.mx = 0; App.localIn.my = 0; };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  document.querySelectorAll('.sk').forEach(b => {
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); Sfx.init();
      const k = b.dataset.k; App.localIn[k] = (App.localIn[k] + 1) & 255;
      b.classList.add('pressed'); if (navigator.vibrate) navigator.vibrate(8);
    });
    const up = () => b.classList.remove('pressed');
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  });
  // papan kekunci (untuk ujian)
  const held = {};
  const keyMap = { KeyJ: 'p', KeyK: 'k', KeyL: 'b', KeyI: 'd', KeyU: 'u', Space: 'j' };
  window.addEventListener('keydown', e => {
    if (App.screen !== 'fight' || e.repeat) return;
    held[e.code] = true;
    if (keyMap[e.code]) { const k = keyMap[e.code]; App.localIn[k] = (App.localIn[k] + 1) & 255; }
    if (e.code === 'KeyW') App.localIn.j = (App.localIn.j + 1) & 255;
    App.localIn.mx = (held.KeyD ? 1 : 0) - (held.KeyA ? 1 : 0);
  });
  window.addEventListener('keyup', e => { held[e.code] = false; App.localIn.mx = (held.KeyD ? 1 : 0) - (held.KeyA ? 1 : 0); });
})();

// ======================= Kesan visual & acara =======================
App.fx = []; App.nums = [];
function handleEvent(e) {
  if (App.role === 'host') App.netEv.push(e);
  switch (e.e) {
    case 'sfx': Sfx.play(e.s); break;
    case 'round': App.banner = { t: 'PUSINGAN ' + e.r, c: '#F1F5F9', life: 70 }; Sfx.play('bell'); break;
    case 'fight': App.banner = { t: 'LAWAN!', c: '#FACC15', life: 40 }; Sfx.play('bell'); break;
    case 'ult': { const h = HERO_BY_ID[e.h]; App.banner = { t: h.special.toUpperCase() + '!', c: h.color, life: 70, small: true }; App.flash = 10; Sfx.play('ult'); break; }
    case 'hit': {
      const h = HERO_BY_ID[e.h];
      const col = e.k === 'block' ? '#93C5FD' : (e.k === 'ult' ? h.color : '#FEF08A');
      const n = e.k === 'ult' ? 30 : (e.k === 'kick' ? 16 : 10);
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * (e.k === 'ult' ? 9 : 6); App.fx.push({ x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 18 + Math.random() * 12, c: col, r: 2 + Math.random() * 4 }); }
      App.nums.push({ x: e.x, y: e.y + 30, t: (e.k === 'block' ? 'TAHAN ' : '-') + e.d, c: e.k === 'block' ? '#93C5FD' : '#FCA5A5', life: 50 });
      if (e.c >= 2 && e.k !== 'block') App.combo = { n: e.c, side: 1 - e.v, life: 60 };
      App.shake = e.k === 'ult' ? 14 : (e.k === 'kick' ? 7 : 4);
      Sfx.play(e.k === 'block' ? 'block' : (e.k === 'kick' ? 'kick' : (e.k === 'ult' ? 'boom' : 'punch')));
      if (e.v === App.mySide && navigator.vibrate) navigator.vibrate(e.k === 'ult' ? 120 : 30);
      break;
    }
    case 'ko': App.banner = { t: e.l < 0 ? 'SERI!' : 'K.O.!', c: '#EF4444', life: 120 }; App.slow = 40; Sfx.play('ko'); break;
    case 'time': App.banner = { t: 'MASA TAMAT!', c: '#F1F5F9', life: 120 }; Sfx.play('bell'); break;
    case 'over': break;
  }
}

// ======================= Lukisan =======================
const cv = $('cv'), ctx = cv.getContext('2d');
let bgCanvas = null, VW = 1, VH = 1, scale = 1, floorY = 400, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  scale = cv.width / WORLD_W; VW = WORLD_W; VH = cv.height / scale; floorY = VH - Math.max(70, VH * 0.17);
  buildBackground();
  if (App.screen === 'select') refreshSelect();
}
window.addEventListener('resize', resize);

function buildBackground() {
  bgCanvas = document.createElement('canvas'); bgCanvas.width = cv.width; bgCanvas.height = cv.height;
  const g = bgCanvas.getContext('2d'); g.scale(scale, scale);
  const sky = g.createLinearGradient(0, 0, 0, floorY);
  sky.addColorStop(0, '#0E0A2A'); sky.addColorStop(0.55, '#3B1D5C'); sky.addColorStop(1, '#7A2E5A');
  g.fillStyle = sky; g.fillRect(0, 0, VW, floorY);
  // bintang
  g.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { const x = (i * 137.5) % VW, y = (i * 61.3) % (floorY * 0.5); g.globalAlpha = 0.3 + (i % 5) / 8; g.fillRect(x, y, 2, 2); } g.globalAlpha = 1;
  // bulan
  const mg = g.createRadialGradient(760, 110, 10, 760, 110, 120); mg.addColorStop(0, 'rgba(255,244,214,0.55)'); mg.addColorStop(1, 'rgba(255,244,214,0)');
  g.fillStyle = mg; g.beginPath(); g.arc(760, 110, 120, 0, 7); g.fill(); g.fillStyle = '#FFF1CC'; g.beginPath(); g.arc(760, 110, 42, 0, 7); g.fill();
  // bukit
  g.fillStyle = '#2A1846'; g.beginPath(); g.moveTo(0, floorY - 100);
  g.quadraticCurveTo(120, floorY - 180, 240, floorY - 120); g.quadraticCurveTo(380, floorY - 70, 520, floorY - 130); g.quadraticCurveTo(700, floorY - 190, 860, floorY - 110); g.quadraticCurveTo(940, floorY - 80, 1000, floorY - 120);
  g.lineTo(1000, floorY); g.lineTo(0, floorY); g.fill();
  // rumah kampung & pagoda & kuil (siluet)
  g.fillStyle = '#160C2E';
  const house = (x, w, h) => { g.beginPath(); g.moveTo(x - 8, floorY - h); g.lineTo(x + w / 2, floorY - h - w * 0.45); g.lineTo(x + w + 8, floorY - h); g.fill(); g.fillRect(x, floorY - h, w, h); };
  house(30, 110, 50); house(170, 70, 36); house(820, 120, 54);
  // pagoda
  for (let i = 0; i < 4; i++) { const w = 90 - i * 18, y = floorY - 40 - i * 34; g.beginPath(); g.moveTo(640 - w / 2 - 14, y); g.lineTo(640, y - 22); g.lineTo(640 + w / 2 + 14, y); g.fill(); g.fillRect(640 - w / 2 + 8, y, w - 16, 34); }
  // gopuram (kuil)
  for (let i = 0; i < 4; i++) { const w = 80 - i * 16; g.fillRect(450 - w / 2, floorY - 40 - i * 26, w, 28); } g.fillRect(445, floorY - 158, 10, 12);
  // tingkap bercahaya
  g.fillStyle = '#FBBF24';
  [[55, 30], [95, 30], [190, 20], [850, 32], [890, 32], [630, 60]].forEach(([x, h]) => g.fillRect(x, floorY - h, 10, 12));
  // tanglung
  g.strokeStyle = '#1C1035'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 150); g.quadraticCurveTo(500, 200, 1000, 150); g.stroke();
  [[120, '#EF4444'], [300, '#FBBF24'], [500, '#EF4444'], [700, '#FBBF24'], [880, '#EF4444']].forEach(([x, c]) => {
    const y = 150 + 50 * (1 - Math.pow((x - 500) / 500, 2)) * 0.98;
    g.fillStyle = c; g.beginPath(); g.ellipse(x, y + 12, 9, 12, 0, 0, 7); g.fill();
  });
  // lantai
  const fl = g.createLinearGradient(0, floorY, 0, VH); fl.addColorStop(0, '#4A3270'); fl.addColorStop(1, '#1B1236');
  g.fillStyle = fl; g.fillRect(0, floorY, VW, VH - floorY);
  g.strokeStyle = 'rgba(120,96,170,0.6)'; g.lineWidth = 1.5;
  for (let i = 0; i <= 10; i++) { const x = i * 100; g.beginPath(); g.moveTo(x, floorY); g.lineTo(500 + (x - 500) * 1.6, VH); g.stroke(); }
  [0, 0.3, 0.65].forEach(k => { const y = floorY + (VH - floorY) * k; g.beginPath(); g.moveTo(0, y); g.lineTo(VW, y); g.stroke(); });
}

function poseFor(f, t) {
  switch (f.st) {
    case 'walk': return Math.floor(t * 8) % 2 ? POSES.walkA : POSES.walkB;
    case 'punch': return f.stT >= 4 && f.stT <= 12 ? POSES.punch : POSES.idle;
    case 'kick': return f.stT >= 6 && f.stT <= 18 ? POSES.kick : POSES.idle;
    case 'block': return POSES.block;
    case 'jump': return POSES.jump;
    case 'hit': case 'ko': return POSES.hit;
    case 'ult': return f.stT >= 10 ? POSES.ult : POSES.block;
    case 'dodge': return POSES.dodge;
    case 'win': return POSES.win;
    default: return POSES.idle;
  }
}

function drawFighter(f, i, t) {
  const h = HERO_BY_ID[f.hero];
  const target = poseFor(f, t);
  const pose = App.poses[i] = lerpPose(App.poses[i], target, (f.st === 'punch' || f.st === 'kick') ? 0.6 : 0.35);
  const sx = f.x, sy = floorY - f.y;
  // aura bila kuasa penuh / ult
  if (f.pw >= 100 || f.st === 'ult') {
    const r = 120 + Math.sin(t * 8) * 10;
    const g = ctx.createRadialGradient(sx, sy - 120, 10, sx, sy - 120, r);
    g.addColorStop(0, h.color + '88'); g.addColorStop(1, h.color + '00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy - 120, r, 0, 7); ctx.fill();
  }
  const drawAt = (x, alpha) => {
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.translate(x, sy);
    if (f.st === 'ko') { const k = Math.min(1, f.stT / 20); ctx.rotate(-f.face * 1.35 * k); }
    ctx.scale(f.face * HERO_SCALE, HERO_SCALE); ctx.translate(-60, -190);
    drawHero(ctx, h, pose, t);
    ctx.restore();
  };
  if (f.st === 'dodge') { drawAt(sx - f.vx * 4, 0.2); drawAt(sx - f.vx * 2, 0.35); }
  drawAt(sx, f.inv > 0 && f.st !== 'dodge' ? 0.6 : 1);
  // perisai
  if (f.st === 'block') {
    ctx.save(); ctx.strokeStyle = h.color; ctx.lineWidth = 6; ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.arc(sx + f.face * 20, sy - 120, 95, f.face > 0 ? -1.1 : Math.PI - 1.1 + 2.2 - 2.2, f.face > 0 ? 1.1 : Math.PI + 1.1); ctx.stroke();
    ctx.globalAlpha = 0.15; ctx.fillStyle = h.color; ctx.fill(); ctx.restore();
  }
  // penanda pemain
  if (App.role !== 'cpu' || i === 0) {
    if (i === App.mySide) {
      ctx.fillStyle = '#FACC15'; ctx.font = '700 22px Bungee, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('ANDA', sx, sy - 265 - Math.sin(t * 4) * 4);
      ctx.beginPath(); ctx.moveTo(sx - 9, sy - 256); ctx.lineTo(sx + 9, sy - 256); ctx.lineTo(sx, sy - 246); ctx.fill();
    }
  }
}

function drawProjectile(p, t) {
  const h = HERO_BY_ID[p.h], x = p.x, y = floorY - p.y, d = Math.sign(p.vx);
  ctx.save();
  const glow = ctx.createRadialGradient(x, y, 4, x, y, 70); glow.addColorStop(0, h.color + 'cc'); glow.addColorStop(1, h.color + '00');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 70, 0, 7); ctx.fill();
  switch (h.element) {
    case 'Angin':
      ctx.strokeStyle = '#E0F2FE'; ctx.lineWidth = 5;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x, y - 10 + i * 6, 18 + i * 10, t * 12 + i, t * 12 + i + 3.6); ctx.stroke(); }
      break;
    case 'Petir': {
      ctx.strokeStyle = '#FEF08A'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x - d * 120, y);
      for (let i = 1; i <= 8; i++) ctx.lineTo(x - d * 120 + d * i * 17, y + (i % 2 ? -1 : 1) * (10 + Math.random() * 14));
      ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      break;
    }
    case 'Api':
      for (let i = 0; i < 7; i++) { ctx.fillStyle = ['#FDE047', '#FB923C', '#EF4444'][i % 3]; ctx.beginPath(); ctx.arc(x - d * i * 14, y + Math.sin(t * 20 + i) * 6, 28 - i * 3, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#FEF9C3'; ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.fill();
      break;
    case 'Bunga':
      for (let i = 0; i < 10; i++) {
        const a = t * 8 + i * 0.63, r = 14 + (i % 3) * 12;
        ctx.fillStyle = i % 2 ? '#F9A8D4' : '#FBCFE8';
        ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, 9, 5, a, 0, 7); ctx.fill();
      }
      break;
    case 'Bumi':
      for (let i = 0; i < 6; i++) {
        const px = x - d * i * 22, hh = 70 - i * 9;
        ctx.fillStyle = i % 2 ? '#78350F' : '#A3E635';
        ctx.beginPath(); ctx.moveTo(px - 14, floorY); ctx.lineTo(px, floorY - hh); ctx.lineTo(px + 14, floorY); ctx.fill();
      }
      break;
    case 'Air':
      ctx.fillStyle = '#60A5FA'; ctx.beginPath(); ctx.ellipse(x, y, 30, 52, 0, -Math.PI / 2, Math.PI / 2, d < 0); ctx.fill();
      ctx.fillStyle = '#DBEAFE'; ctx.beginPath(); ctx.ellipse(x + d * 6, y, 14, 40, 0, -Math.PI / 2, Math.PI / 2, d < 0); ctx.fill();
      break;
  }
  ctx.restore();
}

function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

function drawHud(sim, t) {
  const W = cv.width / dpr, s = Math.min(1, W / 844);
  ctx.save(); ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
  const vw = W / s, pad = 16, barW = (vw - 2 * pad - 90) / 2 - 56;
  for (let i = 0; i < 2; i++) {
    const f = sim.f[i], h = HERO_BY_ID[f.hero], left = i === 0;
    const px = left ? pad : vw - pad - 46;
    // potret
    ctx.fillStyle = h.color; ctx.beginPath(); ctx.arc(px + 23, 34, 23, 0, 7); ctx.fill();
    ctx.strokeStyle = '#E9C46A'; ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(px + 23, 34, 21, 0, 7); ctx.clip();
    ctx.translate(px + 23 - (left ? 0 : 0), 34); ctx.scale(left ? 0.55 : -0.55, 0.55); ctx.translate(-60, -48);
    drawHead(ctx, h, 60, 44); ctx.restore();
    const bx = left ? px + 54 : px - 8 - barW;
    // nama & bintang
    ctx.font = '400 14px Bungee, sans-serif'; ctx.textAlign = left ? 'left' : 'right'; ctx.fillStyle = '#000';
    ctx.fillText(h.name.toUpperCase(), left ? bx + 1 : bx + barW + 1, 22); ctx.fillStyle = h.color; ctx.fillText(h.name.toUpperCase(), left ? bx : bx + barW, 21);
    ctx.fillStyle = '#FACC15'; ctx.font = '700 14px sans-serif'; ctx.textAlign = left ? 'right' : 'left';
    let stars = ''; for (let k = 0; k < sim.w[i]; k++) stars += '★ ';
    ctx.fillText(stars.trim(), left ? bx + barW : bx, 21);
    // bar nyawa
    ctx.fillStyle = '#0B0D17'; roundRect(bx - 2, 28, barW + 4, 18, 4); ctx.fill();
    ctx.fillStyle = '#3A0F1E'; ctx.fillRect(bx, 30, barW, 14);
    const hpW = barW * f.hp / MAX_HP;
    App.ghost = App.ghost || [MAX_HP, MAX_HP];
    App.ghost[i] = Math.max(f.hp, App.ghost[i] - 6);
    const gW = barW * App.ghost[i] / MAX_HP;
    ctx.fillStyle = '#FEF3C7'; ctx.fillRect(left ? bx : bx + barW - gW, 30, gW, 14);
    const hg = ctx.createLinearGradient(0, 30, 0, 44);
    const low = f.hp < MAX_HP * 0.3;
    hg.addColorStop(0, low ? '#FDE047' : '#86EFAC'); hg.addColorStop(1, low ? '#CA8A04' : '#16A34A');
    ctx.fillStyle = hg; ctx.fillRect(left ? bx : bx + barW - hpW, 30, hpW, 14);
    // meter kuasa
    const pwW = barW * 0.6;
    const pX = left ? bx : bx + barW - pwW;
    ctx.fillStyle = '#0B0D17'; roundRect(pX, 50, pwW, 8, 4); ctx.fill();
    const pg = ctx.createLinearGradient(pX, 0, pX + pwW, 0); pg.addColorStop(0, '#38BDF8'); pg.addColorStop(1, '#A78BFA');
    ctx.fillStyle = f.pw >= 100 ? (Math.floor(t * 6) % 2 ? '#FDE047' : '#F97316') : pg;
    const fw = pwW * f.pw / 100; roundRect(left ? pX : pX + pwW - fw, 50, Math.max(fw, 0.1), 8, 4); ctx.fill();
    ctx.font = '800 10px sans-serif'; ctx.fillStyle = '#CBD5E1'; ctx.textAlign = left ? 'left' : 'right';
    ctx.fillText(f.pw >= 100 ? 'KUASA PENUH!' : 'KUASA', left ? pX + pwW + 6 : pX - 6, 58);
  }
  // pemasa
  const cx = vw / 2;
  ctx.fillStyle = '#0B0D17'; roundRect(cx - 32, 10, 64, 44, 10); ctx.fill(); ctx.strokeStyle = '#E9C46A'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = sim.tm < 600 ? '#F87171' : '#F1F5F9'; ctx.font = '400 26px Bungee, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(Math.max(0, Math.ceil(sim.tm / 60))), cx, 43);
  ctx.font = '800 10px sans-serif'; ctx.fillStyle = '#E2E8F0'; ctx.fillText('PUSINGAN ' + sim.rd, cx, 68);

  // combo
  if (App.combo && App.combo.life > 0) {
    App.combo.life--;
    const left = App.combo.side === 0;
    ctx.font = '400 26px Bungee, sans-serif'; ctx.textAlign = left ? 'left' : 'right';
    ctx.fillStyle = '#000'; ctx.fillText(App.combo.n + ' HIT COMBO!', left ? 22 : vw - 20, 142);
    ctx.fillStyle = '#FDE047'; ctx.fillText(App.combo.n + ' HIT COMBO!', left ? 20 : vw - 22, 140);
  }
  // sepanduk
  if (App.banner && App.banner.life > 0) {
    const b = App.banner; b.life--;
    const k = Math.min(1, (b.max = b.max || b.life + 1, (b.max - b.life) / 8));
    ctx.save(); ctx.translate(cx, (cv.height / dpr / s) * 0.36); ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
    ctx.font = `400 ${b.small ? 34 : 54}px Bungee, sans-serif`; ctx.textAlign = 'center';
    ctx.fillStyle = '#000'; ctx.fillText(b.t, 3, 4); ctx.fillStyle = b.c; ctx.fillText(b.t, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

function updateControlsUi(sim) {
  const f = sim.f[App.mySide];
  const setCd = (cls, v, max) => {
    const el = document.querySelector('.' + cls + ' .cd');
    if (v > 0) { el.classList.add('on'); el.textContent = Math.ceil(v / 60); const p = (v / max) * 100; el.style.background = `conic-gradient(rgba(0,0,0,0.65) 0 ${p}%, rgba(0,0,0,0.15) ${p}% 100%)`; }
    else el.classList.remove('on');
  };
  setCd('s-kick', f.cdK, 60); setCd('s-block', f.cdB, 240); setCd('s-dodge', f.cdD, 150);
  const ult = document.querySelector('.s-ult'), ucd = ult.querySelector('.cd');
  ult.classList.toggle('ready', f.pw >= 100);
  if (f.pw < 100) { ucd.classList.add('on'); ucd.textContent = Math.floor(f.pw) + '%'; ucd.style.fontSize = '14px'; ucd.style.background = `conic-gradient(rgba(0,0,0,0) 0 ${f.pw}%, rgba(0,0,0,0.6) ${f.pw}% 100%)`; }
  else ucd.classList.remove('on');
}

function render(sim, t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bgCanvas, 0, 0);
  const sh = App.shake > 0 ? (Math.random() - 0.5) * App.shake : 0;
  ctx.setTransform(scale, 0, 0, scale, sh * scale, (Math.random() - 0.5) * (App.shake > 0 ? App.shake : 0) * scale * 0.5);
  if (App.shake > 0) App.shake *= 0.85; if (App.shake < 0.5) App.shake = 0;
  // susun: yang kena serang dilukis dulu
  const order = [0, 1].sort((a, b) => (sim.f[a].st === 'hit' ? -1 : 0) - (sim.f[b].st === 'hit' ? -1 : 0));
  for (const i of order) drawFighter(sim.f[i], i, t);
  for (const p of sim.pr) drawProjectile(p, t);
  // zarah
  for (const p of App.fx) { p.x += p.vx; p.y += p.vy; p.vy -= 0.25; p.life--; ctx.globalAlpha = Math.max(0, p.life / 30); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, floorY - p.y, p.r, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1; App.fx = App.fx.filter(p => p.life > 0);
  ctx.textAlign = 'center'; ctx.font = '400 26px Bungee, sans-serif';
  for (const n of App.nums) { n.y += 1.2; n.life--; ctx.globalAlpha = Math.min(1, n.life / 20); ctx.fillStyle = '#000'; ctx.fillText(n.t, n.x + 2, floorY - n.y + 2); ctx.fillStyle = n.c; ctx.fillText(n.t, n.x, floorY - n.y); }
  ctx.globalAlpha = 1; App.nums = App.nums.filter(n => n.life > 0);
  if (App.flash > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(255,255,255,${App.flash / 20})`; ctx.fillRect(0, 0, cv.width, cv.height); App.flash--; }
  drawHud(sim, t);
}

function showResult(sim) {
  const meWon = sim.winner === App.mySide;
  const wh = sim.winner >= 0 ? HERO_BY_ID[sim.f[sim.winner].hero] : null;
  $('res-sub').textContent = sim.winner < 0 ? 'KEPUTUSAN' : (meWon ? 'ANDA MENANG!' : 'ANDA KALAH');
  $('res-title').textContent = wh ? wh.name.toUpperCase() : 'SERI';
  $('res-title').style.color = wh ? wh.color : '#F1F5F9';
  $('res-status').textContent = App.role === 'cpu' ? 'Tahap komputer: ' + CPU_LEVELS[App.level].name : '';
  showScreen('result');
  if (wh) { const c = $('res-cv'); requestAnimationFrame(() => { renderHeroThumb(c, wh); const g = c.getContext('2d'); }); }
  $('btn-again').disabled = false;
}

// ======================= Gelung utama =======================
let acc = 0, lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const t = now / 1000;
  let dt = now - lastT; lastT = now; if (dt > 250) dt = 250;
  const sim = App.sim;
  if (!sim || App.screen === 'menu' || App.screen === 'select' || App.screen === 'help' || App.screen === 'lobby') {
    // latar menu bergerak perlahan
    if (bgCanvas) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bgCanvas, 0, 0); }
    return;
  }
  if (App.role === 'guest') {
    // hantar input ke tuan rumah
    const i = App.localIn, arr = [Math.round(i.mx * 100) / 100, Math.round(i.my * 100) / 100, i.j, i.p, i.k, i.b, i.d, i.u];
    const key = arr.join(',');
    if (key !== App.lastSent || ++App.sendTick > 6) { Net.send({ t: 'in', i: arr }); App.lastSent = key; App.sendTick = 0; }
  } else if (!App.paused) {
    if (App.slow > 0) { App.slow--; dt *= 0.35; }
    acc += dt;
    let steps = 0;
    while (acc >= STEP_MS && steps < 5) {
      acc -= STEP_MS; steps++;
      const inputs = [App.localIn, App.role === 'cpu' ? cpuStep(App.cpu, sim, sim.f[1], sim.f[0]) : (App.remoteIn || EMPTY_IN)];
      stepSim(sim, inputs);
      const evs = sim.ev.splice(0);
      for (const e of evs) handleEvent(e);
      if (App.role === 'host' && (sim.frame % 2 === 0)) Net.send({ t: 'st', s: snapshot(sim) });
    }
    if (acc > STEP_MS * 5) acc = 0;
  }
  if (App.screen === 'fight') {
    render(sim, t);
    updateControlsUi(sim);
    if (sim.ph === 'over' && !App.overShown && sim.pt > 90) { App.overShown = true; showResult(sim); }
    if (App.role === 'guest' && sim.ph === 'over' && !App.overShown && sim.pt > 80) { App.overShown = true; showResult(sim); }
  } else if (App.screen === 'result') {
    render(sim, t);
  }
}

// butang Kembali Android
window.onAndroidBack = function () {
  if (App.screen === 'fight') { $('btn-pause').click(); return; }
  if (App.screen === 'select' || App.screen === 'help') { showScreen('menu'); return; }
  if (App.screen === 'lobby') { Net.close(); showScreen('select'); return; }
  if (App.screen === 'result') { Net.close(); goMenu(); return; }
};
if (document.fonts && document.fonts.load) document.fonts.load('20px Bungee').then(() => { if (App.screen === 'select') refreshSelect(); }).catch(() => {});

resize();
requestAnimationFrame(loop);
window.Game = { App, startFight, stepSim, newMatch };

/* Glyphkeep — original tower defense. All code, art and sound are generated procedurally. */
(() => {
  'use strict';

  // ---------- Platform adapter (CrazyGames SDK v3 only on crazygames domains) ----------
  const Platform = {
    sdk: null, ready: false, loaded: false, sdkMute: false, adMute: false,
    init() {
      if (!/crazygames/.test(location.hostname)) return;
      const s = document.createElement('script');
      s.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
      s.onload = async () => {
        try {
          await window.CrazyGames.SDK.init(); this.sdk = window.CrazyGames.SDK; this.ready = true;
          if (this.loaded) { try { this.sdk.game.loadingStop(); } catch (e) {} }
          try {
            const st = this.sdk.game.settings; this.sdkMute = !!(st && st.muteAudio); Sound.apply();
            this.sdk.game.addSettingsChangeListener((ns) => { this.sdkMute = !!(ns && ns.muteAudio); Sound.apply(); });
          } catch (e) {}
        } catch (e) {}
      };
      document.head.appendChild(s);
    },
    loadingStop() { this.loaded = true; try { this.ready && this.sdk.game.loadingStop(); } catch (e) {} },
    gameplayStart() { try { this.ready && this.sdk.game.gameplayStart(); } catch (e) {} },
    gameplayStop() { try { this.ready && this.sdk.game.gameplayStop(); } catch (e) {} },
    happytime() { try { this.ready && this.sdk.game.happytime(); } catch (e) {} },
    midgame(done) {
      if (!this.ready) { done(); return; }
      let finished = false;
      const fin = () => { if (finished) return; finished = true; this.adMute = false; Sound.apply(); done(); };
      const to = setTimeout(fin, 4000);
      try {
        this.sdk.ad.requestAd('midgame', {
          adStarted: () => { clearTimeout(to); this.adMute = true; Sound.apply(); },
          adFinished: fin, adError: () => { clearTimeout(to); fin(); }
        });
      } catch (e) { clearTimeout(to); fin(); }
    }
  };
  Platform.init();

  // ---------- Ads: every reward point in one config (shared module games/_shared/ads.js) ----------
  const Ads = window.Ads || { rewarded: () => Promise.resolve(false), interstitial: () => Promise.resolve(), canShow: () => false, cooldownLeft: () => 0, configure() {}, busy: false };
  Ads.configure({
    noAdsFirstSec: 120, interstitialGapSec: 200,
    placements: {
      gems_x2:      { on: true, dailyLimit: 20 },                    // double the gems after a map
      second_chance:{ on: true, dailyLimit: 15 },                    // +10 lives once per map after losing
      bonus_gold:   { on: true, cooldownSec: 180, dailyLimit: 10 },  // +100 gold before the first wave
      free_gems:    { on: true, cooldownSec: 300, dailyLimit: 12 },  // workshop: +25 gems
      daily_x2:     { on: true, dailyLimit: 1 },                     // double the daily gift
      try_tower:    { on: true, cooldownSec: 300, dailyLimit: 10 },  // take a locked tower into one level
      free_card:    { on: true, cooldownSec: 900, dailyLimit: 6 },   // free tower card level
      between_levels: { on: true }                                   // interstitial only on NEXT / TRY AGAIN
    }
  });
  Ads.onPause = () => { Platform.adMute = true; Sound.apply(); };
  Ads.onResume = () => { Platform.adMute = false; Sound.apply(); };
  Ads.onMessage = (m) => note(m);

  const store = {
    get(k, d) { try { const v = localStorage.getItem('glyphguard_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('glyphguard_' + k, JSON.stringify(v)); } catch (e) {} }
  };

  // ---------- Sound ----------
  const Sound = {
    ctx: null, master: null, muted: store.get('muted', false), last: {}, noiseBuf: null,
    ensure() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); this.apply();
      const len = this.ctx.sampleRate * 0.4, b = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      this.noiseBuf = b;
    },
    apply() { if (this.master) this.master.gain.value = (this.muted || Platform.sdkMute || Platform.adMute) ? 0 : 0.4; },
    toggle() { this.muted = !this.muted; store.set('muted', this.muted); this.apply(); },
    cycle() { // all on -> music off -> all off -> all on
      if (!this.muted && this.musicOn) { this.musicOn = false; note('Music off'); }
      else if (!this.muted) { this.toggle(); note('Sound off'); }
      else { this.toggle(); this.musicOn = true; note('Sound + music on'); }
      store.set('music', this.musicOn);
    },
    musicOn: store.get('music', true), mNext: 0, mStep: 0,
    note(f, t0, d, type, v) { const o = this.ctx.createOscillator(), gn = this.ctx.createGain(); o.type = type; o.frequency.value = f; gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(v, t0 + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d); o.connect(gn); gn.connect(this.master); o.start(t0); o.stop(t0 + d + 0.02); },
    music(mode) { // gentle adventure loop (minor-pentatonic), a bit faster in battle
      if (!this.ctx || !this.musicOn || !mode || this.ctx.state !== 'running') { this.mNext = 0; return; }
      const now = this.ctx.currentTime, spb = mode === 'play' ? 0.19 : 0.26;
      if (this.mNext < now) this.mNext = now + 0.05;
      const P = [220, 262, 294, 330, 392, 440, 523, 587], ROOT = [110, 87, 98, 82];
      const MEL = [4, -1, 3, 4, 5, -1, 4, 2, 3, -1, 2, 0, 1, -1, -1, -1, 4, -1, 5, 6, 7, -1, 6, 5, 4, -1, 3, 2, 3, -1, -1, -1];
      while (this.mNext < now + 0.25) {
        const st = this.mStep % 32, bar = Math.floor(this.mStep / 8) % 4, m = MEL[st];
        if (m >= 0) this.note(P[m], this.mNext, spb * 1.5, 'triangle', 0.04);
        if (st % 4 === 0) this.note(ROOT[bar], this.mNext, spb * 3.5, 'sine', 0.08);
        if (mode === 'play' && st % 4 === 2) this.note(ROOT[bar] * 2, this.mNext, spb * 0.6, 'square', 0.015);
        this.mNext += spb; this.mStep++;
      }
    },
    gate(k, ms) { const n = performance.now(); if (this.last[k] && n - this.last[k] < ms) return false; this.last[k] = n; return true; },
    tone(f, d, type = 'sine', v = 0.2, slide = 0, delay = 0) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + d + 0.03);
    },
    noise(d, v, freq, delay = 0) {
      if (!this.ctx || !this.noiseBuf) return;
      const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      s.buffer = this.noiseBuf; f.type = 'lowpass'; f.frequency.value = freq;
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + d + 0.02);
    },
    bolt() { if (this.gate('bolt', 60)) this.tone(1100 + Math.random() * 200, 0.06, 'square', 0.04, -500); },
    cannon() { if (this.gate('cannon', 90)) { this.noise(0.25, 0.22, 700); this.tone(110, 0.2, 'sine', 0.15, -50); } },
    frost() { if (this.gate('frost', 120)) { this.tone(1600, 0.25, 'sine', 0.05, -700); this.tone(2400, 0.2, 'sine', 0.03, -900, 0.03); } },
    beam() { if (this.gate('beam', 250)) this.tone(300, 0.2, 'sawtooth', 0.025, 80); },
    kill() { if (this.gate('kill', 45)) this.tone(500 + Math.random() * 300, 0.08, 'triangle', 0.08, 250); },
    build() { this.tone(392, 0.08, 'triangle', 0.14); this.tone(587, 0.12, 'triangle', 0.12, 0, 0.07); this.noise(0.1, 0.1, 1500); },
    upgrade() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.12, 0, i * 0.06)); },
    sell() { this.tone(784, 0.08, 'square', 0.05); this.tone(523, 0.1, 'square', 0.05, 0, 0.06); },
    leak() { this.tone(200, 0.3, 'sawtooth', 0.12, -120); },
    wave() { this.tone(330, 0.25, 'triangle', 0.12); this.tone(440, 0.3, 'triangle', 0.12, 0, 0.15); },
    charge() { this.tone(220, 0.5, 'sawtooth', 0.1, 900); this.noise(0.4, 0.08, 3000, 0.1); },
    click() { this.tone(660, 0.05, 'sine', 0.08); },
    deny() { this.tone(160, 0.12, 'sawtooth', 0.07); },
    win() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.14, 0, i * 0.1)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.12, 0, i * 0.13)); }
  };

  // ---------- Canvas ----------
  const cv = document.getElementById('c'), ctx = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1, U = 1, L = null;
  const N = 11; // grid size
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    U = Math.min(W, H) / 100;
    const top = Math.max(44, U * 9);
    const portrait = H > W * 1.05;
    if (portrait) {
      const panelH = Math.max(150, H * 0.24);
      const B = Math.min(W - 8, H - top - panelH - 8);
      L = { portrait, top, B, T: B / N, bx: (W - B) / 2, by: top + 4, px: 0, py: top + 4 + B + 4, pw: W, ph: H - (top + B + 8) };
    } else {
      const panelW = Math.max(190, Math.min(300, W * 0.26));
      const B = Math.min(W - panelW - 16, H - top - 8);
      const bx = Math.max(8, (W - panelW - B) / 2);
      L = { portrait, top, B, T: B / N, bx, by: top + 4, px: bx + B + 8, py: top + 4, pw: W - (bx + B + 8) - 8, ph: B };
    }
  }
  window.addEventListener('resize', resize); resize();

  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---------- Data ----------
  const MAPS = [
    { name: 'Mossy Meadow', gold: 140, pts: [[-1, 2], [8, 2], [8, 5], [2, 5], [2, 8], [11, 8]], hp: 1.0 },
    { name: 'Red Canyon', gold: 160, pts: [[5, -1], [5, 2], [1, 2], [1, 5], [9, 5], [9, 8], [3, 8], [3, 11]], hp: 1.45 },
    { name: 'Spiral Ruins', gold: 200, pts: [[-1, 1], [9, 1], [9, 9], [1, 9], [1, 3], [7, 3], [7, 7], [3, 7], [3, 5], [5, 5]], hp: 1.8 },
    { name: 'Frozen Pass', gold: 240, pts: [[-1, 9], [2, 9], [2, 1], [5, 1], [5, 9], [8, 9], [8, 1], [11, 1]], hp: 2.2 }
  ];
  // ---------- 101 levels in 6 worlds ----------
  const WORLDS = [
    { name: 'Mossy Meadow', from: 1, to: 15 }, { name: 'Red Canyon', from: 16, to: 30 }, { name: 'Spiral Ruins', from: 31, to: 48 },
    { name: 'Frozen Pass', from: 49, to: 66 }, { name: 'Shadow Marsh', from: 67, to: 84 }, { name: 'Sky Citadel', from: 85, to: 101 }
  ];
  const LV_MAX = 101;
  const worldOf = (L) => Math.max(0, WORLDS.findIndex(w => L >= w.from && L <= w.to));
  function seedRnd(seed) { let x = (seed * 2654435761) % 2147483647; if (x <= 0) x += 2147483646; return () => (x = x * 16807 % 2147483647) / 2147483647; }
  function genPath(L) {
    const r = seedRnd(L * 7919 + 13), minLen = 24 + Math.min(10, Math.floor(L / 10));
    let best = null;
    for (let tries = 0; tries < 60; tries++) {
      const pts = []; let y = 1 + Math.floor(r() * 9), x = 0, len = 0; pts.push([-1, y]);
      while (true) {
        const nx = x === 0 ? 1 + Math.floor(r() * 3) : x + 2 + Math.floor(r() * 3);
        if (nx >= 10) { pts.push([11, y]); len += 11 - x; break; }
        pts.push([nx, y]); len += nx - x;
        let ny; do { ny = 1 + Math.floor(r() * 9); } while (Math.abs(ny - y) < 3);
        pts.push([nx, ny]); len += Math.abs(ny - y); y = ny; x = nx;
      }
      if (!best || len > best.len) best = { pts, len };
      if (len >= minLen) break;
    }
    let pts = best.pts;
    const v = Math.floor(r() * 4); // 0: left→right, 1: right→left, 2: top→bottom, 3: bottom→top
    if (v === 1) pts = pts.map(([a, b]) => [10 - a, b]);
    if (v === 2) pts = pts.map(([a, b]) => [b, a]);
    if (v === 3) pts = pts.map(([a, b]) => [b, 10 - a]);
    return pts;
  }
  function levelDef(L) {
    const wi = worldOf(L), w = WORLDS[wi];
    const pts = L === w.from && MAPS[wi] ? MAPS[wi].pts : genPath(L);
    return {
      L, wi, name: w.name + ' ' + (L - w.from + 1), pts,
      WV: L === LV_MAX ? 20 : Math.min(15, 8 + Math.floor((L - 1) / 8)),
      F: Math.min(20, 10 + (L - 1) * 0.18),
      hp: 0.85 * Math.pow(1.012, L - 1),
      gold: 140 + Math.round(L * 1.5),
      boss: L % 10 === 0 || L === LV_MAX
    };
  }
  // kind: shot (projectile) / pulse (hits all around) / beam (continuous, ramps up) / gold (income each wave)
  const TT = {
    bolt:   { name: 'Bolt Spire',    kind: 'shot',  cost: 50,  col: '#ffd25a', dark: '#9a6a12', range: 2.4, rate: 0.42, dmg: 9,  unlock: 1,  desc: 'Fast single shots' },
    cannon: { name: 'Rune Cannon',   kind: 'shot',  cost: 80,  col: '#ff7b54', dark: '#8f3216', range: 2.2, rate: 1.5,  dmg: 26, splash: 0.9, unlock: 1, desc: 'Splash damage' },
    frost:  { name: 'Frost Glyph',   kind: 'pulse', cost: 70,  col: '#7be0ff', dark: '#1d6c88', range: 1.8, rate: 1.3,  dmg: 4,  slow: 0.45, unlock: 1, desc: 'Slows everything near' },
    beam:   { name: 'Prism Beam',    kind: 'beam',  cost: 120, col: '#c98bff', dark: '#5b2a8f', range: 2.6, rate: 0,    dmg: 22, unlock: 1, desc: 'Melts armor, ramps up' },
    thorn:  { name: 'Thorn Totem',   kind: 'pulse', cost: 55,  col: '#8fd45a', dark: '#3a6a1a', range: 1.5, rate: 0.9,  dmg: 12, unlock: 6,  shape: 'totem', desc: 'Spikes hit all around' },
    twin:   { name: 'Twin Bolt',     kind: 'shot',  cost: 70,  col: '#ffe98a', dark: '#9a7a12', range: 2.3, rate: 0.5,  dmg: 9,  multi: 2, unlock: 9, shape: 'twin', desc: 'Shoots 2 monsters at once' },
    coil:   { name: 'Storm Coil',    kind: 'shot',  cost: 90, col: '#8ad0ff', dark: '#1a5a9a', range: 2.3, rate: 0.9,  dmg: 18, chain: 3, unlock: 13, shape: 'coil', desc: 'Lightning jumps 3 times' },
    well:   { name: 'Gold Well',     kind: 'gold',  cost: 100, col: '#ffd25a', dark: '#8a6a10', range: 0,   rate: 0,    dmg: 0,  income: 18, unlock: 16, shape: 'well', desc: '+gold after every wave' },
    venom:  { name: 'Venom Rune',    kind: 'shot',  cost: 70,  col: '#9ae05a', dark: '#3a7a1a', range: 2.3, rate: 0.9,  dmg: 5,  poison: 10, unlock: 20, shape: 'orb', desc: 'Poison ignores armor' },
    mortar: { name: 'Mortar',        kind: 'shot',  cost: 110, col: '#c8a07a', dark: '#6a4a2a', range: 3.6, rate: 2.2,  dmg: 50, splash: 1.2, unlock: 24, shape: 'mortar', desc: 'Long range, big splash' },
    gust:   { name: 'Gust Fan',      kind: 'pulse', cost: 95,  col: '#d8f0ff', dark: '#5a8aaa', range: 1.6, rate: 2.0,  dmg: 3,  push: 0.7, unlock: 28, shape: 'fan', desc: 'Blows monsters back' },
    sniper: { name: 'Sniper Eye',    kind: 'shot',  cost: 130, col: '#ff8a8a', dark: '#8a2a2a', range: 4.6, rate: 2.0,  dmg: 80, pierce: true, unlock: 32, shape: 'eye', desc: 'Huge range, ignores armor' },
    ice:    { name: 'Ice Spire',     kind: 'shot',  cost: 85, col: '#bff0ff', dark: '#3a8aaa', range: 2.2, rate: 0.8,  dmg: 12, slowHit: 0.5, splash: 0.6, unlock: 36, shape: 'spire', desc: 'Icy splash slows' },
    sun:    { name: 'Sun Mirror',    kind: 'beam',  cost: 160, col: '#ffb84a', dark: '#9a5a10', range: 2.6, rate: 0,    dmg: 30, bossX: 2, unlock: 40, shape: 'mirror', desc: 'Beam, x2 against bosses' },
    meteor: { name: 'Meteor Rune',   kind: 'shot',  cost: 160, col: '#ff6a3a', dark: '#8a2a10', range: 3.0, rate: 3.0,  dmg: 120, splash: 1.5, unlock: 45, shape: 'meteor', desc: 'Slow, giant splash' },
    bubble: { name: 'Bubble Trap',   kind: 'pulse', cost: 120, col: '#9ad8ff', dark: '#2a6a9a', range: 1.7, rate: 3.0,  dmg: 4,  stun: 0.9, unlock: 50, shape: 'bubble', desc: 'Traps monsters in bubbles' },
    prism:  { name: 'Crystal Prism', kind: 'shot',  cost: 140, col: '#e0a8ff', dark: '#6a2a9a', range: 2.6, rate: 0.7,  dmg: 20, multi: 3, unlock: 55, shape: 'prism', desc: 'Shoots 3 monsters at once' },
    ember:  { name: 'Ember Brazier', kind: 'pulse', cost: 140, col: '#ff8a3a', dark: '#8a3a10', range: 1.7, rate: 1.0,  dmg: 6,  poison: 9, unlock: 60, shape: 'brazier', desc: 'Burns everything near' },
    drum:   { name: 'Thunder Drum',  kind: 'pulse', cost: 170, col: '#c8b0ff', dark: '#4a3a8a', range: 2.0, rate: 2.5,  dmg: 70, unlock: 66, shape: 'drum', desc: 'Big boom all around' },
    lance:  { name: 'Star Lance',    kind: 'beam',  cost: 220, col: '#fff3a0', dark: '#9a8a20', range: 2.8, rate: 0,    dmg: 40, rampMax: 4, unlock: 72, shape: 'star', desc: 'Beam ramps up to x4' },
    moon:   { name: 'Moon Bow',      kind: 'shot',  cost: 180, col: '#d0d8ff', dark: '#4a5a9a', range: 3.2, rate: 0.8,  dmg: 34, multi: 3, pierce: true, unlock: 80, shape: 'bow', desc: '3 arrows, ignore armor' },
    dragon: { name: 'Dragon Glyph',  kind: 'shot',  cost: 240, col: '#ff4a6a', dark: '#8a1030', range: 2.8, rate: 1.4,  dmg: 70, splash: 1.0, poison: 20, unlock: 90, shape: 'dragon', desc: 'Fire splash that burns' }
  };
  const ALLT = Object.keys(TT);
  const TKEYS = ['bolt', 'cannon', 'frost', 'beam'];
  const CARD_MAX = 8, cardLv = (k) => (prog.cards && prog.cards[k]) || 1, cardMul = (k) => 1 + 0.1 * (cardLv(k) - 1), cardCost = (k) => Math.round(15 * Math.pow(1.5, cardLv(k) - 1) / 5) * 5;
  const tUnlocked = (k) => TT[k].unlock <= prog.unl;
  const slotsFor = () => 4 + (prog.unl >= 10) + (prog.unl >= 25) + (prog.unl >= 45) + (prog.unl >= 70);
  const trange = (t) => TT[t.type].range * (1 + (t.lv - 1) * 0.12) * (1 + 0.03 * (cardLv(t.type) - 1));
  const upCost = (t) => Math.round(TT[t.type].cost * (t.lv === 1 ? 0.9 : 1.6));
  const lvMul = (lv) => [0, 1, 1.7, 2.8][lv];
  const ET = {
    walker: { hp: 34, spd: 1.05, armor: 0, gold: 4, col: '#8bd450', r: 0.24 },
    runner: { hp: 20, spd: 1.9, armor: 0, gold: 3, col: '#ffe066', r: 0.19 },
    brute: { hp: 120, spd: 0.7, armor: 5, gold: 10, col: '#b0a3c6', r: 0.33 },
    swarm: { hp: 11, spd: 1.35, armor: 0, gold: 1, col: '#ff8fb3', r: 0.15 },
    ghost: { hp: 46, spd: 1.2, armor: 0, gold: 6, col: '#c3f5ff', r: 0.23, slowImmune: true },
    boss: { hp: 900, spd: 0.55, armor: 8, gold: 80, col: '#ff4d6d', r: 0.45 },
    shield:   { hp: 60,  spd: 0.95, armor: 2, gold: 6,  col: '#9ab0d8', r: 0.25, shield: 0.6, name: 'Shield Knight', tip: 'A bubble shield blocks the first hits' },
    splitter: { hp: 50,  spd: 1.0,  armor: 0, gold: 5,  col: '#ff9a5a', r: 0.25, split: 2, name: 'Splitter', tip: 'Pops into 2 tiny imps' },
    imp:      { hp: 14,  spd: 1.6,  armor: 0, gold: 1,  col: '#ffc89a', r: 0.15 },
    flyer:    { hp: 40,  spd: 1.3,  armor: 0, gold: 5,  col: '#c8a0ff', r: 0.22, fly: true, name: 'Flutter', tip: 'Flies: no slow, no push, no traps' },
    healer:   { hp: 70,  spd: 0.9,  armor: 1, gold: 8,  col: '#7ae0a0', r: 0.24, heal: true, name: 'Medic Blob', tip: 'Heals friends nearby: hit it first!' },
    sprinter: { hp: 45,  spd: 1.2,  armor: 0, gold: 5,  col: '#ffe04a', r: 0.2, dash: true, name: 'Zoomer', tip: 'Dashes forward when hit' },
    tank:     { hp: 320, spd: 0.5,  armor: 9, gold: 18, col: '#8a8a9a', r: 0.36, name: 'Iron Turtle', tip: 'Very thick armor: use beams, poison, sniper' },
    phantom:  { hp: 60,  spd: 1.1,  armor: 0, gold: 7,  col: '#e8e8ff', r: 0.23, blink: true, slowImmune: true, name: 'Phantom', tip: 'Turns invisible for a moment' }
  };
  function extraGroups(wi, eff, n) {
    const g = [], add = (type, count, gap) => g.push({ type, count: Math.max(1, Math.round(count)), gap });
    if (wi >= 1 && eff >= 3 && n % 2 === 1) add('shield', 1 + eff / 5, 1.1);
    if (wi >= 1 && eff >= 5 && n % 3 === 2) add('splitter', 1 + eff / 6, 1.2);
    if (wi >= 2 && eff >= 4 && n % 2 === 0) add('flyer', 2 + eff / 5, 0.8);
    if (wi >= 2 && eff >= 6 && n % 3 === 0) add('healer', 1 + eff / 10, 2.0);
    if (wi >= 3 && eff >= 4 && n % 2 === 1) add('sprinter', 2 + eff / 5, 0.7);
    if (wi >= 4 && eff >= 5 && n % 3 === 1) add('tank', 1 + eff / 10, 3.0);
    if (wi >= 5 && eff >= 4 && n % 2 === 0) add('phantom', 2 + eff / 5, 0.9);
    return g;
  }
  const BOSSES = [
    { name: 'King Blob', tip: 'The big boss! Overcharge your towers' },
    { name: 'Canyon Golem', tip: 'Stomps and makes nearby towers wait' },
    { name: 'Ruin Lich', tip: 'Calls little helpers every few seconds' },
    { name: 'Frost Wyrm', tip: 'Cannot be slowed and heals itself' },
    { name: 'Marsh Hydra', tip: 'Splits into two smaller hydras' },
    { name: 'Sky Titan', tip: 'Gets a shining shield again and again' }
  ];
  function waveDef(n) { // n: 1..20
    const g = [];
    const add = (type, count, gap) => g.push({ type, count, gap });
    if (n === 10 || n === 20) { add('boss', n === 20 ? 2 : 1, 4); add('walker', 6 + n, 0.6); return g; }
    add('walker', 5 + Math.floor(n * 1.2), 0.85);
    if (n >= 2) add('runner', 2 + Math.floor(n * 0.9), 0.55);
    if (n >= 4 && n % 2 === 0) add('swarm', 8 + n, 0.22);
    if (n >= 5) add('brute', 1 + Math.floor((n - 3) / 3), 2.2);
    if (n >= 7 && n % 3 === 1) add('ghost', 3 + Math.floor(n / 3), 0.9);
    return g;
  }

  // ---------- Progress ----------
  const prog = Object.assign({ stars: [], best: [], gems: 0, ws: {}, daily: { day: '', claimed: false, doubled: false } }, store.get('prog', {}));
  const saveProg = () => store.set('prog', prog);
  if (!prog.lv) { // migrate from the 4-map version: a cleared map unlocks the next world
    prog.lv = []; prog.unl = 1;
    (prog.stars || []).forEach((st, i) => { if (st > 0 && WORLDS[i + 1]) prog.unl = Math.max(prog.unl, WORLDS[i + 1].from); });
    saveProg();
  }
  let viewW = worldOf(prog.unl);
  if (!prog.cards) prog.cards = {};
  // ---------- Workshop: permanent upgrades bought with gems ----------
  const WS = [
    { id: 'gold',   name: 'Treasure Chest', d: 'Start gold {v}', v: (l) => '+' + 15 * l, max: 10, base: 30 },
    { id: 'dmg',    name: 'Sharp Runes',    d: 'Tower damage {v}', v: (l) => '+' + 6 * l + '%', max: 10, base: 40 },
    { id: 'walls',  name: 'Thick Walls',    d: 'Crystal lives {v}', v: (l) => String(20 + 2 * l), max: 5, base: 50 },
    { id: 'cheap',  name: 'Bargain Stones', d: 'Tower price {v}', v: (l) => '-' + 3 * l + '%', max: 5, base: 60 },
    { id: 'charge', name: 'Long Charge',    d: 'Overcharge time {v}', v: (l) => (4 + 0.5 * l) + ' s', max: 5, base: 45 },
    { id: 'bounty', name: 'Monster Bounty', d: 'Monster gold {v}', v: (l) => '+' + 8 * l + '%', max: 5, base: 55 }
  ];
  const wsLv = (id) => prog.ws[id] || 0;
  const wsCost = (w) => Math.round(w.base * Math.pow(1.55, wsLv(w.id)) / 5) * 5;
  const towerCost = (type) => Math.round(TT[type].cost * (1 - 0.03 * wsLv('cheap')));
  const todayStr = () => new Date().toISOString().slice(0, 10);
  if (prog.daily.day !== todayStr()) prog.daily = { day: todayStr(), claimed: false, doubled: false };
  const DAILY_GEMS = 30;
  let msg = null; function note(text) { msg = { text, t: 2.4 }; }

  // ---------- State ----------
  let mode = 'menu', G = null, buttons = [], tPrev = performance.now(), toast = null, sel = null, losses = 0;
  const enemies = [], shots = [], parts = [], floats = [];

  function buildPath(m) {
    const pts = m.pts.map(p => ({ x: (p[0] + 0.5), y: (p[1] + 0.5) }));
    const tiles = new Set();
    for (let i = 0; i < m.pts.length - 1; i++) {
      let [x, y] = m.pts[i]; const [x2, y2] = m.pts[i + 1];
      const dx = Math.sign(x2 - x), dy = Math.sign(y2 - y);
      while (true) { if (x >= 0 && x < N && y >= 0 && y < N) tiles.add(x + ',' + y); if (x === x2 && y === y2) break; x += dx; y += dy; }
    }
    const seg = []; let tot = 0;
    for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); seg.push({ a: pts[i], b: pts[i + 1], l, s: tot }); tot += l; }
    return { pts, tiles, seg, len: tot };
  }
  function posAt(path, d) {
    d = clamp(d, 0, path.len);
    for (const s of path.seg) if (d <= s.s + s.l) { const k = (d - s.s) / s.l; return [s.a.x + (s.b.x - s.a.x) * k, s.a.y + (s.b.y - s.a.y) * k]; }
    const e = path.pts[path.pts.length - 1]; return [e.x, e.y];
  }

  let pendingL = 1, trialT = null, towSel = 'bolt';
  function curTeam() {
    const un = ALLT.filter(tUnlocked);
    if (un.length <= 4) return TKEYS.slice();
    let tm = (prog.team || []).filter(k => tUnlocked(k)).slice(0, slotsFor());
    if (!tm.length) tm = bestTeam();
    if (trialT && !tm.includes(trialT)) tm = tm.concat([trialT]);
    return tm;
  }
  function bestTeam() {
    const n = slotsFor(), tm = [], pickF = (list) => { const k = list.find(q => tUnlocked(q) && !tm.includes(q)); if (k && tm.length < n) tm.push(k); };
    pickF(['bolt']); pickF(['bubble', 'ice', 'frost']); pickF(['dragon', 'meteor', 'mortar', 'cannon']); pickF(['moon', 'prism', 'coil', 'twin']);
    pickF(['lance', 'sun', 'beam']); if (n >= 6) pickF(['well']); pickF(['ember', 'venom']); pickF(['sniper']); pickF(['drum', 'thorn']);
    for (const k of ALLT.slice().sort((a, b2) => TT[b2].unlock - TT[a].unlock)) { if (tm.length >= n) break; if (tUnlocked(k) && !tm.includes(k) && TT[k].kind !== 'gold') tm.push(k); }
    return tm;
  }
  function goLevel(L) { pendingL = L; trialT = null; if (ALLT.filter(tUnlocked).length > 4) { if (!prog.team || !prog.team.length) prog.team = bestTeam(); setMode('team'); } else startMap(L); }
  function startMap(i) {
    Sound.ensure();
    const m = levelDef(i);
    enemies.length = 0; shots.length = 0; parts.length = 0; floats.length = 0;
    G = { mi: i, m, path: buildPath(m), gold: m.gold + 15 * wsLv('gold'), lives: 20 + 2 * wsLv('walls'), maxLives: 20 + 2 * wsLv('walls'), revived: false, bonusGold: false, gemsDoubled: false, wave: 0, spawning: [], spawnT: 0, waveActive: false, towers: [], speed: 1, t: 0, deco: [], hintT: i === 1 && !prog.lv[1] ? 1 : 0, kills: 0, wi: m.wi, eff: 0, team: curTeam() };
    // decoration
    for (let k = 0; k < 26; k++) { const x = Math.floor(Math.random() * N), y = Math.floor(Math.random() * N); if (!G.path.tiles.has(x + ',' + y)) G.deco.push({ x: x + rnd(0.2, 0.8), y: y + rnd(0.2, 0.8), k: Math.floor(Math.random() * 3), s: rnd(0.6, 1) }); }
    sel = null;
    setMode('play');
  }
  function setMode(m) {
    const was = mode === 'play'; mode = m;
    if (m === 'play' && !was) Platform.gameplayStart();
    if (m !== 'play' && was) Platform.gameplayStop();
  }

  function nextWave() {
    if (!G || G.wave >= G.m.WV || G.waveActive && G.spawning.length) return;
    if (G.waveActive) { const bonus = 5 + G.wave; G.gold += bonus; floatText('+' + bonus + ' early', L.bx + L.B / 2, L.by + L.B * 0.1, '#ffd25a'); }
    G.wave++; G.waveActive = true;
    const M = G.m, lastBoss = M.boss && G.wave === M.WV;
    let eff = Math.max(1, Math.round(G.wave * M.F / M.WV)); if (eff % 10 === 0 && !lastBoss) eff--;
    G.eff = lastBoss ? Math.round(M.F) : eff;
    let def = waveDef(eff).concat(extraGroups(M.wi, eff, G.wave));
    if (lastBoss) { def = []; def.push({ type: 'boss', count: M.L === LV_MAX ? 3 : M.L >= 60 ? 2 : 1, gap: 5 }); def.push({ type: 'walker', count: 8 + Math.floor(M.L / 6), gap: 0.6 }); if (M.L >= 30) def.push({ type: 'runner', count: 6, gap: 0.5 }); }
    def.forEach(gr => { for (let i = 0; i < gr.count; i++) G.spawning.push({ type: gr.type, t: gr.gap }); });
    G.spawnT = 0.3;
    Sound.wave();
    const bw_ = def.some(g => g.type === 'boss');
    toast = { text: bw_ ? (G.wave === M.WV ? 'FINAL BOSS!' : 'BOSS WAVE ' + G.wave) : G.wave === M.WV ? 'FINAL WAVE' : 'WAVE ' + G.wave, t: 1.6, col: bw_ ? '#ff4d6d' : '#fff' };
    G.hintT = 0;
  }

  function spawn(type) {
    const d = ET[type], ew = G.eff || G.wave, sc = (1 + (ew - 1) * 0.2 + Math.pow(ew / 10, 2) * 0.6) * G.m.hp;
    const e = { type, d, dist: -0.3 - Math.random() * 0.2, hp: d.hp * sc, max: d.hp * sc, slow: 0, slowT: 0, x: 0, y: 0, off: rnd(-0.12, 0.12), flash: 0, wob: rnd(0, TAU), dead: false, sh: d.shield ? d.hp * sc * d.shield : 0, bk: type === 'boss' ? G.wi : -1, bt: 3, vis: 1 };
    if (type === 'boss' && G.wi === 3) e.d = Object.assign({}, d, { slowImmune: true });
    enemies.push(e);
    const key = type === 'boss' ? 'boss' + G.wi : type;
    if (!prog.seen) prog.seen = {};
    if (!prog.seen[key] && (type === 'boss' ? true : d.name)) { prog.seen[key] = 1; saveProg(); const B = type === 'boss' ? BOSSES[G.wi] : d; G.tipT = 4; G.tip = (type === 'boss' ? '☠ ' : 'New: ') + B.name + ' — ' + B.tip; }
    return e;
  }

  // ---------- Simulation ----------
  function update(dt) {
    G.t += dt;
    // spawning
    if (G.spawning.length) {
      G.spawnT -= dt;
      if (G.spawnT <= 0) { const s = G.spawning.shift(); spawn(s.type); G.spawnT = s.t; }
    }
    // enemies
    for (const e of enemies) {
      e.slowT -= dt; if (e.slowT <= 0) e.slow = 0;
      e.flash -= dt; e.wob += dt * 8;
      if (e.poisonT > 0) { e.poisonT -= dt; hit(e, e.poison * dt, true, null); if (e.dead) continue; }
      if (e.d.fly) { e.slow = 0; e.stun = 0; }
      if (e.d.blink) { e.bt -= dt; if (e.bt <= 0) { e.vis = e.vis ? 0 : 1; e.bt = e.vis ? 3 : 1; } }
      if (e.d.heal) { e.bt -= dt; if (e.bt <= 0) { e.bt = 2; for (const o of enemies) if (!o.dead && o !== e && (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < 2.2) { o.hp = Math.min(o.max, o.hp + o.max * 0.12); } ring(e.x, e.y, 1.4, '#7ae0a0'); } }
      if (e.dashT > 0) e.dashT -= dt;
      if (e.bk >= 1) bossTrick(e, dt);
      if (e.stun > 0) e.stun -= dt; else
      e.dist += e.d.spd * (1 - e.slow) * (e.dashT > 0 ? 2.2 : 1) * dt;
      const p = posAt(G.path, e.dist); e.x = p[0] + e.off; e.y = p[1] + e.off;
      if (e.dist >= G.path.len) {
        e.dead = true; e.leaked = true;
        G.lives -= e.type === 'boss' ? 5 : 1; Sound.leak();
        burst(e.x, e.y, '#ff4d6d', 14, 3, 0.5);
        if (G.lives <= 0) { G.lives = 0; endMap(false); return; }
      }
    }
    // towers
    for (const t of G.towers) {
      const d = TT[t.type], m = lvMul(t.lv) * cardMul(t.type), over = t.over > 0 ? 3 : 1;
      t.cd -= dt * over; t.over -= dt; t.ocd -= dt; t.anim = Math.max(0, t.anim - dt * 4);
      if (d.kind === 'gold') continue;
      const range = trange(t), cx = t.x + 0.5, cy = t.y + 0.5;
      const inR = (e) => { const dx = e.x - cx, dy = e.y - cy; return dx * dx + dy * dy <= range * range; };
      let target = null, best = -1;
      for (const e of enemies) { if (e.dead || e.dist < 0 || (e.d.blink && !e.vis)) continue; if (inR(e) && e.dist > best) { best = e.dist; target = e; } }
      if (d.kind === 'beam') {
        if (target && target === t.tgt) t.ramp = Math.min(d.rampMax || 3, t.ramp + dt * 1.2); else { t.ramp = 1; t.tgt = target; }
        if (target) { hit(target, d.dmg * m * t.ramp * dt * over * (d.bossX && target.type === 'boss' ? d.bossX : 1), true, t); Sound.beam(); }
        continue;
      }
      if (d.kind === 'pulse') {
        if (t.cd <= 0) {
          let any = false;
          for (const e of enemies) {
            if (e.dead || e.dist < 0 || !inR(e)) continue; any = true;
            if (d.slow && !e.d.slowImmune) { e.slow = Math.max(e.slow, d.slow + (t.lv - 1) * 0.08); e.slowT = 1.6; }
            if (d.push && !e.d.fly) e.dist = Math.max(0, e.dist - d.push * (e.type === 'boss' ? 0.3 : 1) * (1 + (t.lv - 1) * 0.2));
            if (d.stun && e.type !== 'boss') e.stun = d.stun * (1 + (t.lv - 1) * 0.15);
            if (d.poison) { e.poison = Math.max(e.poison || 0, d.poison * m); e.poisonT = 3; }
            hit(e, d.dmg * m, false, t);
          }
          if (any) { t.cd = d.rate; t.anim = 1; t.pulse = 1; t.type === 'frost' || t.type === 'bubble' ? Sound.frost() : Sound.cannon(); }
        }
        if (t.pulse) t.pulse = Math.max(0, t.pulse - dt * 2.5);
        continue;
      }
      if (target) t.ang = Math.atan2(target.y - cy, target.x - cx);
      if (target && t.cd <= 0) {
        t.cd = d.rate; t.anim = 1;
        let tg = [target];
        if (d.multi) { tg = enemies.filter(e => !e.dead && e.dist >= 0 && !(e.d.blink && !e.vis) && inR(e)).sort((a, b) => b.dist - a.dist).slice(0, d.multi); }
        for (const e of tg) shots.push({ type: t.type, x: cx + Math.cos(t.ang) * 0.3, y: cy + Math.sin(t.ang) * 0.3, tgt: e, tx: e.x, ty: e.y, sp: d.splash > 1 ? 4.5 : t.type === 'cannon' ? 5.5 : 9, dmg: d.dmg * m, splash: d.splash ? d.splash * (1 + (t.lv - 1) * 0.15) : 0, src: t, d });
        d.splash ? Sound.cannon() : Sound.bolt();
      }
    }
    // shots
    for (const s of shots) {
      if (s.tgt && !s.tgt.dead) { s.tx = s.tgt.x; s.ty = s.tgt.y; }
      const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy), st = s.sp * dt;
      if (d <= st) {
        s.done = true;
        const D = s.d || TT[s.type], fx = (e) => { if (D.slowHit && !e.d.slowImmune) { e.slow = Math.max(e.slow, D.slowHit); e.slowT = 1.4; } if (D.poison) { e.poison = Math.max(e.poison || 0, D.poison * lvMul(s.src.lv) * cardMul(s.type)); e.poisonT = 3; } };
        if (s.splash) {
          for (const e of enemies) { if (e.dead) continue; const q = (e.x - s.tx) ** 2 + (e.y - s.ty) ** 2; if (q <= s.splash * s.splash) { fx(e); hit(e, s.dmg * (q < 0.1 ? 1 : 0.7), !!D.pierce, s.src); } }
          burst(s.tx, s.ty, D.col === '#ff7b54' ? '#ffb347' : D.col, 12, 2.5, 0.4); ring(s.tx, s.ty, s.splash, D.col === '#ff7b54' ? '#ffb347' : D.col);
        } else if (s.tgt && !s.tgt.dead) {
          fx(s.tgt); hit(s.tgt, s.dmg, !!D.pierce, s.src); burst(s.tx, s.ty, D.kind === 'shot' && s.type !== 'bolt' ? D.col : '#fff3b0', 4, 1.6, 0.25);
          if (D.chain) { let cur = s.tgt, dmg = s.dmg; const done = new Set([cur]);
            for (let k = 0; k < D.chain; k++) { let nx = null, nd = 2.25; for (const e of enemies) { if (e.dead || done.has(e)) continue; const q = (e.x - cur.x) ** 2 + (e.y - cur.y) ** 2; if (q < nd) { nd = q; nx = e; } } if (!nx) break;
              dmg *= 0.8; done.add(nx); parts.push({ line: true, x: cur.x, y: cur.y, x2: nx.x, y2: nx.y, col: '#bfe8ff', life: 0.18, max: 0.18 }); hit(nx, dmg, false, s.src); cur = nx; } }
        }
      } else { s.x += dx / d * st; s.y += dy / d * st; }
    }
    // cleanup
    for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);
    for (let i = shots.length - 1; i >= 0; i--) if (shots[i].done) shots.splice(i, 1);
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; } if (p.ring || p.line) continue; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.9; p.vy *= 0.9; }
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t -= dt; f.y -= dt * 30; if (f.t <= 0) floats.splice(i, 1); }
    // wave end
    if (G.waveActive && !G.spawning.length && !enemies.length) {
      G.waveActive = false;
      let bonus = 18 + G.wave * 3;
      for (const t of G.towers) if (TT[t.type].kind === 'gold') { const g2 = Math.round(TT[t.type].income * lvMul(t.lv) * cardMul(t.type)); bonus += g2; t.anim = 1; const p = toScreen(t.x + 0.5, t.y); floatText('+' + g2, p[0], p[1], '#ffd25a'); }
      G.gold += bonus;
      floatText('Wave clear +' + bonus, L.bx + L.B / 2, L.by + L.B * 0.45, '#ffd25a');
      if (G.wave >= G.m.WV) endMap(true);
    }
  }

  function bossTrick(e, dt) {
    e.bt -= dt; if (e.bt > 0) return;
    if (e.bk === 1) { e.bt = 6; for (const t of G.towers) if ((t.x + 0.5 - e.x) ** 2 + (t.y + 0.5 - e.y) ** 2 < 4) t.cd = Math.max(t.cd, 1.2); ring(e.x, e.y, 2, '#c8a07a'); Sound.cannon(); }
    else if (e.bk === 2) { e.bt = 6; for (let k = 0; k < 3; k++) { const m = spawn('walker'); m.dist = Math.max(0, e.dist - 0.3 - k * 0.3); m.hp = m.max = m.max * 0.6; } ring(e.x, e.y, 1, '#c8a0ff'); }
    else if (e.bk === 3) { e.bt = 1; e.hp = Math.min(e.max, e.hp + e.max * 0.008); }
    else if (e.bk === 5) { e.bt = 8; e.sh = e.max * 0.15; ring(e.x, e.y, 0.8, '#fff3a0'); }
    else e.bt = 99;
  }
  function hit(e, dmg, pierce, src) {
    if (e.dead) return;
    if (e.d.blink && !e.vis && src) return;
    if (e.sh > 0) { const ab = Math.min(e.sh, dmg); e.sh -= ab; dmg -= ab; e.flash = 0.05; if (dmg <= 0) return; }
    if (e.d.dash && src && !(e.dashT > 0) && !e.dashCd) { e.dashT = 0.5; e.dashCd = true; }
    dmg *= 1 + 0.06 * wsLv('dmg');
    const a = pierce ? 0 : e.d.armor;
    const real = Math.max(dmg * 0.25, dmg - a * (dmg > 1 ? 1 : dmg));
    e.hp -= real; e.flash = 0.08;
    if (e.hp <= 0) {
      e.dead = true; G.kills++;
      const gold = Math.round(e.d.gold * (1 + 0.08 * wsLv('bounty'))); G.gold += gold;
      burst(e.x, e.y, e.d.col, e.type === 'boss' ? 40 : 9, e.type === 'boss' ? 4 : 2.2, 0.45);
      if (e.type === 'boss') { Sound.win(); Platform.happytime(); if (e.bk === 4 && !e.child) for (let k = 0; k < 2; k++) { const c = spawn('boss'); c.child = true; c.bk = -1; c.dist = Math.max(0, e.dist - 0.2 - k * 0.4); c.max = c.hp = e.max * 0.3; } }
      if (e.d.split) for (let k = 0; k < e.d.split; k++) { const c = spawn('imp'); c.dist = Math.max(0, e.dist - k * 0.25); c.max = c.hp = Math.max(c.hp, e.max * 0.3); }
      Sound.kill();
      const p = toScreen(e.x, e.y); floatText('+' + gold, p[0], p[1], '#ffd25a', 0.7);
    }
  }

  function burst(x, y, col, n, sp, life) { for (let i = 0; i < n && parts.length < 500; i++) { const a = rnd(0, TAU), s = rnd(sp * 0.3, sp); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(life * 0.5, life), max: life, col, sz: rnd(0.04, 0.09) }); } }
  function ring(x, y, r, col) { parts.push({ ring: true, x, y, r, col, life: 0.3, max: 0.3 }); }
  function floatText(text, x, y, col, t = 1.2) { floats.push({ text, x, y, col, t, max: t }); }
  const toScreen = (x, y) => [L.bx + x * L.T, L.by + y * L.T];

  function endMap(won) {
    const i = G.mi;
    if (won) {
      const stars = G.revived ? 1 : G.lives >= G.maxLives - 2 ? 3 : G.lives >= G.maxLives / 2 ? 2 : 1;
      prog.lv[i] = Math.max(prog.lv[i] || 0, stars); prog.unl = Math.max(prog.unl, Math.min(LV_MAX, i + 1)); viewW = worldOf(Math.min(LV_MAX, i + 1));
      G.stars = stars; Sound.win(); Platform.happytime();
    } else { Sound.lose(); losses++; }
    G.gems = won ? 10 + i + 5 * G.stars : 2 * Math.max(0, G.wave - 1);
    prog.gems += G.gems;
    saveProg();
    G.won = won; sel = null; trialT = null;
    setMode('end');
  }

  // ---------- Building ----------
  function towerAt(x, y) { return G.towers.find(t => t.x === x && t.y === y); }
  function canBuild(x, y) { return x >= 0 && y >= 0 && x < N && y < N && !G.path.tiles.has(x + ',' + y) && !towerAt(x, y); }
  function build(type) {
    if (!sel || sel.kind !== 'tile') return;
    const d = TT[type], cost = towerCost(type);
    if (G.gold < cost) { Sound.deny(); return; }
    G.gold -= cost;
    const t = { type, x: sel.x, y: sel.y, lv: 1, cd: 0, ang: -Math.PI / 2, anim: 0, over: 0, ocd: 0, ramp: 1, tgt: null, spent: cost, pulse: 0 };
    G.towers.push(t); Sound.build(); burst(t.x + 0.5, t.y + 0.5, d.col, 12, 2, 0.4);
    sel = { kind: 'tower', t };
  }
  function upgrade() {
    const t = sel && sel.t; if (!t || t.lv >= 3) return;
    const c = upCost(t); if (G.gold < c) { Sound.deny(); return; }
    G.gold -= c; t.spent += c; t.lv++; Sound.upgrade(); burst(t.x + 0.5, t.y + 0.5, '#fff', 14, 2.2, 0.5);
  }
  function sell() {
    const t = sel && sel.t; if (!t) return;
    const v = Math.round(t.spent * 0.7); G.gold += v; G.towers.splice(G.towers.indexOf(t), 1); sel = null; Sound.sell();
  }
  function overcharge() {
    const t = sel && sel.t; if (!t || t.ocd > 0) return;
    t.over = 4 + 0.5 * wsLv('charge'); t.ocd = 22; Sound.charge(); ring(t.x + 0.5, t.y + 0.5, 1, '#fff');
  }

  // ---------- Input ----------
  function hitButton(x, y) { for (let i = buttons.length - 1; i >= 0; i--) { const b = buttons[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b; } return null; }
  cv.addEventListener('pointerdown', (e) => {
    Sound.ensure();
    const x = e.clientX, y = e.clientY, b = hitButton(x, y);
    if (b) { if (b.off) Sound.deny(); else { Sound.click(); b.fn(); } return; }
    if (mode !== 'play') return;
    const gx = Math.floor((x - L.bx) / L.T), gy = Math.floor((y - L.by) / L.T);
    if (gx < 0 || gy < 0 || gx >= N || gy >= N) { sel = null; return; }
    const t = towerAt(gx, gy);
    if (t) { sel = { kind: 'tower', t }; return; }
    if (canBuild(gx, gy)) { sel = (sel && sel.kind === 'tile' && sel.x === gx && sel.y === gy) ? null : { kind: 'tile', x: gx, y: gy }; }
    else sel = null;
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    Sound.ensure();
    if (e.code === 'KeyM') Sound.toggle();
    if (mode === 'play') {
      if (e.code === 'Space' || e.code === 'Enter') { nextWave(); e.preventDefault(); }
      if (e.code === 'KeyF') G.speed = G.speed === 1 ? 2 : 1;
      if (e.code === 'KeyP' || e.code === 'Escape') setMode('pause');
      if (/Digit[1-8]/.test(e.code) && sel && sel.kind === 'tile' && G.team[+e.code.slice(5) - 1]) build(G.team[+e.code.slice(5) - 1]);
      if (e.code === 'KeyU') upgrade();
      if (e.code === 'KeyO') overcharge();
    } else if (mode === 'pause' && (e.code === 'KeyP' || e.code === 'Escape')) setMode('play');
  });
  window.addEventListener('blur', () => { if (mode === 'play') setMode('pause'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') setMode('pause'); });

  // ---------- Drawing ----------
  const FONT = 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
  const font = (px, w = 800) => { ctx.font = `${w} ${Math.round(px)}px ${FONT}`; };
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function button(label, x, y, w, h, fn, o = {}) {
    buttons.push({ x, y, w, h, fn, off: !!o.off });
    rr(x, y + h * 0.08, w, h, h * 0.28); ctx.fillStyle = o.off ? '#2a3a31' : (o.dark || '#9a6a12'); ctx.fill();
    rr(x, y, w, h, h * 0.28); ctx.fillStyle = o.off ? '#3a4d42' : (o.col || '#ffd25a'); ctx.fill();
    ctx.fillStyle = o.off ? '#7d9487' : (o.tc || '#2a1a05'); let fz = h * (o.fs || 0.42); font(fz); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    while (ctx.measureText(label).width > w * 0.88 && fz > 8) { fz *= 0.92; font(fz); }
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  }
  function iconBtn(kind, x, y, s, fn, active) {
    buttons.push({ x, y, w: s, h: s, fn });
    rr(x, y, s, s, s * 0.28); ctx.fillStyle = active ? 'rgba(255,210,90,0.35)' : 'rgba(255,255,255,0.12)'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.08; ctx.lineCap = 'round';
    const cx = x + s / 2, cy = y + s / 2;
    if (kind === 'pause') { ctx.fillRect(cx - s * 0.17, cy - s * 0.2, s * 0.11, s * 0.4); ctx.fillRect(cx + s * 0.06, cy - s * 0.2, s * 0.11, s * 0.4); }
    else if (kind === 'fast') { for (const o of [-0.16, 0.06]) { ctx.beginPath(); ctx.moveTo(cx + s * o - s * 0.06, cy - s * 0.17); ctx.lineTo(cx + s * o + s * 0.14, cy); ctx.lineTo(cx + s * o - s * 0.06, cy + s * 0.17); ctx.closePath(); ctx.fill(); } }
    else {
      ctx.beginPath(); ctx.moveTo(cx - s * 0.24, cy - s * 0.08); ctx.lineTo(cx - s * 0.12, cy - s * 0.08); ctx.lineTo(cx + s * 0.02, cy - s * 0.2); ctx.lineTo(cx + s * 0.02, cy + s * 0.2); ctx.lineTo(cx - s * 0.12, cy + s * 0.08); ctx.lineTo(cx - s * 0.24, cy + s * 0.08); ctx.closePath(); ctx.fill();
      if (Sound.muted) { ctx.beginPath(); ctx.moveTo(cx + s * 0.1, cy - s * 0.1); ctx.lineTo(cx + s * 0.26, cy + s * 0.1); ctx.moveTo(cx + s * 0.26, cy - s * 0.1); ctx.lineTo(cx + s * 0.1, cy + s * 0.1); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(cx + s * 0.04, cy, s * 0.16, -0.8, 0.8); ctx.stroke(); }
    }
  }
  // purple rewarded-ad button (hidden while on cooldown / limit reached)
  function adBtn(label, x, y, w, h, placement, reward, o = {}) {
    if (!Ads.canShow(placement)) { const cd = Ads.cooldownLeft(placement); if (cd > 0 && o.showCd) { rr(x, y, w, h, h * 0.28); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill(); font(h * 0.36, 800); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('▶ ' + Math.floor(cd / 60) + ':' + String(cd % 60).padStart(2, '0'), x + w / 2, y + h / 2); } return false; }
    button(label, x, y, w, h, () => { Ads.rewarded(placement).then(ok => { if (ok) reward(); }); }, { col: '#b48cff', dark: '#4a2a9a', tc: '#fff', fs: o.fs || 0.4 });
    return true;
  }
  function gemIcon(x, y, r) { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.85, y - r * 0.2); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.85, y - r * 0.2); ctx.closePath(); ctx.fillStyle = '#7be0ff'; ctx.fill(); ctx.strokeStyle = '#1d6c88'; ctx.lineWidth = Math.max(1.5, r * 0.15); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.moveTo(x - r * 0.3, y - r * 0.5); ctx.lineTo(x, y - r * 0.75); ctx.lineTo(x + r * 0.1, y - r * 0.2); ctx.closePath(); ctx.fill(); }
  function drawStar(x, y, r, on) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; i ? ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2) : ctx.moveTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
    ctx.closePath(); ctx.fillStyle = on ? '#ffd25a' : 'rgba(255,255,255,0.15)'; ctx.fill();
    if (on) { ctx.strokeStyle = '#9a6a12'; ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.stroke(); }
  }

  const THEMES = [
    { g1: '#3f7a46', g2: '#468650', p1: '#c9a46a', p2: '#b48d55', edge: '#2f5c35' },
    { g1: '#9a5a3a', g2: '#a66543', p1: '#e3c28d', p2: '#d4b07a', edge: '#6e3d25' },
    { g1: '#4f6b5a', g2: '#587565', p1: '#a9a493', p2: '#999482', edge: '#364b3f' },
    { g1: '#a9c4d6', g2: '#b6d0e0', p1: '#eef6fb', p2: '#dce9f2', edge: '#7d9cb2' },
    { g1: '#4a4168', g2: '#524874', p1: '#8f86a8', p2: '#7f7698', edge: '#30294a' },
    { g1: '#8fc4e8', g2: '#9dcfef', p1: '#fff3d0', p2: '#f2e2b8', edge: '#5e93b8' }
  ];

  function drawShape2(d, cx, top, s, ang, anim) {
    const now = performance.now() / 1000, sh = d.shape, hl = 'rgba(255,255,255,0.55)';
    const P = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(cx + x * s, top + y * s) : ctx.moveTo(cx + x * s, top + y * s)); ctx.closePath(); ctx.fill(); ctx.stroke(); };
    const C = (x, y, r) => { ctx.beginPath(); ctx.arc(cx + x * s, top + y * s, r * s, 0, TAU); ctx.fill(); ctx.stroke(); };
    if (sh === 'totem') { rr(cx - s * 0.13, top - s * 0.3, s * 0.26, s * 0.42, s * 0.06); ctx.fill(); ctx.stroke(); ctx.fillStyle = d.dark; for (const k of [-1, 1]) P([[k * 0.13, -0.2], [k * 0.3, -0.12 - anim * 0.06], [k * 0.13, -0.04]]); ctx.fillStyle = '#fff'; C(-0.05, -0.18, 0.035); C(0.05, -0.18, 0.035); }
    else if (sh === 'twin') { for (const k of [-1, 1]) { ctx.save(); ctx.translate(cx + k * s * 0.11, top); ctx.rotate(ang + Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, -s * 0.34); ctx.lineTo(s * 0.11, s * 0.08); ctx.lineTo(-s * 0.11, s * 0.08); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); } }
    else if (sh === 'coil') { ctx.lineWidth = s * 0.07; ctx.strokeStyle = d.dark; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(cx, top - k * s * 0.08, s * 0.16, s * 0.05, 0, 0, TAU); ctx.stroke(); } ctx.fillStyle = d.col; ctx.lineWidth = 1.5; C(0, -0.38, 0.09 + anim * 0.04); }
    else if (sh === 'well') { ctx.fillStyle = '#8a8f9a'; rr(cx - s * 0.24, top - s * 0.06, s * 0.48, s * 0.2, s * 0.05); ctx.fill(); ctx.stroke(); ctx.fillStyle = d.col; C(-0.08, -0.1, 0.08); C(0.08, -0.12, 0.08); C(0, -0.22 - anim * 0.08, 0.08); }
    else if (sh === 'orb' || sh === 'bubble') { ctx.globalAlpha = sh === 'bubble' ? 0.8 : 1; C(0, -0.14, 0.2); ctx.globalAlpha = 1; ctx.fillStyle = hl; ctx.beginPath(); ctx.arc(cx - s * 0.07, top - s * 0.21, s * 0.05, 0, TAU); ctx.fill(); if (sh === 'orb') { ctx.fillStyle = d.dark; C(0, -0.14, 0.06); } }
    else if (sh === 'mortar') { ctx.save(); ctx.translate(cx, top); ctx.rotate(ang); rr(-s * 0.06, -s * 0.12, s * 0.36 - anim * s * 0.06, s * 0.24, s * 0.06); ctx.fill(); ctx.stroke(); ctx.restore(); ctx.fillStyle = d.dark; C(0, 0, 0.14); }
    else if (sh === 'fan') { ctx.save(); ctx.translate(cx, top - s * 0.1); ctx.rotate(now * 6); for (let k = 0; k < 3; k++) { ctx.rotate(TAU / 3); ctx.beginPath(); ctx.ellipse(0, -s * 0.14, s * 0.07, s * 0.15, 0, 0, TAU); ctx.fill(); ctx.stroke(); } ctx.restore(); ctx.fillStyle = d.dark; C(0, -0.1, 0.05); }
    else if (sh === 'eye') { ctx.beginPath(); ctx.ellipse(cx, top - s * 0.12, s * 0.26, s * 0.15, 0, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); ctx.fillStyle = d.col; C(Math.cos(ang) * 0.08, -0.12 + Math.sin(ang) * 0.05, 0.09); ctx.fillStyle = '#2a1010'; ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * s * 0.1, top - s * 0.12 + Math.sin(ang) * s * 0.06, s * 0.04, 0, TAU); ctx.fill(); }
    else if (sh === 'spire' || sh === 'prism') { P([[0, -0.44], [0.14, -0.05], [0, 0.08], [-0.14, -0.05]]); if (sh === 'prism') { ctx.fillStyle = d.dark; P([[-0.24, -0.2], [-0.16, -0.05], [-0.26, 0]]); P([[0.24, -0.2], [0.16, -0.05], [0.26, 0]]); } ctx.fillStyle = hl; P([[0, -0.38], [0.05, -0.1], [-0.03, -0.1]]); }
    else if (sh === 'mirror') { ctx.save(); ctx.translate(cx, top - s * 0.1); ctx.rotate(ang); ctx.beginPath(); ctx.ellipse(0, 0, s * 0.1, s * 0.24, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore(); ctx.fillStyle = '#fff6c0'; C(0, -0.1, 0.05); }
    else if (sh === 'meteor' || sh === 'dragon') { C(0, -0.12, 0.2); ctx.fillStyle = d.dark; for (let k = 0; k < 5; k++) { const a = now * 2 + k * TAU / 5; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * s * 0.2, top - s * 0.12 + Math.sin(a) * s * 0.2, s * 0.045, 0, TAU); ctx.fill(); } if (sh === 'dragon') { ctx.fillStyle = '#ffd25a'; P([[-0.12, -0.28], [-0.2, -0.44], [-0.04, -0.3]]); P([[0.12, -0.28], [0.2, -0.44], [0.04, -0.3]]); ctx.fillStyle = '#2a0a10'; C(-0.07, -0.14, 0.03); C(0.07, -0.14, 0.03); } }
    else if (sh === 'brazier') { ctx.fillStyle = d.dark; P([[-0.22, -0.1], [0.22, -0.1], [0.14, 0.06], [-0.14, 0.06]]); ctx.fillStyle = d.col; const f = Math.sin(now * 12) * 0.03; P([[-0.15, -0.1], [-0.08, -0.32 - f], [0, -0.22], [0.06, -0.4 + f], [0.15, -0.1]]); ctx.fillStyle = '#ffe070'; P([[-0.06, -0.1], [0, -0.26 - f], [0.06, -0.1]]); }
    else if (sh === 'drum') { rr(cx - s * 0.24, top - s * 0.26, s * 0.48, s * 0.3, s * 0.08); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#f4ecff'; ctx.beginPath(); ctx.ellipse(cx, top - s * 0.26, s * 0.24, s * 0.08 * (1 + anim * 0.3), 0, 0, TAU); ctx.fill(); ctx.stroke(); }
    else if (sh === 'star') { ctx.save(); ctx.translate(cx, top - s * 0.14); ctx.rotate(now); ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? s * 0.1 : s * 0.25; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
    else if (sh === 'bow') { ctx.save(); ctx.translate(cx, top - s * 0.1); ctx.rotate(ang); ctx.lineWidth = s * 0.06; ctx.strokeStyle = d.dark; ctx.beginPath(); ctx.arc(-s * 0.05, 0, s * 0.24, -1.2, 1.2); ctx.stroke(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-s * 0.05 + Math.cos(1.2) * s * 0.24, -Math.sin(1.2) * s * 0.24); ctx.lineTo(-s * 0.05 - anim * s * 0.08, 0); ctx.lineTo(-s * 0.05 + Math.cos(1.2) * s * 0.24, Math.sin(1.2) * s * 0.24); ctx.stroke(); ctx.restore(); ctx.fillStyle = d.col; C(0, -0.1, 0.06); }
    else C(0, -0.12, 0.18);
  }
  function drawTowerShape(type, cx, cy, s, lv, ang, anim, over) {
    const d = TT[type];
    // base
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.3, s * 0.38, s * 0.14, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#6b6f7a'; rr(cx - s * 0.36, cy - s * 0.1, s * 0.72, s * 0.42, s * 0.1); ctx.fill();
    ctx.fillStyle = '#878c99'; rr(cx - s * 0.36, cy - s * 0.18, s * 0.72, s * 0.3, s * 0.1); ctx.fill();
    // level pips
    for (let i = 0; i < lv; i++) { ctx.fillStyle = '#ffd25a'; ctx.beginPath(); ctx.arc(cx - s * 0.16 + i * s * 0.16, cy + s * 0.2, s * 0.05, 0, TAU); ctx.fill(); }
    const top = cy - s * 0.12;
    if (over > 0) { ctx.globalAlpha = 0.35 + Math.sin(performance.now() / 60) * 0.15; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, top, s * 0.45, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.fillStyle = d.col; ctx.strokeStyle = d.dark; ctx.lineWidth = Math.max(1.5, s * 0.05);
    if (type === 'bolt') {
      ctx.save(); ctx.translate(cx, top); ctx.rotate(ang + Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(0, -s * (0.42 + anim * -0.08)); ctx.lineTo(s * 0.17, s * 0.1); ctx.lineTo(0, s * 0.02); ctx.lineTo(-s * 0.17, s * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    } else if (type === 'cannon') {
      ctx.beginPath(); ctx.arc(cx, top, s * 0.22, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.translate(cx, top); ctx.rotate(ang);
      ctx.fillStyle = d.dark; rr(s * 0.05 - anim * s * 0.08, -s * 0.09, s * 0.32, s * 0.18, s * 0.05); ctx.fill(); ctx.restore();
    } else if (type === 'frost') {
      ctx.save(); ctx.translate(cx, top); ctx.rotate(performance.now() / 900);
      ctx.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = i % 2 ? s * 0.12 : s * 0.28; i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    } else if (type === 'beam') {
      ctx.beginPath(); ctx.moveTo(cx, top - s * 0.34); ctx.lineTo(cx + s * 0.2, top); ctx.lineTo(cx, top + s * 0.14); ctx.lineTo(cx - s * 0.2, top); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.moveTo(cx, top - s * 0.28); ctx.lineTo(cx + s * 0.07, top - s * 0.05); ctx.lineTo(cx - s * 0.05, top - s * 0.05); ctx.fill();
    } else drawShape2(d, cx, top, s, ang, anim);
  }

  function drawEnemy(e, T) {
    const [sx, sy] = toScreen(e.x, e.y), r = e.d.r * T, b = Math.sin(e.wob) * r * 0.08;
    if (A3) { if (e.hp < e.max) { const w = Math.max(r * 2, T * 0.5), yy = sy - r * 2.1 - T * 0.12; ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(sx - w / 2, yy, w, Math.max(3, T * 0.07)); ctx.fillStyle = e.hp / e.max < 0.3 ? '#ff4d6d' : '#7cf06b'; ctx.fillRect(sx - w / 2, yy, w * Math.max(0, e.hp / e.max), Math.max(3, T * 0.07)); } return; }
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(sx, sy + r * 0.8, r * 0.9, r * 0.3, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = e.type === 'ghost' ? 0.75 : e.d.blink && !e.vis ? 0.18 : 1;
    if (e.d.fly) { const fl = Math.sin(e.wob * 2) * r * 0.5; ctx.fillStyle = 'rgba(255,255,255,0.75)'; for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx + k * r * 1.05, sy - r * 0.2 + b - fl * 0.3, r * 0.7, r * 0.35 + Math.abs(fl) * 0.3, k * 0.5, 0, TAU); ctx.fill(); } }
    ctx.fillStyle = e.flash > 0 ? '#fff' : e.poisonT > 0 ? '#b8f07a' : e.slow > 0 ? '#a8e6ff' : e.d.col;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1.2, r * 0.12);
    ctx.beginPath();
    if (e.type === 'brute' || e.type === 'boss' || e.type === 'tank') { rr(sx - r, sy - r + b, r * 2, r * 1.9, r * 0.45); }
    else if (e.type === 'runner') { ctx.ellipse(sx, sy + b, r * 1.15, r * 0.85, 0, 0, TAU); }
    else if (e.type === 'ghost') { ctx.arc(sx, sy + b - r * 0.2, r, Math.PI, 0); ctx.lineTo(sx + r, sy + r * 0.8 + b); for (let i = 0; i < 4; i++) ctx.lineTo(sx + r - (i + 0.5) * r / 2, sy + r * (i % 2 ? 0.8 : 0.5) + b); ctx.lineTo(sx - r, sy + r * 0.8 + b); ctx.closePath(); }
    else ctx.arc(sx, sy + b, r, 0, TAU);
    ctx.fill(); ctx.stroke();
    if (e.type === 'tank') { ctx.fillStyle = '#6a6a7a'; for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.arc(sx + k * r * 0.55, sy - r * 0.55 + b, r * 0.25, 0, TAU); ctx.fill(); } }
    if (e.d.heal) { ctx.fillStyle = '#fff'; ctx.fillRect(sx - r * 0.12, sy + r * 0.15 + b, r * 0.24, r * 0.6); ctx.fillRect(sx - r * 0.3, sy + r * 0.33 + b, r * 0.6, r * 0.24); }
    if (e.d.split) { ctx.strokeStyle = 'rgba(120,40,0,0.5)'; ctx.lineWidth = Math.max(1, r * 0.1); ctx.beginPath(); ctx.moveTo(sx, sy - r + b); ctx.lineTo(sx, sy + r + b); ctx.stroke(); }
    if (e.dashT > 0) { ctx.strokeStyle = 'rgba(255,240,120,0.8)'; ctx.lineWidth = 2; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(sx - r * 1.3 - k * 4, sy - r * 0.4 + k * r * 0.4); ctx.lineTo(sx - r * 2.2 - k * 4, sy - r * 0.4 + k * r * 0.4); ctx.stroke(); } }
    if (e.type === 'boss' && e.bk >= 1) { ctx.fillStyle = ['#ff4d6d', '#c8a07a', '#9a7aff', '#bff0ff', '#6ad08a', '#fff3a0'][e.bk]; ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.arc(sx, sy + b, r * 0.55, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    if (e.type === 'boss') { ctx.fillStyle = '#ffd25a'; ctx.beginPath(); ctx.moveTo(sx - r * 0.7, sy - r + b); ctx.lineTo(sx - r * 0.5, sy - r * 1.5 + b); ctx.lineTo(sx - r * 0.2, sy - r * 1.05 + b); ctx.lineTo(sx, sy - r * 1.6 + b); ctx.lineTo(sx + r * 0.2, sy - r * 1.05 + b); ctx.lineTo(sx + r * 0.5, sy - r * 1.5 + b); ctx.lineTo(sx + r * 0.7, sy - r + b); ctx.closePath(); ctx.fill(); }
    ctx.globalAlpha = 1;
    // eyes
    ctx.fillStyle = '#fff'; const es = Math.max(1.5, r * 0.26);
    ctx.beginPath(); ctx.arc(sx - r * 0.32, sy - r * 0.15 + b, es, 0, TAU); ctx.arc(sx + r * 0.32, sy - r * 0.15 + b, es, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1c1c28'; ctx.beginPath(); ctx.arc(sx - r * 0.28, sy - r * 0.12 + b, es * 0.5, 0, TAU); ctx.arc(sx + r * 0.36, sy - r * 0.12 + b, es * 0.5, 0, TAU); ctx.fill();
    if (e.sh > 0) { ctx.strokeStyle = 'rgba(150,210,255,0.9)'; ctx.lineWidth = Math.max(2, r * 0.15); ctx.beginPath(); ctx.arc(sx, sy + b, r * 1.35, 0, TAU); ctx.stroke(); ctx.fillStyle = 'rgba(150,210,255,0.18)'; ctx.fill(); }
    if (e.hp < e.max) {
      const w = Math.max(r * 2, T * 0.5);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(sx - w / 2, sy - r - T * 0.16, w, Math.max(3, T * 0.07));
      ctx.fillStyle = e.hp / e.max < 0.3 ? '#ff4d6d' : '#7cf06b'; ctx.fillRect(sx - w / 2, sy - r - T * 0.16, w * Math.max(0, e.hp / e.max), Math.max(3, T * 0.07));
    }
  }

  function drawBoard() {
    const { bx, by, B, T } = L, th = THEMES[G.wi % THEMES.length];
    if (!A3) { ctx.fillStyle = th.edge; rr(bx - 4, by - 4, B + 8, B + 8, 10); ctx.fill(); }
    ctx.save(); rr(bx, by, B, B, 8); ctx.clip();
    if (!A3) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const path = G.path.tiles.has(x + ',' + y);
      ctx.fillStyle = path ? ((x + y) % 2 ? th.p1 : th.p2) : ((x + y) % 2 ? th.g1 : th.g2);
      ctx.fillRect(bx + x * T, by + y * T, T + 0.5, T + 0.5);
    }
    // path border shading
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = T * 0.08; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); G.path.pts.forEach((p, i) => { const [sx, sy] = toScreen(p.x, p.y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    ctx.stroke();
    ctx.setLineDash([T * 0.12, T * 0.3]); ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = T * 0.05; ctx.lineDashOffset = -G.t * T * 0.8; ctx.stroke(); ctx.setLineDash([]);
    // deco
    if (!A3) for (const d of G.deco) {
      const [sx, sy] = toScreen(d.x, d.y), s = T * 0.22 * d.s;
      if (towerAt(Math.floor(d.x), Math.floor(d.y))) continue;
      if (d.k === 0) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.arc(sx, sy, s, 0, TAU); ctx.fill(); ctx.fillStyle = G.wi === 3 ? '#e9f3f9' : G.wi === 5 ? '#ffffff' : G.wi === 4 ? '#3a3256' : '#2f6b3a'; ctx.beginPath(); ctx.arc(sx - s * 0.2, sy - s * 0.2, s * 0.9, 0, TAU); ctx.fill(); }
      else if (d.k === 1) { ctx.fillStyle = '#8c8f98'; ctx.beginPath(); ctx.ellipse(sx, sy, s * 0.8, s * 0.55, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#a7aab3'; ctx.beginPath(); ctx.ellipse(sx - s * 0.15, sy - s * 0.12, s * 0.45, s * 0.3, 0, 0, TAU); ctx.fill(); }
      else { ctx.fillStyle = ['#ff8fb3', '#ffd25a', '#fff'][Math.floor(d.x * 7) % 3]; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(sx + Math.cos(i * 2.1) * s * 0.5, sy + Math.sin(i * 2.1) * s * 0.5, s * 0.22, 0, TAU); ctx.fill(); } }
    }
    if (!A3) {
    // crystal base
    const end = G.path.pts[G.path.pts.length - 1];
    let [cx, cy] = toScreen(clamp(end.x, 0.5, N - 0.5), clamp(end.y, 0.5, N - 0.5));
    const bob = Math.sin(G.t * 2) * T * 0.05;
    ctx.fillStyle = 'rgba(123,224,255,0.25)'; ctx.beginPath(); ctx.arc(cx, cy, T * 0.55, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7be0ff'; ctx.strokeStyle = '#1d6c88'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, cy - T * 0.45 + bob); ctx.lineTo(cx + T * 0.25, cy + bob); ctx.lineTo(cx, cy + T * 0.35 + bob); ctx.lineTo(cx - T * 0.25, cy + bob); ctx.closePath(); ctx.fill(); ctx.stroke();
    // spawn portal
    const st = G.path.pts[0]; const [px, py] = toScreen(clamp(st.x, 0.3, N - 0.3), clamp(st.y, 0.3, N - 0.3));
    ctx.strokeStyle = '#c98bff'; ctx.lineWidth = T * 0.08; ctx.beginPath(); ctx.arc(px, py, T * 0.32 + Math.sin(G.t * 4) * T * 0.04, 0, TAU); ctx.stroke();
    }
    // selection
    if (sel) {
      const x = sel.kind === 'tile' ? sel.x : sel.t.x, y = sel.kind === 'tile' ? sel.y : sel.t.y;
      if (sel.kind === 'tower') { const t = sel.t, r = trange(t) * T; ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx + (x + 0.5) * T, by + (y + 0.5) * T, r, 0, TAU); ctx.fill(); ctx.stroke(); }
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; rr(bx + x * T + 2, by + y * T + 2, T - 4, T - 4, 6); ctx.stroke();
    }
    // build hint
    if (G.hintT > 0 && G.wave === 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.25 + Math.sin(G.t * 5) * 0.2) + ')';
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (canBuild(x, y)) { let near = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (G.path.tiles.has((x + dx) + ',' + (y + dy))) near = true; if (near && (x + y) % 3 === 0) { rr(bx + x * T + T * 0.3, by + y * T + T * 0.3, T * 0.4, T * 0.4, T * 0.1); ctx.fill(); } }
    }
    // frost pulses
    for (const t of G.towers) if (TT[t.type].kind === 'pulse' && t.pulse > 0) { const r = trange(t) * T * (1 - t.pulse * 0.6); ctx.globalAlpha = t.pulse; ctx.strokeStyle = TT[t.type].col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(bx + (t.x + 0.5) * T, by + (t.y + 0.5) * T, r, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    // enemies sorted by y
    const es = enemies.slice().sort((a, b) => a.y - b.y);
    for (const e of es) if (e.dist > -0.1) drawEnemy(e, T);
    // towers
    if (!A3) for (const t of G.towers) drawTowerShape(t.type, bx + (t.x + 0.5) * T, by + (t.y + 0.5) * T, T, t.lv, t.ang, t.anim, t.over);
    // beams
    for (const t of G.towers) if (TT[t.type].kind === 'beam' && t.tgt && !t.tgt.dead) {
      const [ex, ey] = toScreen(t.tgt.x, t.tgt.y), sx = bx + (t.x + 0.5) * T, sy = by + (t.y + 0.5) * T - T * 0.3;
      ctx.globalAlpha = Math.min(1, 0.5 + t.ramp * 0.15); ctx.strokeStyle = TT[t.type].col; ctx.lineWidth = T * 0.06 * t.ramp; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, T * 0.025 * t.ramp); ctx.stroke();
    }
    // shots
    for (const s of shots) { const [sx, sy] = toScreen(s.x, s.y); ctx.fillStyle = s.type === 'bolt' ? '#fff3b0' : s.type === 'cannon' ? '#3a2a20' : TT[s.type].col; ctx.beginPath(); ctx.arc(sx, sy, T * (s.splash ? 0.1 + s.splash * 0.02 : 0.07), 0, TAU); ctx.fill(); if (s.type !== 'bolt' && s.type !== 'cannon') { ctx.strokeStyle = TT[s.type].dark; ctx.lineWidth = 1.5; ctx.stroke(); } }
    // particles
    for (const p of parts) {
      const [sx, sy] = toScreen(p.x, p.y);
      ctx.globalAlpha = p.life / p.max;
      if (p.line) { const [x2, y2] = toScreen(p.x2, p.y2); ctx.strokeStyle = p.col; ctx.lineWidth = Math.max(2, T * 0.06); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo((sx + x2) / 2 + (Math.random() - 0.5) * T * 0.3, (sy + y2) / 2 + (Math.random() - 0.5) * T * 0.3); ctx.lineTo(x2, y2); ctx.stroke(); }
      else if (p.ring) { ctx.strokeStyle = p.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx, sy, p.r * T * (1.2 - p.life / p.max * 0.5), 0, TAU); ctx.stroke(); }
      else { ctx.fillStyle = p.col; const z = p.sz * T; ctx.fillRect(sx - z / 2, sy - z / 2, z, z); }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawTopBar() {
    const h = L.top; let s = h * 0.42;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, 0, W, h);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; font(s);
    const avail = W - h * 0.78 * 3 - 40;
    const need = () => 12 + ctx.measureText('♥ 20').width + ctx.measureText('● 0000').width + ctx.measureText('Lv 101  Wave 20/20').width + s * 2;
    while (need() > avail && s > 9) { s *= 0.92; font(s); }
    let x = 12;
    ctx.fillStyle = '#ff6b8b'; ctx.fillText('♥ ' + G.lives, x, h / 2); x += ctx.measureText('♥ 20').width + s;
    ctx.fillStyle = '#ffd25a'; ctx.fillText('● ' + G.gold, x, h / 2); x += ctx.measureText('● 0000').width + s;
    ctx.fillStyle = '#fff'; ctx.fillText('Lv ' + G.mi + '  Wave ' + G.wave + '/' + G.m.WV, x, h / 2);
    const bs = h * 0.78, y0 = (h - bs) / 2;
    iconBtn('pause', W - bs - 8, y0, bs, () => setMode('pause'));
    iconBtn('sound', W - bs * 2 - 14, y0, bs, () => Sound.cycle());
    iconBtn('fast', W - bs * 3 - 20, y0, bs, () => { G.speed = G.speed === 1 ? 2 : 1; }, G.speed === 2);
  }

  function drawPanel() {
    const { px, py, pw, ph } = L, pad = 8;
    rr(px, py, pw, ph, 12); ctx.fillStyle = 'rgba(10,20,14,0.55)'; ctx.fill();
    const fs = L.portrait ? clamp(pw * 0.042, 12, 18) : Math.max(12, Math.min(pw, ph * 1.6) * 0.06);
    // next wave button at bottom
    const nbH = L.portrait ? clamp(ph * 0.16, 40, 56) : Math.max(40, Math.min(ph * 0.11, 64));
    const canNext = G.wave < G.m.WV && !G.spawning.length;
    const nLabel = G.wave >= G.m.WV ? 'FINAL WAVE' : (G.waveActive ? 'CALL EARLY ▶' : (G.wave === 0 ? 'START WAVE ▶' : 'NEXT WAVE ▶'));
    const nbx = px + pad, nbw = pw - pad * 2, nby = py + ph - nbH - pad;
    button(nLabel, nbx, nby, nbw, nbH, nextWave, { off: !canNext, col: G.wave === 0 && G.towers.length ? '#7cf06b' : '#ffd25a', dark: G.wave === 0 && G.towers.length ? '#2f8f3a' : '#9a6a12', fs: 0.36 });
    if (G.wave === 0 && G.towers.length && canNext) { ctx.strokeStyle = `rgba(255,255,255,${0.4 + Math.sin(G.t * 6) * 0.4})`; ctx.lineWidth = 3; rr(nbx - 3, nby - 3, nbw + 6, nbH + 6, nbH * 0.3); ctx.stroke(); }
    let ah0 = ph - nbH - pad * 3;
    if (G.wave === 0 && !G.bonusGold && Ads.canShow('bonus_gold')) { const bh2 = Math.min(nbH * 0.8, 44); adBtn('▶ +100 gold', nbx, nby - bh2 - pad, nbw, bh2, 'bonus_gold', () => { G.bonusGold = true; G.gold += 100; Sound.upgrade(); floatText('+100', L.bx + L.B / 2, L.by + L.B * 0.5, '#ffd25a'); }); ah0 -= bh2 + pad; }
    const ax = px + pad, ay = py + pad, aw = pw - pad * 2, ah = ah0;
    ctx.textBaseline = 'middle';
    if (sel && sel.kind === 'tower') {
      const t = sel.t, d = TT[t.type];
      ctx.textAlign = 'left'; font(fs * 1.2, 900); ctx.fillStyle = d.col; ctx.fillText(d.name + '  Lv ' + t.lv, ax + 4, ay + fs);
      font(fs * 0.9, 600); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText(d.desc, ax + 4, ay + fs * 2.3);
      const bh = L.portrait ? Math.min(ah * 0.26, 52) : Math.min(ah * 0.22, 50), gap = Math.min(ah * 0.06, 10);
      let yy = ay + fs * 3.3;
      const c = upCost(t);
      if (L.portrait) {
        const bw = (aw - gap) / 2;
        button(t.lv >= 3 ? 'MAX LEVEL' : 'UPGRADE ● ' + c, ax, yy, bw, bh, upgrade, { off: t.lv >= 3 || G.gold < c, fs: 0.34 });
        button(t.ocd > 0 ? 'CHARGING ' + Math.ceil(t.ocd) : 'OVERCHARGE', ax + bw + gap, yy, bw, bh, overcharge, { off: t.ocd > 0, col: '#c98bff', dark: '#5b2a8f', tc: '#fff', fs: 0.34 });
        yy += bh + gap;
        button('SELL ● ' + Math.round(t.spent * 0.7), ax, yy, bw, bh * 0.85, sell, { col: '#4b5f53', dark: '#2a3a31', tc: '#fff', fs: 0.36 });
      } else {
        button(t.lv >= 3 ? 'MAX LEVEL' : 'UPGRADE ● ' + c, ax, yy, aw, bh, upgrade, { off: t.lv >= 3 || G.gold < c, fs: 0.36 }); yy += bh + gap;
        button(t.ocd > 0 ? 'RECHARGING ' + Math.ceil(t.ocd) + 's' : 'OVERCHARGE ×3', ax, yy, aw, bh, overcharge, { off: t.ocd > 0, col: '#c98bff', dark: '#5b2a8f', tc: '#fff', fs: 0.36 }); yy += bh + gap;
        button('SELL ● ' + Math.round(t.spent * 0.7), ax, yy, aw, bh * 0.85, sell, { col: '#4b5f53', dark: '#2a3a31', tc: '#fff', fs: 0.38 });
        yy += bh + gap * 2;
        font(fs * 0.8, 600); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.textAlign = 'left';
        ctx.fillText('Overcharge: 4 s of triple speed.', ax + 4, yy); ctx.fillText('Save it for bosses!', ax + 4, yy + fs * 1.2);
      }
      return;
    }
    // build list
    const tileSel = sel && sel.kind === 'tile';
    font(fs * 1.0, 800); ctx.textAlign = 'left'; ctx.fillStyle = tileSel ? '#fff' : 'rgba(255,255,255,0.7)';
    ctx.fillText(tileSel ? 'Build here:' : 'Tap a grass tile to build', ax + 4, ay + fs * 0.8);
    const TL = G.team, cols = L.portrait || TL.length > 4 ? 2 : 1, rows = Math.ceil(TL.length / cols), gap = 6;
    const cw = (aw - gap * (cols - 1)) / cols, chh = Math.min((ah - fs * 1.8 - gap * (rows - 1)) / rows, L.portrait ? 84 : 74), compact = cw < chh * 2.6;
    TL.forEach((k, i) => {
      const d = TT[k], cx = ax + (i % cols) * (cw + gap), cy = ay + fs * 1.8 + Math.floor(i / cols) * (chh + gap);
      const cost = towerCost(k), off = !tileSel || G.gold < cost;
      buttons.push({ x: cx, y: cy, w: cw, h: chh, fn: () => build(k), off });
      rr(cx, cy, cw, chh, 10); ctx.fillStyle = off ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.16)'; ctx.fill();
      if (!off) { ctx.strokeStyle = d.col; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.globalAlpha = G.gold < cost ? 0.45 : 1;
      drawTowerShape(k, cx + chh * 0.5, cy + chh * 0.55, chh * 0.8, 1, -Math.PI / 2, 0, 0);
      const tx = cx + chh * 0.95, tw = cw - chh * 0.95 - 6;
      ctx.textAlign = 'left'; let f1 = Math.min(fs * 1.0, chh * 0.26); font(f1, 800); while (ctx.measureText(d.name).width > tw && f1 > 8) { f1 *= 0.92; font(f1, 800); }
      ctx.fillStyle = '#fff'; ctx.fillText(d.name, tx, cy + chh * 0.33);
      const line2 = '● ' + cost + (L.portrait || compact ? '' : '   ' + d.desc);
      let f2 = Math.min(fs * 0.95, chh * 0.24); font(f2, 800); while (ctx.measureText(line2).width > tw && f2 > 8) { f2 *= 0.92; font(f2, 800); }
      ctx.fillStyle = '#ffd25a'; ctx.fillText(line2, tx, cy + chh * 0.68);
      if (L.portrait) { /* desc omitted for space */ }
      ctx.globalAlpha = 1;
    });
  }

  function overlay(w, h) {
    ctx.fillStyle = 'rgba(5,12,8,0.7)'; ctx.fillRect(0, 0, W, H);
    const x = (W - w) / 2, y = (H - h) / 2;
    rr(x, y, w, h, 22); ctx.fillStyle = '#1f3328'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 2; ctx.stroke();
    return { x, y };
  }

  function renderMenu() {
    // animated background: mini board
    ctx.fillStyle = '#16241c'; ctx.fillRect(0, 0, W, H);
    const T = Math.max(W, H) / 14, t = performance.now() / 1000;
    for (let y = 0; y < H / T + 1; y++) for (let x = 0; x < W / T + 1; x++) { ctx.fillStyle = (x + y) % 2 ? '#2c5a35' : '#326640'; ctx.fillRect(x * T, y * T, T + 1, T + 1); }
    ctx.fillStyle = 'rgba(10,20,14,0.55)'; ctx.fillRect(0, 0, W, H);
    const s = Math.min(W / 7, H / 8);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; font(s * 1.05, 900);
    ctx.fillStyle = '#1d6c88'; ctx.fillText('GLYPH', W / 2 + 4, H * 0.14 + 5); ctx.fillStyle = '#9a6a12'; ctx.fillText('KEEP', W / 2 + 4, H * 0.14 + s + 5);
    ctx.fillStyle = '#7be0ff'; ctx.fillText('GLYPH', W / 2, H * 0.14); ctx.fillStyle = '#ffd25a'; ctx.fillText('KEEP', W / 2, H * 0.14 + s);
    { let fz = Math.max(13, s * 0.22); font(fz, 700); while (ctx.measureText('Build rune towers. Overcharge them. Hold the crystal!').width > W - 20 && fz > 9) { fz *= 0.92; font(fz, 700); } }
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText('Build rune towers. Overcharge them. Hold the crystal!', W / 2, H * 0.14 + s * 1.75);
    // world + level grid
    const portrait = H > W, Wd = WORLDS[viewW], th = THEMES[viewW];
    const gy0 = H * 0.14 + s * 2.05, hh = Math.max(34, U * 6.5);
    const pw = Math.min(W - 24, 640), px = (W - pw) / 2;
    button('◀', px, gy0, hh * 1.2, hh, () => { viewW = Math.max(0, viewW - 1); }, { off: viewW === 0, col: '#4b5f53', dark: '#2a3a31', tc: '#fff', fs: 0.5 });
    button('▶', px + pw - hh * 1.2, gy0, hh * 1.2, hh, () => { viewW = Math.min(WORLDS.length - 1, viewW + 1); }, { off: viewW === WORLDS.length - 1, col: '#4b5f53', dark: '#2a3a31', tc: '#fff', fs: 0.5 });
    font(hh * 0.5, 900); ctx.textAlign = 'center'; ctx.fillStyle = th.p1; ctx.fillText((viewW + 1) + '. ' + Wd.name, W / 2, gy0 + hh * 0.42);
    let wst = 0; for (let L = Wd.from; L <= Wd.to; L++) wst += prog.lv[L] || 0;
    font(hh * 0.32, 700); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillText('★ ' + wst + ' / ' + (Wd.to - Wd.from + 1) * 3, W / 2, gy0 + hh * 0.9);
    const n = Wd.to - Wd.from + 1, cols = portrait ? 5 : 9, rows = Math.ceil(n / cols);
    const gtop = gy0 + hh * 1.25, gbot = H - Math.max(36, U * 7) * 1.15 - 34;
    const cell = Math.min((pw - (cols - 1) * 8) / cols, (gbot - gtop - (rows - 1) * 8) / rows, 84);
    const gx0 = (W - (cols * cell + (cols - 1) * 8)) / 2;
    for (let k = 0; k < n; k++) {
      const L = Wd.from + k, x = gx0 + (k % cols) * (cell + 8), y = gtop + Math.floor(k / cols) * (cell + 8);
      const open = L <= prog.unl, st = prog.lv[L] || 0, boss = L % 10 === 0 || L === LV_MAX, cur = L === prog.unl;
      buttons.push({ x, y, w: cell, h: cell, fn: () => goLevel(L), off: !open });
      rr(x, y + 3, cell, cell, cell * 0.22); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
      rr(x, y, cell, cell, cell * 0.22); ctx.fillStyle = open ? (boss ? '#7a2a3a' : th.g1) : '#1b2a21'; ctx.fill();
      ctx.strokeStyle = cur ? `rgba(255,230,120,${0.6 + Math.sin(t * 5) * 0.4})` : open ? th.p1 : 'rgba(255,255,255,0.1)'; ctx.lineWidth = cur ? 3 : 2; ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (open) { font(cell * 0.34, 900); ctx.fillStyle = '#fff'; ctx.fillText(boss ? '☠' + L : String(L), x + cell / 2, y + cell * 0.42); for (let q = 0; q < 3; q++) drawStar(x + cell / 2 + (q - 1) * cell * 0.24, y + cell * 0.78, cell * 0.1, st > q); }
      else { font(cell * 0.3, 800); ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillText('🔒', x + cell / 2, y + cell * 0.45); }
    }
    const y0 = 0, ch = 0;
    const bs = Math.max(36, U * 7); iconBtn('sound', W - bs - 10, 10, bs, () => Sound.cycle());
    // gems + workshop + daily gift
    const gh = Math.max(36, U * 7); rr(10, 10, gh * 2.6, gh, gh / 2); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill(); gemIcon(10 + gh * 0.5, 10 + gh / 2, gh * 0.3);
    font(gh * 0.45, 900); ctx.fillStyle = '#bff2ff'; ctx.textAlign = 'left'; ctx.fillText(String(prog.gems), 10 + gh * 0.95, 10 + gh / 2 + 1);
    const yb = H - gh * 1.15 - 26, bw2 = Math.min(180, (W - 44) / 3);
    button('WORKSHOP', W / 2 - bw2 * 1.5 - 8, yb, bw2, gh * 1.15, () => { setMode('workshop'); }, { col: '#7cf06b', dark: '#2f8f3a', fs: 0.36 });
    if (wsAny()) { ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.arc(W / 2 - bw2 / 2 - 12, yb + 4, 7, 0, TAU); ctx.fill(); }
    button('TOWERS', W / 2 - bw2 / 2, yb, bw2, gh * 1.15, () => { setMode('towers'); }, { col: '#7be0ff', dark: '#1d6c88', fs: 0.36 });
    if (!prog.daily.claimed) button('🎁 GIFT', W / 2 + bw2 / 2 + 8, yb, bw2, gh * 1.15, () => { prog.daily.claimed = true; prog.gems += DAILY_GEMS; saveProg(); Sound.win(); note('+' + DAILY_GEMS + ' gems! Come back tomorrow'); }, { col: '#ff9ad0', dark: '#9a2a6a', fs: 0.36 });
    else if (!prog.daily.doubled && adBtn('▶ Gift +' + DAILY_GEMS, W / 2 + bw2 / 2 + 8, yb, bw2, gh * 1.15, 'daily_x2', () => { prog.daily.doubled = true; prog.gems += DAILY_GEMS; saveProg(); Sound.win(); note('+' + DAILY_GEMS + ' more gems!'); }, { fs: 0.36 })) {}
    else { font(gh * 0.36, 700); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.textAlign = 'center'; ctx.fillText('Gift tomorrow!', W / 2 + bw2 + 8, yb + gh * 0.58); }
    font(Math.max(12, U * 2.2), 600); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.textAlign = 'center';
    const total = prog.lv.reduce((a, b) => a + (b || 0), 0);
    ctx.fillText('★ ' + total + ' / ' + LV_MAX * 3, W / 2, H - 10);
  }

  const wsAny = () => WS.some(w => wsLv(w.id) < w.max && prog.gems >= wsCost(w));
  function renderWorkshop() {
    renderMenu(); buttons = [];
    const w = Math.min(W - 20, 520), h = Math.min(H - 20, 600), { x, y } = overlay(w, h);
    font(Math.min(30, w * 0.07), 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#7cf06b'; ctx.fillText('WORKSHOP', W / 2, y + 30);
    gemIcon(x + 28, y + 30, 11); font(18, 900); ctx.textAlign = 'left'; ctx.fillStyle = '#bff2ff'; ctx.fillText(String(prog.gems), x + 44, y + 31);
    button('✕', x + w - 50, y + 12, 38, 38, () => setMode('menu'), { col: '#4b5f53', dark: '#2a3a31', tc: '#fff', fs: 0.5 });
    const top = y + 62, foot = 62, rh = Math.min(70, (h - 62 - foot) / WS.length);
    WS.forEach((it, i) => {
      const yy = top + i * rh, lv = wsLv(it.id), c = wsCost(it), max = lv >= it.max;
      rr(x + 10, yy + 3, w - 20, rh - 6, 10); ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)'; ctx.fill();
      ctx.textAlign = 'left'; font(Math.min(17, rh * 0.27), 900); ctx.fillStyle = '#fff'; ctx.fillText(it.name, x + 22, yy + rh * 0.3);
      font(Math.min(13, rh * 0.21), 700); ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.save(); ctx.beginPath(); ctx.rect(x + 14, yy, w - 160, rh); ctx.clip(); ctx.fillText(it.d.replace('{v}', it.v(lv)) + (max ? '' : '  →  ' + it.v(lv + 1)), x + 22, yy + rh * 0.56); ctx.restore();
      for (let k = 0; k < it.max; k++) { rr(x + 22 + k * 13, yy + rh * 0.74, 10, 5, 2.5); ctx.fillStyle = k < lv ? '#7cf06b' : 'rgba(255,255,255,0.15)'; ctx.fill(); }
      const bw = 110;
      if (max) { font(16, 900); ctx.textAlign = 'center'; ctx.fillStyle = '#7cf06b'; ctx.fillText('MAX', x + w - 20 - bw / 2, yy + rh / 2); }
      else { button('     ' + c, x + w - 20 - bw, yy + rh * 0.2, bw, rh * 0.6, () => { if (prog.gems < c) { Sound.deny(); note('Need more gems — win maps!'); return; } prog.gems -= c; prog.ws[it.id] = lv + 1; saveProg(); Sound.upgrade(); }, { off: prog.gems < c, col: '#7be0ff', dark: '#1d6c88', fs: 0.42 }); gemIcon(x + w - 20 - bw + 26, yy + rh / 2, 9); }
    });
    const fw = Math.min(w - 40, 280);
    if (!adBtn('▶ Free +25 gems', W / 2 - fw / 2, y + h - 52, fw, 40, 'free_gems', () => { prog.gems += 25; saveProg(); Sound.win(); note('+25 gems!'); }, { showCd: true })) { if (!(Ads.cooldownLeft('free_gems') > 0)) { font(13, 700); ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillText('Win maps to earn gems', W / 2, y + h - 32); } }
  }
  // ---------- Tower cards (team picker + collection) ----------
  function cardGrid(x, y, w, h, onTap, isSel) {
    const n = ALLT.length, cols = Math.max(4, Math.min(8, Math.floor(w / 92))), rows = Math.ceil(n / cols), gap = 6;
    const cw = (w - gap * (cols - 1)) / cols, ch = Math.min((h - gap * (rows - 1)) / rows, cw * 1.25);
    ALLT.forEach((k, i) => {
      const d = TT[k], cx = x + (i % cols) * (cw + gap), cy = y + Math.floor(i / cols) * (ch + gap), open = tUnlocked(k), on = isSel(k);
      buttons.push({ x: cx, y: cy, w: cw, h: ch, fn: () => onTap(k) });
      rr(cx, cy, cw, ch, 10); ctx.fillStyle = on ? 'rgba(124,240,107,0.28)' : open ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.3)'; ctx.fill();
      ctx.strokeStyle = on ? '#7cf06b' : open ? d.col : 'rgba(255,255,255,0.12)'; ctx.lineWidth = on ? 3 : 1.5; ctx.stroke();
      ctx.globalAlpha = open ? 1 : 0.35; drawTowerShape(k, cx + cw / 2, cy + ch * 0.44, Math.min(cw, ch) * 0.6, 1, -Math.PI / 2, 0, 0); ctx.globalAlpha = 1;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let fz = Math.min(12, ch * 0.13); font(fz, 800); const nm = open ? d.name : '🔒 Lv ' + d.unlock; while (ctx.measureText(nm).width > cw - 6 && fz > 7) { fz *= 0.92; font(fz, 800); }
      ctx.fillStyle = open ? '#fff' : 'rgba(255,255,255,0.45)'; ctx.fillText(nm, cx + cw / 2, cy + ch * 0.84);
      if (open) { font(Math.min(11, ch * 0.12), 800); ctx.fillStyle = '#ffd25a'; ctx.textAlign = 'left'; ctx.fillText('★' + cardLv(k), cx + 5, cy + ch * 0.11); ctx.textAlign = 'right'; ctx.fillText('●' + towerCost(k), cx + cw - 5, cy + ch * 0.11); ctx.textAlign = 'center'; }
      if (on) { font(ch * 0.2, 900); ctx.fillStyle = '#7cf06b'; ctx.fillText('✓', cx + cw - 12, cy + ch * 0.6); }
    });
    return rows * (ch + gap);
  }
  function enemyTypes(L) { const m = levelDef(L), set = new Set(); for (let n = 1; n <= m.WV; n++) { let eff = Math.max(1, Math.round(n * m.F / m.WV)); if (eff % 10 === 0) eff--; waveDef(eff).concat(extraGroups(m.wi, eff, n)).forEach(g => set.add(g.type)); } if (m.boss) set.add('boss'); return [...set]; }
  function renderTeam() {
    renderMenu(); buttons = [];
    const w = Math.min(W - 16, 760), h = H - 16, { x, y } = overlay(w, h);
    const tm = prog.team, n = slotsFor();
    let fz = Math.min(22, w * 0.05); font(fz, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffd25a';
    const title = 'Level ' + pendingL + ': pick towers ' + tm.length + '/' + n; while (ctx.measureText(title).width > w - 110 && fz > 10) { fz *= 0.92; font(fz, 900); }
    ctx.fillText(title, W / 2, y + 24);
    button('✕', x + w - 46, y + 6, 38, 36, () => setMode('menu'), { col: '#4b5f53', dark: '#2a3a31', tc: '#fff', fs: 0.5 });
    const et = enemyTypes(pendingL), names = { walker: 'Walkers', runner: 'Runners', brute: 'Armored', swarm: 'Swarms', ghost: 'Ghosts', boss: 'BOSS: ' + BOSSES[worldOf(pendingL)].name, shield: 'Shield Knights', splitter: 'Splitters', flyer: 'Flutters', healer: 'Medics', sprinter: 'Zoomers', tank: 'Iron Turtles', phantom: 'Phantoms' };
    let f2 = 13; font(f2, 700); const mt = 'Monsters: ' + et.map(k => names[k] || k).join(' • '); while (ctx.measureText(mt).width > w - 20 && f2 > 8) { f2 *= 0.92; font(f2, 700); }
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText(mt, W / 2, y + 50);
    const gh = cardGrid(x + 10, y + 66, w - 20, h - 66 - 110, (k) => {
      if (!tUnlocked(k)) { note('Opens at level ' + TT[k].unlock); return; }
      const i = tm.indexOf(k); if (i >= 0) tm.splice(i, 1); else if (tm.length < n) tm.push(k); else { note('Team is full: tap a tower to remove it'); return; } saveProg();
    }, (k) => tm.includes(k) || k === trialT);
    const by = y + 66 + gh + 8, bw = Math.min(200, (w - 40) / 3), bh = 46;
    button('BEST TEAM', W / 2 - bw * 1.5 - 10, by, bw, bh, () => { prog.team = bestTeam(); saveProg(); }, { col: '#7be0ff', dark: '#1d6c88', fs: 0.34 });
    button('START ▶', W / 2 - bw / 2, by, bw, bh, () => { if (!tm.length) { note('Pick at least one tower'); return; } startMap(pendingL); }, { col: '#7cf06b', dark: '#2f8f3a', fs: 0.42, off: !tm.length });
    const nextLocked = ALLT.filter(k => !tUnlocked(k)).sort((a, b) => TT[a].unlock - TT[b].unlock)[0];
    if (nextLocked && !trialT) adBtn('▶ Try ' + TT[nextLocked].name, W / 2 + bw / 2 + 10, by, bw, bh, 'try_tower', () => { trialT = nextLocked; note(TT[nextLocked].name + ' joins this level!'); }, { fs: 0.3 });
    else if (trialT) { font(13, 800); ctx.fillStyle = '#b48cff'; ctx.fillText('+ ' + TT[trialT].name, W / 2 + bw + 10, by + bh / 2); }
    const rec = bestTeam(); let f3 = 12; font(f3, 700); const rt = 'Recommended: ' + rec.map(k => TT[k].name).join(', '); while (ctx.measureText(rt).width > w - 20 && f3 > 7) { f3 *= 0.92; font(f3, 700); }
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillText(rt, W / 2, Math.min(y + h - 14, by + bh + 22));
  }
  function renderTowers() {
    renderMenu(); buttons = [];
    const w = Math.min(W - 16, 760), h = H - 16, { x, y } = overlay(w, h);
    font(Math.min(26, w * 0.06), 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#7be0ff'; ctx.fillText('TOWERS', W / 2, y + 24);
    gemIcon(x + 24, y + 24, 10); font(17, 900); ctx.textAlign = 'left'; ctx.fillStyle = '#bff2ff'; ctx.fillText(String(prog.gems), x + 40, y + 25);
    button('✕', x + w - 46, y + 6, 38, 36, () => setMode('menu'), { col: '#4b5f53', dark: '#2a3a31', tc: '#fff', fs: 0.5 });
    const dh = 150, gh = cardGrid(x + 10, y + 50, w - 20, h - 50 - dh - 10, (k) => { towSel = k; }, (k) => k === towSel);
    const d = TT[towSel], open = tUnlocked(towSel), lv = cardLv(towSel), dy = y + 50 + gh + 6, mul = cardMul(towSel);
    rr(x + 10, dy, w - 20, dh - 6, 12); ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fill();
    drawTowerShape(towSel, x + 52, dy + 62, 64, 1, -Math.PI / 2, 0, 0);
    ctx.textAlign = 'left'; font(18, 900); ctx.fillStyle = d.col; ctx.fillText(d.name + (open ? '  ★' + lv : ''), x + 96, dy + 20);
    font(12.5, 700); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText(d.desc, x + 96, dy + 41);
    const st = d.kind === 'gold' ? '+' + Math.round(d.income * mul) + ' gold per wave' : 'Dmg ' + Math.round(d.dmg * mul) + (d.kind === 'beam' ? '/s' : '') + ' • Range ' + (d.range * (1 + 0.03 * (lv - 1))).toFixed(1) + (d.rate ? ' • ' + d.rate + ' s' : '');
    ctx.fillText(st, x + 96, dy + 60);
    if (!open) { ctx.fillStyle = '#ffd25a'; ctx.fillText('Opens at level ' + d.unlock, x + 96, dy + 92); return; }
    const bw = Math.min(180, (w - 116) / 2), bh = 40;
    if (lv < CARD_MAX) { const c = cardCost(towSel); button('★' + (lv + 1) + ' for ' + c + ' gems', x + 96, dy + 80, bw, bh, () => { if (prog.gems < c) { Sound.deny(); note('Need more gems!'); return; } prog.gems -= c; prog.cards[towSel] = lv + 1; saveProg(); Sound.upgrade(); }, { off: prog.gems < c, col: '#7be0ff', dark: '#1d6c88', fs: 0.4 });
      adBtn('▶ Free ★' + (lv + 1), x + 104 + bw, dy + 80, bw, bh, 'free_card', () => { prog.cards[towSel] = Math.min(CARD_MAX, cardLv(towSel) + 1); saveProg(); Sound.upgrade(); note(d.name + ' ★' + cardLv(towSel)); }, { showCd: true }); }
    else { font(16, 900); ctx.fillStyle = '#7cf06b'; ctx.fillText('MAX ★' + CARD_MAX, x + 96, dy + 100); }
  }
  function drawMsg() { if (!msg) return; ctx.globalAlpha = Math.min(1, msg.t * 2); font(17, 800); const tw = ctx.measureText(msg.text).width + 40; rr(W / 2 - tw / 2, H * 0.12, tw, 40, 20); ctx.fillStyle = 'rgba(10,20,14,0.9)'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(msg.text, W / 2, H * 0.12 + 20); ctx.globalAlpha = 1; }
  let G3 = null, A3 = false;
  function ensureG3() { if (G3 === null) { G3 = false; try { const c3 = document.getElementById('g3'); G3 = !!(c3 && window.Board3D && !/[?&]flat/.test(location.search) && window.Board3D.init(c3)); if (!G3 && c3) c3.style.display = 'none'; } catch (e) { G3 = false; } } return G3; }
  function render() {
    buttons = [];
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (mode !== 'play' && mode !== 'pause' && mode !== 'end' && G3 && window.Board3D) { window.Board3D.blank(); A3 = false; }
    if (mode === 'menu') { renderMenu(); drawMsg(); return; }
    if (mode === 'workshop') { renderWorkshop(); drawMsg(); return; }
    if (mode === 'team') { renderTeam(); drawMsg(); return; }
    if (mode === 'towers') { renderTowers(); drawMsg(); return; }
    A3 = false;
    if (ensureG3()) { ctx.clearRect(0, 0, W, H); try { A3 = !!window.Board3D.frame({ L, Gm: G, N, th: THEMES[G.wi % THEMES.length], TT, enemies, t: G.t, w: W, h: H, dpr: DPR }); } catch (e) { console.error(e); G3 = false; document.getElementById('g3').style.display = 'none'; } }
    if (!A3) { ctx.fillStyle = '#16241c'; ctx.fillRect(0, 0, W, H); }
    drawBoard(); drawTopBar(); drawPanel();
    // floats
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const f of floats) { ctx.globalAlpha = Math.min(1, f.t / f.max * 2); font(Math.max(12, L.T * 0.3), 900); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillText(f.text, f.x + 1, f.y + 1); ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y); }
    ctx.globalAlpha = 1;
    if (toast) { ctx.globalAlpha = Math.min(1, toast.t * 2); font(L.B * 0.09, 900); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillText(toast.text, L.bx + L.B / 2 + 2, L.by + L.B * 0.3 + 2); ctx.fillStyle = toast.col; ctx.fillText(toast.text, L.bx + L.B / 2, L.by + L.B * 0.3); ctx.globalAlpha = 1; }
    if (G.tipT > 0) { G.tipT -= 1 / 60; ctx.globalAlpha = Math.min(1, G.tipT); let fz = Math.max(13, L.B * 0.036); font(fz, 800); while (ctx.measureText(G.tip).width > L.B - 20 && fz > 9) { fz *= 0.92; font(fz, 800); } const tw = ctx.measureText(G.tip).width + 24;
      rr(L.bx + (L.B - tw) / 2, L.by + L.T * 0.2, tw, L.T * 0.7, 10); ctx.fillStyle = 'rgba(40,10,30,0.8)'; ctx.fill(); ctx.fillStyle = '#ffe08a'; ctx.textAlign = 'center'; ctx.fillText(G.tip, L.bx + L.B / 2, L.by + L.T * 0.55); ctx.globalAlpha = 1; }
    if (G.hintT > 0 && G.wave === 0) {
      const txt = G.towers.length ? 'Press START WAVE when ready!' : 'Tap a glowing tile next to the path';
      font(Math.max(14, L.B * 0.042), 800); const tw = ctx.measureText(txt).width + 24;
      rr(L.bx + (L.B - tw) / 2, L.by + L.B - L.T * 0.95, tw, L.T * 0.7, 10); ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(txt, L.bx + L.B / 2, L.by + L.B - L.T * 0.6);
    }
    if (mode === 'pause') {
      const w = Math.min(W * 0.86, 340), h = Math.min(H * 0.6, 300), { y } = overlay(w, h);
      font(h * 0.12, 900); ctx.fillStyle = '#fff'; ctx.fillText('PAUSED', W / 2, y + h * 0.17);
      const bw = w * 0.7, bh = h * 0.17;
      button('RESUME', (W - bw) / 2, y + h * 0.35, bw, bh, () => setMode('play'));
      button('RESTART', (W - bw) / 2, y + h * 0.56, bw, bh, () => startMap(G.mi), { col: '#4b5f53', dark: '#2a3a31', tc: '#fff', fs: 0.36 });
      button('LEVELS', (W - bw) / 2, y + h * 0.77, bw, bh, () => { setMode('menu'); }, { col: '#4b5f53', dark: '#2a3a31', tc: '#fff', fs: 0.36 });
      if (G3 && window.Board3D) { const gl = { auto: 'AUTO', low: 'LOW', med: 'MID', high: 'HIGH' }[window.Board3D.gfx] || 'AUTO'; button('Graphics: ' + gl, W / 2 + w / 2 - 136, y + 8, 128, 30, () => { const Lq = ['auto', 'low', 'med', 'high']; window.Board3D.setQ(Lq[(Lq.indexOf(window.Board3D.gfx) + 1) % 4]); }, { col: '#5a8ad0', dark: '#1a3a6a', tc: '#fff', fs: 0.42 }); }
    }
    drawMsg();
    if (mode === 'end') {
      const w = Math.min(W * 0.9, 380), h = Math.min(H * 0.75, 380), { y } = overlay(w, h);
      font(h * 0.1, 900); ctx.fillStyle = G.won ? '#7cf06b' : '#ff6b8b';
      ctx.fillText(G.won ? 'VICTORY!' : 'CRYSTAL LOST', W / 2, y + h * 0.13);
      if (G.won) for (let k = 0; k < 3; k++) drawStar(W / 2 + (k - 1) * h * 0.16, y + h * 0.3, h * 0.065, G.stars > k);
      else { font(h * 0.05, 700); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText('You held ' + Math.max(0, G.wave - 1) + ' of ' + G.m.WV + ' waves', W / 2, y + h * 0.3); }
      font(h * 0.045, 600); ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fillText('Monsters defeated: ' + G.kills, W / 2, y + h * 0.39);
      gemIcon(W / 2 - h * 0.08, y + h * 0.47, h * 0.03); font(h * 0.055, 900); ctx.textAlign = 'left'; ctx.fillStyle = '#bff2ff'; ctx.fillText('+' + G.gems * (G.gemsDoubled ? 2 : 1), W / 2 - h * 0.04, y + h * 0.475); ctx.textAlign = 'center';
      const bw = w * 0.72, bh = h * 0.12;
      let by = y + h * 0.53;
      if (!G.won && !G.revived && adBtn('▶ Second chance (+10 ♥)', (W - bw) / 2, by, bw, bh, 'second_chance', () => { G.revived = true; G.lives = 10; for (const e of enemies) if (e.dist > G.path.len * 0.6) e.dead = true; setMode('play'); note('Hold the crystal!'); })) by += bh + h * 0.03;
      else if (G.gems > 0 && !G.gemsDoubled && adBtn('▶ x2 gems (+' + G.gems + ')', (W - bw) / 2, by, bw, bh, 'gems_x2', () => { G.gemsDoubled = true; prog.gems += G.gems; saveProg(); Sound.win(); })) by += bh + h * 0.03;
      const hasNext = G.won && G.mi < LV_MAX;
      if (hasNext) button('NEXT LEVEL ▶', (W - bw) / 2, by, bw, bh, () => { const i = G.mi + 1; Ads.interstitial('between_levels').then(() => goLevel(i)); });
      else button(G.won ? 'PLAY AGAIN' : 'TRY AGAIN', (W - bw) / 2, by, bw, bh, () => { const i = G.mi; Ads.interstitial('between_levels').then(() => startMap(i)); });
      button('LEVELS', (W - bw) / 2, by + bh + h * 0.03, bw, bh, () => setMode('menu'), { col: '#4b5f53', dark: '#2a3a31', tc: '#fff', fs: 0.38 });
    }
  }

  // ---------- Loop ----------
  function frame(now) {
    let dt = (now - tPrev) / 1000; tPrev = now; if (dt > 0.1) dt = 0.1;
    if (msg) { msg.t -= dt; if (msg.t <= 0) msg = null; }
    if (mode === 'play' && G && !Ads.busy) {
      const steps = G.speed;
      for (let i = 0; i < steps && mode === 'play'; i++) update(dt);
      if (toast) { toast.t -= dt; if (toast.t <= 0) toast = null; }
    }
    render();
    Sound.music(Ads.busy ? null : mode === 'play' ? 'play' : mode === 'pause' || mode === 'end' ? null : 'menu');
    requestAnimationFrame(frame);
  }
  requestAnimationFrame((t) => { tPrev = t; frame(t); Platform.loadingStop(); });

  window.__gg = { layout: () => L, prog, WS, wsLv, setMode, Ads, TT, ALLT, goLevel, bestTeam, cardLv, get trialT() { return trialT; }, get mode() { return mode; }, get G() { return G; }, startMap, nextWave, build, upgrade, overcharge, enemies, prog, select: (x, y) => { sel = { kind: 'tile', x, y }; }, selT: (t) => { sel = { kind: 'tower', t }; }, canBuild };
})();

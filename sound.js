/* ============================================================
   THE SOUND OF THE TABLE
   A background that is made up as it goes, so it never loops. Nothing here is
   a recording, and no line has its own jingle. The conversation only steers it:
     disagreement makes it darker and tighter, agreement opens it up,
     calm thins it out, and more happens while someone is talking.

   THREE VERSIONS
     score   slow changing chords, with short phrases on harp, flute and bell
     drift   only the slow chords: no melody at all
     night   the place itself: a fire, crickets, an owl, a far-off bell

   HOW IT'S USED
     const s = new TableSound(audioContext, 'score');
     s.on(true);                   // fade in (false fades out)
     s.speak({ name, to, mood });  // someone starts a line: changes the mood
     s.drift();                    // they are still talking
     s.clash();                    // the hit in a disagreement
     s.settle();                   // the ending
   TO CHANGE THE SOUND OF THE SITE, change TABLE_SOUND just below.
   ============================================================ */
'use strict';

const TABLE_SOUND = 'score';

// chords, as semitones above a low D. The mood decides which list the next one is drawn from
const CHORDS = {
  open:  [[0,7,12,14,19],[5,12,16,19,24],[-2,5,10,14,21],[3,10,14,19,22],[0,7,10,17,21],[-4,8,12,15,19]],
  tense: [[0,7,8,14,15],[1,8,12,17,20],[-2,6,13,15,22],[0,6,12,15,20],[-4,3,10,14,20]],
  warm:  [[3,10,14,17,22],[-2,5,9,14,17],[5,12,17,21,24],[-4,3,7,12,19],[0,7,12,16,21]]
};
const rnd = (a, b) => a + Math.random()*(b - a), pick = l => l[Math.floor(Math.random()*l.length)];

class TableSound {
  constructor(ctx, style, out){
    this.ctx = ctx; this.style = style || TABLE_SOUND; this.strings = {}; this.mood = 'open'; this.busy = 0; this.recent = []; this.shapes = []; this.chord = CHORDS.open[0]; this.next = {};
    this.master = ctx.createGain(); this.master.gain.value = 0;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; this.master.connect(lim).connect(out || ctx.destination);
    const room = this.hall = ctx.createConvolver(), wet = ctx.createGain(), soft = ctx.createBiquadFilter(); room.buffer = this.room(this.style === 'night' ? 2.2 : 5); wet.gain.value = this.style === 'night' ? .25 : .55; soft.type = 'lowpass'; soft.frequency.value = 2400;
    room.connect(soft).connect(wet).connect(this.master);
  }
  room(sec){                                                                                     // the echo of a stone room, soft and dark
    const r = this.ctx.sampleRate, n = Math.floor(r*sec), b = this.ctx.createBuffer(2, n, r);
    for(let c = 0; c < 2; c++){ const d = b.getChannelData(c); let v = 0; for(let i = 0; i < n; i++){ const k = i/n; v += (Math.random()*2 - 1 - v)*(.5 - .42*k); d[i] = v*Math.pow(1 - k, 3)*Math.min(1, i/(r*.012)); } }
    return b;
  }
  // every time the music starts it gets a fresh channel, and stopping throws the old one away.
  // Without this, chords from before would still be ringing underneath when it's turned back on
  channel(){ this.drop(); this.ringing = null; this.lastChord = 0; this.dry = this.ctx.createGain(); this.dry.connect(this.master); this.dry.connect(this.hall); }
  drop(){ const d = this.dry; if(!d) return; this.dry = null; const t = this.ctx.currentTime; d.gain.setTargetAtTime(0, t, .12); setTimeout(() => d.disconnect(), 900); }
  on(v){
    if(v === !!this.playing) return; this.playing = v; if(v) this.channel(); else this.drop();
    const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(v ? (this.style === 'night' ? 2 : 1)*(this.low ? .3 : 1) : 0, t, v ? .6 : .2); clearInterval(this.clock);
    if(v){ this.next = {}; this.plan(t + 2); this.clock = setInterval(() => this.plan(this.ctx.currentTime + 2), 400); }
  }
  // while someone is speaking out loud, the music drops underneath them
  duck(v){ this.low = v; if(!this.playing) return; const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime((this.style === 'night' ? 2 : 1)*(v ? .3 : 1), t, .5); }
  seat(){}

  /* ---------- the composer: decides what happens next, a couple of seconds ahead ---------- */
  every(key, until, gap, fn){ const now = this.ctx.currentTime; if(this.next[key] === undefined || this.next[key] < now - 1) this.next[key] = now + (key === 'chord' ? .05 : gap()*.6); while(this.next[key] < until){ const t = this.next[key]; this.next[key] = t + gap(); fn(Math.max(t, now)); } }
  plan(until){
    this.busy *= .93; const calm = this.mood === 'calm', tense = this.mood === 'tense';
    if(this.style === 'night'){
      this.every('pop', until, () => Math.random() < .3 ? rnd(.03, .12) : rnd(.25, tense ? .9 : 2.4), t => this.pop(t));
      this.every('glow', until, () => rnd(3, 6), t => this.glow(t));
      this.every('cricket', until, () => rnd(5, 14), t => this.cricket(t));
      this.every('owl', until, () => rnd(28, 60), t => this.owl(t));
      this.every('far', until, () => rnd(17, 40), t => this.bell(this.hz(pick(this.chord) + 12), t, .05, 1.6)); return;
    }
    this.every('chord', until, () => tense ? rnd(6, 9) : calm ? rnd(12, 17) : rnd(8, 13), t => this.change(t));
    if(this.style === 'score'){
      this.every('phrase', until, () => (calm ? rnd(7, 13) : rnd(3.5, 9)) - Math.min(1.5, this.busy), t => this.phrase(t));
      if(tense) this.every('pulse', until, () => pick([.9, 1.35, 1.8, 2.7]), t => this.drum(t, rnd(.08, .2)));
    } else this.every('shine', until, () => rnd(9, 20), t => this.flute(this.hz(pick(this.chord.slice(2)) + 24), t, .02, rnd(3, 6)));
  }
  hz(n){ return 73.42*Math.pow(2, n/12); }
  change(t){                                                                                     // a new chord, never one of the last two
    const list = CHORDS[{ calm:'open', open:'open', tense:'tense', warm:'warm' }[this.mood]].filter(c => !this.recent.includes(c)), c = pick(list); this.recent = [c, this.recent[0]]; this.chord = c; this.lastChord = t;
    if(this.ringing) this.ringing.gain.setTargetAtTime(0, t + .8, 1.3);                             // the old chord bows out as the new one comes in, so they never pile up
    this.ringing = this.ctx.createGain(); this.ringing.connect(this.dry);
    const len = this.mood === 'tense' ? 8.5 : 13; c.forEach((n, i) => { if(i > 1 && Math.random() < .18) return; this.pad(this.hz(n + (i > 2 && Math.random() < .25 ? 12 : 0)), t + rnd(0, 1.6), (i ? .05 : .085)*rnd(.7, 1.1), len); });
  }
  phrase(t){                                                                                     // a short tune, made up on the spot: new length, rhythm, shape and instrument
    const pool = this.chord.flatMap(n => [n, n + 12, n + 24]).filter(n => n >= 10 && n <= 40).sort((a, b) => a - b), who = pick(this.lastPlayer === 'flute' ? ['harp', 'bell'] : ['harp', 'harp', 'flute', 'bell']); this.lastPlayer = who;
    const n = who === 'flute' ? pick([1, 2, 3]) : who === 'bell' ? pick([1, 1, 2]) : pick([2, 3, 4, 5, 7]), beat = rnd(.22, .6); let i = Math.floor(rnd(1, pool.length - 1)), at = t; const shape = [who];
    for(let k = 0; k < n; k++){
      i = Math.max(0, Math.min(pool.length - 1, i + pick([-3, -2, -1, -1, 1, 1, 2, 3]))); const f = this.hz(pool[i]), v = rnd(.6, 1), hold = beat*pick([1, 1, 1.5, 2, 3]);
      if(who === 'harp') this.harp(f, at + rnd(0, .03), .16*v); else if(who === 'flute') this.flute(f*(f < 300 ? 2 : 1), at, .055*v, hold*2.4 + .8); else this.bell(f, at, .07*v, 1.2);
      shape.push(pool[i]); at += who === 'flute' ? hold*2.4 + .4 : hold;
    }
    this.shapes.push(shape.join(','));
  }

  /* ---------- the instruments ---------- */
  env(t, vol, up, fall, to){ const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + up); g.gain.setTargetAtTime(0, t + up, fall); let end = g; if(this.ctx.createStereoPanner){ end = this.ctx.createStereoPanner(); end.pan.value = rnd(-.55, .55); g.connect(end); } end.connect(to || this.dry); return g; }
  osc(f, t, stop, type){ const o = this.ctx.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(stop); return o; }
  pad(f, t, vol, len){
    const g = this.ctx.createGain(), l = this.ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(260, t); l.frequency.linearRampToValueAtTime(rnd(600, 1100), t + len*.45); l.frequency.linearRampToValueAtTime(280, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len*.36); g.gain.setValueAtTime(vol, t + len*.55); g.gain.linearRampToValueAtTime(0, t + len*1.25); l.connect(g).connect(this.ringing || this.dry);
    [-6, 5].forEach(d => { const o = this.osc(f, t, t + len*1.3, 'triangle'); o.detune.value = d + rnd(-2, 2); o.connect(l); }); const s = this.osc(f*2, t, t + len*1.3, 'sine'), sg = this.ctx.createGain(); sg.gain.value = .25; s.connect(sg).connect(l);
  }
  harp(f, t, vol){                                                                               // a plucked string: pull it aside, let go, and let that shape run round a loop, softening each time
    const c = this.ctx, k = Math.round(f*10); let b = this.strings[k];
    if(!b){ const r = c.sampleRate, n = Math.floor(r*3), p = r/f, P = Math.floor(p - .5), fr = p - .5 - P, L = P + 2, d = (b = c.createBuffer(1, n, r)).getChannelData(0), ring = new Float32Array(L); let m = 0, i0 = 0, top = 0;
      for(let i = 0; i < L; i++){ const x = i/L; m += ring[i] = x < .3 ? x/.3 : (1 - x)/.7; } m /= L; for(let i = 0; i < L; i++) ring[i] -= m;
      const keep = Math.pow(.001, 1/(f*3)); for(let i = 0; i < n; i++){ const a = ring[i0], a1 = ring[(i0+1)%L], a2 = ring[(i0+2)%L]; d[i] = a; ring[i0] = keep*.5*(a2*(1-fr) + a1*fr + a1*(1-fr) + a*fr); i0 = (i0+1)%L; top = Math.max(top, Math.abs(a)); }
      for(let i = 0; i < n; i++) d[i] *= Math.min(1, i/90)*Math.min(1, (n - i)/4000)/top; this.strings[k] = b; }
    const s = c.createBufferSource(); s.buffer = b; s.connect(this.env(t, vol, .004, .8)); s.start(t); s.stop(t + 3);
  }
  flute(f, t, vol, len){ const g = this.ctx.createGain(), o = this.osc(f, t, t + len + 1.5), o2 = this.osc(f*2, t, t + len + 1.5), h = this.ctx.createGain(), v = this.osc(rnd(4.3, 5.4), t, t + len + 1.5), d = this.ctx.createGain(); h.gain.value = .12; d.gain.setValueAtTime(0, t); d.gain.linearRampToValueAtTime(f*.006, t + len*.6); v.connect(d); d.connect(o.frequency); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.5, len*.3)); g.gain.setTargetAtTime(0, t + len*.7, len*.16); o.connect(g); o2.connect(h).connect(g); g.connect(this.dry); }
  bell(f, t, vol, len){ [[1, 1, .9], [2.0, .4, .5], [2.76, .18, .28], [5.4, .04, .1]].forEach(([m, v, l]) => this.osc(f*m, t, t + 5*l*len + .5).connect(this.env(t, vol*v, .006, l*len))); }
  drum(t, vol){ const o = this.osc(96, t, t + 2); o.frequency.exponentialRampToValueAtTime(48, t + .2); o.connect(this.env(t, vol, .008, .3)); }

  /* ---------- the night ---------- */
  pop(t){ const f = rnd(500, 2600), big = Math.random() < .12; const o = this.osc(f, t, t + .12); o.frequency.exponentialRampToValueAtTime(f*.4, t + .03); o.connect(this.env(t, big ? rnd(.12, .2) : rnd(.015, .07), .0008, big ? .014 : .005)); }        // one snap of the fire
  glow(t){ const o = this.osc(rnd(46, 74), t, t + 9), g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(rnd(.05, .1), t + rnd(1.5, 3)); g.gain.linearRampToValueAtTime(0, t + 8); o.connect(g).connect(this.dry); }
  cricket(t){ const f = rnd(3300, 4300), v = rnd(.004, .012), n = Math.floor(rnd(3, 9)); let at = t; for(let i = 0; i < n; i++){ const k = pick([2, 3, 3, 4]); for(let j = 0; j < k; j++){ this.osc(f, at + j*.038, at + j*.038 + .06).connect(this.env(at + j*.038, v, .008, .007)); } at += rnd(.35, .95); } }
  owl(t){ const f = rnd(300, 360); [[0, .22], [.42, .16], [.72, .6]].forEach(([a, l]) => { const o = this.osc(f, t + a, t + a + l + .4), g = this.ctx.createGain(); o.frequency.linearRampToValueAtTime(f*.93, t + a + l); g.gain.setValueAtTime(0, t + a); g.gain.linearRampToValueAtTime(.03, t + a + .06); g.gain.setTargetAtTime(0, t + a + l*.7, .07); o.connect(g).connect(this.dry); }); }

  /* ---------- what the conversation does to it ---------- */
  // a new mood brings the next chord sooner, but never within 5 seconds of the last one
  feel(m){ if(m === this.mood) return; this.mood = m; if(this.next.chord !== undefined) this.next.chord = Math.min(this.next.chord, Math.max(this.ctx.currentTime + 2.1, (this.lastChord || 0) + 5)); delete this.next.pulse; }
  ask(){ this.feel('open'); }
  speak({ mood }){ this.busy = 1.5; this.feel({ disagrees:'tense', calms:'calm', agrees:'warm' }[mood] || 'open'); }
  drift(){ this.busy = 1.5; }
  clash(){ if(!this.dry) return; const t = this.ctx.currentTime; if(this.style === 'score') this.drum(t, .4); else if(this.style === 'night') for(let i = 0, a = 0; i < 9; i++) this.pop(t + (a += rnd(.01, .09))); }
  settle(){ this.busy = 0; this.feel('warm'); }
}

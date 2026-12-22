/* ============================================================
   THE SOUND OF THE TABLE
   Every sound is a tuned note made by the browser. There are no recordings.

   Each philosopher owns one note. When someone speaks you hear their note;
   when they answer somebody, you hear that person's note first and then
   theirs, so an argument turns into a small melody. While someone talks, a
   few quiet notes drift by, with gaps of silence between them.

   HOW IT'S USED
     const s = new TableSound(audioContext, 'lyre');     // 'lyre', 'bells' or 'hum'
     s.seat(names);                     // who is at the table, in seat order
     s.on(true);                        // fade in (false fades out)
     s.speak({ name, to, mood });       // someone starts a line
     s.drift(name);                     // one quiet note while they talk
     s.clash();                         // the hit in a disagreement
     s.settle(names);                   // the ending: everyone's note, one by one
   TO CHANGE THE SOUND OF THE SITE, change TABLE_SOUND just below.
   ============================================================ */
'use strict';

const TABLE_SOUND = 'lyre';

class TableSound {
  constructor(ctx, style, out){
    this.ctx = ctx; this.style = style || TABLE_SOUND; this.names = []; this.strings = {};
    const S = this.S = { lyre:{ room:2.6, wet:.34, bed:.028, drift:.10 }, bells:{ room:4.6, wet:.5, bed:.02, drift:.055 }, hum:{ room:5.5, wet:.55, bed:.045, drift:.07 } }[this.style];
    // everything goes: instrument -> volume -> safety limiter -> speakers, with a copy sent through a simulated stone room
    this.master = ctx.createGain(); this.master.gain.value = 0;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; this.master.connect(lim).connect(out || ctx.destination);
    this.dry = ctx.createGain(); this.dry.connect(this.master);
    const room = ctx.createConvolver(), wet = ctx.createGain(), soft = ctx.createBiquadFilter(); room.buffer = this.room(S.room); wet.gain.value = S.wet; soft.type = 'lowpass'; soft.frequency.value = 2600; this.dry.connect(room).connect(soft).connect(wet).connect(this.master);
    this.bed(S.bed);
  }
  // the echo of the room. Soft and dark, so it rings instead of hissing
  room(sec){
    const r = this.ctx.sampleRate, n = Math.floor(r*sec), b = this.ctx.createBuffer(2, n, r);
    for(let c = 0; c < 2; c++){ const d = b.getChannelData(c); let v = 0; for(let i = 0; i < n; i++){ const k = i/n; v += (Math.random()*2 - 1 - v)*(.5 - .42*k); d[i] = v*Math.pow(1 - k, 3)*Math.min(1, i/(r*.012)); } }
    return b;
  }
  // a very quiet low chord that breathes underneath
  bed(vol){
    const c = this.ctx, g = c.createGain(); g.gain.value = vol; g.connect(this.dry);
    [[73.42, 1], [110, .7], [146.83, .45], [220.4, .16]].forEach(([f, v], i) => {
      const o = c.createOscillator(), a = c.createGain(), l = c.createOscillator(), d = c.createGain(); o.frequency.value = f; a.gain.value = v*.65; l.frequency.value = .05 + i*.023; d.gain.value = v*.35; l.connect(d).connect(a.gain); o.connect(a).connect(g); o.start(); l.start(); });
  }
  on(v){ const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(v ? 1 : 0, t, v ? .5 : .15); }
  duck(v){ this.dry.gain.setTargetAtTime(v ? .35 : 1, this.ctx.currentTime, .3); }                     // step back when lines are read aloud
  seat(names){ this.names = names.slice(); }

  /* ---------- notes: a five-note scale on D, so any two sound good together ---------- */
  pitch(step){ const s = [0, 3, 5, 7, 10], o = Math.floor(step/5); return 146.83*Math.pow(2, (s[step - o*5] + 12*o)/12); }
  step(name){ const i = this.names.indexOf(name); return i < 0 ? 5 : (i*3) % 11; }                      // neighbors at the table land on notes well apart

  /* ---------- the three instruments ---------- */
  play(f, at, vol, len){ const t = this.ctx.currentTime + (at || 0); this[this.style](f, t, vol, len || 1); }
  gain(t, vol, up, len){ const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + up); g.gain.setTargetAtTime(0, t + up, len/4.5); g.connect(this.dry); return g; }
  // a plucked gut string: pull the string aside, let go, and let that shape run round a loop the length of the note, softening each time
  lyre(f, t, vol, len){
    const c = this.ctx, k = Math.round(f*10); let b = this.strings[k];
    if(!b){ const r = c.sampleRate, n = Math.floor(r*3), p = r/f, P = Math.floor(p - .5), fr = p - .5 - P, d = (b = c.createBuffer(1, n, r)).getChannelData(0), ring = new Float32Array(P + 2); let m = 0;
      for(let i = 0; i < P + 2; i++){ const x = i/(P + 2); m += ring[i] = x < .22 ? x/.22 : (1 - x)/.78; } m /= P + 2; for(let i = 0; i < P + 2; i++) ring[i] -= m;
      let i0 = 0, top = 0; const L = P + 2, keep = Math.pow(.001, 1/(f*3.2)); for(let i = 0; i < n; i++){ const a = ring[i0], a1 = ring[(i0+1)%L], a2 = ring[(i0+2)%L], x = a2*(1-fr) + a1*fr, y = a1*(1-fr) + a*fr; d[i] = a; ring[i0] = keep*.5*(x + y); i0 = (i0+1)%L; top = Math.max(top, Math.abs(a)); }
      for(let i = 0; i < n; i++) d[i] *= Math.min(1, i/60)*Math.min(1, (n - i)/4000)/top; this.strings[k] = b; }
    const s = c.createBufferSource(), g = this.gain(t, vol*1.15, .003, 3*len); s.buffer = b; s.connect(g); s.start(t); s.stop(t + 3);
  }
  // small hanging bells
  bells(f, t, vol, len){ [[1, 1, 3.6], [2.0, .45, 2.4], [2.76, .22, 1.3], [5.4, .07, .5]].forEach(([m, v, l]) => { const o = this.ctx.createOscillator(); o.frequency.value = f*2*m; o.connect(this.gain(t, vol*v*.46, .006, l*len)); o.start(t); o.stop(t + l*len + 1); }); }
  // low, wordless voices
  hum(f, t, vol, len){ while(f > 230) f /= 2; [-1, 0, 1].forEach(d => { [[1, 1], [2, .4], [3, .16], [4, .05]].forEach(([m, v]) => { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = f*m; o.detune.value = d*7; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol*v*.26, t + .45); g.gain.setTargetAtTime(0, t + .7, .75*len); o.connect(g).connect(this.dry); o.start(t); o.stop(t + 1 + 5*len); }); }); }

  /* ---------- what the table does ---------- */
  ask(){ [0, 3, 5].forEach((s, i) => this.play(this.pitch(s), i*.16, .3, 1.3)); }
  speak({ name, to, mood }){
    const a = this.step(name), b = to ? this.step(to) : null;
    if(mood === 'calms'){ this.play(this.pitch(0), 0, .34, 1.8); this.play(this.pitch(5), .5, .2, 1.8); return; }
    if(mood === 'agrees'){ [b, a, a + 2, a + 5].forEach((s, i) => this.play(this.pitch(s), i*.13, .26, 1.3)); return; }
    if(b !== null) this.play(this.pitch(b), 0, .2, .8);                                                  // whoever is being answered
    this.play(this.pitch(a), b !== null ? .24 : 0, .36, 1.1);                                            // then the one answering
    if(mood === 'disagrees') this.play(this.pitch(a)*1.0595, .27, .13, .5);                              // a rub: the note right next door
  }
  drift(name){ const s = this.step(name) + [0, 2, 3, 5, 5, 7][Math.floor(Math.random()*6)]; this.play(this.pitch(s), 0, this.S.drift*(.55 + Math.random()*.6), .7); }
  clash(){ const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = this.gain(t, .55, .008, 1.5); o.frequency.setValueAtTime(105, t); o.frequency.exponentialRampToValueAtTime(49, t + .22); o.connect(g); o.start(t); o.stop(t + 2.2); }
  settle(names){ [...new Set((names || this.names).map(n => this.step(n)))].sort((x, y) => x - y).slice(0, 8).forEach((s, i) => this.play(this.pitch(s), i*.22, .24, 1.7)); }
}

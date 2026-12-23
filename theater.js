/* ============================================================
   THE THEATER
   This file connects the Symposium to the dust (dust.js) and the
   written night (surround.js), and runs the show: inside the table's
   frame, or full screen if the visitor presses that button.

   WHAT THE PAGE CALLS, AND WHEN
     stage.build()            the 3D table is ready
     stage.seated()           the seating changed
     stage.ask(question)      a new question goes to the table
     stage.thinking()         waiting for the AI
     stage.speak(turn)        someone starts a line   { name, to, mood, line }
     stage.typed(n)           n letters of that line are showing
     stage.finish()           the round is over: show the final picture
     stage.memory(turns)      a saved conversation was opened: draw its picture
     stage.trouble()          the AI failed
     stage.play()             act a finished conversation out again (no AI needed)
     stage.clear()            back to an empty table
   If these three files ever fail to load, the page works as it did before.
   ============================================================ */
'use strict';

const MOODS = ['opens', 'replies', 'disagrees', 'calms', 'agrees'];
// conversations saved before moods existed don't have one, so make a fair guess from the wording
function guessMood(t){
  if(MOODS.includes(t.mood)) return t.mood;
  if(!t.to) return 'opens';
  const s = ' ' + String(t.line).toLowerCase().slice(0, 170);
  if(/\b(i agree|we agree|you are right|you're right|yes[,.]|i concede|i grant|granted|well said|fair point|that is true|i accept)\b/.test(s) && !/\b(but|yet|still|however)\b/.test(s)) return 'agrees';
  if(/\b(no[,.]|but |yet |nonsense|wrong|mistake|you forget|i doubt|i disagree|hardly|not so|on the contrary|you confuse|you assume|evade|dodge)\b/.test(s)) return 'disagrees';
  return 'replies';
}

// real answers run 300 to 500 letters. Break a line into parts short enough to read at a glance: whole sentences where possible, then clauses, then words
function inParts(text, max = 125){
  const out = []; let from = 0; const s = String(text);
  while(s.length - from > max){ const w = s.slice(from, from + max + 1); let cut = -1; for(const m of w.matchAll(/[.!?…]["”’)]*\s/g)) if(m.index > 24) cut = m.index + m[0].length;
    if(cut < 0) for(const m of w.matchAll(/[,;:—]\s/g)) if(m.index > 45) cut = m.index + m[0].length; if(cut < 0) cut = w.lastIndexOf(' ') + 1; if(cut <= 0) cut = max; out.push({ at:from, text:s.slice(from, from + cut).trim() }); from += cut; }
  out.push({ at:from, text:s.slice(from).trim() }); return out.filter(p => p.text);
}

const stage = {
  ready:false, open:false, big:false, free:false, live:false, playing:0, lift:0, dim:0, shake:0, scale:1, words:[], line:null, vel:{}, slow:0, frames:0,
  cam:{ a:Math.PI/2, r:11, h:8.4, x:0, y:0.3, z:0 }, shot:{ a:Math.PI/2, r:11, h:6.4, x:0, y:0.5, z:0 },

  /* ---------- setting up ---------- */
  build(){
    this.angle = n => { const e = this.entry(n); return e ? Math.atan2(e.z, e.x) : null; };
    this.dust = new ConversationDust(scene, { count: LITE ? 40000 : 120000, tableY: tableTopY, angleOf:this.angle, gain: LITE ? .8 : .4, grain: LITE ? .026 : .021, haze: LITE ? 1500 : 4000, markGrains: LITE ? 1500 : 2600 });
    this.night = new WrittenNight(scene, { angleOf:this.angle, floorY:SEAT_FLOOR_Y, small:LITE });
    this.plain = typeof PlainLines === 'function' ? new PlainLines(scene, tableTopY) : null; this.dust.onMark = e => { if(this.plain) this.plain.mark(e); };
    this.dust.onClash = () => { this.shake = REDUCED_MOTION || !this.particles ? 0 : 1; const s = this.sfx(); if(s) s.clash(); };
    { let v = null; try { v = localStorage.getItem('symposium-particles'); } catch(e){} this.setParticles(v !== 'off'); }
    scene.children.forEach(o => { if(o.material && o.material.uniforms && o.material.uniforms.glow) this.sky = o.material.uniforms.glow.value; });
    this.skyDay = this.sky && this.sky.clone(); this.skyNight = new THREE.Color(0x070a16);
    controls.addEventListener('start', () => { this.grab = true; this.touched = performance.now(); });
    controls.addEventListener('end', () => { this.grab = false; this.touched = performance.now(); });
    controls.addEventListener('change', () => { if(this.grab && this.open && !this.free){ this.free = true; this.el.follow.hidden = false; } });      // a real drag or zoom takes the camera; a plain tap doesn't
    this.ready = true; this.panel();
  },
  entry(n){ return seatObjects.find(o => (n === 'You' || n === '+') ? o.isOpen : seats[o.index] && seats[o.index].name === n); },
  seated(){
    if(!this.ready) return;
    this.names = seats.map(s => s.open ? '+' : s.name); dealColors(this.names);
    clearTimeout(this.seatTimer); this.seatTimer = setTimeout(() => this.letter(), 700);      // redraw the lettering once the picking has settled down
  },
  // particles on: the flying dust. Off: a plain arc from the speaker to the listener (pointer.js)
  // With "reduce motion" set on the device there is never flying dust, just the marks and the words
  setParticles(on, save){
    this.particles = on = on || !this.plain; const d = this.dust; d.points.visible = d.haze.visible = on && !REDUCED_MOTION; d.table.visible = d.flash.visible = d.fire.visible = on; if(this.plain) this.plain.group.visible = !on;
    if(save) try { localStorage.setItem('symposium-particles', on ? 'on' : 'off'); } catch(e){}
    if(this.el){ this.buttons(); if(this.ended && this.el.who.textContent === 'This conversation, from above') this.say(this.fromAbove(), true); }
  },
  fromAbove(){ return this.particles ? 'Like a snowflake, no other one draws this picture.' : 'Each arc is one philosopher answering another.'; },
  letter(){ clearTimeout(this.seatTimer); if(this.ready && this.names) this.night.seat(this.names); },

  /* ---------- what happens at the table ---------- */
  clean(t){ const to = t.to && this.entry(t.to) ? t.to : null; return { name:t.name, to, line:String(t.line), mood: to || t.mood === 'calms' ? guessMood(Object.assign({}, t, { to })) : 'opens' }; },
  own(s){ s.x = dustLook(currentQuestion, this.lineNo++, s); return s; },                        // the look that belongs to this line in this conversation (see dustLook)
  ask(q){
    if(!this.ready) return; this.acting = false; this.letter(); this.playing++; this.dust.reset(); if(this.plain) this.plain.reset(); this.night.reset(); this.live = true; this.ended = false; this.lineNo = 0;
    this.dust.ask(); this.night.speak({ mood:'ask' }); { const s = this.sfx(); if(s){ s.seat(this.names); s.ask(); } } this.aim({ mood:'ask' });
    this.caption('A question for the table', '', q, 'var(--thread)', true); this.buttons();
  },
  thinking(){ if(!this.ready) return; this.interrupt(); this.live = true; this.ended = false; this.enter(); this.buttons(); },
  interrupt(t){ if(this.acting){ this.acting = false; this.mark(-1); this.memory(fullTranscript.filter(x => x !== t)); } },      // something new happened during a replay: jump to its end first
  speak(t, replay){
    if(!this.ready || !this.entry(t.name)) return; if(!replay) this.interrupt(t); const s = this.line = this.own(this.clean(t)); this.ended = false;
    if(!replay && pace.rush){ this.dust._finish(); this.dust.remember(s); this.night.speak(s, true); this.line = null; return; }      // skipping to the end: just leave its mark
    this.parts = inParts(s.line); this.part = 0; this.lookAt = performance.now();
    this.dust.say(s); if(this.plain) this.plain.say(this.dust.ev); this.night.speak(Object.assign({}, s, { line:this.parts[0].text })); { const f = this.sfx(); if(f){ f.seat(this.names); f.speak(s); } } this.aim(s);
    const you = x => typeof toLabel === 'function' ? toLabel(x) : x;
    this.caption(s.name === 'You' ? 'You' : s.name, s.mood === 'calms' ? 'calms the table' : !s.to ? 'to the table' : ({ disagrees:'disagrees with ', agrees:'agrees with ' }[s.mood] || 'answers ') + you(s.to), this.parts[0].text, DUST_COLORS[s.name], s.name === 'You', true);
  },
  typed(n){
    if(!this.line) return;
    const now = performance.now(), P = this.parts || []; this.talkUntil = now + 160;
    if(P[this.part+1] && n > P[this.part+1].at){                                                // on to the next part of a long line
      this.part++; this.say(P[this.part].text); this.night.phrase(this.line, P[this.part].text);
      if(now - this.lookAt > 5500){ this.lookAt = now; this.dust.again(); if(!REDUCED_MOTION) this.shot.a += (Math.random() < .5 ? -1 : 1)*(.22 + Math.random()*.25); }   // still talking: change the shape and drift the camera
    }
    const at = P[this.part] ? P[this.part].at : 0; for(const w of this.words) if(n - at > w.at) w.className = 'on';
  },
  finish(){
    if(!this.ready || this.ended || !this.dust.count && !this.dust.ev) return; this.ended = true; this.live = false; this.line = null;
    this.dust.settle(); if(this.plain) this.plain.settle(); this.night.settle(); { const s = this.sfx(); if(s) s.settle(fullTranscript.map(t => t.name)); } this.aim({ mood:'settle' });
    if(window.say) say('The table has finished speaking.');
    this.caption('This conversation, from above', '', this.fromAbove(), 'var(--thread)', true); this.buttons();
  },
  memory(turns){
    if(!this.ready) return; this.letter(); this.playing++; this.acting = false; this.dust.reset(); if(this.plain) this.plain.reset(); this.night.reset(); this.live = false; this.ended = true; this.lineNo = 0; this.dust.remember({ mood:'ask' });
    turns.forEach(t => { if(this.entry(t.name)){ const s = this.own(this.clean(t)); this.dust.remember(s); this.night.speak(s, true); } });
    this.dust.settle(); if(this.plain) this.plain.settle(); this.night.settle(); this.aim({ mood:'settle' }); this.caption('This conversation, from above', '', this.fromAbove(), 'var(--thread)', true); this.buttons();
  },
  clear(){ if(!this.ready) return; this.playing++; this.live = false; this.ended = false; this.line = null; this.dust.reset(); if(this.plain) this.plain.reset(); this.night.reset(); this.leave(); this.buttons(); },

  trouble(){ if(!this.ready) return; this.live = false; this.leave(); if(!fullTranscript.length) this.clear(); },      // the AI failed: step aside so the message can be read

  // act out the conversation that's in the transcript, at reading speed, without calling the AI
  // voice (optional): a recording of the same conversation. Then the voice sets the pace, and the table follows it
  async play(voice){
    if(!this.ready || !fullTranscript.length || this.live) return; if(voice && voice.marks) return this.listen(voice); pace.fresh(); const turns = fullTranscript.slice(); this.enter(); this.reveal();
    this.ask(currentQuestion || ''); const me = this.playing, gone = () => me !== this.playing || !this.open;
    this.acting = true; this.buttons(); await pace.wait(3600, gone);
    for(const [i, t] of turns.entries()){ if(gone()) break; if(!this.entry(t.name)) continue; this.speak(t, true); this.mark(i); await pace.wait(450, gone); await pace.talk(String(t.line), n => this.typed(n), gone); }
    if(me !== this.playing) return; this.acting = false; this.mark(-1); if(!this.open){ this.memory(turns); return; } this.live = false; this.finish();
  },

  async listen(v){
    const a = v.audio, L = v.marks.lines, turns = fullTranscript.slice(); if(turns.length !== L.length) return this.play();      // someone has added to it since: replay it without the voice
    pace.fresh(); a.currentTime = 0; a.playbackRate = 1; wantsSound();
    try { await a.play(); } catch(e){ if(e.name === 'NotAllowedError'){ this.offerListen(v); return; } toolNote('The recording didn\u2019t load'); return this.play(); }      // phones only start sound after a tap
    const was = pace.speed; pace.speed = 1; this.voice = v; const music = () => typeof tableSound !== 'undefined' && tableSound; if(music()) music().duck(true);      // always start at normal speed, whatever was picked for reading
    this.enter(); this.reveal(); this.ask(currentQuestion || ''); const me = this.playing, gone = () => me !== this.playing || !this.open || !!a.error; this.acting = true; this.buttons();
    const until = async (t, each) => { while(!gone() && !a.ended && a.currentTime < t){ if(pace.paused !== a.paused && !a.ended) pace.paused ? a.pause() : a.play().catch(() => {}); if(a.playbackRate !== pace.speed) a.playbackRate = pace.speed; if(each) each(a.currentTime); await sleep(40); } };
    for(const [i, t] of turns.entries()){ await until(L[i].start - .25); if(gone()) break; if(!this.entry(t.name)) continue; this.speak(t, true); this.mark(i); await until(L[i].end, s => this.typed(TableVoice.letters(L[i], s))); if(!gone()) this.typed(L[i].n); }
    await until(L[L.length - 1].end + .8); a.pause(); pace.speed = was; pace.paused = false; this.voice = null; if(music()) music().duck(false);
    if(me !== this.playing){ this.buttons(); return; } this.acting = false; this.mark(-1); if(!this.open){ this.memory(turns); return; } this.live = false; this.finish();
  },
  offerListen(v){                                                                               // one big button over the table
    if(this.el.tap) this.el.tap.remove(); const b = this.el.tap = document.createElement('button'); b.type = 'button'; b.className = 'th-tap'; b.textContent = 'Tap to listen';
    b.addEventListener('click', e => { e.stopPropagation(); b.remove(); this.el.tap = null; this.listen(v); }); this.box.appendChild(b); this.reveal();
  },

  /* ---------- the captions, the buttons and full screen ---------- */
  panel(){
    const add = (tag, cls, text, parent) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text) e.textContent = text; (parent || this.box).appendChild(e); return e; };
    const wrapEl = document.getElementById('canvas-wrap'); this.box = document.createElement('div'); this.box.className = 'th-ui'; wrapEl.appendChild(this.box); wrapEl.tabIndex = -1; wrapEl.style.outline = 'none';
    const line = add('div', 'th-line'), who = add('p', 'th-who', '', line), said = add('p', 'th-said', '', line), acts = add('div', 'th-acts'), bar = add('div', 'th-bar');
    const btn = (text, fn, cls, parent) => { const b = add('button', cls, text, parent || acts); b.type = 'button'; b.addEventListener('click', e => { e.stopPropagation(); fn(); }); return b; };
    this.el = { line, who, said, bar, acts, full: document.getElementById('theaterBtn'),
      hold: btn('', () => { pace.hold(!pace.paused); this.buttons(); }, 'tool-btn pb hold', bar),
      speed: btn('', () => { if(this.voice) pace.speed = { 1:1.25, 1.25:1.5, 1.5:1 }[pace.speed] || 1; else pace.setSpeed(pace.speed % 3 + 1); this.buttons(); }, 'tool-btn pb speed', bar),
      skip: btn('', () => { if(this.acting) this.skip(); else { pace.skip(); this.caption('Skipping to the end', '', 'The rest will appear as soon as it is written.', 'var(--thread)', true); this.line = null; } this.buttons(); }, 'tool-btn pb skip', bar),
      // these only show in full screen, where the page's own buttons are covered
      stop: btn('Stop', () => document.getElementById('stopBtn').click()),
      keep: btn('Keep talking', () => document.getElementById('continueLink').click(), 'main'),
      voice: btn('Add your voice', () => { this.shrink(); const i = document.getElementById('chimeInInput'); document.getElementById('chimeInRow').scrollIntoView({ block:'center' }); i.focus(); }),
      again: btn('Replay', () => this.play()) };
    this.el.dust = btn('', () => { this.setParticles(!this.particles, true); toolNote(this.particles ? 'Particles are on' : 'Particles are off'); if(typeof track === 'function') track('particles-toggled', { on: this.particles }); }, 'tool-btn dust', bar); this.el.dust.dataset.label = 'Particles'; this.el.dust.title = 'Particles'; this.el.dust.hidden = !this.plain;
    this.el.save = btn('', () => savePicture(), 'tool-btn save', bar); this.el.save.dataset.label = 'Save picture'; this.el.save.title = 'Save this conversation\u2019s picture'; this.el.save.setAttribute('aria-label', this.el.save.title);
    ['soundToggle', 'theaterBtn'].forEach(id => bar.appendChild(document.getElementById(id)));      // music and full screen live in the player bar too
    ['pointermove', 'pointerdown'].forEach(k => wrapEl.addEventListener(k, () => this.wake())); this.wake();
    const f = this.el.follow = add('button', 'th-follow', 'Follow the action'); f.type = 'button'; f.hidden = true; f.addEventListener('click', () => this.follow());
    [bar, acts].forEach(x => ['pointerup','click','wheel'].forEach(k => x.addEventListener(k, e => e.stopPropagation())));
    document.addEventListener('keydown', e => { if(e.key === 'Escape') this.shrink(); });
    const t = document.getElementById('theaterBtn'); if(t){ t.style.display = ''; t.addEventListener('click', e => { e.preventDefault(); this.big ? this.shrink() : this.expand(); }); }
    const p = document.getElementById('playLink'); if(p) p.addEventListener('click', e => { e.preventDefault(); this.play(); });
    { const x = document.getElementById('listenLink'); if(x) x.addEventListener('click', e => { e.preventDefault(); if(this.recording) this.play(this.recording); }); }
    new ResizeObserver(() => onResize()).observe(wrapEl); this.buttons();
    if(typeof invited !== 'undefined' && invited && selectedNames.includes(invited)) toolNote(invited + ' has a seat at your table');
  },
  // the show runs inside the table's own frame, next to the conversation. Full screen only happens when someone presses that button.
  //   open = the theater is directing the camera      big = it also fills the screen
  enter(){
    if(!this.ready || this.open) return; this.wake(); this.open = true; this.free = false; this.el.follow.hidden = true; introDone = true; controls.autoRotate = false;
    this.sync(); this.shot.a = this.near(this.shot.a, this.cam.a); document.documentElement.classList.add('stage-on'); document.getElementById('canvas-wrap').classList.add('directed'); this.buttons();
    this.reveal();
  },
  // phones: the table can be off screen when the talking starts. Does nothing if it's already in view
  reveal(){ if(!this.big) this.box.parentNode.scrollIntoView({ block:'nearest', behavior: REDUCED_MOTION ? 'auto' : 'smooth' }); },
  sync(){                                                                                       // start from wherever the camera is now, so nothing jumps
    const p = camera.position, T = controls.target, c = this.cam, fit = this.fit(); c.x = T.x; c.z = T.z; const dx = p.x - c.x*.4, dz = p.z - c.z*.4;
    c.a = Math.atan2(dz, dx); c.r = Math.hypot(dx, dz)/fit; c.h = p.y/fit; c.y = T.y + .75*Math.min(1, c.r/6); this.vel = {};
  },
  follow(){ if(!this.free) return; this.free = false; this.el.follow.hidden = true; this.sync(); this.shot.a = this.near(this.shot.a, this.cam.a); },
  expand(){
    if(!this.ready || this.big) return; this.big = true; this.back = window.scrollY; this.enter(); document.getElementById('canvas-wrap').classList.add('theater'); document.documentElement.classList.add('theater-on'); onResize(); this.buttons(); this.box.parentNode.focus({ preventScroll:true });
  },
  shrink(){
    if(!this.big) return; this.big = false; document.getElementById('canvas-wrap').classList.remove('theater'); document.documentElement.classList.remove('theater-on'); window.scrollTo(0, this.back || 0); onResize();
    if(!this.live && !this.ended) this.leave(); else this.buttons();                             // the show carries on in the frame
  },
  leave(){
    if(this.big){ this.big = false; document.getElementById('canvas-wrap').classList.remove('theater'); document.documentElement.classList.remove('theater-on'); window.scrollTo(0, this.back || 0); }
    if(!this.open) return; this.open = false; this.free = false; this.acting = false; this.el.follow.hidden = true;
    document.documentElement.classList.remove('stage-on'); document.getElementById('canvas-wrap').classList.remove('directed'); onResize();
    camera.position.copy(introToPos); controls.target.set(0, 0.3, 0); controls.enabled = true; controls.update(); scene.fog.near = 9; scene.fog.far = 27; lastActivity = Date.now(); this.buttons();
  },
  // replaying a finished conversation: light up the line being spoken in the panel on the right
  mark(i){
    const all = [...document.querySelectorAll('#transcript .t-entry')], e = all[i], p = document.getElementById('transcript'); all.forEach(x => x.classList.toggle('highlight', x === e));
    if(e) p.scrollTo({ top: Math.max(0, p.scrollTop + e.getBoundingClientRect().top - p.getBoundingClientRect().top - 24), behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
  },
  skip(){ const turns = fullTranscript.slice(); this.acting = false; pace.fresh();  this.mark(-1); this.memory(turns); },
  wake(){ this.awake = performance.now(); },
  buttons(){
    if(!this.el) return; const e = this.el, vis = id => { const x = document.getElementById(id); return x && x.style.display !== 'none'; }, done = !this.live && this.ended;
    const on = this.live && !pace.rush; e.hold.hidden = e.speed.hidden = e.skip.hidden = !on; e.hold.title = pace.paused ? 'Resume' : 'Pause'; e.hold.setAttribute('aria-label', e.hold.title); e.skip.title = 'Skip to the end'; e.skip.setAttribute('aria-label', e.skip.title); e.speed.title = 'Speed'; e.hold.classList.toggle('main', pace.paused); e.hold.dataset.label = pace.paused ? 'Play' : 'Pause'; e.speed.dataset.label = pace.speed + 'x speed'; e.skip.dataset.label = 'Skip'; e.hold.classList.toggle('on', pace.paused); e.speed.setAttribute('aria-label', 'Speed: ' + pace.speed + 'x'); e.stop.hidden = !this.live || this.acting; e.keep.hidden = !(done && vis('continueLink')); e.voice.hidden = !(done && vis('chimeInRow')); e.again.hidden = !(done && fullTranscript.length > 1);
    e.dust.classList.toggle('on', this.particles); e.dust.setAttribute('aria-pressed', String(this.particles)); e.dust.setAttribute('aria-label', 'Particles');
    e.save.hidden = !(done && fullTranscript.length > 1 && typeof agoraCover === 'function');
    if(e.full){ e.full.dataset.label = this.big ? 'Exit' : 'Full screen'; e.full.title = this.big ? 'Exit full screen' : 'Full screen'; e.full.setAttribute('aria-label', e.full.title); }
    { const x = document.getElementById('listenLink'); if(x) x.style.display = done && this.recording && this.recording.marks.lines.length === fullTranscript.length ? 'inline-flex' : 'none'; }
    const p = document.getElementById('playLink'); if(p) p.style.display = done && fullTranscript.filter(t => this.entry(t.name)).length > 1 ? 'inline-block' : 'none';
  },
  caption(name, tag, text, color, now, inPanel){                                                  // inPanel: the words are already showing in the conversation panel
    const e = this.el; e.line.classList.toggle('in-panel', !!inPanel); e.who.textContent = name; e.who.style.color = color || ''; if(tag){ const s = document.createElement('small'); s.textContent = tag; e.who.append(' ', s); }
    this.say(text, now);
  },
  say(text, now){
    const e = this.el; e.said.innerHTML = ''; const list = String(text || '').split(/\s+/); let n = 0; this.words = list.map((w, i) => { const s = document.createElement('span'); s.textContent = w; s.at = n; n += w.length + 1; e.said.append(i ? ' ' : '', s); return s; });
    e.line.classList.toggle('long', n > 170); if(now) requestAnimationFrame(() => this.words.forEach((s, i) => { s.style.transitionDelay = Math.min(1.2, i*.05) + 's'; s.className = 'on'; }));
  },

  /* ---------- the camera: one shot per kind of line ---------- */
  near(a, ref){ while(a - ref > Math.PI) a -= TAU; while(a - ref < -Math.PI) a += TAU; return a; },
  aim(ev){
    const m = ev.mood, S = this.shot, now = this.cam.a, big = seats.length > 12 ? 1.08 : 1;
    if(m === 'ask') Object.assign(S, { a:this.near(Math.PI/2, now), r:10.8, h:6.2, x:0, y:0.7, z:0 });
    else if(m === 'settle') Object.assign(S, { a:this.near(Math.PI/2, now), r:1.3, h:17.4, x:0, y:0, z:1.35 });
    else if(m === 'opens' || m === 'calms' || !ev.to){ const a = this.angle(ev.name), k = m === 'calms' ? 1.6 : 2.3; Object.assign(S, { a:this.near(a + Math.PI - 0.55, now), r:m === 'calms' ? 6.6 : 6.0, h:m === 'calms' ? 3.6 : 2.7, x:Math.cos(a)*k, y:1.1, z:Math.sin(a)*k }); }
    else { const a = this.angle(ev.name), b = this.angle(ev.to), across = Math.atan2(Math.cos(b)-Math.cos(a), -(Math.sin(b)-Math.sin(a))); let v = this.near(across, now); if(Math.abs(v - now) > Math.PI/2) v = this.near(across + Math.PI, now);
      Object.assign(S, { a:v, r:(m === 'agrees' ? 9.4 : 9.9)*big, h:m === 'agrees' ? 2.7 : 3.1, x:(Math.cos(a)+Math.cos(b))*.4, y:m === 'agrees' ? 2.2 : 1.75, z:(Math.sin(a)+Math.sin(b))*.4 }); }
    if(REDUCED_MOTION && m !== 'settle') Object.assign(S, { a:Math.PI/2, r:11.5, h:7, x:0, y:0.8, z:0 });
  },
  fit(){ return camera.aspect < 1.15 ? Math.min(1.75, Math.pow(1.15/camera.aspect, .8)) : 1; },
  camera(real){
    const dt = pace.paused && this.live ? 0 : real*(1 + (this.live ? pace.speed - 1 : 0)*.35);
    if(this.free && !this.big && this.live && !this.grab && !pace.paused && performance.now() - this.touched > 8000) this.follow();       // in the frame, go back to following a few seconds after the last drag
    if(this.free){ controls.enabled = true; controls.update(); return; }
    const c = this.cam, S = this.shot, d = this.dust; if(d.heat > .4 && !REDUCED_MOTION && this.particles) S.a += dt*.32*d.heat; else if(!this.ended && !this.line && !REDUCED_MOTION) S.a += dt*.06;     // circle the fire; drift while waiting
    const w = 2/(REDUCED_MOTION ? .01 : this.ended ? 1.55 : 1.15), q = w*dt, damp = 1/(1 + q + .48*q*q + .235*q*q*q);
    for(const n in c){ const off = c[n]-S[n], step = ((this.vel[n] || 0) + w*off)*dt; this.vel[n] = ((this.vel[n] || 0) - w*step)*damp; c[n] = S[n] + (off+step)*damp; }
    this.shake *= Math.exp(-dt*4); const fit = this.fit(), t = d.T, j = this.shake*.055, r = c.r*fit, h = c.h*fit;
    scene.fog.near = 12*fit + Math.max(0, c.h-8)*1.1; scene.fog.far = 27*fit + Math.max(0, c.h-8)*1.6;
    camera.position.set(c.x*.4 + Math.cos(c.a)*r + Math.sin(t*31)*j, h + Math.sin(t*37+1)*j, c.z*.4 + Math.sin(c.a)*r); controls.target.set(c.x, c.y - .75*Math.min(1, c.r/6), c.z); camera.lookAt(controls.target); controls.enabled = true;
  },

  /* ---------- every frame ---------- */
  frame(dt){
    if(!this.ready) return; { const zz = this.live && !pace.paused && performance.now() - this.awake > 3500; if(zz !== this.zz) this.box.parentNode.classList.toggle('asleep', this.zz = zz); } const d = this.dust, k = s => 1-Math.exp(-dt*s), busy = d.mode !== 'idle';
    const want = performance.now() < (this.talkUntil || 0) ? 1 : .12; d.talking += (want - d.talking)*k(4);
    const act = pace.paused && this.live ? 0 : dt*(1 + (this.live ? pace.speed - 1 : 0)*.4);          // pause freezes the dust in the air; higher speeds hurry it along
    d.update(act); if(this.plain && !this.particles) this.plain.update(act, REDUCED_MOTION); this.night.update(act, d.heat); this.drift(act);
    this.dim += ((busy ? 1 : 0) - this.dim)*k(1.2); if(window.__keyRef) window.__keyRef.intensity = .85 - .27*this.dim; if(this.sky) this.sky.copy(this.skyDay).lerp(this.skyNight, this.dim);
    if(this.open && thinkingOn && !this.line && !pace.rush){ const s = document.getElementById('askStatus').textContent; if(s && s !== this.status && d.count){ this.status = s; this.caption('The table is thinking', '', s, 'var(--thread)', true, true); } }
    // while it's directing: put the place cards away and only name the people in the exchange
    const names = this.ended ? new Set(d.marks.flatMap(m => [m.name, m.to])) : new Set(this.line ? [this.line.name, this.line.to] : []);
    for(const e of seatObjects){ const n = e.isOpen ? 'You' : seats[e.index] && seats[e.index].name, show = !this.open || this.free || names.has(n) || !this.line && !this.ended; if(e.iconSprite) e.iconSprite.material.opacity += ((this.open ? 0 : busy ? .35 : 1) - e.iconSprite.material.opacity)*k(3); if(e.labelSprite) e.labelSprite.material.opacity += ((show ? 1 : 0) - e.labelSprite.material.opacity)*k(3); }
    if(this.open){ if(dt > 1/26) this.slow++; if(++this.frames === 90){ if(this.slow > 40){ if(this.scale > .65){ this.scale *= .8; onResize(); } else d.thin(); } this.frames = this.slow = 0; } }   // struggling device: lower the sharpness, then the amount of dust
  },
  // how sharp to draw: full on a small table view, capped when full screen so the graphics card isn't asked for more than it can fill
  pixels(w, h){ return Math.min(window.devicePixelRatio || 1, 2, Math.max(.75, Math.sqrt((LITE ? 1.6e6 : 3.7e6)/(w*h))))*this.scale; },

  /* ---------- sound (sound.js): only when the visitor has turned it on ---------- */
  sfx(){ return typeof soundOn !== 'undefined' && soundOn && tableSound ? tableSound : null; },
  drift(dt){                                                                                    // a few quiet notes while someone talks, with silence between them
    const s = this.sfx(); if(!s || !this.line || performance.now() > (this.talkUntil || 0)) return;
    if((this.nextNote = (this.nextNote || 0) - dt) < 0){ this.nextNote = .7 + Math.random()*1.9; s.drift(this.line.name); }
  }
};

/* ============================================================
   THE AGORA'S PICTURES
     agoraCover(canvas, lines, seated, question)   a conversation's own dust picture, drawn by the
                                         same code the 3D table uses for its ending (dust.js)
     agoraCrack(canvas, points)          the crack of gold dust between two opponents
     agoraWriting(element, names)        faint lines of the philosophers' words, drifting behind the page
   ============================================================ */
'use strict';

const STILL = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// which way each portrait looks. Everyone not listed looks right. The page flips one when both look the same way
const LOOKS_LEFT = new Set(['Al-Ghazali','Buddha','Confucius','de Beauvoir','Emerson','Foucault','Kant','Kierkegaard','Machiavelli','Mill','Plato','Rousseau','Sartre','Socrates']);

// seated must be in the table's own order. Returns the list of marks it drew. now = draw it all at once
function agoraCover(canvas, lines, seated, question, size, now){
  const S = canvas.width = canvas.height = size || 420, g = canvas.getContext('2d'), names = seated.concat('+'), n = names.length, sum = new Float32Array(S*S*3), scale = S/2/4.75, px = v => S/2 + v*scale;
  if(typeof ConversationDust === 'undefined' || typeof guessMood === 'undefined') return;
  const who = x => x === 'You' ? '+' : x, here = x => names.includes(who(x)), angle = x => names.indexOf(who(x))/n*Math.PI*2 - Math.PI/2;
  dealColors(names); const colors = Object.assign({}, DUST_COLORS);
  // borrow the table's drawing code without its 3D parts
  const d = Object.create(ConversationDust.prototype); Object.assign(d, { angleOf:angle, random:Math.random, decks:{}, streak:0, clashes:0, count:1, U:{ fireV:{ value:0 } },
    c:{ set(h){ const v = parseInt(h.slice(1), 16); this.r = (v >> 16)/255; this.g = (v >> 8 & 255)/255; this.b = (v & 255)/255; return this; } } });
  let marks = []; lines.filter(l => here(l.speaker)).forEach((l, i) => {
    const to = l.to_speaker && here(l.to_speaker) ? l.to_speaker : null, t = { name:l.speaker, to, line:l.body }; t.mood = to || l.mood === 'calms' ? guessMood(Object.assign({ mood:l.mood }, t)) : 'opens';
    t.x = dustLook(question, i, t); marks.push(d._shape(t)); d.count++; });
  marks = marks.slice(-MARK_SLOTS);
  const P = [0,0,0,0,0,0], per = Math.round(Math.min(5200, 42000/Math.max(6, marks.length))*S*S/176400);
  const add = m => { for(let i = 0; i < per; i++){ d._grain(m, .02, P); const x = Math.round(px(P[0])), y = Math.round(px(P[1])); if(x < 1 || y < 1 || x >= S-1 || y >= S-1) continue; const k = (y*S + x)*3; for(let c = 0; c < 3; c++) sum[k+c] += P[2+c]; } };
  const step = [S/2, S/4, S/8].map(n => { const k = document.createElement('canvas'); k.width = k.height = Math.round(n); return k; }), dots = document.createElement('canvas'); dots.width = dots.height = S; const dg = dots.getContext('2d'), img = dg.createImageData(S, S);
  const paint = () => {
    for(let i = 0, j = 0; i < sum.length; i += 3, j += 4){ const r = sum[i], G = sum[i+1], b = sum[i+2], m = Math.max(r, G, b); if(!m){ img.data[j+3] = 0; continue; } const l = 1 - Math.exp(-m*.55), k = l/m, w = Math.max(0, l - .72)*1.1; img.data[j] = 255*Math.min(1, r*k*1.12 + w); img.data[j+1] = 255*Math.min(1, G*k*1.12 + w); img.data[j+2] = 255*Math.min(1, b*k*1.12 + w); img.data[j+3] = 255*Math.min(1, l*1.5); }
    dg.putImageData(img, 0, 0);
    g.globalCompositeOperation = 'source-over'; const bg = g.createRadialGradient(S/2, S/2, 10, S/2, S/2, S*.72); bg.addColorStop(0, '#20264a'); bg.addColorStop(.55, '#141931'); bg.addColorStop(1, '#0a0d1b'); g.fillStyle = bg; g.fillRect(0, 0, S, S);
    [[4.05, .75, 2.2], [3.86, .25, 1], [1.05, .22, 1]].forEach(([r, a, w]) => { g.beginPath(); g.arc(S/2, S/2, r*scale, 0, 7); g.strokeStyle = 'rgba(227,178,60,' + a*.75 + ')'; g.lineWidth = w*S/420; g.stroke(); });
    seated.forEach(x => { const a = angle(x), X = px(Math.cos(a)*4.38), Y = px(Math.sin(a)*4.38); g.beginPath(); g.arc(X, Y, S/84, 0, 7); g.fillStyle = colors[x] || '#ece8dc'; g.fill(); });
    g.globalCompositeOperation = 'lighter'; g.drawImage(dots, 0, 0);
    let from = dots; step.forEach(k => { const s = k.getContext('2d'); s.clearRect(0, 0, k.width, k.width); s.drawImage(from, 0, 0, k.width, k.width); from = k; });                      // the glow: shrink it in halves, then spread it back out
    g.imageSmoothingQuality = 'high'; g.globalAlpha = .9; g.drawImage(step[2], 0, 0, S, S); g.globalAlpha = .5; g.drawImage(step[1], 0, 0, S, S); g.globalAlpha = 1;
  };
  paint(); let i = 0;
  const all = () => { while(i < marks.length) add(marks[i++]); paint(); };
  if(now || STILL || !('IntersectionObserver' in window)){ all(); return marks; }
  // when it scrolls into view, the conversation draws itself, line by line
  const io = new IntersectionObserver(es => { if(!es.some(e => e.isIntersecting)) return; io.disconnect(); const step = () => { if(i >= marks.length) return; add(marks[i++]); paint(); setTimeout(step, 90); }; step(); }, { rootMargin:'0px 0px -40px' });
  io.observe(canvas); return marks;
}

// points = the zigzag, as [x, y] from 0 to 1. Call again after the box changes size
function agoraCrack(canvas, getPoints){
  const g = canvas.getContext('2d'), N = 620, grains = Array.from({ length:N }, () => ({ p:Math.random(), o:(Math.random() + Math.random() + Math.random() - 1.5)*.7, v:.012 + Math.random()*.03, t:Math.random()*7, s:.6 + Math.random()*1.5 }));
  let W = 0, H = 0, on = true, last = 0;
  const size = () => { const r = canvas.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; canvas.width = W*k; canvas.height = H*k; g.setTransform(k, 0, 0, k, 0, 0); };
  const at = (P, t) => { const f = Math.min(P.length - 1.0001, t*(P.length - 1)), i = Math.floor(f), u = f - i; return [(P[i][0] + (P[i+1][0] - P[i][0])*u)*W, (P[i][1] + (P[i+1][1] - P[i][1])*u)*H]; };
  const draw = now => {
    const P = getPoints(), tall = Math.abs(P[P.length-1][1] - P[0][1]) > .5; g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    [[16, .05], [7, .1], [1.6, .9]].forEach(([w, a]) => { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0]*W, p[1]*H)); g.lineWidth = w; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,206,110,' + a*(.85 + .15*Math.sin(now/700)) + ')'; g.stroke(); });
    grains.forEach(q => { const [x, y] = at(P, q.p), k = 26 + 16*Math.sin(now/1900 + q.t), a = .35 + .65*Math.abs(Math.sin(now/900 + q.t)); g.fillStyle = 'rgba(255,' + (190 + q.s*30 | 0) + ',120,' + a + ')'; g.fillRect(x + (tall ? q.o*k : 0), y + (tall ? 0 : q.o*k), q.s, q.s); });
  };
  const loop = now => { if(!on) return; const dt = Math.min(.05, (now - last)/1000); last = now; grains.forEach(q => { q.p -= q.v*dt*2; if(q.p < 0) q.p += 1; }); draw(now); requestAnimationFrame(loop); };
  new ResizeObserver(() => { size(); if(STILL) draw(0); }).observe(canvas); size();
  if(STILL){ draw(0); return; }
  new IntersectionObserver(es => { const v = es[es.length-1].isIntersecting; if(v && !on){ on = true; requestAnimationFrame(loop); } on = v; }).observe(canvas); requestAnimationFrame(loop);
}

function agoraWriting(box, phrases){
  const rows = 9, pickN = i => Array.from({ length:12 }, (_, k) => phrases[(i*5 + k*3) % phrases.length]).join('\u2003\u2003');
  for(let i = 0; i < rows; i++){ const p = document.createElement('p'); p.textContent = pickN(i) + '\u2003\u2003' + pickN(i); p.style.animationDuration = 190 + (i*37 % 90) + 's'; if(i % 2) p.style.animationDirection = 'reverse'; box.appendChild(p); }
}

// ---------- back to the top: a round button that shows up once you're well down a long page ----------
(() => {
  if(!document.getElementById('writing')) return;                         // only the Agora and the Philosophers page, not the table
  const b = document.createElement('button'); b.type = 'button'; b.className = 'to-top'; b.setAttribute('aria-label', 'Back to the top'); b.title = 'Back to the top';
  b.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  b.onclick = () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const look = () => b.classList.toggle('on', window.scrollY > window.innerHeight * 1.2);
  window.addEventListener('scroll', look, { passive: true }); document.body.appendChild(b); look();
})();

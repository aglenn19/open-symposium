/* ============================================================
   CONVERSATION DUST  (version 2: runs on the graphics card)
   One animation that shows a conversation, whatever the topic.

   HOW IT WORKS, IN PLAIN ENGLISH
   - "Air" dust acts out the line being spoken now. Every grain has a
     fixed place in every shape (arc, clash, spiral, braid...). When the
     line changes, each grain glides from its place in the old shape to
     its place in the new one, easing out and easing in.
   - "Table" dust is the memory. Each finished line leaves a mark that
     draws itself once and then stays put.
   - The graphics card works out where every air grain is, so the
     computer itself has almost nothing to do and motion stays smooth.
   - The dust never looks at the topic. For each line it only needs:
       name  who is speaking                     (your site already has this)
       to    who they're answering, or null      (your site already has this)
       mood  opens | replies | disagrees | calms | agrees   (the one new thing)

   - No two lines look the same. Each mood has up to seven different
     shapes, and the one you get is drawn from a shuffled deck, with its
     size, twist and direction changed a little every time.

   HOW TO USE IT
     const dust = new ConversationDust(scene, { count, tableY, angleOf });
     dust.ask();                      // a question lands
     dust.say({ name, to, mood });    // a philosopher speaks
     dust.again();                    // they're still talking: same line, new shape
     dust.settle();                   // the debate ends
     dust.update(dt);                 // call every frame
   ============================================================ */
'use strict';

const TAU = Math.PI * 2;
const DUST_COLORS = {                       // who has which color of dust. The regulars keep these; everyone else is dealt one that's free (see dealColors)
  'Socrates':'#f3ecff', 'de Beauvoir':'#ff9a1f', 'Lao Tzu':'#3cb4f0', 'Nietzsche':'#ff5f4d',
  'Heraclitus':'#a98bff', 'Camus':'#8fe07a', 'Diogenes':'#ff8fc0', 'Alan Watts':'#45d6b0', 'You':'#ffe08a', '+':'#ffe08a'
};
const COLOR_DECK = ['#f3ecff','#ff9a1f','#3cb4f0','#ff5f4d','#a98bff','#8fe07a','#ff8fc0','#45d6b0','#ffd84d','#7f9bff','#ff7a3c','#b8f0ff','#d9ff7a','#e07bff'];
// give everyone seated a color nobody else at this table has (colors only repeat past 14 people)
const FIXED_COLORS = Object.assign({}, DUST_COLORS);
function dealColors(names){
  const used = new Set(names.map(n => FIXED_COLORS[n]).filter(Boolean)); let k = 0;
  names.forEach(n => { if(FIXED_COLORS[n]) return; const free = COLOR_DECK.find(c => !used.has(c)); const c = free || COLOR_DECK[k++ % COLOR_DECK.length]; used.add(c); DUST_COLORS[n] = c; });
}
const MARK_SLOTS = 24;                      // how many lines the table can remember at once
const SHAPES = { ask:4, opens:7, replies:7, disagrees:7, calms:7, agrees:7, fire:5 };   // how many different looks each mood has
// every conversation has its own picture, like a snowflake. The question, the order and the words decide each line's look,
// so the table, the replays and the covers in the Agora always draw the same one
function dustRandom(text){ let h = 2166136261; for(const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h += 0x6D2B79F5; let t = Math.imul(h ^ h >>> 15, 1 | h); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function dustLook(question, i, line){ const r = dustRandom(String(question || '').trim().slice(0, 200) + '|' + i + '|' + line.name + '|' + (line.name === 'You' ? '' : String(line.line).slice(0, 40))); r(); return [Math.floor(r()*SHAPES[line.mood]), r(), r(), r()]; }
const MODE = { idle:0, ask:1, opens:2, replies:3, disagrees:4, calms:5, agrees:6, settle:7 };

/* ---------- the program the graphics card runs for every grain ---------- */
const DUST_VERTEX = `
attribute vec4 r;       // four fixed random numbers per grain
attribute vec4 g;       // one more, plus three "how far off center" numbers that give each stream its softness
attribute vec3 mark;    // where this grain ends up in the final picture
attribute vec3 markC;
uniform float T, Y, px, talk, heat, kick, grain, soft;
uniform float mode[3], age[3];          // [0] the shape now, [1] the one before, [2] the one before that
uniform vec3 A[3], B[3], CA[3], CB[3];  // speaker and listener: x, z, angle; and their colors
uniform vec2 M[3], S[3];                // meeting point, center of a calm spiral
uniform vec4 X[3];                      // which look this line got, and three random dials for it
uniform float fireV;                    // which look the fire got
varying vec3 vC;
const float TAU = 6.2831853;
float ease(float x){ x = clamp(x, 0., 1.); return x*x*x*(x*(x*6.-15.)+10.); }
float ends(float s, float w){ return smoothstep(0., w, s)*smoothstep(1., 1.-w, s); }   // fade in and out at both ends of a stream

void voice(int k, float reach, float tall, out vec3 p, out vec3 c){                     // dust rising like a sound wave
  float n = 46., u = floor(r.x*n)/(n-1.)-.5, w = cos(u*3.14159);
  float amp = .03 + talk*w*(.16 + .84*abs(sin(u*29. + T*2.7)*cos(u*11. - T*1.9)));
  float a = A[k].z + u*reach + g.w*.0035, R = 3.18 + g.y*.014 - .22*w*step(1., tall);
  p = vec3(cos(a)*R, Y + amp*tall*r.y + .01, sin(a)*R); c = CA[k]*(.42 + .5*r.y);
}

float hash(float n){ return fract(sin(n*91.7)*4375.5); }
vec3 star(float i){ float z = fract(i*.618)*2.-1., a = i*2.399; return vec3(sqrt(1.-z*z)*cos(a)*1.35, z*.85, sqrt(1.-z*z)*sin(a)*1.35)*(.75 + .3*hash(i)); }
void shape(int k, out vec3 p, out vec3 c){
  float m = mode[k], t = age[k]; vec3 P, Q; c = vec3(0.);
  if(m < .5){                                                // nobody speaking: a few motes
    float a = r.x*TAU + T*.04, R = sqrt(r.y)*4.; p = vec3(cos(a)*R, Y + .1 + r.z*1.3 + sin(T*.5 + r.w*20.)*.08, sin(a)*R); c = vec3(.9,.9,1.)*.05*step(r.w, .06);
  } else if(m < 1.5 && X[k].x > .5 && r.w < .62){            // THE QUESTION, other ways: a question mark, scattered drops, a whirlpool
    if(X[k].x < 1.5){ float s = r.x, grow = ease(t/2.4)*1.05; vec2 q; if(r.w < .06) q = vec2(0., -1.5) + g.yz*.09;
        else if(s < .74){ float a = mix(2.9, -1.05, s/.74); q = vec2(cos(a), sin(a))*.62; } else { float u = (s-.74)/.26; q = mix(vec2(.31, -.54), vec2(0., -1.12), sin(u*1.5708)); q.x *= 1.-u*.2; }
        float sp = sin(T*.5)*.35; p = vec3((q.x + g.y*.035)*cos(sp), Y + 3.75 + q.y + g.z*.035 + sin(T*.8)*.05, (q.x)*sin(sp) + g.w*.04); c = vec3(.92,.94,1.)*.95*step(r.w < .06 ? .8 : s, grow); }
    else if(X[k].x < 2.5){ float id = floor(r.w*22.), aa = id*2.399, D = 1. + 2.6*sqrt(hash(id)), f = fract(r.x + T*.16 + hash(id+3.)), a = r.y*TAU; vec2 o = vec2(cos(aa), sin(aa))*D;
        if(r.z < .1){ float d = fract(T*.5 + hash(id)); p = vec3(o.x + g.y*.02, Y + (1.-d)*3.5 + r.x*.5, o.y + g.z*.02); c = vec3(.85,.9,1.)*.8*ends(d,.15); }
        else { float R = .04 + f*.85; p = vec3(o.x + cos(a)*R, Y + .02, o.y + sin(a)*R); c = vec3(.88,.92,1.)*.8*(1.-f)*(1.-f)*ease(t/1.5); } }
    else { float f = fract(r.x + T*.06), arm = floor(r.y*5.)/5.*TAU, R = .65 + f*3.5 + g.y*.05, a = arm + f*5.5 - T*.55; p = vec3(cos(a)*R, Y + .05 + (1.-f)*(1.-f)*1.3*r.z*ease(t/2.), sin(a)*R); c = vec3(.88,.92,1.)*.85*ends(f,.12)*ease(t/1.6); }
  } else if(m < 1.5){                                        // a question drops in, rings roll out
    if(r.w < .12){ float f = fract(r.x + T*.42), w = .05 + (1.-f)*.12; p = vec3(g.y*w, 7.5 - f*5.7, g.z*w); c = vec3(.93,.94,1.)*1.1*ends(f,.12)*smoothstep(4., 2.6, t); }
    else { float f = fract(floor(r.x*5.)/5. + t*.17), R = .62 + f*3.55 + g.y*.026, a = r.y*TAU;
      p = vec3(cos(a)*R, Y + .02 + sin(f*3.14159)*.1*(1.-r.z), sin(a)*R); c = vec3(.9,.92,1.)*.85*smoothstep(0.,.1,f)*(1.-f)*ease(t/1.4); }
  } else if(m < 2.5){                                        // SPEAKS: sound wave, opening flower, or a humming sphere
    vec3 dir = vec3(cos(A[k].z), 0., sin(A[k].z)); float V = X[k].x;
    if(V < .5) voice(k, 1.1 + X[k].y*.5, 1.4 + X[k].z*.7, p, c);
    else if(V < 1.5){ float n = floor(5. + X[k].y*4.), a = r.x*TAU, layer = floor(r.w*3.), pet = pow(abs(cos(a*n*.5)), .55), q = sqrt(r.y), open = ease((t-.2)/2.2)*(.86 + .14*sin(T*1.6 + layer));
      float R = q*pet*(1.25 - layer*.3)*mix(.25, 1., open), aa = a + layer*.45 + T*.12; p = dir*2.35 + vec3(cos(aa)*R, Y + .1 + q*q*(.35 + layer*.38)*mix(1.8, 1., open) + layer*.05 + g.w*.012, sin(aa)*R); c = CA[k]*(.2 + .5*q)*(.7 + .3*talk); }
    else if(V > 2.5){ vec3 tn = vec3(-dir.z, 0., dir.x), up = vec3(0.,1.,0.), at = dir*2.35 + up*Y; float grow = ease((t-.1)/2.);
      if(V < 3.5){ float R = sqrt(r.x)*1.2, a = floor(r.y*2.)*3.1416 + R*3.7 - T*.7 + g.y*(.2 + .3*r.z); vec3 q = tn*cos(a)*R + dir*sin(a)*R; p = at + up*(1.55 + sin(a)*R*.55 + g.z*.05) + q*grow; c = CA[k]*(1.15 - R*.7)*(.7 + .4*talk); }          // a small galaxy
      else if(V < 4.5){ float x, y, z = r.w < .5 ? -.28 : .28;                                                                                                            // a temple
        if(r.z < .6){ float id = floor(r.x*6.); x = (id/5.-.5)*1.6 + (floor(hash(r.x*77.)*4.)/3.-.5)*.13; y = .16 + r.y*1.02; } else if(r.z < .74){ float st = floor(r.y*3.); x = (r.x-.5)*(2.15 - st*.12); y = st*.055; }
        else if(r.z < .84){ x = (r.x-.5)*1.86; y = 1.2 + floor(r.y*3.)*.05; } else { x = (r.x-.5)*2.; y = 1.33 + (r.y < .7 ? (1.-abs(r.x*2.-1.))*.46 : 0.); }
        p = at + tn*(x + g.y*.006) + dir*z + up*(y*grow + .05 + g.z*.006); c = CA[k]*(.55 + .25*talk)*step(y, grow*2.); }
      else if(V < 5.5){ float th = r.x*TAU, R = (exp(sin(th)) - 2.*cos(4.*th))*.3*(r.y < .55 ? 1. : sqrt(r.z)), x = R*cos(th), f = .08 + .62*abs(sin(T*1.7)); vec3 d2 = normalize(dir - tn*.6), t2 = normalize(tn + dir*.6);                 // a butterfly: in Greek, psyche means both butterfly and soul
        p = at + t2*x*cos(f) - d2*abs(x)*sin(f) + up*(1.45 + R*sin(th) + sin(T*1.7)*.1) + g.yzw*.008; p = mix(at, p, grow); c = CA[k]*(r.y < .55 ? .8 : .4)*(.8 + .3*talk); }
      else { float h = r.x, wide = h < .3 ? sin(h/.3*1.5708) : pow(cos((h-.3)/.7*1.5708), 1.25), R = .5*wide*sqrt(r.z)*(1. + .25*talk), a = r.y*TAU; p = at + up*(.25 + h*1.95*grow) + tn*(cos(a)*R + sin(h*4. - T*3.)*.13*h) + dir*(sin(a)*R + cos(h*3. - T*2.3)*.09*h); c = mix(CA[k], vec3(1.,.8,.45), .35)*(.5 + .45*sin(h*16. - T*6.)*sin(h*7. - T*3.7)); }   // a single flame
    }
    else { float z = r.x*2.-1., a = r.y*TAU + T*.35, rr = sqrt(1.-z*z), hum = 1. + (.05 + .2*talk)*sin(z*(9. + X[k].y*8.) + T*3.)*cos(floor(4. + X[k].z*4.)*a - T*1.5);
      if(r.w < .12){ float s = r.x; p = dir*mix(3.4, 2.4, s) + vec3(g.y*.03, Y + s*s*1.0, g.z*.03); c = CA[k]*.6*ends(s,.1); }
      else { p = dir*2.3 + vec3(0., Y + 1.75, 0.) + vec3(rr*cos(a), z, rr*sin(a))*.78*hum*ease((t-.1)/1.6); c = CA[k]*(.5 + .5*step(.9, fract(z*8.+a)))*(.7 + .4*talk); } }
  } else if(m < 3.5){                                        // an arc that lands at the other person's seat
    if(r.w < .16) voice(k, .75, .8, p, c);
    else if(r.w < .26){ float f = fract(r.x + T*.34), a = r.y*TAU, R = .06 + f*.72; p = vec3(B[k].x + cos(a)*R, Y + .02, B[k].y + sin(a)*R); c = CA[k]*.9*(1.-f)*smoothstep(0.,.15,f)*smoothstep(1.5, 2.2, t); }
    else { float s0 = fract(r.x + T*.13), head = ease((t-.35)/1.5)*1.04, s = min(s0, head), arch = sin(s*3.14159);
      vec2 d = B[k].xy - A[k].xy, h = vec2(-d.y, d.x)/6.9; float st = floor(r.y*5.)/5.*TAU, tw = s*(5. + X[k].y*7.) + st + T*.7, V = X[k].x, side = X[k].w < .5 ? -1. : 1.;
      vec2 q = mix(A[k].xy, B[k].xy, s) + g.yz*.026*(V > 3.5 && V < 4.5 ? .2 : 1.); float tall = (1.2 + X[k].z*.8) + .26*length(d), y;
      if(V < .5){ q += h*sin(tw)*.13*arch; y = arch*tall + cos(tw)*.1*arch; }                                          // one tall arc
      else if(V < 1.5){ float b = floor(r.y*3.)-1.; q += h*(b*1.5*arch + sin(tw)*.05); y = arch*(tall - abs(b)*.75) + cos(tw)*.05; }   // splits in three and rejoins
      else if(V < 2.5){ float hop = floor(3. + X[k].y*2.); q += h*side*1.45*arch; y = abs(sin(s*3.14159*hop))*(1.5 - .75*s)*min(1., arch*3.) + .03; }   // skips across like a stone
      else if(V > 3.5 && V < 4.5){ float id = floor(r.y*30.), u = r.x*2.-1.; s0 = fract(hash(id) + T*.11); s = min(s0, head); arch = sin(s*3.14159); vec2 fw = d/max(length(d),.1), sd = vec2(-fw.y, fw.x);      // a flock of birds
        float flap = sin(T*8. + id*1.7); q = mix(A[k].xy, B[k].xy, s) + sd*((hash(id+5.)-.5)*1.7*arch + u*.27) - fw*(abs(u)*.15 + (r.z-.5)*.05*(1.-abs(u))); y = arch*tall*(.8 + .3*hash(id+9.)) + abs(u)*.2*flap + .1; }
      else if(V > 4.5 && V < 5.5){ s0 = r.x; s = min(s0, head); arch = sin(s*3.14159); float deck = .62*min(1., arch*3.5), top2 = arch*(tall*.8 + .3); q = mix(A[k].xy, B[k].xy, s) + h*side*1.35*arch;                       // a bridge building itself
        if(r.y < .34) y = top2; else if(r.y < .62){ y = deck + floor(r.z*2.)*.07; } else { float s2 = (floor(s0*24.)+.5)/24.; s0 = s2; s = min(s2, head); arch = sin(s*3.14159); q = mix(A[k].xy, B[k].xy, s) + h*side*1.35*arch; y = mix(.62*min(1.,arch*3.5), arch*(tall*.8+.3), r.z); } }
      else if(V > 5.5){ float id = floor(r.y*4.), tail = r.x*r.x*.34; s0 = max(0., fract(id/4. + T*.17) - tail); s = min(s0, head); arch = sin(s*3.14159); q = mix(A[k].xy, B[k].xy, s) + h*(id-1.5)*.75*arch + g.yz*tail*.3; y = arch*(tall*(.75 + .12*id)) + g.w*tail*.3; }    // comets with long tails
      else { float a = mix(A[k].z, B[k].z, s), R = 3.6 + cos(tw*1.6)*.22*arch; q = vec2(cos(a), sin(a))*R + g.yz*.022; y = .28*arch + sin(tw*1.6)*.22*arch + arch*.35; }      // runs around the rim, coiling
      p = vec3(q.x, Y + y + g.w*.026, q.y); c = CA[k]*.8*ends(s0,.05)*mix(.04, 1., step(s0, head)); }
  } else if(m < 4.5){                                        // two streams meet and burst
    bool mine = r.y < .5; vec2 from = mine ? A[k].xy : B[k].xy, mid = M[k]*.5; vec3 col = mine ? CA[k] : CB[k];
    if(r.w < .13) voice(k, .75, .8, p, c);
    else if(r.z < .56){ float s0 = fract(r.x + T*.27), head = ease((t-.3)/.75)*1.04, s = min(s0, head); float tw = s*7. + floor(r.w*9.)*2.1 + T*.8;
      vec2 q = mix(from, mid, s); p = vec3(q.x + g.y*.03 + sin(tw)*.05*(1.-s), Y + sin(s*1.5708)*2.4 + g.w*.03 + cos(tw)*.05*(1.-s), q.y + g.z*.03); c = col*.82*smoothstep(0.,.05,s0)*mix(.04, 1., step(s0, head)); }
    else { float f = fract(r.x + T*.3), a = floor(r.w*61.)*2.399 + g.y*.05, el = g.z*1.1 + .2, sp = (.7 + 1.5*fract(r.w*61.))*(1. + kick*.35), o = 1.-(1.-f)*(1.-f);
      float V = X[k].x; vec3 q;
      if(V < .5) q = vec3(cos(a)*sp*o, el*sp*o - 1.5*f*f, sin(a)*sp*o);                                              // a firework
      else if(V < 1.5){ float R = o*(2.5 + .35*fract(r.w*61.)) , aa = r.w*TAU*7.; q = vec3(cos(aa)*R, g.z*.05 + sin(aa*3. + T)*.12*o, sin(aa)*R); }        // a flat shockwave
      else if(V < 2.5) q = vec3(cos(a)*sp*f*.75, (2.3 + el*.5)*f - (3.6 + el*.4)*f*f, sin(a)*sp*f*.75);                                 // a fountain
      else if(V > 3.5 && V < 4.5){ float id = floor(r.w*10.), beat = floor(T*2.2 + id*.37), aa = id*2.399 + beat, u = r.x, R = u*(1.1 + hash(id+beat)*1.1);                                                       // lightning striking the table
        q = vec3(cos(aa)*R, -2.35*u, sin(aa)*R) + vec3(sin(floor(u*9.)*7.1 + beat), 0., cos(floor(u*9.)*5.3 + beat))*.13*sin(u*3.1416) + g.yzw*.012; f = .05 + .75*fract(T*2.2 + id*.37); }
      else if(V > 4.5 && V < 5.5){ f = fract(r.x - T*.22); float R = .32 + f*f*2.1, aa = r.w*TAU*13. + 3.4/sqrt(R) + T*2.2; vec2 w2 = vec2(cos(aa), sin(aa))*R; q = vec3(w2.x, w2.x*.38 + g.z*.05*R, w2.y); if(r.y < .07) q = normalize(g.yzw + .001)*.3; f = f*.8 + .05; }       // a black hole pulling everything in
      else if(V > 5.5){ f = fract(floor(r.x*2.)/2. + T*.36 + g.y*.012); o = 1.-(1.-f)*(1.-f); float aa = r.w*TAU*9. + T*(mine ? .9 : -.9), R = .1 + o*2.2; vec2 w2 = vec2(cos(aa), sin(aa))*R; q = mine ? vec3(w2.x, w2.x*.75, w2.y) : vec3(w2.x, -w2.x*.75, w2.y); q += g.yzw*.03; }                                                               // two rings crossing like blades
      else { float id = floor(r.w*(11. + floor(X[k].y*6.))), z = fract(id*.618)*1.5-.45, aa = id*2.399 + X[k].z*6.; vec3 n = normalize(vec3(cos(aa), z, sin(aa))); q = n*o*(1.5 + fract(id*.37)*1.3) + vec3(g.y,g.z,g.w)*.018; }   // splinters
      p = vec3(mid.x, Y + 2.4, mid.y) + q; p.y = max(p.y, Y); c = mix(col, vec3(1.,.86,.6), .35)*(1.3 + kick*1.6)*(1.-f)*(1.-f)*smoothstep(0.,.05,f)*smoothstep(.95, 1.25, t); }
  } else if(m < 5.5){                                        // one slow spiral, lying almost flat
    if(r.w < .1) voice(k, .75, .8, p, c);
    else if(r.w < .18){ float s = r.x; vec2 q = mix(A[k].xy, S[k], s) + g.yz*.022; p = vec3(q.x, Y + sin(s*3.14159)*.5 + g.w*.02, q.y); c = CA[k]*.7*ends(s,.08); }
    else if(X[k].x > 5.5){ float a = r.x*TAU, R = sqrt(r.y)*4.05; vec2 o = vec2(cos(a), sin(a))*R; float wv = sin(o.x*1.7 + T*.9)*.5 + sin(o.y*2.3 - T*.7 + o.x)*.5; p = vec3(o.x, Y + .16 + wv*.2, o.y); c = CA[k]*1.7*pow(.5 + .5*wv, 2.2)*ease(t/2.5); }        // a quiet sea across the whole table
    else if(X[k].x > 4.5){ vec3 C = vec3(S[k].x, Y + .5 + 1.35*ease(t/3.), S[k].y); if(r.w > .84){ float a = r.y*TAU, R = sqrt(r.x); p = vec3(S[k].x + cos(a)*R*.75, Y + .02, S[k].y + sin(a)*R*.75); c = CA[k]*.45*(1.-R)*(.6 + .4*sin(R*30. - T*2.)); }        // a crescent moon and its reflection
      else { float z = r.x*2.-1., a = r.y*TAU; vec3 n = vec3(sqrt(1.-z*z)*cos(a), z, sqrt(1.-z*z)*sin(a)); vec3 L2 = normalize(vec3(-sin(A[k].z), .35, cos(A[k].z))); p = C + n*.66; c = CA[k]*1.1*(.05 + smoothstep(.15, .95, dot(n, L2))*(.75 + .25*sin(n.x*9.)*sin(n.y*11.)*sin(n.z*7.))); } }
    else if(X[k].x > 3.5){ float a = r.x*TAU, layer = floor(r.w*4.), q = sqrt(r.y), pet = pow(abs(cos(a*4.)), .7), open = mix(.35, 1., ease((t - layer*.3)/2.6)), R = q*pet*(1.15 - layer*.2)*open, aa = a + layer*.39 + T*.05; vec2 o = S[k]*1.03 + vec2(cos(aa), sin(aa))*R;       // a lotus opening
      p = vec3(o.x, Y + .1 + sin(T*.7)*.03 + q*q*(.12 + layer*.2)*(1.6-open*.6) + layer*.02, o.y); c = CA[k]*(.25 + .75*smoothstep(.55, 1., q)); }
    else if(X[k].x > 2.5){ float f = fract(r.x + T*.07), a = r.y*TAU, R = sqrt(r.z)*3.9; p = vec3(cos(a)*R + sin(T*.6 + r.w*30.)*.12, mix(Y + 3.4, Y, f), sin(a)*R + cos(T*.5 + r.w*20.)*.12); c = CA[k]*.9*ends(f,.12)*ease(t/2.)*step(r.w, .45); }   // slow snow over the whole table
    else if(X[k].x > 1.5){ float s = r.x, head = ease((t-.3)/3.2)*.93, a = s*TAU + A[k].z + X[k].y*6., w = (.05 + .16*sin(s*3.14159))*(.6 + .4*sin(s*23.)); vec2 o = S[k]*.98 + vec2(cos(a), sin(a))*(1.12 + g.y*w);   // one brushed circle, left open
      p = vec3(o.x, Y + .35 + .22*sin(a + T*.5) + g.z*.02, o.y); c = CA[k]*1.1*smoothstep(head+.01, head-.02, s)*smoothstep(0.,.02,s); }
    else if(X[k].x > .5){ float f = fract(floor(r.x*5.)/5. + t*.085), a = r.y*TAU; vec2 o = S[k] + vec2(cos(a), sin(a))*(.05 + f*1.75 + g.y*.018); float dd = length(o); o *= max(1., .68/max(dd,.01));   // rings on still water
      p = vec3(o.x, Y + .04 + .05*sin(f*20.), o.y); c = CA[k]*1.0*(1.-f)*smoothstep(0.,.08,f); }
    else { float q = sqrt(r.x), a = q*3.4*TAU + A[k].z - T*.28, R = q*1.5*ease(t/3.) + g.y*.016; vec2 o = S[k] + vec2(cos(a), sin(a))*R; float d = length(o); o *= max(1., .68/max(d,.01));
      p = vec3(o.x, Y + .05 + sin(q*9. - T*.9)*.03 + g.z*.012, o.y); c = CA[k]*.95*smoothstep(1., .93, q); }
  } else if(m < 6.5){                                        // the same two streams climb as one braid
    bool mine = r.y < .5; vec3 F = mine ? A[k] : B[k]; vec3 col = mine ? CA[k] : CB[k];
    float s0 = fract(r.x + T*.075), head = ease((t-.3)/2.9)*1.04, s = min(s0, head), up = clamp((s-.36)/.64, 0., 1.), inn = ease(s/.4);
    float a = F.z + up*(1.8 + X[k].y*1.4)*(X[k].z < .5 ? -1. : 1.)*TAU, R = mix(3.45, .62*(1.-.32*up), inn) + (floor(r.z*3.)-1.)*.045;
    float V = X[k].x; vec3 ax = normalize(vec3(B[k].x-A[k].x, 0., B[k].y-A[k].y) + .001);
    if(V > .5 && r.w > .24){ float grow = ease((t-1.1)/2.8);
      if(V < 1.5){ float id = floor(r.x*15.), u = r.y, br = .28, z; float aa = id*2.399 + X[k].y*6.; vec3 q;                       // a tree
          if(r.z < .16) q = vec3(sin(u*4.)*.05, u*.95, cos(u*3.)*.05) + g.yzw*.03;
          else { float len = .75 + fract(id*.618)*.85, up2 = .35 + fract(id*.37)*.6; u = r.z < .62 ? u : 1.; vec3 leaf = r.z < .62 ? g.yzw*.018 : g.yzw*.27; q = vec3(cos(aa)*len*u, br + up2*.9 + (up2*1.1)*u*(1.6-u*.7), sin(aa)*len*u) + leaf; q.x += sin(T*.7 + id)*.04*u; }
          p = vec3(0., Y + 1.85, 0.) + q*grow; bool left = fract(id*.5) < .25; c = (left ? CA[k] : CB[k])*.6*grow; return; }
      if(V < 2.5){ float s = r.x*TAU + T*.45, dn = 1. + sin(s)*sin(s); vec3 q = ax*(cos(s)*2.1/dn) + vec3(0., sin(s)*cos(s)*1.5/dn, 0.) + g.yzw*.035;                  // a figure eight
          p = vec3(0., Y + 2.95, 0.) + q*mix(.15, 1., grow); c = mix(CB[k], CA[k], smoothstep(.25, -.25, cos(s)))*.9*grow; return; }
      if(V > 3.5){ vec3 q, sd = vec3(-ax.z, 0., ax.x), up3 = vec3(0.,1.,0.); vec3 col3;
        if(V < 4.5){ float a = r.x*TAU + T*.35; bool one = r.y < .5; vec3 e2 = one ? normalize(up3 + sd*.75) : normalize(up3 - sd*.75); q = ax*((one ? -.46 : .46) + cos(a)*.88) + e2*sin(a)*.88 + g.yzw*.035; col3 = one ? CA[k] : CB[k]; }                                                       // two rings, linked
        else if(V < 5.5){ float a = r.x*TAU + T*.18; q = (ax*(sin(a) + 2.*sin(2.*a)) + up3*(cos(a) - 2.*cos(2.*a)) + sd*(-sin(3.*a)))*.36 + g.yzw*.035; col3 = mix(CA[k], CB[k], smoothstep(-.3, .3, sin(r.x*TAU*1.5 + T*.4))); }                                 // one knot
        else { float i = floor(r.x*13.), j = r.y < .62 ? mod(i+1., 13.) : mod(i+5., 13.); q = r.z < .4 ? star(i) + g.yzw*.05*r.w : mix(star(i), star(j), r.w); col3 = (mod(i, 2.) < 1. ? CA[k] : CB[k])*(r.z < .4 ? 1.5 : .45); float cs = cos(T*.2), sn = sin(T*.2); q.xz = mat2(cs, -sn, sn, cs)*q.xz; }   // a constellation
        p = vec3(0., Y + 3., 0.) + q*mix(.1, 1., grow); c = col3*.85*grow; return; }
      float z = r.x*2.-1., la = (floor((z*.5+.5)*13.)+.5)/13.*2.-1., aa = r.y*TAU, rr = sqrt(1.-la*la); vec3 q = r.z < .6 ? vec3(rr*cos(aa), la, rr*sin(aa)) : vec3(sqrt(1.-z*z)*cos(floor(r.y*12.)/12.*TAU), z, sqrt(1.-z*z)*sin(floor(r.y*12.)/12.*TAU));   // one shared world
      float sp2 = T*.4; bool west = cos(atan(q.z, q.x)) > 0.; q.xz = mat2(cos(sp2), -sin(sp2), sin(sp2), cos(sp2))*q.xz; p = vec3(0., Y + 2.9, 0.) + (q*.95 + g.yzw*.012)*grow; c = (west ? CA[k] : CB[k])*.85*grow; return; }
    if(V > .5) up = 0.;
    p = vec3(cos(a)*R + g.y*.022, Y + mix(0., 1.75, inn) + up*2.1 + g.w*.022, sin(a)*R + g.z*.022); c = col*.9*smoothstep(0.,.04,s0)*(1.-smoothstep(.86, 1., s0))*mix(.04, 1., step(s0, head))*(V > .5 ? 1.-smoothstep(.34, .4, s0) : 1.);
  } else { p = mark; c = markC; }                            // the final picture
}

// 0 = still in the old shape, 1 = arrived. Grains leave a moment apart, so a shape pours instead of snapping
float glide(int k){ bool last = mode[k] > 6.5; return ease((age[k] - r.w*(last ? 1.5 : .45))/(last ? 2.6 : 1.25)); }

void main(){
  vec3 p, c, p1, c1; shape(2, p, c);
  shape(1, p1, c1); float e = glide(1); p = mix(p, p1, e); c = mix(c, c1, e);
  shape(0, p1, c1); e = glide(0); float mid = sin(e*3.14159);
  p = mix(p, p1, e) + mid*vec3(sin(r.x*TAU)*.22, .3 + .25*r.z, cos(r.x*TAU)*.22);   // travel in a gentle arc, not a straight line
  c = mix(c, c1, e)*(1. - .55*mid);
  // the firestorm: four ribbons of ember winding upward, with loose embers between them. Grains join one by one as the heat rises
  float w = step(g.x, .84)*ease((heat*1.35 - r.w)/.35);
  if(w > 0.){ float loose = step(.62, r.y), h = r.x, a = h*12.5 + floor(r.y/.62*4.)/4.*TAU + T*1.35 + loose*(r.y*97. + T*.25), R = 1. + h*2.3 + g.y*(.05 + .1*loose) + sin(T*.9 + h*6.)*.08;
    vec3 f = vec3(cos(a)*R, Y + .12 + h*3.05*(.35 + .65*heat) + g.z*(.045 + .12*loose), sin(a)*R);
    if(fireV > 3.5){ float id = floor(r.y*46.), n2 = floor(T*.55 + hash(id)), ff = fract(T*.55 + hash(id)), aa = hash(id + n2*3.1)*TAU, Rr = 3.9*sqrt(hash(id*1.7 + n2)), tail = r.x*r.x*.85; vec3 dv = normalize(vec3(.45, -1., .25));               // a meteor shower
      vec3 land = vec3(cos(aa)*Rr, Y, sin(aa)*Rr); f = land - dv*((1.-ff)*6. + tail) + g.yzw*tail*.06; f.y = max(f.y, Y + .02); h = r.x; }
    else if(fireV > 2.5){ float an = T*.75, u = r.x*2.-1., fl = sin(T*2.8)*.55, au = abs(u); vec3 out3 = vec3(cos(an), 0., sin(an)), fw = vec3(-sin(an), 0., cos(an)), C = out3*1.35 + vec3(0., Y + 2.7 + sin(T*1.4)*.2 - fl*.15, 0.);                              // a phoenix circling the table
      if(r.y < .66){ float fe = floor(au*9.)/9., ch = (1.35 - .75*au)*r.z*(.7 + .3*step(.3, fract(au*9.))); f = C + out3*u*2.3 - vec3(0., ch*.42, 0.) + vec3(0., sin(au*1.7)*fl*1.7 + .1*(1.-au), 0.) - fw*(ch + au*au*.6) ; h = au*.35 + r.z*.4; }
      else if(r.y < .74){ f = C + fw*(.8*r.x - .1) + g.yzw*.09*(1.-r.x*.5) + vec3(0., r.x*r.x*.2, 0.); h = 0.; }
      else { float st = floor(r.w*3.)-1., L3 = r.x*2.3; float a3 = an - L3*.78; f = vec3(cos(a3), 0., sin(a3))*(1.35 + st*.34*r.x) + vec3(0., Y + 2.55 + sin(T*1.4 - L3)*.2 - L3*.22 + sin(L3*4. - T*4.)*.07, 0.) + g.yzw*.07*r.x; h = .1 + r.x*.6; } }
    else if(fireV > 1.5){ float id = floor(r.y*7.), tail = pow(r.x, 1.4), aa = T*(1.5 + id*.13) + id*1.9 - tail*1.5, Rr = 1.5 + id*.32, tilt = .35 + .25*sin(id*2.);                      // burning comets circling the table
      f = vec3(cos(aa)*Rr, Y + 1.5 + sin(aa + id)*Rr*tilt, sin(aa)*Rr) + g.yzw*(.02 + tail*.13); f.y = max(f.y, Y + .05); h = tail; }
    else if(fireV > .5){ float aa = r.y*TAU, tong = .5 + .5*sin(aa*9. + T*1.6 + sin(aa*4. - T*1.1)*1.8), rise = fract(r.x + T*(.35 + r.z*.3)); h = rise; float top2 = .45 + 2.1*tong*tong;                    // a wall of flame around the rim
      f = vec3(cos(aa + sin(rise*5. + T*2.)*.03)*(4.05 - rise*.5 + g.y*.06), Y + rise*top2*heat, sin(aa + sin(rise*5. + T*2.)*.03)*(4.05 - rise*.5 + g.y*.06)); }
    p = mix(p, f, w); c = mix(c, vec3(1., .22 + .3*(1.-h) + .1*r.z, .04 + .08*r.z)*(.75 + .5*r.z)*(1. - .5*loose)*(1. - smoothstep(.9, 1., h)), w); }
  vec4 v = modelViewMatrix*vec4(p, 1.); gl_Position = projectionMatrix*v;
  float s = soft > .5 ? px*.36/-v.z : (.6 + 1.5*pow(r.z, 5.))*px*grain/-v.z;
  float real = max(s, 1.5); vC = c*(soft > .5 ? 1. : min(1., s*s/(real*real) + .12));   // tiny grains get dimmer instead of flickering
  gl_PointSize = min(real, soft > .5 ? 80. : 12.);
}`;
const DUST_FRAGMENT = `varying vec3 vC; uniform float gain; void main(){ float d = length(gl_PointCoord-.5)*2.; float a = smoothstep(1., 0., d); gl_FragColor = vec4(vC*a*a*gain, 1.); }`;

class ConversationDust {
  constructor(scene, opt){
    const N = this.N = opt.count; this.Y = opt.tableY + 0.03; this.angleOf = opt.angleOf; this.c = new THREE.Color();
    const soft = () => (Math.random()+Math.random()+Math.random()+Math.random()-2)*0.86, V2 = () => new THREE.Vector2(), V3 = () => new THREE.Vector3();
    const r = new Float32Array(N*4), g = new Float32Array(N*4);
    for(let i=0;i<N*4;i+=4){ r[i]=Math.random(); r[i+1]=Math.random(); r[i+2]=Math.random(); r[i+3]=Math.random(); g[i]=Math.random(); g[i+1]=soft(); g[i+2]=soft(); g[i+3]=soft(); }
    this.mk = new Float32Array(N*3); this.mkC = new Float32Array(N*3);
    const geo = new THREE.BufferGeometry(), attr = (a, n) => new THREE.BufferAttribute(a, n);
    geo.setAttribute('position', attr(new Float32Array(N*3), 3)); geo.setAttribute('r', attr(r, 4)); geo.setAttribute('g', attr(g, 4));
    geo.setAttribute('mark', attr(this.mk, 3)); geo.setAttribute('markC', attr(this.mkC, 3));
    const U = this.U = { T:{value:0}, Y:{value:this.Y}, px:{value:900}, talk:{value:0}, heat:{value:0}, kick:{value:0}, grain:{value:opt.grain || .021}, soft:{value:0}, gain:{value:opt.gain || 1},
      mode:{value:[0,0,0]}, age:{value:[9,9,9]}, A:{value:[V3(),V3(),V3()]}, B:{value:[V3(),V3(),V3()]}, CA:{value:[V3(),V3(),V3()]}, CB:{value:[V3(),V3(),V3()]}, M:{value:[V2(),V2(),V2()]}, S:{value:[V2(),V2(),V2()]}, X:{value:[0,1,2].map(() => new THREE.Vector4())}, fireV:{value:0} };
    this.random = opt.random || Math.random; this.decks = {};     // pass your own random() to make a saved debate replay exactly the same way
    const make = u => new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:u, vertexShader:DUST_VERTEX, fragmentShader:DUST_FRAGMENT });
    this.mat = make(U); this.points = new THREE.Points(geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 6; scene.add(this.points);
    // a few big blurry grains over the top: the glow around the powder
    const hazeGeo = geo.clone(); hazeGeo.setDrawRange(0, opt.haze || 4000);
    ['mark','markC'].forEach(n => hazeGeo.setAttribute(n, geo.attributes[n]));
    this.haze = new THREE.Points(hazeGeo, make(Object.assign({}, U, { soft:{value:1}, gain:{value:0.036} }))); this.haze.frustumCulled = false; this.haze.renderOrder = 5; scene.add(this.haze);

    // the table's memory: a fixed block of grains for each of the 24 slots
    const K = this.K = opt.markGrains || 2600, TN = K*MARK_SLOTS;
    this.tp = new Float32Array(TN*3); this.tc = new Float32Array(TN*3); this.tb = new Float32Array(TN).fill(1e9);
    const tg = this.tg = new THREE.BufferGeometry(); tg.setAttribute('position', attr(this.tp, 3)); tg.setAttribute('color', attr(this.tc, 3)); tg.setAttribute('born', attr(this.tb, 1));
    this.table = new THREE.Points(tg, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:{ T:U.T, px:U.px, grain:U.grain, gain:this.tGain = {value:.4} },
      vertexShader:`attribute vec3 color; attribute float born; uniform float T, px, grain; varying vec3 vC; void main(){ vec4 v = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*v; float s = .8*px*grain/-v.z, q = max(s,1.5); gl_PointSize = min(q,8.); vC = color*smoothstep(born, born+.7, T)*min(1., s*s/(q*q)+.12); }`,
      fragmentShader:DUST_FRAGMENT })); this.table.frustumCulled = false; this.table.renderOrder = 4; scene.add(this.table);

    this.flash = new THREE.PointLight(0xffe2b0, 0, 12, 2); scene.add(this.flash);              // lights the statues when two streams collide
    this.fire = new THREE.PointLight(0xff7a2a, 0, 14, 1.6); this.fire.position.set(0, 2.4, 0); scene.add(this.fire);
    this.marks = []; this.count = 0; this.streak = 0; this.clashes = 0; this.talking = 0; this.ev = null; this.mode = 'idle';
  }
  get T(){ return this.U.T.value; }
  get age(){ return this.U.age.value[0]; }
  get heat(){ return this.U.heat.value; }
  get kick(){ return this.U.kick.value; }
  get burning(){ return this.streak >= 3; }                                                      // three disagreements in a row start the fire

  /* ---------- the things you tell it ---------- */
  reset(){ this.marks = []; this.count = this.clashes = this.streak = 0; this.ev = null; this.tb.fill(1e9); this.tg.attributes.born.needsUpdate = true; if(this.mode !== 'idle') this._push('idle'); }
  ask(){ this._finish(); this.ev = { mood:'ask' }; this._push('ask'); this.U.X.value[0].set(this._deal('ask'), this.random(), this.random(), this.random()); }
  say(line){ this._finish(); this.ev = this._shape(line); this._push(this.ev.mood, this.ev); }
  again(){ if(!this.ev || !this.ev.x) return; this.ev.x0 = this.ev.x0 || this.ev.x; this.ev.x = [this._deal(this.ev.mood), this.random(), this.random(), this.random()]; this._push(this.ev.mood, this.ev); }   // same line, fresh look: used when someone talks for a while
  settle(){ this._finish(); this.streak = 0; this._final(); this._push('settle'); }
  remember(line){ this._mark(line.mood === 'ask' ? { mood:'ask' } : this._shape(line), true); }   // add a line's mark without acting it out
  thin(){ if(this.N < 20000) return; this.N = Math.floor(this.N*0.6); this.points.geometry.setDrawRange(0, this.N); this.U.gain.value *= 1.4; }   // for slow devices

  _finish(){ if(this.ev && this.ev.x0) this.ev.x = this.ev.x0;                                  // it may have changed shape mid-line; the picture keeps the one that belongs to it
    if(this.ev) this._mark(this.ev); this.ev = null; }
  _push(mode, ev){                                                                               // move every shape back one place, put the new one first
    const U = this.U; for(const k of ['A','B','CA','CB','M','S','X']){ const v = U[k].value; v[2].copy(v[1]); v[1].copy(v[0]); }
    for(const k of ['mode','age']){ const v = U[k].value; v[2] = v[1]; v[1] = v[0]; }
    U.mode.value[0] = MODE[mode]; U.age.value[0] = 0; this.mode = mode; this.hit = false;
    if(ev){ U.A.value[0].set(ev.A[0], ev.A[1], ev.a); U.B.value[0].set(ev.B[0], ev.B[1], ev.a + ev.sweep); U.CA.value[0].set(...ev.ca); U.CB.value[0].set(...ev.cb); U.M.value[0].set(...ev.M); U.S.value[0].set(...ev.S); U.X.value[0].set(...ev.x); this.flash.position.set(ev.M[0]*.5, 2.5, ev.M[1]*.5); }
  }
  // deal the next look from a shuffled deck: you see every one before any repeats, and never the same twice in a row
  _deal(mood){
    let d = this.decks[mood]; if(!d || !d.length){ const last = d && d.last; d = Array.from({length:SHAPES[mood]}, (_, i) => i); for(let i=d.length-1;i>0;i--){ const j = Math.floor(this.random()*(i+1)); [d[i], d[j]] = [d[j], d[i]]; } if(d[d.length-1] === last) d.unshift(d.pop()); this.decks[mood] = d; }
    return d.last = d.pop();
  }
  // work out the fixed geometry of a line once: start, end, meeting point, colors
  _shape(line){
    const ev = Object.assign({}, line); if(!ev.to && ev.mood !== 'calms') ev.mood = 'opens';
    this.streak = ev.mood === 'disagrees' ? this.streak + 1 : 0; ev.hot = this.streak >= 3; if(this.streak === 3) this.U.fireV.value = this._deal('fire');
    ev.x = line.x || [line.look === undefined ? this._deal(ev.mood) : line.look, this.random(), this.random(), this.random()];
    const a = this.angleOf(ev.name), b = ev.to ? this.angleOf(ev.to) : a, r = 3.45, rgb = n => { const c = this.c.set(DUST_COLORS[n] || '#fff6e6'); return [c.r, c.g, c.b]; };
    ev.a = a; ev.A = [Math.cos(a)*r, Math.sin(a)*r]; ev.B = [Math.cos(b)*r, Math.sin(b)*r]; ev.ca = rgb(ev.name); ev.cb = rgb(ev.to || ev.name);
    let dx = -(ev.B[1]-ev.A[1]), dz = ev.B[0]-ev.A[0]; const L = Math.hypot(dx,dz) || 1; dx /= L; dz /= L;
    if(ev.name > (ev.to || '')){ dx = -dx; dz = -dz; }                                            // same pair, same axis, whoever speaks
    const k = ev.mood === 'disagrees' ? this.clashes++ : this.count, side = k % 2 ? 1 : -1, off = side*(1.35 + (k % 4 > 1 ? 0.75 : 0));   // repeat exchanges step outward, never under the statue
    ev.M = [(ev.A[0]+ev.B[0])*.3 + dx*off, (ev.A[1]+ev.B[1])*.3 + dz*off]; ev.turn = side; ev.S = [Math.cos(a)*1.95, Math.sin(a)*1.95];
    let d = b - a; while(d > Math.PI) d -= TAU; while(d < -Math.PI) d += TAU; ev.sweep = d; return ev;
  }
  // one random grain of a line's mark: [x, z, r, g, b, how far along the drawing it is]
  _grain(e, w, P){
    const u1 = Math.random(), u2 = Math.random(), u3 = Math.random(), u4 = Math.random(), n = () => (Math.random()+Math.random()+Math.random()-1.5)*.9; let x, z, c, b = 1, s = u1;
    if(e.mood === 'ask'){ const a = u1*TAU, r = 4.12 + n()*.02 - (u2 < .4 ? .16 : 0); x = Math.cos(a)*r; z = Math.sin(a)*r; c = [.8,.82,1]; b = .5; }
    else if(e.mood === 'opens' && e.x[0] > 2){ let p = 0, q = 0; const L = e.x[0], a = u1*TAU;                      // galaxy, temple, butterfly, flame, drawn flat beside the speaker
      if(L === 3){ const R = Math.sqrt(u1)*.62, t = (u2 < .5 ? 0 : Math.PI) + R*6.5 + n()*.12; p = Math.cos(t)*R; q = Math.sin(t)*R; }
      else if(L === 4){ if(u2 < .55){ p = (Math.floor(u1*6)/5-.5)*.95; q = -.38 + u3*.62; } else if(u2 < .78){ p = (u1-.5)*1.2; q = u3 < .5 ? -.42 : .27; } else { p = (u1-.5)*1.2; q = .3 + (1-Math.abs(u1*2-1))*.28; } }
      else if(L === 5){ const R = (Math.exp(Math.sin(a)) - 2*Math.cos(4*a) + Math.pow(Math.sin((2*a-Math.PI)/24), 5))*.17; p = R*Math.cos(a); q = R*Math.sin(a) - .05; }
      else { const h = u1, R = .3*Math.sin(Math.PI*Math.pow(h, .55))*(1-h*.35)*(u2 < .5 ? -1 : 1)*(u3 < .7 ? 1 : .5); p = R; q = h*1.1 - .5; }
      p += n()*.01; q += n()*.01; const ca = Math.cos(e.a), sa = Math.sin(e.a); x = ca*(2.9 + q) - sa*p; z = sa*(2.9 + q) + ca*p; c = e.ca; }
    else if(e.mood === 'opens' && e.x[0] === 1){ const a = u1*TAU, k = Math.floor(5 + e.x[1]*4), q = u2 < .6 ? 1 : Math.sqrt(u3), r = q*Math.pow(Math.abs(Math.cos(a*k/2)), .55)*.62; x = Math.cos(e.a)*2.95 + Math.cos(a)*r + n()*.01; z = Math.sin(e.a)*2.95 + Math.sin(a)*r + n()*.01; c = e.ca; }
    else if(e.mood === 'opens' && e.x[0] === 2){ const a = u1*TAU, r = (.2 + Math.floor(u2*3)*.16)*(1 + .12*Math.sin(a*(4 + Math.floor(e.x[2]*4)))); x = Math.cos(e.a)*2.95 + Math.cos(a)*r + n()*.012; z = Math.sin(e.a)*2.95 + Math.sin(a)*r + n()*.012; c = e.ca; }
    else if(e.mood === 'opens'){ const k = Math.floor(u1*31)/30 - .5, a = e.a + k*.95 + n()*.003, r = 3.55 - u2*(.22 + .72*Math.abs(Math.sin(k*23)*Math.cos(k*9))); x = Math.cos(a)*r; z = Math.sin(a)*r; c = e.ca; }
    else if(e.mood === 'calms'){ c = e.ca; if(u3 < .12){ x = e.A[0]*(1-u1)+e.S[0]*u1+n()*w; z = e.A[1]*(1-u1)+e.S[1]*u1+n()*w; } else if(e.x[0] > 3){ const a = u1*TAU, L = e.x[0]; let p, q; if(L === 4){ const l = Math.floor(u2*3), r = Math.pow(Math.abs(Math.cos(a*4)), .7)*(.95 - l*.27); p = Math.cos(a + l*.39)*r; q = Math.sin(a + l*.39)*r; }
          else if(L === 5){ if(u2 < .55){ p = Math.cos(a*.5 - Math.PI/2)*.8; q = Math.sin(a*.5 - Math.PI/2)*.8; } else { p = Math.cos(a*.5 - Math.PI/2)*.42; q = Math.sin(a*.5 - Math.PI/2)*.8; } } else { const l = Math.floor(u2*5)-2; p = (u1-.5)*2; q = l*.27 + Math.sin(u1*14 + l)*.08; if(p*p + q*q > .98) q = p = 0; }
          x = e.S[0]+p+n()*.012; z = e.S[1]+q+n()*.012; } else if(e.x[0] === 1){ const a = u1*TAU, r = (1 + Math.floor(u2*5))*.19; x = e.S[0]+Math.cos(a)*r+n()*.012; z = e.S[1]+Math.sin(a)*r+n()*.012; } else if(e.x[0] === 2){ const a = u1*TAU*.92 + e.a, r = .85 + n()*(.03 + .13*Math.sin(u1*3.14)); x = e.S[0]+Math.cos(a)*r; z = e.S[1]+Math.sin(a)*r; } else if(e.x[0] === 3){ const a = Math.floor(u1*6)/6*TAU, q = u2*.95, off = (Math.floor(u3*4)-1.5 > 0 ? 1 : -1)*(u4 < .4 ? 0 : (q*6%1)*.16); x = e.S[0]+Math.cos(a)*q-Math.sin(a)*off+n()*.01; z = e.S[1]+Math.sin(a)*q+Math.cos(a)*off+n()*.01; } else { const q = Math.sqrt(u1), a = q*3.2*TAU + e.a; x = e.S[0]+Math.cos(a)*q*.95+n()*w*.6; z = e.S[1]+Math.sin(a)*q*.95+n()*w*.6; } }
    else if(e.mood === 'agrees'){ const st = u2 < .5 ? 0 : Math.PI, r = 3.72 + Math.sin(u1*Math.abs(e.sweep)*5.5 + st)*.13 + n()*w*.7 + e.turn*.1, a = e.a + e.sweep*u1; x = Math.cos(a)*r; z = Math.sin(a)*r; c = st ? e.cb : e.ca; }
    else { const clash = e.mood === 'disagrees', half = clash && u2 < .5; c = half ? e.cb : e.ca;
      if(clash && e.hot && u3 > .74){ const a = u1*TAU, r = 1.05 + n()*.07 + Math.sin(a*7)*.05; x = Math.cos(a)*r; z = Math.sin(a)*r; c = [1,.36,.1]; b = .8; }
      else if(clash && u3 < .36){ const L = e.x[0], R0 = .06 + u4*u4*.78; let a = Math.floor(u1*22)/22*TAU + e.a, r = R0; if(L === 1 || L === 6){ a = u1*TAU; r = (1 + Math.floor(u4*3))*.2; } else if(L === 5){ r = .08 + u4*.6; a = Math.floor(u1*3)/3*TAU + r*7; } else if(L === 3) a = Math.floor(u1*9)*2.399; else if(L === 4) a = Math.floor(u1*8)/8*TAU + Math.sin(Math.floor(r*9)*5)*.16; x = e.M[0]+Math.cos(a)*r+n()*.007; z = e.M[1]+Math.sin(a)*r+n()*.007; s = 1; b = 1.1 - r; }
      else { const p = half ? e.B : e.A, q = clash ? e.M : e.B, i = 1-u1, cx = clash ? (p[0]+q[0])*.5 + p[1]*.12*e.turn : e.M[0]*1.25, cz = clash ? (p[1]+q[1])*.5 - p[0]*.12*e.turn : e.M[1]*1.25;
        x = i*i*p[0]+2*i*u1*cx+u1*u1*q[0]+n()*w; z = i*i*p[1]+2*i*u1*cz+u1*u1*q[1]+n()*w; } }
    P[0]=x; P[1]=z; P[2]=c[0]*b; P[3]=c[1]*b; P[4]=c[2]*b; P[5]=s;
  }
  _mark(e, now){ if(this.onMark) this.onMark(e);
    const slot = this.count++ % MARK_SLOTS, K = this.K, P = [0,0,0,0,0,0], { tp, tc, tb } = this; this.marks.push(e); if(this.marks.length > MARK_SLOTS) this.marks.shift();
    for(let i = slot*K, end = i+K; i < end; i++){ this._grain(e, .026, P); const j = i*3; tp[j]=P[0]; tp[j+1]=this.Y+Math.random()*.01; tp[j+2]=P[1]; tc[j]=P[2]; tc[j+1]=P[3]; tc[j+2]=P[4]; tb[i] = now ? -9 : this.T + .15 + P[5]*1.4; }
    for(const n in this.tg.attributes) this.tg.attributes[n].needsUpdate = true;
  }
  _final(){                                                                                       // give part of the air dust a place in the finished picture; the rest fades out
    const n = this.marks.length, P = [0,0,0,0,0,0], use = n ? Math.min(this.N, 42000) : 0; this.mkC.fill(0);
    for(let i=0;i<use;i++){ this._grain(this.marks[i % n], .02, P); const j = i*3; this.mk[j]=P[0]; this.mk[j+1]=this.Y+.01; this.mk[j+2]=P[1]; this.mkC[j]=P[2]*1.5; this.mkC[j+1]=P[3]*1.5; this.mkC[j+2]=P[4]*1.5; }
    for(let i=use;i<this.N;i++){ const a = Math.random()*TAU, r = Math.random()*4; this.mk[i*3]=Math.cos(a)*r; this.mk[i*3+1]=this.Y; this.mk[i*3+2]=Math.sin(a)*r; }
    this.points.geometry.attributes.mark.needsUpdate = this.points.geometry.attributes.markC.needsUpdate = true;
  }

  /* ---------- every frame ---------- */
  update(dt){
    const U = this.U; U.T.value += dt; for(let k=0;k<3;k++) U.age.value[k] += dt; U.talk.value = this.talking;
    U.heat.value += ((this.burning ? 1 : 0) - U.heat.value)*(1 - Math.exp(-dt*(this.burning ? .95 : 1.4)));
    if(this.mode === 'disagrees' && !this.hit && this.age > 1){ this.hit = true; U.kick.value = 1; if(this.onClash) this.onClash(); }   // the moment of impact
    U.kick.value *= Math.exp(-dt*2.2);
    const T = U.T.value, h = U.heat.value; this.glow = (this.glow || 0) + ((this.kick*3.6 + (this.mode === 'disagrees' && this.hit ? .5 : 0)) - (this.glow || 0))*(1-Math.exp(-dt*14)); this.flash.intensity = this.glow;
    this.fire.intensity = h*(2.5 + Math.sin(T*5)*.2 + Math.sin(T*11)*.12);
  }
}

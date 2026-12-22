/* ============================================================
   THE WRITTEN NIGHT
   The dark around the table is a wall and a floor covered in
   handwriting. Each seat owns the slice of the circle behind it,
   filled with that thinker's own words in their own language.
   Nothing shows until somebody speaks. The speaker's slice writes
   itself and lights up in their color, a pulse of that color rolls
   around the room, and everyone else's words slowly fade in behind.
   When it gets heated the whole room burns. At the end, the slices of
   the people who spoke stay bright.
     surround.speak(line)   a line is spoken: grow and light that slice
     surround.settle()      the debate ends: everything glows softly
     surround.reset()       wipe it clean
     surround.update(dt, dust)   every frame
   ============================================================ */
'use strict';

const F_GREEK = '"GFS Didot", Georgia, "Times New Roman", serif', F_LATIN = 'italic, "IM Fell English", Georgia, serif', F_HAN = '"Ma Shan Zheng", "Songti SC", "SimSun", "Noto Serif SC", serif', F_ARABIC = '"Amiri", "Geeza Pro", serif', F_DEVA = '"Tiro Devanagari Sanskrit", "Kohinoor Devanagari", serif';
const FONT_PROBES = [[F_GREEK, '48px "GFS Didot"'], [F_LATIN, 'italic 48px "IM Fell English"'], [F_HAN, '48px "Ma Shan Zheng"'], [F_ARABIC, '48px "Amiri"'], [F_DEVA, '48px "Tiro Devanagari Sanskrit"']];
// Older thinkers are quoted in their own language. For thinkers whose books are still in copyright, it's only key words and titles.
// To change what someone's wall says, edit their list here.
const WALL_WORDS = {
  // Greek
  'Socrates':['ὁ δὲ ἀνεξέταστος βίος οὐ βιωτὸς ἀνθρώπῳ','γνῶθι σεαυτόν','ἃ μὴ οἶδα οὐδὲ οἴομαι εἰδέναι','τί ἐστιν ἀρετή;','ἐπιμελεῖσθαι τῆς ψυχῆς','διάλογος','ἔλεγχος'],
  'Plato':['ἐν καταγείῳ οἰκήσει σπηλαιώδει','τὸ ἀγαθόν','ἰδέα','ἔρως','ἀνάμνησις','ψυχή','δικαιοσύνη'],
  'Aristotle':['πάντες ἄνθρωποι τοῦ εἰδέναι ὀρέγονται φύσει','ἄνθρωπος φύσει πολιτικὸν ζῷον','εὐδαιμονία','μεσότης','ἐντελέχεια','φρόνησις','ἀρετή'],
  'Heraclitus':['ποταμοῖσι τοῖσιν αὐτοῖσιν ἐμβαίνουσιν','ἦθος ἀνθρώπῳ δαίμων','φύσις κρύπτεσθαι φιλεῖ','ὁδὸς ἄνω κάτω μία','ἕτερα καὶ ἕτερα ὕδατα ἐπιρρεῖ','λόγος','πῦρ ἀείζωον'],
  'Diogenes':['ἄνθρωπον ζητῶ','ἀποσκότησόν μου','παραχάραξον τὸ νόμισμα','κοσμοπολίτης','κύων','αὐτάρκεια','παρρησία'],
  'Epictetus':['τὰ ἐφ’ ἡμῖν','ταράσσει τοὺς ἀνθρώπους οὐ τὰ πράγματα','ἀνέχου καὶ ἀπέχου','προαίρεσις','ἀπάθεια','ἐλευθερία'],
  'Marcus Aurelius':['τὰ εἰς ἑαυτόν','ὁ κόσμος ἀλλοίωσις, ὁ βίος ὑπόληψις','πᾶν ἐφήμερον','ἡγεμονικόν','λόγος','φύσις'],
  'Epicurus':['ὁ θάνατος οὐδὲν πρὸς ἡμᾶς','λάθε βιώσας','ἀταραξία','ἡδονή','φιλία','κῆπος','ἀπονία'],
  'Pythagoras':['τετρακτύς','ἁρμονία','ἀριθμός','αὐτὸς ἔφα','κόσμος','μονάς','κυάμων ἀπέχεσθαι'],
  'Zeno of Citium':['ὁμολογουμένως ζῆν','στοά','ἀπάθεια','κατάληψις','λόγος','ἀρετή'],
  // Chinese
  'Lao Tzu':['道可道非常道','名可名非常名','上善若水','孰能濁以靜之徐清','知人者智 自知者明','千里之行始於足下','無為'],
  'Confucius':['學而時習之','己所不欲勿施於人','君子不器','溫故而知新','三人行必有我師焉','仁','禮'],
  'Zhuangzi':['昔者莊周夢為胡蝶','不知周之夢為胡蝶與','逍遙遊','齊物論','物化','無用之用','庖丁解牛'],
  // Pali, Sanskrit, Arabic, Persian
  'Buddha':['anicca','dukkha','anattā','nibbāna','sabbe saṅkhārā aniccā','manopubbaṅgamā dhammā','mettā'],
  'Shankara':['ब्रह्म सत्यं जगन्मिथ्या','तत्त्वमसि','अहं ब्रह्मास्मि','नेति नेति','अद्वैत','माया'],
  'Al-Ghazali':['تهافت الفلاسفة','إحياء علوم الدين','المنقذ من الضلال','اليقين','الشك','نور'],
  'Rumi':['بشنو این نی چون شکایت می‌کند','عشق','نی','آتش','دوست','مثنوی'],
  // Latin
  'Augustine':['inquietum est cor nostrum','tolle, lege','quid est ergo tempus?','sero te amavi','dilige, et quod vis fac','Confessiones'],
  'Spinoza':['Deus sive Natura','sub specie aeternitatis','conatus','amor Dei intellectualis','omnia praeclara tam difficilia quam rara sunt','Ethica'],
  'Descartes':['cogito, ergo sum','je pense, donc je suis','res cogitans','larvatus prodeo','le doute','la méthode'],
  // German
  'Kant':['Sapere aude!','der bestirnte Himmel über mir','das moralische Gesetz in mir','Ding an sich','Zum ewigen Frieden','kategorischer Imperativ'],
  'Hegel':['Das Wahre ist das Ganze','Aufhebung','der Weltgeist','die Eule der Minerva','an und für sich','Was vernünftig ist, das ist wirklich'],
  'Marx':['Alles Ständische und Stehende verdampft','Entfremdung','Das Kapital','es kömmt drauf an, sie zu verändern','Arbeit','Ware'],
  'Nietzsche':['Gott ist tot','Werde, der du bist','amor fati','Was mich nicht umbringt, macht mich stärker','Also sprach Zarathustra','ewige Wiederkunft','Jenseits von Gut und Böse'],
  'Wittgenstein':['Die Welt ist alles, was der Fall ist','Wovon man nicht sprechen kann, darüber muss man schweigen','Sprachspiel','Leiter','Bild','Grenze'],
  'Heidegger':['Dasein','Sein und Zeit','Sorge','In-der-Welt-sein','das Nichts','Lichtung','Geworfenheit'],
  // French
  'Rousseau':['L’homme est né libre, et partout il est dans les fers','du contrat social','la volonté générale','amour de soi','Émile','la nature'],
  'Sartre':['l’existence','l’essence','la liberté','le néant','autrui','la mauvaise foi','le regard'],
  'de Beauvoir':['liberté','l’ambiguïté','autrui','devenir','le projet','la situation','réciprocité','transcendance'],
  'Camus':['l’absurde','révolte','Sisyphe','lucidité','l’étranger','midi','la mer','solidaire'],
  'Simone Weil':['l’attention','la pesanteur','la grâce','l’enracinement','le malheur','le silence','la lumière'],
  'Foucault':['savoir','pouvoir','discours','archéologie','le panoptique','souci de soi','les mots et les choses'],
  'Fanon':['peau noire, masques blancs','les damnés de la terre','libération','le regard','dignité','reconnaissance'],
  // Danish, Italian, English
  'Kierkegaard':['Enten – Eller','Frygt og Bæven','Begrebet Angest','Sygdommen til Døden','Øieblikket','Troen'],
  'Machiavelli':['è molto più sicuro essere temuto che amato','virtù','fortuna','Il Principe','la verità effettuale della cosa','la golpe e il lione'],
  'Hume':['custom is the great guide of human life','reason is the slave of the passions','impressions and ideas','habit','sympathy','A Treatise of Human Nature'],
  'Hobbes':['solitary, poore, nasty, brutish, and short','bellum omnium contra omnes','Leviathan','homo homini lupus','covenant','the sword'],
  'Locke':['white paper, void of all characters','life, liberty and estate','consent','experience','property','toleration'],
  'Mill':['better to be Socrates dissatisfied than a fool satisfied','On Liberty','experiments of living','utility','the greatest happiness','individuality'],
  'Wollstonecraft':['not power over men; but over themselves','strengthen the female mind by enlarging it','reason','independence','virtue','the rights of woman'],
  'Emerson':['Trust thyself','every heart vibrates to that iron string','self-reliance','the over-soul','Nature','nonconformist'],
  'Russell':['Principia Mathematica','On Denoting','clarity','doubt','logic','the value of philosophy'],
  'Rawls':['justice as fairness','the original position','the veil of ignorance','equal liberty','public reason','reciprocity'],
  'Arendt':['vita activa','natality','plurality','amor mundi','action','thinking','the world'],
  'Alan Watts':['here and now','wu wei','the dance','flow','breath','play','this','the river'],
  // the visitor's empty chair
  '+':['and you?','et toi?','und du?','what do you think?','e tu?','¿y tú?','your turn']
};
// pick the lettering from the script the words are written in
function wallFont(words){ const w = words.join(''); return /[\u0370-\u03ff\u1f00-\u1fff]/.test(w) ? F_GREEK : /[\u4e00-\u9fff]/.test(w) ? F_HAN : /[\u0600-\u06ff]/.test(w) ? F_ARABIC : /[\u0900-\u097f]/.test(w) ? F_DEVA : F_LATIN; }

// hide writing that sits between the camera and the table, so you never look through giant letters
const NEAR_FADE = `varying float clearView; float away(vec3 p){ vec2 c = cameraPosition.xz; float d = length(c);
  float side = d > .5 ? dot(normalize(p.xz), c/d) : -1.; return (1. - smoothstep(.15, .55, side)*smoothstep(3., 6., d)*step(-1., p.y))*smoothstep(1.5, 4., distance(cameraPosition, p)); }
`;

class WrittenNight {
  constructor(scene, opt){
    this.angleOf = opt.angleOf; this.scene = scene; this.small = opt.small; this.floorY = opt.floorY; this.lines = []; this.wantAll = 0; this.wantCalm = 0;
    this.U = { map:{value:null}, info:{value:null}, slices:{value:1}, T:{value:0}, heat:{value:0}, calm:{value:0}, all:{value:0}, waveC:{value:new THREE.Color(1,1,1)}, pat:{value:0}, wave:{value:9}, waveA:{value:0}, floorMix:{value:0} };
    const frag = `
      uniform sampler2D map; uniform sampler2D info; uniform float slices, pat, T, heat, calm, all, wave, waveA, floorMix; uniform vec3 waveC; varying vec2 q; varying float clearView;
      const float TAU = 6.2831853; float h1(vec2 p){ return fract(sin(dot(p, vec2(12.99,78.23)))*43758.55); }
      void main(){
        float a = fract(q.x), k = a*slices, id = min(slices-1., floor(k)); float off = abs(fract(k)-.5)*2.;      // which thinker's slice, and how far from its middle
        vec4 A = texture2D(info, vec2((id+.5)/slices, .25)); float g = A.a, l = texture2D(info, vec2((id+.5)/slices, .75)).r; vec3 c = A.rgb;                                   // that slice's color, how much is written, how lit it is
        float row = floor(q.y*11.), n = h1(vec2(floor(a*430.), row));
        vec2 uv = vec2(a, q.y);
        uv.x += heat*sin(q.y*40. + T*7.)*.0011; uv.y += heat*sin(a*190. + T*9.)*.0035 + calm*sin(a*80. - T*1.4)*.003;     // heat makes the letters shake, calm makes them sway
        float ink = texture2D(map, uv).r;
        float edge = g*1.7 - off*.62 - abs(row-4.)*.055 - h1(vec2(row, id))*.45;                            // the writing spreads out from the speaker
        float on = smoothstep(0., .035, edge), pen = on*(1.-smoothstep(.03, .16, edge));                         // and is brightest where the pen is now
        float twinkle = .72 + .28*sin(T*(.5 + n*1.3) + n*40.);
        float d = abs(fract(a - waveA + .5) - .5)*2., ring = exp(-pow((d*3. + (1.-floorMix)*q.y*.6 + floorMix*q.y - wave)*3.4, 2.));       // a pulse of light rolling outward from whoever just spoke...
        if(pat > 3.5) ring = .85*step(.83, h1(vec2(floor(a*150.) + floor(wave*3.)*7., row)))*smoothstep(0., .3, wave)*smoothstep(3., 1.8, wave);                       // ...or words flickering on at random
        else if(pat > 2.5) ring = exp(-pow((fract(a*2. - waveA*2. + q.y*.7 - wave*.45) - .5)*5., 2.))*smoothstep(0., .4, wave)*smoothstep(3., 1.8, wave);             // ...or a slow spiral, like a barber pole
        else if(pat > 1.5) ring = exp(-pow((1.-q.y + floorMix*.6 + sin(a*TAU*5.)*.05 - wave*.6)*4.5, 2.));                                       // ...or light falling down the walls
        else if(pat > .5) ring = exp(-pow((floorMix*q.y*.5 + (1.-floorMix)*(.5 + q.y*.6) + sin(a*TAU*4. + T)*.04 - wave*.55)*4.5, 2.));                                  // ...or light climbing from the floor
        float b = on*twinkle*(.17 + .95*l + .05*all + ring*1.1 + heat*(.35 + .55*smoothstep(-.4, 1., sin(q.y*9. - T*3.4 + sin(a*TAU*3. + T)*2.)))) + pen*1.1 + ring*.05;
        vec3 ink3 = mix(mix(mix(vec3(.62,.64,.80), c, .3 + .6*l), waveC, min(1., ring*.8)), vec3(1.,.36,.10), heat*.85);
        ink3 = mix(ink3, vec3(.35,.72,1.), calm*.55);
        b *= 1. - .9*l*(1.-floorMix)*smoothstep(.28,.31,q.y)*smoothstep(.45,.42,q.y);          // leave a clear band for the sentence being spoken
        float fade = mix(smoothstep(0., .1, q.y)*smoothstep(1., .62, q.y), smoothstep(0., .04, q.y)*smoothstep(1., .55, q.y), floorMix);
        gl_FragColor = vec4(ink3*ink*b*fade*clearView, 1.);
      }`;
    const mat = (vs, extra) => new THREE.ShaderMaterial({ transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide, uniforms:Object.assign({}, this.U, { turn:this.turn }, extra), vertexShader:vs, fragmentShader:frag });
    const grid = (nu, nv, f) => { const p = [], u = [], ix = []; for(let j=0;j<=nv;j++) for(let i=0;i<=nu;i++){ const a = i/nu, b = j/nv; p.push(...f(a*TAU, b)); u.push(a, b); }
      for(let j=0;j<nv;j++) for(let i=0;i<nu;i++){ const o = j*(nu+1)+i; ix.push(o, o+1, o+nu+1, o+1, o+nu+2, o+nu+1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; };
    const vs = NEAR_FADE + 'uniform float turn; varying vec2 q; void main(){ q = uv; vec3 w = position; w.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn))*w.xz; clearView = away(w); gl_Position = projectionMatrix*modelViewMatrix*vec4(w,1.); }', R = 11.5, H = 9, fy = opt.floorY; this.turn = {value:0};
    this.wall = new THREE.Mesh(grid(144, 1, (a, v) => [Math.cos(a)*R, fy + .3 + v*H, Math.sin(a)*R]), mat(vs));
    // on the floor the rows get taller as the circle gets wider, so the letters keep their shape
    this.floor = new THREE.Mesh(grid(144, 44, (a, v) => { const r = 6.05*Math.exp(v*.785); return [Math.cos(a)*r, fy + .03, Math.sin(a)*r]; }), mat(vs, { floorMix:{value:1} }));
    [this.wall, this.floor].forEach(m => { m.frustumCulled = false; m.renderOrder = 1; m.visible = false; scene.add(m); });
  }
  // tell it who is sitting where, in order around the table. The lettering is only redrawn when the seating changed
  seat(names){
    const key = names.join('|'); if(key === this.key) return; this.key = key; this.names = names; this.n = names.length;
    const zero = () => new Array(this.n).fill(0); this.said = zero(); this.want = zero(); this.wantLit = zero(); this.grown = zero(); this.lit = zero();
    this.info = new Float32Array(this.n*8); if(this.U.info.value) this.U.info.value.dispose();
    const t = this.U.info.value = new THREE.DataTexture(this.info, this.n, 2, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter;
    this.U.slices.value = this.n; this.turn.value = this.angleOf(names[0]) - Math.PI/this.n;      // slices are centered on the seats
    names.forEach((nm, i) => { const c = new THREE.Color(DUST_COLORS[nm] || '#e3b23c'); this.info.set([c.r, c.g, c.b, 0], i*4); }); t.needsUpdate = true;
    this.write(); this.wall.visible = this.floor.visible = true;
    if(document.fonts){ const all = names.map(n => (WALL_WORDS[n] || WALL_WORDS['+'])); Promise.all(FONT_PROBES.map(([f, probe]) => { const w = all.filter(x => wallFont(x) === f).map(x => x.join('')).join(''); return w ? document.fonts.load(probe, w).catch(() => {}) : 0; })).then(got => { if(this.key === key && got.some(g => g && g.length)) this.write(); }); }   // redraw once the real lettering has downloaded
  }
  // draw all the handwriting once, into one long picture that wraps around the table
  write(){
    const W = this.small ? 4096 : 8192, Hh = W/8, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d'), rows = 11, rh = Hh/rows, sw = W/this.n;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, Hh); g.textBaseline = 'middle';
    this.names.forEach((name, i) => { const words = WALL_WORDS[name] || WALL_WORDS['+'], font = wallFont(words);
      for(let r=0;r<rows;r++){ g.save(); g.beginPath(); g.rect(i*sw+sw*.012, r*rh, sw*.976, rh); g.clip();
        let px = rh*(.46 + Math.random()*.24); const set = () => g.font = font.startsWith('italic') ? 'italic ' + px + 'px ' + font.slice(8) : px + 'px ' + font; set();
        const least = Math.min(...words.map(w => g.measureText(w).width)); if(least > sw*.8){ px *= sw*.8/least; set(); }              // crowded table: smaller writing
        let x = i*sw + sw*(.015 + Math.random()*.09), last = -1, miss = 0;
        while(miss < 9){ let k; do k = Math.floor(Math.random()*words.length); while(k === last); const ww = g.measureText(words[k]).width; if(x + ww > (i+1)*sw - sw*.015){ miss++; continue; } last = k; g.fillStyle = 'rgba(255,255,255,' + (.55 + Math.random()*.45) + ')'; g.fillText(words[k], x, (r+.5)*rh + (Math.random()-.5)*rh*.14); x += ww + px*(.7 + Math.random()*.8); }
        g.restore(); } });
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; if(this.U.map.value) this.U.map.value.dispose(); this.U.map.value = t;
  }
  _slot(n){ return this.names.indexOf(n === 'You' ? '+' : n); }
  // the sentence itself, written in the air behind whoever says it
  _ribbon(line, now){
    if(now || !line.line || line.mood === 'ask' || line.mood === 'settle') return;
    const c = document.createElement('canvas'); c.width = this.small ? 1024 : 2048; c.height = c.width/16; const g = c.getContext('2d'); let px = c.height*.52; const f = () => g.font = 'italic 500 ' + px + 'px Fraunces, Georgia, serif'; f();
    const w0 = g.measureText(line.line).width; if(w0 > c.width*.96){ px *= c.width*.96/w0; f(); } const w = Math.min(c.width, g.measureText(line.line).width*1.04), frac = w/c.width;
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(line.line, w*.02, c.height/2);
    const R = 9.7, span = frac*11/R, a0 = this.angleOf(line.name) - span/2, hgt = 11/16, p = [], u = [], ix = [], N = 40;
    for(let i=0;i<=N;i++){ const a = a0 + span*i/N; for(const v of [0,1]){ p.push(Math.cos(a)*R, v*hgt, Math.sin(a)*R); u.push(i/N*frac, v); } if(i < N){ const o = i*2; ix.push(o, o+2, o+1, o+1, o+2, o+3); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); geo.setIndex(ix);
    const tex = new THREE.CanvasTexture(c); tex.anisotropy = 8;
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, uniforms:{ map:{value:tex}, col:{value:new THREE.Color(DUST_COLORS[line.name] || '#fff')}, at:{value:0}, b:{value:0}, frac:{value:frac} },
      vertexShader:NEAR_FADE + 'varying vec2 q; void main(){ q = uv; clearView = away(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:'uniform sampler2D map; uniform vec3 col; uniform float at, b, frac; varying vec2 q; varying float clearView; void main(){ float s = q.x/frac, on = smoothstep(at, at-.06, s), pen = on*smoothstep(at-.16, at, s); gl_FragColor = vec4(mix(col, vec3(1.), pen*.6)*texture2D(map, q).r*(on*b + pen*.8*step(at, 1.1))*clearView, 1.); }' }));
    m.frustumCulled = false; m.renderOrder = 2; this.scene.add(m);
    this.lines.forEach(l => l.shelf++); this.lines.push({ m, age: now ? 99 : 0, shelf:0, dur:Math.max(1.6, line.line.length/27), y:1.75 });
    if(this.lines.length > 9) this._drop(this.lines.shift());
  }
  _drop(l){ this.scene.remove(l.m); l.m.geometry.dispose(); l.m.material.uniforms.map.value.dispose(); l.m.material.dispose(); }

  // the next part of a long line replaces the last part on the wall
  phrase(line, text){ if(this.n && this._slot(line.name) >= 0) this._ribbon({ name:line.name, line:text, mood:line.mood }); }
  reset(){ if(!this.n) return; this.want.fill(0); this.said.fill(0); this.wantLit.fill(0); this.wantAll = this.wantCalm = 0; this.lines.forEach(l => this._drop(l)); this.lines = []; }
  speak(line, now){
    this.wantLit = this.said.map(v => v*.3); this.wantAll = 0; this.wantCalm = line.mood === 'calms' ? 1 : 0;
    if(line.mood === 'ask'){ this.U.wave.value = 0; this.U.waveA.value = 0; this.U.waveC.value.set('#aab4ff'); for(let i=0;i<this.n;i++) this.want[i] = Math.max(this.want[i], .3); return; }
    const i = this._slot(line.name), j = line.to ? this._slot(line.to) : -1; if(i < 0) return;
    this.said[i] = 1; for(let k=0;k<this.n;k++) this.want[k] = Math.min(1, this.want[k] + .17); this.want[i] = Math.min(1, this.want[i] + .45); this.wantLit[i] = 1; this.U.waveC.value.set(DUST_COLORS[line.name] || '#ffffff'); if(j >= 0){ this.want[j] = Math.min(1, this.want[j] + .22); this.wantLit[j] = .25; }
    if(now) for(let k=0;k<this.n;k++) this.grown[k] = this.want[k]; else { this.U.wave.value = 0; this.U.waveA.value = (i+.5)/this.n; let p; do p = Math.floor(Math.random()*5); while(p === this.U.pat.value); this.U.pat.value = p; }
    this._ribbon(line, now);
  }
  settle(){ this.wantLit = this.said.map(v => v*.8); this.wantAll = 1; this.wantCalm = 0; this.want.fill(1); this.U.wave.value = 0; }
  update(dt, heat){
    const U = this.U, k = s => 1 - Math.exp(-dt*s); U.T.value += dt; U.wave.value += dt*.95; U.heat.value = heat;
    if(!this.n) return;
    for(let i=0;i<this.n;i++){ this.grown[i] += (this.want[i]-this.grown[i])*k(.75); this.lit[i] += (this.wantLit[i]-this.lit[i])*k(1.6); this.info[i*4+3] = this.grown[i]; this.info[(this.n+i)*4] = this.lit[i]; }
    U.info.value.needsUpdate = true;
    U.all.value += (this.wantAll-U.all.value)*k(.9); U.calm.value += (this.wantCalm-U.calm.value)*k(1.1);
    for(const l of this.lines){ l.age += dt; const now = l.shelf === 0, u = l.m.material.uniforms; l.y += ((now ? 1.95 : 3.2)-l.y)*k(.9); l.m.position.y = l.y; u.at.value = .02 + l.age/l.dur*1.1; u.b.value += ((now && !this.wantAll ? .9 : 0)-u.b.value)*k(1.5); l.gone = !now && u.b.value < .01; }
    this.lines = this.lines.filter(l => { if(l.gone) this._drop(l); return !l.gone; });
  }
}

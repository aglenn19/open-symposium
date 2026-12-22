/* ============================================================
   THE HOOK
   Picks the sharpest exchange out of a conversation, for the cards in the Agora:
   two people, one sentence each, where the second pushes back on the first.
   It only chooses. Every word shown is copied exactly from the conversation.

     agoraHook(lines)  →  { a:{ line, text }, b:{ line, text } }   or null
   ============================================================ */
(function(){
  const SMALL = new Set('the a an and or but if of to in on for with from by at as is are was were be been it its this that these those you your i me my we our he his she her they their them not no do does did have has had will would can could should what who how when where why which than then so there here one only just any all more most very into about'.split(' '));
  const words = s => s.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !SMALL.has(w));
  const split = s => (String(s).match(/[^.!?]+[.!?]+["”’]?/g) || []).map(x => x.trim());
  const sentences = s => split(s).filter(x => x.length >= 24 && x.length <= 135);
  // "You say the rock is his." only repeats the other person. The punch is in the next sentence, so keep the two together where they fit
  const repeats = t => /^([A-Z][\w ]{2,20}, )?you (say|ask|tell|call|speak|name|hold|claim)\b/i.test(t) && !/\b(but|though|wrong)\b/i.test(t);
  const replies = s => { const all = split(s); return all.map((t, i) => repeats(t) ? (all[i + 1] && (t + ' ' + all[i + 1]).length <= 190 ? t + ' ' + all[i + 1] : t) : t).filter(x => x.length >= 24 && x.length <= 190 && (x.length <= 135 || repeats(split(x)[0]))); };
  const loose = s => (/^(he|she|it|they|this|that|then|these|those|and|so|or|such|perhaps|for example|there|here)\b/i.test(s) ? 2 : /^(but|yet|still|even so)\b/i.test(s) ? 1.2 : 0) + (/\b(that is a|the same|the second|the first|the latter|as i said)\b/i.test(s) ? .7 : 0);       // leans on a sentence we aren't showing
  const size = s => s.length >= 38 && s.length <= 105 ? 1 : 0;
  window.agoraHook = function(lines){
    let best = null;
    lines.forEach((b, i) => {
      if(!b.to_speaker || b.speaker === 'You' || b.to_speaker === 'You') return;
      let a = null; for(let k = i - 1; k >= 0; k--) if(lines[k].speaker === b.to_speaker){ a = lines[k]; break; }
      if(!a) return;
      const bw = new Set(words(b.body));
      const A = sentences(a.body).map((t, k, all) => ({ t, s: size(t) - loose(t) + Math.min(3, words(t).filter(w => bw.has(w)).length) + (k === all.length - 1 ? .5 : 0) - (/\?$/.test(t) ? 1.5 : 0) - (/^(you|your)\b/i.test(t) ? .5 : 0) })).sort((x, y) => y.s - x.s)[0];
      if(!A) return; const aw = new Set(words(A.t));
      const B = replies(b.body).map(t => ({ t, s: size(t) - (repeats(t) && split(t).length === 1 ? 2 : 0) - (/\b(i accept|i agree|i grant|i concede|you are right|you're right|well said|granted)\b/i.test(t) ? 3 : 0) - loose(t) + (/\b(you|your)\b/i.test(t) ? 2 : 0) + (/\b(no|not|never|nothing|nobody|cannot|can't|don't|isn't|wrong|mistake|only)\b/i.test(t) ? 1 : 0) + Math.min(2, words(t).filter(w => aw.has(w)).length) })).sort((x, y) => y.s - x.s)[0];
      if(!B) return;
      const push = /\b(no[,.]|but |yet |wrong|mistake|you forget|i doubt|i disagree|hardly|not so|on the contrary|you confuse|you assume|you call|you speak)\b/i.test(b.body.slice(0, 170)) ? 1.5 : 0;
      const kind = /\b(i agree|we agree|you are right|you're right|well said|i concede)\b/i.test(b.body.slice(0, 120)) ? 2 : 0;       // nodding along isn't a clash
      const s = A.s + B.s + push - kind; if(!best || s > best.s) best = { s, a: { line: a, text: A.t }, b: { line: b, text: B.t } };
    });
    return best && { a: best.a, b: best.b };
  };
})();

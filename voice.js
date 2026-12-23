// =====================================================================
//  Recorded voices. Some conversations have a recording in the "voices" folder:
//    voices/index.json   which conversations have one
//    voices/<id>.mp3     the recording
//    voices/<id>.json    when each line and each sentence starts, so the table can follow the voice
//  The recordings are made ahead of time by tools/voices/record.py. Listening costs nothing.
// =====================================================================
(() => {
  let list = null;
  const V = window.TableVoice = {
    ids(){ return list = list || fetch('voices/index.json').then(r => r.ok ? r.json() : []).catch(() => []); },
    async has(id){ return (await V.ids()).includes(id); },
    // a picture's round play button: if the conversation has a recording, it speaks, and shows a sound wave instead of the triangle
    async upgrade(link, id, question){
      if(!await V.has(id)) return; link.href = 'index.html?agora=' + id + '&listen=1'; link.classList.add('voiced'); link.title = 'Hear it spoken out loud'; link.setAttribute('aria-label', 'Listen: ' + question);
    },
    // the words said so far, so the captions light up in step with the voice
    letters(line, t){
      const at = line.at; let i = 0; while(at[i + 1] && t >= at[i + 1][1]) i++;
      const [from, began] = at[i], to = at[i + 1] ? at[i + 1][0] : line.n, ends = at[i + 1] ? at[i + 1][1] - .3 : line.end;
      return Math.max(from, Math.min(to, Math.round(from + (to - from) * Math.max(0, Math.min(1, (t - began) / Math.max(.1, ends - began))))));
    },
    async load(id){
      const r = await fetch('voices/' + id + '.json'); if(!r.ok) throw new Error('no recording'); const marks = await r.json();
      const a = new Audio('voices/' + id + '.mp3'); a.preload = 'auto'; a.preservesPitch = a.webkitPreservesPitch = true; return { id, marks, audio: a };
    }
  };
})();

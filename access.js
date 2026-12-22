// =====================================================================
//  Makes the table work with a screen reader (VoiceOver, TalkBack, NVDA) and with a keyboard alone.
//  Nothing here changes how the page looks. If this file is missing, everything else still works.
// =====================================================================
(() => {
  const $ = id => document.getElementById(id), set = (e, o) => { if(e) for(const k in o) e.setAttribute(k, o[k]); };

  // ---------- saying things out loud: text put in here is read by a screen reader, and seen by nobody ----------
  const log = document.createElement('div'); log.id = 'spokenLog'; set(log, { role:'log', 'aria-live':'polite', 'aria-relevant':'additions', 'aria-label':'Spoken updates' });
  log.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;';
  document.body.appendChild(log);
  const say = window.say = text => { const p = document.createElement('p'); p.textContent = text; log.appendChild(p); while(log.childElementCount > 4) log.firstChild.remove(); };

  // ---------- each line is announced as it is spoken, and every speaker is a heading you can jump between ----------
  const words = t => t.replace(/\s*\u2192\s*/, ' to ').trim();
  function label(entry){ const n = entry.querySelector('.t-name'); if(n) set(n, { role:'heading', 'aria-level':'2', 'aria-label':words(n.textContent) }); return n ? words(n.textContent) : entry.dataset.name; }
  const panel = $('transcript');
  new MutationObserver(list => {
    const added = list.flatMap(m => [...m.addedNodes]).filter(n => n.nodeType === 1), lines = added.filter(n => n.classList.contains('t-entry')), who = lines.map(label);
    if(lines.length > 2){ say('Conversation loaded, ' + lines.length + ' lines. They are all in the conversation section, ready to read.'); return; }      // a saved or replayed one arrives all at once
    lines.forEach((e, i) => { if(e.dataset.name === 'You') return; const l = e.querySelector('.t-line'); say(who[i] + ': ' + (l.dataset.fullText || l.textContent)); });
  }).observe(panel, { childList: true });
  ['askStatus', 'apiKeyStatus', 'pickerCount'].forEach(id => set($(id), { role:'status' }));

  // ---------- what things are ----------
  set(document.querySelector('.layout'), { role:'main' });
  set(panel, { role:'tabpanel', 'aria-label':'Conversation', tabindex:'0' }); set($('biosView'), { role:'tabpanel', 'aria-label':'Philosophers\u2019 bios', tabindex:'0' });
  const tabs = [['tabConvo', 'transcript'], ['tabBios', 'biosView']], paintTabs = () => tabs.forEach(([t]) => set($(t), { 'aria-selected':String($(t).classList.contains('on')) }));
  tabs.forEach(([t, p]) => { set($(t), { 'aria-controls':p }); new MutationObserver(paintTabs).observe($(t), { attributes:true, attributeFilter:['class'] }); }); paintTabs();
  set($('questionInput'), { 'aria-label':'Your question for the table' }); set($('chimeInInput'), { 'aria-label':'Add your own voice to the table' }); set($('apiKeyInput'), { 'aria-label':'Your API key' }); set($('baseUrlInput'), { 'aria-label':'Base URL' }); set($('modelInput'), { 'aria-label':'Model' });
  set($('historyLink'), { 'aria-label':'History: past conversations' }); set($('leaningsLink'), { 'aria-label':'Leanings: where your votes have gone' }); set($('apiKeyLink'), { 'aria-label':'Your AI: connect or change it' });
  const music = $('soundToggle'), paintMusic = () => set(music, { 'aria-label':'Music', 'aria-pressed':String(music.classList.contains('on')) });
  new MutationObserver(paintMusic).observe(music, { attributes:true, attributeFilter:['class'] }); paintMusic();
  const hideDrawings = () => document.querySelectorAll('#canvas-wrap canvas').forEach(c => set(c, { 'aria-hidden':'true' })); hideDrawings(); setTimeout(hideDrawings, 4000);

  // links that act like buttons: say so, and let the space bar press them
  const asButtons = root => root.querySelectorAll('a[href="#"]:not([role])').forEach(a => set(a, { role:'button' }));
  asButtons(document);
  document.addEventListener('keydown', e => { const a = e.target; if(e.key === ' ' && a.matches && a.matches('a[href="#"]')){ e.preventDefault(); a.click(); } });

  // ---------- panels: opening one takes you into it, Escape or closing brings you back to the button ----------
  [['pickerPanel', 'editTableLink', 'Choose who is at the table'], ['historyPanel', 'historyLink', 'Past conversations'], ['leaningsPanel', 'leaningsLink', 'Your leanings'], ['apiKeyPanel', 'apiKeyLink', 'Connect your AI']].forEach(([id, btn, name]) => {
    const p = $(id), b = $(btn); let was = false; if(!p || !b) return;
    set(p, { role:'region', 'aria-label':name, tabindex:'-1' }); set(b, { 'aria-controls':id, 'aria-expanded':'false' }); p.style.outline = 'none';
    new MutationObserver(() => {
      const on = p.classList.contains('show'); asButtons(p); if(on === was) return; was = on; set(b, { 'aria-expanded':String(on) });
      if(on){ if(!p.contains(document.activeElement)) p.focus({ preventScroll:true }); }
      else if(p.contains(document.activeElement) || document.activeElement === document.body){ if(viaKeys) (b.offsetParent ? b : $('menuBtn')).focus({ preventScroll:true }); }
    }).observe(p, { attributes:true, attributeFilter:['class'] });
    if(id !== 'pickerPanel') document.addEventListener('keydown', e => { if(e.key === 'Escape') p.classList.remove('show'); });
  });
  let viaKeys = false; document.addEventListener('keydown', () => { viaKeys = true; }, true); document.addEventListener('click', e => { viaKeys = e.detail === 0; }, true);      // detail 0: pressed with a key or by a screen reader, not a finger or a mouse
})();

// Progress cards (bottom right): launching, installing mods / modpacks, updating mods.
// The main process sends { id, title, label, pct, detail } while work is going on and { id, done, ok, msg } when it ends.
(() => {
  const box = document.createElement('div'); box.id = 'dls'; document.body.appendChild(box);
  const cards = new Map();
  const clamp = n => Math.max(0, Math.min(100, n));
  function card(id, title) {
    let c = cards.get(id); if (c) return c;
    const el = document.createElement('div'); el.className = 'dl';
    el.innerHTML = '<div class="dlh"><b></b><span class="dlp"></span></div><div class="dll"></div><div class="dlbar"><i></i></div><div class="dld"></div>';
    el.querySelector('b').textContent = title || 'Working...';
    box.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
    c = { el, b: el.querySelector('i'), l: el.querySelector('.dll'), d: el.querySelector('.dld'), p: el.querySelector('.dlp'), t: null };
    cards.set(id, c); return c;
  }
  function drop(id, ms) {
    const c = cards.get(id); if (!c) return; clearTimeout(c.t);
    c.t = setTimeout(() => { c.el.classList.remove('in'); setTimeout(() => { c.el.remove(); cards.delete(id); }, 260); }, ms);
  }
  api.on('progress', m => {
    if (!m || !m.id) return;
    if (m.done) {
      const c = cards.get(m.id);
      if (!c) { if (m.ok === false && m.msg) toast(m.msg); return; }
      c.el.classList.toggle('bad', m.ok === false); c.el.classList.remove('ind');
      c.b.style.width = '100%'; c.p.textContent = m.ok === false ? 'Failed' : 'Done';
      c.l.textContent = m.ok === false ? (m.msg || 'Something went wrong') : (m.msg || 'Finished'); c.d.textContent = '';
      return drop(m.id, m.ok === false ? 7000 : m.id.startsWith('launch:') ? 0 : 1600);
    }
    const c = card(m.id, m.title); clearTimeout(c.t);
    if (m.label) c.l.textContent = m.label;
    c.d.textContent = m.detail || '';
    if (m.pct == null) { c.el.classList.add('ind'); c.p.textContent = ''; }
    else { c.el.classList.remove('ind'); c.b.style.width = clamp(m.pct) + '%'; c.p.textContent = Math.round(clamp(m.pct)) + '%'; }
  });
})();

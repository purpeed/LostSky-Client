// New / edit installation dialog, laid out like SKLauncher's "Edit installation":
// name, loader tabs, game + loader version, game directory, collapsible extra options.
const LOADERS = [['vanilla', 'Vanilla'], ['forge', 'Forge', 'soon'], ['fabric', 'Fabric'], ['quilt', 'Quilt'], ['neoforge', 'NeoForge', 'soon']];

async function installDialog(edit) {
  if (edit && edit.locked) return toast('Default installations cannot be edited');
  if (!V?.versions?.length) {   // normally already loaded in the background; if not, wait briefly without freezing the UI
    toast('Loading versions...');
    try { await Promise.race([loadV(), new Promise(r => setTimeout(r, 10000))]); } catch {}
    if (!V?.versions?.length) return toast('Could not load Minecraft versions - check your internet.');
  }
  const st = { name: edit ? edit.name : '', loader: edit?.loader || 'fabric', version: edit?.version || '', lv: edit?.loaderVersion || '',
    snap: false, sep: !edit?.dir, dir: edit?.dir || '', ram: edit?.ram || '', jvm: edit?.jvmArgs || '' };
  const kind = id => V.versions.find(v => v.id === id)?.type;
  if (edit && kind(st.version) && kind(st.version) !== 'release') st.snap = true;
  const vlist = () => V.versions.filter(v => st.snap || v.type === 'release').map(v => v.id);
  if (!st.version) st.version = vlist()[0];

  const m = modal(`<header>${edit ? 'Edit installation' : 'New installation'}<button class="ib" id="x" title="Close">${ico('close', 16)}</button></header>
    <div class="bd">
      <div class="big" id="pv"></div>
      <label class="fl" for="n">Installation Name</label><input id="n" type="text" maxlength="40" autocomplete="off" spellcheck="false">
      <label class="fl">Version</label>
      <div class="seg" id="ld">${LOADERS.map(([k, n, f]) => `<button type="button" data-l="${k}" ${f ? 'disabled title="Not supported yet"' : ''}>${n}</button>`).join('')}</div>
      <div class="two" id="vs"><select id="mv"></select><select id="lv"></select></div>
      <p class="hint" id="vh"></p>
      <label class="fl">Game Directory</label>
      <label class="chk"><input type="checkbox" id="sep"> Use separate installation folder</label>
      <div class="dirrow"><input id="dir" type="text" readonly><button class="btn g" id="pd" title="Choose a folder">${ico('folder', 16)}</button></div>
      <button class="mo" id="mo" type="button">${ico('chev', 14)} More Options</button>
      <div class="opts" id="op">
        <label class="chk"><input type="checkbox" id="sn"> Show snapshots and betas</label>
        <label class="fl" for="ram">Memory (MB)</label><input id="ram" type="number" min="1024" step="512">
        <label class="fl" for="jv">Extra JVM arguments</label><input id="jv" type="text" autocomplete="off" spellcheck="false" placeholder="-XX:+UseG1GC">
      </div>
    </div>
    <div class="ft"><button class="btn g" id="cx">Cancel</button><button class="btn" id="ok">${edit ? 'Save' : 'Create'}</button></div>`);
  m.querySelector('.md').classList.add('dlg');
  const q = s => $(s, m);

  const draw = () => {   // everything that depends on the chosen loader / version
    const nm = `${LD[st.loader]} ${st.version}`; q('#n').placeholder = 'Unnamed installation';
    $$('#ld button', m).forEach(b => b.classList.toggle('on', b.dataset.l === st.loader));
    q('#pv').innerHTML = thumb({ ...(edit || {}), name: st.name || nm, version: st.version, loader: st.loader }, 64);
    const key = st.snap + '|' + st.version;   // the version list only changes with "show snapshots" - don't rebuild ~800 options on every loader click
    if (q('#mv').dataset.k !== key) {
      const ids = vlist(); if (!ids.includes(st.version)) ids.unshift(st.version);
      q('#mv').innerHTML = ids.map(v => `<option ${v === st.version ? 'selected' : ''}>${esc(v)}</option>`).join(''); q('#mv').dataset.k = key;
    }
    q('#vs').style.gridTemplateColumns = st.loader === 'vanilla' ? '1fr' : '1fr 1fr'; q('#lv').style.display = st.loader === 'vanilla' ? 'none' : '';
    const sep = st.sep; q('#sep').checked = sep; q('#pd').disabled = sep;
    q('#dir').value = sep ? 'Stored inside the launcher folder' : (st.dir || 'Choose a folder...'); q('#dir').disabled = sep;
    const changed = edit && ((edit.loader || 'vanilla') !== st.loader || edit.version !== st.version);
    q('#vh').textContent = changed ? 'Changing the version or loader can break mods you already installed.' : '';
  };
  let tok = 0;
  async function loadLoaderVersions() {
    if (st.loader === 'vanilla') return; const my = ++tok, sel = q('#lv'); sel.disabled = true; sel.innerHTML = '<option>Loading...</option>';
    let r; try { r = await api.loaderVersions({ loader: st.loader, mc: st.version }); } catch { r = { ok: false }; } if (my !== tok || !m.isConnected) return;
    const list = r && r.ok !== false ? r.versions : [];
    if (!list.length) { st.lv = ''; sel.innerHTML = `<option value="">${r && r.ok === false ? 'Latest (offline)' : 'No build for ' + esc(st.version)}</option>`; sel.disabled = !!(r && r.ok !== false); return; }
    if (st.lv && !list.some(v => v.id === st.lv)) st.lv = '';
    sel.innerHTML = `<option value="">Latest (${esc(list[0].id)})</option>` + list.map(v => `<option value="${esc(v.id)}" ${v.id === st.lv ? 'selected' : ''}>${esc(v.id)}${v.stable ? '' : ' (beta)'}</option>`).join('');
    sel.disabled = false;
  }
  draw(); loadLoaderVersions();
  q('#n').value = st.name; q('#ram').value = st.ram; q('#ram').placeholder = `Default (${S.ram || 2048})`; q('#jv').value = st.jvm; q('#sn').checked = st.snap;
  if (edit && (edit.ram || edit.jvmArgs || st.snap)) { q('#op').classList.add('open'); q('#mo').classList.add('open'); }

  q('#ld').onclick = e => { const b = e.target.closest('[data-l]'); if (!b || b.disabled || b.dataset.l === st.loader) return; st.loader = b.dataset.l; st.lv = ''; draw(); loadLoaderVersions(); };
  q('#mv').onchange = e => { st.version = e.target.value; st.lv = ''; draw(); loadLoaderVersions(); };
  q('#lv').onchange = e => { st.lv = e.target.value; };
  q('#n').oninput = e => { st.name = e.target.value; };
  q('#ram').oninput = e => { st.ram = e.target.value; }; q('#jv').oninput = e => { st.jvm = e.target.value; };
  q('#sn').onchange = e => { st.snap = e.target.checked; draw(); };
  q('#mo').onclick = () => { q('#op').classList.toggle('open'); q('#mo').classList.toggle('open'); };
  q('#sep').onchange = async e => { st.sep = e.target.checked; if (!st.sep && !st.dir) st.dir = await api.defaultDir(); draw(); };
  q('#pd').onclick = async () => { const d = await api.pickDir(); if (d) { st.dir = d; draw(); } };
  q('#x').onclick = q('#cx').onclick = () => m.close();
  m.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') q('#ok').click(); };

  q('#ok').onclick = async () => {
    const ok = q('#ok'); if (ok.disabled) return; ok.disabled = true;
    try {
      let name = st.name.trim() || `${LD[st.loader]} ${st.version}`;
      const patch = { version: st.version, loader: st.loader, loaderVersion: st.lv || null, ram: +st.ram || null, jvmArgs: st.jvm.trim(), dir: st.sep ? null : (st.dir || await api.defaultDir()) };
      if (edit) {
        if (name !== edit.name) { const r = await api.renameInstance({ old: edit.name, name }); if (r.ok === false) { ok.disabled = false; return toast(r.message); } S = r; }
        await save({ instances: S.instances.map(i => i.name === name ? { ...i, ...patch, ...(i.version !== patch.version ? { auto: null } : {}) } : i) });
        m.remove(); toast('Installation saved');
        if (cur.p === 'instance') { cur = { p: 'instance', arg: name }; } render();
      } else {
        const base = name; let k = 2; while (S.instances.some(i => i.name === name)) name = `${base} (${k++})`;
        await save({ instances: [{ name, ...patch, played: 0 }, ...S.instances], selected: name });
        m.remove(); toast(`Created "${name}"`); if (cur.p === 'home' || cur.p === 'library') render();
      }
    } catch (e) { ok.disabled = false; toast(e.message || 'Could not save'); }
  };
  setTimeout(() => q('#n').focus(), 30);
}
const createModal = () => installDialog();

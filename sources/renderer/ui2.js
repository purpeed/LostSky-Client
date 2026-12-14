// Accounts, loaders and real launching. Overrides the page builders from app.js.
let LOG = [];
const sync = async () => { S = await api.getSettings(); const a = S.accounts.find(x => x.uuid === S.active); if (a) S.username = a.name; who(); };
api.on('log', l => { LOG.push(l); LOG = LOG.slice(-300); const p = $('#log'); if (p) { p.textContent = LOG.join('\n'); p.scrollTop = p.scrollHeight; } });
api.on('toast', m => toast(m));
api.on('accounts', async () => { await sync(); if ($('#accts')) drawAccts(); });
const goHome = () => document.querySelector('nav button[data-page=home]').click();
async function play(inst) {
  if (!inst) return toast('Create an instance first');
  LOG = []; goHome(); const r = await api.play(inst); if (!r.ok) toast(r.message);
}

pages.home = function () {
  const last = S.instances[0];
  view.innerHTML = `<div class="hero"><h1>Welcome back, ${esc(S.username)}</h1>
    <p class="sub">${last ? `Ready: ${esc(last.name)} (${esc(last.version)} ${esc(last.loader || 'vanilla')})` : 'Create an instance to get started.'}</p>
    <button class="btn" id="play">PLAY</button></div><pre id="log" style="background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;height:220px;overflow:auto;font-size:12px;color:var(--mute);white-space:pre-wrap">${esc(LOG.join('\n'))}</pre>`;
  $('#play').onclick = () => play(last);
};

pages.instances = async function () {
  view.innerHTML = `<h1>Instances</h1><p class="sub">Pick a Minecraft version and a mod loader.</p>
    <div class="row"><input id="n" placeholder="Instance name"><select id="v"><option>Loading...</option></select>
    <select id="l"><option>vanilla</option><option>fabric</option><option>quilt</option></select><button class="btn" id="add">Create</button></div><div class="grid" id="list"></div>`;
  const draw = () => {
    $('#list').innerHTML = S.instances.map((i, k) => `<div class="card" style="animation-delay:${k * 40}ms"><h3>${esc(i.name)}</h3><p>Minecraft ${esc(i.version)} - ${esc(i.loader || 'vanilla')}</p>
      <div class="row" style="margin:10px 0 0"><button class="btn" data-p="${k}">Play</button><button class="btn ghost" data-d="${k}">Delete</button></div></div>`).join('') || '<p class="sub">No instances yet.</p>';
    view.querySelectorAll('[data-p]').forEach(b => b.onclick = () => play(S.instances[b.dataset.p]));
    view.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { S = await api.setSettings({ instances: S.instances.filter((_, k) => k != b.dataset.d) }); draw(); });
  };
  draw();
  V ??= await api.versions();
  $('#v').innerHTML = V.versions.filter(v => v.type === 'release').map(v => `<option>${esc(v.id)}</option>`).join('');
  $('#add').onclick = async () => {
    const name = $('#n').value.trim(); if (!name) return toast('Name it first');
    S = await api.setSettings({ instances: [{ name, version: $('#v').value, loader: $('#l').value }, ...S.instances] }); draw(); toast('Instance created');
  };
};

function drawAccts() {
  $('#accts').innerHTML = S.accounts.map(a => `<div class="card"><h3>${esc(a.name)} ${a.uuid === S.active ? '(active)' : ''}</h3><p>${a.type === 'microsoft' ? 'Microsoft (premium)' : 'Offline'}</p>
    <div class="row" style="margin:8px 0 0"><button class="btn ghost" data-use="${a.uuid}">Use</button><button class="btn ghost" data-rm="${a.uuid}">Remove</button></div></div>`).join('') || '<p class="sub">No account yet.</p>';
  view.querySelectorAll('[data-use]').forEach(b => b.onclick = async () => { await api.useAccount(b.dataset.use); await sync(); drawAccts(); });
  view.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { await api.removeAccount(b.dataset.rm); await sync(); drawAccts(); });
}

pages.settings = function () {
  const cols = ['#9b5de5', '#00f5d4', '#f15bb5', '#fee440', '#ff6b35', '#4cc9f0', '#80ed99'];
  view.innerHTML = `<h1>Settings</h1><p class="sub">Accounts, memory and looks.</p>
    <h3>Accounts</h3><div class="grid" id="accts" style="margin:10px 0"></div>
    <div class="row"><button class="btn" id="ms">Sign in with Microsoft</button>
      <input id="off" placeholder="Offline username"><button class="btn ghost" id="addoff">Add offline</button></div>
    <p class="sub" id="msinfo"></p>
    <h3>Memory (MB)</h3><div class="row" style="margin-top:8px"><input id="ram" type="number" min="1024" step="512" value="${S.ram || 2048}"></div>
    <h3>Accent color</h3><div class="row" style="margin-top:8px">${cols.map(c => `<div class="sw ${c === S.accent ? 'on' : ''}" data-c="${c}" style="background:${c}"></div>`).join('')}<input type="color" id="cp" value="${S.accent}"></div>
    <div class="row"><label><input type="checkbox" id="fx2" ${S.effect ? 'checked' : ''}> Animated shards</label></div>`;
  drawAccts();
  $('#ms').onclick = async () => {
    $('#msinfo').textContent = 'Contacting Microsoft...';
    const r = await api.msLogin();
    $('#msinfo').innerHTML = r.ok ? `A browser tab opened. Enter code <b style="color:var(--accent);font-size:18px">${esc(r.code)}</b> at ${esc(r.uri)} and sign in. Waiting...` : esc(r.message);
  };
  $('#addoff').onclick = async () => { const r = await api.addOffline($('#off').value); if (!r.ok) toast(r.message); };
  $('#ram').onchange = async e => { S = await api.setSettings({ ram: Math.max(1024, +e.target.value || 2048) }); toast('Saved'); };
  const pick = async c => { S = await api.setSettings({ accent: c }); setAccent(c); pages.settings(); };
  view.querySelectorAll('.sw').forEach(s => s.onclick = () => pick(s.dataset.c));
  $('#cp').onchange = e => pick(e.target.value);
  $('#fx2').onchange = async e => { S = await api.setSettings({ effect: e.target.checked }); fx.on = S.effect; };
};
sync();

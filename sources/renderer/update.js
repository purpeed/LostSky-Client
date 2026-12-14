// Updates: a button in the title bar appears when the public releases repo has a newer version; one click downloads and installs it.
window.APPVER = '';
let UPD = null;   // the last check result, only while a newer version exists
const paintUpd = () => { const b = $('#upd'); if (!b) return; b.hidden = !UPD; if (UPD && UPD.required) requiredDialog(); if (UPD) { b.innerHTML = `${ico('dl', 14)} Update to ${esc(UPD.latest)}`; b.title = 'A new version of LostSky Client is available'; } };
async function checkUpdate() {
  window.UPD_CHECKED = true;
  try {
    const r = await api.updateCheck();
    if (r && r.ok !== false) { UPD = r.available ? r : null; paintUpd(); }
    return r;
  } catch (e) { return { ok: false, message: 'Could not check for updates.' }; }
}
// The installed version was deleted on GitHub: a dialog that cannot be closed, the only way on is installing the published version.
let REQ = null;
function requiredDialog() {
  if (REQ && REQ.isConnected) return;
  const m = REQ = modal(`<h3 style="margin-top:0">This version is no longer available</h3>
    <p class="sub">Version <b>${esc(window.APPVER)}</b> was removed. Install <b>${esc(UPD.latest)}</b> to keep using LostSky Client.</p>
    <p class="sub" style="font-size:12px">The launcher closes, installs it and opens again. Your accounts, installations and worlds are kept.</p>
    <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn" id="uy">${ico('dl', 14)} Install ${esc(UPD.latest)}</button></div>`);
  m.style.zIndex = 1000; m.onclick = null; m.close = () => {};   // no backdrop click, no closing
  $('#uy', m).onclick = async () => {
    const b = $('#uy', m); b.disabled = true; b.textContent = 'Starting...';
    try { const r = await api.updateInstall(); if (r && r.ok === false) throw new Error(r.message); }
    catch (e) { toast((e && e.message) || 'The update failed.'); b.disabled = false; b.innerHTML = `${ico('dl', 14)} Install ${esc(UPD.latest)}`; }
  };
}
function updateDialog() {
  if (UPD && UPD.required) return requiredDialog();
  if (!UPD) return;
  const mb = UPD.size ? ' · ' + (UPD.size / 1048576).toFixed(0) + ' MB' : '';
  const m = modal(`<h3 style="margin-top:0">Update available</h3><p class="sub">${esc(window.APPVER)} → <b>${esc(UPD.latest)}</b>${mb}</p>
    ${UPD.notes.trim() ? `<div class="unotes">${md(UPD.notes.trim())}</div>` : ''}
    <p class="sub" style="font-size:12px">The launcher closes, installs the new version and opens again. Your accounts, installations and worlds are kept.</p>
    <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn g" id="ul">Later</button><button class="btn" id="uy">${ico('dl', 14)} Update now</button></div>`);
  $('#ul', m).onclick = () => m.close();
  $('#uy', m).onclick = async () => {
    const b = $('#uy', m); b.disabled = true; b.textContent = 'Starting...';
    const r = await api.updateInstall();
    if (r && r.ok === false) { toast(r.message || 'The update failed.'); b.disabled = false; b.innerHTML = `${ico('dl', 14)} Update now`; } else m.close();   // the progress card (bottom right) shows the rest
  };
}
// Settings > About: version line + "Check for updates"
window.aboutUpdate = function () {
  const box = $('#aupd'); if (!box) return;
  const draw = () => {
    box.innerHTML = UPD ? `<p class="upd-row">Version <b>${esc(UPD.latest)}</b> is available. <button class="btn sm" id="aup">Update now</button></p>`
      : `<p class="upd-row"><button class="btn g sm" id="achk">Check for updates</button><span id="amsg"></span></p>`;
    const u = $('#aup'); if (u) u.onclick = updateDialog;
    const c = $('#achk'); if (c) c.onclick = async () => {
      c.disabled = true; $('#amsg').textContent = 'Checking...';
      const r = await checkUpdate(); if (!box.isConnected) return;
      if (UPD) return draw();
      c.disabled = false; $('#amsg').textContent = r && r.ok !== false ? 'You are on the latest version.' : (r && r.message) || 'Could not check for updates.';
    };
  };
  draw();
};
$('#upd').onclick = updateDialog;
(async () => { try { window.APPVER = (await api.appInfo()).version; const t = $('#tbt'); if (t) t.textContent = 'LostSky Client ' + window.APPVER; } catch {} })();
setTimeout(() => { if (!window.UPD_CHECKED) checkUpdate(); }, 15000); setInterval(checkUpdate, 4 * 3600e3);   // the first check happens on the loading screen (ext.js boot)

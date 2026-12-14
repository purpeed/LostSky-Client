// Accounts: offline + Microsoft (device-code flow -> Xbox Live -> XSTS -> Minecraft)
const crypto = require('crypto');
const CLIENT_ID = process.env.LOSTSKY_MS_CLIENT_ID || '205bb743-6e8e-4fe2-ad44-ffe0cc4950c1'; // same one your Python launcher bundled
const SCOPE = 'XboxLive.signin offline_access';
const TOKEN = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function call(url, body, form) {
  const r = await fetch(url, { method: 'POST',
    headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json', Accept: 'application/json' },
    body: form ? new URLSearchParams(body).toString() : JSON.stringify(body) });
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
}

function offline(name) {
  const b = crypto.createHash('md5').update('OfflinePlayer:' + name).digest();
  b[6] = (b[6] & 0x0f) | 0x30; b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.toString('hex');
  return { type: 'offline', name, uuid: `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`, token: '0' };
}

async function deviceStart() {
  const r = await call('https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode', { client_id: CLIENT_ID, scope: SCOPE }, true);
  if (!r.ok) throw new Error(r.data.error_description || `Microsoft sign-in unavailable (${r.status})`);
  return r.data;
}

async function devicePoll(d) {
  const end = Date.now() + d.expires_in * 1000; let wait = (d.interval || 5) * 1000;
  while (Date.now() < end) {
    await sleep(wait);
    const r = await call(TOKEN, { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: CLIENT_ID, device_code: d.device_code }, true);
    if (r.ok) return complete(r.data);
    const e = r.data.error;
    if (e === 'authorization_pending') continue;
    if (e === 'slow_down') { wait += 5000; continue; }
    throw new Error(r.data.error_description || e);
  }
  throw new Error('Sign-in timed out');
}

const XERR = { 2148916233: 'This Microsoft account has no Xbox profile. Sign in once at xbox.com to create one.',
  2148916238: 'This is a child account. Add it to a Microsoft Family and allow online play.' };

async function complete(msa) {
  const xbl = await call('https://user.auth.xboxlive.com/user/authenticate', { Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: 'd=' + msa.access_token }, RelyingParty: 'http://auth.xboxlive.com', TokenType: 'JWT' });
  if (!xbl.ok) throw new Error('Xbox Live login failed (' + xbl.status + ')');
  const xsts = await call('https://xsts.auth.xboxlive.com/xsts/authorize', { Properties: { SandboxId: 'RETAIL', UserTokens: [xbl.data.Token] }, RelyingParty: 'rp://api.minecraftservices.com/', TokenType: 'JWT' });
  if (!xsts.ok) throw new Error(XERR[xsts.data.XErr] || 'Xbox authorization failed (' + (xsts.data.XErr || xsts.status) + ')');
  const uhs = xsts.data.DisplayClaims.xui[0].uhs;
  const mc = await call('https://api.minecraftservices.com/authentication/login_with_xbox', { identityToken: `XBL3.0 x=${uhs};${xsts.data.Token}` });
  if (!mc.ok) throw new Error('Minecraft login failed (' + mc.status + ')');
  const pr = await fetch('https://api.minecraftservices.com/minecraft/profile', { headers: { Authorization: 'Bearer ' + mc.data.access_token } });
  if (pr.status === 404) throw new Error('This account does not own Minecraft: Java Edition.');
  if (!pr.ok) throw new Error('Could not load Minecraft profile (' + pr.status + ')');
  const p = await pr.json();
  return { type: 'microsoft', name: p.name, uuid: p.id, token: mc.data.access_token, refresh: msa.refresh_token, expires: Date.now() + mc.data.expires_in * 1000 };
}

async function refresh(acct) {
  const r = await call(TOKEN, { grant_type: 'refresh_token', client_id: CLIENT_ID, refresh_token: acct.refresh, scope: SCOPE }, true);
  if (!r.ok) throw new Error('Session expired - please sign in with Microsoft again.');
  return complete(r.data);
}

module.exports = { offline, deviceStart, devicePoll, refresh };

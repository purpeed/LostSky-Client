// In-launcher updates: asks the public releases repo for its newest release, downloads the installer and starts it.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const REPO = '';   // 'owner/repo' of YOUR releases; empty = updates off
const parse = v => String(v || '').trim().replace(/^v/i, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
const newer = (a, b) => { const x = parse(a), y = parse(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

const HDR = { Accept: 'application/vnd.github+json', 'User-Agent': 'LostSkyClient' };

// Is the release of the version that is installed right now still on GitHub? Only a clear "404" on both tag spellings counts as deleted;
// network errors, rate limits and anything else answer "still there", so a bad connection never locks anybody out.
async function stillPublished(current) {
  const v = String(current || '').replace(/^v/i, '');
  for (const tag of ['v' + v, v]) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${encodeURIComponent(tag)}`, { headers: HDR, signal: AbortSignal.timeout(10000) });
    if (r.status !== 404) return true;
  }
  return false;
}

// opts.enforce: also detect that the installed version was deleted on GitHub (required = it must be replaced by the version that is published now).
async function check(current, opts = {}) {
  if (!REPO) return { ok: true, available: false, current };
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: HDR, signal: AbortSignal.timeout(10000) });
  if (r.status === 404) return { ok: true, available: false, current };   // nothing published yet
  if (!r.ok) throw new Error(r.status === 403 ? 'GitHub is limiting requests right now, try again later.' : 'GitHub answered HTTP ' + r.status);
  const j = await r.json(), latest = String(j.tag_name || '').replace(/^v/i, '');
  const a = (j.assets || []).find(x => /^LostSkyClient-Setup-.+\.exe$/i.test(x.name) && x.browser_download_url);   // a release whose installer is still uploading does not count
  let required = false;
  if (opts.enforce && a && latest !== String(current).replace(/^v/i, '')) { try { required = !(await stillPublished(current)); } catch {} }
  // a deleted version is replaced by whatever is published now, even when that is an older number
  return { ok: true, current, latest, required, available: !!a && (required || newer(latest, current)), notes: String(j.body || ''), page: j.html_url, name: a && a.name, url: a && a.browser_download_url, size: a && a.size, digest: a && a.digest };
}

// Downloads the installer into dir (progress: onProgress(got, total)); checks size and, when GitHub provides one, the SHA-256.
async function download(info, onProgress, dir) {
  if (!info.url || !info.url.startsWith(`https://github.com/${REPO}/releases/download/`)) throw new Error('Unexpected download address.');
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, path.basename(info.name)), tmp = dest + '.part';
  const res = await fetch(info.url, { headers: { 'User-Agent': 'LostSkyClient' }, signal: AbortSignal.timeout(15 * 60e3) });
  if (!res.ok) throw new Error('Download failed: HTTP ' + res.status);
  const total = info.size || +res.headers.get('content-length') || 0, hash = crypto.createHash('sha256'), ws = fs.createWriteStream(tmp);
  let got = 0;
  try {
    for await (const chunk of res.body) {
      hash.update(chunk); if (!ws.write(chunk)) await new Promise(r => ws.once('drain', r));
      got += chunk.length; onProgress && onProgress(got, total);
    }
    await new Promise((r, j) => ws.end(e => e ? j(e) : r()));
  } catch (e) { ws.destroy(); fs.rmSync(tmp, { force: true }); throw e; }
  const want = /^sha256:([0-9a-f]{64})$/i.exec(info.digest || '');
  if ((total && got !== total) || (want && hash.digest('hex') !== want[1].toLowerCase())) { fs.rmSync(tmp, { force: true }); throw new Error('The download is damaged or incomplete, please try again.'); }
  fs.renameSync(tmp, dest); return dest;
}

// /S = no wizard, --updated = keep your data and start the launcher again at the end, --force-run = start it even though it is silent
function run(file) { const c = cp.spawn(file, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }); c.unref(); }

module.exports = { check, download, run, newer, REPO };

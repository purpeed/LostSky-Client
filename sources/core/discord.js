// Discord Rich Presence without any dependency: talks to the Discord desktop app over its local IPC pipe/socket.
// Shows "Minecraft <version>" plus where you are (main menu, singleplayer, "Playing <server name>"). The server address is never shown.
const net = require('net'), https = require('https'), path = require('path'), { execFile, spawn } = require('child_process');

const INVITE = '';   // your Discord invite link (empty = no Join button)
let cfg = { on: false, id: '', image: '' };
let sock = null, ready = false, buf = Buffer.alloc(0), retry = null, throttle = null, lastSend = 0, note = 'Off';
let G = null;                                   // running game: { inst, start, mode, server }
const appStart = Date.now();
const LD = { vanilla: 'Vanilla', fabric: 'Fabric', quilt: 'Quilt' };

const pipePaths = () => {
  if (process.platform === 'win32') return Array.from({ length: 10 }, (_, i) => `\\\\?\\pipe\\discord-ipc-${i}`);
  const base = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || process.env.TMP || process.env.TEMP || '/tmp';
  const dirs = [base, path.join(base, 'snap.discord'), path.join(base, 'app/com.discordapp.Discord'), '/tmp'];
  return dirs.flatMap(d => Array.from({ length: 10 }, (_, i) => path.join(d, `discord-ipc-${i}`)));
};
const pack = (op, obj) => { const d = Buffer.from(JSON.stringify(obj)), h = Buffer.alloc(8); h.writeInt32LE(op, 0); h.writeInt32LE(d.length, 4); return Buffer.concat([h, d]); };

function tryPaths(list, done) {
  const next = i => {
    if (i >= list.length) return done(null);
    const s = net.createConnection(list[i]); let ok = false;
    s.once('connect', () => { ok = true; done(s); });
    s.once('error', () => { if (!ok) next(i + 1); });
  };
  next(0);
}

function connect() {
  if (!cfg.on || sock) return;
  note = 'Connecting...';
  tryPaths(pipePaths(), s => {
    if (!s) { note = 'Discord is not running'; return schedule(); }
    sock = s; ready = false; buf = Buffer.alloc(0); note = 'Connected to Discord, waiting...';
    s.write(pack(0, { v: 1, client_id: cfg.id }));
    s.on('data', d => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 8) {
        const op = buf.readInt32LE(0), len = buf.readInt32LE(4); if (buf.length < 8 + len) break;
        let msg = {}; try { msg = JSON.parse(buf.subarray(8, 8 + len).toString()); } catch {} buf = buf.subarray(8 + len);
        if (op === 3) s.write(pack(4, msg));                                        // ping -> pong
        else if (op === 2) { note = 'Discord refused the Application ID'; s.destroy(); }
        else if (op === 1 && msg.evt === 'READY') { ready = true; note = 'Connected'; push(true); }
        else if (op === 1 && msg.evt === 'ERROR') note = 'Discord error: ' + (msg.data?.message || 'unknown');
        else if (op === 1 && msg.cmd === 'SET_ACTIVITY') note = 'Connected - presence sent';
      }
    });
    const lost = () => { if (sock === s) { sock = null; ready = false; if (cfg.on) { if (note === 'Connected') note = 'Disconnected'; schedule(); } } };
    s.on('close', lost); s.on('error', lost);
  });
}
function schedule() { clearTimeout(retry); if (cfg.on) retry = setTimeout(() => { retry = null; connect(); }, 15000); }
function closeSock() { clearInterval(svTimer); svTimer = null; clearTimeout(retry); clearTimeout(throttle); retry = throttle = null; if (sock) { try { sock.destroy(); } catch {} } sock = null; ready = false; }
function close() { stopWatch(); stopTitle(); closeSock(); }   // app quitting

let who = () => null;                            // set by main.js: returns the account in use
// small round head in the corner of the big icon: real head for Microsoft accounts, the default head for offline ones
const head = () => {
  const a = who(); if (!a) return {};
  const id = a.type === 'microsoft' && a.uuid ? String(a.uuid).replace(/-/g, '') : 'MHF_Steve';
  return { small_image: `https://mc-heads.net/avatar/${id}/64`, small_text: a.name };
};
const img = text => cfg.image ? { assets: { large_image: cfg.image, large_text: text, ...head() } } : (who() ? { assets: head() } : {});
// ---- server list from the LostSky API ----
// GET <APIS>  ->  { "servers": [ { "name": "PvPHQ", "ip": ["pvphq.net"], "icon": "https://.../icon.png" } ] }
// When the server you join matches an "ip" (subdomains match too), the presence shows its name and icon (never the address).
const APIS = [];   // your own server-list URLs (format: servers.example.json)
let SV = [], svOk = false, svAt = 0, svTimer = null;   // svOk: the list was loaded at least once
const hostOf = a => String(a || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[\/?#].*$/, '');
function parseServers(j) {
  const arr = Array.isArray(j) ? j : Array.isArray(j && j.servers) ? j.servers : [];
  return arr.filter(e => e && typeof e === 'object').map(e => {
    const icon = String(e.icon || '').trim();
    return { name: String(e.name || '').trim().slice(0, 60), icon: /^https:\/\/\S{3,230}$/.test(icon) ? icon : '',
      hosts: [].concat(e.ip || e.ips || e.address || e.addresses || []).map(hostOf).filter(Boolean) };
  }).filter(e => e.name.length >= 2 && e.hosts.length);
}
function loadServers(force) {
  if (!cfg.on || (!force && Date.now() - svAt < 5 * 60000)) return;
  svAt = Date.now();
  const next = i => {
    if (i >= APIS.length) return;
    const fail = () => next(i + 1);
    const req = https.get(APIS[i], { timeout: 8000, headers: { 'User-Agent': 'LostSkyClient', Accept: 'application/json' } }, res => {
      if (res.statusCode !== 200) { res.resume(); return fail(); }
      const chunks = []; let n = 0;
      res.on('data', d => { n += d.length; if (n > 512 * 1024) req.destroy(); else chunks.push(d); });
      res.on('error', () => {});
      res.on('end', () => {
        let list; try { list = parseServers(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { return fail(); }
        SV = list; svOk = true; if (G && G.mode === 'server') push();
      });
    });
    req.on('timeout', () => req.destroy()); req.on('error', fail);
  };
  next(0);
}
function mapped(server) {                       // "play.example.net" or "play.example.net:25570" -> API entry (or null)
  if (!server) return null;
  const full = hostOf(server), host = full.replace(/:\d+$/, '');
  return SV.find(e => e.hosts.some(h => h === full || h === host || (!/:\d+$/.test(h) && host.endsWith('.' + h)))) || null;
}

function activity() {
  const a = activity0();   // the "Join Discord" button (up to 2 buttons are allowed; Discord does not show your own buttons to you, only to others)
  if (INVITE) a.buttons = [{ label: 'Join Discord', url: INVITE }];
  return a;
}
function activity0() {
  // Discord shows the app name ("LostSky Client") on top. Details: "Minecraft <version>". State: where you are; on a listed server it says "Playing <server name>" (the address is never shown).
  if (!G) return { details: 'In the launcher', timestamps: { start: Math.floor(appStart / 1000) }, ...img('LostSky Client') };
  const i = G.inst || {}, mp = G.mode === 'server' ? mapped(G.server) : null, ver = String(i.version || '').trim();
  const where = G.mode === 'server' ? (mp ? 'Playing ' + mp.name : svOk ? 'In a private server' : 'On a multiplayer server')
    : G.mode === 'single' ? 'Singleplayer world' : G.mode === 'starting' ? 'Launching...' : 'In the main menu';
  const tip = `${LD[i.loader || 'vanilla'] || 'Vanilla'} ${ver}`.trim();
  const base = { details: `Minecraft ${ver}`.trim(), state: where, timestamps: { start: Math.floor(G.start / 1000) } };
  if (mp && mp.icon) return { ...base, assets: { large_image: mp.icon, large_text: `${mp.name} - ${tip}`, ...head() } };
  return { ...base, ...img(tip) };
}
// Discord allows an update every ~15 s; we send at most one every 4 s and always the newest state
function push(now) {
  if (!ready || !sock) return;
  const wait = now ? 0 : Math.max(0, 4000 - (Date.now() - lastSend));
  if (throttle) return;
  throttle = setTimeout(() => {
    throttle = null; if (!ready || !sock) return; lastSend = Date.now();
    try { sock.write(pack(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: activity() }, nonce: String(Date.now()) })); } catch {}
  }, wait);
}

function configure(s) {
  const id = String(s.discordId || '').trim(), on = !!s.discordOn && /^\d{15,25}$/.test(id), changed = id !== cfg.id;
  cfg = { on, id, image: String(s.discordImage || '').trim() };
  if (!on) { stopWatch(); closeSock(); note = s.discordOn ? 'Enter a valid Application ID' : 'Off'; return; }   // the game-window watcher keeps running: the launcher needs it even without Discord
  if (changed && sock) closeSock();
  if (!sock) connect(); else push();
  if (G && G.pid && !T) startTitle(G.pid);
  loadServers(); if (!svTimer) { svTimer = setInterval(() => loadServers(true), 30 * 60000); svTimer.unref && svTimer.unref(); }
}
// Minecraft doesn't log anything when you leave a multiplayer server, so we also watch the game's own TCP connections:
// once the connection to the server is gone, the presence goes back to "In the main menu".
let W = null, lastMine = null;                  // W: { pid, port, mine, miss, since, skip, t } - the running watch
function conns(pid, cb) {                       // remote endpoints the game process currently has open (null = could not check)
  const win = process.platform === 'win32';
  const [cmd, args] = win ? ['netstat', ['-ano']] : ['lsof', ['-nP', '-a', '-p', String(pid), '-iTCP', '-sTCP:ESTABLISHED', '-Fn']];
  execFile(cmd, args, { windowsHide: true, timeout: 8000, maxBuffer: 16 * 1024 * 1024 }, (err, out) => {
    if (err && !(!win && err.code === 1)) return cb(null);   // lsof exits 1 when there is simply nothing open
    const list = [];
    for (const l of String(out || '').split(/\r?\n/)) {
      let loc, rem;
      if (win) { const p = l.trim().split(/\s+/); if (p[0] !== 'TCP' || p[4] !== String(pid)) continue; loc = p[1]; rem = p[2]; }
      else { const m = /^n(.+)->(.+)$/.exec(l); if (!m) continue; loc = m[1]; rem = m[2]; }
      const k = rem.lastIndexOf(':'), ip = rem.slice(0, k), port = +rem.slice(k + 1);
      if (!port || /^(127\.|\[?::1\]?$|\[?::\]?$|0\.0\.0\.0)/.test(ip)) continue;
      list.push({ key: loc + '>' + rem, port });
    }
    cb(list);
  });
}
function stopWatch() { if (W) { clearTimeout(W.t); if (W.mine) lastMine = W.mine; } W = null; }
function startWatch(pid, port) {
  const skip = (W && W.mine) || lastMine;       // a lingering socket of the previous server must not count as the new one
  stopWatch(); if (!cfg.on || !pid) return;
  const w = W = { pid, port, mine: null, miss: 0, since: Date.now(), skip, t: null };
  const tick = () => conns(pid, list => {
    if (W !== w) return;
    if (list) {
      if (!w.mine) {                            // find the connection to the server (same port as logged, else any non-web port)
        const c = list.find(c => c.port === port && c.key !== w.skip) || list.find(c => c.port !== 80 && c.port !== 443 && c.key !== w.skip);
        if (c) w.mine = c.key; else if (Date.now() - w.since > 30000) return stopWatch();
      } else if (list.some(c => c.key === w.mine)) w.miss = 0;
      else if (++w.miss >= 2) { stopWatch(); if (G && G.mode === 'server') { G.mode = 'menu'; G.server = null; G.leftAt = Date.now(); push(); } return; }
    }
    w.t = setTimeout(tick, 4000);
  });
  w.t = setTimeout(tick, 1500);
}

// Windows: Minecraft's window title tells us where we are - "Minecraft 1.20.1" in the menus, "Minecraft 1.20.1 - Singleplayer" / "- Multiplayer (...)" inside a world -
// and the window disappearing means the game was closed (Alt+F4 etc.), even if the Java process takes a while to exit. One small PowerShell loop reads it every second.
let T = null, onClosed = null;
// The game was closed by the player (Alt+F4, the window X, Quit Game): clear the presence at once and tell main.js, which resets the Stop button
// and makes sure the Java process really ends (it can linger for a long time, or forever, after its window is gone).
function closed(g) {
  if (G !== g) return;
  G = null; stopWatch(); stopTitle(); clearTimeout(g.leaveT); push(true);
  try { onClosed && onClosed(); } catch {}
}
function stopTitle() { if (T) { try { T.kill(); } catch {} } T = null; }
function onTitle(g, handle, title) {
  if (G !== g) return;
  if (!handle || handle === '0') {              // no game window (only trusted after we have seen one)
    if (g.win && ++g.nowin >= 3) closed(g);
    return;
  }
  g.win = true; g.nowin = 0;
  if (Date.now() < (g.quiet || 0)) return;       // just joined/hopped: the title still belongs to the previous server, ignore it for a few seconds
  if (/ - /.test(title)) {
    g.inWorld = true; g.out = 0;
    // we wrongly dropped to the menu (fast server hopping) but the title says we are on a server again -> go back to it
    if (g.mode === 'menu' && /Multiplayer/i.test(title) && g.lastServer && Date.now() - (g.leftAt || 0) > 8000) {
      if (++g.back >= 2) { g.back = 0; g.mode = 'server'; g.server = g.lastServer; g.since = Date.now(); if (g.port && g.pid) startWatch(g.pid, g.port); push(); }
    } else g.back = 0;
    return;
  }
  g.back = 0;
  // menu or loading screen: if we thought you were in a world/server, you have left it (a join that never completes is dropped after 25 s)
  if ((g.mode === 'server' || g.mode === 'single') && (g.inWorld ? ++g.out >= 2 : Date.now() - g.since > 25000)) { g.mode = 'menu'; g.server = null; g.inWorld = false; g.leftAt = Date.now(); stopWatch(); push(); }
}
function startTitle(pid) {
  stopTitle(); if (process.platform !== 'win32' || !pid) return;
  const g = G; let buf = '';
  const ps = `[Console]::OutputEncoding=[Text.Encoding]::UTF8;while($true){$p=Get-Process -Id ${Number(pid)} -ErrorAction SilentlyContinue;if(-not $p){'GONE';break};Write-Output ($p.MainWindowHandle.ToString()+'|'+$p.MainWindowTitle);Start-Sleep -Milliseconds 1000}`;
  let c; try { c = spawn('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return; }
  T = c; c.on('error', () => {}); c.on('exit', () => { if (T === c) T = null; });
  c.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); const k = l.indexOf('|'); if (k > 0) onTitle(g, l.slice(0, k), l.slice(k + 1)); } });
}

function game(inst, status, pid) {
  if (!inst || status === 'stopped') { G = null; stopWatch(); stopTitle(); }
  else if (!G || G.inst.name !== inst.name) G = { inst, start: Date.now(), mode: 'starting', server: null, port: 0, pid: pid || null, win: false, nowin: 0, inWorld: false, out: 0, since: 0, quiet: 0, leaveT: null, lastServer: null, leftAt: 0, back: 0 };
  else if (status === 'running' && G.mode === 'starting') G.mode = 'menu';
  if (G && status === 'running' && G.mode === 'starting') G.mode = 'menu';
  if (G && pid) { const first = !G.pid; G.pid = pid; if (first) startTitle(pid); if (G.mode === 'server' && G.port && !W) startWatch(G.pid, G.port); }
  push();
}
// read the game's log to find out where you are (a chunk can hold several lines, so every line is checked in order)
function line(chunk) {
  if (!G) return;
  if (/\]: Stopping!\s*$/m.test(String(chunk))) return closed(G);
  if (!cfg.on) return; let changed = false;
  for (const l of String(chunk).split(/\r?\n/)) {
    if (!G) break; let m;
    if ((m = /Connecting to ([^\s,]+), (\d+)/.exec(l))) {
      clearTimeout(G.leaveT); G.leaveT = null;
      G.mode = 'server'; G.port = +m[2]; G.server = G.lastServer = m[2] === '25565' ? m[1] : `${m[1]}:${m[2]}`;
      G.inWorld = false; G.out = 0; G.back = 0; G.since = Date.now(); G.quiet = Date.now() + 6000;
      startWatch(G.pid, G.port); loadServers();
    }
    else if (/Starting integrated minecraft server/i.test(l)) { clearTimeout(G.leaveT); G.leaveT = null; G.mode = 'single'; G.server = null; stopWatch(); G.inWorld = false; G.out = 0; G.since = Date.now(); G.quiet = Date.now() + 6000; }
    else if (/Stopping server|Disconnecting from|Disconnected from|Client disconnected/i.test(l) && G.mode !== 'starting') {
      // a server hop logs a disconnect right before/after the new "Connecting to": wait a moment and ignore the one that belongs to the previous server
      if (Date.now() - G.since < 6000) continue;
      const g = G; clearTimeout(g.leaveT);
      g.leaveT = setTimeout(() => { g.leaveT = null; if (G !== g) return; g.mode = 'menu'; g.server = null; g.inWorld = false; g.leftAt = Date.now(); stopWatch(); push(); }, 3500);
      continue;
    }
    else continue;
    changed = true;
  }
  if (changed) push();
}
module.exports = { configure, game, line, close, onClosed: f => { onClosed = f; }, status: () => note, setAccount: f => { who = f; }, refresh: () => push() };

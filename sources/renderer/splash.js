const q = new URLSearchParams(location.search);
for (const k of ['bg', 'surface', 'line', 'text', 'hi', 'accent']) if (/^#[0-9a-f]{6}$/i.test(q.get(k) || '')) document.documentElement.style.setProperty('--' + k, q.get(k));
document.getElementById('v').textContent = 'v' + (q.get('v') || '');
window.splashApi.onStatus(t => { document.getElementById('st').textContent = t; });

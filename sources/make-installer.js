// Builds the launcher (build.js) and wraps it into a Windows installer: dist/installer/LostSkyClient-Setup-<version>.exe
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = __dirname, log = m => console.log('[installer] ' + m);
const unpacked = path.join(root, 'dist', 'LostSkyClient-win32-x64');
const run = (args, label) => { const r = cp.spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' }); if (r.status !== 0) throw new Error(label + ' failed (see the messages above).'); };

try {
  log('Step 1/2: building the launcher...');
  run([path.join(root, 'build.js')], 'Launcher build');
  if (!fs.existsSync(path.join(unpacked, 'LostSkyClient.exe'))) throw new Error('dist/LostSkyClient-win32-x64/LostSkyClient.exe is missing.');

  const cli = path.join(root, 'node_modules', 'electron-builder', 'cli.js');
  if (!fs.existsSync(cli)) throw new Error('electron-builder is not installed. Run "npm install" first.');
  log('Step 2/2: creating the installer (first run downloads NSIS, needs internet)...');
  run([cli, '--win', 'nsis', '--x64', '--prepackaged', unpacked, '--publish', 'never'], 'Installer build');

  const out = path.join(root, 'dist', 'installer'), exe = fs.readdirSync(out).find(n => /^LostSkyClient-Setup-.*\.exe$/.test(n));
  if (!exe) throw new Error('The installer .exe was not created in ' + out);
  log('Done: ' + path.join(out, exe));
} catch (e) { console.error('\n[installer] ERROR: ' + (e && e.message || e)); process.exit(1); }

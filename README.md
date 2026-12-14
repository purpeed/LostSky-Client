# LostSky Client

A fast, clean Minecraft Java launcher for Fabric and Quilt, with mods, modpacks, resource packs and shaders built in. Made with Electron.

**Download:** get the latest Windows installer from the [Releases page](https://github.com/YOUR_GITHUB_NAME/LostSky-Client-Releases/releases/latest).

## Features

- **Installations:** Vanilla, Fabric and Quilt, each with its own folder, RAM, Java and JVM arguments
- **Mods and content:** browse and install mods, modpacks (.mrpack), resource packs and shaders from Modrinth or CurseForge, with a recommended version on top and one-click uninstall
- **Accounts:** Microsoft sign-in or offline accounts, with a 3D skin and cape editor
- **Discord presence:** shows your Minecraft version and where you are playing, and clears when the game closes
- **Background mode:** hide the launcher to the system tray while the game runs
- **Settings:** themes, smooth animations and hardware acceleration can be switched on or off
- **Java auto-detect:** finds installed Java versions or uses a runtime the launcher downloads

## Development

Requires Node 18 or newer. The launcher project is in the `sources` folder.

```
cd sources
npm install
npm start            # run the launcher
npm run build        # sources/dist/LostSkyClient-win32-x64 (run LostSkyClient.exe)
npm run installer    # sources/dist/installer/LostSkyClient-Setup-<version>.exe
```

On Windows you can also double-click **build.bat** (portable build) or **make-installer.bat** (build and installer) in the main folder. The first run needs internet to download Electron and NSIS.

## Publishing a version

1. Double-click **github-update.bat**.
2. Press Enter to publish the version in `package.json`, or type the version you want, like `1.0.1`.
3. Type one change per line. Press Enter on an empty line to finish.

The script saves `package.json`, commits with your change list and pushes. GitHub Actions then builds the installer and publishes it, with your change list as the release notes, to the public [LostSky-Launcher-Releases](https://github.com/YOUR_GITHUB_NAME/LostSky-Client-Releases) repo. Publishing a version that already exists replaces that release.

The workflow needs a secret named `RELEASES_TOKEN` (Settings > Secrets and variables > Actions) with write access to the releases repo.

## Project layout

```
build.bat, make-installer.bat   build on Windows (double-click)
github-update.bat               publish a new version
.github/workflows/              the release build
sources/                        the launcher project
  main.js, preload.js           Electron main process and bridge
  core/                         launching, auth, skins, Modrinth, CurseForge, Discord
  renderer/                     the launcher UI
  build.js                      builds the unpacked app
  make-installer.js             wraps it into the Windows installer
  release.js                    asks for version and changes, then commits and pushes
```

## Configuration

- **CurseForge:** needs a free API key from https://console.curseforge.com/. The Browse screen asks for it the first time and stores it in settings.
- **Discord:** create an app at https://discord.com/developers/applications and paste its Application ID under Settings > Discord.
- **Server presence:** the launcher loads a JSON list of servers on start, when you join a server and every 30 minutes. When the server you join matches an entry's `ip` (subdomains match too, and `host:port` entries match that port only), Discord shows `Playing on <name>` and the entry's `icon` (an https image link). See `servers.example.json` for the format. Unknown servers show as a private or multiplayer server, and the address is never shown.

## Changelog

Release notes for every version are on the [Releases page](https://github.com/YOUR_GITHUB_NAME/LostSky-Client-Releases/releases).

## Disclaimer

LostSky Client is not affiliated with Mojang or Microsoft. Minecraft is a trademark of Mojang Synergies AB.

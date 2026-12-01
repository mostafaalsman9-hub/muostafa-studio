# MUOSTAFA Studio

Android code editor and project workspace. Everything runs on the phone (WebView + CodeMirror 6), no server.

## Phase 1 (v1.0)
- Projects (stored on device), file tree, tabs, import files / ZIP, export ZIP to Downloads
- Editor: syntax highlighting for 100+ languages, autocomplete, bracket matching, folding, search, 5 themes
- Problems panel: real syntax errors for JS, JSON, HTML (tag matching), CSS, and other languages with a Lezer parser; approximate bracket checks for the rest
- Live preview for HTML/CSS/JS projects with console; run plain .js files
- VS Code extensions: installs themes and snippets from .vsix / theme .json. Extension code is NOT executed.

## Build
`web/` is the app UI (npm install, then esbuild). `./build.sh VERSION` builds a signed APK (needs Android build-tools 34, platform 34, JDK 17, node).

## v2.0
- Static hosting of the open project on the local network (Java server in a foreground service, process `:static`).
- Embedded Node.js 18 (nodejs-mobile, arm64 only) in its own process `:node`; run server or bot scripts. Built-in modules only, no npm.
- Terminal: Android `sh` in the project folder.
- Limits: LAN only (no public address), phone sleep/battery killers can stop it, no npm, one Node process at a time.
- Build needs `libnode.so` from nodejs-mobile v18.20.4 android zip (path `NODE_SO`, default `~/nm/bin/arm64-v8a/libnode.so`) and the NDK-built `out-native/arm64-v8a` libs (see `android/jni/nodebridge.cpp`). Both are not committed (size).

## v2.1
- Lag fixes: the editor no longer copies the whole file on every key, storage is written 2.5 s after typing stops, lint runs 1.2 s after and is skipped above 150 KB.
- Store: each result is marked works (theme, snippets) or does not work here (language tooling).
- "VS Code" sub-tab: in-app Linux (proot + Ubuntu base rootfs downloaded on first run) running code-server 4.146.0, opened in an in-app WebView at 127.0.0.1:8081. targetSdk is 28 so the app may exec files from its data dir. Not tested on a real phone.
- proot, its loader and libtalloc are in android/prebuilt (see NOTICE.md).

## v2.2
- code-server binds 127.0.0.1 only and uses a random per-install password (stored in the app's private folder, logged in by the in-app WebView via POST). Separate from LAN hosting (port 8081 is reserved).
- Downloads (Ubuntu base, code-server) are checked against pinned SHA-256 before extraction.
- "رجّع الملفات" pulls text files edited in VS Code back into the project; it also runs before every sync so edits are not overwritten.

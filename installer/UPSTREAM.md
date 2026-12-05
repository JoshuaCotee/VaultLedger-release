`backend.nsi` is the Tauri 2.13.0 NSIS template, under the included MIT license:
https://github.com/tauri-apps/tauri/blob/tauri-v2.13.0/crates/tauri-bundler/src/bundle/windows/nsis/installer.nsi

The sole template change keys the uninstall record by `BUNDLEID` rather than the display name. This keeps installation identities independent of branding. Keep this change when updating the pinned template. Branding and shortcut rules remain in `branding.nsh`.

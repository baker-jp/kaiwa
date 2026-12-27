// electron-builder: asks who it is for and where it goes, then offers to start it. Run it from the app folder with: npm run installer
module.exports = {
  appId: 'app.kaiwa.desktop', productName: 'Kaiwa', copyright: 'MIT licence', asar: false, npmRebuild: false, electronVersion: '45.8.2', compression: 'normal',
  directories: { output: 'out', buildResources: 'installer' }, files: ['**/*', '!**/*.map', '!**/*.md.bak', '!{out,installer,data,avatars,scenes,wardrobe,cache,speech,docs}/**', '!models/!(vad)/**', '!phone/android/**', '!public/lib/**', '!*.src.js', '!.env', '!.git*', { from: '..', to: '.', filter: ['LICENSE.txt', 'NOTICE.md', 'PLUGINS.md', 'GAMES.md', 'SETUP-WITH-AI.md'] }],
  extraResources: [{ from: process.execPath, to: 'node.exe' }, { from: 'installer/node-license.txt', to: 'node-license.txt' }], extraFiles: [{ from: 'installer/kaiwa.cmd', to: 'kaiwa.cmd' }],
  win: { target: [{ target: 'nsis', arch: ['x64'] }], icon: 'icon.ico', signAndEditExecutable: true },
  nsis: { oneClick: false, perMachine: false, selectPerMachineByDefault: false, allowElevation: true, allowToChangeInstallationDirectory: true, installerLanguages: ['en_US', 'ja_JP'], displayLanguageSelector: false, createDesktopShortcut: 'always', createStartMenuShortcut: true, shortcutName: 'Kaiwa', runAfterFinish: true, deleteAppDataOnUninstall: false, artifactName: 'Kaiwa-Setup-${version}.${ext}', include: 'installer.nsh', installerIcon: 'icon.ico', uninstallerIcon: 'icon.ico' },
  electronLanguages: ['en-US', 'ja'], publish: null
};

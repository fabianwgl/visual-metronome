const { app, BrowserWindow, nativeImage } = require('electron');
const path = require('path');

const createWindow = () => {
  const iconPath = path.join(__dirname, 'assets', 'metronome-logo.png');
  const icon = nativeImage.createFromPath(iconPath);

  const win = new BrowserWindow({
    width: 520,
    height: 540,
    resizable: false,
    backgroundColor: '#000000',
    titleBarStyle: 'hiddenInset',
    icon,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  win.loadFile(path.join(__dirname, 'index.html'));
};

app.whenReady().then(() => {
  createWindow();
  if (process.platform === 'darwin') {
    const dockIconPath = path.join(__dirname, 'assets', 'metronome-logo.png');
    const dockIcon = nativeImage.createFromPath(dockIconPath);
    app.dock.setIcon(dockIcon);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

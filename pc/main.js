/* 贪吃蛇冒险之旅 · 电脑版主进程：启动内置服务并打开窗口 */
const { app, BrowserWindow, shell, Menu } = require('electron');
const { startServer, lanIP } = require('./server');

let mainWindow = null;
let serverPort = 3210;

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 620,
    title: '贪吃蛇冒险之旅 · 电脑版',
    backgroundColor: '#080c16',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  Menu.setApplicationMenu(null);
  const lan = 'http://' + lanIP() + ':' + serverPort + '/';
  win.loadURL('http://127.0.0.1:' + serverPort + '/?lan=' + encodeURIComponent(lan));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  return win;
}

app.whenReady().then(async () => {
  try {
    const r = await startServer(3210, '0.0.0.0');
    serverPort = r.port;
  } catch (e) {
    serverPort = 3210; // 端口被占用时仍然允许单人模式
  }
  mainWindow = createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow(); });
});

app.on('window-all-closed', () => { app.quit(); });

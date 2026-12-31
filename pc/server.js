/* 贪吃蛇冒险之旅 · 电脑版内置服务：静态页面 + 局域网联机（HTTP + WebSocket） */
const path = require('path');
const http = require('http');
const fs = require('fs');
const os = require('os');
const { WebSocketServer } = require('ws');

// 开发时（pc/ 目录）网页资源在上一级；打包后（合并目录）网页资源与 main.js 同级
const WEB_ROOT = fs.existsSync(path.join(__dirname, 'index.html')) ? __dirname : path.join(__dirname, '..');

function lanIP() {
  const ifs = os.networkInterfaces();
  const list = [];
  for (const name in ifs) {
    for (const i of ifs[name] || []) {
      if (i.family === 'IPv4' && !i.internal) list.push(i.address);
    }
  }
  return list[0] || '127.0.0.1';
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

function startServer(startPort, host) {
  let PORT = startPort || 3210;
  const server = http.createServer((req, res) => {
    let u;
    try { u = decodeURIComponent((req.url || '/').split('?')[0]); } catch (e) { u = '/'; }
    if (u === '/') u = '/index.html';
    if (u === '/ping') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }
    const fp = path.normalize(path.join(WEB_ROOT, u));
    if (!fp.startsWith(WEB_ROOT)) { res.writeHead(403); res.end('forbidden'); return; }
    fs.readFile(fp, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      res.end(data);
    });
  });

  const wss = new WebSocketServer({ server, path: '/ws' });
  const rooms = new Map();
  let seq = 0;

  const send = (ws, o) => { try { ws.send(JSON.stringify(o)); } catch (e) { } };
  const lobby = room => {
    const players = [...room.members].map(m => ({ id: m.id, name: m.name, host: m === room.host }));
    room.members.forEach(m => send(m, { t: 'lobby', players }));
  };
  const leave = ws => {
    const room = ws.room;
    if (!room) return;
    ws.room = null;
    room.members.delete(ws);
    if (room.host === ws) {
      for (const m of room.members) send(m, { t: 'error', msg: '房主已离开房间' });
      room.members.clear();
      rooms.delete(room.code);
    } else if (room.members.size === 0) {
      rooms.delete(room.code);
    } else {
      lobby(room);
    }
  };

  wss.on('connection', ws => {
    ws.id = ++seq;
    ws.room = null;
    ws.name = '玩家' + ws.id;
    send(ws, { t: 'welcome', id: ws.id });
    ws.on('message', raw => {
      let m;
      try { m = JSON.parse(raw); } catch (e) { return; }
      if (!m || !m.t) return;
      if (m.t === 'create') {
        let code;
        do { code = String(Math.floor(1000 + Math.random() * 9000)); } while (rooms.has(code));
        const room = { code, host: ws, members: new Set([ws]) };
        ws.name = String(m.name || '房主').slice(0, 16);
        ws.room = room;
        rooms.set(code, room);
        send(ws, { t: 'room', code, host: true, players: [{ id: ws.id, name: ws.name, host: true }] });
        lobby(room);
      } else if (m.t === 'join') {
        const room = rooms.get(String(m.code));
        if (!room) { send(ws, { t: 'error', msg: '房间不存在，请检查房间号' }); return; }
        if (room.members.size >= 8) { send(ws, { t: 'error', msg: '房间已满（最多 8 人）' }); return; }
        ws.name = String(m.name || '玩家').slice(0, 16);
        ws.room = room;
        room.members.add(ws);
        send(ws, { t: 'room', code: room.code, host: false });
        lobby(room);
      } else if (m.t === 'relay') {
        const room = ws.room;
        if (!room) return;
        for (const mem of room.members) {
          if (mem !== ws) send(mem, { t: 'relay', from: ws.id, data: m.data });
        }
      } else if (m.t === 'leave') {
        leave(ws);
      }
    });
    ws.on('close', () => leave(ws));
    ws.on('error', () => leave(ws));
  });

  return new Promise((resolve, reject) => {
    const tryListen = () => {
      const onError = err => {
        if (err.code === 'EADDRINUSE' && PORT < (startPort || 3210) + 30) { PORT++; setTimeout(tryListen, 60); }
        else reject(err);
      };
      server.once('error', onError);
      server.listen(PORT, host || '0.0.0.0', () => {
        server.removeListener('error', onError);
        resolve({ server, port: PORT });
      });
    };
    tryListen();
  });
}

module.exports = { startServer, lanIP, WEB_ROOT };

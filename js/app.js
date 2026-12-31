/* 贪吃蛇冒险之旅 · 网页版 —— 界面 / 输入 / 商店 / 悬浮窗 / 局域网联机 */
(function (global) {
  'use strict';

  const D = global.SNAKE_DATA;
  const { SKINS, MODES, AI_NAMES, Store, skinById } = D;
  const { Sim } = global.SnakeSim;
  const { Renderer } = global.SnakeRenderer;
  const $ = function (id) { return document.getElementById(id); };

  const COLORS = [
    { c1: '#4cd964', c2: '#1f7a3a' }, { c1: '#ff5a4e', c2: '#9c1b13' },
    { c1: '#3fa9ff', c2: '#134e8a' }, { c1: '#ffcc33', c2: '#a86b00' },
    { c1: '#b37bff', c2: '#5a2ca8' }, { c1: '#ff8fc8', c2: '#c2185b' },
    { c1: '#00e0c6', c2: '#00796b' }, { c1: '#ffa64d', c2: '#a34d00' },
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function fmt(n) { return (Math.floor(n) || 0).toLocaleString('en-US'); }

  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
  }

  /* ============================================================ 应用状态 */
  const App = {
    screen: 'menu',     // menu | play
    paused: false,
    modeKey: null,
    sim: null,
    netState: null,
    netHost: false,
    overShown: false,
    cam: { x: 0, y: 0, zoom: 1 },
    keys: {},
    pointer: { x: window.innerWidth / 2, y: window.innerHeight / 2, down: false },
    boostDown: false,
    netAcc: 0,
    netInAcc: 0,
    lastT: 0,
    renderer: null,
  };
  global.App = App;

  /* ============================================================ 钱包 / 存档界面 */
  function refreshWallet() {
    const d = Store.data;
    const c = fmt(d.coins), g = fmt(d.gems);
    $('ui-coins').textContent = c;
    $('ui-gems').textContent = g;
    if ($('shop-coins')) $('shop-coins').textContent = c;
    if ($('shop-gems')) $('shop-gems').textContent = g;
    $('ui-nick').textContent = d.nick;
    $('ui-best').textContent = d.best;
    $('ui-skin').textContent = skinById(d.skin).name;
  }

  function applyModCurrency() {
    const d = Store.data;
    let changed = false;
    if (d.mod.diamond && d.gems < 99999999) { d.gems = 99999999; changed = true; }
    if (d.mod.gold && d.coins < 99999999) { d.coins = 99999999; changed = true; }
    if (changed) { Store.save(); refreshWallet(); }
  }

  /* ============================================================ 悬浮窗面板 */
  function updateModUI() {
    const d = Store.data;
    document.querySelectorAll('.modrow[data-mod]').forEach(btn => {
      const name = btn.dataset.mod;
      const on = !!d.mod[name];
      btn.classList.toggle('on', on);
      btn.querySelector('b').textContent = on ? '开' : '关';
    });
    $('mod-speed').value = d.mod.speedMul || 1;
    $('mod-speed-val').textContent = (Number(d.mod.speedMul) || 1).toFixed(1) + 'x';
    const c = d.panel.collapsed;
    $('modpanel').classList.toggle('collapsed', !!c);
    $('modpanel-title').textContent = c ? '悬浮窗 [+]' : '悬浮窗 [-]';
  }

  function initModPanel() {
    const el = $('modpanel');
    const d = Store.data;
    el.style.right = d.panel.dx + 'px';
    el.style.top = d.panel.dy + 'px';

    // 拖动
    const head = $('modpanel-head');
    let drag = null;
    head.addEventListener('pointerdown', e => {
      drag = {
        sx: e.clientX, sy: e.clientY, moved: false,
        dx: d.panel.dx, dy: d.panel.dy,
      };
      head.setPointerCapture && head.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    head.addEventListener('pointermove', e => {
      if (!drag) return;
      const mx = e.clientX - drag.sx, my = e.clientY - drag.sy;
      if (!drag.moved && Math.abs(mx) + Math.abs(my) > 6) drag.moved = true;
      if (!drag.moved) return;
      const nx = clamp(drag.dx - mx, 0, window.innerWidth - 130);
      const ny = clamp(drag.dy + my, 0, window.innerHeight - 48);
      d.panel.dx = nx; d.panel.dy = ny;
      el.style.right = nx + 'px';
      el.style.top = ny + 'px';
    });
    const endDrag = e => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      if (moved) { Store.save(); }
      else { d.panel.collapsed = !d.panel.collapsed; Store.save(); updateModUI(); }
    };
    head.addEventListener('pointerup', endDrag);
    head.addEventListener('pointercancel', () => { drag = null; });

    document.querySelectorAll('.modrow[data-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.mod;
        d.mod[name] = !d.mod[name];
        Store.save();
        applyModCurrency();
        updateModUI();
        if (name === 'diamond') toast(d.mod.diamond ? '无限钻石：已开启' : '无限钻石：已关闭');
        if (name === 'gold') toast(d.mod.gold ? '无限金币：已开启' : '无限金币：已关闭');
        if (name === 'invincible') toast(d.mod.invincible ? '无敌模式：已开启' : '无敌模式：已关闭');
      });
    });
    $('mod-speed').addEventListener('input', e => {
      d.mod.speedMul = parseFloat(e.target.value) || 1;
      Store.save();
      $('mod-speed-val').textContent = d.mod.speedMul.toFixed(1) + 'x';
    });
    updateModUI();
  }

  /* ============================================================ 商店 */
  function renderShop() {
    const d = Store.data;
    const grid = $('shop-grid');
    grid.innerHTML = SKINS.map(sk => {
      const owned = d.owned.indexOf(sk.id) >= 0;
      const using = d.skin === sk.id;
      const price = sk.price === 0 ? '免费' : (sk.cur === 'gold' ? sk.price + ' 金币' : sk.price + ' 钻石');
      return '<div class="skin-card' + (using ? ' using' : '') + '">' +
        '<div class="skin-prev" style="background:linear-gradient(90deg,' + sk.c1 + ',' + sk.c2 + ')"></div>' +
        '<div class="skin-name">' + sk.name + '</div>' +
        '<div class="skin-price">' + (owned ? (using ? '使用中' : '已拥有') : price) + '</div>' +
        '<button data-skin="' + sk.id + '">' + (owned ? (using ? '使用中' : '使用') : '购买') + '</button>' +
        '</div>';
    }).join('');
    refreshWallet();
  }

  function buyOrUse(id) {
    const sk = skinById(id), d = Store.data;
    if (d.owned.indexOf(id) >= 0) {
      if (d.skin === id) { toast('已经装备该皮肤'); return; }
      d.skin = id; Store.save(); refreshWallet(); renderShop();
      toast('已切换皮肤：' + sk.name);
      return;
    }
    if (sk.cur === 'gold') {
      if (!d.mod.gold) {
        if (d.coins < sk.price) { toast('金币不足，去开启无限金币或先赚金币吧'); return; }
        d.coins -= sk.price;
      }
    } else {
      if (!d.mod.diamond) {
        if (d.gems < sk.price) { toast('钻石不足'); return; }
        d.gems -= sk.price;
      }
    }
    d.owned.push(id); d.skin = id; Store.save();
    refreshWallet(); renderShop();
    toast('购买成功：' + sk.name);
  }

  /* ============================================================ 改名 */
  function openRename() {
    $('rename-input').value = Store.data.nick || '';
    $('renameModal').classList.remove('hidden');
    setTimeout(() => $('rename-input').focus(), 30);
  }
  function submitRename() {
    const v = ($('rename-input').value || '').trim();
    const n = Array.from(v).length;
    if (n < 2) { toast('昵称至少需要 2 个字符'); return; }
    if (n > 16) { toast('昵称最多 16 个字符'); return; }
    Store.data.nick = v;
    Store.save();
    refreshWallet();
    $('renameModal').classList.add('hidden');
    toast('修改昵称成功');
  }

  /* ============================================================ 本地游戏 */
  function hideAllModals() {
    ['shop', 'renameModal', 'lanPanel', 'helpModal', 'overModal', 'pauseModal'].forEach(id => $(id).classList.add('hidden'));
  }
  function toMenu() {
    App.screen = 'menu';
    App.sim = null; App.netState = null; App.paused = false; App.overShown = false;
    hideAllModals();
    $('hud').classList.add('hidden');
    $('menu').classList.remove('hidden');
    refreshWallet();
  }
  function showOver(title, desc) {
    if (App.overShown) return;
    App.overShown = true;
    $('over-title').textContent = title;
    $('over-desc').textContent = desc;
    $('over-again').textContent = App.modeKey === 'lan' ? '返回主菜单' : '再来一局';
    $('overModal').classList.remove('hidden');
    App.paused = true;
  }

  function startLocal(modeKey) {
    const d = Store.data;
    const skin = skinById(d.skin);
    const def = MODES[modeKey];
    hideAllModals();
    App.modeKey = modeKey;
    App.overShown = false;
    App.paused = false;
    App.netState = null;
    App.screen = 'play';
    $('menu').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('hud-time-wrap').classList.toggle('hidden', modeKey !== 'timed');
    $('hud-alive-wrap').classList.toggle('hidden', modeKey !== 'battle');

    const isDuo = modeKey === 'duo';
    const sim = new Sim({
      mode: isDuo ? 'classic' : modeKey,
      aiCount: def.ai,
      timeLimit: def.timeLimit || 0,
      mod: { invincible: false, speedMul: 1 },
    });
    if (isDuo) {
      sim.addSnake({ id: 'h1', name: d.nick, color: skin.c1, color2: skin.c2, isHuman: true, isLocal: true });
      sim.addSnake({ id: 'h2', name: '玩家2', color: '#ff8fc8', color2: '#c2185b', isHuman: true, isLocal: true });
    } else {
      sim.addSnake({ id: 'h', name: d.nick, color: skin.c1, color2: skin.c2, isHuman: true, isLocal: true });
    }
    sim.addAI(def.ai, AI_NAMES, COLORS);
    App.sim = sim;
    const me = sim.getLocal();
    App.cam.x = me.x; App.cam.y = me.y; App.cam.zoom = 0.9;
  }

  function dirFromKeys(l, r, u, d) {
    const k = App.keys;
    let dx = 0, dy = 0;
    if (k[l]) dx -= 1; if (k[r]) dx += 1; if (k[u]) dy -= 1; if (k[d]) dy += 1;
    return (dx || dy) ? Math.atan2(dy, dx) : null;
  }

  function screenPos(x, y) {
    const r = App.renderer;
    return {
      x: r.w / 2 + (x - App.cam.x) * App.cam.zoom,
      y: r.h / 2 + (y - App.cam.y) * App.cam.zoom,
    };
  }

  function pointerAngle(s) {
    const p = screenPos(s.x, s.y);
    const dx = App.pointer.x - p.x, dy = App.pointer.y - p.y;
    if (Math.hypot(dx, dy) < 14) return s.angle;
    return Math.atan2(dy, dx);
  }

  function stepLocal(dt) {
    const sim = App.sim;
    const d = Store.data;
    sim.mod.invincible = !!d.mod.invincible;
    sim.mod.speedMul = Number(d.mod.speedMul) || 1;

    if (App.modeKey === 'duo') {
      const s1 = sim.getSnake('h1'), s2 = sim.getSnake('h2');
      sim.controls.set('h1', {
        angle: dirFromKeys('arrowleft', 'arrowright', 'arrowup', 'arrowdown') ?? s1.angle,
        boost: !!App.keys['enter'] || !!App.keys['control'],
      });
      sim.controls.set('h2', {
        angle: dirFromKeys('w', 'a', 's', 'd') ?? s2.angle,
        boost: !!App.keys[' '] || !!App.keys['shift'],
      });
    } else {
      const s = sim.getSnake('h');
      if (s && s.alive) {
        let a = dirFromKeys('arrowleft', 'arrowright', 'arrowup', 'arrowdown');
        if (a == null) a = dirFromKeys('a', 'd', 'w', 's');
        if (a == null) a = pointerAngle(s);
        sim.controls.set('h', {
          angle: a,
          boost: App.pointer.down || App.boostDown || !!App.keys[' '] || !!App.keys['enter'],
        });
      }
    }

    sim.update(dt);

    // 处理事件
    for (const ev of sim.events) {
      if (ev.type === 'eat' && ev.id === sim.localIds[0]) {
        // 吃掉
      } else if (ev.type === 'kill' && ev.id === sim.localIds[0]) {
        const by = ev.by ? sim.getSnake(ev.by) : null;
        if (sim.localIds.length === 1 && App.modeKey !== 'duo') {
          // 在 classic/timed 自动复活；battle 淘汰
          if (App.modeKey === 'battle') {
            showOver('你被淘汰了', '击败你的人：' + (by ? by.name : '毒圈'));
          }
        }
      }
    }
    sim.events.length = 0;

    const me = sim.getLocal();
    if (me) updateCamera(dt, me, me.pts.length, me.alive);

    // HUD
    const main = sim.getSnake(sim.localIds[0]);
    $('hud-score').textContent = main ? main.score : 0;
    $('hud-len').textContent = main ? main.pts.length : 0;
    $('hud-kills').textContent = main ? (main.kills || 0) : 0;
    if (App.modeKey === 'timed') $('hud-time').textContent = Math.ceil(sim.timeLeft);
    if (App.modeKey === 'battle') $('hud-alive').textContent = sim.snakes.filter(s => s.alive).length;

    if (App.modeKey === 'timed' && sim.finished) {
      const best = Math.max(d.best || 0, main ? main.score : 0);
      if (best > (d.best || 0)) { d.best = best; Store.save(); }
      showOver('时间到！', '本局分数 ' + (main ? main.score : 0) + ' · 历史最高 ' + d.best);
    } else if (App.modeKey === 'battle' && sim.finished) {
      if (sim.winner && sim.winner.isLocal) {
        const sc = sim.winner.score;
        if (sc > (d.best || 0)) { d.best = sc; Store.save(); }
        showOver('大吉大利，今晚吃鸡！', '最终分数 ' + sc);
      } else {
        showOver('游戏结束', '本局分数 ' + (main ? main.score : 0));
      }
    } else if (main && !main.alive && App.modeKey !== 'duo' && App.modeKey !== 'battle') {
      // classic：自动复活，这里只提示
    }
    if (main) {
      const s = Math.max(d.best || 0, main.score || 0);
      if (s > (d.best || 0)) { d.best = s; Store.save(); }
    }
  }

  function updateCamera(dt, target, len, alive) {
    const k = 1 - Math.pow(0.0005, dt);
    App.cam.x += (target.x - App.cam.x) * k;
    App.cam.y += (target.y - App.cam.y) * k;
    const tz = clamp(1.06 - len * 0.0045, 0.42, 1.06);
    App.cam.zoom += (tz - App.cam.zoom) * k;
  }

  /* ============================================================ 局域网联机 */
  const Net = {
    ws: null, id: null, room: null, isHost: false, players: [], online: null, connecting: false,
    connect(cb) {
      if (this.ws && this.ws.readyState === 1) { this.online = true; cb(true); return; }
      if (this.connecting) return;
      if (!/^https?:$/.test(location.protocol)) { this.online = false; cb(false); return; }
      this.connecting = true;
      let done = false;
      let ws;
      try {
        ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
      } catch (e) { this.connecting = false; this.online = false; cb(false); return; }
      this.ws = ws;
      const timer = setTimeout(() => {
        if (done) return; done = true; this.connecting = false; this.online = false;
        try { ws.close(); } catch (e) { }
        cb(false);
      }, 1500);
      ws.onopen = () => {
        if (done) return; done = true; clearTimeout(timer);
        this.connecting = false; this.online = true; cb(true);
      };
      ws.onerror = () => { if (done) return; done = true; clearTimeout(timer); this.connecting = false; this.online = false; cb(false); };
      ws.onclose = () => {
        this.online = false; this.room = null; this.players = [];
        if (App.screen === 'play' && App.modeKey === 'lan') { showOver('连接断开', '与联机服务断开连接'); }
      };
      ws.onmessage = ev => {
        let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        this.handle(m);
      };
    },
    send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); },
    relay(data) { this.send({ t: 'relay', data: data }); },
    handle(m) {
      if (m.t === 'welcome') { this.id = m.id; }
      else if (m.t === 'room') { this.room = m.code; this.isHost = !!m.host; this.players = m.players || []; renderLan(); }
      else if (m.t === 'lobby') { this.players = m.players || []; if (App.modeKey !== 'lan') renderLan(); }
      else if (m.t === 'relay') { onNetRelay(m.data, m.from); }
      else if (m.t === 'error') { toast(m.msg || '联机出错'); }
    },
    createRoom() { this.send({ t: 'create', name: Store.data.nick }); },
    joinRoom(code) { this.send({ t: 'join', code: code, name: Store.data.nick }); },
    leave() { this.send({ t: 'leave' }); this.room = null; this.isHost = false; this.players = []; },
  };

  const LAN_ADDR = (function () {
    try { return decodeURIComponent(new URLSearchParams(location.search).get('lan') || ''); } catch (e) { return ''; }
  })();

  function renderLan() {
    const body = $('lan-body');
    if (Net.online === null) { body.innerHTML = '<div class="lanbox">正在检测联机服务…</div>'; return; }
    if (!Net.online) {
      body.innerHTML = '<div class="lanbox">' +
        '<p>当前页面没有联机服务（网页版部署在静态站点上无法开房间）。</p>' +
        '<p><b>局域网联机方法：</b><br>① 在电脑上打开 <b>贪吃蛇冒险之旅 电脑版（EXE）</b>；<br>' +
        '② 点击主菜单的“局域网联机 → 创建房间”，窗口会显示房间号和一个局域网地址（如 http://192.168.1.5:3210）；<br>' +
        '③ 同一 WiFi 下的手机/电脑用浏览器打开该地址，输入房间号即可一起游戏。</p>' +
        '</div>';
      return;
    }
    if (!Net.room) {
      body.innerHTML = '<div class="lanbox">' +
        (LAN_ADDR ? '<p>局域网地址（同一 WiFi 下用浏览器打开）：<b>' + LAN_ADDR + '</b></p>' : '') +
        '<div class="row"><button id="lan-create" class="primary">创建房间</button>' +
        '<span>或输入 4 位房间号：</span><input id="lan-code" maxlength="4" inputmode="numeric" placeholder="0000">' +
        '<button id="lan-join">加入房间</button></div>' +
        '<p>提示：房主创建房间后，好友在同一 WiFi 下用浏览器打开局域网地址、输入房间号即可加入。</p></div>';
      $('lan-create').onclick = () => Net.createRoom();
      $('lan-join').onclick = () => {
        const c = ($('lan-code').value || '').trim();
        if (!/^\d{4}$/.test(c)) { toast('请输入 4 位房间号'); return; }
        Net.joinRoom(c);
      };
      return;
    }
    const list = Net.players.map(p => '<span class="pill">' + (p.host ? '👑 ' : '') + p.name + '</span>').join('');
    body.innerHTML = '<div class="lanbox">' +
      '<div>房间号</div><div class="code">' + Net.room + '</div>' +
      (LAN_ADDR ? '<div>好友打开地址：<b>' + LAN_ADDR + '</b> → 输入房间号加入</div>' : '') +
      '<div class="players">' + list + '</div>' +
      (Net.isHost
        ? '<div class="row"><button id="lan-start" class="primary">开始游戏</button><button id="lan-leave">离开房间</button></div>'
        : '<div>等待房主开始游戏…</div><div class="row"><button id="lan-leave">离开房间</button></div>') +
      '</div>';
    $('lan-leave').onclick = () => { Net.leave(); renderLan(); };
    if (Net.isHost) {
      $('lan-start').onclick = () => {
        if (Net.players.length < 2) { toast('至少需要 2 名玩家'); return; }
        $('lanPanel').classList.add('hidden');
        hostStartLanGame();
      };
    }
  }

  function netColorFor(id) {
    const c = COLORS[(Number(id) || 1) % COLORS.length];
    return c;
  }

  function hostStartLanGame() {
    const d = Store.data; const sk = skinById(d.skin);
    hideAllModals();
    App.modeKey = 'lan';
    App.netHost = true;
    App.overShown = false;
    App.paused = false;
    App.screen = 'play';
    $('menu').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('hud-time-wrap').classList.add('hidden');
    $('hud-alive-wrap').classList.remove('hidden');

    const sim = new Sim({ mode: 'classic', aiCount: 6, mod: { invincible: false, speedMul: 1 } });
    sim.addSnake({ id: 'h', name: d.nick, color: sk.c1, color2: sk.c2, isHuman: true, isLocal: true });
    for (const p of Net.players) {
      if (p.id === Net.id) continue;
      const c = netColorFor(p.id);
      sim.addSnake({ id: 'p' + p.id, name: p.name || ('玩家' + p.id), color: c.c1, color2: c.c2, isHuman: true });
    }
    sim.addAI(6, AI_NAMES, COLORS);
    App.sim = sim;
    App.netAcc = 0;
    const me = sim.getLocal();
    App.cam.x = me.x; App.cam.y = me.y; App.cam.zoom = 0.9;

    Net.relay({ t: 'init', state: sim.snapshot(false), mode: 'classic' });
    toast('房间已开始，等待好友加入战斗');
  }

  function onNetRelay(data, from) {
    if (!data || !data.t) return;
    if (data.t === 'in' && App.netHost && App.sim) {
      const snakeId = 'p' + from;
      if (App.sim.getSnake(snakeId)) {
        App.sim.controls.set(snakeId, { angle: Number(data.angle) || 0, boost: !!data.boost });
      }
    } else if (data.t === 'init' && !App.netHost) {
      hideAllModals();
      App.modeKey = 'lan';
      App.netHost = false;
      App.overShown = false;
      App.paused = false;
      App.screen = 'play';
      App.sim = null;
      App.myNetId = 'p' + Net.id;
      const foodMap = new Map();
      for (const f of data.state.food) foodMap.set(f.id, f);
      App.netState = {
        snakes: data.state.snakes, foodMap: foodMap, food: [],
        zoneR: data.state.zoneR, timeLeft: 0, finished: false, me: null,
      };
      $('menu').classList.add('hidden');
      $('hud').classList.remove('hidden');
      $('hud-time-wrap').classList.add('hidden');
      $('hud-alive-wrap').classList.remove('hidden');
      const mine = App.netState.snakes.find(s => s.id === App.myNetId) || App.netState.snakes[0];
      if (mine) { App.cam.x = mine.x; App.cam.y = mine.y; App.cam.zoom = 0.9; }
      toast('进入房间，战斗开始！');
    } else if (data.t === 'snap' && !App.netHost && App.netState) {
      const ns = App.netState;
      ns.snakes = data.snakes;
      if (data.foodAdd && data.foodAdd.length) {
        for (const f of data.foodAdd) {
          ns.foodMap.set(f[0], { id: f[0], x: f[1], y: f[2], v: f[3], hue: f[4] });
        }
      }
      if (data.foodIds) {
        const keep = new Set(data.foodIds);
        for (const id of Array.from(ns.foodMap.keys())) if (!keep.has(id)) ns.foodMap.delete(id);
      }
      ns.food = Array.from(ns.foodMap.values());
      ns.zoneR = data.zoneR; ns.timeLeft = data.timeLeft; ns.finished = data.finished;
      ns.winnerName = data.winner;
    }
  }

  function stepClient(dt) {
    const ns = App.netState;
    if (!ns) return;
    const me = ns.snakes.find(s => s.id === App.myNetId) || ns.snakes[0];
    ns.me = me;
    if (me && me.alive) {
      App.netInAcc += dt;
      if (App.netInAcc >= 0.05) {
        App.netInAcc = 0;
        let a = dirFromKeys('arrowleft', 'arrowright', 'arrowup', 'arrowdown');
        if (a == null) a = pointerAngle(me);
        Net.relay({ t: 'in', angle: a, boost: App.pointer.down || App.boostDown || !!App.keys[' '] });
      }
    }
    if (me) updateCamera(dt, { x: me.x, y: me.y }, (me.len || 14), me.alive);
    // HUD
    $('hud-score').textContent = me ? me.score : 0;
    $('hud-len').textContent = me ? me.len : 0;
    $('hud-kills').textContent = me ? (me.kills || 0) : 0;
    $('hud-alive').textContent = ns.snakes.filter(s => s.alive).length;
    if (me && !me.alive && !ns.finished && !App.overShown) {
      showOver('你被淘汰了', '本局分数 ' + me.score + '，观战中…');
    }
    if (ns.finished && !App.overShown) {
      showOver('房间对局结束', '获胜者：' + (ns.winnerName || '无'));
    }
  }

  /* ============================================================ 主循环 */
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - (App.lastT || ts)) / 1000 || 0.016);
    App.lastT = ts;

    if (App.screen === 'play' && !App.paused) {
      if (App.sim) {
        stepLocal(dt);
        App.renderer.draw({ snakes: App.sim.snakes, food: App.sim.food, zoneR: App.sim.zoneR }, App.cam);
        if (App.modeKey === 'lan' && App.netHost) {
          App.netAcc += dt;
          if (App.netAcc >= 1 / 15) {
            App.netAcc = 0;
            const snap = App.sim.snapshot(true);
            Net.relay({
              t: 'snap', snakes: snap.snakes, foodAdd: App.sim.flushNet(),
              foodIds: App.sim.food.map(f => f.id), zoneR: App.sim.zoneR,
              timeLeft: 0, finished: App.sim.finished,
              winner: App.sim.winner ? App.sim.winner.name : null,
            });
          }
        }
      } else if (App.netState) {
        stepClient(dt);
        App.renderer.draw({ snakes: App.netState.snakes, food: App.netState.food, zoneR: App.netState.zoneR }, App.cam);
      }
    }
  }

  /* ============================================================ 事件绑定 */
  function initEvents() {
    document.querySelectorAll('.mode').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.mode;
        if (m === 'lan') { openLanPanel(); return; }
        startLocal(m);
      });
    });
    $('btn-shop').addEventListener('click', () => { renderShop(); $('shop').classList.remove('hidden'); });
    $('shop-close').addEventListener('click', () => $('shop').classList.add('hidden'));
    $('shop-grid').addEventListener('click', e => {
      const b = e.target.closest('button[data-skin]');
      if (!b) return;
      buyOrUse(Number(b.dataset.skin));
    });
    $('btn-help').addEventListener('click', () => $('helpModal').classList.remove('hidden'));
    $('help-close').addEventListener('click', () => $('helpModal').classList.add('hidden'));
    $('btn-rename').addEventListener('click', openRename);
    $('rename-cancel').addEventListener('click', () => $('renameModal').classList.add('hidden'));
    $('rename-ok').addEventListener('click', submitRename);
    $('rename-input').addEventListener('keydown', e => { if (e.key === 'Enter') submitRename(); });

    $('lan-close').addEventListener('click', () => $('lanPanel').classList.add('hidden'));

    $('btn-pause').addEventListener('click', () => { App.paused = true; $('pauseModal').classList.remove('hidden'); });
    $('pause-resume').addEventListener('click', () => { App.paused = false; $('pauseModal').classList.add('hidden'); });
    $('pause-quit').addEventListener('click', () => {
      if (App.modeKey === 'lan') { Net.leave(); renderLan(); }
      toMenu();
    });
    $('over-again').addEventListener('click', () => {
      if (App.modeKey === 'lan') { toMenu(); return; }
      startLocal(App.modeKey);
    });
    $('over-menu').addEventListener('click', () => {
      if (App.modeKey === 'lan') { Net.leave(); }
      toMenu();
    });

    // 输入
    const cv = $('game');
    window.addEventListener('pointermove', e => { App.pointer.x = e.clientX; App.pointer.y = e.clientY; });
    cv.addEventListener('pointerdown', e => {
      App.pointer.x = e.clientX; App.pointer.y = e.clientY;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      App.pointer.down = true;
    });
    window.addEventListener('pointerup', () => { App.pointer.down = false; });
    window.addEventListener('pointercancel', () => { App.pointer.down = false; });
    window.addEventListener('blur', () => { App.pointer.down = false; App.boostDown = false; App.keys = {}; });

    const boostBtn = $('btn-boost');
    boostBtn.addEventListener('pointerdown', e => { e.preventDefault(); App.boostDown = true; });
    boostBtn.addEventListener('pointerup', () => { App.boostDown = false; });
    boostBtn.addEventListener('pointercancel', () => { App.boostDown = false; });
    boostBtn.addEventListener('pointerleave', () => { App.boostDown = false; });

    window.addEventListener('keydown', e => {
      const k = (e.key || '').toLowerCase();
      App.keys[k] = true;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) e.preventDefault();
    });
    window.addEventListener('keyup', e => {
      const k = (e.key || '').toLowerCase();
      App.keys[k] = false;
    });
  }

  function openLanPanel() {
    $('lanPanel').classList.remove('hidden');
    if (Net.online === null) {
      Net.online = null;
      renderLan();
      Net.connect(ok => { Net.online = ok; renderLan(); });
    } else renderLan();
  }

  /* ============================================================ 启动 */
  function boot() {
    Store.load();
    App.renderer = new Renderer($('game'));
    initEvents();
    initModPanel();
    refreshWallet();
    applyModCurrency();
    requestAnimationFrame(frame);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

})(window);

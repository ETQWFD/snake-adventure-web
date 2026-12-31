/* 贪吃蛇冒险之旅 · 网页版 —— 核心玩法模拟（单机 + 局域网主机端共用） */
(function (global) {
  'use strict';

  const WORLD_R = 1500;      // 场地半径
  const SEG = 15;            // 蛇身节点间距
  const START_LEN = 14;      // 初始节数
  const BASE_SPEED = 175;    // 基础速度 px/s
  const TURN_RATE = 4.4;     // 转向角速度 rad/s
  const BOOST_MUL = 1.7;
  const FOOD_MAX = 150;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function angDiff(a, b) {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
  let _uid = 1;
  function uid() { return 's' + (_uid++); }

  class Snake {
    constructor(o) {
      this.id = o.id || uid();
      this.name = o.name || '蛇';
      this.color = o.color || '#4cd964';
      this.color2 = o.color2 || '#1f7a3a';
      this.isHuman = !!o.isHuman;
      this.isAI = !!o.isAI;
      this.isLocal = !!o.isLocal;
      this.x = o.x || 0;
      this.y = o.y || 0;
      this.angle = o.angle || 0;
      this.baseSpeed = BASE_SPEED;
      this.length = START_LEN;
      this.score = 0;
      this.radius = 9;
      this.alive = true;
      this.boost = false;
      this.pts = [];
      this.grow = 0;
      this.deadTime = 0;
      this.kills = 0;
      this.spawn();
    }
    spawn() {
      const a = Math.random() * Math.PI * 2;
      const r = rand(0, WORLD_R * 0.55);
      this.x = Math.cos(a) * r;
      this.y = Math.sin(a) * r;
      this.angle = Math.atan2(-this.y, -this.x) + rand(-0.5, 0.5);
      this.length = START_LEN;
      this.score = 0;
      this.alive = true;
      this.grow = 0;
      this.boost = false;
      this.pts = [];
      const dx = -Math.cos(this.angle), dy = -Math.sin(this.angle);
      for (let i = 0; i < this.length; i++) {
        this.pts.push({ x: this.x + dx * SEG * i, y: this.y + dy * SEG * i });
      }
    }
    place(x, y) {
      this.x = x; this.y = y;
      this.angle = Math.atan2(-y, -x) + rand(-0.6, 0.6);
      this.alive = true;
      this.pts = [];
      const dx = -Math.cos(this.angle), dy = -Math.sin(this.angle);
      for (let i = 0; i < this.length; i++) {
        this.pts.push({ x: x + dx * SEG * i, y: y + dy * SEG * i });
      }
      this.grow = 0;
    }
    head() { return this.pts[0]; }
    growBy(n) {
      this.grow += n;
      for (let i = 0; i < n; i++) {
        const t = this.pts[this.pts.length - 1];
        this.pts.push({ x: t.x, y: t.y });
      }
      this.length = this.pts.length;
    }
    step(dt, angle, boost, speedMul) {
      const turn = TURN_RATE * dt;
      const d = angDiff(this.angle, angle);
      this.angle += clamp(d, -turn, turn);
      let sp = this.baseSpeed * (boost ? BOOST_MUL : 1) * (speedMul || 1);
      if (boost && this.pts.length <= 10) sp = this.baseSpeed;
      const st = sp * dt;
      const h = this.pts[0];
      h.x += Math.cos(this.angle) * st;
      h.y += Math.sin(this.angle) * st;
      this.x = h.x; this.y = h.y;
      // 身体跟随
      for (let i = 1; i < this.pts.length; i++) {
        const p = this.pts[i], q = this.pts[i - 1];
        const dx = q.x - p.x, dy = q.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > SEG) {
          const k = (dist - SEG) / dist;
          p.x += dx * k; p.y += dy * k;
        }
      }
      this.boost = !!boost;
    }
  }

  class AIController {
    constructor(s) {
      this.s = s;
      this.t = 0;
      this.target = null;
      this.wander = 0;
    }
    update(dt, sim) {
      const s = this.s;
      this.t -= dt;
      if (this.t <= 0) {
        this.t = rand(0.35, 0.8);
        let best = null, bd = 480 * 480;
        for (const f of sim.food) {
          const dx = f.x - s.x, dy = f.y - s.y;
          const d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = f; }
        }
        this.target = best;
        if (!best) this.wander = Math.random() * Math.PI * 2;
      }
      let want;
      if (this.target && !this.target.eaten) {
        want = Math.atan2(this.target.y - s.y, this.target.x - s.x);
      } else {
        want = this.wander;
        // 太靠边就回中心
        const distC = Math.hypot(s.x, s.y);
        if (distC > WORLD_R * 0.82) want = Math.atan2(-s.y, -s.x) + rand(-0.4, 0.4);
      }
      // 毒圈：往圈内走
      if (sim.zoneR < WORLD_R * 0.95) {
        const distC = Math.hypot(s.x, s.y);
        if (distC > sim.zoneR * 0.82) want = Math.atan2(-s.y, -s.x);
      }
      // 简单避障：前方探测点周围有别的蛇就绕开
      const ax = s.x + Math.cos(s.angle) * 85;
      const ay = s.y + Math.sin(s.angle) * 85;
      let avoided = false;
      for (const o of sim.snakes) {
        if (o === s || !o.alive) continue;
        for (let i = 1; i < o.pts.length; i += 3) {
          const p = o.pts[i];
          const dx = ax - p.x, dy = ay - p.y;
          if (dx * dx + dy * dy < 52 * 52) {
            const side = Math.sign(angDiff(s.angle, Math.atan2(p.y - s.y, p.x - s.x))) || 1;
            want = s.angle - side * 1.3;
            avoided = true;
            break;
          }
        }
        if (avoided) break;
      }
      return { angle: want, boost: false };
    }
  }

  class Sim {
    constructor(opts) {
      opts = opts || {};
      this.mode = opts.mode || 'classic';
      this.r = WORLD_R;
      this.t = 0;
      this.finished = false;
      this.winner = null;
      this.timeLimit = opts.timeLimit || 0;
      this.timeLeft = this.timeLimit;
      this.zoneR = WORLD_R;
      this.food = [];
      this.snakes = [];
      this.ai = new Map();       // snakeId -> AIController
      this.controls = new Map(); // snakeId -> {angle, boost}
      this.mod = opts.mod || {}; // {invincible, speedMul}
      this.localIds = [];        // 本地玩家控制的蛇 id 列表
      this.pendingFood = [];
      this.events = [];
      this.foodSeq = 1;
      this.nextAiRespawn = 0;
      this.aiCount = opts.aiCount || 0;
      this._spawnFood(Math.min(FOOD_MAX, 110), true);
    }

    _spawnFood(n, silent) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(Math.random()) * (this.zoneR || WORLD_R) * 0.95;
        const v = Math.random() < 0.12 ? 5 : (Math.random() < 0.4 ? 3 : 1);
        const f = {
          id: this.foodSeq++,
          x: Math.cos(a) * rr, y: Math.sin(a) * rr,
          r: 4 + v * 1.4, v, hue: Math.floor(rand(0, 360)),
        };
        this.food.push(f);
        if (!silent) this.pendingFood.push(f);
      }
    }

    _safeSpot() {
      let bx = 0, by = 0, bestD = -1;
      for (let k = 0; k < 22; k++) {
        const a = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(Math.random()) * WORLD_R * 0.58;
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        let minD = 1e9;
        for (const o of this.snakes) {
          if (!o.alive) continue;
          for (let i = 0; i < o.pts.length; i += 4) {
            const d = Math.hypot(o.pts[i].x - x, o.pts[i].y - y);
            if (d < minD) minD = d;
          }
        }
        if (minD > bestD) { bestD = minD; bx = x; by = y; }
        if (minD > 340) break;
      }
      return { x: bx, y: by };
    }

    addSnake(o) {
      const s = new Snake(o);
      const sp = this._safeSpot();
      s.place(sp.x, sp.y);
      s.graceUntil = this.t + 1.6;
      this.snakes.push(s);
      if (o.isAI) this.ai.set(s.id, new AIController(s));
      if (o.isLocal) this.localIds.push(s.id);
      return s;
    }

    addAI(n, names, colors) {
      for (let i = 0; i < n; i++) {
        const c = colors[Math.floor(Math.random() * colors.length)];
        this.addSnake({
          name: names[Math.floor(Math.random() * names.length)] + (Math.random() < 0.3 ? Math.floor(rand(1, 99)) : ''),
          color: c.c1, color2: c.c2, isAI: true, isHuman: true,
        });
      }
    }

    getSnake(id) { return this.snakes.find(s => s.id === id); }
    getLocal() { return this.snakes.find(s => this.localIds.indexOf(s.id) >= 0 && s.alive) || this.snakes.find(s => this.localIds.indexOf(s.id) >= 0); }

    update(dt) {
      if (this.finished) return;
      dt = Math.min(dt, 0.05);
      this.t += dt;

      // 限时
      if (this.mode === 'timed' && this.timeLimit > 0) {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this.finished = true;
          this.events.push({ type: 'finish' });
          return;
        }
      }
      // 吃鸡缩圈
      if (this.mode === 'battle') {
        const progress = clamp(this.t / 150, 0, 1);
        const targetR = WORLD_R * (0.98 - 0.72 * progress);
        if (targetR < this.zoneR) this.zoneR = Math.max(targetR, this.zoneR - 90 * dt);
      }

      // 1. 控制 & 移动
      for (const s of this.snakes) {
        if (!s.alive) continue;
        let ctl = this.controls.get(s.id);
        if (!ctl) {
          if (s.isAI) {
            ctl = this.ai.get(s.id).update(dt, this);
          } else {
            ctl = { angle: s.angle, boost: false };
          }
        }
        let mul = 1;
        if (this.localIds.indexOf(s.id) >= 0 && this.mod && this.mod.speedMul) mul = this.mod.speedMul;
        s.step(dt, ctl.angle, ctl.boost, mul);
      }

      // 2. 吃食物
      for (const s of this.snakes) {
        if (!s.alive) continue;
        const h = s.head();
        for (let i = this.food.length - 1; i >= 0; i--) {
          const f = this.food[i];
          const dx = h.x - f.x, dy = h.y - f.y;
          const rr = s.radius + f.r + 2;
          if (dx * dx + dy * dy < rr * rr) {
            f.eaten = true;
            this.food.splice(i, 1);
            s.score += f.v;
            s.growBy(f.v >= 5 ? 3 : (f.v >= 3 ? 2 : 1));
            this.events.push({ type: 'eat', id: s.id, v: f.v });
          }
        }
      }

      // 3. 撞墙 / 毒圈
      for (const s of this.snakes) {
        if (!s.alive) continue;
        if (this.t < (s.graceUntil || 0)) continue;
        const h = s.head();
        const d = Math.hypot(h.x, h.y);
        const lim = this.zoneR - s.radius;
        if (d > lim) {
          // 吃鸡毒圈允许在圈外存活吗？统一：出圈/撞墙死亡（无敌除外）
          if (this.isInvincible(s)) {
            // 拉回圈内
            const k = lim / d;
            const push = (d - lim) + 1;
            this._shiftSnake(s, -h.x / d * push, -h.y / d * push);
          } else {
            this._kill(s, null);
          }
        }
      }

      // 4. 蛇撞蛇
      for (const s of this.snakes) {
        if (!s.alive) continue;
        if (this.t < (s.graceUntil || 0)) continue;
        const h = s.head();
        for (const o of this.snakes) {
          if (o === s || !o.alive) continue;
          const pts = o.pts;
          let hit = false;
          for (let i = 1; i < pts.length; i += 2) {
            const p = pts[i];
            const dx = h.x - p.x, dy = h.y - p.y;
            const rr = s.radius + o.radius - 2;
            if (dx * dx + dy * dy < rr * rr) { hit = true; break; }
          }
          if (!hit) continue;
          // 撞到别人身体：自己死，对方加人头
          if (this.isInvincible(s)) {
            const hd = o.head();
            const hh = s.head();
            const ox = hh.x - hd.x, oy = hh.y - hd.y;
            const od = Math.hypot(ox, oy);
            if (od > o.radius + s.radius + 1) {
              const push = o.radius + s.radius + 2 - od;
              this._shiftSnake(s, ox / od * push, oy / od * push);
            }
          } else {
            o.kills = (o.kills || 0) + 1;
            this._kill(s, o);
          }
          break;
        }
      }
      // 自撞
      for (const s of this.snakes) {
        if (!s.alive) continue;
        if (this.t < (s.graceUntil || 0)) continue;
        const h = s.head();
        for (let i = 10; i < s.pts.length; i += 3) {
          const p = s.pts[i];
          const dx = h.x - p.x, dy = h.y - p.y;
          if (dx * dx + dy * dy < (s.radius * 1.7) * (s.radius * 1.7)) {
            if (this.isInvincible(s)) {
              // 忽略
            } else if (s.pts.length > 24) {
              this._kill(s, null);
            }
            break;
          }
        }
      }

      // 5. 死亡处理：尸体变食物
      for (const s of this.snakes) {
        if (!s.alive && !s.dropped) {
          s.dropped = true;
          s.deadTime = this.t;
          const stepN = Math.max(1, Math.floor(s.pts.length / 24));
          for (let i = 0; i < s.pts.length; i += stepN) {
            const p = s.pts[i];
            const f = { id: this.foodSeq++, x: p.x, y: p.y, r: 6, v: 3, hue: 140, eaten: false };
            this.food.push(f);
            this.pendingFood.push(f);
          }
          this.events.push({ type: 'death', id: s.id, by: s.killedBy ? s.killedBy.id : null });
        }
      }

      // 6. 补充食物
      if (this.food.length < FOOD_MAX && Math.random() < dt * 6) {
        this._spawnFood(1);
      }
      if (this.food.length < 40) this._spawnFood(30);

      // 7. AI 重生（经典/限时）
      if (this.aiCount > 0 && (this.mode === 'classic' || this.mode === 'timed')) {
        const aliveAI = this.snakes.filter(s => s.isAI && s.alive).length;
        if (aliveAI < this.aiCount && this.t > this.nextAiRespawn) {
          const dead = this.snakes.find(s => s.isAI && !s.alive);
          if (dead) {
            dead.spawn();
            const sp = this._safeSpot();
            dead.place(sp.x, sp.y);
            dead.graceUntil = this.t + 1.6;
            dead.dropped = false;
            dead.kills = 0;
          }
          this.nextAiRespawn = this.t + 1.5;
        }
      }

      // 8. 吃鸡胜负
      if (this.mode === 'battle' && this.t > 1.5) {
        const alive = this.snakes.filter(s => s.alive);
        if (alive.length === 1 && this.snakes.length > 1) {
          this.finished = true;
          this.winner = alive[0];
          this.events.push({ type: 'finish' });
        } else if (alive.length === 0) {
          this.finished = true;
          this.events.push({ type: 'finish' });
        }
      }
    }

    isInvincible(s) {
      return this.mod && this.mod.invincible && this.localIds.indexOf(s.id) >= 0;
    }

    _shiftSnake(s, dx, dy) {
      for (const p of s.pts) { p.x += dx; p.y += dy; }
      s.x += dx; s.y += dy;
    }

    _kill(s, by) {
      if (!s.alive) return;
      s.alive = false;
      s.killedBy = by;
      s.deadTime = this.t;
      this.events.push({ type: 'kill', id: s.id, by: by ? by.id : null, x: s.x, y: s.y });
    }

    // 供渲染/网络同步使用的轻量视图
    snapshot(compact) {
      const snakes = this.snakes.map(s => {
        let pts = s.pts;
        if (compact) {
          pts = [];
          const stepN = Math.max(1, Math.ceil(s.pts.length / 46));
          for (let i = 0; i < s.pts.length; i += stepN) pts.push([Math.round(s.pts[i].x), Math.round(s.pts[i].y)]);
          if (pts.length && pts[pts.length - 1] !== s.pts[s.pts.length - 1]) {
            const t = s.pts[s.pts.length - 1];
            pts.push([Math.round(t.x), Math.round(t.y)]);
          }
        }
        return {
          id: s.id, name: s.name, color: s.color, color2: s.color2,
          x: Math.round(s.x), y: Math.round(s.y), angle: +s.angle.toFixed(3),
          score: s.score, len: s.pts.length, alive: s.alive, boost: s.boost,
          isAI: s.isAI, kills: s.kills || 0,
          pts: compact ? pts : s.pts.map(p => ({ x: p.x, y: p.y })),
        };
      });
      const food = compact ? this.pendingFood.map(f => [f.id, Math.round(f.x), Math.round(f.y), f.v, f.hue]) : this.food.map(f => ({ id: f.id, x: f.x, y: f.y, v: f.v, r: f.r, hue: f.hue }));
      return { t: +this.t.toFixed(2), zoneR: Math.round(this.zoneR), timeLeft: Math.ceil(this.timeLeft || 0), snakes, food, finished: this.finished };
    }

    flushNet() {
      const add = this.pendingFood.slice();
      this.pendingFood.length = 0;
      return add.map(f => [f.id, Math.round(f.x), Math.round(f.y), f.v, f.hue]);
    }
  }

  global.SnakeSim = { Sim, Snake, WORLD_R, SEG };
})(window);

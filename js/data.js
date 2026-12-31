/* 贪吃蛇冒险之旅 · 网页版 —— 配置与存档 */
(function (global) {
  'use strict';

  // 皮肤配置（对应安卓版 26001~26009 号皮肤）
  const SKINS = [
    { id: 26001, name: '经典绿', c1: '#4cd964', c2: '#1f7a3a', price: 0, cur: 'gold' },
    { id: 26002, name: '烈焰红', c1: '#ff5a4e', c2: '#9c1b13', price: 1500, cur: 'gold' },
    { id: 26003, name: '海之蓝', c1: '#3fa9ff', c2: '#134e8a', price: 4000, cur: 'gold' },
    { id: 26004, name: '紫罗兰', c1: '#b37bff', c2: '#5a2ca8', price: 9000, cur: 'gold' },
    { id: 26005, name: '黄金蟒', c1: '#ffcc33', c2: '#a86b00', price: 25000, cur: 'gold' },
    { id: 26006, name: '暗影黑', c1: '#6b7280', c2: '#1f2229', price: 30, cur: 'diamond' },
    { id: 26007, name: '冰晶白', c1: '#e6f7ff', c2: '#7fb3c8', price: 80, cur: 'diamond' },
    { id: 26008, name: '彩虹糖', c1: '#ff86c8', c2: '#6ad5ff', price: 200, cur: 'diamond' },
    { id: 26009, name: '霓虹', c1: '#00ffd5', c2: '#0057ff', price: 520, cur: 'diamond' },
  ];

  const MODES = {
    classic: { name: '经典模式', desc: '自由成长，挑战最高分', ai: 10 },
    timed: { name: '限时模式', desc: '90 秒内抢最多分数', ai: 9, timeLimit: 90 },
    battle: { name: '吃鸡模式', desc: '毒圈收缩，活到最后', ai: 11 },
    duo: { name: '双人同屏', desc: 'P1 方向键+回车 / P2 WASD+空格', ai: 6 },
  };

  const AI_NAMES = ['小蓝鲨', '追风', '阿飞', '闪电', '贪吃鬼', '黑夜', '浪子', '疾风', '胖虎', '灵蛇', '铁头', '旋风', '菜鸟', '老蛇', '小音'];

  const DEFAULT_SAVE = {
    nick: '',
    coins: 3000,
    gems: 30,
    owned: [26001],
    skin: 26001,
    best: 0,
    mod: { diamond: false, gold: false, invincible: false, speedMul: 1 },
    panel: { dx: 10, dy: 100, collapsed: false },
  };

  const Store = {
    key: 'snake_adventure_web_v3',
    data: null,
    load() {
      let d = null;
      try { d = JSON.parse(localStorage.getItem(this.key) || 'null'); } catch (e) { d = null; }
      const base = JSON.parse(JSON.stringify(DEFAULT_SAVE));
      if (d && typeof d === 'object') {
        Object.assign(base, d);
        base.mod = Object.assign(JSON.parse(JSON.stringify(DEFAULT_SAVE.mod)), d.mod || {});
        base.panel = Object.assign(JSON.parse(JSON.stringify(DEFAULT_SAVE.panel)), d.panel || {});
      }
      if (!Array.isArray(base.owned) || !base.owned.length) base.owned = [26001];
      if (base.owned.indexOf(26001) < 0) base.owned.unshift(26001);
      if (base.owned.indexOf(base.skin) < 0) base.skin = 26001;
      if (!base.nick) base.nick = '玩家' + Math.floor(1000 + Math.random() * 9000);
      this.data = base;
      return base;
    },
    save() {
      try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
    },
    reset() { this.data = JSON.parse(JSON.stringify(DEFAULT_SAVE)); this.data.nick = ''; this.load(); },
  };

  function skinById(id) {
    for (const s of SKINS) if (s.id === id) return s;
    return SKINS[0];
  }

  global.SNAKE_DATA = { SKINS, MODES, AI_NAMES, Store, skinById };
})(window);

/* 贪吃蛇冒险之旅 · 网页版 —— Canvas 渲染 */
(function (global) {
  'use strict';
  const WORLD_R = (global.SnakeSim && global.SnakeSim.WORLD_R) || 1500;

  function ptOf(p) {
    return Array.isArray(p) ? { x: p[0], y: p[1] } : p;
  }

  class Renderer {
    constructor(canvas) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = 1;
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.dpr = dpr;
      this.w = window.innerWidth;
      this.h = window.innerHeight;
      this.cv.width = Math.floor(this.w * dpr);
      this.cv.height = Math.floor(this.h * dpr);
      this.cv.style.width = this.w + 'px';
      this.cv.style.height = this.h + 'px';
    }

    draw(state, cam) {
      const ctx = this.ctx, W = this.w, H = this.h;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = '#080c16';
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      const vw = W / cam.zoom, vh = H / cam.zoom;
      const x0 = cam.x - vw / 2, x1 = cam.x + vw / 2;
      const y0 = cam.y - vh / 2, y1 = cam.y + vh / 2;

      // 网格
      const G = 140;
      ctx.strokeStyle = 'rgba(70,110,180,0.12)';
      ctx.lineWidth = 1 / cam.zoom;
      ctx.beginPath();
      for (let gx = Math.floor(x0 / G) * G; gx <= x1; gx += G) {
        ctx.moveTo(gx, y0); ctx.lineTo(gx, y1);
      }
      for (let gy = Math.floor(y0 / G) * G; gy <= y1; gy += G) {
        ctx.moveTo(x0, gy); ctx.lineTo(x1, gy);
      }
      ctx.stroke();

      // 场地
      ctx.beginPath();
      ctx.arc(0, 0, WORLD_R, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20,34,58,0.55)';
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(80,170,255,0.75)';
      ctx.shadowColor = 'rgba(70,160,255,0.8)';
      ctx.shadowBlur = 24;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 毒圈
      if (state.zoneR && state.zoneR < WORLD_R - 2) {
        ctx.beginPath();
        ctx.arc(0, 0, state.zoneR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,80,120,0.9)';
        ctx.lineWidth = 8;
        ctx.setLineDash([26, 18]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 食物
      for (const f of state.food) {
        const hue = f.hue != null ? f.hue : 50;
        const r = f.r || (4 + (f.v || 1) * 1.4);
        ctx.beginPath();
        ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'hsl(' + hue + ',95%,62%)';
        ctx.shadowColor = 'hsl(' + hue + ',95%,60%)';
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // 蛇
      const sorted = state.snakes.slice().sort((a, b) => (a.alive === b.alive ? 0 : (a.alive ? 1 : -1)));
      for (const s of sorted) {
        const pts = s.pts.map(ptOf);
        if (!pts.length) continue;
        const n = pts.length;
        for (let i = n - 1; i >= 0; i--) {
          const p = pts[i];
          const t = i / Math.max(1, n - 1);
          const r = 9 * (0.72 + 0.28 * (1 - t));
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          if (i % 2 === 0) {
            ctx.fillStyle = s.color;
          } else {
            ctx.fillStyle = s.color2 || s.color;
          }
          if (!s.alive) ctx.globalAlpha = 0.25;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        // 头
        const h = pts[0];
        ctx.beginPath();
        ctx.arc(h.x, h.y, (s.alive ? 11 : 8), 0, Math.PI * 2);
        ctx.fillStyle = s.alive ? s.color : '#555';
        ctx.shadowColor = s.color;
        ctx.shadowBlur = s.alive ? 16 : 0;
        ctx.fill();
        ctx.shadowBlur = 0;
        if (s.alive) {
          // 眼睛
          const a = s.angle || 0;
          const ex = Math.cos(a), ey = Math.sin(a);
          const nx = -ey, ny = ex;
          for (const side of [-1, 1]) {
            const px = h.x + ex * 5 + nx * side * 5;
            const py = h.y + ey * 5 + ny * side * 5;
            ctx.beginPath();
            ctx.arc(px, py, 3.2, 0, Math.PI * 2);
            ctx.fillStyle = '#fff';
            ctx.fill();
            ctx.beginPath();
            ctx.arc(px + ex * 1.2, py + ey * 1.2, 1.6, 0, Math.PI * 2);
            ctx.fillStyle = '#111';
            ctx.fill();
          }
          // 名字
          ctx.font = 'bold 15px "PingFang SC","Microsoft YaHei",sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(0,0,0,0.75)';
          ctx.strokeText(s.name, h.x, h.y - 16);
          ctx.fillStyle = '#fff';
          ctx.fillText(s.name, h.x, h.y - 16);
        }
      }
      ctx.restore();
    }
  }

  global.SnakeRenderer = { Renderer };
})(window);

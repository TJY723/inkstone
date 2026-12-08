/* ============================================================
   19 · 星空背景
   在 .main 里铺一层 canvas，淡蓝星点缓慢闪烁，偶尔划过一颗流星。
   - 颜色读 CSS 变量 --star，随日 / 夜主题自动切换
   - 页面隐藏时暂停，开启「减少动态效果」时只画静态星点
   ============================================================ */
(function () {
  const host = document.querySelector('.main');
  if (!host) return;
  const cv = document.createElement('canvas');
  cv.id = 'starfield';
  cv.setAttribute('aria-hidden', 'true');
  host.prepend(cv);
  const ctx = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, dpr = 1, stars = [], meteor = null, color = '#8fb4ef', raf = 0;

  function readColor() {
    color = getComputedStyle(document.documentElement).getPropertyValue('--star').trim() || '#8fb4ef';
  }
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = host.clientWidth; H = host.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(W * H / 9000);      // 密度适中，不抢正文
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      r: Math.random() * 1.1 + .25,
      p: Math.random() * 6.283, s: Math.random() * .012 + .003,
      big: Math.random() < .06                 // 少数亮星带十字光芒
    }));
    if (still) draw();
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = color; ctx.strokeStyle = color;
    for (const s of stars) {
      if (!still) s.p += s.s;
      const a = .25 + (Math.sin(s.p) + 1) * .3;
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
      if (s.big) {
        ctx.globalAlpha = a * .5; ctx.lineWidth = .6;
        ctx.beginPath();
        ctx.moveTo(s.x - 4, s.y); ctx.lineTo(s.x + 4, s.y);
        ctx.moveTo(s.x, s.y - 4); ctx.lineTo(s.x, s.y + 4);
        ctx.stroke();
      }
    }
    if (!still) {
      if (!meteor && Math.random() < .0015) {
        meteor = { x: Math.random() * W * .7 + W * .2, y: Math.random() * H * .3, life: 1 };
      }
      if (meteor) {
        const m = meteor, len = 90;
        const g = ctx.createLinearGradient(m.x, m.y, m.x + len, m.y - len * .45);
        g.addColorStop(0, color); g.addColorStop(1, 'transparent');
        ctx.globalAlpha = m.life; ctx.strokeStyle = g; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x + len, m.y - len * .45); ctx.stroke();
        m.x -= 5; m.y += 2.3; m.life -= .018;
        if (m.life <= 0) meteor = null;
      }
    }
    ctx.globalAlpha = 1;
  }
  function loop() { draw(); raf = requestAnimationFrame(loop); }
  function start() { if (!still && !raf) raf = requestAnimationFrame(loop); }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  readColor(); resize();
  new ResizeObserver(resize).observe(host);
  // 主题切换时重读星点颜色
  new MutationObserver(() => { readColor(); if (still) draw(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
  start();
})();

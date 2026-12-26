/**
 * Page effects: a small hidden extra, started by a special search term.
 * Inspired by a vague recollection of an early-2000s bookmarklet.
 * Clean-room implementation: no third-party code, no network requests.
 *
 * Controls: Left/Right rotate, Up thrust, Space fire, Esc exit (restores the page).
 */
(function () {
  'use strict';

  // The trigger is compared encoded so it is not a plain string in the source.
  // Whitespace is stripped before comparing, so one or two words both match.
  var TRIGGER = 'a2lja2Fzcw==';
  var INPUT_IDS = { 'search-input': 1, 'advanced-search-input': 1 };
  var GAME_KEYS = { ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1, ' ': 1, a: 1, d: 1, w: 1 };

  var active = false;
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function encode(value) {
    try { return btoa(value.toLowerCase().replace(/\s+/g, '')); } catch (e) { return ''; }
  }

  document.addEventListener('input', function (event) {
    var t = event.target;
    if (active || !t || !INPUT_IDS[t.id]) return;
    if (encode(t.value) !== TRIGGER) return;
    t.value = '';
    if (t.blur) t.blur();
    start();
  }, true);

  function start() {
    active = true;

    var canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none;';
    document.body.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    var w = 0;
    var h = 0;

    function resize() {
      var dpr = window.devicePixelRatio || 1;
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);

    var ship = { x: w / 2, y: h / 2, vx: 0, vy: 0, a: -Math.PI / 2 };
    var bullets = [];
    var sparks = [];
    var hidden = [];
    var keys = {};
    var score = 0;
    var cooldown = 0;
    var last = performance.now();
    var raf = 0;

    function onKeyDown(event) {
      // Swallow every key while active so page hotkeys (o, l, m, x, /, ...) stay quiet.
      event.stopPropagation();
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Escape') { event.preventDefault(); stop(); return; }
      if (GAME_KEYS[event.key]) { event.preventDefault(); keys[event.key] = true; }
    }
    function onKeyUp(event) {
      event.stopPropagation();
      delete keys[event.key];
    }
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('keyup', onKeyUp, true);

    function down(a, b, c) { return keys[a] || keys[b] || (c && keys[c]); }

    function fire() {
      bullets.push({
        x: ship.x + Math.cos(ship.a) * 14,
        y: ship.y + Math.sin(ship.a) * 14,
        vx: Math.cos(ship.a) * 720 + ship.vx,
        vy: Math.sin(ship.a) * 720 + ship.vy,
        life: 1.2
      });
    }

    function hit(x, y) {
      var el = document.elementFromPoint(x, y);
      if (!el || el === document.documentElement || el === document.body || el === canvas) return false;
      var r = el.getBoundingClientRect();
      // Leave big layout containers alone; only break up pieces of content.
      if (r.width * r.height > w * h * 0.4) return false;
      hidden.push({ el: el, value: el.style.visibility, priority: el.style.getPropertyPriority('visibility') });
      el.style.setProperty('visibility', 'hidden', 'important');
      score += 1;
      if (!reduceMotion) {
        for (var i = 0; i < 10; i++) {
          var ang = Math.random() * Math.PI * 2;
          var sp = 60 + Math.random() * 180;
          sparks.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0.5 });
        }
      }
      return true;
    }

    function step(now) {
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      if (down('ArrowLeft', 'a')) ship.a -= 4 * dt;
      if (down('ArrowRight', 'd')) ship.a += 4 * dt;
      if (down('ArrowUp', 'w')) {
        ship.vx += Math.cos(ship.a) * 320 * dt;
        ship.vy += Math.sin(ship.a) * 320 * dt;
      }
      if (keys.ArrowDown) { ship.vx *= 1 - 3 * dt; ship.vy *= 1 - 3 * dt; }
      ship.vx *= 1 - 0.6 * dt;
      ship.vy *= 1 - 0.6 * dt;
      ship.x = (ship.x + ship.vx * dt + w) % w;
      ship.y = (ship.y + ship.vy * dt + h) % h;

      cooldown -= dt;
      if (keys[' '] && cooldown <= 0) { fire(); cooldown = 0.15; }

      for (var i = bullets.length - 1; i >= 0; i--) {
        var b = bullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
        if (b.life <= 0 || b.x < 0 || b.y < 0 || b.x > w || b.y > h || hit(b.x, b.y)) bullets.splice(i, 1);
      }
      for (var j = sparks.length - 1; j >= 0; j--) {
        var s = sparks[j];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) sparks.splice(j, 1);
      }

      draw();
      raf = requestAnimationFrame(step);
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);

      ctx.fillStyle = '#ff8a00';
      bullets.forEach(function (b) { ctx.fillRect(b.x - 2, b.y - 2, 4, 4); });
      ctx.fillStyle = '#ffd400';
      sparks.forEach(function (s) { ctx.globalAlpha = Math.max(s.life * 2, 0); ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3); });
      ctx.globalAlpha = 1;

      ctx.save();
      ctx.translate(ship.x, ship.y);
      ctx.rotate(ship.a);
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-10, 9);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-10, -9);
      ctx.closePath();
      ctx.fillStyle = '#e53935';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // HUD sits on its own opaque panel so contrast holds over any page background or theme.
      var line1 = 'Score ' + score + '   \u2190 \u2192 rotate   \u2191 thrust   Space fire   Esc exit';
      var line2 = 'Inspired by a vague memory of an early-2000s bookmarklet';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textBaseline = 'top';
      var panelW = Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) + 20;
      ctx.fillStyle = 'rgba(17,17,17,0.9)';
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(8, 8, panelW, 46, 6); else ctx.rect(8, 8, panelW, 46);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillText(line1, 18, 15);
      ctx.fillText(line2, 18, 33);
    }

    function stop() {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('resize', resize);
      // Restore in reverse so repeated entries unwind to the original value.
      for (var i = hidden.length - 1; i >= 0; i--) {
        var item = hidden[i];
        if (item.value) item.el.style.setProperty('visibility', item.value, item.priority);
        else item.el.style.removeProperty('visibility');
      }
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      active = false;
    }

    raf = requestAnimationFrame(step);
  }
})();

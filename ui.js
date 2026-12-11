'use strict';

/* ================= 입력 ================= */
  function canvasPos(e) {
    const c = $('waveCanvas');
    const r = c.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function setAttackHeld(on) {
    attackHeld = on;
    $('attackBtn').classList.toggle('held', on);
  }

  /* ================= 그리기: 전투 ================= */
  function drawBattle() {
    const c = $('waveCanvas');
    if (!c) return;
    if (!B.w || !B.h) resizeBattle();
    if (!B.w || !B.h) return;
    const size = prepCanvas(c);
    const ctx = size.ctx, w = size.w, h = size.h;

    ctx.save();
    if (battle.shake > 0.3) {
      ctx.translate(rand(-battle.shake, battle.shake) * 0.45, rand(-battle.shake, battle.shake) * 0.45);
    }

    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#97dd7d');
    g.addColorStop(1, '#5fb552');
    ctx.fillStyle = g;
    ctx.fillRect(-30, -30, w + 60, h + 60);

    for (let i = 0; i < battle.decor.length; i++) drawDecor(ctx, battle.decor[i]);

    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    for (let i = 0; i < battle.bullets.length; i++) {
      const b = battle.bullets[i];
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = b.color || '#fff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    for (let i = 0; i < battle.enemies.length; i++) drawEnemy(ctx, battle.enemies[i]);
    if (battle.boss && !battle.boss.dead) drawBoss(ctx, battle.boss);

    for (let i = 0; i < battle.allies.length; i++) {
      const a = battle.allies[i];
      drawChicken(ctx, a.x, a.y, 0.62, a.c.color, 1, false);
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(a.c.emoji, a.x, a.y - 16);
    }

    drawPlayer(ctx);

    for (let i = 0; i < battle.particles.length; i++) {
      const p = battle.particles[i];
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < battle.texts.length; i++) {
      const t = battle.texts[i];
      ctx.globalAlpha = clamp(t.life / t.max, 0, 1);
      ctx.font = 'bold ' + (t.big ? 22 : 16) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,.55)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    if (battle.hurtVignette > 0) {
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
      vg.addColorStop(0, 'rgba(255,0,0,0)');
      vg.addColorStop(1, 'rgba(200,0,0,' + (0.55 * battle.hurtVignette) + ')');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }
    if (player.hp / player.maxHp < 0.28 && !battle.over) {
      const pulse = 0.18 + Math.sin(battle.time * 6) * 0.08;
      const vg2 = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.8);
      vg2.addColorStop(0, 'rgba(255,0,0,0)');
      vg2.addColorStop(1, 'rgba(180,0,0,' + pulse + ')');
      ctx.fillStyle = vg2;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  function drawDecor(ctx, d) {
    if (d.t === 'flower') {
      ctx.fillStyle = d.c;
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(d.x + Math.cos(a) * 3 * d.s, d.y + Math.sin(a) * 3 * d.s, 2.6 * d.s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffd93b';
      ctx.beginPath();
      ctx.arc(d.x, d.y, 2 * d.s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(50,110,40,.35)';
      ctx.lineWidth = 2 * d.s;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.quadraticCurveTo(d.x + 3 * d.s, d.y - 8 * d.s, d.x + 1 * d.s, d.y - 13 * d.s);
      ctx.stroke();
    }
  }

  function drawEnemy(ctx, e) {
    const squash = 1 + Math.sin(e.wob) * 0.05 + e.wind * 0.35;
    ctx.save();
    ctx.translate(e.x, e.y);

    ctx.fillStyle = 'rgba(0,0,0,.16)';
    ctx.beginPath();
    ctx.ellipse(0, e.r * 0.42, e.r * 0.9, e.r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(1, squash);
    ctx.beginPath();
    ctx.moveTo(-e.r, 0);
    ctx.quadraticCurveTo(-e.r, -e.r * 1.5, 0, -e.r * 1.5);
    ctx.quadraticCurveTo(e.r, -e.r * 1.5, e.r, 0);
    ctx.quadraticCurveTo(e.r, e.r * 0.42, 0, e.r * 0.44);
    ctx.quadraticCurveTo(-e.r, e.r * 0.42, -e.r, 0);
    ctx.closePath();
    ctx.fillStyle = e.flash > 0.15 ? '#ffffff' : e.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(20,30,10,.45)';
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, e.r * 0.12, e.r * 0.72, e.r * 0.22, 0, 0, Math.PI * 2);
    ctx.fillStyle = e.dark;
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;

    const eye = e.r * 0.24;
    ctx.fillStyle = '#1b1b1b';
    ctx.beginPath();
    ctx.ellipse(-e.r * 0.34, -e.r * 0.62, eye * 0.36, eye * (e.wind > 0 ? 0.7 : 1), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(e.r * 0.34, -e.r * 0.62, eye * 0.36, eye * (e.wind > 0 ? 0.7 : 1), 0, 0, Math.PI * 2);
    ctx.fill();

    if (e.wind > 0) {
      ctx.strokeStyle = 'rgba(255,60,60,.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -e.r * 0.5, e.r * 1.15, -Math.PI * 0.8, -Math.PI * 0.2);
      ctx.stroke();
    }
    ctx.restore();

    if (e.hp < e.maxHp) {
      const bw = e.r * 2;
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.fillRect(e.x - bw / 2, e.y - e.r * 1.75, bw, 5);
      ctx.fillStyle = '#ff4d4d';
      ctx.fillRect(e.x - bw / 2, e.y - e.r * 1.75, bw * clamp(e.hp / e.maxHp, 0, 1), 5);
    }
  }

  function drawBoss(ctx, b) {
    if (b.state === 'telegraph' && b.action === 'charge') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,60,60,.55)';
      ctx.lineWidth = 14;
      ctx.setLineDash([18, 14]);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + Math.cos(b.dir) * 700, b.y + Math.sin(b.dir) * 700);
      ctx.stroke();
      ctx.restore();
    }
    if (b.state === 'telegraph' && b.action === 'slam') {
      ctx.save();
      const p = 1 - clamp(b.stateT / 0.95, 0, 1);
      ctx.fillStyle = 'rgba(255,60,60,' + (0.12 + p * 0.22) + ')';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 190, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,90,90,.85)';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = 'rgba(0,0,0,.2)';
    ctx.beginPath();
    ctx.ellipse(0, b.r * 0.85, b.r * 1.1, b.r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = (b.r * 2) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = b.state === 'telegraph' ? 0.78 + Math.sin(b.t * 24) * 0.18 : 1;
    ctx.fillText(b.emoji, 0, 0);
    ctx.globalAlpha = 1;
    ctx.restore();

    if (b.state === 'charge') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 10 + Math.sin(b.t * 30) * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawChicken(ctx, x, y, s, color, dir, isPlayer) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s * (dir < 0 ? -1 : 1), s);

    ctx.fillStyle = 'rgba(0,0,0,.16)';
    ctx.beginPath();
    ctx.ellipse(0, 20, 20, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffb020';
    ctx.fillRect(-6, 16, 4, 8);
    ctx.fillRect(3, 16, 4, 8);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(90,60,20,.55)';
    ctx.stroke();

    ctx.fillStyle = '#ef4b4b';
    ctx.beginPath();
    ctx.arc(-4, -20, 5, 0, Math.PI * 2);
    ctx.arc(3, -22, 6, 0, Math.PI * 2);
    ctx.arc(9, -19, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffc247';
    ctx.beginPath();
    ctx.moveTo(15, -3);
    ctx.lineTo(30, 2);
    ctx.lineTo(15, 7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(8, -7, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b1b1b';
    ctx.beginPath();
    ctx.arc(9, -7, 2.4, 0, Math.PI * 2);
    ctx.fill();

    if (isPlayer) {
      ctx.fillStyle = '#8e9bff';
      ctx.beginPath();
      ctx.moveTo(-16, -14);
      ctx.lineTo(-2, -16);
      ctx.lineTo(-4, 6);
      ctx.lineTo(-17, 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlayer(ctx) {
    const p = player;
    const dir = p.faceX >= 0 ? 1 : -1;
    const moving = hyp(p.moveX, p.moveY) > 0.1;
    const bob = Math.sin(battle.time * 12) * (moving ? 2.4 : 0.9);

    ctx.save();
    if (p.inv > 0 && Math.floor(p.inv * 16) % 2 === 0) ctx.globalAlpha = 0.5;
    drawChicken(ctx, p.x, p.y + bob, 1, p.hurtFlash > 0 ? '#ffd0d0' : '#ffffff', dir, true);

    if (p.swingT > 0) {
      const prog = 1 - p.swingT / 0.2;
      const a0 = p.swingDir - 0.95 + prog * 1.9;
      ctx.save();
      ctx.translate(p.x, p.y);
      const arc = ctx.createRadialGradient(0, 0, 40, 0, 0, 96);
      arc.addColorStop(0, 'rgba(255,255,255,0)');
      arc.addColorStop(0.7, 'rgba(255,255,255,.5)');
      arc.addColorStop(1, 'rgba(255,255,255,.05)');
      ctx.fillStyle = arc;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 96, a0 - 0.5, a0 + 0.5);
      ctx.closePath();
      ctx.fill();

      ctx.rotate(a0);
      ctx.fillStyle = '#e8eef5';
      ctx.fillRect(20, -4, 58, 8);
      ctx.fillStyle = '#c9a227';
      ctx.fillRect(18, -9, 6, 18);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(p.x + dir * 20, p.y + bob + 2);
      ctx.rotate(dir * (moving ? Math.sin(battle.time * 12) * 0.25 : 0.5));
      ctx.fillStyle = '#dfe6ee';
      ctx.fillRect(0, -3, 34, 6);
      ctx.fillStyle = '#b98b1c';
      ctx.fillRect(-3, -7, 5, 14);
      ctx.restore();
    }
    ctx.restore();
  }
  /* ================= 그리기: 마을 ================= */
  let villageTime = 0;

  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawHouse(ctx, x, y, w, h, roofColor, label) {
    ctx.fillStyle = 'rgba(0,0,0,.12)';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h * 0.98, w * 0.6, h * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff3d6';
    rr(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,50,.4)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = roofColor;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.1, y + 4);
    ctx.lineTo(x + w / 2, y - h * 0.45);
    ctx.lineTo(x + w * 1.1, y + 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#b98147';
    rr(ctx, x + w * 0.42, y + h * 0.44, w * 0.2, h * 0.56, 4);
    ctx.fill();

    ctx.fillStyle = '#9fdcff';
    rr(ctx, x + w * 0.12, y + h * 0.28, w * 0.2, h * 0.22, 4);
    ctx.fill();
    rr(ctx, x + w * 0.68, y + h * 0.28, w * 0.2, h * 0.22, 4);
    ctx.fill();

    if (label) {
      ctx.fillStyle = 'rgba(30,40,30,.75)';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, x + w / 2, y + h + 15);
    }
  }

  function drawFountain(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(0,0,0,.12)';
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.55, r * 1.1, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#cfd6de';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7ec8ff';
    ctx.beginPath();
    ctx.ellipse(x, y - 2, r * 0.82, r * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y - 2, r * 0.82 + Math.sin(villageTime * 2) * 2, r * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#e8eef5';
    rr(ctx, x - r * 0.1, y - r * 0.95, r * 0.2, r * 0.75, 4);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('분수', x, y + r * 0.98);
  }

  function drawTree(ctx, x, y, s) {
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(x - 4 * s, y - 6 * s, 8 * s, 22 * s);
    ctx.fillStyle = '#3f9e54';
    ctx.beginPath();
    ctx.arc(x, y - 14 * s, 18 * s, 0, Math.PI * 2);
    ctx.arc(x - 14 * s, y - 4 * s, 13 * s, 0, Math.PI * 2);
    ctx.arc(x + 14 * s, y - 4 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawVillage() {
    const c = $('villageCanvas');
    if (!c) return;
    const size = prepCanvas(c);
    const ctx = size.ctx, w = size.w, h = size.h;
    if (!w || !h) return;
    const u = Math.min(w, h);

    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#9be07f');
    g.addColorStop(1, '#63b055');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#e2d3ac';
    ctx.beginPath();
    const pw = Math.max(60, u * 0.16);
    ctx.moveTo(w / 2 - pw / 2, h);
    ctx.lineTo(w / 2 - pw * 0.3, h * 0.5);
    ctx.lineTo(w / 2 + pw * 0.3, h * 0.5);
    ctx.lineTo(w / 2 + pw / 2, h);
    ctx.closePath();
    ctx.fill();

    drawTree(ctx, w * 0.08, h * 0.18, u / 420);
    drawTree(ctx, w * 0.93, h * 0.2, u / 400);
    drawTree(ctx, w * 0.06, h * 0.78, u / 440);
    drawTree(ctx, w * 0.95, h * 0.74, u / 430);

    const hw = Math.min(u * 0.26, 130);
    const hh = hw * 0.66;
    drawHouse(ctx, w * 0.2 - hw / 2, h * 0.2, hw, hh, '#e2724a', '강화소');
    drawHouse(ctx, w * 0.8 - hw / 2, h * 0.2, hw, hh, '#4a8fe2', '동료 집');
    drawHouse(ctx, w * 0.17 - hw / 2, h * 0.58, hw * 0.9, hh * 0.9, '#e2a94a', '상점');
    drawHouse(ctx, w * 0.83 - hw / 2, h * 0.58, hw * 0.9, hh * 0.9, '#7a6ae2', '집');

    drawFountain(ctx, w / 2, h * 0.42, Math.min(u * 0.13, 70));

    for (let i = 0; i < 12; i++) {
      const fx = w * (0.1 + (i % 4) * 0.26);
      const fy = h * (0.33 + Math.floor(i / 4) * 0.16);
      drawDecor(ctx, { x: fx, y: fy, t: i % 3 === 0 ? 'flower' : 'grass', s: 1, c: i % 2 ? '#ffd6e7' : '#fff6b0' });
    }

    const bob = Math.sin(villageTime * 2.2) * 2;
    drawChicken(ctx, w * 0.4, h * 0.48 + bob, 0.9, '#ffe9a8', 1, false);
    drawChicken(ctx, w * 0.6, h * 0.49 - bob, 0.85, '#ffc2c2', -1, false);
    drawChicken(ctx, w * 0.5, h * 0.55 + bob * 0.6, 0.7, '#d7f0ff', 1, false);

    drawChicken(ctx, w / 2, h * 0.72 + bob * 0.8, 1.25, '#ffffff', 1, true);

    if (S) {
      ctx.fillStyle = 'rgba(20,40,20,.7)';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText((account || '용사') + ' · ' + weaponName() + ' +' + S.weaponPlus, w / 2, h * 0.72 + 58);
    }
  }

  /* ================= 루프 ================= */
  let lastTime = 0;

  function updateBattle(dt) {
    battle.time += dt;
    battle.timer -= dt;
    battle.shake = Math.max(0, battle.shake - dt * 26);
    battle.saveT -= dt;

    updatePlayer(dt);
    spawnTick(dt);
    updateEnemies(dt);
    updateAllies(dt);
    updateBoss(dt);
    updateBullets(dt);
    updateParts(dt);

    if (battle.saveT <= 0) { battle.saveT = 12; saveCurrent(); }
    updateHud(dt);
    updateBossBar();

    if (battle.timer <= 0) {
      if (battle.isBoss) bossTimeout();
      else clearWave();
    }
  }

  function loop(now) {
    if (!lastTime) lastTime = now;
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (currentScreen === 'waveScreen') {
      if (battle.running && !battle.paused && !battle.over) updateBattle(dt);
      else if (battle.over) updateParts(dt);
      drawBattle();
    } else if (currentScreen === 'villageScreen') {
      villageTime += dt;
      drawVillage();
    }
    requestAnimationFrame(loop);
  }

  function pauseBattle() {
    if (!battle.running || battle.over) return;
    battle.paused = true;
    openModal({
      title: '일시정지',
      html: '<p class="center">웨이브 ' + battle.wave + (battle.isBoss ? ' · 보스' : '') + '</p>' +
        '<p class="center tiny">이동: 드래그 / WASD · 공격: Space / ⚔️ 버튼</p>',
      actions: [
        { label: '계속하기', cls: 'btn-yellow', onClick: () => { battle.paused = false; } },
        { label: '설정', cls: 'btn-white', keepOpen: true, onClick: () => { openSettings('waveScreen'); } },
        S.mode === 'infinite'
          ? { label: '그만하기', cls: 'btn-dark', onClick: () => { battle.running = false; battle.paused = false; saveCurrent(); goMain(); } }
          : { label: '마을로', cls: 'btn-dark', onClick: () => { battle.running = false; battle.paused = false; saveCurrent(); goVillage(); } }
      ]
    });
  }

  function goMain() {
    battle.running = false;
    battle.paused = false;
    battle.over = false;
    Sound.music(null);
    saveCurrent();
    setScreen('startScreen');
    refreshAccountLabel();
  }

  /* ================= 이벤트 ================= */
  function bind() {
    $('btnAuth').addEventListener('click', () => { Sound.resume(); Sound.sfx('click'); showAuth('login'); });
    $('btnStart').addEventListener('click', () => {
      Sound.resume(); Sound.sfx('click');
      renderFiles();
      setScreen('fileScreen');
    });
    $('btnStartSettings').addEventListener('click', () => { Sound.resume(); Sound.sfx('click'); openSettings('startScreen'); });
    $('fileBack').addEventListener('click', () => { Sound.sfx('click'); setScreen('startScreen'); });
    $('authBack').addEventListener('click', () => { Sound.sfx('click'); setScreen('startScreen'); });
    $('authSubmit').addEventListener('click', submitAuth);
    $('authPw').addEventListener('input', (e) => setPwMeter(e.target.value));
    $('authPw').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitAuth(); });
    $('authName').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('authPw').focus(); });

    qsa('.tab').forEach((t) => t.addEventListener('click', () => {
      authMode = t.dataset.auth;
      renderAuth();
      $('authMsg').textContent = '';
      Sound.sfx('click');
    }));

    $('villageStartBtn').addEventListener('click', () => { Sound.sfx('click'); startWave(); });
    $('villageUpgradeBtn').addEventListener('click', () => { Sound.sfx('click'); openUpgrade(); });
    $('villagePartyBtn').addEventListener('click', () => { Sound.sfx('click'); openParty(); });
    $('villageSettingsBtn').addEventListener('click', () => { Sound.sfx('click'); openSettings('villageScreen'); });
    $('villageHomeBtn').addEventListener('click', () => {
      Sound.sfx('click');
      confirmModal('메인 화면', '마을을 나가서 메인 화면으로 갈까요?<br>진행 상황은 저장되어 있어요.', '나가기', () => goMain());
    });

    $('pauseBtn').addEventListener('click', () => { Sound.sfx('click'); if (battle.running && !battle.over) pauseBattle(); });

    $('overRetry').addEventListener('click', () => { Sound.sfx('click'); startWave(); });
    $('overVillage').addEventListener('click', () => { Sound.sfx('click'); goVillage(); });
    $('overMain').addEventListener('click', () => { Sound.sfx('click'); goMain(); });

    $('sfxVol').addEventListener('input', (e) => {
      settings.sfx = Number(e.target.value) / 100;
      $('sfxVal').textContent = e.target.value;
      Store.set(KEY.settings, settings);
      Sound.apply();
      Sound.sfx('click');
    });
    $('bgmVol').addEventListener('input', (e) => {
      settings.bgm = Number(e.target.value) / 100;
      $('bgmVal').textContent = e.target.value;
      Store.set(KEY.settings, settings);
      Sound.apply();
    });
    $('settingsBack').addEventListener('click', () => { Sound.sfx('click'); closeSettings(); });
    $('settingsMain').addEventListener('click', () => {
      Sound.sfx('click');
      Store.set(KEY.settings, settings);
      if (battle.running) { battle.running = false; battle.paused = false; }
      goMain();
    });

    $('attackBtn').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      Sound.resume();
      setAttackHeld(true);
      performAttack();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => {
      $('attackBtn').addEventListener(ev, () => setAttackHeld(false));
    });

    const wc = $('waveCanvas');
    wc.addEventListener('pointerdown', (e) => {
      if (!battle.running || battle.paused) return;
      e.preventDefault();
      Sound.resume();
      pointerDown = true;
      player.target = canvasPos(e);
      try { wc.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    });
    wc.addEventListener('pointermove', (e) => {
      if (!pointerDown || !battle.running || battle.paused) return;
      player.target = canvasPos(e);
    });
    window.addEventListener('pointerup', () => { pointerDown = false; });
    window.addEventListener('pointercancel', () => { pointerDown = false; });

    document.addEventListener('keydown', (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const k = e.key.toLowerCase();
      const gameKeys = [' ', 'w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'j', 'k', 'p', 'escape'];
      if (currentScreen === 'waveScreen' && gameKeys.indexOf(k) >= 0) e.preventDefault();
      keys.add(k);
      if (k === ' ' || k === 'j' || k === 'k') {
        if (currentScreen === 'waveScreen') { setAttackHeld(true); performAttack(); }
      }
      if ((k === 'escape' || k === 'p') && currentScreen === 'waveScreen' && battle.running && !battle.over) {
        if (battle.paused) { closeModal(); battle.paused = false; }
        else pauseBattle();
      }
      if (k === 'w' || k === 'a' || k === 's' || k === 'd' ||
          k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') {
        player.target = null;
      }
    });
    document.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      keys.delete(k);
      if (k === ' ' || k === 'j' || k === 'k') setAttackHeld(false);
    });
    window.addEventListener('blur', () => { keys.clear(); setAttackHeld(false); pointerDown = false; });

    window.addEventListener('resize', () => {
      if (currentScreen === 'waveScreen') resizeBattle();
      else if (currentScreen === 'villageScreen') resizeVillage();
    });

    document.addEventListener('visibilitychange', () => { if (document.hidden) saveCurrent(); });
    window.addEventListener('pagehide', saveCurrent);

    document.addEventListener('pointerdown', () => Sound.resume(), { passive: true });
  }

  /* ================= 시작 ================= */
  function init() {
    refreshAccountLabel();
    syncVolume();
    Sound.apply();
    bind();
    setPwMeter('');
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

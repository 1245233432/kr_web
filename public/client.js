(function () {
  const G = SnakeGame;
  const CELL = 24;
  const COLORS = ['#4ade80', '#fb923c'];
  const NAMES = ['Игрок 1 (зелёный)', 'Игрок 2 (оранжевый)'];

  const $ = id => document.getElementById(id);
  const canvas = $('canvas'), ctx = canvas.getContext('2d');
  const overlay = $('overlay');

  let mode = null;
  let ws = null;
  let me = null; // номер моего игрока если онлайн
  let state = { status: 'waiting', countdown: 0, game: G.createGame() };
  let rematchReady = [false, false];
  let timers = [];

  $('btnOnline').onclick = startOnline;
  $('btnLocal').onclick = startLocal;
  $('btnMenu').onclick = backToMenu;
  $('room').addEventListener('keydown', e => { if (e.key === 'Enter') startOnline(); });

  function showGame(show) {
    $('menu').style.display = show ? 'none' : 'block';
    $('game').style.display = show ? 'block' : 'none';
  }

  function backToMenu() {
    cleanup();
    showGame(false);
  }

  function cleanup() {
    timers.forEach(t => { clearInterval(t); clearTimeout(t); });
    timers = [];
    if (ws) { ws.onclose = null; ws.close(); ws = null; }
    mode = null; me = null;
  }

  function startLocal() {
    cleanup();
    mode = 'local';
    showGame(true);
    startLocalRound();
  }

  function startLocalRound() {
    timers.forEach(t => { clearInterval(t); clearTimeout(t); });
    timers = [];
    state = { status: 'countdown', countdown: 3, game: G.createGame() };
    render();
    const c = setInterval(() => {
      state.countdown--;
      if (state.countdown > 0) return render();
      clearInterval(c);
      state.status = 'playing';
      render();
      const t = setInterval(() => {
        G.step(state.game);
        if (state.game.over) { state.status = 'over'; clearInterval(t); }
        render();
      }, 120);
      timers.push(t);
    }, 1000);
    timers.push(c);
  }

  function startOnline() {
    cleanup();
    $('err').textContent = '';
    const room = $('room').value.trim() || 'default';
    mode = 'online';
    rematchReady = [false, false];
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    try {
      ws = new WebSocket(proto + '://' + location.host);
    } catch (e) {
      $('err').textContent = 'Не удалось подключиться. Откройте страницу через сервер (node server.js).';
      return;
    }
    ws.onopen = () => ws.send(JSON.stringify({ type: 'join', room }));
    ws.onerror = () => { $('err').textContent = 'Ошибка соединения. Запущен ли сервер (node server.js)?'; };
    ws.onclose = () => {
      if (mode !== 'online') return;
      if ($('game').style.display === 'block') {
        showOverlay('Соединение потеряно', '');
        $('status').textContent = '';
      } else {
        $('err').textContent = $('err').textContent || 'Соединение с сервером закрыто.';
      }
    };
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'joined') {
        me = msg.player;
        showGame(true);
      } else if (msg.type === 'state') {
        state = msg;
        if (msg.status === 'countdown') rematchReady = [false, false];
        render();
      } else if (msg.type === 'rematch') {
        rematchReady = msg.ready;
        render();
      } else if (msg.type === 'opponent_left') {
        rematchReady = [false, false];
      } else if (msg.type === 'error') {
        $('err').textContent = msg.message;
        cleanup();
      }
    };
  }

  const KEYS_P0 = { w: 'up', s: 'down', a: 'left', d: 'right',
                    'ц': 'up', 'ы': 'down', 'ф': 'left', 'в': 'right' };
  const KEYS_P1 = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right' };

  document.addEventListener('keydown', e => {
    if (!mode) return;
    const k = e.key.toLowerCase();
    if ((k in KEYS_P1) || (k in KEYS_P0)) e.preventDefault();
    if (mode === 'local') {
      if (k in KEYS_P0) G.setDir(state.game, 0, KEYS_P0[k]);
      if (k in KEYS_P1) G.setDir(state.game, 1, KEYS_P1[k]);
    } else if (mode === 'online') {
      const dir = KEYS_P0[k] || KEYS_P1[k];
      if (dir) sendDir(dir);
    }
    if (e.key === 'Enter' && state.status === 'over') rematch();
  });

  function sendDir(dir) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'dir', dir }));
  }

  // свайпы для телефона
  let touch = null;
  canvas.addEventListener('touchstart', e => {
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  canvas.addEventListener('touchend', e => {
    if (!touch || mode !== 'online') return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    sendDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    touch = null;
  });

  function rematch() {
    if (mode === 'local') startLocalRound();
    else if (mode === 'online' && ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'rematch' }));
  }

  function showOverlay(title, sub, withButton) {
    overlay.classList.remove('hidden');
    overlay.innerHTML = '<div>' + title + '</div>' + (sub ? '<small>' + sub + '</small>' : '');
    if (withButton) {
      const b = document.createElement('button');
      b.textContent = 'Сыграть ещё раз';
      b.onclick = rematch;
      overlay.appendChild(b);
    }
  }

  function render() {
    const g = state.game;
    $('s0').textContent = NAMES[0] + (mode === 'online' && me === 0 ? ' — это вы' : '') + ': ' + g.snakes[0].score;
    $('s1').textContent = NAMES[1] + (mode === 'online' && me === 1 ? ' — это вы' : '') + ': ' + g.snakes[1].score;

    // Поле
    ctx.fillStyle = '#0d0f15';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#161a24';
    ctx.lineWidth = 1;
    for (let x = 1; x < g.w; x++) { ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, g.h * CELL); ctx.stroke(); }
    for (let y = 1; y < g.h; y++) { ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(g.w * CELL, y * CELL); ctx.stroke(); }

    // Еда
    if (g.food) {
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(g.food.x * CELL + CELL / 2, g.food.y * CELL + CELL / 2, CELL / 2 - 4, 0, Math.PI * 2);
      ctx.fill();
    }

    g.snakes.forEach(s => {
      s.body.forEach((c, i) => {
        ctx.globalAlpha = s.alive ? 1 : 0.35;
        ctx.fillStyle = COLORS[s.id];
        ctx.fillRect(c.x * CELL + 1, c.y * CELL + 1, CELL - 2, CELL - 2);
        if (i === 0) {
          ctx.fillStyle = '#0d0f15';
          ctx.fillRect(c.x * CELL + 6, c.y * CELL + 6, 4, 4);
          ctx.fillRect(c.x * CELL + 14, c.y * CELL + 6, 4, 4);
        }
      });
      ctx.globalAlpha = 1;
    });

    const st = state.status;
    const statusEl = $('status');
    if (st === 'waiting') {
      showOverlay('Ждём второго игрока…', mode === 'online' ? 'Передайте сопернику код комнаты' : '');
      statusEl.textContent = '';
    } else if (st === 'countdown') {
      const you = mode === 'online' ? 'Вы — ' + NAMES[me] : '';
      showOverlay(String(state.countdown), you);
      statusEl.textContent = '';
    } else if (st === 'playing') {
      overlay.classList.add('hidden');
      statusEl.textContent = mode === 'local' ? 'Зелёный: WASD · Оранжевый: стрелки' : 'Управление: стрелки или WASD';
    } else if (st === 'over') {
      let title;
      if (g.winner === -1) title = 'Ничья!';
      else if (mode === 'online') title = g.winner === me ? '🏆 Вы победили!' : 'Вы проиграли';
      else title = 'Победил ' + NAMES[g.winner];
      let sub = '';
      if (mode === 'online' && rematchReady[me]) sub = 'Ждём согласия соперника';
      else if (mode === 'online' && rematchReady[1 - me]) sub = 'Соперник хочет сыграть ещё раз';
      showOverlay(title, sub, !(mode === 'online' && rematchReady[me]));
      statusEl.textContent = 'Enter — новая игра';
    }
  }

  render();
})();
(function (root) {
  const W = 30, H = 20;
  const DIRS = {
    up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
    left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
  };
  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

  function createGame() {
    const game = {
      w: W, h: H,
      snakes: [
        { id: 0, body: [{ x: 5, y: 10 }, { x: 4, y: 10 }, { x: 3, y: 10 }],
          dir: 'right', next: 'right', alive: true, score: 0 },
        { id: 1, body: [{ x: 24, y: 10 }, { x: 25, y: 10 }, { x: 26, y: 10 }],
          dir: 'left', next: 'left', alive: true, score: 0 }
      ],
      food: null,
      over: false,
      winner: null
    };
    placeFood(game);
    return game;
  }

  function placeFood(game) {
    const busy = new Set();
    game.snakes.forEach(s => s.body.forEach(c => busy.add(c.x + ',' + c.y)));
    const free = [];
    for (let x = 0; x < game.w; x++)
      for (let y = 0; y < game.h; y++)
        if (!busy.has(x + ',' + y)) free.push({ x, y });
    game.food = free.length ? free[Math.floor(Math.random() * free.length)] : null;
  }

  function setDir(game, id, dir) {
    const s = game.snakes[id];
    if (!s || !s.alive || !DIRS[dir]) return;
    if (OPPOSITE[dir] === s.dir) return;
    s.next = dir;
  }

  function step(game) {
    if (game.over) return;
    const snakes = game.snakes;
    let ate = false;

    // 1. Двигаем змеек
    snakes.forEach(s => {
      if (!s.alive) return;
      s.dir = s.next;
      const d = DIRS[s.dir];
      const head = { x: s.body[0].x + d.x, y: s.body[0].y + d.y };
      s.body.unshift(head);
      if (game.food && head.x === game.food.x && head.y === game.food.y) {
        s.score++;
        ate = true;
      } else {
        s.body.pop();
      }
    });

    const dead = [];
    snakes.forEach(s => {
      if (!s.alive) return;
      const h = s.body[0];
      let hit = h.x < 0 || h.y < 0 || h.x >= game.w || h.y >= game.h;
      if (!hit) {
        snakes.forEach(o => {
          o.body.forEach((c, i) => {
            if (o === s && i === 0) return;
            if (c.x === h.x && c.y === h.y) hit = true;
          });
        });
      }
      if (hit) dead.push(s);
    });
    dead.forEach(s => { s.alive = false; });

    // 3. Еда и конец игры
    if (ate) placeFood(game);
    const alive = snakes.filter(s => s.alive);
    if (alive.length < 2) {
      game.over = true;
      game.winner = alive.length === 1 ? alive[0].id : -1;
    }
  }

  const api = { createGame, setDir, step, W, H };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SnakeGame = api;
})(typeof window !== 'undefined' ? window : globalThis);
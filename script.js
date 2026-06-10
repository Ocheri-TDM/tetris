const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next');
const nextCtx = nextCanvas.getContext('2d');

const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlayText = document.getElementById('overlayText');
const restartBtn = document.getElementById('restartBtn');
const pauseBtn = document.getElementById('pauseBtn');

const SHAPES = {
  I: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
  O: [[1,1],[1,1]],
  T: [[0,1,0],[1,1,1],[0,0,0]],
  L: [[0,0,1],[1,1,1],[0,0,0]],
  J: [[1,0,0],[1,1,1],[0,0,0]],
  S: [[0,1,1],[1,1,0],[0,0,0]],
  Z: [[1,1,0],[0,1,1],[0,0,0]],
};

const COLORS = {
  I: '#00e5ff',
  O: '#ffd84d',
  T: '#b967ff',
  L: '#ff9f1c',
  J: '#4d7cff',
  S: '#43ff8f',
  Z: '#ff4d6d',
};

const TYPES = Object.keys(SHAPES);
let board, current, nextPiece, score, lines, level, dropInterval, lastTime, dropCounter, paused, gameOver, bag;

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function refillBag() {
  bag = [...TYPES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
}

function randomPiece() {
  if (!bag || bag.length === 0) refillBag();
  const type = bag.pop();
  return {
    type,
    matrix: SHAPES[type].map(row => [...row]),
    x: Math.floor(COLS / 2) - Math.ceil(SHAPES[type][0].length / 2),
    y: type === 'I' ? -1 : 0,
  };
}

function rotate(matrix) {
  const n = matrix.length;
  const result = Array.from({ length: n }, () => Array(n).fill(0));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      result[x][n - 1 - y] = matrix[y][x];
    }
  }
  return result;
}

function collides(piece, ox = 0, oy = 0, matrix = piece.matrix) {
  for (let y = 0; y < matrix.length; y++) {
    for (let x = 0; x < matrix[y].length; x++) {
      if (!matrix[y][x]) continue;
      const nx = piece.x + x + ox;
      const ny = piece.y + y + oy;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function merge(piece) {
  piece.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value && piece.y + y >= 0) {
        board[piece.y + y][piece.x + x] = piece.type;
      }
    });
  });
}

function clearLines() {
  let cleared = 0;
  outer: for (let y = ROWS - 1; y >= 0; y--) {
    for (let x = 0; x < COLS; x++) {
      if (!board[y][x]) continue outer;
    }
    board.splice(y, 1);
    board.unshift(Array(COLS).fill(null));
    cleared++;
    y++;
  }

  if (cleared > 0) {
    const points = [0, 100, 300, 500, 800];
    score += points[cleared] * level;
    lines += cleared;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(110, 850 - (level - 1) * 70);
    updateUI();
  }
}

function spawn() {
  current = nextPiece || randomPiece();
  nextPiece = randomPiece();
  drawNext();

  if (collides(current)) {
    gameOver = true;
    showOverlay('Game Over', `Финальный счёт: ${score}`);
  }
}

function move(dir) {
  if (!collides(current, dir, 0)) current.x += dir;
}

function softDrop() {
  if (!collides(current, 0, 1)) {
    current.y++;
    score += 0;
    updateUI();
  } else {
    lockPiece();
  }
  dropCounter = 0;
}

function hardDrop() {
  let distance = 0;
  while (!collides(current, 0, 1)) {
    current.y++;
    distance++;
  }
  score += distance * 0;
  lockPiece();
  updateUI();
}

function rotateCurrent() {
  const rotated = rotate(current.matrix);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collides(current, kick, 0, rotated)) {
      current.x += kick;
      current.matrix = rotated;
      return;
    }
  }
}

function lockPiece() {
  merge(current);
  clearLines();
  spawn();
}

function getGhostPiece() {
  const ghost = { ...current, matrix: current.matrix.map(row => [...row]) };
  while (!collides(ghost, 0, 1)) ghost.y++;
  return ghost;
}

function drawCell(context, x, y, color, size = BLOCK, alpha = 1) {
  context.save();
  context.globalAlpha = alpha;
  const px = x * size;
  const py = y * size;

  const gradient = context.createLinearGradient(px, py, px + size, py + size);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.14, color);
  gradient.addColorStop(1, '#11162b');

  context.fillStyle = gradient;
  context.shadowColor = color;
  context.shadowBlur = 14;
  context.fillRect(px + 4, py + 4, size - 8, size - 8);

  context.shadowBlur = 0;
  context.strokeStyle = 'rgba(255,255,255,.35)';
  context.lineWidth = 1;
  context.strokeRect(px + 5.5, py + 5.5, size - 11, size - 11);
  context.restore();
}

function drawGrid() {
  ctx.fillStyle = '#080b1b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(255,255,255,.045)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath();
    ctx.moveTo(x * BLOCK, 0);
    ctx.lineTo(x * BLOCK, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * BLOCK);
    ctx.lineTo(canvas.width, y * BLOCK);
    ctx.stroke();
  }
}

function drawPiece(context, piece, alpha = 1, size = BLOCK, offsetX = 0, offsetY = 0) {
  piece.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (!value) return;
      const drawX = piece.x + x + offsetX;
      const drawY = piece.y + y + offsetY;
      if (drawY >= 0) drawCell(context, drawX, drawY, COLORS[piece.type], size, alpha);
    });
  });
}

function draw() {
  drawGrid();

  board.forEach((row, y) => {
    row.forEach((type, x) => {
      if (type) drawCell(ctx, x, y, COLORS[type]);
    });
  });

  if (current && !gameOver) {
    drawPiece(ctx, getGhostPiece(), 0.22);
    drawPiece(ctx, current, 1);
  }
}

function drawNext() {
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  nextCtx.fillStyle = 'rgba(0,0,0,.18)';
  nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);

  const size = 24;
  const matrix = nextPiece.matrix;
  const piece = {
    ...nextPiece,
    x: Math.floor((nextCanvas.width / size - matrix[0].length) / 2),
    y: Math.floor((nextCanvas.height / size - matrix.length) / 2),
  };
  drawPiece(nextCtx, piece, 1, size);
}

function updateUI() {
  scoreEl.textContent = score;
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function showOverlay(title, text) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlay.classList.remove('hidden');
}

function hideOverlay() {
  overlay.classList.add('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  pauseBtn.textContent = paused ? 'Resume' : 'Pause';
  if (paused) showOverlay('Пауза', 'Нажми P / Esc, чтобы продолжить');
  else hideOverlay();
}

function resetGame() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  dropInterval = 850;
  dropCounter = 0;
  lastTime = 0;
  paused = false;
  gameOver = false;
  bag = [];
  nextPiece = randomPiece();
  spawn();
  updateUI();
  hideOverlay();
  pauseBtn.textContent = 'Pause';
}

function update(time = 0) {
  const delta = time - lastTime;
  lastTime = time;

  if (!paused && !gameOver) {
    dropCounter += delta;
    if (dropCounter > dropInterval) softDrop();
  }

  draw();
  requestAnimationFrame(update);
}

window.addEventListener('keydown', (event) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(event.code)) {
    event.preventDefault();
  }

  if (event.code === 'KeyP' || event.code === 'Escape') return togglePause();
  if (paused || gameOver) return;

  if (event.code === 'ArrowLeft') move(-1);
  if (event.code === 'ArrowRight') move(1);
  if (event.code === 'ArrowDown') softDrop();
  if (event.code === 'ArrowUp' || event.code === 'KeyX') rotateCurrent();
  if (event.code === 'Space') hardDrop();
});

restartBtn.addEventListener('click', resetGame);
pauseBtn.addEventListener('click', togglePause);

resetGame();
update();

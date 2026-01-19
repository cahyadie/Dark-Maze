// ==========================================
// --- KONFIGURASI MUDAH DIEDIT (SETTINGS) ---
// ==========================================

const TOTAL_LEVELS = 10;
const BASE_TIME = 15;
const TIME_PER_LEVEL = 3;

const BALL_SPEED = 0.004;
const BALL_RESTITUTION = 0.4;
const BALL_FRICTION_AIR = 0.3;

const COLOR_WALL = [80, 80, 100];
const COLOR_FINISH = [0, 255, 0];
const COLOR_PLAYER = [255, 200, 0];

const BG_IMAGE_FILE = "background.jpg";

// ==========================================
// --- LOGIKA UTAMA ---
// ==========================================

const Engine = Matter.Engine;
const World = Matter.World;
const Bodies = Matter.Bodies;
const Body = Matter.Body;
const Vector = Matter.Vector;

let engine, world;
let ballBody;
let walls = [];
let bgImage;

let cellSize;
let fogLayer;
let gameTime;
let startTime;
let gameState = "MENU"; // MENU, PLAY, PAUSE, WIN, LOSE
let currentLevel = 1;
let currentMap = [];
let rows, cols;
let finishPos = { x: 0, y: 0 };

// Variabel Hint & Pause
let hintTriggered = false;
let hintEndTime = 0;
let pauseStart = 0;
let totalPausedTime = 0; // Akumulasi waktu pause

// --- DOM ELEMENTS (HTML) ---
const elMainMenu = document.getElementById("main-menu");
const elPauseScreen = document.getElementById("pause-screen");
const elEndScreen = document.getElementById("end-screen");
const elHud = document.getElementById("hud");
const elHudLevel = document.getElementById("hud-level");
const elHudTime = document.getElementById("hud-time");
const elHudHint = document.getElementById("hud-hint");
const elLevelGrid = document.getElementById("level-grid");

function preload() {
  bgImage = loadImage(BG_IMAGE_FILE);
}

function setup() {
  createCanvas(windowWidth, windowHeight);
  rectMode(CENTER);
  fogLayer = createGraphics(windowWidth, windowHeight);

  // Generate Tombol Level di HTML secara otomatis
  generateLevelButtons();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  fogLayer = createGraphics(windowWidth, windowHeight);
}

function draw() {
  // Kita hanya perlu menggambar Game Loop jika sedang PLAY atau PAUSE (sebagai background)
  // Menu HTML yang menangani tampilan UI

  if (
    gameState === "PLAY" ||
    gameState === "PAUSE" ||
    gameState === "WIN" ||
    gameState === "LOSE"
  ) {
    updatePhysics(); // Update fisika hanya jika PLAY
    drawGame(); // Gambar visual game
  } else {
    // Jika di Main Menu, gambar background saja
    if (bgImage) image(bgImage, 0, 0, windowWidth, windowHeight);
    else background(10);
  }
}

// --- FUNGSI UPDATE GAME ---
function updatePhysics() {
  if (gameState === "PLAY") {
    Engine.update(engine);
    handleInput();

    // Hitung waktu berjalan (dikurangi total waktu pause)
    let elapsed = (millis() - startTime - totalPausedTime) / 1000;
    let remaining = Math.ceil(gameTime - elapsed);

    // Update HTML Timer
    elHudTime.innerText = remaining;

    // Ubah warna timer jika mau habis
    if (remaining <= 5) elHudTime.classList.add("timer-warning");
    else elHudTime.classList.remove("timer-warning");

    // Cek Kalah
    if (remaining <= 0) gameOver(false);

    // Cek Menang
    checkWinCondition();
  }
}

// --- GAMEPLAY LOGIC ---
function startLevel(levelIdx) {
  currentLevel = levelIdx;
  hintTriggered = false;
  hintEndTime = 0;
  totalPausedTime = 0; // Reset waktu pause

  // Hide semua menu HTML, Show HUD
  hideAllScreens();
  elHud.classList.remove("hidden");
  elHudLevel.innerText = currentLevel;
  elHudHint.classList.add("hidden");

  // Maze Calculation
  let targetSize = map(levelIdx, 1, TOTAL_LEVELS, 80, 25);
  cellSize = targetSize;
  let c = floor(windowWidth / cellSize);
  let r = floor(windowHeight / cellSize);

  currentMap = generateMaze(c, r);
  cols = currentMap[0].length;
  rows = currentMap.length;
  let fixedW = windowWidth / cols;
  let fixedH = windowHeight / rows;
  cellSize = min(fixedW, fixedH);

  gameTime = BASE_TIME + levelIdx * TIME_PER_LEVEL;

  // Reset Physics
  if (engine) {
    World.clear(world);
    Engine.clear(engine);
  }
  engine = Engine.create();
  world = engine.world;
  world.gravity.y = 0;

  walls = [];
  buildWorld(currentMap);

  startTime = millis();
  gameState = "PLAY";
}

function buildWorld(mapData) {
  let mapWidth = cols * cellSize;
  let mapHeight = rows * cellSize;
  let startXOffset = (windowWidth - mapWidth) / 2;
  let startYOffset = (windowHeight - mapHeight) / 2;

  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      let x = j * cellSize + cellSize / 2 + startXOffset;
      let y = i * cellSize + cellSize / 2 + startYOffset;

      if (mapData[i][j] === 1) {
        let wall = Bodies.rectangle(x, y, cellSize, cellSize, {
          isStatic: true,
        });
        World.add(world, wall);
        walls.push(wall);
      }
      if (mapData[i][j] === 9) {
        finishPos.x = x;
        finishPos.y = y;
      }
    }
  }

  let px = 1 * cellSize + cellSize / 2 + startXOffset;
  let py = 1 * cellSize + cellSize / 2 + startYOffset;

  ballBody = Bodies.circle(px, py, cellSize * 0.35, {
    restitution: BALL_RESTITUTION,
    friction: 0,
    frictionAir: BALL_FRICTION_AIR,
    density: 0.05,
  });
  World.add(world, ballBody);
}

function handleInput() {
  let forceMag = ballBody.mass * BALL_SPEED;
  if (keyIsDown(87))
    Body.applyForce(ballBody, ballBody.position, { x: 0, y: -forceMag }); // W
  if (keyIsDown(83))
    Body.applyForce(ballBody, ballBody.position, { x: 0, y: forceMag }); // S
  if (keyIsDown(65))
    Body.applyForce(ballBody, ballBody.position, { x: -forceMag, y: 0 }); // A
  if (keyIsDown(68))
    Body.applyForce(ballBody, ballBody.position, { x: forceMag, y: 0 }); // D

  if (mouseIsPressed && gameState === "PLAY") {
    // Cek agar tidak klik tembus UI (sederhana)
    if (mouseY > 80) {
      let mouseVec = Vector.create(mouseX, mouseY);
      let dir = Vector.sub(mouseVec, ballBody.position);
      let normDir = Vector.normalise(dir);
      let mouseForce = Vector.mult(normDir, forceMag);
      Body.applyForce(ballBody, ballBody.position, mouseForce);
    }
  }
}

function checkWinCondition() {
  let mapWidth = cols * cellSize;
  let mapHeight = rows * cellSize;
  let startXOffset = (windowWidth - mapWidth) / 2;
  let startYOffset = (windowHeight - mapHeight) / 2;
  let col = floor((ballBody.position.x - startXOffset) / cellSize);
  let row = floor((ballBody.position.y - startYOffset) / cellSize);

  if (col >= 0 && col < cols && row >= 0 && row < rows) {
    if (currentMap[row][col] === 9) {
      gameOver(true);
    }
  }
}

// --- VISUALIZATION ---
function drawGame() {
  // Tembok
  fill(COLOR_WALL);
  stroke(0);
  strokeWeight(1);
  for (let wall of walls) {
    rect(wall.position.x, wall.position.y, cellSize + 1, cellSize + 1);
  }

  // Finish
  fill(COLOR_FINISH);
  noStroke();
  rect(finishPos.x, finishPos.y, cellSize, cellSize);

  // Player
  fill(COLOR_PLAYER);
  noStroke();
  ellipse(ballBody.position.x, ballBody.position.y, cellSize * 0.7);

  // Hint & Fog Logic
  let elapsed = (millis() - startTime - totalPausedTime) / 1000;
  let halfTime = gameTime / 2;

  // Trigger Hint Logic
  if (currentLevel > 3 && elapsed > halfTime && !hintTriggered) {
    hintTriggered = true;
    hintEndTime = millis() + 1000;
    elHudHint.classList.remove("hidden"); // Tampilkan teks hint di HUD
  }

  // Matikan teks hint setelah 1 detik
  if (hintTriggered && millis() > hintEndTime) {
    elHudHint.classList.add("hidden");
  }

  let isHintActive = millis() < hintEndTime;

  if (!isHintActive) {
    // Fog Drawing
    let px = ballBody.position.x;
    let py = ballBody.position.y;
    let fogRadius = map(currentLevel, 1, TOTAL_LEVELS, 150, 60);

    fogLayer.clear();
    fogLayer.background(0);
    fogLayer.erase();
    let gradient = fogLayer.drawingContext.createRadialGradient(
      px,
      py,
      0,
      px,
      py,
      fogRadius,
    );
    gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
    gradient.addColorStop(0.6, "rgba(255, 255, 255, 0.5)");
    gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
    fogLayer.drawingContext.fillStyle = gradient;
    fogLayer.rect(0, 0, windowWidth, windowHeight);
    fogLayer.noErase();
    image(fogLayer, 0, 0);
  } else {
    // Efek Flash
    fill(255, 255, 255, 50);
    rect(windowWidth / 2, windowHeight / 2, windowWidth, windowHeight);
  }
}

// --- UI / HTML INTERACTION LOGIC ---

// 1. Generate Tombol Menu
function generateLevelButtons() {
  elLevelGrid.innerHTML = "";
  for (let i = 1; i <= TOTAL_LEVELS; i++) {
    let btn = document.createElement("button");
    btn.className = "btn-level";
    btn.innerText = i;
    btn.onclick = function () {
      startLevel(i);
    };
    elLevelGrid.appendChild(btn);
  }
}

// 2. Pause Logic
function keyPressed() {
  if (keyCode === 27 || keyCode === 80) togglePause(); // ESC / P
}

function togglePause() {
  if (gameState === "PLAY") {
    gameState = "PAUSE";
    pauseStart = millis();
    elPauseScreen.classList.remove("hidden");
  } else if (gameState === "PAUSE") {
    gameState = "PLAY";
    let pausedDuration = millis() - pauseStart;
    totalPausedTime += pausedDuration;

    // Geser hint timer juga kalau sedang aktif
    if (hintEndTime > 0) hintEndTime += pausedDuration;

    elPauseScreen.classList.add("hidden");
  }
}

// 3. Game Over / Win Logic
function gameOver(isWin) {
  if (isWin) {
    gameState = "WIN";
    document.getElementById("end-title").innerText = "LEVEL CLEARED!";
    document.getElementById("end-title").style.color = "#00ffcc";
    document.getElementById("end-message").innerText = "Great Job!";

    let btnRestart = document.getElementById("btn-restart");
    if (currentLevel < TOTAL_LEVELS) {
      btnRestart.innerText = "NEXT LEVEL";
      btnRestart.onclick = function () {
        startLevel(currentLevel + 1);
      };
    } else {
      document.getElementById("end-message").innerText =
        "ALL LEVELS COMPLETED!";
      btnRestart.innerText = "PLAY AGAIN";
      btnRestart.onclick = function () {
        startLevel(1);
      };
    }
  } else {
    gameState = "LOSE";
    document.getElementById("end-title").innerText = "GAME OVER";
    document.getElementById("end-title").style.color = "#ff3333";
    document.getElementById("end-message").innerText = "Time ran out!";

    let btnRestart = document.getElementById("btn-restart");
    btnRestart.innerText = "TRY AGAIN";
    btnRestart.onclick = function () {
      startLevel(currentLevel);
    };
  }
  elEndScreen.classList.remove("hidden");
  elHud.classList.add("hidden");
}

function restartCurrentLevel() {
  startLevel(currentLevel);
}

function backToMenu() {
  gameState = "MENU";
  hideAllScreens();
  elMainMenu.classList.remove("hidden");
}

function hideAllScreens() {
  elMainMenu.classList.add("hidden");
  elPauseScreen.classList.add("hidden");
  elEndScreen.classList.add("hidden");
}

// --- MAZE GENERATOR ---
function generateMaze(w, h) {
  if (w % 2 === 0) w--;
  if (h % 2 === 0) h--;
  let map = Array(h)
    .fill()
    .map(() => Array(w).fill(1));
  function getNeighbors(x, y) {
    let neighbors = [];
    let dirs = [
      [0, -2],
      [2, 0],
      [0, 2],
      [-2, 0],
    ];
    for (let d of dirs) {
      let nx = x + d[0];
      let ny = y + d[1];
      if (nx > 0 && nx < w - 1 && ny > 0 && ny < h - 1 && map[ny][nx] === 1) {
        neighbors.push({ x: nx, y: ny, dx: d[0] / 2, dy: d[1] / 2 });
      }
    }
    return neighbors;
  }
  let stack = [{ x: 1, y: 1 }];
  map[1][1] = 0;
  while (stack.length > 0) {
    let current = stack[stack.length - 1];
    let neighbors = getNeighbors(current.x, current.y);
    if (neighbors.length > 0) {
      let next = neighbors[floor(random(neighbors.length))];
      map[current.y + next.dy][current.x + next.dx] = 0;
      map[next.y][next.x] = 0;
      stack.push({ x: next.x, y: next.y });
    } else {
      stack.pop();
    }
  }
  let possibleSpots = [];
  for (let y = 1; y < h; y++) {
    for (let x = 1; x < w; x++) {
      if (map[y][x] === 0) {
        let d = Math.sqrt(Math.pow(x - 1, 2) + Math.pow(y - 1, 2));
        let minDistance = Math.sqrt(w * w + h * h) * 0.4;
        if (d > minDistance) possibleSpots.push({ x: x, y: y });
      }
    }
  }
  if (possibleSpots.length > 0) {
    let chosen = random(possibleSpots);
    map[chosen.y][chosen.x] = 9;
  } else {
    map[h - 2][w - 2] = 9;
  }
  return map;
}

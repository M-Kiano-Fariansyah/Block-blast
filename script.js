/* =====================================================
   BLOCK BLAST — script.js
   Full game logic: grid, drag-drop, scoring, audio,
   combo, particles, hint, undo, dark/light theme.
   ===================================================== */

'use strict';

// ==================== CONSTANTS ====================
const GRID_ROWS = 10;
const GRID_COLS = 10;
const PIECE_SLOT_COUNT = 3;
const SCORE_PER_CELL = 5;
const SCORE_PER_LINE = 100;
const COMBO_MULTIPLIERS = [1, 1.5, 2, 2.5, 3, 4];

const BLOCK_COLORS = [0, 1, 2, 3, 4, 5, 6, 7];

// All piece shapes as [row, col] offsets (relative to top-left)
const PIECE_SHAPES = [
    // 1x1
    { cells: [[0, 0]], weight: 2 },
    // 1x2
    { cells: [[0, 0], [0, 1]], weight: 4 },
    // 2x1
    { cells: [[0, 0], [1, 0]], weight: 4 },
    // 1x3
    { cells: [[0, 0], [0, 1], [0, 2]], weight: 5 },
    // 3x1
    { cells: [[0, 0], [1, 0], [2, 0]], weight: 5 },
    // 1x4
    { cells: [[0, 0], [0, 1], [0, 2], [0, 3]], weight: 3 },
    // 4x1
    { cells: [[0, 0], [1, 0], [2, 0], [3, 0]], weight: 3 },
    // 1x5
    { cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], weight: 1 },
    // 5x1
    { cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], weight: 1 },
    // 2x2 square
    { cells: [[0, 0], [0, 1], [1, 0], [1, 1]], weight: 6 },
    // 3x3 square
    { cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]], weight: 2 },
    // L shape
    { cells: [[0, 0], [1, 0], [2, 0], [2, 1]], weight: 5 },
    // J shape
    { cells: [[0, 1], [1, 1], [2, 0], [2, 1]], weight: 5 },
    // L mirrored
    { cells: [[0, 0], [0, 1], [1, 0], [2, 0]], weight: 5 },
    // S shape
    { cells: [[0, 1], [0, 2], [1, 0], [1, 1]], weight: 4 },
    // Z shape
    { cells: [[0, 0], [0, 1], [1, 1], [1, 2]], weight: 4 },
    // T shape
    { cells: [[0, 0], [0, 1], [0, 2], [1, 1]], weight: 5 },
    // T upside
    { cells: [[0, 1], [1, 0], [1, 1], [1, 2]], weight: 5 },
    // 2x3
    { cells: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]], weight: 3 },
    // corner
    { cells: [[0, 0], [1, 0], [1, 1]], weight: 5 },
    { cells: [[0, 0], [0, 1], [1, 0]], weight: 5 },
    { cells: [[0, 1], [1, 0], [1, 1]], weight: 5 },
    { cells: [[0, 0], [0, 1], [1, 1]], weight: 5 },
];

// ==================== STATE ====================
let grid = [];           // 10x10 array: null or color index
let pieces = [];         // array of {shape, color} | null
let score = 0;
let highScore = 0;
let combo = 0;
let undoUsed = false;
let hintActive = false;
let soundEnabled = true;
let gameActive = false;

// Undo state
let undoState = null;

// Drag state
let dragPiece = null;    // { slotIndex, shape, color }
let dragGhost = null;
let lastHighlightCells = [];
let dragOriginX = 0;
let dragOriginY = 0;

// AudioContext
let audioCtx = null;

// ==================== DOM REFS ====================
const gameGrid = document.getElementById('gameGrid');
const pieceTray = document.getElementById('pieceTray');
const scoreDisplay = document.getElementById('scoreDisplay');
const highScoreDisplay = document.getElementById('highScoreDisplay');
const comboIndicator = document.getElementById('comboIndicator');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const finalScore = document.getElementById('finalScore');
const finalHighScore = document.getElementById('finalHighScore');
const restartBtn = document.getElementById('restartBtn');
const themeToggle = document.getElementById('themeToggle');
const soundToggle = document.getElementById('soundToggle');
const hintBtn = document.getElementById('hintBtn');
const undoBtn = document.getElementById('undoBtn');
const particleContainer = document.getElementById('particleContainer');

// ==================== INIT ====================
function initGame() {
    grid = Array.from({ length: GRID_ROWS }, () => Array(GRID_COLS).fill(null));
    score = 0;
    combo = 0;
    undoUsed = false;
    undoState = null;
    hintActive = false;
    dragPiece = null;
    gameActive = true;
    pieces = [null, null, null];

    highScore = parseInt(localStorage.getItem('blockBlastHigh') || '0');

    updateScoreDisplay();
    updateHighScoreDisplay();
    buildGrid();
    generateNewPieces();
    updateUndoBtn();
    hideGameOver();
    comboIndicator.textContent = '';
}

// ==================== GRID BUILD ====================
function buildGrid() {
    gameGrid.innerHTML = '';
    for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
            const cell = document.createElement('div');
            cell.className = 'grid-cell';
            cell.dataset.row = r;
            cell.dataset.col = c;
            gameGrid.appendChild(cell);
        }
    }
    syncGridDisplay();
    attachGridDragEvents();
}

function getCellEl(r, c) {
    return gameGrid.querySelector(`[data-row="${r}"][data-col="${c}"]`);
}

function syncGridDisplay() {
    for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
            const cell = getCellEl(r, c);
            if (!cell) continue;
            const color = grid[r][c];
            if (color !== null) {
                cell.classList.add('filled');
                cell.dataset.color = color;
            } else {
                cell.classList.remove('filled');
                delete cell.dataset.color;
            }
        }
    }
}

// ==================== PIECE GENERATION ====================
function weightedRandom(shapes) {
    const totalWeight = shapes.reduce((s, p) => s + p.weight, 0);
    let rand = Math.random() * totalWeight;
    for (const shape of shapes) {
        rand -= shape.weight;
        if (rand <= 0) return shape;
    }
    return shapes[shapes.length - 1];
}

function generateNewPieces() {
    for (let i = 0; i < PIECE_SLOT_COUNT; i++) {
        if (pieces[i] === null) {
            const shape = weightedRandom(PIECE_SHAPES);
            const color = BLOCK_COLORS[Math.floor(Math.random() * BLOCK_COLORS.length)];
            pieces[i] = { shape: shape.cells, color };
        }
    }
    renderPieceTray();
}

// If all 3 slots are placed, trigger new batch
function checkRefillPieces() {
    if (pieces.every(p => p === null)) {
        generateNewPieces();
    }
}

// ==================== RENDER PIECE TRAY ====================
function renderPieceTray() {
    for (let i = 0; i < PIECE_SLOT_COUNT; i++) {
        const slot = document.getElementById(`slot${i}`);
        slot.innerHTML = '';
        slot.className = 'piece-slot';

        const piece = pieces[i];
        if (!piece) continue;

        slot.classList.add('has-piece');

        const preview = buildPiecePreview(piece.shape, piece.color, false);
        preview.dataset.slotIndex = i;
        preview.addEventListener('mousedown', onPieceMouseDown);
        preview.addEventListener('touchstart', onPieceTouchStart, { passive: false });
        slot.appendChild(preview);
    }
}

function buildPiecePreview(shape, color, isGhost) {
    // Normalize shape to 0-based
    const minR = Math.min(...shape.map(([r]) => r));
    const minC = Math.min(...shape.map(([, c]) => c));
    const maxR = Math.max(...shape.map(([r]) => r));
    const maxC = Math.max(...shape.map(([, c]) => c));
    const rows = maxR - minR + 1;
    const cols = maxC - minC + 1;

    const el = document.createElement('div');
    el.className = isGhost ? 'drag-ghost' : 'piece-preview';
    el.style.gridTemplateColumns = `repeat(${cols}, auto)`;
    el.style.gridTemplateRows = `repeat(${rows}, auto)`;

    // Build grid of cells
    const cellMap = new Set(shape.map(([r, c]) => `${r - minR},${c - minC}`));
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const cell = document.createElement('div');
            cell.className = 'piece-cell';
            if (cellMap.has(`${r},${c}`)) {
                cell.dataset.color = color;
                cell.style.background = getCssColor(color);
            } else {
                cell.style.background = 'transparent';
                cell.style.border = 'none';
            }
            el.appendChild(cell);
        }
    }
    return el;
}

function getCssColor(colorIndex) {
    const colors = [
        '#7c6aff', '#ff6ab8', '#3ddc84', '#ffb03a',
        '#3ab8ff', '#ff6a3a', '#b03aff', '#3affd4'
    ];
    return colors[colorIndex % colors.length];
}

// ==================== DRAG & DROP (MOUSE) ====================
function onPieceMouseDown(e) {
    if (!gameActive) return;
    e.preventDefault();
    const slotIndex = parseInt(e.currentTarget.dataset.slotIndex);
    startDrag(slotIndex, e.clientX, e.clientY);

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
}

function onMouseMove(e) {
    moveDrag(e.clientX, e.clientY);
}

function onMouseUp(e) {
    endDrag(e.clientX, e.clientY);
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
}

// ==================== DRAG & DROP (TOUCH) ====================
function onPieceTouchStart(e) {
    if (!gameActive) return;
    e.preventDefault();
    const touch = e.touches[0];
    const slotIndex = parseInt(e.currentTarget.dataset.slotIndex);
    startDrag(slotIndex, touch.clientX, touch.clientY);

    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', onTouchEnd);
}

function onTouchMove(e) {
    e.preventDefault();
    const touch = e.touches[0];
    moveDrag(touch.clientX, touch.clientY);
}

function onTouchEnd(e) {
    const touch = e.changedTouches[0];
    endDrag(touch.clientX, touch.clientY);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('touchend', onTouchEnd);
}

// ==================== DRAG CORE ====================
function startDrag(slotIndex, clientX, clientY) {
    if (pieces[slotIndex] === null) return;
    clearHint();

    dragPiece = { slotIndex, ...pieces[slotIndex] };
    dragOriginX = clientX;
    dragOriginY = clientY;

    // Create ghost
    dragGhost = buildPiecePreview(dragPiece.shape, dragPiece.color, true);
    document.body.appendChild(dragGhost);
    moveDragGhost(clientX, clientY);

    // Dim source slot
    document.getElementById(`slot${slotIndex}`).classList.add('dragging-from');
}

function moveDrag(clientX, clientY) {
    if (!dragPiece) return;
    moveDragGhost(clientX, clientY);
    highlightDropTarget(clientX, clientY);
}

function moveDragGhost(x, y) {
    // Offset upward so finger doesn't cover the piece on mobile
    const offsetY = isMobile() ? -55 : 0;
    dragGhost.style.left = x + 'px';
    dragGhost.style.top = (y + offsetY) + 'px';
}

function isMobile() {
    return 'ontouchstart' in window;
}

function endDrag(clientX, clientY) {
    if (!dragPiece) return;

    // Remove ghost
    if (dragGhost) { dragGhost.remove(); dragGhost = null; }
    clearHighlight();

    // Restore slot opacity
    document.getElementById(`slot${dragPiece.slotIndex}`).classList.remove('dragging-from');

    // Detect drop target
    const offsetY = isMobile() ? -55 : 0;
    const dropX = clientX;
    const dropY = clientY + offsetY;

    const gridCell = getGridCellFromPoint(dropX, dropY);

    if (gridCell) {
        const { row, col } = gridCell;
        tryPlacePiece(dragPiece.slotIndex, row, col);
    }

    dragPiece = null;
}

// ==================== GRID CELL HIT TEST ====================
function getGridCellFromPoint(x, y) {
    // Get the anchor cell under the top-left of the piece
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    const cell = el.closest('.grid-cell');
    if (!cell) return null;
    return { row: parseInt(cell.dataset.row), col: parseInt(cell.dataset.col) };
}

function highlightDropTarget(clientX, clientY) {
    clearHighlight();
    if (!dragPiece) return;

    const offsetY = isMobile() ? -55 : 0;
    const el = document.elementFromPoint(clientX, clientY + offsetY);
    if (!el) return;
    const cell = el.closest('.grid-cell');
    if (!cell) return;

    const anchorRow = parseInt(cell.dataset.row);
    const anchorCol = parseInt(cell.dataset.col);
    const valid = canPlace(dragPiece.shape, anchorRow, anchorCol);

    dragPiece.shape.forEach(([dr, dc]) => {
        const r = anchorRow + dr;
        const c = anchorCol + dc;
        const gridCell = getCellEl(r, c);
        if (gridCell) {
            gridCell.classList.add(valid ? 'highlight-valid' : 'highlight-invalid');
            lastHighlightCells.push(gridCell);
        }
    });
}

function clearHighlight() {
    lastHighlightCells.forEach(el => {
        el.classList.remove('highlight-valid', 'highlight-invalid');
    });
    lastHighlightCells = [];
}

// ==================== GRID DRAG EVENTS ====================
function attachGridDragEvents() {
    gameGrid.addEventListener('dragover', e => e.preventDefault());
}

// ==================== PLACE PIECE ====================
function canPlace(shape, anchorRow, anchorCol) {
    return shape.every(([dr, dc]) => {
        const r = anchorRow + dr;
        const c = anchorCol + dc;
        return r >= 0 && r < GRID_ROWS && c >= 0 && c < GRID_COLS && grid[r][c] === null;
    });
}

function tryPlacePiece(slotIndex, anchorRow, anchorCol) {
    const piece = pieces[slotIndex];
    if (!piece) return false;

    // Snap to best anchor: try minor adjustments if exact is invalid
    let finalRow = anchorRow;
    let finalCol = anchorCol;

    if (!canPlace(piece.shape, anchorRow, anchorCol)) {
        // Try small offsets to be forgiving
        const offsets = [[0, 0], [-1, 0], [0, -1], [-1, -1], [1, 0], [0, 1], [1, 1], [-1, 1], [1, -1]];
        let found = false;
        for (const [dr, dc] of offsets) {
            if (canPlace(piece.shape, anchorRow + dr, anchorCol + dc)) {
                finalRow = anchorRow + dr;
                finalCol = anchorCol + dc;
                found = true;
                break;
            }
        }
        if (!found) {
            playSound('invalid');
            return false;
        }
    }

    // Save undo state before placing
    if (!undoUsed) {
        undoState = {
            grid: grid.map(row => [...row]),
            pieces: pieces.map(p => p ? { ...p, shape: [...p.shape] } : null),
            score,
            combo,
            slotIndex,
        };
    }

    // Place piece
    piece.shape.forEach(([dr, dc]) => {
        grid[finalRow + dr][finalCol + dc] = piece.color;
    });

    // Score for cells placed
    const cellsPlaced = piece.shape.length;
    addScore(cellsPlaced * SCORE_PER_CELL, finalRow, finalCol);

    pieces[slotIndex] = null;
    syncGridDisplay();
    playSound('place');

    // Check line clears
    clearLines(finalRow, finalCol, piece.shape);

    renderPieceTray();
    checkRefillPieces();
    updateUndoBtn();

    // Check game over
    setTimeout(() => {
        if (!canAnyPieceBePlaced()) {
            triggerGameOver();
        }
    }, 500);

    return true;
}

// ==================== LINE CLEAR ====================
function clearLines(anchorRow, anchorCol, shape) {
    const affectedRows = [...new Set(shape.map(([dr]) => anchorRow + dr))];
    const affectedCols = [...new Set(shape.map(([, dc]) => anchorCol + dc))];

    // Always check all rows and cols after each placement
    const fullRows = [];
    const fullCols = [];

    for (let r = 0; r < GRID_ROWS; r++) {
        if (grid[r].every(v => v !== null)) fullRows.push(r);
    }
    for (let c = 0; c < GRID_COLS; c++) {
        if (grid.every(row => row[c] !== null)) fullCols.push(c);
    }

    const totalLines = fullRows.length + fullCols.length;
    if (totalLines === 0) {
        combo = 0;
        return;
    }

    combo++;
    const multiplier = COMBO_MULTIPLIERS[Math.min(combo - 1, COMBO_MULTIPLIERS.length - 1)];
    const lineScore = Math.round(totalLines * SCORE_PER_LINE * multiplier);

    // Animate cells before clearing
    const cellsToAnimate = new Set();

    fullRows.forEach(r => {
        for (let c = 0; c < GRID_COLS; c++) cellsToAnimate.add(`${r},${c}`);
    });
    fullCols.forEach(c => {
        for (let r = 0; r < GRID_ROWS; r++) cellsToAnimate.add(`${r},${c}`);
    });

    // Get positions for particles before clearing
    const particlePositions = [];
    cellsToAnimate.forEach(key => {
        const [r, c] = key.split(',').map(Number);
        const el = getCellEl(r, c);
        if (el) {
            const rect = el.getBoundingClientRect();
            particlePositions.push({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
        }
    });

    // Animate clearing
    cellsToAnimate.forEach(key => {
        const [r, c] = key.split(',').map(Number);
        const el = getCellEl(r, c);
        if (el) el.classList.add('clearing');
    });

    setTimeout(() => {
        // Actually clear from data
        fullRows.forEach(r => { for (let c = 0; c < GRID_COLS; c++) grid[r][c] = null; });
        fullCols.forEach(c => { for (let r = 0; r < GRID_ROWS; r++) grid[r][c] = null; });

        cellsToAnimate.forEach(key => {
            const [r, c] = key.split(',').map(Number);
            const el = getCellEl(r, c);
            if (el) {
                el.classList.remove('clearing', 'filled');
                delete el.dataset.color;
            }
        });

        syncGridDisplay();
        addScore(lineScore, null, null);
        showComboIndicator(combo, totalLines, multiplier);
        playSound('clear');

        // Particles for big combos
        if (combo >= 2 || totalLines >= 2) {
            particlePositions.forEach(pos => spawnParticles(pos.x, pos.y, Math.min(totalLines * 3, 12)));
        }
    }, 350);
}

// ==================== SCORE ====================
function addScore(amount, anchorRow, anchorCol) {
    score += amount;
    if (score > highScore) {
        highScore = score;
        localStorage.setItem('blockBlastHigh', highScore);
    }
    updateScoreDisplay();
    updateHighScoreDisplay();

    // Floating score popup
    if (anchorRow !== null && amount > 0) {
        showScorePopup(amount, anchorRow, anchorCol);
    }
}

function updateScoreDisplay() {
    scoreDisplay.textContent = score.toLocaleString();
    scoreDisplay.classList.remove('bump');
    void scoreDisplay.offsetWidth;
    scoreDisplay.classList.add('bump');
}

function updateHighScoreDisplay() {
    highScoreDisplay.textContent = highScore.toLocaleString();
}

function showScorePopup(amount, row, col) {
    const cell = getCellEl(Math.min(row, GRID_ROWS - 1), Math.min(col, GRID_COLS - 1));
    if (!cell) return;
    const rect = cell.getBoundingClientRect();

    const popup = document.createElement('div');
    popup.className = 'score-popup';
    popup.textContent = `+${amount}`;
    popup.style.left = rect.left + 'px';
    popup.style.top = rect.top + 'px';
    document.body.appendChild(popup);
    setTimeout(() => popup.remove(), 1200);
}

function showComboIndicator(combo, lines, mult) {
    comboIndicator.classList.remove('pop');
    void comboIndicator.offsetWidth;
    if (combo >= 2) {
        comboIndicator.textContent = `${combo}× COMBO! ×${mult}`;
    } else if (lines >= 2) {
        comboIndicator.textContent = `${lines} LINES! ×${mult}`;
    } else {
        comboIndicator.textContent = `LINE CLEAR!`;
    }
    comboIndicator.classList.add('pop');
}

// ==================== PARTICLES ====================
function spawnParticles(x, y, count) {
    const colors = ['#7c6aff', '#ff6ab8', '#3ddc84', '#ffb03a', '#3ab8ff', '#ff6a3a', '#b03aff', '#3affd4'];
    for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        p.className = 'particle';
        const angle = (Math.random() * 360) * (Math.PI / 180);
        const dist = 40 + Math.random() * 80;
        p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
        p.style.setProperty('--dy', `${Math.sin(angle) * dist - 30}px`);
        p.style.setProperty('--dur', `${0.5 + Math.random() * 0.5}s`);
        p.style.setProperty('--size', `${4 + Math.random() * 8}px`);
        p.style.setProperty('--color', colors[Math.floor(Math.random() * colors.length)]);
        p.style.left = x + 'px';
        p.style.top = y + 'px';
        particleContainer.appendChild(p);
        setTimeout(() => p.remove(), 1100);
    }
}

// ==================== GAME OVER ====================
function canAnyPieceBePlaced() {
    return pieces.some(piece => {
        if (!piece) return false;
        for (let r = 0; r < GRID_ROWS; r++) {
            for (let c = 0; c < GRID_COLS; c++) {
                if (canPlace(piece.shape, r, c)) return true;
            }
        }
        return false;
    });
}

function triggerGameOver() {
    gameActive = false;
    finalScore.textContent = score.toLocaleString();
    finalHighScore.textContent = highScore.toLocaleString();
    playSound('gameover');
    setTimeout(() => showGameOver(), 200);
}

function showGameOver() {
    gameOverOverlay.classList.add('visible');
}

function hideGameOver() {
    gameOverOverlay.classList.remove('visible');
}

// ==================== UNDO ====================
function undo() {
    if (undoUsed || !undoState) return;
    undoUsed = true;

    grid = undoState.grid;
    pieces = undoState.pieces;
    score = undoState.score;
    combo = undoState.combo;
    undoState = null;

    syncGridDisplay();
    updateScoreDisplay();
    renderPieceTray();
    updateUndoBtn();
    comboIndicator.textContent = '';
}

function updateUndoBtn() {
    undoBtn.disabled = undoUsed || !undoState;
}

// ==================== HINT ====================
function showHint() {
    clearHint();
    hintActive = true;

    // Find first valid placement for the first available piece
    for (let i = 0; i < PIECE_SLOT_COUNT; i++) {
        const piece = pieces[i];
        if (!piece) continue;

        for (let r = 0; r < GRID_ROWS; r++) {
            for (let c = 0; c < GRID_COLS; c++) {
                if (canPlace(piece.shape, r, c)) {
                    piece.shape.forEach(([dr, dc]) => {
                        const cell = getCellEl(r + dr, c + dc);
                        if (cell) cell.classList.add('hint-highlight');
                    });
                    // Auto-clear hint after 2s
                    setTimeout(clearHint, 2000);
                    return;
                }
            }
        }
    }
}

function clearHint() {
    document.querySelectorAll('.hint-highlight').forEach(el => el.classList.remove('hint-highlight'));
    hintActive = false;
}

// ==================== AUDIO ====================
function getAudioCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    return audioCtx;
}

function playSound(type) {
    if (!soundEnabled) return;
    try {
        const ctx = getAudioCtx();

        const configs = {
            place: [
                { type: 'sine', freq: 440, gain: 0.3, dur: 0.08, decay: 0.08 },
                { type: 'sine', freq: 660, gain: 0.15, dur: 0.06, decay: 0.06 },
            ],
            clear: [
                { type: 'sine', freq: 523, gain: 0.4, dur: 0.12, decay: 0.1 },
                { type: 'sine', freq: 659, gain: 0.4, dur: 0.12, decay: 0.1, delay: 0.08 },
                { type: 'sine', freq: 784, gain: 0.4, dur: 0.15, decay: 0.12, delay: 0.16 },
            ],
            invalid: [
                { type: 'sawtooth', freq: 180, gain: 0.2, dur: 0.15, decay: 0.15 },
            ],
            gameover: [
                { type: 'sine', freq: 350, gain: 0.4, dur: 0.3, decay: 0.3 },
                { type: 'sine', freq: 280, gain: 0.4, dur: 0.3, decay: 0.3, delay: 0.2 },
                { type: 'sine', freq: 210, gain: 0.4, dur: 0.5, decay: 0.5, delay: 0.4 },
            ],
        };

        const notes = configs[type] || [];
        notes.forEach(({ type: wtype, freq, gain, dur, decay, delay = 0 }) => {
            const osc = ctx.createOscillator();
            const gainNode = ctx.createGain();
            osc.connect(gainNode);
            gainNode.connect(ctx.destination);

            osc.type = wtype;
            osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
            gainNode.gain.setValueAtTime(gain, ctx.currentTime + delay);
            gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + decay);

            osc.start(ctx.currentTime + delay);
            osc.stop(ctx.currentTime + delay + dur + 0.01);
        });
    } catch (e) {
        // Audio unavailable
    }
}

// ==================== THEME TOGGLE ====================
function toggleTheme() {
    const html = document.documentElement;
    const current = html.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    localStorage.setItem('blockBlastTheme', next);
    updateThemeIcon(next);
}

function updateThemeIcon(theme) {
    const icon = document.getElementById('themeIcon');
    if (theme === 'light') {
        icon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
    } else {
        icon.innerHTML = '<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>';
    }
}

// ==================== SOUND TOGGLE ====================
function toggleSound() {
    soundEnabled = !soundEnabled;
    const icon = document.getElementById('soundIcon');
    if (soundEnabled) {
        icon.innerHTML = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>';
    } else {
        icon.innerHTML = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>';
    }
}

// ==================== EVENT LISTENERS ====================
restartBtn.addEventListener('click', () => { initGame(); });
themeToggle.addEventListener('click', toggleTheme);
soundToggle.addEventListener('click', toggleSound);
hintBtn.addEventListener('click', showHint);
undoBtn.addEventListener('click', undo);

// Prevent page scroll when touching game area
document.addEventListener('touchmove', e => {
    if (dragPiece) e.preventDefault();
}, { passive: false });

// ==================== STARTUP ====================
(function startup() {
    // Restore theme
    const savedTheme = localStorage.getItem('blockBlastTheme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    updateThemeIcon(savedTheme);

    initGame();
})();
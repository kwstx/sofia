/**
 * AGAR — Residency for Slow Ideas
 * Exact initial frame + interactive bio-cellular colony simulation
 */

document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('colonyCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('agarStage');

  // Telemetry & UI Elements
  const stageIndexEl = document.getElementById('stageIndex');
  const stageNameEl = document.getElementById('stageName');
  const metricTimeEl = document.getElementById('metricTime');
  const metricCellsEl = document.getElementById('metricCells');
  const metricColoniesEl = document.getElementById('metricColonies');
  const cellTagEl = document.getElementById('cellTag');
  const cellCountTagEl = document.getElementById('cellCountTag');
  const stageDotBtns = Array.from(document.querySelectorAll('.stage-sq'));

  // Controls & Modals
  const btnAuto = document.getElementById('btnAuto');
  const btnApply = document.getElementById('btnApply');
  const btnHome = document.getElementById('btnHome');
  const brandHome = document.getElementById('brandHome');
  const btnCode = document.getElementById('btnCode');

  const applyModal = document.getElementById('applyModal');
  const closeApplyModal = document.getElementById('closeApplyModal');
  const applyForm = document.getElementById('applyForm');

  const codeModal = document.getElementById('codeModal');
  const closeCodeModal = document.getElementById('closeCodeModal');
  const btnCopyCode = document.getElementById('btnCopyCode');
  const toastEl = document.getElementById('agarToast');

  const STAGES = [
    { code: '01', name: 'INOCULATE', targetCells: 1 },
    { code: '02', name: 'DIVIDE', targetCells: 14 },
    { code: '03', name: 'CLUSTER', targetCells: 48 },
    { code: '04', name: 'BRANCH', targetCells: 130 },
    { code: '05', name: 'BLOOM', targetCells: 320 }
  ];

  // Grid-based organic cellular state
  let dpr = window.devicePixelRatio || 1;
  let width = 0;
  let height = 0;
  let cellSize = 25;

  let tick = 0;
  let autoRunning = false;
  let autoInterval = null;
  let currentStageIdx = 0;

  // Each colony: { id, originGx, originGy, cells: Map<"gx,gy", {gx, gy, age}> }
  let colonies = [];
  let occupied = new Set();

  function pad(num, len) {
    return String(num).padStart(len, '0');
  }

  function getAnchorPixel() {
    // Matches exact reference position: x ≈ 68.5% of viewport width, y ≈ 44.5% of stage height
    return {
      x: Math.round(width * 0.685),
      y: Math.round(height * 0.445)
    };
  }

  function resizeCanvas() {
    const rect = stageEl.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    dpr = window.devicePixelRatio || 1;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Scale cell size proportionally to match 26x25px at 1024px wide
    cellSize = Math.max(18, Math.min(32, Math.round(width * 0.025)));

    positionCellTag();
    render();
  }

  function positionCellTag() {
    if (!cellTagEl) return;
    const anchor = getAnchorPixel();
    cellTagEl.style.left = `${anchor.x + Math.round(cellSize * 0.78)}px`;
    cellTagEl.style.top = `${anchor.y}px`;
  }

  function resetSimulation() {
    stopAuto();
    tick = 0;
    currentStageIdx = 0;
    colonies = [];
    occupied.clear();

    // Seed initial Colony C01 at grid (0, 0) relative to anchor
    const c1 = {
      id: 1,
      originX: 0,
      originY: 0,
      cells: new Map()
    };
    c1.cells.set('0,0', { gx: 0, gy: 0, age: 0 });
    occupied.add('0,0');
    colonies.push(c1);

    updateTelemetry();
    render();
  }

  function getTotalCells() {
    let total = 0;
    for (const col of colonies) total += col.cells.size;
    return total;
  }

  function computeStageFromCells(total) {
    if (total <= 1) return 0;
    if (total < 24) return 1;
    if (total < 75) return 2;
    if (total < 190) return 3;
    return 4;
  }

  function updateTelemetry() {
    const totalCells = getTotalCells();
    currentStageIdx = computeStageFromCells(totalCells);
    const st = STAGES[currentStageIdx];

    stageIndexEl.textContent = st.code;
    stageNameEl.textContent = st.name;
    metricTimeEl.textContent = `T+${pad(tick, 5)}`;
    metricCellsEl.textContent = pad(totalCells, 4);
    metricColoniesEl.textContent = pad(colonies.length, 2);

    if (colonies[0]) {
      cellCountTagEl.textContent = String(colonies[0].cells.size);
    }

    stageDotBtns.forEach((btn, idx) => {
      btn.classList.toggle('is-active', idx === currentStageIdx);
    });
  }

  const DIRS = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [-1, -1], [1, -1], [-1, 1]
  ];

  function growStep(steps = 1) {
    for (let s = 0; s < steps; s++) {
      tick += 1;
      for (const col of colonies) {
        const frontier = [];
        for (const cell of col.cells.values()) {
          cell.age += 1;
          for (const [dx, dy] of DIRS) {
            const nx = cell.gx + dx;
            const ny = cell.gy + dy;
            const key = `${nx},${ny}`;
            if (!occupied.has(key)) {
              frontier.push({ gx: nx, gy: ny, key });
            }
          }
        }
        if (frontier.length > 0 && getTotalCells() < 600) {
          // Organic growth: pick 1-3 frontier positions
          const picks = Math.min(frontier.length, Math.max(1, Math.floor(col.cells.size * 0.12) + 1));
          for (let p = 0; p < picks; p++) {
            const chosen = frontier[Math.floor(Math.random() * frontier.length)];
            if (!occupied.has(chosen.key)) {
              occupied.add(chosen.key);
              col.cells.set(chosen.key, { gx: chosen.gx, gy: chosen.gy, age: 0 });
            }
          }
        }
      }
    }
    updateTelemetry();
    render();
  }

  function shrinkToTarget(targetCells) {
    while (getTotalCells() > Math.max(1, targetCells)) {
      const col = colonies[colonies.length - 1];
      if (!col) break;
      const keys = Array.from(col.cells.keys());
      if (keys.length <= 1 && colonies.length === 1) break;
      const lastKey = keys[keys.length - 1];
      col.cells.delete(lastKey);
      occupied.delete(lastKey);
      if (col.cells.size === 0 && colonies.length > 1) {
        colonies.pop();
      }
      tick = Math.max(0, tick - 1);
    }
    if (getTotalCells() === 1) tick = 0;
    updateTelemetry();
    render();
  }

  function jumpToStage(stageIdx) {
    const target = STAGES[stageIdx].targetCells;
    const current = getTotalCells();
    if (target === 1) {
      resetSimulation();
      return;
    }
    if (target > current) {
      let guard = 0;
      while (getTotalCells() < target && guard < 180) {
        growStep(1);
        guard++;
      }
    } else if (target < current) {
      shrinkToTarget(target);
    }
  }

  function drawOrganicCell(cx, cy, size, isSingleRoot) {
    const half = size / 2;
    const x = cx - half;
    const y = cy - half;

    ctx.fillStyle = '#00FD2D';

    if (isSingleRoot) {
      // Exact organic-square silhouette matching the single bright green cell in reference
      const r = Math.max(2, size * 0.08);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + size - r, y);
      ctx.quadraticCurveTo(x + size, y, x + size, y + r);
      ctx.lineTo(x + size, y + size - r);
      ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);
      ctx.lineTo(x + r, y + size);
      ctx.quadraticCurveTo(x, y + size, x, y + size - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
      ctx.fill();
    } else {
      const gap = 1.5;
      const s = size - gap;
      ctx.fillRect(x + gap / 2, y + gap / 2, s, s);
    }
  }

  function render() {
    ctx.clearRect(0, 0, width, height);
    const anchor = getAnchorPixel();
    const isInitialSingle = getTotalCells() === 1 && colonies.length === 1;

    for (const col of colonies) {
      for (const cell of col.cells.values()) {
        const px = anchor.x + cell.gx * cellSize;
        const py = anchor.y + cell.gy * cellSize;
        drawOrganicCell(px, py, cellSize, isInitialSingle);
      }
    }
  }

  // --- Auto Growth Toggle ---
  function startAuto() {
    if (autoRunning) return;
    autoRunning = true;
    btnAuto.classList.add('is-running');
    btnAuto.setAttribute('aria-pressed', 'true');
    autoInterval = setInterval(() => {
      if (getTotalCells() >= 340) {
        stopAuto();
        return;
      }
      growStep(1);
    }, 240);
  }

  function stopAuto() {
    autoRunning = false;
    btnAuto.classList.remove('is-running');
    btnAuto.setAttribute('aria-pressed', 'false');
    if (autoInterval) {
      clearInterval(autoInterval);
      autoInterval = null;
    }
  }

  btnAuto.addEventListener('click', () => {
    if (autoRunning) {
      stopAuto();
    } else {
      startAuto();
    }
  });

  // --- Scroll to Grow / Shrink ---
  let wheelCooldown = false;
  window.addEventListener('wheel', (e) => {
    if (applyModal.classList.contains('is-open') || codeModal.classList.contains('is-open')) return;
    if (wheelCooldown) return;
    wheelCooldown = true;
    setTimeout(() => { wheelCooldown = false; }, 75);

    if (e.deltaY > 0) {
      growStep(1);
    } else if (e.deltaY < 0 && getTotalCells() > 1) {
      shrinkToTarget(Math.max(1, getTotalCells() - 4));
    }
  }, { passive: true });

  // --- Click Canvas to Seed a New Colony ---
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const anchor = getAnchorPixel();

    const gx = Math.round((clickX - anchor.x) / cellSize);
    const gy = Math.round((clickY - anchor.y) / cellSize);
    const key = `${gx},${gy}`;

    if (occupied.has(key)) {
      growStep(1);
      return;
    }

    const newCol = {
      id: colonies.length + 1,
      originX: gx,
      originY: gy,
      cells: new Map()
    };
    newCol.cells.set(key, { gx, gy, age: 0 });
    occupied.add(key);
    colonies.push(newCol);
    tick += 1;
    updateTelemetry();
    render();
  });

  // --- Right Step Indicator Clicks ---
  stageDotBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.getAttribute('data-stage'), 10);
      jumpToStage(idx);
    });
  });

  // --- Home / Reset ---
  function handleReset(e) {
    if (e) e.preventDefault();
    resetSimulation();
  }

  btnHome.addEventListener('click', handleReset);
  brandHome.addEventListener('click', handleReset);

  // --- Modals ---
  function openModal(el) {
    el.classList.add('is-open');
    el.setAttribute('aria-hidden', 'false');
  }

  function closeModal(el) {
    el.classList.remove('is-open');
    el.setAttribute('aria-hidden', 'true');
  }

  btnApply.addEventListener('click', () => openModal(applyModal));
  closeApplyModal.addEventListener('click', () => closeModal(applyModal));
  applyModal.addEventListener('click', (e) => {
    if (e.target === applyModal) closeModal(applyModal);
  });

  btnCode.addEventListener('click', () => openModal(codeModal));
  closeCodeModal.addEventListener('click', () => closeModal(codeModal));
  codeModal.addEventListener('click', (e) => {
    if (e.target === codeModal) closeModal(codeModal);
  });

  applyForm.addEventListener('submit', (e) => {
    e.preventDefault();
    closeModal(applyModal);
    applyForm.reset();
    showToast('APPLICATION RECEIVED · SPRING 2027');
  });

  btnCopyCode.addEventListener('click', () => {
    const cmd = 'git clone https://github.com/kwstx/sofia.git && cd sofia && node server.js';
    if (navigator.clipboard) {
      navigator.clipboard.writeText(cmd).catch(() => {});
    }
    closeModal(codeModal);
    showToast('CLONE COMMAND COPIED TO CLIPBOARD');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal(applyModal);
      closeModal(codeModal);
    }
  });

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 3200);
  }

  // Initialize
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  resetSimulation();
});

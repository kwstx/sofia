/**
 * AGAR — Residency for Slow Ideas
 * Interactive bio-cellular colony simulation + pixel-by-pixel text morphing at 0202 cells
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
  const scrollCueEl = document.getElementById('scrollCue');
  const seasonLabelEl = document.getElementById('seasonLabel');
  const stageDotBtns = Array.from(document.querySelectorAll('.stage-sq'));

  // Morphable Text Elements & Pixel Overlay Canvases
  const heroHeadlineEl = document.getElementById('heroHeadline');
  const heroPixelCanvas = document.getElementById('heroPixelCanvas');
  const footerCopyEl = document.getElementById('footerCopy');
  const footerPixelCanvas = document.getElementById('footerPixelCanvas');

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

  const INCUBATE_THRESHOLD = 202;
  const STARVE_THRESHOLD = 300;
  const SCATTER_THRESHOLD = 465;
  const COLONY_THRESHOLD = 656;

  const STAGES = [
    { code: '01', name: 'INOCULATE', targetCells: 1 },
    { code: '02', name: 'INCUBATE', targetCells: 202 },
    { code: '03', name: 'STARVE', targetCells: 300 },
    { code: '04', name: 'SCATTER', targetCells: 465 },
    { code: '05', name: 'COLONY', targetCells: 656 }
  ];

  const COPY_STATES = {
    0: {
      headline: ['Everything big', 'started as', 'one cell.'],
      footer: ['Agar is a residency for slow ideas.', 'Scroll, and watch one grow.'],
      scrollCue: 'SCROLL',
      seasonLabel: 'Spring 2027'
    },
    1: {
      headline: ['Give it room', 'and time,', 'and it grows.'],
      footer: ['Forty days with nothing due.', 'Twelve artists, one shared studio.'],
      scrollCue: 'KEEP SCROLLING',
      seasonLabel: 'Spring 2027'
    },
    2: {
      headline: ['Then it runs', 'out of what it', 'already knew.'],
      footer: ['Halfway, the easy parts are used up.', 'That is where the work begins.'],
      scrollCue: 'KEEP SCROLLING',
      seasonLabel: 'Spring 2027'
    },
    3: {
      headline: ['And it breaks', 'into new', 'beginnings.'],
      footer: ['Ideas split, travel and settle.', 'What you drop, someone picks up.'],
      scrollCue: 'KEEP SCROLLING',
      seasonLabel: 'Spring 2027'
    },
    4: {
      headline: ['Forty days.', 'Twelve artists.', 'One plate.'],
      footer: ['Applications open 1 February', 'and close 1 March 2027.'],
      scrollCue: 'SPRING 2027',
      seasonLabel: 'Apply below'
    }
  };

  // Simulation state
  let dpr = window.devicePixelRatio || 1;
  let width = 0;
  let height = 0;
  let cellSize = 25;

  let tick = 0;
  let autoRunning = false;
  let autoInterval = null;
  let currentStageIdx = 0;
  let activeCopyState = 0; // 0 = <202 cells, 1 = >=202 cells
  let stageFiveUnlockedAt = 0;

  // Track active pixel morph RAFs so overlapping triggers cancel cleanly
  let heroMorphRaf = null;
  let footerMorphRaf = null;

  // Each colony: { id, originX, originY, cells: Map<"gx,gy", {gx, gy, age, mutant}> }
  let colonies = [];
  let occupied = new Set();

  function pad(num, len) {
    return String(num).padStart(len, '0');
  }

  function getAnchorPixel() {
    return {
      x: Math.round(width * 0.685),
      y: Math.round(height * 0.445)
    };
  }

  // =========================================================================
  // Pixel-by-Pixel Text Morph Animation Engine
  // =========================================================================
  function sampleLinesToPixelGrid(lines, fontStr, lineHeightPx, canvasW, canvasH, padX, padY, pixelSize, letterSpacingPx) {
    const off = document.createElement('canvas');
    off.width = canvasW;
    off.height = canvasH;
    const octx = off.getContext('2d', { willReadFrequently: true });

    octx.clearRect(0, 0, canvasW, canvasH);
    octx.fillStyle = '#FFFFFF';
    octx.font = fontStr;
    octx.textBaseline = 'top';
    if ('letterSpacing' in octx) {
      octx.letterSpacing = `${letterSpacingPx}px`;
    }

    lines.forEach((line, idx) => {
      octx.fillText(line, padX, padY + idx * lineHeightPx);
    });

    const imgData = octx.getImageData(0, 0, canvasW, canvasH).data;
    const grid = new Set();

    for (let y = 0; y < canvasH; y += pixelSize) {
      for (let x = 0; x < canvasW; x += pixelSize) {
        // Sample center of each pixel block
        const sx = Math.min(canvasW - 1, x + Math.floor(pixelSize / 2));
        const sy = Math.min(canvasH - 1, y + Math.floor(pixelSize / 2));
        const alpha = imgData[(sy * canvasW + sx) * 4 + 3];
        if (alpha > 85) {
          grid.add(`${x},${y}`);
        }
      }
    }
    return grid;
  }

  function runPixelMorph({
    textEl,
    overlayCanvas,
    fromLines,
    toLines,
    pixelSize,
    durationMs,
    textColor,
    tagType,
    onSetRaf
  }) {
    const style = window.getComputedStyle(textEl);
    const fontSize = parseFloat(style.fontSize) || 64;
    const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.05;
    const fontWeight = style.fontWeight || '500';
    const fontFamily = style.fontFamily || 'Inter, sans-serif';
    const letterSpacing = parseFloat(style.letterSpacing) || 0;
    const fontStr = `${fontWeight} ${fontSize}px ${fontFamily}`;

    const padX = 8;
    const padY = 12;
    const maxLines = Math.max(fromLines.length, toLines.length);

    // Measure widest line across both states
    const measCanvas = document.createElement('canvas');
    const mctx = measCanvas.getContext('2d');
    mctx.font = fontStr;
    if ('letterSpacing' in mctx) {
      mctx.letterSpacing = `${letterSpacing}px`;
    }
    let maxW = 0;
    [...fromLines, ...toLines].forEach((l) => {
      const w = mctx.measureText(l).width;
      if (w > maxW) maxW = w;
    });

    const cw = Math.ceil(maxW + padX * 2 + 24);
    const ch = Math.ceil(maxLines * lineHeight + padY * 2 + 16);

    overlayCanvas.width = cw;
    overlayCanvas.height = ch;
    overlayCanvas.style.width = `${cw}px`;
    overlayCanvas.style.height = `${ch}px`;

    const fromGrid = sampleLinesToPixelGrid(fromLines, fontStr, lineHeight, cw, ch, padX, padY, pixelSize, letterSpacing);
    const toGrid = sampleLinesToPixelGrid(toLines, fontStr, lineHeight, cw, ch, padX, padY, pixelSize, letterSpacing);

    // Build per-pixel transition particles
    const pixels = [];
    const allKeys = new Set([...fromGrid, ...toGrid]);

    allKeys.forEach((key) => {
      const [xStr, yStr] = key.split(',');
      const x = parseInt(xStr, 10);
      const y = parseInt(yStr, 10);
      const inFrom = fromGrid.has(key);
      const inTo = toGrid.has(key);

      // Horizontal sweep + organic per-pixel jitter
      const nx = x / Math.max(1, cw);
      const jitter = Math.random() * 0.52;
      const threshold = Math.min(0.95, Math.max(0.02, nx * 0.42 + jitter));

      pixels.push({ x, y, inFrom, inTo, threshold });
    });

    // Update underlying DOM text immediately while hidden so layout stays accurate
    textEl.innerHTML = toLines.map((line) => `<${tagType}>${line}</${tagType}>`).join('');
    textEl.classList.add('is-morphing');

    const pctx = overlayCanvas.getContext('2d');
    const startTime = performance.now();

    function step(now) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);

      pctx.clearRect(0, 0, cw, ch);

      for (let i = 0; i < pixels.length; i++) {
        const p = pixels[i];

        if (p.inFrom && p.inTo) {
          // Shared pixel stays crisp (slight green pulse right at threshold)
          const dist = Math.abs(progress - p.threshold);
          pctx.fillStyle = dist < 0.045 ? '#00FD2D' : textColor;
          pctx.fillRect(p.x, p.y, pixelSize, pixelSize);
        } else if (p.inFrom && !p.inTo) {
          // Old pixel dissolving out pixel-by-pixel
          if (progress < p.threshold) {
            pctx.fillStyle = textColor;
            pctx.fillRect(p.x, p.y, pixelSize, pixelSize);
          } else if (progress < p.threshold + 0.07) {
            // Brief bio-green flash as pixel dissolves
            pctx.fillStyle = '#00FD2D';
            pctx.fillRect(p.x, p.y, pixelSize, pixelSize);
          }
        } else if (!p.inFrom && p.inTo) {
          // New pixel materializing pixel-by-pixel
          if (progress >= p.threshold + 0.07) {
            pctx.fillStyle = textColor;
            pctx.fillRect(p.x, p.y, pixelSize, pixelSize);
          } else if (progress >= p.threshold) {
            // Brief bio-green spark as pixel locks in
            pctx.fillStyle = '#00FD2D';
            pctx.fillRect(p.x, p.y, pixelSize, pixelSize);
          }
        }
      }

      if (progress < 1) {
        onSetRaf(requestAnimationFrame(step));
      } else {
        pctx.clearRect(0, 0, cw, ch);
        textEl.classList.remove('is-morphing');
        onSetRaf(null);
      }
    }

    onSetRaf(requestAnimationFrame(step));
  }

  function applyCopyState(newState, animate = true) {
    if (newState === activeCopyState && animate) return;
    const prevCopy = COPY_STATES[activeCopyState];
    const nextCopy = COPY_STATES[newState];
    activeCopyState = newState;

    if (scrollCueEl) {
      scrollCueEl.textContent = nextCopy.scrollCue;
    }
    if (seasonLabelEl) {
      seasonLabelEl.textContent = nextCopy.seasonLabel;
      seasonLabelEl.style.cursor = newState === 4 ? 'pointer' : 'default';
    }

    if (heroMorphRaf) {
      cancelAnimationFrame(heroMorphRaf);
      heroMorphRaf = null;
    }
    if (footerMorphRaf) {
      cancelAnimationFrame(footerMorphRaf);
      footerMorphRaf = null;
    }

    if (!animate) {
      heroHeadlineEl.classList.remove('is-morphing');
      footerCopyEl.classList.remove('is-morphing');
      heroHeadlineEl.innerHTML = nextCopy.headline.map((l) => `<span>${l}</span>`).join('');
      footerCopyEl.innerHTML = nextCopy.footer.map((l) => `<p>${l}</p>`).join('');
      const hctx = heroPixelCanvas.getContext('2d');
      const fctx = footerPixelCanvas.getContext('2d');
      hctx.clearRect(0, 0, heroPixelCanvas.width, heroPixelCanvas.height);
      fctx.clearRect(0, 0, footerPixelCanvas.width, footerPixelCanvas.height);
      return;
    }

    runPixelMorph({
      textEl: heroHeadlineEl,
      overlayCanvas: heroPixelCanvas,
      fromLines: prevCopy.headline,
      toLines: nextCopy.headline,
      pixelSize: Math.max(3, Math.round(Math.min(5, width * 0.0038))),
      durationMs: 720,
      textColor: '#F1F2F1',
      tagType: 'span',
      onSetRaf: (id) => { heroMorphRaf = id; }
    });

    runPixelMorph({
      textEl: footerCopyEl,
      overlayCanvas: footerPixelCanvas,
      fromLines: prevCopy.footer,
      toLines: nextCopy.footer,
      pixelSize: 2,
      durationMs: 640,
      textColor: '#D6DAD6',
      tagType: 'p',
      onSetRaf: (id) => { footerMorphRaf = id; }
    });
  }

  // =========================================================================
  // Canvas & Cellular Colony Engine
  // =========================================================================
  function resizeCanvas() {
    const rect = stageEl.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    dpr = window.devicePixelRatio || 1;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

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

  function resetSimulation(animateCopy = false) {
    stopAuto();
    tick = 0;
    currentStageIdx = 0;
    colonies = [];
    occupied.clear();

    const c1 = {
      id: 1,
      originX: 0,
      originY: 0,
      cells: new Map()
    };
    c1.cells.set('0,0', { gx: 0, gy: 0, age: 0, mutant: false });
    occupied.add('0,0');
    colonies.push(c1);

    applyCopyState(0, animateCopy);
    updateTelemetry();
    render();
  }

  function getTotalCells() {
    let total = 0;
    for (const col of colonies) total += col.cells.size;
    return total;
  }

  function computeStageFromCells(total) {
    if (total < INCUBATE_THRESHOLD) return 0;
    if (total < STARVE_THRESHOLD) return 1;
    if (total < SCATTER_THRESHOLD) return 2;
    if (total < COLONY_THRESHOLD) return 3;
    return 4;
  }

  function getCopyStateForCells(total) {
    if (total >= COLONY_THRESHOLD) return 4;
    if (total >= SCATTER_THRESHOLD) return 3;
    if (total >= STARVE_THRESHOLD) return 2;
    if (total >= INCUBATE_THRESHOLD) return 1;
    return 0;
  }

  function isCellBrightGreen(key) {
    for (const col of colonies) {
      const c = col.cells.get(key);
      if (c && !c.starved && !c.hollow) return true;
    }
    return false;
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

    // Switch cell tag color to dark only when bright green colony covers the tag area
    if (cellTagEl) {
      cellTagEl.classList.toggle('over-green', isCellBrightGreen('1,0') || isCellBrightGreen('2,0'));
    }

    // Cumulative stage dots (squares 0..currentStageIdx filled white)
    stageDotBtns.forEach((btn, idx) => {
      btn.classList.toggle('is-active', idx <= currentStageIdx);
    });

    // Trigger pixel-by-pixel text morph when crossing 0202, 0300, or 0465 cells
    const desiredCopyState = getCopyStateForCells(totalCells);
    if (desiredCopyState !== activeCopyState) {
      applyCopyState(desiredCopyState, true);
    }

    // Track when Stage 05 (all 5 texts) is reached so scrolling down unlocks the next page
    if (totalCells >= COLONY_THRESHOLD) {
      if (stageFiveUnlockedAt === 0) {
        stageFiveUnlockedAt = performance.now();
      }
    } else {
      stageFiveUnlockedAt = 0;
    }
  }

  const DIRS = [
    [1, 0], [-1, 0], [0, 1], [0, -1]
  ];

  function growStep(steps = 1, maxCap = 760) {
    for (let s = 0; s < steps; s++) {
      if (getTotalCells() >= maxCap) break;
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

        // Stage 03 STARVE: subtle dark pockets; Stage 04 SCATTER: hollow out old interior
        if (col.cells.size >= 260) {
          let starvedCount = 0;
          let hollowCount = 0;
          for (const c of col.cells.values()) {
            if (c.starved) starvedCount++;
            if (c.hollow) hollowCount++;
          }

          const isScatterPhase = getTotalCells() >= SCATTER_THRESHOLD - 30;
          const maxStarved = isScatterPhase
            ? Math.min(75, Math.floor((col.cells.size - 220) * 0.25))
            : Math.min(12, Math.floor((col.cells.size - 240) / 14));

          if (starvedCount < maxStarved) {
            const candidates = Array.from(col.cells.values()).filter(
              (c) => !c.starved && !c.hollow && !c.mutant && c.age > 8 && (isScatterPhase || Math.abs(c.gx) > 1 || Math.abs(c.gy) > 1)
            );
            if (candidates.length > 0) {
              const pick = candidates[Math.floor(Math.random() * candidates.length)];
              pick.starved = true;
            }
          }

          if (isScatterPhase) {
            const maxHollow = Math.min(160, Math.floor((col.cells.size - 340) * 0.55));
            if (hollowCount < maxHollow) {
              const interiorCandidates = Array.from(col.cells.values()).filter(
                (c) => !c.hollow && !c.mutant && c.age > 14 && (c.gx * c.gx + c.gy * c.gy) < 36
              );
              for (let h = 0; h < 3 && interiorCandidates.length > 0; h++) {
                const idx = Math.floor(Math.random() * interiorCandidates.length);
                const pick = interiorCandidates.splice(idx, 1)[0];
                pick.hollow = true;
              }
            }
          }
        }

        if (frontier.length > 0 && getTotalCells() < maxCap) {
          const remaining = maxCap - getTotalCells();
          const basePicks = Math.max(2, Math.min(7, Math.floor(col.cells.size * 0.08) + 2));
          const picks = Math.min(remaining, frontier.length, basePicks);

          for (let p = 0; p < picks; p++) {
            const chosen = frontier[Math.floor(Math.random() * frontier.length)];
            if (!occupied.has(chosen.key)) {
              occupied.add(chosen.key);
              const isMutant = col.cells.size > 30 && Math.random() < 0.018;
              col.cells.set(chosen.key, { gx: chosen.gx, gy: chosen.gy, age: 0, mutant: isMutant, starved: false, hollow: false });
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
      resetSimulation(activeCopyState !== 0);
      return;
    }
    if (stageIdx >= 4) {
      ensureMultiColonies();
    }
    if (target > current) {
      let guard = 0;
      while (getTotalCells() < target && guard < 450) {
        growStep(1, target);
        guard++;
      }
    } else if (target < current) {
      shrinkToTarget(target);
    }
  }

  function drawCornerReticle(cx, cy, size, overBrightGreen) {
    const half = size / 2;
    const x = cx - half;
    const y = cy - half;
    const arm = Math.max(4, Math.round(size * 0.24));

    ctx.strokeStyle = overBrightGreen ? '#0D0E0D' : '#747874';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x, y + arm); ctx.lineTo(x, y); ctx.lineTo(x + arm, y);
    // Top-right
    ctx.moveTo(x + size - arm, y); ctx.lineTo(x + size, y); ctx.lineTo(x + size, y + arm);
    // Bottom-right
    ctx.moveTo(x + size, y + size - arm); ctx.lineTo(x + size, y + size); ctx.lineTo(x + size - arm, y + size);
    // Bottom-left
    ctx.moveTo(x + arm, y + size); ctx.lineTo(x, y + size); ctx.lineTo(x, y + size - arm);
    ctx.stroke();
  }

  function render() {
    ctx.clearRect(0, 0, width, height);
    const anchor = getAnchorPixel();
    const total = getTotalCells();
    const isInitialSingle = total === 1 && colonies.length === 1;

    for (const col of colonies) {
      for (const cell of col.cells.values()) {
        if (cell.hollow) continue;

        const px = anchor.x + cell.gx * cellSize;
        const py = anchor.y + cell.gy * cellSize;
        const half = cellSize / 2;

        if (cell.starved) {
          ctx.fillStyle = '#1D201D';
        } else if (cell.mutant) {
          ctx.fillStyle = '#6254FF';
        } else {
          ctx.fillStyle = '#00FD2D';
        }

        if (isInitialSingle) {
          const r = Math.max(2, cellSize * 0.08);
          const x = px - half;
          const y = py - half;
          ctx.beginPath();
          ctx.moveTo(x + r, y);
          ctx.lineTo(x + cellSize - r, y);
          ctx.quadraticCurveTo(x + cellSize, y, x + cellSize, y + r);
          ctx.lineTo(x + cellSize, y + cellSize - r);
          ctx.quadraticCurveTo(x + cellSize, y + cellSize, x + cellSize - r, y + cellSize);
          ctx.lineTo(x + r, y + cellSize);
          ctx.quadraticCurveTo(x, y + cellSize, x, y + cellSize - r);
          ctx.lineTo(x, y + r);
          ctx.quadraticCurveTo(x, y, x + r, y);
          ctx.closePath();
          ctx.fill();
        } else {
          // Seamless fused colony blocks (+0.5px overlap prevents hairline anti-alias seams)
          ctx.fillRect(px - half, py - half, cellSize + 0.5, cellSize + 0.5);
        }
      }
    }

    // Draw origin brackets & labels for colonies once expanded
    if (total > 8) {
      drawCornerReticle(anchor.x, anchor.y, cellSize, isCellBrightGreen('0,0'));
      for (let i = 1; i < colonies.length; i++) {
        const col = colonies[i];
        const cx = anchor.x + col.originX * cellSize;
        const cy = anchor.y + col.originY * cellSize;
        const origKey = `${col.originX},${col.originY}`;
        const overGreen = isCellBrightGreen(origKey);
        drawCornerReticle(cx, cy, cellSize, overGreen);
        ctx.fillStyle = overGreen ? '#0D0E0D' : '#747874';
        ctx.font = `500 ${Math.max(10, Math.round(cellSize * 0.42))}px "IBM Plex Mono", monospace`;
        ctx.textBaseline = 'middle';
        ctx.fillText(`C${pad(col.id, 2)} · ${col.cells.size}`, cx + cellSize * 0.78, cy);
      }
    }
  }

  // Spawn secondary colonies C02 & C03 when entering Stage 05 COLONY
  function ensureMultiColonies() {
    if (colonies.length >= 3) return;
    const seeds = [
      { gx: -7, gy: -4 },
      { gx: -10, gy: 5 }
    ];
    for (const s of seeds) {
      if (colonies.length >= 3) break;
      const key = `${s.gx},${s.gy}`;
      const col = { id: colonies.length + 1, originX: s.gx, originY: s.gy, cells: new Map() };
      if (!occupied.has(key)) {
        occupied.add(key);
        col.cells.set(key, { gx: s.gx, gy: s.gy, age: 0, mutant: false, starved: false, hollow: false });
      }
      colonies.push(col);
    }
  }

  // --- Auto Growth Toggle ---
  function startAuto() {
    if (autoRunning) return;
    autoRunning = true;
    btnAuto.classList.add('is-running');
    btnAuto.setAttribute('aria-pressed', 'true');
    autoInterval = setInterval(() => {
      const current = getTotalCells();
      if (current >= COLONY_THRESHOLD) {
        ensureMultiColonies();
        updateTelemetry();
        render();
        stopAuto();
        return;
      }
      // Snap cleanly on exact 0202, 0300, 0465, and 0656 cell thresholds
      if (current < INCUBATE_THRESHOLD) {
        growStep(1, INCUBATE_THRESHOLD);
      } else if (current < STARVE_THRESHOLD) {
        growStep(1, STARVE_THRESHOLD);
      } else if (current < SCATTER_THRESHOLD) {
        growStep(1, SCATTER_THRESHOLD);
      } else {
        if (current >= SCATTER_THRESHOLD + 60) ensureMultiColonies();
        growStep(1, COLONY_THRESHOLD);
      }
    }, 105);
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

  // --- Scroll to Grow / Shrink (Lock landing page until all 5 stages & texts appear) ---
  let wheelCooldown = false;
  window.addEventListener('wheel', (e) => {
    if (applyModal.classList.contains('is-open') || codeModal.classList.contains('is-open')) return;

    // If user is already scrolled down into the residency page, allow normal scrolling
    if (window.scrollY > 4) return;

    const current = getTotalCells();

    if (e.deltaY > 0) {
      // Still progressing through stages 01 -> 05: keep page locked on landing stage
      if (current < COLONY_THRESHOLD) {
        e.preventDefault();
        if (wheelCooldown) return;
        wheelCooldown = true;
        setTimeout(() => { wheelCooldown = false; }, 55);

        if (current < INCUBATE_THRESHOLD) {
          growStep(3, INCUBATE_THRESHOLD);
        } else if (current < STARVE_THRESHOLD) {
          growStep(3, STARVE_THRESHOLD);
        } else if (current < SCATTER_THRESHOLD) {
          growStep(3, SCATTER_THRESHOLD);
        } else {
          if (current >= SCATTER_THRESHOLD + 60) ensureMultiColonies();
          growStep(4, COLONY_THRESHOLD);
          if (getTotalCells() >= COLONY_THRESHOLD) {
            ensureMultiColonies();
            updateTelemetry();
            render();
          }
        }
        return;
      }

      // Brief settle window after Stage 05 appears so the 5th text is seen before scrolling down
      if (stageFiveUnlockedAt > 0 && performance.now() - stageFiveUnlockedAt < 500) {
        e.preventDefault();
        return;
      }

      // All 5 stages & texts have appeared: let native scroll move to #residency
      return;
    }

    if (e.deltaY < 0 && current > 1) {
      e.preventDefault();
      if (wheelCooldown) return;
      wheelCooldown = true;
      setTimeout(() => { wheelCooldown = false; }, 55);
      shrinkToTarget(Math.max(1, current - 14));
    }
  }, { passive: false });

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
      growStep(2);
      return;
    }

    const newCol = {
      id: colonies.length + 1,
      originX: gx,
      originY: gy,
      cells: new Map()
    };
    newCol.cells.set(key, { gx, gy, age: 0, mutant: false });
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
    resetSimulation(activeCopyState !== 0);
  }

  if (btnHome) btnHome.addEventListener('click', handleReset);
  if (brandHome) brandHome.addEventListener('click', handleReset);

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
  if (seasonLabelEl) {
    seasonLabelEl.addEventListener('click', () => {
      if (activeCopyState === 4) openModal(applyModal);
    });
  }
  closeApplyModal.addEventListener('click', () => closeModal(applyModal));
  applyModal.addEventListener('click', (e) => {
    if (e.target === applyModal) closeModal(applyModal);
  });

  if (btnCode) btnCode.addEventListener('click', () => openModal(codeModal));
  if (closeCodeModal) closeCodeModal.addEventListener('click', () => closeModal(codeModal));
  if (codeModal) {
    codeModal.addEventListener('click', (e) => {
      if (e.target === codeModal) closeModal(codeModal);
    });
  }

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

  // --- Pixel-Matrix Stat Digits (12, 40, 01, 00) ---
  function renderStatMatrices() {
    const STAT_BITMAPS = {
      '12': [
        [
          '..G..',
          '.GG..',
          '..G..',
          '..G..',
          '..P..',
          '..G..',
          '.GGG.'
        ],
        [
          '.GGG.',
          'G...G',
          '....G',
          '..GG.',
          '.G...',
          'G....',
          'GGGGG'
        ]
      ],
      '40': [
        [
          '...G.',
          '..GG.',
          '.P.G.',
          'G..G.',
          'GGGGG',
          '...G.',
          '...G.'
        ],
        [
          '.GGG.',
          'G...G',
          'G..GG',
          'G.G.G',
          'GG..G',
          'G...G',
          '.GGG.'
        ]
      ],
      '01': [
        [
          '.GGG.',
          'G...G',
          'G..GG',
          'G.G.G',
          'GG..G',
          'G...G',
          '.GGG.'
        ],
        [
          '..G..',
          '.GG..',
          '..G..',
          '..G..',
          '..G..',
          '..P..',
          '.GGG.'
        ]
      ],
      '00': [
        [
          '.GGG.',
          'G...G',
          'G..GG',
          'G.G.G',
          'GG..G',
          'G...G',
          '.GGG.'
        ],
        [
          '.GGG.',
          'G...G',
          'G..PG',
          'G.G.G',
          'GG..G',
          'G...G',
          '.GGG.'
        ]
      ]
    };

    document.querySelectorAll('.stat-matrix[data-stat]').forEach((container) => {
      const key = container.getAttribute('data-stat');
      const digits = STAT_BITMAPS[key];
      if (!digits) return;
      container.innerHTML = '';
      digits.forEach((rows) => {
        const digitEl = document.createElement('div');
        digitEl.className = 'px-digit';
        digitEl.setAttribute('aria-hidden', 'true');
        rows.forEach((row) => {
          for (let c = 0; c < row.length; c++) {
            const ch = row[c];
            const cell = document.createElement('span');
            cell.className = ch === 'G'
              ? 'px-cell is-on'
              : ch === 'P'
                ? 'px-cell is-mutant'
                : 'px-cell';
            digitEl.appendChild(cell);
          }
        });
        container.appendChild(digitEl);
      });
    });
  }

  // --- Programme Stage Colony Sprites (Inoculate, Incubate, Starve) ---
  function renderStageSprites() {
    const SPRITES = {
      inoculate: [
        '.....G..GG......',
        '....GGGGGG......',
        '..GGGGGGGG......',
        '..GGGGGGGG......',
        '.GGGGGGGGG......',
        '.GGGGGGGGGG.....',
        '.GGGGGGGGGGG....',
        '.GGGGGGGGGGG....',
        '.GGGGGGGGGG.....',
        '.GGGGGGGGG......',
        '..GGGGGGKD......',
        '..GGGG.KK.......',
        '..DGGG.KK....KG.',
        '...GG.KDD.WK.GG.',
        '................'
      ],
      incubate: [
        '.....GGGG.......',
        '....GGGGDG......',
        '...GGGGDDGG.....',
        '...GGGGGGDGG....',
        '...GGGGDGGGG....',
        '....GGGGGGGG....',
        '...GGGGGDGGGG...',
        '...GGGGDDGGGG...',
        '....GGGGDDGGG...',
        '.....GGGGGGGG...',
        '.....GGGGGGGGG..',
        '....GGGGGGGGGG..',
        '.....GGGGGGGBG..',
        '......GGGGGGGG..',
        '.......GG..GG...'
      ],
      starve: [
        '......GG.GG.....',
        '.....DKKKKD.....',
        '....DKKKKKKG....',
        '...GKKKKKKKDG...',
        '...GGKKKKKKDGG..',
        '...GGKKKKKKDGG..',
        '...DGGKKKKKDGG..',
        '....GGGKKKKKDG..',
        '...GGGGGDDDDDG..',
        '..GGGBGGGGGGGG..',
        '..GGGGGGGGGGGG..',
        '...GGGGGGGGGGG..',
        '...GGGGGGGGGGG..',
        '....GGGGGGGGGG..',
        '......GGGGGGG...'
      ]
    };

    const classMap = {
      G: 'sp-cell is-g',
      D: 'sp-cell is-d',
      K: 'sp-cell is-k',
      W: 'sp-cell is-w',
      B: 'sp-cell is-b'
    };

    document.querySelectorAll('.stage-sprite[data-sprite]').forEach((container) => {
      const key = container.getAttribute('data-sprite');
      const rows = SPRITES[key];
      if (!rows) return;
      container.innerHTML = '';
      rows.forEach((row) => {
        for (let c = 0; c < row.length; c++) {
          const cell = document.createElement('span');
          cell.className = classMap[row[c]] || 'sp-cell';
          container.appendChild(cell);
        }
      });
    });
  }

  // Initialize
  renderStatMatrices();
  renderStageSprites();
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  resetSimulation(false);
});

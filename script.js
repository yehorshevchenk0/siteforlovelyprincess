// ═══════════════════════════════════════════════════════════
//  ЭЛЕМЕНТЫ И БАЗОВЫЕ НАСТРОЙКИ
// ═══════════════════════════════════════════════════════════
const startBtn    = document.getElementById('start-btn');
const noBtn       = document.getElementById('no-btn');
const backBtn     = document.getElementById('back-btn');
const mainContent = document.getElementById('main-content');
const heartCanvas = document.getElementById('heart-canvas');
const ctx         = heartCanvas.getContext('2d');
const bgCanvas    = document.getElementById('bg-canvas');
const bgCtx       = bgCanvas.getContext('2d');
const fxCanvas    = document.getElementById('fx-canvas');
const fxCtx       = fxCanvas.getContext('2d');

const finalMessage = document.getElementById('final-message');
const replayBtn    = document.getElementById('replay-btn');

// ── Персонализация из URL (?name=Зайка&text=люблю) ────────
const params     = new URLSearchParams(window.location.search);
const customName = params.get('name');
const customText = params.get('text');

let TEXT = customText || "я тебя люблю";

if (customName) {
    const h1 = document.querySelector('#main-content h1');
    if (h1) h1.textContent = `Привет, ${customName} 💗`;
}

// ── Настройки сердца ──────────────────────────────────────
const MIN_FONT      = 5;
const MAX_FONT      = 10;
const PER_FRAME     = 4;

const PULSE_SPEED   = 0.7;
const PULSE_AMP     = 0.02;

const TAU = Math.PI * 2;

let isActive   = false;
let rafId      = null;
let pulsePhase = 0;
let startTimeout = null;

document.addEventListener('DOMContentLoaded', () => {
    document.body.classList.add('loaded');
});

function getViewport() {
    const vv = window.visualViewport;
    return {
        W: Math.round(vv ? vv.width  : window.innerWidth),
        H: Math.round(vv ? vv.height : window.innerHeight),
    };
}

// ═══════════════════════════════════════════════════════════
//  ЗВУК СЕРДЦЕБИЕНИЯ (синхронизирован с пульсом)
// ═══════════════════════════════════════════════════════════
let audioCtx = null;

function ensureAudio() {
    try {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
    } catch (e) {
        audioCtx = null;
    }
}

function thump(time, freq, volume) {
    if (!audioCtx) return;
    const osc  = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, time + 0.12);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    osc.connect(gain).connect(audioCtx.destination);
    osc.start(time);
    osc.stop(time + 0.25);
}

function playHeartbeatPair() {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime + 0.01;
    thump(now,        64, 0.16);
    thump(now + 0.18, 52, 0.11);
}

// ═══════════════════════════════════════════════════════════
//  ОБЩАЯ ФУНКЦИЯ: маленькое сердечко
// ═══════════════════════════════════════════════════════════
function drawTinyHeart(c, x, y, size, rotation) {
    c.save();
    c.translate(x, y);
    c.rotate(rotation);
    const s = size / 16;
    c.scale(s, s);
    c.translate(0, -9.5);

    c.beginPath();
    c.moveTo(0, 3);
    c.bezierCurveTo(0, 0, -8, -2, -8, 4);
    c.bezierCurveTo(-8, 9, 0, 13, 0, 16);
    c.bezierCurveTo(0, 13, 8, 9, 8, 4);
    c.bezierCurveTo(8, -2, 0, 0, 0, 3);
    c.closePath();
    c.fill();
    c.restore();
}

// ═══════════════════════════════════════════════════════════
//  1. ФОНОВЫЕ ПАРЯЩИЕ ЧАСТИЦЫ
// ═══════════════════════════════════════════════════════════
const particles = [];
let bgW = 0, bgH = 0, bgLastTime = null;

function resizeBg() {
    const dpr = window.devicePixelRatio || 1;
    const { W, H } = getViewport();
    bgW = W;
    bgH = H;

    bgCanvas.width  = bgW * dpr;
    bgCanvas.height = bgH * dpr;
    bgCanvas.style.width  = bgW + 'px';
    bgCanvas.style.height = bgH + 'px';
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = Math.max(35, Math.min(110, Math.floor((bgW * bgH) / 14000)));
    while (particles.length < targetCount) particles.push(createParticle(true));
    while (particles.length > targetCount) particles.pop();
}

function createParticle(initial = false) {
    const isHeart = Math.random() < 0.18;
    return {
        type: isHeart ? 'heart' : 'dot',
        x: Math.random() * bgW,
        y: initial ? Math.random() * bgH : bgH + 20,
        size: isHeart ? 4 + Math.random() * 5.5 : 1 + Math.random() * 2.6,
        vy: 0.15 + Math.random() * 0.45,
        vx: (Math.random() - 0.5) * 0.18,
        swayPhase: Math.random() * TAU,
        swaySpeed: 0.4 + Math.random() * 0.8,
        swayAmp:   8 + Math.random() * 20,
        baseAlpha: 0.25 + Math.random() * 0.55,
        twinklePhase: Math.random() * TAU,
        twinkleSpeed: 0.6 + Math.random() * 1.4,
        hue: 325 + Math.random() * 45,
        rotation: (Math.random() - 0.5) * 0.6,
    };
}

function animateBg(now) {
    if (bgLastTime === null) bgLastTime = now;
    const dt = Math.min((now - bgLastTime) / 1000, 0.05);
    bgLastTime = now;

    bgCtx.clearRect(0, 0, bgW, bgH);
    const speedFactor = dt * 60;

    for (const p of particles) {
        p.y -= p.vy * speedFactor;
        p.x += p.vx * speedFactor;
        p.swayPhase    += p.swaySpeed * dt;
        p.twinklePhase += p.twinkleSpeed * dt;

        if (p.y < -25) {
            Object.assign(p, createParticle(false));
            continue;
        }
        if (p.x < -30) p.x = bgW + 30;
        if (p.x > bgW + 30) p.x = -30;

        const drawX = p.x + Math.sin(p.swayPhase) * p.swayAmp;
        const twinkle = 0.65 + 0.35 * Math.sin(p.twinklePhase);
        const alpha = p.baseAlpha * twinkle;

        if (p.type === 'dot') {
            const grad = bgCtx.createRadialGradient(drawX, p.y, 0, drawX, p.y, p.size * 2.2);
            grad.addColorStop(0, `hsla(${p.hue}, 100%, 82%, ${alpha})`);
            grad.addColorStop(0.45, `hsla(${p.hue}, 100%, 68%, ${alpha * 0.45})`);
            grad.addColorStop(1, `hsla(${p.hue}, 100%, 60%, 0)`);

            bgCtx.beginPath();
            bgCtx.arc(drawX, p.y, p.size * 2.2, 0, Math.PI * 2);
            bgCtx.fillStyle = grad;
            bgCtx.fill();
        } else {
            bgCtx.save();
            bgCtx.fillStyle = `hsla(${p.hue}, 100%, 74%, ${alpha})`;
            bgCtx.shadowColor = `hsla(${p.hue}, 100%, 65%, ${alpha})`;
            bgCtx.shadowBlur = 10;
            drawTinyHeart(bgCtx, drawX, p.y, p.size * 1.6, p.rotation + Math.sin(p.swayPhase) * 0.25);
            bgCtx.restore();
        }
    }

    requestAnimationFrame(animateBg);
}

resizeBg();
requestAnimationFrame(animateBg);

// ═══════════════════════════════════════════════════════════
//  2. СЕРДЦЕ ИЗ НАДПИСЕЙ
// ═══════════════════════════════════════════════════════════
function getHeartLayout() {
    const { W, H } = getViewport();

    const bottomReserve = Math.max(110, Math.min(140, H * 0.22));
    const topPad        = Math.max(42, Math.min(60, H * 0.08));

    const availW = W - 20;
    const availH = Math.max(160, H - topPad - bottomReserve);

    const scale = Math.min(availW / 35, availH / 35);

    const cx = W / 2;
    const boxCenterY = topPad + availH / 2;
    const cy = boxCenterY - 2.5 * scale;

    const fontSize = Math.max(MIN_FONT, Math.min(MAX_FONT, scale * 0.4));

    return { W, H, cx, cy, scale, fontSize };
}

function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const { W, H } = getViewport();

    heartCanvas.width  = W * dpr;
    heartCanvas.height = H * dpr;
    heartCanvas.style.width  = W + 'px';
    heartCanvas.style.height = H + 'px';

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function heartPoint(t) {
    return {
        x: 16 * Math.pow(Math.sin(t), 3),
        y: 13 * Math.cos(t)
         - 5 * Math.cos(2 * t)
         - 2 * Math.cos(3 * t)
         -     Math.cos(4 * t),
    };
}

function buildHeartPoints(count) {
    const DENSE = 2000;
    const dense = [];
    const cum = [0];

    let prev = heartPoint(0);
    dense.push(prev);

    for (let i = 1; i <= DENSE; i++) {
        const t = (i / DENSE) * TAU;
        const p = heartPoint(t);
        cum.push(cum[i - 1] + Math.hypot(p.x - prev.x, p.y - prev.y));
        dense.push(p);
        prev = p;
    }

    const total = cum[DENSE];
    const pts = [];

    for (let k = 0; k < count; k++) {
        const target = (k / count) * total;

        let lo = 0, hi = DENSE;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (cum[mid] < target) lo = mid + 1;
            else hi = mid;
        }

        const idx = Math.max(1, lo);
        const s0 = cum[idx - 1];
        const s1 = cum[idx];
        const u  = s1 === s0 ? 0 : (target - s0) / (s1 - s0);

        const p0 = dense[idx - 1];
        const p1 = dense[idx];

        pts.push({
            x: p0.x + (p1.x - p0.x) * u,
            y: p0.y + (p1.y - p0.y) * u,
        });
    }
    return pts;
}

function drawHeart(instant = false) {
    if (rafId) cancelAnimationFrame(rafId);

    const { W, H, cx, cy, scale, fontSize } = getHeartLayout();
    const instances = W < 600 ? 150 : 180;

    const heartPts = buildHeartPoints(instances);
    const screenPts = heartPts.map(p => ({
        x: cx + p.x * scale,
        y: cy - p.y * scale,
        hue: 340 + Math.random() * 15,
        light: 75 + Math.random() * 12,
    }));

    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.font         = `bold ${fontSize}px Arial, sans-serif`;

    let current = instant ? instances : 0;
    let lastTime = null;
    let finalScheduled = false;

    function drawAllStatic() {
        ctx.clearRect(0, 0, W, H);
        for (let i = 0; i < screenPts.length; i++) {
            const p = screenPts[i];
            ctx.save();
            ctx.fillStyle   = `hsl(${p.hue}, 100%, ${p.light}%)`;
            ctx.shadowColor = '#ff2e63';
            ctx.shadowBlur  = 10;
            ctx.fillText(TEXT, p.x, p.y);
            ctx.restore();
        }
    }

    function frame(now) {
        if (!isActive) return;

        if (lastTime === null) lastTime = now;
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        if (current < instances) {
            for (let i = 0; i < PER_FRAME && current < instances; i++, current++) {
                const p = screenPts[current];
                ctx.save();
                ctx.fillStyle   = `hsl(${p.hue}, 100%, ${p.light}%)`;
                ctx.shadowColor = '#ff2e63';
                ctx.shadowBlur  = 10;
                ctx.fillText(TEXT, p.x, p.y);
                ctx.restore();
            }

            if (current >= instances && !finalScheduled) {
                finalScheduled = true;
                setTimeout(() => {
                    if (isActive && finalMessage) {
                        finalMessage.classList.add('show');
                    }
                }, 700);
            }

            rafId = requestAnimationFrame(frame);
            return;
        }

        const prevPhase = pulsePhase;
        pulsePhase += PULSE_SPEED * dt;

        const prevMod = ((prevPhase % TAU) + TAU) % TAU;
        const currMod = ((pulsePhase % TAU) + TAU) % TAU;
        const peakMod = Math.PI / 2;

        const crossedPeak =
            (prevMod < peakMod && currMod >= peakMod) ||
            (prevMod > currMod && (prevMod < peakMod || currMod >= peakMod));

        if (crossedPeak) {
            playHeartbeatPair();
        }

        const pulse = 1 + Math.sin(pulsePhase) * PULSE_AMP;

        ctx.clearRect(0, 0, W, H);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(pulse, pulse);
        ctx.translate(-cx, -cy);

        for (let i = 0; i < screenPts.length; i++) {
            const p = screenPts[i];
            ctx.save();
            ctx.fillStyle   = `hsl(${p.hue}, 100%, ${p.light}%)`;
            ctx.shadowColor = '#ff2e63';
            ctx.shadowBlur  = 10;
            ctx.fillText(TEXT, p.x, p.y);
            ctx.restore();
        }
        ctx.restore();

        rafId = requestAnimationFrame(frame);
    }

    if (instant) {
        drawAllStatic();
    }

    lastTime = null;
    rafId = requestAnimationFrame(frame);
}

// ═══════════════════════════════════════════════════════════
//  3. СЕРДЕЧКИ ПРИ КЛИКЕ / КАСАНИИ
// ═══════════════════════════════════════════════════════════
const burstParticles = [];
let fxW = 0, fxH = 0;
let fxRaf = null;
let fxLastTime = null;

function resizeFx() {
    const dpr = window.devicePixelRatio || 1;
    const { W, H } = getViewport();
    fxW = W;
    fxH = H;

    fxCanvas.width  = fxW * dpr;
    fxCanvas.height = fxH * dpr;
    fxCanvas.style.width  = fxW + 'px';
    fxCanvas.style.height = fxH + 'px';

    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeFx();

function spawnHearts(x, y, amountMultiplier = 1) {
    if (burstParticles.length > 260) return;

    const count = Math.floor((14 + Math.random() * 8) * amountMultiplier);

    for (let i = 0; i < count; i++) {
        const angle = Math.random() * TAU;
        const speed = 80 + Math.random() * 190;

        burstParticles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 70,
            size: 8 + Math.random() * 12,
            rotation: Math.random() * TAU,
            vr: (Math.random() - 0.5) * 5,
            life: 0,
            maxLife: 0.9 + Math.random() * 0.8,
            hue: 335 + Math.random() * 25,
            light: 70 + Math.random() * 15,
        });
    }

    if (!fxRaf) {
        fxLastTime = null;
        fxRaf = requestAnimationFrame(animateFx);
    }
}

function animateFx(now) {
    if (fxLastTime === null) fxLastTime = now;
    const dt = Math.min((now - fxLastTime) / 1000, 0.05);
    fxLastTime = now;

    fxCtx.clearRect(0, 0, fxW, fxH);

    const gravity = 420;

    for (let i = burstParticles.length - 1; i >= 0; i--) {
        const p = burstParticles[i];
        p.life += dt;

        if (p.life >= p.maxLife) {
            burstParticles.splice(i, 1);
            continue;
        }

        p.vy += gravity * dt;
        p.vx *= Math.pow(0.35, dt);
        p.vy *= Math.pow(0.60, dt);

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vr * dt;

        const t = p.life / p.maxLife;
        const alpha = t < 0.15
            ? t / 0.15
            : 1 - Math.pow((t - 0.15) / 0.85, 1.5);

        const scale = 1 - 0.3 * t;

        fxCtx.save();
        fxCtx.globalAlpha = Math.max(0, alpha);
        fxCtx.fillStyle   = `hsl(${p.hue}, 100%, ${p.light}%)`;
        fxCtx.shadowColor = `hsl(${p.hue}, 100%, 60%)`;
        fxCtx.shadowBlur  = 14;
        drawTinyHeart(fxCtx, p.x, p.y, p.size * scale, p.rotation);
        fxCtx.restore();
    }

    if (burstParticles.length > 0) {
        fxRaf = requestAnimationFrame(animateFx);
    } else {
        fxCtx.clearRect(0, 0, fxW, fxH);
        fxRaf = null;
    }
}

window.addEventListener('pointerdown', (e) => {
    ensureAudio();
    spawnHearts(e.clientX, e.clientY);

    if (isActive) {
        const layout = getHeartLayout();
        const dist = Math.hypot(e.clientX - layout.cx, e.clientY - layout.cy);

        if (dist < 85) {
            spawnHearts(layout.cx, layout.cy - 30, 3);
            if (finalMessage) {
                const p = finalMessage.querySelector('p');
                if (p) p.textContent = "Ты — моё сердце ❤️";
                finalMessage.classList.add('show');
            }
        }
    }
});

// ═══════════════════════════════════════════════════════════
//  4. НЕУЛОВИМАЯ КНОПКА «НЕТ» (исправлено для тача)
// ═══════════════════════════════════════════════════════════
const NO_TAUNTS = [
    "Нет",
    "Не-а 🙂",
    "Не поймаешь!",
    "Только «Ознакомиться» 💗",
    "Ладно, жми да)",
];

const MAX_DODGES = 5;
let dodgeCount = 0;
let isDodging = false;
let dodgeTimer = null;
let lastNoBtnInteract = 0;
let noBtnPlaceholder = null;

function rectsOverlap(a, b) {
    return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

function resetNoBtn() {
    clearTimeout(dodgeTimer);
    isDodging = false;
    dodgeCount = 0;

    noBtn.textContent = "Нет";
    noBtn.classList.remove("no-btn-fixed", "no-btn-vanish");
    noBtn.style.left = "";
    noBtn.style.top = "";
    noBtn.style.transform = "";
    noBtn.style.opacity = "";
    noBtn.style.pointerEvents = "";

    if (noBtnPlaceholder) {
        noBtnPlaceholder.remove();
        noBtnPlaceholder = null;
    }
}

function vanishNoBtn() {
    noBtn.classList.add("no-btn-vanish");
    noBtn.style.pointerEvents = "none";
    noBtn.style.opacity = "0";
    noBtn.style.transform = "scale(0.2) rotate(15deg)";
}

function dodgeNoBtn(cursorX, cursorY) {
    if (isDodging) return;
    if (mainContent.classList.contains("hidden")) return;
    if (noBtn.classList.contains("no-btn-vanish")) return;

    if (dodgeCount >= MAX_DODGES) {
        vanishNoBtn();
        return;
    }

    isDodging = true;
    clearTimeout(dodgeTimer);
    dodgeTimer = setTimeout(() => {
        isDodging = false;
    }, 320);

    let rect = noBtn.getBoundingClientRect();

    // Первый побег: оставляем невидимый плейсхолдер, чтобы «Ознакомиться» не сдвигалась под палец
    if (!noBtn.classList.contains("no-btn-fixed")) {
        noBtnPlaceholder = document.createElement("span");
        noBtnPlaceholder.className = "no-btn-placeholder";
        noBtnPlaceholder.style.display = "inline-block";
        noBtnPlaceholder.style.width  = rect.width + "px";
        noBtnPlaceholder.style.height = rect.height + "px";
        noBtnPlaceholder.style.flexShrink = "0";
        noBtn.parentNode.insertBefore(noBtnPlaceholder, noBtn);

        noBtn.style.left = rect.left + "px";
        noBtn.style.top  = rect.top + "px";
        noBtn.classList.add("no-btn-fixed");
        rect = noBtn.getBoundingClientRect();
    }

    const { W, H } = getViewport();
    const pad = 24;
    const btnW = rect.width;
    const btnH = rect.height;
    const cx = rect.left + btnW / 2;
    const cy = rect.top  + btnH / 2;

    const startRect = startBtn.getBoundingClientRect();

    let angle;
    if (typeof cursorX === "number" && typeof cursorY === "number") {
        const dx = cx - cursorX;
        const dy = cy - cursorY;
        const base = Math.atan2(dy, dx);
        angle = base + (Math.random() - 0.5) * 1.4;
    } else {
        angle = Math.random() * TAU;
    }

    const jump = 150 + Math.random() * 120;
    let newLeft = cx + Math.cos(angle) * jump - btnW / 2;
    let newTop  = cy + Math.sin(angle) * jump - btnH / 2;

    newLeft = Math.max(pad, Math.min(W - btnW - pad, newLeft));
    newTop  = Math.max(pad, Math.min(H - btnH - pad, newTop));

    // Если вдруг «Нет» прилетела поверх «Ознакомиться» — выбираем другое место
    let attempts = 0;
    while (attempts < 12 && rectsOverlap(
        { left: newLeft, top: newTop, right: newLeft + btnW, bottom: newTop + btnH },
        startRect
    )) {
        angle = Math.random() * TAU;
        newLeft = cx + Math.cos(angle) * jump - btnW / 2;
        newTop  = cy + Math.sin(angle) * jump - btnH / 2;
        newLeft = Math.max(pad, Math.min(W - btnW - pad, newLeft));
        newTop  = Math.max(pad, Math.min(H - btnH - pad, newTop));
        attempts++;
    }

    noBtn.style.left = newLeft + "px";
    noBtn.style.top  = newTop  + "px";

    dodgeCount++;
    noBtn.textContent = NO_TAUNTS[Math.min(dodgeCount, NO_TAUNTS.length - 1)];

    const scale = Math.max(0.72, 1 - dodgeCount * 0.055);
    noBtn.style.transform = `scale(${scale})`;
}

// На компьютере — убегает при приближении мыши.
// На тач-экранах pointerType === 'touch', поэтому hover-логика не мешает касанию.
window.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    if (!noBtn || noBtn.classList.contains("no-btn-vanish")) return;
    if (mainContent.classList.contains("hidden") || isDodging) return;

    const rect = noBtn.getBoundingClientRect();
    const closestX = Math.max(rect.left, Math.min(e.clientX, rect.right));
    const closestY = Math.max(rect.top,  Math.min(e.clientY, rect.bottom));
    const dist = Math.hypot(e.clientX - closestX, e.clientY - closestY);

    if (dist < 55) {
        dodgeNoBtn(e.clientX, e.clientY);
    }
});

noBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    lastNoBtnInteract = Date.now();
    dodgeNoBtn(e.clientX, e.clientY);
});

noBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    lastNoBtnInteract = Date.now();
});

// ═══════════════════════════════════════════════════════════
//  5. RESIZE / МОБИЛЬНЫЙ VIEWPORT / КНОПКИ
// ═══════════════════════════════════════════════════════════
let resizeRaf = null;

function handleResize() {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
        resizeRaf = null;
        resizeBg();
        resizeFx();

        if (isActive) {
            resizeCanvas();
            drawHeart(true);
        }

        if (noBtn.classList.contains("no-btn-fixed") &&
            !noBtn.classList.contains("no-btn-vanish")) {
            const rect = noBtn.getBoundingClientRect();
            const { W, H } = getViewport();
            const pad = 24;
            noBtn.style.left = Math.max(pad, Math.min(W - rect.width  - pad, rect.left)) + "px";
            noBtn.style.top  = Math.max(pad, Math.min(H - rect.height - pad, rect.top))  + "px";
        }
    });
}

window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 150));
if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', handleResize);
}

startBtn.addEventListener('click', (e) => {
    // Защита от «призрачного» клика после нажатия «Нет»
    if (Date.now() - lastNoBtnInteract < 450) {
        e.preventDefault();
        e.stopPropagation();
        return;
    }

    if (isActive) return;

    ensureAudio();

    if (startTimeout) {
        clearTimeout(startTimeout);
        startTimeout = null;
    }

    mainContent.classList.add('hidden');

    startTimeout = setTimeout(() => {
        startTimeout = null;
        if (rafId) cancelAnimationFrame(rafId);
        isActive   = true;
        pulsePhase = 0;
        heartCanvas.style.display = 'block';
        backBtn.classList.add('show');
        resizeCanvas();
        drawHeart(false);
    }, 650);
});

backBtn.addEventListener('click', () => {
    if (startTimeout) {
        clearTimeout(startTimeout);
        startTimeout = null;
    }

    isActive = false;
    if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
    }

    heartCanvas.style.display = 'none';
    ctx.clearRect(0, 0, heartCanvas.width, heartCanvas.height);
    backBtn.classList.remove('show');
    mainContent.classList.remove('hidden');

    if (finalMessage) finalMessage.classList.remove('show');
    resetNoBtn();
});

if (replayBtn) {
    replayBtn.addEventListener('click', () => {
        ensureAudio();
        if (finalMessage) finalMessage.classList.remove('show');
        ctx.clearRect(0, 0, heartCanvas.width, heartCanvas.height);
        isActive = true;
        pulsePhase = 0;
        drawHeart(false);
    });
}
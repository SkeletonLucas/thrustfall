console.log("THRUSTFALL initialized.");

const canvas = document.getElementById("simulation");
const ctx = canvas.getContext("2d");

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    pad.y = canvas.height - 40;
    randomizePad();
    rocket.x = Math.min(rocket.x, canvas.width - 20);
    rocket.x = Math.max(rocket.x, 20);
}
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

// --- Constants ---
const GRAVITY = 60;
const ROTATION_SPEED = 3;
const THRUST_POWER = 140;
const FUEL_BURN = 25;
const LAND_SPEED = 60;
const LAND_ANGLE = 0.26;
const BEST_SPEED_KEY = "thrustfallBestSpeed";
const BEST_SCORE_KEY = "thrustfallBestScore";

// --- Pad ---
const pad = {
    x: canvas.width / 2 - 60,
    y: canvas.height - 40,
    w: 120,
    h: 20
};

// --- Rocket ---
const rocket = {
    x: canvas.width / 2,
    y: 80,
    vx: 0,
    vy: 0,
    angle: 0,
    fuel: 100
};

let state = "ready";
let wind = 0;
let bestSpeed = parseFloat(localStorage.getItem(BEST_SPEED_KEY)) || null;
let bestScore = parseInt(localStorage.getItem(BEST_SCORE_KEY)) || null;
let lastScore = null;
let startTime = 0;
let shakeTime = 0;

// --- Stars ---
const stars = [];
function generateStars() {
    stars.length = 0;
    for (let i = 0; i < 120; i++) {
        stars.push({
            x: Math.random() * canvas.width,
            y: Math.random() * (canvas.height - 60),
            r: Math.random() * 1.5 + 0.5,
            baseAlpha: Math.random() * 0.5 + 0.2,
            phase: Math.random() * Math.PI * 2
        });
    }
}
generateStars();

// --- Explosion particles ---
const explosionParticles = [];

function spawnExplosion(x, y) {
    for (let i = 0; i < 40; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 40 + Math.random() * 160;
        explosionParticles.push({
            x, y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1.0,
            radius: 2 + Math.random() * 3
        });
    }
}

function updateExplosion(dt) {
    for (let i = explosionParticles.length - 1; i >= 0; i--) {
        const p = explosionParticles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += GRAVITY * dt;
        p.life -= dt;
        if (p.life <= 0) explosionParticles.splice(i, 1);
    }
}

function drawExplosion() {
    for (const p of explosionParticles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 159, 67, ${Math.max(0, p.life)})`;
        ctx.fill();
    }
}

// --- Audio ---
let audioCtx = null;
let thrustBuffer = null;
let thrustSource = null;

function initAudio() {
    if (audioCtx) {
        if (audioCtx.state === "suspended") audioCtx.resume();
        return;
    }
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    loadThrustSound();
}

async function loadThrustSound() {
    try {
        const response = await fetch("assets/thruster.ogg");
        const arrayBuffer = await response.arrayBuffer();
        thrustBuffer = await audioCtx.decodeAudioData(arrayBuffer);

        if (keys.thrust && rocket.fuel > 0 && !thrustSource) {
            startThrustSound();
        }
    } catch (err) {
        console.warn("Thruster sound failed to load:", err);
    }
}

function startThrustSound() {
    if (rocket.fuel <= 0) return;
    if (!audioCtx || !thrustBuffer) return;
    if (thrustSource) return;

    thrustSource = audioCtx.createBufferSource();
    thrustSource.buffer = thrustBuffer;
    thrustSource.loop = true;
    thrustSource.connect(audioCtx.destination);
    thrustSource.start();
}

function stopThrustSound() {
    if (!thrustSource) return;
    thrustSource.stop();
    thrustSource.disconnect();
    thrustSource = null;
}

// --- Input ---
const keys = { left: false, right: false, thrust: false };

window.addEventListener("keydown", (e) => {
    if (state === "ready") return;
    initAudio();
    if (e.key === "ArrowLeft" || e.key === "a") keys.left = true;
    if (e.key === "ArrowRight" || e.key === "d") keys.right = true;
    if (e.key === "ArrowUp" || e.key === "w" || e.key === " ") {
        keys.thrust = true;
        if (rocket.fuel > 0) startThrustSound();
    }
    if (e.key === "r") resetGame();
});

window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d") keys.right = false;
    if (e.key === "ArrowUp" || e.key === "w" || e.key === " ") {
        keys.thrust = false;
        stopThrustSound();
    }
});

window.addEventListener("blur", () => {
    keys.left = false;
    keys.right = false;
    keys.thrust = false;
    stopThrustSound();
});

window.addEventListener("resize", () => {
    resizeCanvas();
    generateStars();
});

function handleStart() {
    initAudio();
    if (state === "ready") {
        state = "playing";
        startTime = performance.now();
    }
}

canvas.addEventListener("mousedown", handleStart);
canvas.addEventListener("touchstart", handleStart);

// --- Pad randomization ---
function randomizePad() {
    pad.x = 80 + Math.random() * (canvas.width - 160 - pad.w);
}

// --- Score ---
function calculateScore(landingTime) {
    const fuelLeft = rocket.fuel;
    const windAbs = Math.abs(wind);
    const padCenter = pad.x + pad.w / 2;
    const offset = Math.abs(rocket.x - padCenter);
    const centerFactor = Math.max(0, 1 - offset / (pad.w / 2));

    const base = 1000;
    const fuelBonus = fuelLeft * 5;
    const timeBonus = Math.max(0, 30 - landingTime) * 20;
    const centerBonus = centerFactor * 300;
    const windPenalty = windAbs * 8;

    return Math.round(base + fuelBonus + timeBonus + centerBonus - windPenalty);
}

// --- Reset ---
function resetGame() {
    rocket.x = canvas.width / 2;
    rocket.y = 80;
    rocket.vx = 0;
    rocket.vy = 0;
    rocket.angle = 0;
    rocket.fuel = 100;
    wind = (Math.random() * 2 - 1) * 30;
    state = "ready";
    lastScore = null;
    randomizePad();
    explosionParticles.length = 0;
    stopThrustSound();
}

// --- Physics ---
function update(dt) {
    if (state === "playing") {
        if (keys.left) rocket.angle -= ROTATION_SPEED * dt;
        if (keys.right) rocket.angle += ROTATION_SPEED * dt;

        if (keys.thrust && rocket.fuel > 0) {
            rocket.vx += Math.sin(rocket.angle) * THRUST_POWER * dt;
            rocket.vy += -Math.cos(rocket.angle) * THRUST_POWER * dt;
            rocket.fuel = Math.max(0, rocket.fuel - FUEL_BURN * dt);

            if (rocket.fuel <= 0) {
                stopThrustSound();
            }
        }

        rocket.vy += GRAVITY * dt;
        rocket.vx += wind * dt;

        rocket.x += rocket.vx * dt;
        rocket.y += rocket.vy * dt;

        checkLanding();
    }

    updateExplosion(dt);

    if (shakeTime > 0) {
        shakeTime -= dt;
        if (shakeTime < 0) shakeTime = 0;
    }
}

function checkLanding() {
    const bottom = rocket.y + 18;

    if (bottom >= pad.y && rocket.x > pad.x && rocket.x < pad.x + pad.w) {
        const speed = Math.sqrt(rocket.vx * rocket.vx + rocket.vy * rocket.vy);
        const upright = Math.abs(rocket.angle) < LAND_ANGLE;
        if (speed < LAND_SPEED && upright) {
            state = "landed";
            const landingTime = (performance.now() - startTime) / 1000;
            lastScore = calculateScore(landingTime);

            if (bestSpeed === null || speed < bestSpeed) {
                bestSpeed = speed;
                localStorage.setItem(BEST_SPEED_KEY, speed.toFixed(2));
            }
            if (bestScore === null || lastScore > bestScore) {
                bestScore = lastScore;
                localStorage.setItem(BEST_SCORE_KEY, bestScore);
            }
        } else {
            state = "crashed";
            spawnExplosion(rocket.x, rocket.y);
            stopThrustSound();
            shakeTime = 0.25;
        }
        return;
    }

    if (bottom >= canvas.height) {
        state = "crashed";
        spawnExplosion(rocket.x, rocket.y);
        stopThrustSound();
        shakeTime = 0.25;
        return;
    }

    if (rocket.x < 0 || rocket.x > canvas.width) {
        state = "crashed";
        spawnExplosion(rocket.x, rocket.y);
        stopThrustSound();
        shakeTime = 0.25;
    }
}

// --- Drawing ---
function drawStars(time) {
    for (const s of stars) {
        const alpha = s.baseAlpha + Math.sin(time * 0.002 + s.phase) * 0.25;
        const clamped = Math.max(0.05, Math.min(0.9, alpha));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${clamped})`;
        ctx.fill();
    }
}

function drawGround(time) {
    ctx.fillStyle = "#1a1a2e";
    ctx.fillRect(0, canvas.height - 20, canvas.width, 20);

    const pulse = 0.75 + Math.sin(time * 0.006) * 0.25;
    ctx.fillStyle = `rgba(74, 222, 128, ${pulse})`;
    ctx.fillRect(pad.x, pad.y, pad.w, pad.h);
}

function drawRocket() {
    if (state === "crashed") return;

    ctx.save();
    ctx.translate(rocket.x, rocket.y);
    ctx.rotate(rocket.angle);

    if (keys.thrust && rocket.fuel > 0 && state === "playing") {
        const flicker = 6 + Math.random() * 10;

        ctx.beginPath();
        ctx.moveTo(-7, 14);
        ctx.lineTo(0, 30 + flicker);
        ctx.lineTo(7, 14);
        ctx.closePath();
        ctx.fillStyle = "#FF9F43";
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(-4, 14);
        ctx.lineTo(0, 22 + flicker * 0.6);
        ctx.lineTo(4, 14);
        ctx.closePath();
        ctx.fillStyle = "#FFE066";
        ctx.fill();
    }

    const distToPad = rocket.y - pad.y;
    if (distToPad < 120 && distToPad > 0 && state === "playing") {
        const deploy = 1 - Math.max(0, distToPad) / 120;

        ctx.strokeStyle = "#5a5a8a";
        ctx.lineWidth = 2;

        ctx.beginPath();
        ctx.moveTo(-7, 12);
        ctx.lineTo(-7 - deploy * 8, 16 + deploy * 4);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(7, 12);
        ctx.lineTo(7 + deploy * 8, 16 + deploy * 4);
        ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(-7, 12);
    ctx.lineTo(7, 12);
    ctx.lineTo(9, 16);
    ctx.lineTo(-9, 16);
    ctx.closePath();
    ctx.fillStyle = "#4a4a6a";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-9, 2);
    ctx.lineTo(-17, 14);
    ctx.lineTo(-9, 12);
    ctx.closePath();
    ctx.fillStyle = "#5a5a8a";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(9, 2);
    ctx.lineTo(17, 14);
    ctx.lineTo(9, 12);
    ctx.closePath();
    ctx.fillStyle = "#5a5a8a";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-9, -10);
    ctx.quadraticCurveTo(-9, -20, 0, -20);
    ctx.quadraticCurveTo(9, -20, 9, -10);
    ctx.lineTo(9, 12);
    ctx.lineTo(-9, 12);
    ctx.closePath();
    ctx.fillStyle = "#7C9CFF";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-6, -10);
    ctx.quadraticCurveTo(-6, -17, -2, -18);
    ctx.lineTo(-2, 10);
    ctx.lineTo(-6, 10);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, -8, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = "#0a0a1f";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(-1, -9, 1.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.fill();

    ctx.restore();
}

function drawHUD() {
    if (state === "ready") {
        ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = "#7C9CFF";
        ctx.font = "32px monospace";
        ctx.textAlign = "center";
        ctx.fillText("THRUSTFALL", canvas.width / 2, canvas.height / 2 - 40);

        ctx.font = "18px monospace";
        ctx.fillStyle = "#ffffff";
        ctx.fillText("CLICK TO LAUNCH", canvas.width / 2, canvas.height / 2 + 10);

        ctx.font = "14px monospace";
        ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
        ctx.fillText("A/D rotate · W thrust · R restart", canvas.width / 2, canvas.height / 2 + 50);

        ctx.textAlign = "left";
        return;
    }

    const speed = Math.sqrt(rocket.vx * rocket.vx + rocket.vy * rocket.vy);

    ctx.fillStyle = "#7C9CFF";
    ctx.font = "16px monospace";
    ctx.fillText(`FUEL: ${Math.round(rocket.fuel)}`, 20, 30);
    ctx.fillText(`SPEED: ${Math.round(speed)}`, 20, 52);
    ctx.fillText(`WIND: ${wind.toFixed(1)}`, 20, 74);

    if (bestSpeed !== null) {
        ctx.fillStyle = "#4ADE80";
        ctx.fillText(`BEST SPEED: ${Math.round(bestSpeed)}`, 20, 96);
    }
    if (bestScore !== null) {
        ctx.fillStyle = "#4ADE80";
        ctx.fillText(`BEST SCORE: ${bestScore}`, 20, 118);
    }

    if (state === "landed") {
        ctx.fillStyle = "#4ADE80";
        ctx.font = "32px monospace";
        ctx.textAlign = "center";
        ctx.fillText("LANDED", canvas.width / 2, canvas.height / 2 - 40);

        ctx.font = "20px monospace";
        ctx.fillStyle = "#ffffff";
        ctx.fillText(`SCORE: ${lastScore}`, canvas.width / 2, canvas.height / 2);

        ctx.font = "14px monospace";
        ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
        ctx.fillText(`BEST: ${bestScore}`, canvas.width / 2, canvas.height / 2 + 30);
        ctx.fillText("Press R to restart", canvas.width / 2, canvas.height / 2 + 60);
        ctx.textAlign = "left";
    } else if (state === "crashed") {
        ctx.fillStyle = "#FF6B6B";
        ctx.font = "32px monospace";
        ctx.textAlign = "center";
        ctx.fillText("CRASHED", canvas.width / 2, canvas.height / 2 - 40);
        ctx.font = "14px monospace";
        ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
        ctx.fillText("Press R to restart", canvas.width / 2, canvas.height / 2);
        ctx.textAlign = "left";
    }
}

// --- Loop ---
let lastTime = 0;

function animate(currentTime) {
    if (lastTime === 0) {
        lastTime = currentTime;
        requestAnimationFrame(animate);
        return;
    }

    const dt = Math.min((currentTime - lastTime) / 1000, 0.1);
    lastTime = currentTime;

    update(dt);

    ctx.fillStyle = "#0a0a0f";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let shakeX = 0, shakeY = 0;
    if (shakeTime > 0) {
        const intensity = shakeTime * 40;
        shakeX = (Math.random() - 0.5) * intensity;
        shakeY = (Math.random() - 0.5) * intensity;
    }

    ctx.save();
    ctx.translate(shakeX, shakeY);

    drawStars(currentTime);
    drawGround(currentTime);
    drawRocket();
    drawExplosion();

    ctx.restore();

    drawHUD();

    requestAnimationFrame(animate);
}

randomizePad();
requestAnimationFrame(animate);
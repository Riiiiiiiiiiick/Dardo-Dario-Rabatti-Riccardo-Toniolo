const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const sheet = document.getElementById("sheet");
const phraseEl = document.getElementById("phrase");
const heightEl = document.getElementById("heightValue");

const TARGET_TEXT = "77 cani U";

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];

// Doppia soglia (isteresi):
// sotto 0.45 -> stato ALTO (0: "Unica 77"), sopra 0.55 -> stato BASSO (1: "77 cani U")
const UP_THRESHOLD = 0.45;
const DOWN_THRESHOLD = 0.55;

let detector;
let letterData = [];
let targetState = 0;    // 0 = su ("Unica 77"), 1 = giù ("77 cani U")
let smoothProgress = 0;

function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}

function easeInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function drawHand(points) {
  ctx.strokeStyle = "white";
  ctx.lineWidth = 2;
  for (const bone of BONES) {
    const start = points[bone[0]];
    const end = points[bone[1]];
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  }

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    ctx.fillStyle = "red";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "lime";
  ctx.beginPath();
  ctx.arc(points[9].x, points[9].y, 6, 0, Math.PI * 2);
  ctx.fill();
}

function renderLettersInto(container, text) {
  container.innerHTML = "";
  const tokens = text.split(/(\s+)/);

  for (const token of tokens) {
    if (/^\s+$/.test(token)) {
      container.appendChild(document.createTextNode(" "));
    } else {
      const wordSpan = document.createElement("span");
      wordSpan.className = "word";

      for (const char of token) {
        const letterSpan = document.createElement("span");
        letterSpan.className = "letter";
        letterSpan.textContent = char;
        wordSpan.appendChild(letterSpan);
      }

      container.appendChild(wordSpan);
    }
  }
}

function setupLetters() {
  const rawText = phraseEl.dataset.originalText || phraseEl.textContent.trim();
  phraseEl.dataset.originalText = rawText;

  // 1. Renderizza "Unica 77" centrato in alto
  renderLettersInto(phraseEl, rawText);

  // 2. Renderizza il riferimento invisibile "77 cani U" centrato in basso
  let ghostEl = sheet.querySelector(".target-phrase");
  if (!ghostEl) {
    ghostEl = document.createElement("div");
    ghostEl.className = "target-phrase";
    sheet.appendChild(ghostEl);
  }
  renderLettersInto(ghostEl, TARGET_TEXT);

  const sourceSpans = Array.from(phraseEl.querySelectorAll(".letter"));
  const targetSpans = Array.from(ghostEl.querySelectorAll(".letter"));
  const usedTargetIndices = new Set();

  letterData = sourceSpans.map((srcEl, index) => {
    const char = srcEl.textContent;
    const srcRect = srcEl.getBoundingClientRect();

    let matchIndex = targetSpans.findIndex(
      (tEl, idx) => !usedTargetIndices.has(idx) && tEl.textContent === char
    );

    if (matchIndex === -1) {
      matchIndex = index;
    }
    usedTargetIndices.add(matchIndex);

    const dstRect = targetSpans[matchIndex].getBoundingClientRect();

    return {
      el: srcEl,
      targetX: dstRect.left - srcRect.left,
      targetY: dstRect.top - srcRect.top,
      midRot: (Math.random() - 0.5) * 50,
      delay: Math.random() * 0.18,
    };
  });
}

async function detect() {
  const hands = await detector.estimateHands(video, { flipHorizontal: false });
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (hands.length > 0) {
    const points = hands[0].keypoints;
    const normalizedY = points[9].y / video.videoHeight;

    if (normalizedY > DOWN_THRESHOLD) {
      targetState = 1;
    } else if (normalizedY < UP_THRESHOLD) {
      targetState = 0;
    }

    heightEl.textContent = `State: ${targetState === 1 ? "DOWN" : "UP"} (${normalizedY.toFixed(2)})`;
    drawHand(points);
  } else {
    heightEl.textContent = `State: ${targetState === 1 ? "DOWN" : "UP"} (-)`;
  }

  const speed = 0.035;
  if (smoothProgress < targetState) {
    smoothProgress = Math.min(targetState, smoothProgress + speed);
  } else if (smoothProgress > targetState) {
    smoothProgress = Math.max(targetState, smoothProgress - speed);
  }

  for (const item of letterData) {
    const localT = map(smoothProgress, item.delay, 1, 0, 1);
    const eased = easeInOut(localT);

    const x = item.targetX * eased;
    const y = item.targetY * eased;
    const rot = item.midRot * Math.sin(Math.PI * eased);

    item.el.style.transform = `translate(${x}px, ${y}px) rotate(${rot}deg)`;
  }

  requestAnimationFrame(detect);
}

async function start() {
  await document.fonts.ready;
  setupLetters();
  window.addEventListener("resize", setupLetters);

  try {
    await tf.setBackend("webgl");
    await tf.ready();

    detector = await handPoseDetection.createDetector(
      handPoseDetection.SupportedModels.MediaPipeHands,
      {
        runtime: "mediapipe",
        solutionPath: "https://cdn.jsdelivr.net/npm/@mediapipe/hands",
        modelType: "full",
        maxHands: 1,
      },
    );

    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
    video.addEventListener("loadeddata", () => {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      detect();
    });
  } catch (error) {
    heightEl.textContent = "Error: " + error.message;
  }
}

start();
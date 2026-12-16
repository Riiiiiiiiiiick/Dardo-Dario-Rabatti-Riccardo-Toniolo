// script per rilevare la distanza tra pollice e indice e applicarla a un glifo

//video e canvas per il rilevamento della mano
const video = document.getElementById("webcam");
const valueEl = document.getElementById("value");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");

const MIN_OPEN = 0.20;
const MAX_OPEN = 1.15;

const AXIS_NAME = "wght";
const MIN_AXIS = 100;
const MAX_AXIS = 900;

const MANO_SINISTRA = "Right";
const MANO_DESTRA = "Left";

const glyphsW = document.querySelectorAll(".cellW .glyph");
const glyphsB = document.querySelectorAll(".cellB .glyph");

// variabile per memorizzare lo stato corrente della distanza tra pollice e indice
let detector = null;

function dist(p, q) {
  return Math.hypot(p.x - q.x, p.y - q.y);
}

function mapRange(value, inMin, inMax, outMin, outMax) {
  const clamped = Math.max(inMin, Math.min(inMax, value));
  return outMin + ((clamped - inMin) / (inMax - inMin)) * (outMax - outMin);
}

// le ossa del dito: coppie di punti da collegare
const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];

// disegna la mano sul canvas, con linee tra le ossa e punti sulle articolazioni
function drawHand(k, color) {
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  BONES.forEach(([a, b]) => {
    ctx.beginPath();
    ctx.moveTo(k[a].x, k[a].y);
    ctx.lineTo(k[b].x, k[b].y);
    ctx.stroke();
  });

  ctx.fillStyle = "#f00";
  ctx.font = "10px Helvetica, Arial, sans-serif";
  k.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(-1, 1);
    ctx.fillStyle = "#0f0";
    ctx.fillText(i, 5, -5);
    ctx.restore();
  });

  // linea verde tra pollice e indice
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(k[4].x, k[4].y);
  ctx.lineTo(k[8].x, k[8].y);
  ctx.stroke();
}

// rileva la mano e aggiorna lo stato della distanza tra pollice e indice
async function detect() {
// stima le mani presenti nel video
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const hands = await detector.estimateHands(video, { flipHorizontal: false })

  let statusText = [];

  for (const hand of hands) {
    const k = hand.keypoints;
    const handSize = dist(k[0], k[9]);
    if (handSize === 0) continue;

    const open = dist(k[4], k[8]) / handSize;
    const axisValue = Math.round(mapRange(open, MIN_OPEN, MAX_OPEN, MIN_AXIS, MAX_AXIS));

  if (hand.handedness === MANO_SINISTRA) {
      glyphsW.forEach((glyph) => {
        glyph.style.fontVariationSettings = `"${AXIS_NAME}" ${axisValue}`;
      });
      statusText.push(`Sx (.cellW): ${axisValue}`);
      drawHand(k, "#00ffff");
    }

  if (hand.handedness === MANO_DESTRA) {
      glyphsB.forEach((glyph) => {
        glyph.style.fontVariationSettings = `"${AXIS_NAME}" ${axisValue}`;
      });
      statusText.push(`Dx (.cellB): ${axisValue}`);
      drawHand(k, "#ff00ff");
    }
  }

  valueEl.textContent = statusText.length > 0 ? statusText.join(" | ") : "Mostra le mani alla camera";

  requestAnimationFrame(detect);
}
 
// inizializzazione del video e del canvas, e avvio del rilevamento della mano
async function init() {
  try {
    await tf.setBackend("webgl");
    await tf.ready();
    detector = await handPoseDetection.createDetector(
      handPoseDetection.SupportedModels.MediaPipeHands,
      {
        runtime: "mediapipe",
        solutionPath: "https://cdn.jsdelivr.net/npm/@mediapipe/hands",
        modelType: "full",
        maxHands: 2,
      }
    );
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 480 }, height: { ideal: 360 }, facingMode: "user" },
    });
    video.addEventListener("loadeddata", () => {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      detect();
    });
  } catch (e) {
    valueEl.textContent = "Error: " + e.message;
  }
}

init();
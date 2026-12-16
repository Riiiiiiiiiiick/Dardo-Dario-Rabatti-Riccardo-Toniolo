const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const italicEl = document.getElementById("italicValue");
const weightEl = document.getElementById("weightValue");

const gridEl = document.querySelector(".gridOut");
const COLS = 16;
const ROWS = 24;

let detector;

let smoothNoseX = 0.5;
let smoothNoseY = 0.5;
let smoothStrength = 0;

// trasforma un numero da un intervallo (a, b) a un altro (c, d), restando dentro c-d
function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}

function drawFace(points) {
  ctx.fillStyle = "red";
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "lime";
  ctx.beginPath();
  ctx.arc(points[1].x, points[1].y, 10, 0, Math.PI * 2);
  ctx.fill();
}

function distortGrid2D(targetX, targetY, strength) {
  const peakExtra = strength * 7;
  const falloffRate = 1.15;
  const colTracks = [];

  for (let c = 0; c < COLS; c++) {
    const colCenter = (c + 0.5) / COLS;
    const colDist = Math.abs(colCenter - targetX) * COLS;
    const decay = Math.pow(0.5, colDist * falloffRate);
    const weight = 1 + peakExtra * decay;
    colTracks.push(`${weight.toFixed(3)}fr`);
  }
  const rowTracks = [];

  for (let r = 0; r < ROWS; r++) {
    const rowCenter = (r + 0.5) / ROWS;
    const rowDist = Math.abs(rowCenter - targetY) * ROWS;
    const decay = Math.pow(0.5, rowDist * falloffRate);
    const weight = 1 + peakExtra * decay;
    rowTracks.push(`${weight.toFixed(3)}fr`);
  }

  gridEl.style.gridTemplateColumns = colTracks.join(" ");
  gridEl.style.gridTemplateRows = rowTracks.join(" ");
}

async function detect() {
  const faces = await detector.estimateFaces(video, { flipHorizontal: false });

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (faces.length > 0) {
    const points = faces[0].keypoints;
    const nose = points[1];

    const rawX = map(nose.x, 0, canvas.width, 1, 0);
    const rawY = map(nose.y, 0, canvas.height, 0, 1);

    const leftEye = points[33];
    const rightEye = points[263];
    const leftDist = Math.hypot(leftEye.x - nose.x, leftEye.y - nose.y);
    const rightDist = Math.hypot(rightEye.x - nose.x, rightEye.y - nose.y);
    const faceSize = ((leftDist + rightDist) / 2) / canvas.height;
    const rawStrength = map(faceSize, 0.06, 0.22, 0.1, 1.0);

    smoothNoseX += (rawX - smoothNoseX) * 0.25;
    smoothNoseY += (rawY - smoothNoseY) * 0.25;
    smoothStrength += (rawStrength - smoothStrength) * 0.2;

    italicEl.textContent = `Nose X/Y: ${smoothNoseX.toFixed(2)}, ${smoothNoseY.toFixed(2)}`;
    weightEl.textContent = `Proximity: ${Math.round(smoothStrength * 100)}% (${faceSize.toFixed(2)})`;

    drawFace(points);
  } else {
    smoothStrength += (0 - smoothStrength) * 0.1;
    italicEl.textContent = "Nose: no face";
    weightEl.textContent = "Proximity: 0%";
  }

  distortGrid2D(smoothNoseX, smoothNoseY, smoothStrength);

  requestAnimationFrame(detect);
}

async function start() {
  try {
    await tf.setBackend("webgl");
    await tf.ready();

    detector = await faceLandmarksDetection.createDetector(
      faceLandmarksDetection.SupportedModels.MediaPipeFaceMesh,
      {
        runtime: "mediapipe",
        solutionPath: "https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh",
        maxFaces: 1,
      },
    );

    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
    video.addEventListener("loadeddata", () => {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      detect();
    });
  } catch (error) {
    italicEl.textContent = "Error: " + error.message;
  }
}

start();
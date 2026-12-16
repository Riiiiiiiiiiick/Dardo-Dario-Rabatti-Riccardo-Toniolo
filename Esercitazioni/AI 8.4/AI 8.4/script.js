const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const cells = document.querySelectorAll(".cell");
const angleEl = document.getElementById("angleValue");
const visibilityEl = document.getElementById("visibilityValue");

// il modello guarda l'immagine non specchiata, quindi destra e sinistra sono invertite:
const ANGLE_HAND = "Right";      // la tua mano sinistra (pollice-indice -> inclinazione)
const VISIBILITY_HAND = "Left";  // la tua mano destra (pollice-mignolo -> visibilità)

// soglia di apertura pollice-mignolo: i quadrati appaiono solo con la mano ben aperta
const OPEN_THRESHOLD = 0.95;

// angolo massimo di inclinazione (in gradi) per ciascuna delle 6 celle:
// [alto-sx, alto-dx, centro-sx, centro-dx, basso-sx, basso-dx]
const MAX_ANGLES = [0, 3, 6, 9, 12, 15];

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];

let detector;

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}

function drawHand(points, handedness) {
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

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(-1, 1);
    ctx.fillStyle = "lime";
    ctx.font = "10px Helvetica";
    ctx.fillText(i, 5, -5);
    ctx.restore();
  }

  // linea verde sul controllo attivo per ciascuna mano
  ctx.strokeStyle = "lime";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(points[4].x, points[4].y); // punta del pollice

  if (handedness === ANGLE_HAND) {
    ctx.lineTo(points[8].x, points[8].y);  // punta dell'indice
  } else if (handedness === VISIBILITY_HAND) {
    ctx.lineTo(points[20].x, points[20].y); // punta del mignolo
  }

  ctx.stroke();
}

async function detect() {
  const hands = await detector.estimateHands(video, { flipHorizontal: false });

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  angleEl.textContent = "Angle: -";
  visibilityEl.textContent = "Cells: -";

  for (const hand of hands) {
    const points = hand.keypoints;
    const handSize = distance(points[0], points[9]);

    // Mano sinistra: inclinazione differenziata per cella [0°, 5°, 10°, 10°, 15°, 15°]
    if (hand.handedness === ANGLE_HAND) {
      const open = distance(points[4], points[8]) / handSize;

      cells.forEach((cell, index) => {
        const maxAngle = MAX_ANGLES[index] ?? 0;
        const angle = map(open, 0.15, 1.2, 0, maxAngle);
        cell.style.transform = `rotate(${angle}deg)`;
      });

      const currentMax = Math.round(map(open, 0.15, 1.2, 0, 15));
      angleEl.textContent = `Max Angle: ${currentMax}° (${open.toFixed(2)})`;
    }

    // Mano destra: apparizione/scomparsa in base a pollice (4) e mignolo (20)
  // Mano destra: blocchi bianchi + testo nero a mano aperta; blocchi spariti + testo bianco a mano chiusa
  if (hand.handedness === VISIBILITY_HAND) {
    const openMignolo = distance(points[4], points[20]) / handSize;
    const isOpen = openMignolo > OPEN_THRESHOLD;

    cells.forEach((cell) => {
      cell.style.backgroundColor = isOpen ? "#ffffff" : "transparent";
      cell.style.color = isOpen ? "#000000" : "#ffffff";
      cell.style.borderColor = isOpen ? "transparent" : "#ffffff";
    })

    visibilityEl.textContent = `Blocks: ${isOpen ? "Visible" : "Hidden"} (${openMignolo.toFixed(2)})`;
  }

    drawHand(points, hand.handedness);
  }

  requestAnimationFrame(detect);
}

async function start() {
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
      },
    );

    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
    video.addEventListener("loadeddata", () => {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      detect();
    });
  } catch (error) {
    angleEl.textContent = "Error: " + error.message;
  }
}

start();
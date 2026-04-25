export const GESTURES = {
  ROCK: 'rock',
  PAPER: 'paper',
  SCISSORS: 'scissors'
};

export const GESTURE_NAMES = {
  [GESTURES.ROCK]: '石头',
  [GESTURES.PAPER]: '布',
  [GESTURES.SCISSORS]: '剪刀'
};

export const GESTURE_EMOJIS = {
  [GESTURES.ROCK]: '✊',
  [GESTURES.PAPER]: '🖐️',
  [GESTURES.SCISSORS]: '✌️'
};

function getDistance(point1, point2) {
  return Math.sqrt(
    Math.pow(point1.x - point2.x, 2) +
    Math.pow(point1.y - point2.y, 2) +
    Math.pow(point1.z - point2.z, 2)
  );
}

function isFingerExtended(landmarks, fingerTip, fingerPIP, fingerMCP, wrist) {
  const tipToWrist = getDistance(landmarks[fingerTip], landmarks[wrist]);
  const pipToWrist = getDistance(landmarks[fingerPIP], landmarks[wrist]);
  const mcpToWrist = getDistance(landmarks[fingerMCP], landmarks[wrist]);
  
  return tipToWrist > pipToWrist && pipToWrist > mcpToWrist;
}

export function detectGesture(landmarks) {
  if (!landmarks || landmarks.length < 21) {
    return null;
  }

  const fingerStates = {
    thumb: false,
    index: false,
    middle: false,
    ring: false,
    pinky: false
  };

  fingerStates.thumb = isFingerExtended(landmarks, 4, 3, 2, 0);
  fingerStates.index = isFingerExtended(landmarks, 8, 6, 5, 0);
  fingerStates.middle = isFingerExtended(landmarks, 12, 10, 9, 0);
  fingerStates.ring = isFingerExtended(landmarks, 16, 14, 13, 0);
  fingerStates.pinky = isFingerExtended(landmarks, 20, 18, 17, 0);

  const extendedCount = Object.values(fingerStates).filter(v => v).length;

  if (extendedCount === 0) {
    return GESTURES.ROCK;
  }

  if (extendedCount >= 4) {
    return GESTURES.PAPER;
  }

  if (extendedCount === 2 && fingerStates.index && fingerStates.middle) {
    return GESTURES.SCISSORS;
  }

  if (extendedCount === 1 && fingerStates.index) {
    return GESTURES.SCISSORS;
  }

  return null;
}

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17]
];

export function drawHandSkeleton(ctx, landmarks, width, height) {
  if (!landmarks || landmarks.length === 0) return;

  const scaleX = width;
  const scaleY = height;

  ctx.strokeStyle = '#00FF00';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';

  HAND_CONNECTIONS.forEach(([start, end]) => {
    const startPoint = landmarks[start];
    const endPoint = landmarks[end];
    
    if (startPoint && endPoint) {
      ctx.beginPath();
      ctx.moveTo(startPoint.x * scaleX, startPoint.y * scaleY);
      ctx.lineTo(endPoint.x * scaleX, endPoint.y * scaleY);
      ctx.stroke();
    }
  });

  ctx.fillStyle = '#FF0000';
  landmarks.forEach((point, index) => {
    ctx.beginPath();
    ctx.arc(point.x * scaleX, point.y * scaleY, 5, 0, 2 * Math.PI);
    ctx.fill();
  });

  const fingerTips = [4, 8, 12, 16, 20];
  fingerTips.forEach((tipIndex) => {
    const point = landmarks[tipIndex];
    if (point) {
      ctx.fillStyle = '#FFFF00';
      ctx.beginPath();
      ctx.arc(point.x * scaleX, point.y * scaleY, 7, 0, 2 * Math.PI);
      ctx.fill();
    }
  });
}

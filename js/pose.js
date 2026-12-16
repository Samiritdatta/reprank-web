// Loads the MediaPipe Pose Landmarker. The files are bundled (web/vendor/mediapipe, filled by
// scripts/fetch_mediapipe.sh), so the Android app works offline; without them it uses the public CDN.
// Uses the full model when it is there and the phone is fast enough, otherwise the lite model.

export const MEDIAPIPE_VERSION = '0.10.14';
const LOCAL = new URL('../vendor/mediapipe/', import.meta.url).href;
const CDN = {
  bundle: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/vision_bundle.mjs`,
  wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`,
};
const cdnModel = (m) => `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${m}/float16/latest/pose_landmarker_${m}.task`;
const SLOW_MS = 120; // the full model taking longer than this per frame: switch to the lite one

let enginePromise = null;

async function exists(url) {
  try {
    const r = await fetch(url, { method: 'HEAD' });
    return r.ok;
  } catch (e) {
    return false;
  }
}

async function build() {
  // Test hook: browser tests inject a fake engine.
  if (typeof window !== 'undefined' && window.__REPRANK_TEST_POSE__) return window.__REPRANK_TEST_POSE__;

  const [localLite, localFull] = await Promise.all([exists(`${LOCAL}pose_landmarker_lite.task`), exists(`${LOCAL}pose_landmarker_full.task`)]);
  const vision = await import(/* @vite-ignore */ localLite ? `${LOCAL}vision_bundle.mjs` : CDN.bundle);
  const fileset = await vision.FilesetResolver.forVisionTasks(localLite ? `${LOCAL}wasm` : CDN.wasm);
  // Lower presence and tracking thresholds keep following the person through hard frames (lying low,
  // hands hidden). The rep counter copes with the extra uncertainty.
  const options = (modelAssetPath, delegate) => ({
    baseOptions: { modelAssetPath, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.3,
    minTrackingConfidence: 0.3,
  });
  const make = async (path) => {
    try {
      return await vision.PoseLandmarker.createFromOptions(fileset, options(path, 'GPU'));
    } catch (e) {
      console.warn('GPU pose tracking unavailable, using CPU', e);
      return vision.PoseLandmarker.createFromOptions(fileset, options(path, 'CPU'));
    }
  };
  const litePath = localLite ? `${LOCAL}pose_landmarker_lite.task` : cdnModel('lite');
  const fullPath = localFull ? `${LOCAL}pose_landmarker_full.task` : cdnModel('full');

  // The full model is much better at floor exercises (push-ups, planks, sit-ups); lite is the fallback.
  let landmarker = null;
  let model = 'lite';
  try {
    landmarker = await make(fullPath);
    model = 'full';
  } catch (e) {
    console.warn('Full pose model unavailable, using lite', e);
  }
  if (!landmarker) landmarker = await make(litePath);

  let lastTs = 0;
  let frames = 0;
  let slowMs = 0;
  let switching = false;
  return {
    source: localLite ? 'bundled' : 'cdn',
    get model() { return model; },
    detect(video, nowMs) {
      const ts = Math.max(lastTs + 1, Math.round(nowMs));
      lastTs = ts;
      const t0 = performance.now();
      const result = landmarker.detectForVideo(video, ts);
      const took = performance.now() - t0;
      if (model === 'full' && !switching) {
        frames++;
        if (frames > 10) slowMs += took; // skip warm-up frames
        if (frames === 50 && slowMs / 40 > SLOW_MS) {
          switching = true;
          make(litePath).then((lite) => {
            const old = landmarker;
            landmarker = lite;
            model = 'lite';
            try { old.close(); } catch (e) { /* ignore */ }
          }).catch(() => {});
        }
      }
      return result && result.landmarks && result.landmarks[0] ? result.landmarks[0] : null;
    },
  };
}

export function getPoseEngine() {
  if (!enginePromise) {
    enginePromise = build().catch((e) => {
      enginePromise = null;
      throw e;
    });
  }
  return enginePromise;
}

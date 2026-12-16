// Loads the MediaPipe Pose Landmarker. In the Android app the files are bundled in the APK
// (web/vendor/mediapipe, filled by scripts/fetch_mediapipe.sh), so it works offline.
// In a plain browser it falls back to the public CDN.

export const MEDIAPIPE_VERSION = '0.10.14';
const LOCAL = new URL('../vendor/mediapipe/', import.meta.url).href;
const CDN = {
  bundle: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/vision_bundle.mjs`,
  wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`,
  model: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
};

let enginePromise = null;

async function localAvailable() {
  try {
    const r = await fetch(`${LOCAL}pose_landmarker_lite.task`, { method: 'HEAD' });
    return r.ok;
  } catch (e) {
    return false;
  }
}

async function build() {
  // Test hook: browser tests inject a fake engine.
  if (typeof window !== 'undefined' && window.__REPRANK_TEST_POSE__) return window.__REPRANK_TEST_POSE__;

  const useLocal = await localAvailable();
  const src = useLocal
    ? { bundle: `${LOCAL}vision_bundle.mjs`, wasm: `${LOCAL}wasm`, model: `${LOCAL}pose_landmarker_lite.task` }
    : CDN;
  const vision = await import(/* @vite-ignore */ src.bundle);
  const fileset = await vision.FilesetResolver.forVisionTasks(src.wasm);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: src.model, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  let landmarker;
  try {
    landmarker = await vision.PoseLandmarker.createFromOptions(fileset, options('GPU'));
  } catch (e) {
    console.warn('GPU pose tracking unavailable, using CPU', e);
    landmarker = await vision.PoseLandmarker.createFromOptions(fileset, options('CPU'));
  }
  let lastTs = 0;
  return {
    source: useLocal ? 'bundled' : 'cdn',
    detect(video, nowMs) {
      const ts = Math.max(lastTs + 1, Math.round(nowMs));
      lastTs = ts;
      const result = landmarker.detectForVideo(video, ts);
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

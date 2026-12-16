// Bridge to the Android app (MainActivity / NativeBridge.java). In a browser these calls do nothing.

const bridge = typeof window !== 'undefined' ? window.RepRankNative : undefined;
const listeners = {};

if (typeof window !== 'undefined') {
  window.__repRankNative = (event, value) => {
    (listeners[event] || []).forEach((fn) => {
      try { fn(value); } catch (e) { console.warn(e); }
    });
  };
}

function once(event, fn) {
  const list = (listeners[event] = listeners[event] || []);
  const wrapped = (v) => { const i = list.indexOf(wrapped); if (i >= 0) list.splice(i, 1); fn(v); };
  list.push(wrapped);
}

function call(name, ...args) {
  try {
    if (bridge && typeof bridge[name] === 'function') return bridge[name](...args);
  } catch (e) {
    console.warn('native call failed', name, e);
  }
  return undefined;
}

export const native = {
  available: !!bridge,
  on(event, fn) { (listeners[event] = listeners[event] || []).push(fn); },
  hasStepSensor() { return call('hasStepSensor') === true; },
  stepPermission() { return call('stepPermissionState') || 'unavailable'; },
  requestStepPermission() {
    return new Promise((resolve) => {
      if (!bridge) { resolve('unavailable'); return; }
      once('stepPermission', resolve);
      call('requestStepPermission');
      setTimeout(() => resolve(native.stepPermission()), 30000);
    });
  },
  // GPS runs and walks (RunService.java keeps tracking with the screen off)
  hasGps() { return call('hasGps') === true; },
  runPermission() { return call('runPermissionState') || 'unavailable'; },
  requestRunPermission() {
    return new Promise((resolve) => {
      if (!bridge) { resolve('unavailable'); return; }
      once('runPermission', resolve);
      call('requestRunPermission');
      setTimeout(() => resolve(native.runPermission()), 30000);
    });
  },
  startRun() { return call('startRun') === true; },
  stopRun() { call('stopRun'); },
  runActive() { return call('isRunActive') === true; },
  runData(fromPoint, fromStep) {
    try { return JSON.parse(call('getRunData', fromPoint | 0, fromStep | 0) || 'null'); } catch (e) { return null; }
  },
  clearRun() { call('clearRun'); },
  stepCount() {
    const v = Number(call('getStepCount'));
    return Number.isFinite(v) ? v : -1;
  },
  vibrate(ms) {
    if (bridge) call('vibrate', Math.round(ms));
    else if (navigator.vibrate) navigator.vibrate(ms);
  },
  share(text) {
    if (bridge) { call('shareText', String(text)); return true; }
    if (navigator.share) { navigator.share({ text }).catch(() => {}); return true; }
    return false;
  },
  openUrl(url) {
    if (bridge) call('openUrl', String(url));
    else window.open(url, '_blank', 'noopener');
  },
  openAppSettings() { call('openAppSettings'); },
  version() { return call('getAppVersion') || 'web'; },
  // Updates (UpdateManager.java). versionCode: the installed app build; webVersion: the live web update in use (0 = the one in the app).
  versionCode() { const v = Number(call('getVersionCode')); return Number.isFinite(v) ? v : 0; },
  webVersion() { const v = Number(call('getWebVersion')); return Number.isFinite(v) ? v : 0; },
  canUpdate() { return call('canSelfUpdate') === true; },
  checkUpdates() { call('checkUpdates'); },
  startApkUpdate(url, sha256) { return call('startApkUpdate', String(url), String(sha256)) || 'unavailable'; },
  stageWebUpdate(url, version, sha256) { return call('stageWebUpdate', String(url), version | 0, String(sha256)) || 'unavailable'; },
  updateState() { try { return JSON.parse(call('getUpdateState') || 'null'); } catch (e) { return null; } },
  restartApp() { call('restartApp'); },
  webReady() { call('webReady'); },
};

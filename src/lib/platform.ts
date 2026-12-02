export function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
export function isStandalone(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}
/** Auf dem iPhone im Safari-Tab statt als Homescreen-App geöffnet → Daten landen im falschen Speicher. */
export const needsInstallHint = () => isIOS() && !isStandalone();
export const appUrl = () => location.href.split('#')[0].split('?')[0];

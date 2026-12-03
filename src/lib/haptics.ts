/**
 * Kurzes haptisches Feedback beim Antippen.
 * Android: Vibration-API. iPhone (Safari ab iOS 18): Safari hat keine Vibration-API, löst aber beim Umschalten
 * eines nativen Schalters (<input type="checkbox" switch>) ein Haptik-Tick aus – den nutzen wir unsichtbar.
 */
let label: HTMLLabelElement | null = null;

function iosSwitch(): HTMLLabelElement | null {
  if (typeof document === 'undefined') return null;
  if (label) return label;
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.id = 'haptic-switch';
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  label = document.createElement('label');
  label.htmlFor = input.id;
  label.setAttribute('aria-hidden', 'true');
  for (const el of [input, label]) Object.assign(el.style, { position: 'fixed', left: '-9999px', top: '0', opacity: '0', pointerEvents: 'none' });
  document.body.append(input, label);
  return label;
}

export function haptic(strong = false) {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator && typeof navigator.vibrate === 'function') {
      navigator.vibrate(strong ? [12, 40, 18] : 10);
      return;
    }
    iosSwitch()?.click();
  } catch { /* Haptik ist optional */ }
}

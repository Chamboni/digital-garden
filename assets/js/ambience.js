// The watering-can cursor sprinkles a few pixel drops on click; each splashes where it lands.
export function enableWateringCan(el) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const PX = 3; // one "pixel" of the drop: positions snap to this grid
    const snap = (v) => Math.round(v / PX) * PX;
    for (let i = 0; i < 4; i++) {
      const drop = document.createElement('span');
      drop.className = 'drop';
      drop.style.left = `${snap(e.clientX - r.left - 2 + (Math.random() - 0.5) * 12)}px`;
      drop.style.top = `${snap(e.clientY - r.top + 4)}px`;
      drop.style.animationDelay = `${i * 60}ms`;
      el.appendChild(drop);
      drop.addEventListener('animationend', () => {
        // Splash where it lands: the drip ends 15px left and 36px down, and the
        // drop's lowest pixel sits 6px below its top.
        const splash = document.createElement('span');
        splash.className = 'splash';
        splash.style.left = `${parseFloat(drop.style.left) - 15}px`;
        splash.style.top = `${parseFloat(drop.style.top) + 42}px`;
        el.appendChild(splash);
        splash.addEventListener('animationend', () => splash.remove());
        drop.remove();
      });
    }
  });
}

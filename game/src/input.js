// input.js — keyboard and mouse. Movement is WASD/arrows; the mouse aims
// passes and shots (a reticle follows the pointer) and a click passes toward
// it. Keys are tracked as held state plus a pressed-this-frame set the match
// consumes, so taps are never missed between frames.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.pointer = { x: 900, y: 380, down: false, clicked: false, inside: false };
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) e.preventDefault();
      if (!e.repeat) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.pointer.down = false; });

    const toGame = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * 1280,
        y: ((e.clientY - r.top) / r.height) * 720,
      };
    };
    canvas.addEventListener('pointermove', (e) => {
      const p = toGame(e);
      this.pointer.x = p.x; this.pointer.y = p.y; this.pointer.inside = true;
    });
    canvas.addEventListener('pointerdown', (e) => {
      const p = toGame(e);
      this.pointer.x = p.x; this.pointer.y = p.y;
      this.pointer.down = true;
      this.pointer.clicked = true;
      this.pointer.button = e.button;
    });
    window.addEventListener('pointerup', () => { this.pointer.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  held(...names) { return names.some((n) => this.keys.has(n)); }
  wasPressed(...names) { return names.some((n) => this.pressed.has(n)); }

  // Movement vector from WASD / arrows, normalised; {0,0} when idle.
  moveVector() {
    let x = 0, y = 0;
    if (this.held('a', 'arrowleft')) x -= 1;
    if (this.held('d', 'arrowright')) x += 1;
    if (this.held('w', 'arrowup')) y -= 1;
    if (this.held('s', 'arrowdown')) y += 1;
    const len = Math.hypot(x, y);
    return len ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  // Call at the end of each frame so presses last exactly one frame.
  endFrame() {
    this.pressed.clear();
    this.pointer.clicked = false;
  }
}

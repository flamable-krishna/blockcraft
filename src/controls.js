// Input handling: pointer lock, keyboard, mouse buttons

export class Controls {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.keys = new Set();
    this.mouseDown = { left: false, right: false };
    this.mouse = { dx: 0, dy: 0 };
    this.pointerLocked = false;
    this.sensitivity = game.settings.sensitivity || 1;
    this._bind();
  }

  _bind() {
    document.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) e.preventDefault();
      if (!e.repeat) {
        this.game.onKeyDown(code, e);
      }
      this.keys.add(code);
    });

    document.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown.left = false;
      this.mouseDown.right = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (!this.pointerLocked) {
        this.mouseDown.left = false;
        this.mouseDown.right = false;
        this.game.onPointerUnlock();
      } else {
        this.game.onPointerLock();
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.pointerLocked) return;
      this.mouse.dx += e.movementX;
      this.mouse.dy += e.movementY;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.pointerLocked) return;
      if (e.button === 0) this.mouseDown.left = true;
      if (e.button === 2) this.mouseDown.right = true;
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown.left = false;
      if (e.button === 2) this.mouseDown.right = false;
    });
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
  }

  lock() {
    if (this.canvas.requestPointerLock) {
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    }
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  isDown(code) { return this.keys.has(code); }
  consumeMouse() {
    const d = { dx: this.mouse.dx * 0.0022 * this.sensitivity, dy: this.mouse.dy * 0.0022 * this.sensitivity };
    this.mouse.dx = 0;
    this.mouse.dy = 0;
    return d;
  }
}

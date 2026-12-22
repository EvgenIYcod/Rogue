// Клавиатура, геймпад и сенсорный джойстик.
export class Input {
  constructor(game, el) {
    this.g = game; this.k = new Set(); this.joy = null; this.touch = matchMedia('(pointer: coarse)').matches; this.padDash = false;
    const gameKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    addEventListener('keydown', (e) => { if (gameKeys.includes(e.code) && game.state !== 'menu') e.preventDefault(); if (e.repeat) return; this.k.add(e.code); if (e.code === 'Space' && game.state === 'play') game.input.dash = true; game.ui?.key(e.code); });
    addEventListener('keyup', (e) => this.k.delete(e.code)); addEventListener('blur', () => { this.k.clear(); if (game.state === 'play') game.ui?.pause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'play') game.ui?.pause(); });
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || this.joy || game.state !== 'play') return; this.touch = true; this.joy = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; });
    addEventListener('pointermove', (e) => { const j = this.joy; if (!j || e.pointerId !== j.id) return; let dx = e.clientX - j.x, dy = e.clientY - j.y; const l = Math.hypot(dx, dy), R = 56; if (l > R) { j.x += dx * (1 - R / l); j.y += dy * (1 - R / l); dx *= R / l; dy *= R / l; } j.dx = dx / R; j.dy = dy / R; });
    const up = (e) => { if (this.joy && e.pointerId === this.joy.id) this.joy = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('contextmenu', (e) => e.preventDefault());
  }
  poll() {
    const k = this.k, h = (...c) => c.some((x) => k.has(x)), I = this.g.input; let x = (h('KeyD', 'ArrowRight') ? 1 : 0) - (h('KeyA', 'ArrowLeft') ? 1 : 0), z = (h('KeyS', 'ArrowDown') ? 1 : 0) - (h('KeyW', 'ArrowUp') ? 1 : 0);
    if (this.joy) { x = this.joy.dx; z = this.joy.dy; if (Math.hypot(x, z) < .15) x = z = 0; }
    const pad = navigator.getGamepads?.()?.[0]; if (pad) { if (Math.hypot(pad.axes[0], pad.axes[1]) > .2) { x = pad.axes[0]; z = pad.axes[1]; } const b = pad.buttons[0]?.pressed; if (b && !this.padDash && this.g.state === 'play') I.dash = true; this.padDash = b; }
    if (this.bot) return; I.x = x; I.z = z;
  }
}

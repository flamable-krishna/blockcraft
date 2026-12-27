import { Game } from './game.js';

window.addEventListener('DOMContentLoaded', () => {
  try {
    const canvas = document.createElement('canvas');
    canvas.id = 'game-canvas';
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1;';
    document.getElementById('app').prepend(canvas);
    window.blockcraft = new Game(canvas);
  } catch (err) {
    console.error('BlockCraft failed to start:', err);
    const menu = document.getElementById('main-menu');
    if (menu) {
      menu.innerHTML = `<div class="panel-card"><h2>Startup Error</h2><p>${String(err.message || err)}</p><p>Make sure WebGL is enabled and you are running via a local server (Live Server / npm run dev).</p></div>`;
    }
  }
});

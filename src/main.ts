import './styles.css';
import { PaintedValleyEngine } from './game/engine';
import { PaintedValleyHud } from './ui/hud';
import { parseShareParams } from './storage/save';

function hasWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

function showCompatibilityMessage(root: HTMLElement, message: string) {
  root.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'pv-fallback';
  const card = document.createElement('div');
  card.className = 'pv-fallback-card';
  const h = document.createElement('h1');
  h.className = 'pv-title';
  h.textContent = 'Painted Valley';
  const p = document.createElement('p');
  p.className = 'pv-subtitle';
  p.textContent = message;
  const retry = document.createElement('button');
  retry.className = 'pv-btn pv-btn-primary';
  retry.textContent = 'Retry';
  retry.addEventListener('click', () => window.location.reload());
  card.append(h, p, retry);
  wrap.appendChild(card);
  root.appendChild(wrap);
}

function boot() {
  const viewport = document.getElementById('viewport-root');
  const uiRoot = document.getElementById('ui-root');
  if (!viewport || !uiRoot) return;

  if (!hasWebGL2()) {
    showCompatibilityMessage(
      uiRoot,
      'WebGL2 is required to render Painted Valley. Please enable hardware acceleration or use a recent desktop or mobile browser.',
    );
    return;
  }

  const share = parseShareParams(window.location.search);
  let hud: PaintedValleyHud | null = null;

  const engine = new PaintedValleyEngine(
    viewport,
    (snap) => {
      hud?.render(snap);
    },
    {
      sharePreview: share.params
        ? { seed: share.params.seed, season: share.params.season, hour: share.params.hour }
        : null,
      onContextLost: () => {
        showCompatibilityMessage(
          uiRoot,
          'The graphics context was interrupted. Select Retry to reload the valley.',
        );
      },
    },
  );

  hud = new PaintedValleyHud(uiRoot, engine, share.error);

  window.addEventListener('beforeunload', () => {
    engine.dispose();
  });
}

boot();

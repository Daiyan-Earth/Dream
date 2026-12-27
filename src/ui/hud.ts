import { PaintedValleyEngine, HudSnapshot } from '../game/engine';
import {
  QualityPreset,
  REGRESSION_SEEDS,
  SEASONS,
  Season,
  WEATHERS,
  Weather,
} from '../types';
import { capitalize, formatClockTime } from '../environment/clock';
import { buildShareUrl } from '../storage/save';

type MenuTab = 'season' | 'views' | 'controls' | 'sound' | 'graphics' | 'share' | 'recovery';

const COMPASS_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function headingToLabel(deg: number): string {
  const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  return COMPASS_LABELS[idx];
}

export class PaintedValleyHud {
  private root: HTMLElement;
  private engine: PaintedValleyEngine;
  private activeTab: MenuTab = 'season';
  private lastSnap: HudSnapshot | null = null;
  private shareCopiedMsg = '';
  private seedInputVal = '';
  private shareError: string | null;

  constructor(root: HTMLElement, engine: PaintedValleyEngine, shareError: string | null = null) {
    this.root = root;
    this.engine = engine;
    this.shareError = shareError;
    this.seedInputVal = String(engine.getWorldSeed());
  }

  render(snap: HudSnapshot) {
    this.lastSnap = snap;
    const settings = this.engine.getSettings();

    // Hidden UI mode (press H or Hide button) — only show tiny corner restore trigger
    if (snap.entered && snap.uiHidden && !snap.paused) {
      this.root.innerHTML = '';
      const restore = document.createElement('button');
      restore.className = 'pv-hud-btn pv-restore-ui';
      restore.textContent = 'Show UI (H)';
      restore.addEventListener('click', () => this.engine.toggleUiHidden());
      this.root.appendChild(restore);
      return;
    }

    this.root.innerHTML = '';

    // Shared link error notice
    if (this.shareError && !snap.entered) {
      const warn = document.createElement('div');
      warn.className = 'pv-preview-banner';
      warn.innerHTML = `<span>${this.escape(this.shareError)}</span>`;
      const dismiss = this.makeBtn('Dismiss', () => {
        this.shareError = null;
        if (this.lastSnap) this.render(this.lastSnap);
      });
      warn.appendChild(dismiss);
      this.root.appendChild(warn);
    }

    // Shared link preview banner (non-destructive)
    if (snap.isPreview) {
      const banner = document.createElement('div');
      banner.className = 'pv-preview-banner';
      const label = document.createElement('span');
      label.textContent = `Previewing valley ${snap.seed} · ${capitalize(snap.season)} ${formatClockTime(snap.hour)}`;
      banner.appendChild(label);
      banner.appendChild(
        this.makeBtn('Keep this valley', () => this.engine.keepPreviewValley(), 'pv-btn pv-btn-primary'),
      );
      if (this.engine.hasBackupSave()) {
        banner.appendChild(this.makeBtn('Return to my save', () => this.engine.returnToSavedValley()));
      }
      this.root.appendChild(banner);
    }

    // 1. Opening screen straight over the live animated valley
    if (!snap.entered) {
      const wrap = document.createElement('div');
      wrap.className = 'pv-entry-wrap';

      const card = document.createElement('div');
      card.className = 'pv-entry-card';

      const h1 = document.createElement('h1');
      h1.className = 'pv-title';
      h1.textContent = 'Painted Valley';
      card.appendChild(h1);

      const sub = document.createElement('p');
      sub.className = 'pv-subtitle';
      sub.textContent = 'Ride through a living oil painting and find somewhere worth stopping.';
      card.appendChild(sub);

      const meta = document.createElement('div');
      meta.className = 'pv-entry-meta';
      meta.textContent = `Valley ${snap.seed} · ${capitalize(snap.season)} · ${formatClockTime(snap.hour)}`;
      card.appendChild(meta);

      const row = document.createElement('div');
      row.className = 'pv-btn-row';
      row.appendChild(
        this.makeBtn('Enter valley', () => this.engine.enterValley(), 'pv-btn pv-btn-primary'),
      );
      card.appendChild(row);

      if (snap.storageWarning) {
        const w = document.createElement('p');
        w.className = 'pv-warning';
        w.textContent = snap.storageWarning;
        card.appendChild(w);
      }

      wrap.appendChild(card);
      this.root.appendChild(wrap);
      return;
    }

    // 2. Minimal In-Play HUD
    if (!snap.paused) {
      const topbar = document.createElement('div');
      topbar.className = 'pv-topbar';

      const leftGroup = document.createElement('div');
      if (settings.showCompass) {
        const compass = document.createElement('div');
        compass.className = 'pv-compass';
        compass.textContent = `${headingToLabel(snap.headingDeg)} · ${capitalize(snap.season)} · ${formatClockTime(snap.hour)}`;
        leftGroup.appendChild(compass);
      }
      topbar.appendChild(leftGroup);

      const actions = document.createElement('div');
      actions.className = 'pv-hud-actions';

      const hideBtn = document.createElement('button');
      hideBtn.className = 'pv-hud-btn';
      hideBtn.textContent = 'Hide UI';
      hideBtn.title = 'Press H to toggle interface';
      hideBtn.addEventListener('click', () => this.engine.toggleUiHidden());

      const menuBtn = document.createElement('button');
      menuBtn.className = 'pv-hud-btn';
      menuBtn.textContent = 'Menu';
      menuBtn.title = 'Press Esc to pause and adjust settings';
      menuBtn.addEventListener('click', () => this.engine.setPaused(true));

      actions.appendChild(hideBtn);
      actions.appendChild(menuBtn);
      topbar.appendChild(actions);
      this.root.appendChild(topbar);

      // Brief fading landmark arrival banner
      if (snap.landmarkName) {
        const lm = document.createElement('div');
        lm.className = 'pv-landmark-banner';
        lm.innerHTML = `<h2 class="pv-landmark-title">${this.escape(snap.landmarkName)}</h2><p class="pv-landmark-sub">${this.escape(snap.landmarkSubtitle ?? '')}</p>`;
        this.root.appendChild(lm);
      }

      // Context action prompt (only when near a seat, bike, or riding!)
      if (snap.contextPrompt) {
        const prompt = document.createElement('div');
        prompt.className = 'pv-prompt';
        prompt.textContent = snap.contextPrompt;
        this.root.appendChild(prompt);
      }

      this.mountTouchControls(snap);
      return;
    }

    // 3. Pause Menu Modal
    this.mountPauseModal(snap);
  }

  private mountTouchControls(snap: HudSnapshot) {
    const layer = document.createElement('div');
    layer.className = 'pv-touch-layer visible';

    const stick = document.createElement('div');
    stick.className = 'pv-stick-base';
    const knob = document.createElement('div');
    knob.className = 'pv-stick-knob';
    stick.appendChild(knob);

    let activeId: number | null = null;
    const handleMove = (clientX: number, clientY: number) => {
      const rect = stick.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.4;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.engine.setTouchMove(dx / maxR, dy / maxR);
    };

    stick.addEventListener('pointerdown', (e) => {
      activeId = e.pointerId;
      stick.setPointerCapture(e.pointerId);
      handleMove(e.clientX, e.clientY);
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId === activeId) handleMove(e.clientX, e.clientY);
    });
    const endStick = (e: PointerEvent) => {
      if (e.pointerId === activeId) {
        activeId = null;
        knob.style.transform = '';
        this.engine.setTouchMove(0, 0);
      }
    };
    stick.addEventListener('pointerup', endStick);
    stick.addEventListener('pointercancel', endStick);

    const btns = document.createElement('div');
    btns.className = 'pv-touch-buttons';

    const mkTouch = (label: string, onClick: () => void) => {
      const b = document.createElement('button');
      b.className = 'pv-touch-btn';
      b.textContent = label;
      b.addEventListener('click', onClick);
      return b;
    };

    if (snap.canSit) btns.appendChild(mkTouch(snap.mode === 'sitting' ? 'Stand' : 'Sit', () => this.engine.triggerSitOrStand()));
    if (snap.canMount) btns.appendChild(mkTouch(snap.mode === 'bike' ? 'Dismount' : 'Ride', () => this.engine.triggerMountOrDismount()));
    if (snap.canRingBell) btns.appendChild(mkTouch('Bell', () => this.engine.triggerBell()));
    btns.appendChild(mkTouch('Run', () => this.engine.toggleTouchRun()));
    btns.appendChild(mkTouch('Center', () => this.engine.recenterCamera()));

    layer.appendChild(stick);
    layer.appendChild(btns);
    this.root.appendChild(layer);
  }

  private mountPauseModal(snap: HudSnapshot) {
    const settings = this.engine.getSettings();
    const backdrop = document.createElement('div');
    backdrop.className = 'pv-modal-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.engine.setPaused(false);
    });

    const modal = document.createElement('div');
    modal.className = 'pv-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Painted Valley menu');

    // Header
    const header = document.createElement('div');
    header.className = 'pv-modal-header';
    const title = document.createElement('h2');
    title.className = 'pv-modal-title';
    title.textContent = 'Painted Valley';
    header.appendChild(title);
    header.appendChild(this.makeBtn('Resume', () => this.engine.setPaused(false), 'pv-btn pv-btn-primary'));
    modal.appendChild(header);

    // Tabs
    const tabsBar = document.createElement('div');
    tabsBar.className = 'pv-tabs';
    const tabDefs: Array<{ id: MenuTab; label: string }> = [
      { id: 'season', label: 'Season & time' },
      { id: 'views', label: 'Views' },
      { id: 'controls', label: 'Controls' },
      { id: 'sound', label: 'Sound' },
      { id: 'graphics', label: 'Graphics' },
      { id: 'share', label: 'Share & seed' },
      { id: 'recovery', label: 'Recovery' },
    ];
    tabDefs.forEach((td) => {
      const btn = document.createElement('button');
      btn.className = `pv-tab ${this.activeTab === td.id ? 'active' : ''}`;
      btn.textContent = td.label;
      btn.addEventListener('click', () => {
        this.activeTab = td.id;
        if (this.lastSnap) this.render(this.lastSnap);
      });
      tabsBar.appendChild(btn);
    });
    modal.appendChild(tabsBar);

    // Body
    const body = document.createElement('div');
    body.className = 'pv-modal-body';

    if (this.activeTab === 'season') {
      const sField = document.createElement('div');
      sField.className = 'pv-field';
      sField.innerHTML = '<span class="pv-label">Season</span>';
      const sGrid = document.createElement('div');
      sGrid.className = 'pv-grid-2';
      SEASONS.forEach((s: Season) => {
        const b = this.makeBtn(
          capitalize(s),
          () => this.engine.setSeason(s),
          snap.season === s ? 'pv-btn pv-btn-active' : 'pv-btn',
        );
        sGrid.appendChild(b);
      });
      sField.appendChild(sGrid);
      body.appendChild(sField);

      // Hour slider
      const hField = document.createElement('div');
      hField.className = 'pv-field';
      const hLabel = document.createElement('div');
      hLabel.className = 'pv-field-row';
      hLabel.innerHTML = `<span class="pv-label">Time of day</span><span class="pv-muted" style="font-variant-numeric:tabular-nums">${formatClockTime(snap.hour)}</span>`;
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = '0';
      slider.max = '23.9';
      slider.step = '0.1';
      slider.value = String(snap.hour);
      slider.className = 'pv-range';
      slider.addEventListener('input', () => {
        this.engine.setHour(Number(slider.value));
      });
      hField.appendChild(hLabel);
      hField.appendChild(slider);
      body.appendChild(hField);

      // Weather selector
      const wField = document.createElement('div');
      wField.className = 'pv-field';
      wField.innerHTML = '<span class="pv-label">Weather</span>';
      const wGrid = document.createElement('div');
      wGrid.className = 'pv-grid-2';
      WEATHERS.forEach((w: Weather) => {
        wGrid.appendChild(
          this.makeBtn(
            capitalize(w),
            () => this.engine.setWeather(w),
            snap.weather === w ? 'pv-btn pv-btn-active' : 'pv-btn',
          ),
        );
      });
      wField.appendChild(wGrid);
      body.appendChild(wField);

      // Freeze clock & aurora preview
      const tRow = document.createElement('div');
      tRow.className = 'pv-btn-row';
      tRow.appendChild(
        this.makeBtn(
          snap.clockFrozen ? 'Clock paused' : 'Pause clock',
          () => this.engine.setClockFrozen(!snap.clockFrozen),
          snap.clockFrozen ? 'pv-btn pv-btn-active' : 'pv-btn',
        ),
      );
      tRow.appendChild(
        this.makeBtn(
          snap.auroraPreview ? 'Aurora on' : 'Preview winter aurora',
          () => {
            if (!snap.auroraPreview) {
              this.engine.setSeason('winter');
              this.engine.setHour(22.5);
              this.engine.setAuroraPreview(true);
            } else {
              this.engine.setAuroraPreview(false);
            }
          },
          snap.auroraPreview ? 'pv-btn pv-btn-active' : 'pv-btn',
        ),
      );
      body.appendChild(tRow);
    } else if (this.activeTab === 'views') {
      const note = document.createElement('p');
      note.className = 'pv-muted';
      note.textContent = 'Jump to a composed valley vantage point, or return to the traveler.';
      body.appendChild(note);

      const grid = document.createElement('div');
      grid.className = 'pv-grid-2';
      this.engine.getPresets().forEach((p) => {
        grid.appendChild(
          this.makeBtn(
            p.label,
            () => {
              this.engine.applyCameraPreset(p.id);
              this.engine.setPaused(false);
            },
            snap.activePreset === p.id ? 'pv-btn pv-btn-active' : 'pv-btn',
          ),
        );
      });
      body.appendChild(grid);

      body.appendChild(
        this.makeBtn('Follow traveler', () => {
          this.engine.applyCameraPreset(null);
          this.engine.setPaused(false);
        }),
      );
    } else if (this.activeTab === 'controls') {
      const tbl = document.createElement('div');
      tbl.className = 'pv-keys-table';
      const rows = [
        ['WASD / Arrows', 'Walk, or pedal and steer bicycle'],
        ['Shift', 'Run (hold or toggle in Graphics)'],
        ['Mouse drag', 'Orbit camera around traveler'],
        ['Scroll wheel', 'Zoom camera in and out'],
        ['C', 'Recenter camera behind traveler'],
        ['E', 'Sit on nearby bench or stand up'],
        ['B', 'Mount or dismount bicycle'],
        ['F', 'Ring bicycle bell (people step aside)'],
        ['R', 'Return to last safe path'],
        ['H', 'Hide or show interface'],
        ['Esc', 'Open or close menu'],
      ];
      rows.forEach(([k, d]) => {
        tbl.innerHTML += `<span class="pv-key">${k}</span><span>${d}</span>`;
      });
      body.appendChild(tbl);
    } else if (this.activeTab === 'sound') {
      const addVol = (label: string, value: number, onChange: (v: number) => void) => {
        const f = document.createElement('div');
        f.className = 'pv-field';
        f.innerHTML = `<div class="pv-field-row"><span class="pv-label">${label}</span><span class="pv-muted" style="font-variant-numeric:tabular-nums">${Math.round(value * 100)}%</span></div>`;
        const sl = document.createElement('input');
        sl.type = 'range';
        sl.min = '0';
        sl.max = '1';
        sl.step = '0.05';
        sl.value = String(value);
        sl.className = 'pv-range';
        sl.addEventListener('input', () => onChange(Number(sl.value)));
        f.appendChild(sl);
        body.appendChild(f);
      };
      addVol('Master volume', settings.masterVolume, (v) => this.engine.updateSettings({ masterVolume: v }));
      addVol('Ambience (wind & water)', settings.ambienceVolume, (v) => this.engine.updateSettings({ ambienceVolume: v }));
      addVol('Effects (steps, tires, bell)', settings.effectsVolume, (v) => this.engine.updateSettings({ effectsVolume: v }));
      body.appendChild(
        this.makeBtn(
          settings.muted ? 'Unmute sound' : 'Mute sound',
          () => this.engine.updateSettings({ muted: !settings.muted }),
          settings.muted ? 'pv-btn pv-btn-active' : 'pv-btn',
        ),
      );
    } else if (this.activeTab === 'graphics') {
      const qField = document.createElement('div');
      qField.className = 'pv-field';
      qField.innerHTML = '<span class="pv-label">Quality preset</span>';
      const qGrid = document.createElement('div');
      qGrid.className = 'pv-grid-2';
      (['low', 'balanced', 'high'] as QualityPreset[]).forEach((q) => {
        qGrid.appendChild(
          this.makeBtn(
            capitalize(q),
            () => this.engine.updateSettings({ quality: q }),
            settings.quality === q ? 'pv-btn pv-btn-active' : 'pv-btn',
          ),
        );
      });
      qField.appendChild(qGrid);
      body.appendChild(qField);

      const sField = document.createElement('div');
      sField.className = 'pv-field';
      sField.innerHTML = `<div class="pv-field-row"><span class="pv-label">Camera sensitivity</span><span class="pv-muted" style="font-variant-numeric:tabular-nums">${settings.sensitivity.toFixed(1)}×</span></div>`;
      const sl = document.createElement('input');
      sl.type = 'range';
      sl.min = '0.4';
      sl.max = '2.0';
      sl.step = '0.1';
      sl.value = String(settings.sensitivity);
      sl.className = 'pv-range';
      sl.addEventListener('input', () => this.engine.updateSettings({ sensitivity: Number(sl.value) }));
      sField.appendChild(sl);
      body.appendChild(sField);

      const toggles = document.createElement('div');
      toggles.className = 'pv-btn-row';
      toggles.appendChild(
        this.makeBtn(
          settings.invertY ? 'Invert Y: On' : 'Invert Y: Off',
          () => this.engine.updateSettings({ invertY: !settings.invertY }),
          settings.invertY ? 'pv-btn pv-btn-active' : 'pv-btn',
        ),
      );
      toggles.appendChild(
        this.makeBtn(
          settings.reducedMotion ? 'Reduced motion: On' : 'Reduced motion: Off',
          () => this.engine.updateSettings({ reducedMotion: !settings.reducedMotion }),
          settings.reducedMotion ? 'pv-btn pv-btn-active' : 'pv-btn',
        ),
      );
      toggles.appendChild(
        this.makeBtn(
          settings.showCompass ? 'Compass: On' : 'Compass: Off',
          () => this.engine.updateSettings({ showCompass: !settings.showCompass }),
          settings.showCompass ? 'pv-btn pv-btn-active' : 'pv-btn',
        ),
      );
      toggles.appendChild(
        this.makeBtn(
          settings.runToggle ? 'Run: Toggle' : 'Run: Hold Shift',
          () => this.engine.updateSettings({ runToggle: !settings.runToggle }),
          settings.runToggle ? 'pv-btn pv-btn-active' : 'pv-btn',
        ),
      );
      body.appendChild(toggles);

      const perf = document.createElement('p');
      perf.className = 'pv-muted';
      perf.style.fontVariantNumeric = 'tabular-nums';
      perf.textContent = `${snap.fps} fps · ${snap.draws} draw calls · ${Math.round(snap.triangles / 1000)}k triangles`;
      body.appendChild(perf);
    } else if (this.activeTab === 'share') {
      const shareUrl = buildShareUrl(snap.seed, snap.season, snap.hour);
      const sf = document.createElement('div');
      sf.className = 'pv-field';
      sf.innerHTML = '<span class="pv-label">Share this valley</span>';
      const urlInput = document.createElement('input');
      urlInput.type = 'text';
      urlInput.readOnly = true;
      urlInput.value = shareUrl;
      urlInput.className = 'pv-input';
      urlInput.addEventListener('click', () => urlInput.select());
      sf.appendChild(urlInput);

      const copyRow = document.createElement('div');
      copyRow.className = 'pv-btn-row';
      copyRow.appendChild(
        this.makeBtn(
          'Copy link',
          () => {
            if (navigator.clipboard?.writeText) {
              navigator.clipboard.writeText(shareUrl).then(
                () => {
                  this.shareCopiedMsg = 'Copied to clipboard.';
                  if (this.lastSnap) this.render(this.lastSnap);
                },
                () => {
                  urlInput.select();
                  this.shareCopiedMsg = 'Select the link above to copy.';
                  if (this.lastSnap) this.render(this.lastSnap);
                },
              );
            } else {
              urlInput.select();
              this.shareCopiedMsg = 'Select the link above to copy.';
              if (this.lastSnap) this.render(this.lastSnap);
            }
          },
          'pv-btn pv-btn-primary',
        ),
      );
      if (this.shareCopiedMsg) {
        const msg = document.createElement('span');
        msg.className = 'pv-muted';
        msg.textContent = this.shareCopiedMsg;
        copyRow.appendChild(msg);
      }
      sf.appendChild(copyRow);
      body.appendChild(sf);

      const seedField = document.createElement('div');
      seedField.className = 'pv-field';
      seedField.innerHTML = '<span class="pv-label">Generate a different valley seed</span>';
      const sInput = document.createElement('input');
      sInput.type = 'text';
      sInput.value = this.seedInputVal;
      sInput.className = 'pv-input';
      sInput.addEventListener('input', () => {
        this.seedInputVal = sInput.value;
      });
      seedField.appendChild(sInput);

      const sBtns = document.createElement('div');
      sBtns.className = 'pv-btn-row';
      sBtns.appendChild(
        this.makeBtn('Load seed', () => {
          this.engine.startNewSeed(this.seedInputVal);
          this.engine.setPaused(false);
        }, 'pv-btn pv-btn-warm'),
      );
      sBtns.appendChild(
        this.makeBtn('Random valley', () => {
          const r = Math.floor(Math.random() * 999999);
          this.seedInputVal = String(r);
          this.engine.startNewSeed(r);
          this.engine.setPaused(false);
        }),
      );
      seedField.appendChild(sBtns);

      const presets = document.createElement('div');
      presets.className = 'pv-btn-row';
      REGRESSION_SEEDS.forEach((rs) => {
        presets.appendChild(
          this.makeBtn(String(rs), () => {
            this.seedInputVal = String(rs);
            this.engine.startNewSeed(rs);
            this.engine.setPaused(false);
          }),
        );
      });
      seedField.appendChild(presets);
      body.appendChild(seedField);
    } else if (this.activeTab === 'recovery') {
      const rRow = document.createElement('div');
      rRow.className = 'pv-btn-row';
      rRow.appendChild(
        this.makeBtn('Return to last safe path', () => {
          this.engine.returnToSafePath();
          this.engine.setPaused(false);
        }),
      );
      rRow.appendChild(
        this.makeBtn('Bring bicycle to path', () => {
          this.engine.bringBikeToPath();
          this.engine.setPaused(false);
        }),
      );
      body.appendChild(rRow);

      const cred = document.createElement('p');
      cred.className = 'pv-muted';
      cred.textContent =
        'Painted Valley — original procedural Three.js WebGL2 oil-painting world. All geometry, directional bristle textures, shaders, and Web Audio soundscapes are generated locally with no external runtime dependencies.';
      body.appendChild(cred);
    }

    modal.appendChild(body);
    backdrop.appendChild(modal);
    this.root.appendChild(backdrop);
  }

  private makeBtn(label: string, onClick: () => void, className = 'pv-btn'): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.className = className;
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private escape(str: string): string {
    return str.replace(/[&<>"']/g, (ch) => {
      switch (ch) {
        case '&':
          return '&amp;';
        case '<':
          return '&lt;';
        case '>':
          return '&gt;';
        case '"':
          return '&quot;';
        default:
          return '&#39;';
      }
    });
  }
}

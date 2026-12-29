import { mountAtlas } from './atlas';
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

interface DynamicBindings {
  district?: HTMLElement;
  previewBanner?: HTMLElement;
  previewText?: HTMLElement;
  shareErrorBanner?: HTMLElement;
  entryMeta?: HTMLElement;
  entryWarning?: HTMLElement;
  compass?: HTMLElement;
  landmarkBanner?: HTMLElement;
  landmarkTitle?: HTMLElement;
  landmarkSub?: HTMLElement;
  prompt?: HTMLElement;
  touchSitBtn?: HTMLButtonElement;
  touchBrakeBtn?: HTMLButtonElement;
  touchRunBtn?: HTMLButtonElement;
  touchMountBtn?: HTMLButtonElement;
  touchBellBtn?: HTMLButtonElement;
  // Pause modal tab dynamic bindings
  seasonBtns?: Map<Season, HTMLButtonElement>;
  weatherBtns?: Map<Weather, HTMLButtonElement>;
  hourVal?: HTMLElement;
  hourSlider?: HTMLInputElement;
  clockBtn?: HTMLButtonElement;
  auroraBtn?: HTMLButtonElement;
  presetBtns?: Map<string, HTMLButtonElement>;
  volMasterVal?: HTMLElement;
  volMasterSlider?: HTMLInputElement;
  volAmbVal?: HTMLElement;
  volAmbSlider?: HTMLInputElement;
  volFxVal?: HTMLElement;
  volFxSlider?: HTMLInputElement;
  muteBtn?: HTMLButtonElement;
  qualityBtns?: Map<QualityPreset, HTMLButtonElement>;
  sensVal?: HTMLElement;
  sensSlider?: HTMLInputElement;
  invertYBtn?: HTMLButtonElement;
  reducedMotionBtn?: HTMLButtonElement;
  compassToggleBtn?: HTMLButtonElement;
  runToggleBtn?: HTMLButtonElement;
  perfText?: HTMLElement;
  shareUrlInput?: HTMLInputElement;
  shareCopyMsg?: HTMLElement;
}

export class PaintedValleyHud {
  private root: HTMLElement;
  private engine: PaintedValleyEngine;
  private activeTab: MenuTab = 'season';
  private lastSnap: HudSnapshot | null = null;
  private shareCopiedMsg = '';
  private seedInputVal = '';
  private shareError: string | null;
  private viewKey = '';
  private bind: DynamicBindings = {};
  private lastShareUrl = '';

  constructor(root: HTMLElement, engine: PaintedValleyEngine, shareError: string | null = null) {
    this.root = root;
    this.engine = engine;
    this.shareError = shareError;
    this.seedInputVal = String(engine.getWorldSeed());
  }

  render(snap: HudSnapshot) {
    this.lastSnap = snap;
    const mode = snap.mapOpen ? 'atlas' :
      snap.entered && snap.uiHidden && !snap.paused
        ? 'hidden'
        : !snap.entered
          ? 'entry'
          : !snap.paused
            ? 'playing'
            : `paused:${this.activeTab}`;

    const showErr = Boolean(this.shareError && !snap.entered);
    const hasBackup = snap.isPreview && this.engine.hasBackupSave();
    const nextKey = `${mode}|err:${showErr ? 1 : 0}|prev:${snap.isPreview ? 1 : 0}|bk:${hasBackup ? 1 : 0}`;

    // Only rebuild DOM when view/tab/banner structure changes; otherwise patch in place!
    if (nextKey !== this.viewKey) {
      this.viewKey = nextKey;
      this.bind = {};
      this.root.innerHTML = '';

      if (mode === 'atlas') {
        mountAtlas(this.root,this.engine);
        return;
      }
      if (mode === 'hidden') {
        const restore = document.createElement('button');
        restore.className = 'pv-hud-btn pv-restore-ui';
        restore.textContent = 'Show UI (H)';
        restore.addEventListener('click', () => this.engine.toggleUiHidden());
        this.root.appendChild(restore);
        return;
      }

      if (showErr) {
        this.mountShareError();
      }
      if (snap.isPreview && (mode === 'playing' || mode === 'entry')) {
        this.mountPreviewBanner(hasBackup, mode === 'playing');
      }

      if (mode === 'entry') {
        this.mountEntry(snap);
      } else if (mode === 'playing') {
        this.mountPlaying();
      } else {
        this.mountPauseModal(snap);
      }
    }

    if (mode !== 'hidden') {
      this.patchDynamic(snap);
    }
  }

  private mountShareError() {
    const warn = document.createElement('div');
    warn.className = 'pv-preview-banner';
    const text = document.createElement('span');
    text.textContent = this.shareError ?? '';
    warn.appendChild(text);
    warn.appendChild(
      this.makeBtn('Dismiss', () => {
        this.shareError = null;
        if (this.lastSnap) this.render(this.lastSnap);
      }),
    );
    this.root.appendChild(warn);
    this.bind.shareErrorBanner = warn;
  }

  private mountPreviewBanner(hasBackup: boolean, compact: boolean) {
    const banner = document.createElement('details');
    banner.className = compact ? 'pv-preview-banner pv-preview-playing' : 'pv-preview-banner';
    const label = document.createElement('summary');
    label.title = 'Open preview options';
    banner.appendChild(label);
    banner.appendChild(
      this.makeBtn('Keep this valley', () => this.engine.keepPreviewValley(), 'pv-btn pv-btn-primary'),
    );
    if (hasBackup) {
      banner.appendChild(this.makeBtn('Return to my save', () => this.engine.returnToSavedValley()));
    }
    this.root.appendChild(banner);
    this.bind.previewBanner = banner;
    this.bind.previewText = label;
  }

  private mountEntry(snap: HudSnapshot) {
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
    card.appendChild(meta);
    this.bind.entryMeta = meta;

    const row = document.createElement('div');
    row.className = 'pv-btn-row';
    const enterBtn = this.makeBtn('Enter valley', () => this.engine.enterValley(), 'pv-btn pv-btn-primary');
    row.appendChild(enterBtn);
    card.appendChild(row);

    const warning = document.createElement('p');
    warning.className = 'pv-warning';
    warning.style.display = snap.storageWarning ? '' : 'none';
    card.appendChild(warning);
    this.bind.entryWarning = warning;

    wrap.appendChild(card);
    this.root.appendChild(wrap);
  }

  private mountPlaying() {
    const topbar = document.createElement('div');
    topbar.className = 'pv-topbar';

    const leftGroup = document.createElement('div');
    const compass = document.createElement('div');
    compass.className = 'pv-compass';
    leftGroup.appendChild(compass);
    this.bind.compass = compass;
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

    const map = this.makeBtn('Map',()=>this.engine.toggleMap(),'pv-hud-btn');
    map.title='World map (M)';
    actions.appendChild(map);
    const district=document.createElement('div');
    district.className='district-hint';
    leftGroup.appendChild(district);
    this.bind.district=district;
    actions.appendChild(hideBtn);
    actions.appendChild(menuBtn);
    topbar.appendChild(actions);
    this.root.appendChild(topbar);

    // Persistent landmark arrival banner (toggled via display, never recreated)
    const lm = document.createElement('div');
    lm.className = 'pv-landmark-banner';
    lm.style.display = 'none';
    const lmTitle = document.createElement('h2');
    lmTitle.className = 'pv-landmark-title';
    const lmSub = document.createElement('p');
    lmSub.className = 'pv-landmark-sub';
    lm.appendChild(lmTitle);
    lm.appendChild(lmSub);
    this.root.appendChild(lm);
    this.bind.landmarkBanner = lm;
    this.bind.landmarkTitle = lmTitle;
    this.bind.landmarkSub = lmSub;

    // Persistent context prompt
    const prompt = document.createElement('div');
    prompt.className = 'pv-prompt';
    prompt.style.display = 'none';
    this.root.appendChild(prompt);
    this.bind.prompt = prompt;

    // Persistent touch controls so joystick pointer capture is NEVER interrupted!
    this.mountTouchControls();
  }

  private mountTouchControls() {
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
      const maxR = Math.max(1, rect.width * 0.4);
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
      e.stopPropagation();
      activeId = e.pointerId;
      try {
        stick.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if unsupported
      }
      handleMove(e.clientX, e.clientY);
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId === activeId) {
        e.stopPropagation();
        handleMove(e.clientX, e.clientY);
      }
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
    stick.addEventListener('lostpointercapture', endStick);

    const btns = document.createElement('div');
    btns.className = 'pv-touch-buttons';

    const mkTouch = (label: string, onClick: () => void) => {
      const b = document.createElement('button');
      b.className = 'pv-touch-btn';
      b.textContent = label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        onClick();
      });
      return b;
    };

    const sitBtn = mkTouch('Sit', () => this.engine.triggerSitOrStand());
    const mountBtn = mkTouch('Ride', () => this.engine.triggerMountOrDismount());
    const bellBtn = mkTouch('Bell', () => this.engine.triggerBell());
    sitBtn.style.display = 'none';
    mountBtn.style.display = 'none';
    bellBtn.style.display = 'none';
    this.bind.touchSitBtn = sitBtn;
    this.bind.touchMountBtn = mountBtn;
    this.bind.touchBellBtn = bellBtn;

    btns.appendChild(sitBtn);
    btns.appendChild(mountBtn);
    btns.appendChild(bellBtn);
    const run = mkTouch('Run', () => this.engine.toggleTouchRun());
    const brake = mkTouch('Brake', () => {});
    brake.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      brake.setPointerCapture(e.pointerId);
      this.engine.setTouchBrake(true);
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) {
      brake.addEventListener(event, () => this.engine.setTouchBrake(false));
    }
    this.bind.touchBrakeBtn = brake;
    this.bind.touchRunBtn = run;
    btns.append(run, brake);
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
    header.insertBefore(this.makeBtn('Map',()=>this.engine.toggleMap()),header.lastChild);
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

    const body = document.createElement('div');
    body.className = 'pv-modal-body';

    if (this.activeTab === 'season') {
      const sField = document.createElement('div');
      sField.className = 'pv-field';
      const sLbl = document.createElement('span');
      sLbl.className = 'pv-label';
      sLbl.textContent = 'Season';
      sField.appendChild(sLbl);
      const sGrid = document.createElement('div');
      sGrid.className = 'pv-grid-2';
      const seasonBtns = new Map<Season, HTMLButtonElement>();
      SEASONS.forEach((s: Season) => {
        const b = this.makeBtn(capitalize(s), () => this.engine.setSeason(s), 'pv-btn');
        seasonBtns.set(s, b);
        sGrid.appendChild(b);
      });
      this.bind.seasonBtns = seasonBtns;
      sField.appendChild(sGrid);
      body.appendChild(sField);

      // Hour slider
      const hField = document.createElement('div');
      hField.className = 'pv-field';
      const hRow = document.createElement('div');
      hRow.className = 'pv-field-row';
      const hName = document.createElement('span');
      hName.className = 'pv-label';
      hName.textContent = 'Time of day';
      const hVal = document.createElement('span');
      hVal.className = 'pv-muted';
      hVal.style.fontVariantNumeric = 'tabular-nums';
      hRow.appendChild(hName);
      hRow.appendChild(hVal);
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
      hField.appendChild(hRow);
      hField.appendChild(slider);
      body.appendChild(hField);
      this.bind.hourVal = hVal;
      this.bind.hourSlider = slider;

      // Weather selector
      const wField = document.createElement('div');
      wField.className = 'pv-field';
      const wLbl = document.createElement('span');
      wLbl.className = 'pv-label';
      wLbl.textContent = 'Weather';
      wField.appendChild(wLbl);
      const wGrid = document.createElement('div');
      wGrid.className = 'pv-grid-2';
      const weatherBtns = new Map<Weather, HTMLButtonElement>();
      WEATHERS.forEach((w: Weather) => {
        const b = this.makeBtn(capitalize(w), () => this.engine.setWeather(w), 'pv-btn');
        weatherBtns.set(w, b);
        wGrid.appendChild(b);
      });
      this.bind.weatherBtns = weatherBtns;
      wField.appendChild(wGrid);
      body.appendChild(wField);

      // Freeze clock & aurora preview
      const tRow = document.createElement('div');
      tRow.className = 'pv-btn-row';
      const clockBtn = this.makeBtn('Pause clock', () => {
        if (this.lastSnap) this.engine.setClockFrozen(!this.lastSnap.clockFrozen);
      });
      const auroraBtn = this.makeBtn('Preview winter aurora', () => {
        if (!this.lastSnap) return;
        if (!this.lastSnap.auroraPreview) {
          this.engine.setSeason('winter');
          this.engine.setHour(22.5);
          this.engine.setAuroraPreview(true);
        } else {
          this.engine.setAuroraPreview(false);
        }
      });
      this.bind.clockBtn = clockBtn;
      this.bind.auroraBtn = auroraBtn;
      tRow.appendChild(clockBtn);
      tRow.appendChild(auroraBtn);
      body.appendChild(tRow);
    } else if (this.activeTab === 'views') {
      const note = document.createElement('p');
      note.className = 'pv-muted';
      note.textContent = 'Jump to a composed valley vantage point, or return to the traveler.';
      body.appendChild(note);

      const grid = document.createElement('div');
      grid.className = 'pv-grid-2';
      const presetBtns = new Map<string, HTMLButtonElement>();
      this.engine.getPresets().forEach((p) => {
        const b = this.makeBtn(p.label, () => {
          this.engine.applyCameraPreset(p.id);
          this.engine.setPaused(false);
        });
        presetBtns.set(p.id, b);
        grid.appendChild(b);
      });
      this.bind.presetBtns = presetBtns;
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
        ['Enter / Space', 'Enter the valley from opening view'],
        ['M · Harbor / Sky bridge','Choose a district. E boards or lands at a quay and calls the sky lift.'],
        ['W/S · A/D · Space','Sail either way, steer across the river and brake.'],
        ['WASD / Arrows', 'Walk, or pedal and steer bicycle'],
        ['Shift', 'Run (hold or toggle in Graphics)'],
        ['Space', 'Brake bicycle cleanly to a stop'],
        ['Mouse drag', 'Look 360° around and up at the sky'],
        ['Scroll wheel', 'Zoom camera in and out'],
        ['C', 'Recenter camera behind traveler'],
        ['E', 'Sit on nearby bench or stand up'],
        ['B', 'Mount or dismount bicycle'],
        ['F', 'Ring bicycle bell (people step aside)'],
        ['M', 'District map, seals and travel'],
        ['R', 'Return to last safe path'],
        ['H', 'Hide or show interface'],
        ['Esc', 'Open or close menu'],
      ];
      rows.forEach(([k, d]) => {
        const keyEl = document.createElement('span');
        keyEl.className = 'pv-key';
        keyEl.textContent = k;
        const descEl = document.createElement('span');
        descEl.textContent = d;
        tbl.appendChild(keyEl);
        tbl.appendChild(descEl);
      });
      body.appendChild(tbl);
    } else if (this.activeTab === 'sound') {
      const makeVolSlider = (label: string, initial: number, onChange: (v: number) => void) => {
        const f = document.createElement('div');
        f.className = 'pv-field';
        const row = document.createElement('div');
        row.className = 'pv-field-row';
        const lbl = document.createElement('span');
        lbl.className = 'pv-label';
        lbl.textContent = label;
        const val = document.createElement('span');
        val.className = 'pv-muted';
        val.style.fontVariantNumeric = 'tabular-nums';
        row.appendChild(lbl);
        row.appendChild(val);
        const sl = document.createElement('input');
        sl.type = 'range';
        sl.min = '0';
        sl.max = '1';
        sl.step = '0.05';
        sl.value = String(initial);
        sl.className = 'pv-range';
        sl.addEventListener('input', () => onChange(Number(sl.value)));
        f.appendChild(row);
        f.appendChild(sl);
        body.appendChild(f);
        return { val, sl };
      };
      const m = makeVolSlider('Master volume', settings.masterVolume, (v) =>
        this.engine.updateSettings({ masterVolume: v }),
      );
      const a = makeVolSlider('Ambience (wind & water)', settings.ambienceVolume, (v) =>
        this.engine.updateSettings({ ambienceVolume: v }),
      );
      const fx = makeVolSlider('Effects (steps, tires, bell)', settings.effectsVolume, (v) =>
        this.engine.updateSettings({ effectsVolume: v }),
      );
      this.bind.volMasterVal = m.val;
      this.bind.volMasterSlider = m.sl;
      this.bind.volAmbVal = a.val;
      this.bind.volAmbSlider = a.sl;
      this.bind.volFxVal = fx.val;
      this.bind.volFxSlider = fx.sl;

      const muteBtn = this.makeBtn('Mute sound', () => {
        const cur = this.engine.getSettings();
        this.engine.updateSettings({ muted: !cur.muted });
      });
      this.bind.muteBtn = muteBtn;
      body.appendChild(muteBtn);
    } else if (this.activeTab === 'graphics') {
      const qField = document.createElement('div');
      qField.className = 'pv-field';
      const qLbl = document.createElement('span');
      qLbl.className = 'pv-label';
      qLbl.textContent = 'Quality preset';
      qField.appendChild(qLbl);
      const qGrid = document.createElement('div');
      qGrid.className = 'pv-grid-2';
      const qualityBtns = new Map<QualityPreset, HTMLButtonElement>();
      (['low', 'balanced', 'high'] as QualityPreset[]).forEach((q) => {
        const b = this.makeBtn(capitalize(q), () => this.engine.updateSettings({ quality: q }), 'pv-btn');
        qualityBtns.set(q, b);
        qGrid.appendChild(b);
      });
      this.bind.qualityBtns = qualityBtns;
      qField.appendChild(qGrid);
      body.appendChild(qField);

      const sField = document.createElement('div');
      sField.className = 'pv-field';
      const sRow = document.createElement('div');
      sRow.className = 'pv-field-row';
      const sName = document.createElement('span');
      sName.className = 'pv-label';
      sName.textContent = 'Camera sensitivity';
      const sVal = document.createElement('span');
      sVal.className = 'pv-muted';
      sVal.style.fontVariantNumeric = 'tabular-nums';
      sRow.appendChild(sName);
      sRow.appendChild(sVal);
      const sl = document.createElement('input');
      sl.type = 'range';
      sl.min = '0.4';
      sl.max = '2.0';
      sl.step = '0.1';
      sl.value = String(settings.sensitivity);
      sl.className = 'pv-range';
      sl.addEventListener('input', () => this.engine.updateSettings({ sensitivity: Number(sl.value) }));
      sField.appendChild(sRow);
      sField.appendChild(sl);
      body.appendChild(sField);
      this.bind.sensVal = sVal;
      this.bind.sensSlider = sl;

      const toggles = document.createElement('div');
      toggles.className = 'pv-btn-row';
      const invertYBtn = this.makeBtn('Invert Y', () => {
        const cur = this.engine.getSettings();
        this.engine.updateSettings({ invertY: !cur.invertY });
      });
      const reducedMotionBtn = this.makeBtn('Reduced motion', () => {
        const cur = this.engine.getSettings();
        this.engine.updateSettings({ reducedMotion: !cur.reducedMotion });
      });
      const compassToggleBtn = this.makeBtn('Compass', () => {
        const cur = this.engine.getSettings();
        this.engine.updateSettings({ showCompass: !cur.showCompass });
      });
      const runToggleBtn = this.makeBtn('Run mode', () => {
        const cur = this.engine.getSettings();
        this.engine.updateSettings({ runToggle: !cur.runToggle });
      });
      this.bind.invertYBtn = invertYBtn;
      this.bind.reducedMotionBtn = reducedMotionBtn;
      this.bind.compassToggleBtn = compassToggleBtn;
      this.bind.runToggleBtn = runToggleBtn;
      toggles.appendChild(invertYBtn);
      toggles.appendChild(reducedMotionBtn);
      toggles.appendChild(compassToggleBtn);
      toggles.appendChild(runToggleBtn);
      body.appendChild(toggles);

      const perf = document.createElement('p');
      perf.className = 'pv-muted';
      perf.style.fontVariantNumeric = 'tabular-nums';
      this.bind.perfText = perf;
      body.appendChild(perf);
    } else if (this.activeTab === 'share') {
      const sf = document.createElement('div');
      sf.className = 'pv-field';
      const sTitle = document.createElement('span');
      sTitle.className = 'pv-label';
      sTitle.textContent = 'Share this valley';
      sf.appendChild(sTitle);
      const urlInput = document.createElement('input');
      urlInput.type = 'text';
      urlInput.readOnly = true;
      urlInput.className = 'pv-input';
      urlInput.addEventListener('click', () => urlInput.select());
      sf.appendChild(urlInput);
      this.bind.shareUrlInput = urlInput;

      const copyRow = document.createElement('div');
      copyRow.className = 'pv-btn-row';
      const msg = document.createElement('span');
      msg.className = 'pv-muted';
      this.bind.shareCopyMsg = msg;
      copyRow.appendChild(
        this.makeBtn(
          'Copy link',
          () => {
            const shareUrl = urlInput.value;
            if (navigator.clipboard?.writeText) {
              navigator.clipboard.writeText(shareUrl).then(
                () => {
                  this.shareCopiedMsg = 'Copied to clipboard.';
                  msg.textContent = this.shareCopiedMsg;
                },
                () => {
                  urlInput.select();
                  this.shareCopiedMsg = 'Select the link above to copy.';
                  msg.textContent = this.shareCopiedMsg;
                },
              );
            } else {
              urlInput.select();
              this.shareCopiedMsg = 'Select the link above to copy.';
              msg.textContent = this.shareCopiedMsg;
            }
          },
          'pv-btn pv-btn-primary',
        ),
      );
      copyRow.appendChild(msg);
      sf.appendChild(copyRow);
      body.appendChild(sf);

      const seedField = document.createElement('div');
      seedField.className = 'pv-field';
      const seedLbl = document.createElement('span');
      seedLbl.className = 'pv-label';
      seedLbl.textContent = 'Generate a different valley seed';
      seedField.appendChild(seedLbl);
      const sInput = document.createElement('input');
      sInput.type = 'text';
      sInput.value = this.seedInputVal;
      sInput.className = 'pv-input';
      sInput.addEventListener('input', () => {
        this.seedInputVal = sInput.value;
      });
      sInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          this.engine.startNewSeed(this.seedInputVal);
          this.engine.setPaused(false);
        }
      });
      seedField.appendChild(sInput);

      const sBtns = document.createElement('div');
      sBtns.className = 'pv-btn-row';
      sBtns.appendChild(
        this.makeBtn(
          'Load seed',
          () => {
            this.engine.startNewSeed(this.seedInputVal);
            this.engine.setPaused(false);
          },
          'pv-btn pv-btn-warm',
        ),
      );
      sBtns.appendChild(
        this.makeBtn('Random valley', () => {
          const r = Math.floor(Math.random() * 999999);
          this.seedInputVal = String(r);
          sInput.value = this.seedInputVal;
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
            sInput.value = this.seedInputVal;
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

  private patchDynamic(snap: HudSnapshot) {
    const settings = this.engine.getSettings();
    const b = this.bind;

    if (b.previewText) {
      b.previewText.textContent = snap.entered ? `Preview · ${snap.seed}` : `Previewing valley ${snap.seed}`;
    }
    if (b.entryMeta) {
      b.entryMeta.textContent = `Valley ${snap.seed} · ${capitalize(snap.season)} · ${formatClockTime(snap.hour)}`;
    }
    if (b.entryWarning) {
      b.entryWarning.style.display = snap.storageWarning ? '' : 'none';
      b.entryWarning.textContent = snap.storageWarning ?? '';
    }

    if(b.district){
      b.district.hidden=!!snap.activePreset||!settings.showCompass;
      b.district.textContent=this.engine.routeHint()??this.engine.journey.guide(this.engine.mapActor(),snap.headingDeg);
    }
    if (b.compass) {
      b.compass.style.display = settings.showCompass ? '' : 'none';
      if (settings.showCompass) {
        b.compass.textContent = `${headingToLabel(snap.headingDeg)} · ${capitalize(snap.season)} · ${formatClockTime(snap.hour)}`;
      }
    }
    if (b.landmarkBanner && b.landmarkTitle && b.landmarkSub) {
      if (snap.landmarkName) {
        b.landmarkBanner.style.display = '';
        b.landmarkTitle.textContent = snap.landmarkName;
        b.landmarkSub.textContent = snap.landmarkSubtitle ?? '';
      } else {
        b.landmarkBanner.style.display = 'none';
      }
    }
    if (b.prompt) {
      if (snap.contextPrompt) {
        b.prompt.style.display = '';
        b.prompt.classList.toggle('pv-key-hint', /^[BE] ·/.test(snap.contextPrompt));
        b.prompt.textContent = snap.contextPrompt;
      } else {
        b.prompt.style.display = 'none';
      }
    }
    if (b.touchRunBtn) b.touchRunBtn.style.display = !snap.activePreset && (snap.mode === 'foot'||snap.mode==='sky') ? '' : 'none';
    if (b.touchBrakeBtn) b.touchBrakeBtn.style.display = snap.mode==='boat'||snap.canRingBell ? '' : 'none';
    if (b.touchSitBtn) {
      b.touchSitBtn.style.display = snap.canSit ? '' : 'none';
      b.touchSitBtn.textContent = snap.harborAction??(snap.mode === 'sitting' ? 'Stand' : 'Sit');
    }
    if (b.touchMountBtn) {
      b.touchMountBtn.style.display = snap.canMount ? '' : 'none';
      b.touchMountBtn.textContent = snap.mode === 'bike' ? 'Dismount' : 'Ride';
    }
    if (b.touchBellBtn) {
      b.touchBellBtn.style.display = snap.canRingBell ? '' : 'none';
    }

    // Season tab
    b.seasonBtns?.forEach((btn, s) => {
      btn.className = snap.season === s ? 'pv-btn pv-btn-active' : 'pv-btn';
    });
    b.weatherBtns?.forEach((btn, w) => {
      btn.className = snap.weather === w ? 'pv-btn pv-btn-active' : 'pv-btn';
    });
    if (b.hourVal) b.hourVal.textContent = formatClockTime(snap.hour);
    if (b.hourSlider && document.activeElement !== b.hourSlider) {
      b.hourSlider.value = String(snap.hour);
    }
    if (b.clockBtn) {
      b.clockBtn.textContent = snap.clockFrozen ? 'Clock paused' : 'Pause clock';
      b.clockBtn.className = snap.clockFrozen ? 'pv-btn pv-btn-active' : 'pv-btn';
    }
    if (b.auroraBtn) {
      b.auroraBtn.textContent = snap.auroraPreview ? 'Aurora on' : 'Preview winter aurora';
      b.auroraBtn.className = snap.auroraPreview ? 'pv-btn pv-btn-active' : 'pv-btn';
    }

    // Views tab
    b.presetBtns?.forEach((btn, id) => {
      btn.className = snap.activePreset === id ? 'pv-btn pv-btn-active' : 'pv-btn';
    });

    // Sound tab
    if (b.volMasterVal) b.volMasterVal.textContent = `${Math.round(settings.masterVolume * 100)}%`;
    if (b.volMasterSlider && document.activeElement !== b.volMasterSlider) {
      b.volMasterSlider.value = String(settings.masterVolume);
    }
    if (b.volAmbVal) b.volAmbVal.textContent = `${Math.round(settings.ambienceVolume * 100)}%`;
    if (b.volAmbSlider && document.activeElement !== b.volAmbSlider) {
      b.volAmbSlider.value = String(settings.ambienceVolume);
    }
    if (b.volFxVal) b.volFxVal.textContent = `${Math.round(settings.effectsVolume * 100)}%`;
    if (b.volFxSlider && document.activeElement !== b.volFxSlider) {
      b.volFxSlider.value = String(settings.effectsVolume);
    }
    if (b.muteBtn) {
      b.muteBtn.textContent = settings.muted ? 'Unmute sound' : 'Mute sound';
      b.muteBtn.className = settings.muted ? 'pv-btn pv-btn-active' : 'pv-btn';
    }

    // Graphics tab
    b.qualityBtns?.forEach((btn, q) => {
      btn.className = settings.quality === q ? 'pv-btn pv-btn-active' : 'pv-btn';
    });
    if (b.sensVal) b.sensVal.textContent = `${settings.sensitivity.toFixed(1)}×`;
    if (b.sensSlider && document.activeElement !== b.sensSlider) {
      b.sensSlider.value = String(settings.sensitivity);
    }
    if (b.invertYBtn) {
      b.invertYBtn.textContent = settings.invertY ? 'Invert Y: On' : 'Invert Y: Off';
      b.invertYBtn.className = settings.invertY ? 'pv-btn pv-btn-active' : 'pv-btn';
    }
    if (b.reducedMotionBtn) {
      b.reducedMotionBtn.textContent = settings.reducedMotion ? 'Reduced motion: On' : 'Reduced motion: Off';
      b.reducedMotionBtn.className = settings.reducedMotion ? 'pv-btn pv-btn-active' : 'pv-btn';
    }
    if (b.compassToggleBtn) {
      b.compassToggleBtn.textContent = settings.showCompass ? 'Compass: On' : 'Compass: Off';
      b.compassToggleBtn.className = settings.showCompass ? 'pv-btn pv-btn-active' : 'pv-btn';
    }
    if (b.runToggleBtn) {
      b.runToggleBtn.textContent = settings.runToggle ? 'Run: Toggle' : 'Run: Hold Shift';
      b.runToggleBtn.className = settings.runToggle ? 'pv-btn pv-btn-active' : 'pv-btn';
    }
    if (b.perfText) {
      b.perfText.textContent = `${snap.fps} fps · ${snap.draws} draw calls · ${Math.round(snap.triangles / 1000)}k triangles`;
    }

    // Share tab
    if (b.shareUrlInput) {
      const shareUrl = buildShareUrl(snap.seed, snap.season, snap.hour);
      if (shareUrl !== this.lastShareUrl) {
        this.lastShareUrl = shareUrl;
        b.shareUrlInput.value = shareUrl;
      }
    }
    if (b.shareCopyMsg && b.shareCopyMsg.textContent !== this.shareCopiedMsg) {
      b.shareCopyMsg.textContent = this.shareCopiedMsg;
    }
  }

  private makeBtn(label: string, onClick: () => void, className = 'pv-btn'): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.className = className;
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }
}

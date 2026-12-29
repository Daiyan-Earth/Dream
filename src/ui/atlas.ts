import { inscriptions } from '../districts/journey';
import {ports,riverPoint,inlet} from '../voyage/basin';
import {destinations} from '../voyage/sky';
import { roadPoint } from '../districts/roads';
import type { PaintedValleyEngine } from '../game/engine';
import { realms, isles, ring, axis, district, dist } from '../districts/atlas';
import { createStream } from '../world/rng';
import type { Vec2 } from '../types';

// The ink drawing is projected directly from game coordinates, north up.
function chart(engine: PaintedValleyEngine) {
  const w = engine.journey.world,
    player = engine.mapActor();
  const rng = createStream(1, w.seed, 'atlas marks');
  const path = (points: Vec2[]) => points.map(({ x, z }) => x.toFixed(1) + ',' + z.toFixed(1)).join(' ');
  const symbols = [
    '<circle r="38"/><ellipse rx="14" ry="48" transform="rotate(45)"/><circle r="9" fill="currentColor"/>',
    '<path d="M-42 32V-6L-29-30 -18-6V26M-15 30V-12L0-52 15-12V30M18 26V-6L30-30 42-6V32Z"/>',
    '<path d="M-38 35L-30-25 -18-17 -15 35ZM38 35L30-25 18-17 15 35Z"/><circle cy="-19" r="21"/>',
    '<path d="M0-50V-29 M-16-18V26H16V-18M-28-16 0-34 28-16ZM-37 4 0-13 37 4ZM-47 26 0 8 47 26Z"/>',
    '<path d="M-5 39L-1 1 -25-12 M-1 7L28-18M-18 39H18"/><circle cy="-24" r="24"/><circle cx="-24" cy="-10" r="18"/><circle cx="24" cy="-10" r="18"/>',
    '<path d="M-30 35V-8Q-29-65 0-35T30-8V35ZM-14-35V33M0-33V33M14-21V33"/>',
    '<path d="M-20 38L-13-5H13L20 38ZM-30-17H30L13-5H-13ZM-17-28L-14-51 0-37 14-57 17-28Z"/>',
  ];
  let svg =
    '<svg viewBox="-768 -768 1536 1536" aria-label="Districts, ring road, village tracks, water and your position" role="img"><rect x="-768" y="-768" width="1536" height="1536" fill="#e7dbb8"/>';
  for (let id = 1; id <= 6; id++) {
    const a = axis(id - 0.5, 1650),
      b = axis(id + 0.5, 1650);
    svg +=
      '<path d="M0 0L' +
      a.x +
      ' ' +
      a.z +
      'L' +
      b.x +
      ' ' +
      b.z +
      'Z" fill="' +
      realms[id].ink +
      '" fill-opacity=".6" stroke="#59472b" stroke-opacity=".34" stroke-width="4"/>';
  }
  svg += '<circle r="350" fill="#baca96" stroke="#fff6d0" stroke-width="7"/>';
  for (let i = 0; i < 1100; i++) {
    const x = rng.int(-762, 762),
      z = rng.int(-762, 762),
      id = district(x, z);
    const line = [
      'M-6 4Q0-16 6 4M0 4v7',
      'M-15 7L-2-15 5 1 11-9 22 7',
      'M-22 4q12-10 23-5t21-2',
      'M-7 11L-7-10M0 9V-15M6 7V-9',
      'M0 9V-7M-8-6Q0-25 8-6Z',
      'M-12 0q11-20 24 0ZM0 0v10',
      'M-12 10V-4L-5-9 0-5V7L9 3V-11',
    ][id];
    svg +=
      '<path transform="translate(' +
      x +
      ' ' +
      z +
      ')" d="' +
      line +
      '" fill="none" stroke="#352f22" stroke-width="3" opacity=".23"/>';
  }
  const banks = Array.from({ length: 361 }, (_, k) => (k * Math.PI) / 180);
  const channel = [
    ...banks.map((a) => riverPoint(a, 16)),
    ...banks.reverse().map((a) => riverPoint(a, -16 - inlet(a))),
  ];
  svg += '<polygon points="' + path(channel) + '" fill="#519bb3"/>';
  const river = path(Array.from({ length: 361 }, (_, k) => riverPoint((k * Math.PI) / 180)));
  svg +=
    '<polyline points="' +
    river +
    '" fill="none" stroke="#26617b" stroke-width="29"/><polyline points="' +
    river +
    '" fill="none" stroke="#72d4d7" stroke-width="15"/>';
  for(const color of ['#80633e', '#fbe8ae']) {
    svg +=
      '<g fill="none" stroke="' +
      color +
      '" stroke-width="' +
      (color === '#80633e' ? 15 : 9) +
      '"><circle r="' +
      ring +
      '"/>';
    for (let i = 1; i <= 6; i++)
      svg += '<polyline points="' + path(Array.from({ length: 54 }, (_, k) => roadPoint(i, 350 + 5 * k))) + '"/>';
    svg += '</g>';
  }
  for(const port of ports)svg+='<circle cx="'+port.entry.x+'" cy="'+port.entry.z+'" r="19" fill="#144157" stroke="#ffeaaa" stroke-width="6"/>';
  for (const rd of w.roads)
    svg += '<polyline points="' + path(rd.points) + '" stroke="#fff1c4" fill="none" stroke-width="6"/>';
  for (const stream of [w.river, w.outlet])
    svg += '<polyline points="' + path(stream) + '" stroke="#457f8b" fill="none" stroke-width="13"/>';
  svg +=
    '<ellipse cx="' +
    w.pond.x +
    '" cy="' +
    w.pond.z +
    '" rx="' +
    w.pond.radiusX +
    '" ry="' +
    w.pond.radiusZ +
    '" fill="#457f8b"/>';
  for (const b of w.buildings)
    svg += '<rect x="' + b.x + '" y="' + b.z + '" width="10" height="10" fill="#9d5230"/>';
  for (const b of w.bridges)
    svg += '<path d="M' + b.x + ' ' + (b.z - 15) + 'v30" stroke="#432" stroke-width="9"/>';
  for (const s of w.dream.districts) {
    const t = s.id ? s : { x: s.x, z: s.z - 10 };
    svg +=
      '<g transform="translate(' +
      t.x +
      ' ' +
      t.z +
      ')" fill="#fff2c8" stroke="#263f43" color="#263f43" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">' +
      symbols[s.id] +
      '</g>';
    svg +=
      '<circle cx="' +
      s.seal.x +
      '" cy="' +
      s.seal.z +
      '" r="13" fill="' +
      (engine.journey.unlocked(s.id) ? '#ffe667' : '#fffefa') +
      '" stroke="#604327" stroke-width="4"/>';
  }
  if (player.bridge) {
    const { origin, end } = player.bridge;
    svg += '<polyline points="' + path([origin, end]) + '" fill="none" stroke="#fff3ae" stroke-width="10" stroke-dasharray="16 9"/>';
    svg += '<circle cx="' + end.x + '" cy="' + end.z + '" r="16" fill="#ffe58e" stroke="#34515d" stroke-width="5"/>';
  }
  for (const q of isles)
    svg +=
      '<path transform="translate(' +
      q.x +
      ' ' +
      q.z +
      ')" d="M0 -26L26 0 0 26 -26 0Z" stroke="#654635" stroke-width="5" fill="' +
      (engine.journey.unlocked(q.key) ? '#ffde7e' : '#ede3bf') +
      '"/>';
  svg +=
    '<g transform="translate(-684,-676)" text-anchor="middle" fill="#283e41"><text y="-24" font-size="34" font-weight="bold">N</text><path d="M0-14L-16 45 0 34 16 45Z"/></g>';
  svg +=
    '<g transform="translate(470,708)" fill="#3c382b"><path d="M0-12V0H200V-12" stroke="#3c382b" fill="none" stroke-width="5"/><text y="-16" x="100" text-anchor="middle" font-size="29">200 m</text></g>';
  if (dist(player, player.bike) > 18)
    svg +=
      '<text x="' +
      player.bike.x +
      '" y="' +
      player.bike.z +
      '" font-size="46" text-anchor="middle" fill="#263f43" stroke="#fff" stroke-width="6" paint-order="stroke">B</text>';
  return (
    svg +
    '<circle cx="' +
    player.x +
    '" cy="' +
    player.z +
    '" r="23" fill="#172e39" stroke="#fff" stroke-width="9"/><circle cx="' +
    player.x +
    '" cy="' +
    player.z +
    '" r="10" fill="#ff7545"/></svg>'
  );
}
export function mountAtlas(root: HTMLElement, engine: PaintedValleyEngine) {
  const j = engine.journey,
    w = j.world,
    p = engine.mapActor();
  const panel = document.createElement('div');
  panel.className = 'atlas-back';
  panel.innerHTML = `<section class="atlas" role="dialog" aria-modal="true" aria-label="World map">
 <div class="atlas-paper">${chart(engine)}</div>
 <div class="atlas-side"><div class="atlas-heading"><span>SEED ${w.seed} · ${j.count} / 7 SEALS</span><button aria-label="Close map" class="atlas-close">×</button></div>
 <h2>Seven Districts</h2><small class="atlas-key">◉ You　○ Seal　● Harbor　◇ Sky island　B Bicycle</small>
 <div class="atlas-list"></div><div class="atlas-info" aria-live="polite"></div><div class="atlas-go"><button>Mark seal</button><button>Travel</button></div>
 <div class="atlas-sky"></div></div></section>`;
  const find = (s: string) => panel.querySelector<HTMLElement>(s)!;
  const markers: HTMLButtonElement[] = [],
    rows: HTMLButtonElement[] = [];
  const mark = find('.atlas-go button'),
    travel = find('.atlas-go button+button');
  function select(id: number) {
    const r = realms[id],
      s = w.dream.districts[id];
    rows.forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i === id));
      markers[i].classList.toggle('chosen', i === id);
    });
    find('.atlas-info').innerHTML =
      `<strong>${r.place}</strong><small>${r.land} · ${Math.round(dist(p, s.seal))} m to seal</small><p>${r.story}</p>`;
    mark.textContent = j.target === id ? 'Unmark' : 'Mark seal';
    mark.onclick = () => {
      j.target = j.target === id ? null : id;
      engine.setPaused(false);
    };
    travel.onclick = () => {
      if (!engine.travel(id)) find('.atlas-info').textContent = 'Landing blocked. Select another district.';
    };
    const q = isles.findIndex((s) => s.key === id);
    const sky = find('.atlas-sky');
    sky.replaceChildren();
    for (const flight of [false, true]) {
      const b = document.createElement('button');
      b.textContent = flight ? 'Sky bridge' : 'Harbor';
      b.title = flight ? destinations(w)[id].name : ports[id].name;
      b.onclick = () => engine.travelPort(id, flight);
      sky.append(b);
    }
    const note = document.createElement('div');
    note.textContent = ports[id].name + ' → ' + destinations(w)[id].name;
    sky.append(note);
    const memory = document.createElement('small');
    memory.textContent =
      'Memories ' +
      j.echoCount +
      '/7 · ' +
      (j.echoes & (1 << id) ? inscriptions[id] : 'Find the crystal in the stone passage behind the market.');
    sky.append(memory);
    if (q !== -1 && j.unlocked(id)) {
      const up = document.createElement('button');
      up.textContent = '◇ Visit ' + isles[q].name;
      up.onclick = () => engine.travel(7 + q);
      sky.append(up);
    }
  }
  realms.forEach((r, id) => {
    const pin = document.createElement('button'),
      row = document.createElement('button');
    const a = id ? axis(id, roundLabel(id)) : { x: 0, z: -140 };
    function roundLabel(i: number) {
      return i === 1 ? 697 : i === 4 ? 695 : 385;
    }
    // Keep the arrival and seal markers legible beside the labels.
    if ([2, 3, 5, 6].includes(id)) a.z += Math.sign(a.z) * 132;
    pin.style.left = 50 + a.x / 15.36 + '%';
    pin.style.top = 50 + a.z / 15.36 + '%';
    pin.textContent = r.name;
    pin.onclick = row.onclick = () => select(id);
    row.innerHTML = `<i style="background:${r.ink}"></i>${r.name}<span>${j.unlocked(id) ? '✓' : '○'}</span>`;
    markers.push(pin);
    rows.push(row);
    find('.atlas-paper').append(pin);
    find('.atlas-list').append(row);
  });
  find('.atlas-close').onclick = () => engine.setPaused(false);
  panel.onclick = (e) => {
    if (e.target === panel) engine.setPaused(false);
  };
  root.append(panel);
  select(j.target ?? district(p.x, p.z));
  find('.atlas-close').focus({ preventScroll: true });
}

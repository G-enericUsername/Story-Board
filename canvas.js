'use strict';

const $ = selector => document.querySelector(selector);
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);

function socket(n, port) {
  const {w, h} = Story.size(n);
  let y = h / 2;
  if (n.type === 'condition') y = {in: 126, true: 141, false: 179}[port];
  if (n.type === 'choice' && port !== 'in') y = 124 + 44 * Number(port.slice(6));
  return {x: n.x + (port === 'in' ? 0 : w), y: n.y + y};
}

function curve(a, b) {
  const d = Math.max(19, (b.x - a.x) * .55);
  if (b.x < a.x - 20) {
    const y = (a.y + b.y) / 2 + (Math.abs(b.y - a.y) < 150 ? 136 : 0);
    return `M${a.x} ${a.y} C${a.x+78} ${a.y} ${a.x+78} ${y} ${a.x} ${y} L${b.x} ${y} C${b.x-78} ${y} ${b.x-78} ${b.y} ${b.x} ${b.y}`;
  }
  return `M${a.x} ${a.y} C${a.x+d} ${a.y} ${b.x-d} ${b.y} ${b.x} ${b.y}`;
}

// go around cards that get in the way
function route(a, b, nodes, from, to) {
  const reverse = b.x < a.x - 20;
  if (!reverse && b.x - a.x < 115) return curve(a,b);
  const left = Math.min(a.x,b.x), right = Math.max(a.x,b.x);
  let top = Infinity, bottom = -Infinity;
  let blocked = reverse;
  for (const n of nodes) {
    if (n.type === 'interaction' || (!reverse && (n === from || n === to))) continue;
    const {w,h} = Story.size(n);
    if (n.x > right || n.x+w < left) continue;
    top = Math.min(top, n.y-24);
    bottom = Math.max(bottom, n.y+h+24);
    if (n.y-8 < Math.max(a.y,b.y) && n.y+h+8 > Math.min(a.y,b.y)) blocked = true;
  }
  if (!blocked || !Number.isFinite(top)) return curve(a,b);
  const travel = y => Math.abs(y-a.y) + Math.abs(y-b.y);
  const y = travel(top) < travel(bottom) ? top : bottom;
  const dx = reverse ? 34 : 24;
  const x1 = a.x+dx, x2 = b.x-dx;
  const sign = reverse ? -1 : 1;
  return `M${a.x} ${a.y} C${x1+11} ${a.y} ${x1-12} ${y} ${x1+sign*12} ${y}
    H${x2-sign*12} C${x2+12} ${y} ${x2-11} ${b.y} ${b.x} ${b.y}`;
}

class CanvasEditor {
  constructor(ui) {
    this.ui = ui;
    this.area = $('#viewport');
    this.view = {x: 0, y: 0, k: 1};
    this.selected = null;
    this.selectedWire = null;
    this.gesture = null;
    this.pending = null;
    this.autoFit = true;
    this.mode('select');
    this.bind();
  }

  get nodes() { return this.ui.story().nodes; }
  get groups() { return Story.frames(this.ui.story()); }
  node(id) { return this.nodes.find(n => n.id === id); }
  el(id) { return document.getElementById('node-' + id); }
  members(group) {
    const groups = this.groups;
    return this.nodes.filter(n => n.type !== 'interaction' && Story.groupOf(n, groups) === group);
  }

  // account for zoom here too
  world(x, y) {
    const r = this.area.getBoundingClientRect();
    return {x: (x - r.left - this.view.x) / this.view.k, y: (y - r.top - this.view.y) / this.view.k};
  }
  middle() {
    const r = this.area.getBoundingClientRect();
    return this.world(r.left + r.width / 2, r.top + r.height / 2);
  }
  bounds() {
    const b = {left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity};
    this.nodes.forEach(n => {
      b.left = Math.min(b.left, n.x);
      b.top = Math.min(b.top, n.y);
      b.right = Math.max(b.right, n.x + Story.size(n).w);
      b.bottom = Math.max(b.bottom, n.y + Story.size(n).h);
    });
    return b;
  }
  fit() {
    this.autoFit = true;
    if (!this.nodes.length) this.view = {x: 0, y: 0, k: 1};
    else {
      const b = this.bounds();
      const {clientWidth: w, clientHeight: h} = this.area;
      const k = Math.max(.05, Math.min(1.25, (w - Math.min(w * .085, 94)) / (b.right - b.left), (h - 145) / (b.bottom - b.top)));
      this.view = {k, x: (w - (b.left + b.right) * k) / 2, y: (h - 32 - (b.top + b.bottom) * k) / 2};
    }
    this.transform();
  }
  zoom(factor, x, y) {
    const r = this.area.getBoundingClientRect();
    const c = this.world(x ?? r.left + r.width / 2, y ?? r.top + r.height / 2);
    const k = Math.max(.05, Math.min(this.view.k * factor, 2.5));
    this.view.x += (this.view.k - k) * c.x;
    this.view.y += (this.view.k - k) * c.y;
    this.view.k = k;
    this.autoFit = false;
    this.transform();
  }
  transform() {
    const {x, y, k} = this.view;
    $('#world').style.transform = `translate(${x}px, ${y}px) scale(${k})`;
    const spacing = k * (k < .35 ? 88 : k < .7 ? 44 : 22);
    this.area.style.backgroundSize = `${spacing}px ${spacing}px`;
    this.area.style.backgroundPosition = `${x}px ${y}px`;
    $('#zoom').textContent = Math.round(k * 100) + '%';
    this.drawMap();
  }
  drawMap() {
    const map = $('#minimap');
    map.hidden = !this.nodes.length;
    if (map.hidden || map.classList.contains('collapsed')) return;
    const {x, y, k} = this.view;
    const v = {x: -x/k, y: -y/k, w: this.area.clientWidth/k, h: this.area.clientHeight/k};
    if (!this.mapDrag) {
      const b = this.bounds();
      const l = Math.min(v.x, b.left), t = Math.min(v.y, b.top);
      const w = Math.max(v.x + v.w, b.right) - l, h = Math.max(v.y + v.h, b.bottom) - t;
      const s = Math.min(160/w, 82/h);
      this.mapView = {s, x: (178 - w*s)/2 - l*s, y: (98 - h*s)/2 - t*s};
    }
    const m = this.mapView;
    const rect = (n, color, cls) => `<rect class="${cls}" x="${m.x+n.x*m.s}" y="${m.y+n.y*m.s}" width="${n.w*m.s}" height="${n.h*m.s}" rx="2" fill="${color}"/>`;
    const boxes = this.nodes.filter(n => n.type !== 'interaction').map(n =>
      rect({...n, w: Story.size(n).w, h: Story.size(n).h}, this.color(n), 'small-node'));
    $('#minimap svg').innerHTML = this.groups.map(g => rect(g, '#343247', 'small-group')).join('') +
      boxes.join('') + rect(v, 'none', 'small-view');
  }

  color(n) {
    return this.ui.speaker(n)?.color || `var(--${n.type})`;
  }
  port(n, key, connected) {
    const y = socket(n, key).y - n.y;
    const label = key === 'in' ? 'Input' : key === 'next' ? 'Output' :
      n.type === 'choice' ? n.options[Number(key.slice(6))] : key;
    const title = label + (key === 'in' ? ' · Connect from another node' : ' · Drag to connect, or click to add');
    return `<button type="button" class="port ${key} ${connected ? 'linked' : ''}" data-port="${key}" style="top:${y}px"
      aria-label="${escapeHTML(label)}" title="${escapeHTML(title)}"></button>`;
  }
  markup(n, targets) {
    const {w, h} = Story.size(n);
    const kind = n.type;
    const more = `<button class="icon-btn more" data-action="menu" title="Node actions" aria-label="Node actions">${icon('more')}</button>`;
    let inner = '';
    if (kind === 'interaction') {
      inner = `<div class="frame-head">${icon(kind, 21)}<button data-action="edit" title="Rename interaction">${escapeHTML(n.name)}</button>
        <div class="grow"></div>${more}</div>` +
        ['nw','ne','sw','se'].map(dir => `<span data-resize="${dir}" class="resize ${dir}">${dir === 'se' ? icon('resize',20) : ''}</span>`).join('');
    } else if (kind === 'start' || kind === 'end') {
      inner = `${icon(kind, 20)} ${Story.types[kind].title}`;
    } else {
      const speaker = this.ui.speaker(n)?.name || 'Narrator';
      const title = kind === 'dialogue' ? `<button data-action="speaker" title="Change speaker">${icon('dialogue',20)}<span>${escapeHTML(speaker)}</span>${icon('down',15)}</button>`
        : `${icon(kind,21)}<span>${Story.types[kind].title}</span>`;
      const prompt = {dialogue:'Write a line…', condition:'Describe a condition…', choice:'Choose a response'}[kind];
      inner = `<div class="node-head">${title}<div class="grow"></div>${more}</div>
        <button class="node-text ${n.text ? '' : 'placeholder'}" data-action="edit" title="${escapeHTML(n.text || 'Click to edit')}"><span>${escapeHTML(n.text || prompt)}</span></button>`;
      if (kind === 'condition') inner += `<div class="branch true">${icon('check',16)}True</div><div class="branch false">${icon('close',16)}False</div>`;
      if (kind === 'choice') inner += n.options.map((option,i) =>
        `<button class="answer" data-action="edit" title="${escapeHTML(option)}"><b>${i+1}</b><span>${escapeHTML(option)}</span></button>`).join('');
    }
    if (Story.hasInput(n)) inner += this.port(n, 'in', targets.has(n.id));
    for (const port of Story.outputs(n)) inner += this.port(n, port, !!n.links[port]);
    return `<div class="node ${kind} ${this.selected === n.id ? 'selected' : ''}" id="node-${n.id}" data-id="${n.id}"
      tabindex="0" role="group" aria-label="${Story.types[kind].title}" style="--accent:${this.color(n)};--ink:${Colors.textColor(this.color(n))};left:${n.x}px;top:${n.y}px;width:${w}px;height:${h}px">${inner}</div>`;
  }
  render() {
    const targets = new Set(this.nodes.flatMap(n => Object.values(n.links)));
    $('#frames').innerHTML = this.groups.map(n => this.markup(n, targets)).join('');
    $('#cards').innerHTML = this.nodes.filter(n => n.type !== 'interaction').map(n => this.markup(n, targets)).join('');
    $('#empty').hidden = this.nodes.length > 0;
    this.drawLinks();
    this.drawMap();
  }
  drawLinks() {
    const index = new Map(this.nodes.map(n => [n.id, n]));
    const lines = [];
    for (const n of this.nodes) {
      for (const [port, id] of Object.entries(n.links)) {
        const to = index.get(id);
        if (!to) continue;
        const a = socket(n, port), b = socket(to, 'in');
        const d = route(a, {x:b.x-12, y:b.y}, this.nodes, n, to) + 'h12';
        const color = n.type === 'condition' ? `var(--${port})` : 'var(--wire)';
        const selected = this.selectedWire?.from === n.id && this.selectedWire.port === port;
        const output = n.type === 'choice' ? n.options[Number(port.slice(6))] : port;
        lines.push(`<g data-from="${n.id}" data-output="${port}" class="${selected ? 'selected-wire' : ''}" tabindex="0"
          role="button" aria-label="${Story.types[n.type].title} · ${escapeHTML(output)} to ${Story.types[to.type].title}" style="color:${color}">
          <path class="wire" d="${d}"/><path class="wire-hit" d="${d}"><title>Click to select · Backspace to disconnect</title></path>
          <path class="arrow" d="M${b.x-17} ${b.y-4}l5 4-5 4"/></g>`);
      }
    }
    if (this.pending) {
      const {node, port, point} = this.pending;
      const p = socket(node, port);
      lines.push(`<path class="wire ghost" d="${port === 'in' ? curve(point,p) : curve(p,point)}"/>`);
    }
    $('#links').innerHTML = lines.join('');
  }

  select(id) {
    this.selectedWire = null;
    $('#links .selected-wire')?.classList.remove('selected-wire');
    this.el(this.selected)?.classList.remove('selected');
    this.selected = id;
    this.el(id)?.classList.add('selected');
  }
  selectWire(wire) {
    this.select(null);
    this.selectedWire = {from:wire.dataset.from, port:wire.dataset.output};
    wire.classList.add('selected-wire');
  }
  mode(value) {
    this.tool = value;
    for (const tool of ['hand','select']) $('#'+tool).setAttribute('aria-pressed', tool === value);
    this.area.classList.toggle('pan-tool', value === 'hand');
  }
  // try a few spots nearby
  place(n, center, exact = false) {
    const {w,h} = Story.size(n);
    n.x = Math.round(center.x - w/2);
    n.y = Math.round(center.y - h/2);
    if (exact || n.type === 'interaction') return;
    const overlap = (x,y) => this.nodes.some(m => m.type !== 'interaction' &&
      m.x < x+w+16 && m.x+Story.size(m).w+16 > x && m.y < y+h+16 && m.y+Story.size(m).h+16 > y);
    for (let ring = 0; ring < 100; ring++) {
      for (let dx = 0; dx <= ring; dx++) {
        const dy = ring-dx;
        for (const [x,y] of [[dx,dy],[dx,-dy],[-dx,dy],[-dx,-dy]]) {
          if (!overlap(n.x+x*48,n.y+y*48)) {
            n.x += x*48; n.y += y*48;
            return;
          }
        }
      }
    }
  }
  // scoot the rest over a bit for the new node
  makeRoom(n, from, port) {
    const to = this.node(from.links[port]);
    const groups = this.groups;
    const group = Story.groupOf(from,groups);
    const start = socket(from,port).x;
    if (to.x < start || Story.groupOf(to,groups) !== group) return;
    const {w,h} = Story.size(n);
    const column = to.x;
    const shift = Math.max(0, start + 52 + w + 52 - column);
    n.x = Math.round((start + column + shift - w)/2);
    n.y = Math.round(socket(to,'in').y - (socket(n,'in').y - n.y));
    if (group) n.y = Math.max(n.y, group.y + 62);
    const members = this.nodes.filter(m => m.type !== 'interaction' && Story.groupOf(m,groups) === group);
    const blocked = members.some(m => m.x < column && m.x + Story.size(m).w > n.x - 12 &&
      m.y < n.y + h + 12 && m.y + Story.size(m).h > n.y - 12);
    if (blocked) { this.place(n, Story.center(n)); return; }
    for (const m of members) if (m.x >= column) m.x += shift;
    if (group) {
      group.w += shift;
      group.h = Math.max(group.h, n.y + h + 24 - group.y);
    }
  }
  reveal(n) {
    const {x,y,k} = this.view;
    const {w,h} = Story.size(n);
    const sw = this.area.clientWidth, sh = this.area.clientHeight;
    const left = x + n.x*k, top = y + n.y*k;
    if (left < 12 || left+w*k > sw-12 || top < 12 || top+h*k > sh-80) this.fit();
  }

  beginLink(node, port, point) {
    this.select(node.id);
    this.pending = {node, port, point};
    this.area.classList.add('connecting');
    $('#tip').textContent = (port === 'in' ? 'Choose an output' : 'Choose a destination or an empty spot') + '  ·  Esc to cancel';
    $('#tip').hidden = false;
    this.drawLinks();
  }
  clearLink() {
    if (!this.pending) return;
    this.pending = null;
    this.area.classList.remove('connecting');
    $('#tip').hidden = true;
    this.drawLinks();
  }
  finishLink(e) {
    const pending = this.pending;
    const target = document.elementFromPoint(e.clientX,e.clientY);
    const other = this.node(target?.closest('[data-id]')?.dataset.id);
    const key = target?.closest('[data-port]')?.dataset.port;
    this.clearLink();
    if (!target || !this.area.contains(target) || target.closest('.overlay')) return;
    if (!other || other.type === 'interaction') {
      const source = pending.port === 'in' ? null : pending;
      if (source) this.ui.addMenu(e, source);
      else this.ui.toast('Connect an output to this input.');
      return;
    }
    if (other === pending.node) return;
    if (pending.port === 'in') {
      const keys = Story.outputs(other);
      const output = key || (keys.length === 1 ? keys[0] : null);
      if (keys.includes(output)) this.ui.link(other, output, pending.node);
      else this.ui.toast('Choose a specific output on the right of the node.');
    } else if (Story.hasInput(other) && (!key || key === 'in')) {
      this.ui.link(pending.node, pending.port, other);
    } else this.ui.toast('Choose an input on the left of a node.');
  }

  down(e) {
    if (e.target.closest('.overlay, #empty') || e.button > 1 || this.gesture || this.pinch) return;
    e.preventDefault();
    this.area.focus({preventScroll:true});
    const n = this.node(e.target.closest('[data-id]')?.dataset.id);
    const port = e.target.closest('[data-port]')?.dataset.port;
    const action = e.target.closest('[data-action]')?.dataset.action;
    const resize = e.target.closest('[data-resize]')?.dataset.resize;
    const wire = e.target.closest('[data-from]');
    const base = {x:e.clientX, y:e.clientY, pointer:e.pointerId, moved:false};
    if (this.pending) {
      this.finishLink(e);
    } else if (this.tool === 'hand' || this.space || e.button === 1) {
      this.gesture = {...base, kind:'pan', view:{...this.view}};
    } else if (port) {
      this.beginLink(n, port, this.world(e.clientX,e.clientY));
      this.gesture = {...base, kind:'link'};
    } else if (wire) {
      this.selectWire(wire);
      this.ui.wireMenu(e, this.node(wire.dataset.from), wire.dataset.output);
    } else if (n) {
      this.select(n.id);
      const moving = n.type === 'interaction' && !resize ? [n,...this.members(n)] : [n];
      this.gesture = {...base, kind:'move', n, action, resize,
        originals: moving.map(node => ({node, x:node.x, y:node.y})), w:n.w, h:n.h};
    } else {
      this.select(null);
      this.gesture = {...base, kind:'pan', view:{...this.view}};
    }
  }
  move(e) {
    const g = this.gesture;
    if (g && e.pointerId !== g.pointer) return;
    if (this.pending) {
      this.pending.point = this.world(e.clientX, e.clientY);
      this.drawLinks();
    }
    if (!g) return;
    const dx = e.clientX-g.x, dy = e.clientY-g.y;
    if (Math.hypot(dx,dy) >= 4) g.moved = true;
    if (!g.moved) return;
    if (g.kind === 'pan') {
      this.autoFit = false;
      Object.assign(this.view, {x:g.view.x+dx, y:g.view.y+dy});
      this.area.classList.add('panning');
      this.transform();
    }
    if (g.kind === 'template') {
      g.ghost.style.transform = `translate(${e.clientX+10}px, ${e.clientY+10}px)`;
      g.ghost.hidden = false;
    }
    if (g.kind !== 'move') return;
    const u = Math.round(dx/this.view.k), v = Math.round(dy/this.view.k);
    if (g.resize) {
      const left = g.resize.includes('w'), top = g.resize.includes('n');
      g.n.w = Math.max(230, g.w + (left ? -u : u));
      g.n.h = Math.max(120, g.h + (top ? -v : v));
      g.n.x = g.originals[0].x + (left ? g.w - g.n.w : 0);
      g.n.y = g.originals[0].y + (top ? g.h - g.n.h : 0);
      Object.assign(this.el(g.n.id).style, {width:g.n.w+'px', height:g.n.h+'px'});
    } else {
      for (const {node,x,y} of g.originals) Object.assign(node, {x:x+u, y:y+v});
    }
    for (const {node} of g.originals) {
      Object.assign(this.el(node.id).style, {left:node.x+'px', top:node.y+'px'});
    }
    this.drawLinks();
    this.drawMap();
  }
  up(e) {
    const g = this.gesture;
    if (!g || e.pointerId !== g.pointer) return;
    this.gesture = null;
    this.area.classList.remove('panning');
    if (g.kind === 'template') {
      g.ghost.remove();
      const at = document.elementFromPoint(e.clientX,e.clientY);
      if (!g.moved) this.ui.add(g.type);
      else if (this.area.contains(at)) this.ui.add(g.type, this.world(e.clientX,e.clientY), null, true);
    }
    if (g.kind === 'link' && g.moved && this.pending) this.finishLink(e);
    if (g.kind === 'move') {
      if (g.moved) this.ui.commit();
      else if (!g.resize) this.activate(g.n, g.action, e);
    }
  }
  activate(n, action, e) {
    this.select(n.id);
    if (action === 'menu') this.ui.nodeMenu(e,n);
    if (action === 'speaker') this.ui.speakerMenu(e,n);
    if (action === 'edit') this.ui.edit(n);
    if (!action && ['start','end'].includes(n.type)) this.ui.nodeMenu(e,n);
  }
  cancel() {
    const g = this.gesture;
    if (g?.kind === 'move') {
      for (const {node,x,y} of g.originals) Object.assign(node,{x,y});
      if (g.resize) Object.assign(g.n,{w:g.w,h:g.h});
      this.render();
    }
    g?.ghost?.remove();
    this.gesture = null;
    this.area.classList.remove('panning');
    this.clearLink();
  }

  bind() {
    const fingers = touches => {
      const [a,b] = touches;
      return {
        x:(a.clientX+b.clientX)/2, y:(a.clientY+b.clientY)/2,
        distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))
      };
    };
    this.area.addEventListener('touchstart', e => {
      if (e.touches.length !== 2) return;
      this.cancel();
      this.pinch = fingers(e.touches);
    }, {passive:true});
    this.area.addEventListener('touchmove', e => {
      if (!this.pinch || e.touches.length !== 2) return;
      const start = this.pinch, next = fingers(e.touches);
      this.view.x += next.x-start.x;
      this.view.y += next.y-start.y;
      this.zoom(next.distance/start.distance, next.x, next.y);
      this.pinch = next;
    }, {passive:true});
    const stopPinch = () => { this.pinch = null; };
    this.area.addEventListener('touchend', stopPinch);
    this.area.addEventListener('touchcancel', stopPinch);
    this.area.addEventListener('pointerdown', e => this.down(e));
    this.area.addEventListener('focusin', e => {
      if (this.pending) return;
      const wire = e.target.closest('[data-from]');
      const node = e.target.closest('[data-id]');
      if (wire) this.selectWire(wire);
      else if (node) this.select(node.dataset.id);
    });
    this.area.addEventListener('click', e => {
      if (e.detail !== 0) return;
      const n = this.node(e.target.closest('[data-id]')?.dataset.id);
      if (!n) return;
      const r = e.target.getBoundingClientRect();
      const at = {clientX:r.left+r.width/2,clientY:r.top+r.height/2};
      const port = e.target.dataset.port;
      if (this.pending) this.finishLink(at);
      else if (port) this.beginLink(n,port,this.world(at.clientX,at.clientY));
      else this.activate(n, e.target.dataset.action, at);
    });
    $('#templates').addEventListener('pointerdown', e => {
      const item = e.target.closest('[data-type]');
      if (!item || e.button !== 0) return;
      e.preventDefault();
      this.cancel();
      const ghost = item.cloneNode(true);
      ghost.hidden = true;
      ghost.classList.add('drag-copy');
      document.body.append(ghost);
      this.gesture = {kind:'template', type:item.dataset.type, ghost, x:e.clientX, y:e.clientY, pointer:e.pointerId};
    });
    $('#templates').addEventListener('click', e => {
      const item = e.target.closest('[data-type]');
      if (item && e.detail === 0) this.ui.add(item.dataset.type);
    });
    document.addEventListener('pointermove', e => this.move(e));
    document.addEventListener('pointerup', e => this.up(e));
    document.addEventListener('pointercancel', () => this.cancel());
    window.addEventListener('blur', () => { this.cancel(); this.space = false; });
    this.area.addEventListener('contextmenu', e => {
      e.preventDefault();
      this.cancel();
      const n = this.node(e.target.closest('[data-id]')?.dataset.id);
      const wire = e.target.closest('[data-from]');
      if (wire) {
        this.selectWire(wire);
        this.ui.wireMenu(e, this.node(wire.dataset.from), wire.dataset.output);
      } else if (n) { this.select(n.id); this.ui.nodeMenu(e,n); }
      else { this.select(null); this.ui.addMenu(e); }
    });
    this.area.addEventListener('wheel', e => {
      e.preventDefault();
      if (this.gesture) return;
      this.zoom(Math.exp(-Math.sign(e.deltaY) * .125), e.clientX, e.clientY);
      if (this.pending) this.move(e);
    }, {passive:false});
    for (const mode of ['hand', 'select']) $('#'+mode).onclick = () => { this.cancel(); this.mode(mode); };
    $('#zoom-in').onclick = () => this.zoom(1.2);
    $('#zoom-out').onclick = () => this.zoom(1/1.2);
    $('#zoom').onclick = () => this.zoom(1/this.view.k);
    $('#fit').onclick = () => this.fit();
    $('#toggle-map').onclick = () => { $('#minimap').classList.toggle('collapsed'); this.drawMap(); };
    const map = $('#minimap svg');
    const panMap = e => {
      const rect = map.getBoundingClientRect(), m = this.mapView;
      this.view.x = this.area.clientWidth/2 - this.view.k*((e.clientX-rect.left)*178/rect.width-m.x)/m.s;
      this.view.y = this.area.clientHeight/2 - this.view.k*((e.clientY-rect.top)*98/rect.height-m.y)/m.s;
      this.autoFit = false;
      this.transform();
    };
    map.onpointerdown = e => { map.setPointerCapture(e.pointerId); this.mapDrag = true; panMap(e); };
    map.onpointermove = e => { if (this.mapDrag) panMap(e); };
    map.onlostpointercapture = () => { this.mapDrag = false; this.drawMap(); };
    new ResizeObserver(() => this.autoFit ? this.fit() : this.transform()).observe(this.area);
  }
}

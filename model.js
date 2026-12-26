'use strict';

const Story = (() => {
  const palette = ['#b79aff', '#71c4ff', '#68dabc', '#ff9eaf', '#ffbd71', '#e79af8', '#d0de70', '#a4adff'];
  const types = {
    dialogue: { title: 'Dialogue', w: 226, h: 146, outputs: ['next'] },
    choice: { title: 'Player choice', w: 250, h: 196 },
    condition: { title: 'Condition', w: 216, h: 202, outputs: ['true', 'false'] },
    interaction: { title: 'Interaction', w: 560, h: 320, outputs: [] },
    start: { title: 'Start', w: 100, h: 50, outputs: ['next'] },
    end: { title: 'End', w: 92, h: 50, outputs: [] }
  };
  const uid = () => crypto.randomUUID();
  const blank = (name = 'Untitled story') => ({version: 1, name, characters: [], nodes: []});
  function create(type, x, y, fields = {}) {
    const node = {id: uid(), type, x, y, links: {}};
    if (type === 'interaction') Object.assign(node, {w: types[type].w, h: types[type].h, name: 'New interaction'});
    if (type === 'dialogue') node.speaker = '';
    if (type === 'choice') Object.assign(node, {text: '', options: ['Yes', 'No']});
    if (type === 'dialogue' || type === 'condition') node.text = '';
    return Object.assign(node, fields);
  }

  const outputs = n => n.type === 'choice' ? n.options.map((_, i) => 'option' + i) : types[n.type].outputs;
  function size(n) {
    if (n.type === 'interaction') return n;
    if (n.type === 'choice') return {w: types.choice.w, h: 108 + 44 * n.options.length};
    return types[n.type];
  }
  const hasInput = n => n.type !== 'start' && n.type !== 'interaction';
  const center = n => ({x: n.x + size(n).w / 2, y: n.y + size(n).h / 2});
  const frames = story => story.nodes.filter(n => n.type === 'interaction');

  // if two frames overlap, the smaller one wins
  function groupOf(node, groups) {
    const p = center(node);
    return groups.reduce((best, g) => {
      const inside = p.x >= g.x && p.y >= g.y && p.x <= g.x + g.w && p.y <= g.y + g.h;
      return inside && (!best || g.w * g.h <= best.w * best.h) ? g : best;
    }, null);
  }

  // only keep the bits we know how to load
  function validate(data) {
    const fail = () => { throw new Error('Invalid StoryBoard project. Open a JSON file exported by StoryBoard.'); };
    if (data?.version !== 1 || !Array.isArray(data.nodes) || !Array.isArray(data.characters)) fail();
    const string = (v, required = false) => {
      if (typeof v !== 'string' || (required && !v.trim())) fail();
      return v;
    };
    const id = v => /^[a-zA-Z0-9_-]{1,80}$/.test(string(v)) ? v : fail();
    const number = v => Number.isFinite(v) && Math.abs(v) <= 10000000 ? v : fail();
    const story = blank(string(data.name, true));
    story.characters = data.characters.map(c => {
      if (!/^#[0-9a-f]{6}$/i.test(string(c.color))) fail();
      return {id: id(c.id), name: string(c.name, true), color: c.color};
    });
    const cast = new Set(story.characters.map(c => c.id));
    if (cast.size !== story.characters.length) fail();
    story.nodes = data.nodes.map(n => {
      if (!Object.hasOwn(types, string(n.type))) fail();
      const copy = create(n.type, number(n.x), number(n.y), {id: id(n.id)});
      if (n.type === 'interaction') {
        if (number(n.w) < 230 || number(n.h) < 120) fail();
        Object.assign(copy, {w: n.w, h: n.h, name: string(n.name, true)});
      }
      if ('text' in copy) copy.text = string(n.text);
      if (n.type === 'dialogue') {
        if (n.speaker !== '' && !cast.has(n.speaker)) fail();
        copy.speaker = n.speaker;
      }
      if (n.type === 'choice') {
        if (!Array.isArray(n.options) || n.options.length < 2) fail();
        copy.options = n.options.map(option => string(option, true));
      }
      for (const port of outputs(copy)) {
        if (n.links?.[port] != null) copy.links[port] = id(n.links[port]);
      }
      return copy;
    });
    const index = new Map(story.nodes.map(n => [n.id, n]));
    if (index.size !== story.nodes.length) fail();
    for (const n of story.nodes) {
      for (const target of Object.values(n.links)) {
        if (!index.has(target) || !hasInput(index.get(target)) || target === n.id) fail();
      }
    }
    return story;
  }

  // dont print the same line twice if paths meet up again
  function ordered(story) {
    const nodes = story.nodes.filter(n => n.type !== 'interaction');
    const lookup = new Map(nodes.map(n => [n.id, n]));
    const targets = new Set(nodes.flatMap(n => Object.values(n.links)));
    const roots = [...nodes.filter(n => n.type === 'start'), ...nodes.filter(n => !targets.has(n.id)), ...nodes];
    const result = [];
    for (const root of roots) {
      const pending = [root.id];
      while (pending.length) {
        const n = lookup.get(pending.pop());
        if (!n) continue;
        lookup.delete(n.id);
        result.push(n);
        for (const port of [...outputs(n)].reverse()) pending.push(n.links[port]);
      }
    }
    return result;
  }

  function subset(story, groupId) {
    if (!groupId) return story;
    const groups = frames(story);
    const part = blank(groups.find(g => g.id === groupId).name);
    part.nodes = structuredClone(story.nodes.filter(n => n.type === 'interaction'
      ? n.id === groupId : groupOf(n, groups)?.id === groupId));
    const ids = new Set(part.nodes.map(n => n.id));
    const cast = new Set(part.nodes.map(n => n.speaker));
    part.characters = story.characters.filter(c => cast.has(c.id));
    for (const n of part.nodes) {
      for (const [port, to] of Object.entries(n.links)) if (!ids.has(to)) delete n.links[port];
    }
    return part;
  }

  function serialize(story, format) {
    if (format === 'json') return JSON.stringify(story, null, 2);
    const groups = frames(story);
    const nodes = ordered(story);
    const numbers = new Map(nodes.map((n, i) => [n.id, i + 1]));
    const groupName = n => groupOf(n, groups)?.name || '';
    const speaker = n => story.characters.find(c => c.id === n.speaker)?.name || 'Narrator';
    const ref = id => numbers.get(id) || '';
    if (format === 'csv') {
      const rows = [['ID', 'Interaction', 'Type', 'Speaker', 'Text', 'Next', 'True', 'False', 'Option', 'Answer']];
      for (const n of nodes) {
        const info = [ref(n.id), groupName(n), n.type, n.type === 'dialogue' ? speaker(n) : '', n.text || ''];
        if (n.type === 'choice') {
          n.options.forEach((answer, i) => rows.push([...info, ref(n.links['option' + i]), '', '', i + 1, answer]));
        } else rows.push([...info, ref(n.links.next), ref(n.links.true), ref(n.links.false), '', '']);
      }
      const cell = value => {
        const text = String(value);
        const prefix = /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" : '';
        return '"' + prefix + text.replaceAll('"', '""') + '"';
      };
      return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n');
    }
    const lines = [story.name, '='.repeat(Math.min(72, story.name.length))];
    let lastGroup;
    for (const n of nodes) {
      const group = groupOf(n, groups);
      if (group !== lastGroup && (group || lastGroup)) lines.push('', '## ' + (group?.name || 'Outside interactions'));
      lastGroup = group;
      const label = n.type === 'dialogue' ? speaker(n) : types[n.type].title.toUpperCase();
      lines.push('', '[' + ref(n.id) + '] ' + label + ('text' in n ? ' — ' + (n.text || '(empty)') : ''));
      for (const [i, port] of outputs(n).entries()) {
        const target = ref(n.links[port]);
        const branch = n.type === 'choice' ? (i + 1) + '. ' + n.options[i] : port.toUpperCase();
        lines.push('    ' + branch + ' -> ' + (target ? '[' + target + ']' : '(unlinked)'));
      }
    }
    return lines.join('\r\n') + '\r\n';
  }

  return {types, palette, uid, blank, create, size, outputs, center, hasInput, frames, groupOf, validate, ordered, subset, serialize};
})();

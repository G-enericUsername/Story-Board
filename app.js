'use strict';

(() => {
  const esc = escapeHTML;
  const storeKey = 'storyboard.projects.v1';
  const modal = $('#dialog');
  const menu = $('#menu');
  const compact = matchMedia('(max-width: 800px)');
  let library = {active:0, projects:[Story.blank()]};
  function legacyDemo(story) {
    if (story.nodes.length !== 8 || story.characters.length !== 4) return false;
    // The old starter got random ids on every install.
    const ids = [...story.characters, ...story.nodes].map(item => item.id);
    const normalized = JSON.stringify(story, (key, value) => {
      const index = ids.indexOf(value);
      return index < 0 ? value : index;
    });
    let fingerprint = 0;
    for (let i = 0; i < normalized.length; i++) {
      fingerprint = (Math.imul(31, fingerprint) + normalized.charCodeAt(i)) >>> 0;
    }
    return fingerprint === 1938431650 || fingerprint === 4261477271;
  }
  let storageWarning = false;
  try {
    const raw = localStorage.getItem(storeKey);
    if (raw) {
      const data = JSON.parse(raw);
      const projects = data.projects.map(Story.validate);
      if (!Number.isInteger(data.active) || !projects[data.active]) throw Error();
      if (!data.blankDefault && projects.some(legacyDemo)) {
        localStorage.setItem(storeKey + '.beforeBlankStart', raw);
        const kept = projects.filter(p => !legacyDemo(p));
        const active = kept.indexOf(projects[data.active]);
        if (active < 0) kept.unshift(Story.blank());
        library = {active:Math.max(0, active), projects:kept};
      } else library = {active:data.active, projects};
    }
  } catch { storageWarning = true; }
  const project = () => library.projects[library.active];
  const speaker = node => project().characters.find(c => c.id === node.speaker);
  const countLines = c => project().nodes.filter(n => n.speaker === c.id).length;
  let snapshot = JSON.stringify(project());
  const past = [], future = [];
  const board = new CanvasEditor({story:project, speaker, add, edit, addMenu, nodeMenu, speakerMenu, wireMenu, commit, link, toast});

  let toastTimer;
  function toast(message) {
    clearTimeout(toastTimer);
    $('#toast').textContent = message;
    $('#toast').hidden = false;
    toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 3500);
  }
  function save() {
    let saved = false;
    try {
      if (!storageWarning) {
        localStorage.setItem(storeKey, JSON.stringify({...library, blankDefault:true}));
        saved = true;
      }
    } catch { /* storage might be full, JSON export still works */ }
    $('#status').innerHTML = icon('saved',18) + (saved ? 'Saved locally' : 'Unsaved · Export JSON');
    $('#status').classList.toggle('warning', !saved);
    if (!saved) toast('Local saving is unavailable. Export your project as JSON before closing.');
  }
  function render() {
    document.title = project().name + ' · StoryBoard';
    $('#project-name').textContent = project().name;
    $('#undo').disabled = !past.length;
    $('#redo').disabled = !future.length;
    $('#cast').innerHTML = project().characters.map(c => {
      const count = countLines(c);
      return `<button class="character" data-cast="${c.id}" title="Edit ${esc(c.name)}">
        ${dot(c.color)}<span>${esc(c.name)}</span><small>${count} ${count === 1 ? 'line' : 'lines'}</small>${icon('edit',15)}</button>`;
    }).join('') || '<button class="btn subtle" id="first-character">+ Add a character</button>';
    board.render();
  }
  function commit() {
    if (board.selectedWire) board.select(null);
    const next = JSON.stringify(project());
    if (next !== snapshot) {
      past.push(snapshot);
      if (past.length > 100) past.shift();
      future.length = 0;
      snapshot = next;
      save();
    }
    render();
  }
  function undo(redo = false) {
    const from = redo ? future : past;
    if (!from.length) return;
    board.cancel();
    closeMenu();
    (redo ? past : future).push(snapshot);
    snapshot = from.pop();
    library.projects[library.active] = JSON.parse(snapshot);
    board.select(null);
    save();
    render();
    if (board.autoFit) board.fit();
  }

  function openProject(index) {
    board.cancel();
    board.select(null);
    board.mode('select');
    library.active = index;
    snapshot = JSON.stringify(project());
    past.length = future.length = 0;
    save();
    render();
    board.fit();
  }
  function addProject(story) {
    library.projects.push(story);
    openProject(library.projects.length - 1);
  }

  function toggleLibrary(show) {
    document.body.classList.toggle('library-hidden', !show);
    $('#toggle-library').setAttribute('aria-expanded', show);
  }
  function closeMenu() { menu.hidden = true; menu.replaceChildren(); }
  function popup(at, items) {
    closeMenu();
    for (const item of items) {
      if (item === '-') { menu.append(document.createElement('hr')); continue; }
      if (typeof item === 'string') {
        const title = document.createElement('h3');
        title.textContent = item;
        menu.append(title);
        continue;
      }
      const [label, symbol, handler, style, color] = item;
      const button = document.createElement('button');
      button.className = style || '';
      button.innerHTML = (color ? dot(color) : icon(symbol,17)) + '<span>' + esc(label) + '</span>';
      button.title = label;
      button.onclick = () => { closeMenu(); handler(); };
      menu.append(button);
    }
    menu.hidden = false;
    const r = at instanceof Element ? at.getBoundingClientRect() : null;
    const x = r ? r.left : at.clientX;
    const y = r ? r.bottom + 8 : at.clientY + 4;
    menu.style.left = Math.max(8,Math.min(x, innerWidth - menu.offsetWidth - 10)) + 'px';
    menu.style.top = Math.max(8,Math.min(y, innerHeight - menu.offsetHeight - 10)) + 'px';
    menu.querySelector('button')?.focus({preventScroll:true});
  }
  document.addEventListener('pointerdown', e => {
    if (!menu.contains(e.target)) closeMenu();
    if (!board.area.contains(e.target)) board.clearLink();
    if (compact.matches && !e.target.closest('#library, #toggle-library')) toggleLibrary(false);
  }, true);

  function dialog(title, body, submit, onSubmit, extra = '') {
    closeMenu();
    board.clearLink();
    modal.className = '';
    modal.innerHTML = `<div class="dialog-head"><h1 id="dialog-title">${esc(title)}</h1>
      <button id="close-dialog" aria-label="Close" class="icon-btn">${icon('close',21)}</button></div>
      <form><div class="dialog-body">${body}</div>
      ${submit ? `<div class="actions">${extra}<div class="grow"></div><button type="button" class="btn" id="cancel">Cancel</button>
      <button class="btn primary" id="submit" type="submit">${esc(submit)}</button></div>` : ''}</form>`;
    $('#close-dialog').onclick = () => modal.close();
    if ($('#cancel')) $('#cancel').onclick = () => modal.close();
    modal.querySelector('form').onsubmit = event => {
      event.preventDefault();
      if (onSubmit && onSubmit(new FormData(event.target)) !== false) modal.close();
    };
    const picker = modal.querySelector('.color-picker');
    if (picker) Colors.bind(picker);
    if (!modal.open) modal.showModal();
    const focus = modal.querySelector('[autofocus], .focus');
    if (focus) { focus.focus(); if (focus.tagName === 'INPUT') focus.select(); }
  }
  modal.addEventListener('click', e => { if (e.target === modal && !modal.matches(':hover')) modal.close(); });
  const dot = color => `<i class="dot" style="--dot:${color}"></i>`;
  const field = (name, value, placeholder, focus = true) =>
    `<input name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${focus ? 'autofocus' : ''} required pattern=".*\\S.*" maxlength="100" autocomplete="off">`;

  function projectName(action) {
    const current = action === 'New project' ? '' : project().name + (action === 'Duplicate project' ? ' copy' : '');
    dialog(action, `<label>Project name${field('name', current, 'Untitled story')}</label>`, action === 'Rename project' ? 'Save' : 'Create', data => {
      const name = data.get('name').trim();
      if (action === 'New project') addProject(Story.blank(name));
      else if (action === 'Duplicate project') addProject({...structuredClone(project()), name});
      else { project().name = name; commit(); }
    });
  }
  function deleteProject() {
    dialog('Delete project?', `<p>Delete the local copy of “${esc(project().name)}”? This cannot be undone. Export a JSON backup first if you want to keep it.</p>`, 'Delete project', () => {
      library.projects.splice(library.active,1);
      if (!library.projects.length) library.projects.push(Story.blank('Untitled story'));
      openProject(0);
    });
    $('#submit').className = 'btn danger-bg';
  }
  $('#project').onclick = () => popup($('#project'), [
    ['New project', 'plus', () => projectName('New project')],
    ['Open JSON file…', 'upload', () => $('#open-json').click()],
    ['Rename project', 'edit', () => projectName('Rename project')],
    ['Duplicate project', 'copy', () => projectName('Duplicate project')],
    ['Delete project', 'trash', deleteProject, 'danger'],
    '-', 'Local projects', ...library.projects.map((p,i) => [p.name, i === library.active ? 'check' : 'folder', () => openProject(i)])
  ]);
  $('#open-json').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      addProject(Story.validate(JSON.parse(await file.text())));
      toast('Opened as a new local project.');
    } catch { toast('Could not open this file. Choose a StoryBoard JSON export.'); }
  };

  function editCharacter(character, assignTo) {
    const used = character && countLines(character);
    const color = character?.color || Story.palette[project().characters.length % Story.palette.length];
    dialog(character ? 'Edit character' : 'New character',
      `<label>Character name${field('name', character?.name || '', 'Enter a name')}</label>${Colors.picker(color)}
       ${used ? `<p>Changes apply to all ${used} dialogue ${used === 1 ? 'line' : 'lines'} spoken by this character.</p>` : ''}`,
      character ? 'Save changes' : 'Add character', data => {
        const c = character || {id:Story.uid()};
        Object.assign(c,{name:data.get('name').trim(), color:data.get('color') || color});
        if (!character) project().characters.push(c);
        if (assignTo) assignTo.speaker = c.id;
        commit();
      }, character ? '<button class="btn danger" id="remove-cast" type="button">Delete</button>' : '');
    if (character) $('#remove-cast').onclick = () => {
      dialog('Delete character?', `<p>Delete ${esc(character.name)}? ${used ? 'Their lines will be assigned to Narrator.' : ''}</p>`,
        'Delete', () => {
          project().characters = project().characters.filter(c => c !== character);
          for (const n of board.nodes) if (n.speaker === character.id) n.speaker = '';
          commit();
        });
    };
  }
  function speakerMenu(e,n) {
    const pick = id => { n.speaker = id; commit(); };
    popup(e, ['Speaker', ['Narrator', 'dialogue', () => pick('')],
      ...project().characters.map(c => [c.name,'',() => pick(c.id),c.id === n.speaker ? 'current' : '',c.color]),
      '-', ['New character…','plus',() => editCharacter(null,n)]]);
  }
  $('#cast').onclick = e => {
    const id = e.target.closest('[data-cast]')?.dataset.cast;
    if (id || e.target.id === 'first-character') editCharacter(project().characters.find(c => c.id === id));
  };
  $('#add-character').onclick = () => editCharacter();

  function label(n) {
    const prefix = n.type === 'dialogue' ? speaker(n)?.name || 'Narrator' : Story.types[n.type].title;
    return prefix + (n.text ? ' — ' + n.text.slice(0,65) : '') + ' (#' + (board.nodes.indexOf(n)+1) + ')';
  }
  const option = (value,text,selected) => `<option value="${esc(value)}" ${selected ? 'selected' : ''}>${esc(text)}</option>`;
  function destinations(n, key, id) {
    return `<select name="${key}" aria-label="Destination">${option('', 'Unlinked', !id)}${board.nodes
      .filter(m => m !== n && Story.hasInput(m)).map(m => option(m.id,label(m),m.id === id)).join('')}</select>`;
  }
  function optionRow(n, answer = '', to = '') {
    return `<div class="option-row"><div class="row">
      <input aria-label="Player answer" name="answer" value="${esc(answer)}" required pattern=".*\\S.*" placeholder="Enter a response">
      <button type="button" class="icon-btn remove-answer" title="Remove option" aria-label="Remove option">${icon('trash',17)}</button>
      </div>${destinations(n,'destination',to)}</div>`;
  }

  function edit(n, creating = false, source = null) {
    const kind = n.type;
    const isChoice = kind === 'choice';
    let body = '';
    if (kind === 'interaction') {
      body = `<label>Interaction name${field('name', n.name, 'Name this interaction')}</label>
        <p>Drag a corner to resize the frame. Drag its header to move every node whose center is inside.</p>`;
    }
    if (kind === 'dialogue') {
      body = `<label>Speaker<select name="speaker">${option('', 'Narrator', !n.speaker)}
        ${project().characters.map(c => option(c.id,c.name,n.speaker === c.id)).join('')}
        ${option('+','+ New character…',false)}</select></label>
        <div hidden id="inline-character"><label>New character name${field('character','', 'Enter a name',false)}</label>
        ${Colors.picker(Story.palette[project().characters.length % Story.palette.length])}</div>`;
    }
    if ('text' in n) {
      const title = {dialogue:'Dialogue', condition:'Condition', choice:'Prompt (optional)'}[kind];
      const hint = {dialogue:'What does this character say?', condition:'What must be true in the game?', choice:'What do you say?'}[kind];
      body += `<label>${title}<textarea name="text" rows="${kind === 'dialogue' ? 5 : 2}" placeholder="${hint}" autofocus>${esc(n.text)}</textarea></label>`;
    }
    if (kind === 'condition') body += '<p>Describe what must happen. In preview, choose True if it happened or False if it didn’t.</p>';
    if (isChoice) {
      body += `<div><div class="row"><strong>Player responses</strong><div class="grow"></div>
        <button class="btn small" type="button" id="add-answer">${icon('plus',16)} Add option</button></div>
        <div id="options">${n.options.map((answer,i) => optionRow(n, answer, n.links['option'+i])).join('')}</div></div>`;
    } else if (Story.outputs(n).length) {
      body += `<div class="destinations">${Story.outputs(n).map(port =>
        `<label class="${port}">${{next:'Next node',true:'True',false:'False'}[port]}${destinations(n,port,n.links[port])}</label>`).join('')}</div>`;
    }
    dialog((creating ? 'Add ' : 'Edit ') + Story.types[kind].title.toLowerCase(), body,
      creating ? 'Add node' : 'Save changes', data => {
        if (kind === 'interaction') n.name = data.get('name').trim();
        if ('text' in n) n.text = data.get('text').trim();
        if (kind === 'dialogue') {
          n.speaker = data.get('speaker');
          if (n.speaker === '+') {
            n.speaker = Story.uid();
            project().characters.push({id:n.speaker, name:data.get('character').trim(), color:data.get('color')});
          }
        }
        n.links = {};
        if (isChoice) {
          n.options = data.getAll('answer').map(s => s.trim());
          data.getAll('destination').forEach((id,i) => { if (id) n.links['option'+i] = id; });
        } else for (const key of Story.outputs(n)) if (data.get(key)) n.links[key] = data.get(key);
        if (creating) insert(n,source);
        else { commit(); board.reveal(n); }
      });
    if (kind === 'dialogue') {
      const select = modal.querySelector('[name="speaker"]');
      select.onchange = () => {
        $('#inline-character').hidden = select.value !== '+';
        $('#inline-character input').disabled = select.value !== '+';
        $('#inline-character fieldset').disabled = select.value !== '+';
      };
      select.onchange();
    }
    if (isChoice) {
      const sync = () => {
        const buttons = modal.querySelectorAll('.remove-answer');
        buttons.forEach(b => { b.disabled = buttons.length <= 2; });
      };
      $('#add-answer').onclick = () => {
        $('#options').insertAdjacentHTML('beforeend',optionRow(n));
        sync();
        $('#options').lastElementChild.querySelector('input').focus();
      };
      $('#options').onclick = e => {
        const button = e.target.closest('.remove-answer');
        if (button && !button.disabled) { button.closest('.option-row').remove(); sync(); }
      };
      sync();
    }
  }

  function insert(n,source) {
    if (source) {
      if (source.insert) board.makeRoom(n, source.node, source.port);
      source.node.links[source.port] = n.id;
    }
    board.nodes.push(n);
    board.select(n.id);
    board.mode('select');
    commit();
    if (source?.insert && board.autoFit) board.fit();
    else board.reveal(n);
  }
  function add(type, point, source = null, exact = false) {
    if (compact.matches) toggleLibrary(false);
    const n = Story.create(type,0,0);
    const prior = source?.node.links[source.port];
    if (prior && Story.outputs(n).length) n.links[Story.outputs(n)[0]] = prior;
    if (type === 'dialogue') n.speaker = project().characters[0]?.id || '';
    if (type === 'interaction') n.name = 'Interaction ' + (board.groups.length + 1);
    const selected = board.node(board.selected);
    if (!point && selected && type !== 'interaction' && type !== 'start' && selected.type !== 'interaction') {
      point = {x:selected.x+Story.size(selected).w+74+Story.size(n).w/2, y:Story.center(selected).y};
    }
    board.place(n, point || board.middle(), exact);
    if (type === 'start' || type === 'end') insert(n,source);
    else edit(n,true,source);
  }
  function addMenu(e, source) {
    const p = board.world(e.clientX,e.clientY);
    const types = Object.keys(Story.types).filter(t => !source || Story.hasInput({type:t}));
    popup(e,[source ? 'Connect to new node' : 'Add node', ...types.map(type => [
      Story.types[type].title, type, () => {
        const point = {...p};
        if (source) point.x = Math.max(point.x, socket(source.node,source.port).x + 70 + Story.types[type].w / 2);
        add(type,point,source);
      },type
    ])]);
  }
  function link(n, port, destination) {
    n.links[port] = destination.id;
    commit();
  }
  function wireMenu(e,n,port) {
    popup(e, [
      ...['dialogue','choice','condition'].map(type => [
        'Insert ' + Story.types[type].title.toLowerCase(), type,
        () => add(type, board.world(e.clientX,e.clientY), {node:n, port, insert:true}), type
      ]),
      '-',
      ['Reconnect', 'flow', () => board.beginLink(n,port,board.world(e.clientX,e.clientY))],
      ['Disconnect', 'close', () => disconnect(n,port)]
    ]);
  }
  function disconnect(n, port) {
    if (!n?.links[port]) return;
    delete n.links[port];
    commit();
    toast('Connection removed. Ctrl Z to undo.');
  }
  function remove(n) {
    project().nodes = board.nodes.filter(m => m !== n);
    for (const other of board.nodes) {
      for (const [port,to] of Object.entries(other.links)) if (to === n.id) delete other.links[port];
    }
    board.select(null);
    commit();
    toast(n.type === 'interaction' ? 'Frame removed. Its nodes are still on the canvas.' : 'Node deleted. Ctrl Z to undo.');
  }
  function duplicate(n) {
    const group = n.type === 'interaction';
    const copies = structuredClone(group ? [n,...board.members(n)] : [n]);
    const ids = new Map(copies.map(m => [m.id,Story.uid()]));
    for (const m of copies) {
      m.id = ids.get(m.id);
      for (const [key,to] of Object.entries(m.links)) {
        if (ids.has(to)) m.links[key] = ids.get(to);
        else delete m.links[key];
      }
      m.y += Story.size(n).h + 40;
    }
    if (group) copies[0].name += ' copy';
    else board.place(copies[0], Story.center(copies[0]));
    board.nodes.push(...copies);
    board.select(copies[0].id);
    commit();
    board.reveal(copies[0]);
  }
  function nodeMenu(e,n) {
    const items = [];
    if (n.type !== 'end') items.push([n.type === 'interaction' ? 'Rename interaction' : 'Edit node','edit',() => edit(n)]);
    if (n.type === 'interaction') items.push(['Export interaction','download',() => exportDialog(n.id)]);
    else if (n.type !== 'end') items.push(['Preview from here','play',() => preview(n)]);
    items.push(['Duplicate','copy',() => duplicate(n)]);
    if (Object.keys(n.links).length) items.push(['Disconnect outputs','close',() => {n.links = {}; commit();}]);
    items.push('-', [n.type === 'interaction' ? 'Remove frame' : 'Delete node','trash',() => remove(n),'danger']);
    popup(e,items);
  }

  function preview(startNode) {
    const nodes = Story.ordered(project());
    if (!nodes.length) { toast('Add a dialogue or start node to preview.'); return; }
    const starts = nodes.filter(n => n.type === 'start');
    const roots = starts.length ? starts : nodes.filter(n => !nodes.some(m => Object.values(m.links).includes(n.id)));
    if (!roots.length) roots.push(nodes[0]);
    if (!startNode && roots.length > 1) {
      dialog('Choose a starting point', roots.map((n,i) => {
        const group = Story.groupOf(n,board.groups);
        const first = board.node(n.links.next);
        const title = (group ? group.name + ' · ' : '') + label(first || n);
        return `<button class="btn response" type="button" data-start="${i}">${icon('play')}${esc(title)}</button>`;
      }).join(''));
      modal.querySelectorAll('[data-start]').forEach(b => b.onclick = () => preview(roots[b.dataset.start]));
      return;
    }
    const first = startNode || roots[0];
    const path = [];
    function step(node) {
      if (node?.type === 'start') node = board.node(node.links.next);
      const group = node && Story.groupOf(node, board.groups);
      const end = !node || node.type === 'end';
      const title = !node ? 'Unlinked path' : node.type === 'dialogue' ? speaker(node)?.name || 'Narrator' :
        end ? 'End of conversation' : Story.types[node.type].title;
      const text = !node ? 'Connect this output to another node to continue.' : end ? '' :
        node.text || (node.type === 'choice' ? 'Choose a response.' : '(Empty text)');
      const color = node ? Colors.textColor(board.color(node)) : 'var(--condition)';
      const prior = path.at(-1);
      const context = node?.type === 'choice' && prior?.type === 'dialogue'
        ? `<div class="previous-line"><strong style="color:${Colors.textColor(board.color(prior))}">${esc(speaker(prior)?.name || 'Narrator')}</strong>${esc(prior.text)}</div>` : '';
      const buttons = end ? ['Done'] : node.type === 'condition' ? ['True','False'] :
        node.type === 'choice' ? node.options : ['Continue'];
      dialog('Preview', `<div class="preview-card" style="--accent:${color}">
        <small>${esc(group?.name || project().name)}</small>${context}
        <h2>${icon(node?.type || 'flow',22)}${esc(title)}</h2><div>${esc(text)}</div></div>
        <div class="responses">${buttons.map((v,i) => `<button type="button" class="btn response ${buttons.length===1?'primary':''}
          ${node?.type === 'condition' ? (i ? 'false' : 'true') : ''}" data-pick="${i}">${esc(v)}${icon('next',17)}</button>`).join('')}</div>
        <div class="row"><button type="button" class="btn subtle" id="previous" ${path.length ? '' : 'disabled'}>${icon('back',16)}Back</button>
        <div class="grow"></div><button type="button" class="btn subtle" id="restart">${icon('restart',16)}Restart</button></div>`);
      $('#previous').onclick = () => step(path.pop());
      $('#restart').onclick = () => { path.length = 0; step(first); };
      modal.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {
        if (end) { modal.close(); return; }
        path.push(node);
        step(board.node(node.links[Story.outputs(node)[Number(b.dataset.pick)]]));
      });
      modal.querySelector('[data-pick]').focus();
    }
    step(first);
  }

  function exportDialog(groupId) {
    const formats = [
      ['txt','text','Plain text','Readable script with numbered paths'],
      ['json','json','StoryBoard JSON','Reopen and edit in StoryBoard'],
      ['csv','csv','CSV spreadsheet','One row per node or player response']
    ];
    const scope = board.groups.length ? `<label>Include<select name="scope">${option('','Entire project',!groupId)}
      ${board.groups.map(g => option(g.id,g.name,g.id === groupId)).join('')}</select></label>
      <p id="scope-note" hidden>Connections that leave this interaction will be unlinked in the export.</p>` : '';
    dialog('Export dialogue', scope + `<div class="formats">${formats.map(([ext,symbol,name,desc],i) =>
      `<label>${icon(symbol,22)}<span>${name} <small>.${ext}</small><em>${desc}</em></span>
       <input type="radio" name="format" value="${ext}" ${i ? '' : 'checked'}></label>`).join('')}</div>`, 'Export', data => {
      download(Story.subset(project(),data.get('scope')),data.get('format'));
    });
    const select = modal.querySelector('[name="scope"]');
    if (select) {
      select.onchange = () => { $('#scope-note').hidden = !select.value; };
      select.onchange();
    }
  }
  function download(story, ext) {
    const name = (story.name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,120) || 'StoryBoard') + '.' + ext;
    const content = Story.serialize(story,ext);
    if (location.origin === 'https://storyboard.invalid' && window.chrome?.webview) {
      window.chrome.webview.postMessage(name + '\n' + content);
      return;
    }
    const mime = {txt:'text/plain', csv:'text/csv', json:'application/json'}[ext];
    const blob = new Blob([content], {type:mime + ';charset=utf-8'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href),30000);
  }

  function help() {
    dialog('Help & shortcuts', `<div class="help">
      <h3>Build a conversation</h3>
      <p>Click or drag a library node. Click dialogue text to edit it, or click a name to change the speaker. Right-click a node for more actions.</p>
      <h3>Wire the nodes</h3>
      <p>Drag from a right socket to a left socket, or click each in turn. Drag into empty space to add the next node. Click a wire to insert a node, disconnect or redirect it.</p>
      <h3>Branch the story</h3>
      <p>A condition checks a game event. A player choice lets the player pick a response. Connect each output separately, then use Preview to test the paths.</p>
      <h3>Group an interaction</h3>
      <p>Resize a frame from any corner. Move it by its header to carry all nodes centered inside it. If frames overlap, the smallest one owns the node.</p>
      <h3>Save your work</h3>
      <p>Projects save locally. Use the project menu to start fresh or open JSON. Export JSON for a portable backup.</p></div>
      <div class="shortcuts">${[['Pan canvas','Space + drag'],['Select / pan tools','V / H'],['Fit view','F'],['Zoom','Wheel or + / −'],
        ['Edit selected node','Enter'],['Duplicate','Ctrl D'],['Delete node or wire','Backspace / Del'],
        ['Undo','Ctrl Z'],['Redo','Ctrl Y / Ctrl Shift Z'],
        ['Save JSON','Ctrl S'],['Cancel','Esc']].map(([label,key]) => `<div>${label}<kbd>${key}</kbd></div>`).join('')}</div>`);
  }
  const hints = {
    dialogue:'One line spoken by a character', choice:'Let the player pick a response', condition:'Branch on a game event',
    interaction:'Group nodes in a resizable frame', start:'Begin a conversation', end:'Finish a conversation'
  };
  $('#templates').innerHTML = Object.entries(Story.types).map(([key,t]) =>
    `<button class="template ${key}" data-type="${key}" title="${hints[key]} · Click or drag to add">
      <i>${icon(key,20)}</i>${t.title}${icon('grip',17)}</button>`).join('');
  $('#undo').onclick = () => undo();
  $('#redo').onclick = () => undo(true);
  $('#preview').onclick = () => preview();
  $('#export').onclick = () => exportDialog();
  $('#add-start').onclick = () => add('start');
  $('#help').onclick = help;
  $('#toggle-library').onclick = () => toggleLibrary(document.body.classList.contains('library-hidden'));
  toggleLibrary(!compact.matches);
  compact.addEventListener('change', () => toggleLibrary(!compact.matches));
  window.addEventListener('keydown', e => {
    if (modal.open || e.altKey || e.target.closest('input, textarea, select, [contenteditable]')) return;
    const key = e.key.toLowerCase();
    const ctrl = e.metaKey || e.ctrlKey;
    const n = board.node(board.selected);
    if (key === 'escape') { board.cancel(); closeMenu(); board.select(null); return; }
    if (board.gesture) return;
    if (ctrl) {
      if (!['z','y','d','s'].includes(key)) return;
      e.preventDefault();
      if (key === 'z') undo(e.shiftKey);
      if (key === 'y') undo(true);
      if (key === 'd' && n) duplicate(n);
      if (key === 's') download(project(),'json');
      return;
    }
    if (key === ' ' && !e.target.closest('button')) { e.preventDefault(); board.space = true; }
    if (key === 'v' || key === 'h') board.mode(key === 'v' ? 'select' : 'hand');
    if (key === 'f') board.fit();
    if (key === '=' || key === '+') board.zoom(1.2);
    if (key === '-') board.zoom(1/1.2);
    if (key === '?') help();
    if (key === 'enter' && !e.target.closest('button')) {
      if (board.selectedWire) {
        const {from,port} = board.selectedWire;
        const r = $('#links .selected-wire').getBoundingClientRect();
        e.preventDefault();
        wireMenu({clientX:r.left+r.width/2,clientY:r.top+r.height/2}, board.node(from), port);
        return;
      }
      const current = board.node(e.target.closest('.node')?.dataset.id) || n;
      if (current && current.type !== 'end') { e.preventDefault(); edit(current); }
    }
    if (key === 'delete' || key === 'backspace') {
      e.preventDefault();
      if (e.repeat) return;
      const wire = board.selectedWire;
      const pending = board.pending;
      board.cancel();
      closeMenu();
      if (wire) disconnect(board.node(wire.from), wire.port);
      else if (pending) board.select(null);
      else if (n) remove(n);
    }
  });
  window.addEventListener('keyup', e => { if (e.key === ' ') board.space = false; });
  render();
  board.fit();
  save();
})();

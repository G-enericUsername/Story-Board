'use strict';

const Colors = (() => {
  function hsv(hex) {
    const [r,g,b] = hex.match(/../g).map(v => parseInt(v,16)/255);
    const v = Math.max(r,g,b), delta = v - Math.min(r,g,b);
    if (!delta) return {h:0,s:0,v};
    const part = v === r ? (g-b)/delta : v === g ? 2+(b-r)/delta : 4+(r-g)/delta;
    return {h:(60*part+360)%360,s:delta/v,v};
  }
  function hex({h,s,v}) {
    const channel = n => {
      const k = (n+h/60)%6;
      const c = v*(1-s*Math.max(0,Math.min(k,4-k,1)));
      return Math.round(255*c).toString(16).padStart(2,'0');
    };
    return '#' + channel(5) + channel(3) + channel(1);
  }
  function textColor(color) {
    if (!color.startsWith('#')) return color;
    const [r,g,b] = color.slice(1).match(/../g).map(v => parseInt(v,16));
    return .299*r+.587*g+.114*b < 150 ? `color-mix(in srgb, ${color}, white 57%)` : color;
  }
  function picker(color) {
    return `<fieldset class="color-picker">
      <legend>Character color</legend>
      <div class="colors">
        ${Story.palette.map(c => `<button type="button" data-preset="${c}" style="--dot:${c}" aria-label="${c}" title="${c}">${icon('check',17)}</button>`).join('')}
        <button type="button" class="custom-toggle" aria-label="Color wheel" title="Color wheel" aria-expanded="false">${icon('plus',16)}</button>
      </div>
      <input type="hidden" name="color" value="${color}">
      <div class="custom-color" hidden>
        <div class="wheel" role="group" tabindex="0" aria-label="Choose hue and saturation with the arrow keys">
          <span class="wheel-point"></span>
        </div>
        <div class="color-controls">
          <label>Hex color<span class="hex-field"><i></i><input type="text" class="hex" maxlength="7" pattern="#?[0-9a-fA-F]{6}" spellcheck="false" required autocomplete="off"></span></label>
          <label>Brightness<input class="brightness" type="range" min="0" max="100" step="0.1"></label>
        </div>
      </div>
    </fieldset>`;
  }
  function bind(root) {
    const target = root.querySelector('[name=color]');
    const field = root.querySelector('.hex');
    const presets = root.querySelectorAll('[data-preset]');
    const toggle = root.querySelector('.custom-toggle');
    const panel = root.querySelector('.custom-color');
    const wheel = root.querySelector('.wheel');
    const point = root.querySelector('.wheel-point');
    const slider = root.querySelector('.brightness');
    let state = hsv(target.value.slice(1));

    function paint(typing = false) {
      const {h,s,v} = state;
      const color = target.value = hex(state);
      if (!typing) field.value = color.toUpperCase();
      root.style.setProperty('--picked',color);
      wheel.style.setProperty('--value',v);
      const angle = h*Math.PI/180;
      point.style.left = (50+50*s*Math.cos(angle))+'%';
      point.style.top = (50+50*s*Math.sin(angle))+'%';
      slider.value = v*100;
      slider.style.setProperty('--bright',hex({h,s,v:1}));
      for (const button of presets) button.setAttribute('aria-pressed',button.dataset.preset === color);
      toggle.classList.toggle('custom-picked',!Story.palette.includes(color));
    }
    function expand(open) {
      toggle.setAttribute('aria-expanded',open);
      panel.hidden = !open;
      if (!open) field.value = target.value.toUpperCase();
    }
    for (const button of presets) button.onclick = () => {
      state = hsv(button.dataset.preset.slice(1));
      paint();
    };
    toggle.onclick = () => expand(panel.hidden);
    field.oninput = () => {
      if (!field.validity.valid) return;
      state = hsv(field.value.replace('#',''));
      paint(true);
    };
    slider.oninput = () => { state.v = Number(slider.value)/100; paint(); };
    function at(e) {
      const r = wheel.getBoundingClientRect();
      const x = 2*(e.clientX-r.left)/r.width-1;
      const y = 2*(e.clientY-r.top)/r.height-1;
      state.h = (Math.atan2(y,x)*180/Math.PI+360)%360;
      state.s = Math.min(1,Math.hypot(x,y));
      if (!state.v) state.v = 1;
      paint();
    }
    wheel.onpointerdown = e => {
      if (e.button !== 0) return;
      wheel.setPointerCapture(e.pointerId);
      at(e);
    };
    wheel.onpointermove = e => { if (wheel.hasPointerCapture(e.pointerId)) at(e); };
    wheel.onkeydown = e => {
      const step = e.shiftKey ? 10 : 1;
      if (e.key === 'ArrowLeft') state.h = (state.h+360-step)%360;
      else if (e.key === 'ArrowRight') state.h = (state.h+step)%360;
      else if (e.key === 'ArrowDown') state.s = Math.max(0,state.s-step/100);
      else if (e.key === 'ArrowUp') state.s = Math.min(1,state.s+step/100);
      else return;
      e.preventDefault();
      paint();
    };
    paint();
    expand(!Story.palette.includes(target.value));
  }
  return {picker,bind,textColor};
})();

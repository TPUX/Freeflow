// Endpoints section component: Figma-style directional SVG Cap dropdowns + Start/End side anchor pickers
function createEndpointsSectionComponent(ctx) {
  const { $, update } = ctx;

  // Ordered into 2 groups (Basic caps | Arrow caps) matching Figma's Start/End point menu
  const CAPS = [
    { value: 'NONE', label: 'None', short: 'None', group: 'basic' },
    { value: 'ROUND', label: 'Round', short: 'Round', group: 'basic' },
    { value: 'ARROW_LINES', label: 'Line arrow', short: 'Arrow', group: 'arrow' },
    { value: 'ARROW_EQUILATERAL', label: 'Triangle arrow', short: 'Triangle', group: 'arrow' },
    { value: 'CIRCLE_FILLED', label: 'Circle arrow', short: 'Circle', group: 'arrow' },
    { value: 'DIAMOND_FILLED', label: 'Diamond arrow', short: 'Diamond', group: 'arrow' }
  ];

  // Directional SVG previews: `start` points left (←), `end` points right (→).
  // None & Round follow Figma's magnified stroke-outline cap style so flat vs semicircular ends are unmistakable.
  function capIconSvg(value, dir) {
    const flip = dir === 'start' ? ' transform="translate(16,0) scale(-1,1)"' : '';
    let inner = '';
    switch (value) {
      case 'NONE':
        inner = '<path d="M1.5 3h11v6h-11" stroke="currentColor" stroke-width="1.15" stroke-linejoin="miter"/><path d="M1.5 6h9" stroke="currentColor" stroke-opacity="0.4" stroke-width="1" stroke-dasharray="1.5 1.5"/>';
        break;
      case 'ROUND':
        inner = '<path d="M1.5 3h8a3 3 0 0 1 0 6h-8" stroke="currentColor" stroke-width="1.15"/><path d="M1.5 6h8" stroke="currentColor" stroke-opacity="0.4" stroke-width="1" stroke-dasharray="1.5 1.5"/>';
        break;
      case 'ARROW_LINES':
        inner = '<path d="M2 6h11.5M9.5 2.5L13.5 6L9.5 9.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>';
        break;
      case 'ARROW_EQUILATERAL':
        inner = '<path d="M2 6h7.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><path d="M9.5 3L14 6L9.5 9Z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/>';
        break;
      case 'CIRCLE_FILLED':
        inner = '<path d="M2 6h7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><circle cx="11.5" cy="6" r="2.6" fill="currentColor"/>';
        break;
      case 'DIAMOND_FILLED':
        inner = '<path d="M2 6h6.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><path d="M8.5 6L11.5 3L14.5 6L11.5 9Z" fill="currentColor"/>';
        break;
      default:
        inner = '<path d="M2 6h12" stroke="currentColor" stroke-width="1.35"/>';
    }
    return `<svg viewBox="0 0 16 12" fill="none" aria-hidden="true"><g${flip}>${inner}</g></svg>`;
  }

  const CHECK_SVG = '<svg viewBox="0 0 10 10" fill="none" aria-hidden="true"><path d="M2 5.2L4.2 7.4L8.2 2.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const dropdowns = {};
  const allDropdowns = [];

  function closeAll(except) {
    allDropdowns.forEach(dd => {
      if (dd !== except) dd.el.classList.remove('is-open');
    });
  }

  document.addEventListener('click', e => {
    if (!e.target.closest('.cap-select')) closeAll(null);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeAll(null);
  });

  function initCapDropdown(id, settingKey, dir) {
    const el = $(id);
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'cap-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.innerHTML = '<span class="cap-ico"></span><span class="cap-label"></span>';

    const menu = document.createElement('div');
    menu.className = 'cap-menu';
    menu.setAttribute('role', 'listbox');

    let lastGroup = '';
    const optEls = {};
    CAPS.forEach(item => {
      if (lastGroup && item.group !== lastGroup) {
        const sep = document.createElement('div');
        sep.className = 'cap-sep';
        menu.appendChild(sep);
      }
      lastGroup = item.group;
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'cap-opt';
      opt.setAttribute('role', 'option');
      opt.dataset.v = item.value;
      opt.innerHTML = `<span class="cap-check">${CHECK_SVG}</span><span class="cap-ico">${capIconSvg(item.value, dir)}</span><span>${item.label}</span>`;
      opt.addEventListener('click', () => {
        el.classList.remove('is-open');
        update({ [settingKey]: item.value });
      });
      menu.appendChild(opt);
      optEls[item.value] = opt;
    });

    el.innerHTML = '';
    el.appendChild(trigger);
    el.appendChild(menu);

    const dd = {
      el,
      setValue(val) {
        const item = CAPS.find(c => c.value === val) || CAPS[0];
        trigger.querySelector('.cap-ico').innerHTML = capIconSvg(item.value, dir);
        trigger.querySelector('.cap-label').textContent = item.short;
        CAPS.forEach(c => {
          const isSel = c.value === item.value;
          optEls[c.value].classList.toggle('is-selected', isSel);
          optEls[c.value].setAttribute('aria-selected', String(isSel));
        });
      }
    };

    trigger.addEventListener('click', e => {
      e.stopPropagation();
      const willOpen = !el.classList.contains('is-open');
      closeAll(dd);
      el.classList.toggle('is-open', willOpen);
    });

    dropdowns[settingKey] = dd;
    allDropdowns.push(dd);
  }

  initCapDropdown('startCap', 'startCap', 'start');
  initCapDropdown('endCap', 'endCap', 'end');

  let lastStartCap = 'NONE';
  let lastEndCap = 'ARROW_LINES';
  $('swapCaps').addEventListener('click', () => {
    closeAll(null);
    update({ startCap: lastEndCap, endCap: lastStartCap });
  });

  ['startSide', 'endSide'].forEach(k => {
    $(k).addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) update({ [k]: b.dataset.v });
    });
  });

  function render(s) {
    lastStartCap = s.startCap || 'NONE';
    lastEndCap = s.endCap || 'ARROW_LINES';
    dropdowns.startCap.setValue(lastStartCap);
    dropdowns.endCap.setValue(lastEndCap);
    ['startSide', 'endSide'].forEach(k => {
      const v = s[k] || 'auto';
      $(k).querySelectorAll('button').forEach(b => b.classList.toggle('is-on', b.dataset.v === v));
      $(k + 'Name').textContent = v[0].toUpperCase() + v.slice(1);
    });
  }

  return { render };
}

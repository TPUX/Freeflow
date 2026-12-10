// Presets section component: active preset highlight + Custom indicator + inline save/delete
function createPresetsComponent(ctx) {
  const { $, send, fit } = ctx;
  const grid = $('presetsGrid');
  const customBadge = $('presetCustomBadge');
  const saveRow = $('savePresetRow');
  const nameInput = $('presetNameInput');

  $('openSavePreset').addEventListener('click', () => {
    saveRow.classList.toggle('is-open');
    if (saveRow.classList.contains('is-open')) {
      nameInput.value = '';
      nameInput.focus();
    }
    fit();
  });

  function commitSave() {
    const name = nameInput.value.trim();
    if (name) send({ type: 'save-preset', name });
    saveRow.classList.remove('is-open');
    fit();
  }

  $('confirmSavePreset').addEventListener('click', commitSave);
  nameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') commitSave();
    if (e.key === 'Escape') { saveRow.classList.remove('is-open'); fit(); }
  });

  let lastSig = '';

  grid.addEventListener('click', e => {
    const del = e.target.closest('.preset-del');
    if (del && del.dataset.id) {
      e.stopPropagation();
      send({ type: 'delete-preset', id: del.dataset.id });
      return;
    }
    const btn = e.target.closest('.preset-chip');
    if (btn && btn.dataset.id) {
      send({ type: 'apply-preset', id: btn.dataset.id });
    }
  });

  function render(settings, presets) {
    const activeId = matchActivePreset(settings, presets);
    customBadge.hidden = activeId !== null;
    const list = presets || [];
    const sig = (activeId || '') + '|' + list.map(p => `${p.id}:${p.name}:${p.color}:${p.dashed ? 1 : 0}:${p.builtIn ? 1 : 0}`).join(',');
    if (sig === lastSig) return;
    lastSig = sig;
    grid.innerHTML = '';
    list.forEach(p => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.id = p.id;
      btn.className = 'preset-chip' + (p.id === activeId ? ' is-active' : '');
      btn.setAttribute('aria-pressed', String(p.id === activeId));
      btn.title = `${p.name} · ${p.dashed ? 'Dashed' : 'Solid'} · ${p.width}px`;

      const line = document.createElement('span');
      line.className = 'preset-line';
      line.style.background = p.dashed
        ? `repeating-linear-gradient(90deg, ${p.color} 0 4px, transparent 4px 7px)`
        : p.color;
      btn.appendChild(line);

      const txt = document.createElement('span');
      txt.textContent = p.name;
      btn.appendChild(txt);

      if (!p.builtIn) {
        const del = document.createElement('span');
        del.className = 'preset-del';
        del.dataset.id = p.id;
        del.textContent = '×';
        del.title = 'Delete preset';
        btn.appendChild(del);
      }

      grid.appendChild(btn);
    });
    fit();
  }

  return { render };
}

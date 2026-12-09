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

  function render(settings, presets) {
    const activeId = matchActivePreset(settings, presets);
    customBadge.hidden = activeId !== null;
    grid.innerHTML = '';
    (presets || []).forEach(p => {
      const btn = document.createElement('button');
      btn.type = 'button';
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
        del.textContent = '×';
        del.title = 'Delete preset';
        del.onclick = ev => { ev.stopPropagation(); send({ type: 'delete-preset', id: p.id }); };
        btn.appendChild(del);
      }

      btn.onclick = () => send({ type: 'apply-preset', id: p.id });
      grid.appendChild(btn);
    });
    fit();
  }

  return { render };
}

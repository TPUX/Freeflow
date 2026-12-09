// Label section component: Connector label text input + Position alignment segmented control
function createLabelSectionComponent(ctx) {
  const { $, send, update } = ctx;
  const input = $('labelText');
  const box = $('labelTextBox');
  const hint = $('labelHint');
  const posSeg = $('labelPos');
  let active = false;
  let timer = null;

  posSeg.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) update({ labelPos: b.dataset.v });
  });

  input.addEventListener('input', e => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (active) send({ type: 'label', text: e.target.value.trim() });
    }, 180);
  });

  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      clearTimeout(timer);
      input.value = '';
      if (active) send({ type: 'label', text: '' });
      input.blur();
    } else if (e.key === 'Enter') {
      clearTimeout(timer);
      if (active) send({ type: 'label', text: input.value.trim() });
      input.blur();
    }
  });

  input.addEventListener('blur', () => {
    clearTimeout(timer);
    if (active && !input.value.trim()) send({ type: 'label', text: '' });
  });

  function renderStyle(s) {
    posSeg.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', b.dataset.v === (s.labelPos || 'center')));
  }

  function renderState(hasConnector, currentLabel) {
    active = !!hasConnector;
    input.disabled = !active;
    box.classList.toggle('is-disabled', !active);
    hint.textContent = active ? 'Esc to clear' : 'Select a line';
    if (document.activeElement !== input) {
      input.value = active ? (currentLabel || '') : '';
    }
  }

  function focusNew() {
    active = true;
    input.disabled = false;
    box.classList.remove('is-disabled');
    input.value = '';
    try { window.focus(); input.focus(); input.select(); } catch (err) { /* ignore */ }
  }

  return { renderStyle, renderState, focusNew };
}

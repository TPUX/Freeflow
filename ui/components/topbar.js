// Topbar component: Auto-connect Toggle Switch + dynamic Context Status Bar (with Link to… on single selection)
function createTopbarComponent(ctx) {
  const { $, send, onToggleCollapse } = ctx;
  const toggleBtn = $('autoToggle');
  const toggleTrack = $('autoTrack');
  const countEl = $('total');
  const statusBar = $('statusBar');
  const statusText = $('statusText');
  const statusAction = $('statusAction');
  let lastAuto = true;
  let currentActionType = '';

  toggleBtn.addEventListener('click', () => {
    send({ type: 'set-auto', on: !lastAuto });
  });

  statusAction.addEventListener('click', () => {
    if (currentActionType) send({ type: currentActionType });
  });

  $('collapse').addEventListener('click', onToggleCollapse);

  function render(state) {
    lastAuto = !!state.auto;
    toggleBtn.classList.toggle('is-on', lastAuto);
    toggleBtn.setAttribute('aria-checked', String(lastAuto));
    toggleTrack.classList.toggle('is-on', lastAuto);

    const total = Number(state.total) || 0;
    countEl.textContent = String(total);
    countEl.hidden = total <= 0;

    const vm = deriveTopbarState(state);
    statusBar.classList.toggle('is-armed', vm.tone === 'armed');
    statusBar.classList.toggle('is-paused', vm.tone === 'paused');
    statusText.textContent = vm.text;

    currentActionType = vm.actionType;
    if (vm.actionLabel) {
      statusAction.textContent = vm.actionLabel;
      statusAction.classList.toggle('is-ghost', !!vm.actionGhost);
      statusAction.hidden = false;
    } else {
      statusAction.hidden = true;
    }
    return vm.text;
  }

  return { render };
}

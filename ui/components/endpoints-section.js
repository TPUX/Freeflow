// Endpoints section component: Start/End caps + Start/End side anchor pickers
function createEndpointsSectionComponent(ctx) {
  const { $, update } = ctx;
  const CAPS = [
    ['NONE', 'None'], ['ARROW_LINES', 'Arrow'], ['ARROW_EQUILATERAL', 'Triangle'],
    ['CIRCLE_FILLED', 'Circle'], ['DIAMOND_FILLED', 'Diamond'], ['ROUND', 'Round']
  ];

  ['startCap', 'endCap'].forEach(id => {
    $(id).innerHTML = CAPS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  });

  $('startCap').addEventListener('change', e => update({ startCap: e.target.value }));
  $('endCap').addEventListener('change', e => update({ endCap: e.target.value }));

  ['startSide', 'endSide'].forEach(k => {
    $(k).addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) update({ [k]: b.dataset.v });
    });
  });

  function render(s) {
    $('startCap').value = s.startCap || 'NONE';
    $('endCap').value = s.endCap || 'ARROW_LINES';
    ['startSide', 'endSide'].forEach(k => {
      const v = s[k] || 'auto';
      $(k).querySelectorAll('button').forEach(b => b.classList.toggle('is-on', b.dataset.v === v));
      $(k + 'Name').textContent = v[0].toUpperCase() + v.slice(1);
    });
  }

  return { render };
}

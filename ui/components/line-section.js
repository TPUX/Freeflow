// Line section component: Path / Style segmented controls + Color / Stroke / Radius UI3 fields
function createLineSectionComponent(ctx) {
  const { $, update, onInvalidColor } = ctx;
  const pathSeg = $('path');
  const styleSeg = $('lineStyle');
  const colorPick = $('colorPick');
  const colorInput = $('color');
  const widthInput = $('width');
  const radiusInput = $('radius');
  const radiusBox = $('radiusBox');

  pathSeg.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) update({ path: b.dataset.v });
  });
  styleSeg.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) update({ dashed: b.dataset.v === 'dashed' });
  });
  colorPick.addEventListener('input', e => update({ color: e.target.value.toUpperCase() }));
  colorInput.addEventListener('change', e => {
    let v = e.target.value.trim();
    if (!v.startsWith('#')) v = '#' + v;
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) update({ color: v.toUpperCase() });
    else onInvalidColor();
  });
  widthInput.addEventListener('change', e => update({ width: Math.max(0.5, +e.target.value || 1) }));
  radiusInput.addEventListener('change', e => update({ radius: Math.max(0, +e.target.value || 0) }));

  function render(s) {
    pathSeg.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', b.dataset.v === s.path));
    styleSeg.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', (b.dataset.v === 'dashed') === !!s.dashed));
    const hex = (s.color || '#FF9500').toUpperCase();
    colorInput.value = hex;
    colorPick.value = hex;
    widthInput.value = s.width;
    radiusInput.value = s.radius;
    const isElbow = s.path === 'elbow';
    radiusBox.classList.toggle('is-disabled', !isElbow);
    radiusInput.disabled = !isElbow;
  }

  return { render };
}

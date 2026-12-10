// Pure UI state derivation functions (unit-tested in tests/modules.test.mjs and bundled into ui.html).

function matchActivePreset(settings, presets) {
  if (!settings || !Array.isArray(presets)) return null;
  const sColor = String(settings.color || '').toUpperCase();
  for (let i = 0; i < presets.length; i++) {
    const p = presets[i];
    if (!p) continue;
    const same = String(p.color || '').toUpperCase() === sColor
      && !!p.dashed === !!settings.dashed
      && p.path === settings.path
      && p.startCap === settings.startCap
      && p.endCap === settings.endCap
      && Number(p.width) === Number(settings.width)
      && (p.path !== 'elbow' || p.radius == null || Number(p.radius) === Number(settings.radius));
    if (same) return p.id;
  }
  return null;
}

function deriveTopbarState(state) {
  const auto = !!(state && state.auto);
  const armed = state && state.armed ? String(state.armed) : '';
  const connectors = Number(state && state.connectors) || 0;
  const nodes = Number(state && state.nodes) || 0;
  const nextFrom = state && state.nextFrom ? String(state.nextFrom) : '';
  const single = state && state.single ? String(state.single) : '';

  if (armed) {
    return {
      tone: 'armed',
      text: `Click any target for "${armed}"`,
      actionLabel: 'Cancel',
      actionType: 'cancel-arm',
      actionGhost: true
    };
  }
  if (connectors > 0) {
    return {
      tone: 'editing',
      text: `Editing ${connectors} connector${connectors === 1 ? '' : 's'}`,
      actionLabel: '',
      actionType: '',
      actionGhost: false
    };
  }
  // One layer selected (screen or a part inside one) → offer Link to…, so connecting never
  // depends on Shift-click or ⌘⇧-click; shown even while Auto-connect is off.
  if (single) {
    return {
      tone: 'single',
      text: `From "${single}"`,
      actionLabel: 'Link to…',
      actionType: 'arm',
      actionGhost: false
    };
  }
  if (!auto) {
    return {
      tone: 'paused',
      text: 'Auto-connect paused',
      actionLabel: '',
      actionType: '',
      actionGhost: false
    };
  }
  if (nodes >= 1 && nextFrom) {
    return {
      tone: 'ready',
      text: `Shift-click next from "${nextFrom}"`,
      actionLabel: '',
      actionType: '',
      actionGhost: false
    };
  }
  return {
    tone: 'ready',
    text: 'Shift-click two layers to connect',
    actionLabel: '',
    actionType: '',
    actionGhost: false
  };
}

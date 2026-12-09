// Main UI controller: wires modular components to Figma plugin messaging + Hammerspoon bridge.
(function bootstrapUI() {
  const $ = id => document.getElementById(id);
  const send = m => parent.postMessage({ pluginMessage: m }, '*');

  let settings = {};
  let presets = [];

  // Hammerspoon bridge (preserves keyboard side-nudge & retarget support)
  const BRIDGE = 'ws://localhost:8765/freeflow';
  let ws = null;
  let arrowTarget = false;
  const typing = () => {
    const a = document.activeElement;
    return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
  };
  function bridgeSend() {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'state', arrowTarget: arrowTarget && !typing() }));
  }
  function bridgeConnect() {
    try { ws = new WebSocket(BRIDGE); } catch (e) { ws = null; setTimeout(bridgeConnect, 3000); return; }
    ws.onopen = bridgeSend;
    ws.onmessage = ev => {
      let d; try { d = JSON.parse(ev.data); } catch (e) { return; }
      if (d && d.type === 'side') send({ type: 'nudge-side', which: d.which, side: d.side });
      if (d && d.type === 'retarget') send({ type: 'retarget', on: !!d.on });
    };
    ws.onclose = () => { ws = null; setTimeout(bridgeConnect, 3000); };
    ws.onerror = () => { try { ws.close(); } catch (e) { /* ignore */ } };
  }
  bridgeConnect();
  setInterval(bridgeSend, 1500);
  document.addEventListener('focusin', bridgeSend);
  document.addEventListener('focusout', () => setTimeout(bridgeSend, 0));

  let lastFitHeight = 0;
  function fit() {
    requestAnimationFrame(() => {
      const h = Math.ceil($('app').getBoundingClientRect().height);
      if (h > 0 && h !== lastFitHeight) {
        lastFitHeight = h;
        send({ type: 'resize', width: 288, height: h });
      }
    });
  }

  function renderAll() {
    $('app').classList.toggle('collapsed', !!settings.collapsed);
    lineSec.render(settings);
    endpointsSec.render(settings);
    labelSec.renderStyle(settings);
    presetsSec.render(settings, presets);
  }

  function update(patch, applyToSelection = true) {
    Object.assign(settings, patch);
    renderAll();
    send({ type: 'settings', settings, applyToSelection });
  }

  const topbar = createTopbarComponent({
    $, send,
    onToggleCollapse: () => { update({ collapsed: !settings.collapsed }, false); fit(); }
  });
  const presetsSec = createPresetsComponent({ $, send, fit });
  const lineSec = createLineSectionComponent({ $, update, onInvalidColor: renderAll });
  const endpointsSec = createEndpointsSectionComponent({ $, update });
  const labelSec = createLabelSectionComponent({ $, send, update });

  window.onmessage = e => {
    const m = e.data && e.data.pluginMessage;
    if (!m) return;
    if (m.type === 'init') {
      settings = m.settings || {};
      if (Array.isArray(m.presets)) presets = m.presets;
      renderAll();
      fit();
    } else if (m.type === 'focus-label') {
      labelSec.focusNew();
    } else if (m.type === 'state') {
      arrowTarget = !!m.arrowTarget;
      bridgeSend();
      if (Array.isArray(m.presets)) presets = m.presets;

      const statusMsg = topbar.render(m);
      $('app').title = settings.collapsed ? statusMsg : '';

      const hasConn = (Number(m.connectors) || 0) > 0;
      if (m.current) {
        const keepCollapsed = settings.collapsed;
        Object.assign(settings, m.current.style, { collapsed: keepCollapsed });
        renderAll();
        labelSec.renderState(hasConn, m.current.label || '');
      } else {
        presetsSec.render(settings, presets);
        labelSec.renderState(hasConn, '');
      }
    }
  };
})();

// ---------- InlineLabelSessionModule (Deep Module + Adapter Seam) ----------
// Manages the post-connect inline label lifecycle with one strict invariant:
// whenever editing ends (selection leaves, Esc, blur, or commit), if the text is
// empty or still the untouched placeholder hint, the ephemeral label is removed.

const INLINE_PLACEHOLDER = 'Press Enter to label…';

function createInlineLabelSession(adapter) {
  let activeId = null;

  return {
    get placeholder() { return INLINE_PLACEHOLDER; },
    get activeConnectorId() { return activeId; },
    isActive(id) { return !!activeId && activeId === id; },

    async begin(connectorId, opts) {
      if (!connectorId) return null;
      // Settle any previous unfinished session before opening a new one.
      if (activeId && activeId !== connectorId) {
        await this.settle([]);
      }
      activeId = connectorId;
      placeholderFor = connectorId;
      return adapter.open(connectorId, INLINE_PLACEHOLDER, opts || {});
    },

    async commit(text) {
      if (!activeId) return;
      const cid = activeId;
      activeId = null;
      placeholderFor = null;
      const cleaned = String(text || '').trim();
      const isEmpty = !cleaned || cleaned === INLINE_PLACEHOLDER || cleaned === PLACEHOLDER;
      if (isEmpty) await adapter.remove(cid);
      else await adapter.commit(cid, cleaned);
    },

    async cancel() {
      if (!activeId) return;
      const cid = activeId;
      activeId = null;
      placeholderFor = null;
      await adapter.remove(cid);
    },

    async onSelectionChange(sel) {
      if (!activeId) return;
      const stillEditing = await adapter.isStillFocused(activeId, sel || []);
      if (stillEditing) return;
      await this.settle(sel || []);
    },

    async settle(sel) {
      if (!activeId) return;
      const cid = activeId;
      activeId = null;
      placeholderFor = null;
      const state = await adapter.readDraft(cid);
      if (!state) return;
      const typed = String(state.text || '').trim();
      const untouched = !typed || typed === INLINE_PLACEHOLDER || typed === PLACEHOLDER;
      if (untouched && !state.keepLabel) {
        await adapter.remove(cid);
      } else {
        await adapter.commit(cid, typed);
      }
    }
  };
}

// Adapter B (default): Canvas-native TextNode at connector midpoint.
// Places an unmistakable dashed placeholder Chip right on the connector midpoint,
// selects its TextNode so pressing Enter starts native Figma typing immediately,
// and cleans itself up automatically if the designer moves on without typing.
const canvasNativeTextAdapter = {
  async open(connectorId, hintText, opts) {
    const c = await figma.getNodeByIdAsync(connectorId);
    const d = alive(c) ? readData(c) : null;
    if (!d) return null;
    // Never overwrite an already-labeled connector.
    if (String(d.label || '').trim() && !d.isPlaceholder) return null;
    d.label = hintText;
    d.isPlaceholder = true;
    delete d.labelSynced;
    if (opts && opts.at) d.placeAt = opts.at;
    writeData(c, d);
    await draw(c);
    const nd = readData(c);
    const lab = nd && nd.labelId ? await figma.getNodeByIdAsync(nd.labelId) : null;
    const t = alive(lab) ? labelTextNode(lab) : null;
    if (t && alive(t)) {
      figma.currentPage.selection = [t];
    }
    return lab;
  },

  async isStillFocused(connectorId, sel) {
    const c = await figma.getNodeByIdAsync(connectorId);
    const d = alive(c) ? readData(c) : null;
    if (!d) return false;
    const lab = d.labelId ? await figma.getNodeByIdAsync(d.labelId) : null;
    if (alive(lab) && sel.some(n => n.id === lab.id || (lab.findOne && lab.findOne(x => x.id === n.id)))) return true;
    if (sel.some(n => n.id === c.id || tipChoice(n) || isTip(n))) return true;
    return false;
  },

  async readDraft(connectorId) {
    const c = await figma.getNodeByIdAsync(connectorId);
    const d = alive(c) ? readData(c) : null;
    if (!d) return null;
    const lab = d.labelId ? await figma.getNodeByIdAsync(d.labelId) : null;
    const t = alive(lab) ? labelTextNode(lab) : null;
    return { text: t ? t.characters : (d.label || ''), keepLabel: !!d.keepLabel };
  },

  async commit(connectorId, text) {
    const c = await figma.getNodeByIdAsync(connectorId);
    const d = alive(c) ? readData(c) : null;
    if (!d) return;
    d.label = text;
    delete d.isPlaceholder;
    delete d.labelSynced;
    writeData(c, d);
    await draw(c);
  },

  async remove(connectorId) {
    const c = await figma.getNodeByIdAsync(connectorId);
    const d = alive(c) ? readData(c) : null;
    if (!d) return;
    d.label = '';
    delete d.isPlaceholder;
    delete d.labelSynced;
    writeData(c, d);
    await draw(c);
  }
};

const labelSession = createInlineLabelSession(canvasNativeTextAdapter);
async function settlePlaceholder(sel) {
  return labelSession.onSelectionChange(sel);
}

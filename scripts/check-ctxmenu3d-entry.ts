// Entry point for the UI-đợt-3 context menu node self-check:
// re-exports only what check_ctxmenu3d.mjs needs (ctxmenu3d.ts is
// pure — no THREE/DOM; the resolve + handlers live in main3d.ts).
export {
  buildWorldCtxItems,
  clampCtxMenu,
  ctxMenuHtml,
  ctxMenuItemHtml,
  CTX_INSPECT_DESC,
  CTX_MENU_MARGIN,
  inspectItemText,
  inspectWorldText,
  rowButtonToCtxItem,
  stripCtxPrefix,
} from '../src/renderer3d/ctxmenu3d';
export type { CtxMenuItem } from '../src/renderer3d/ctxmenu3d';

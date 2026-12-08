// Entry cho scripts/check_sheetrope3d.mjs: bundle 1 lần để check
// dùng chung 1 instance registry [E] + save registry (sheetrope3d
// đăng ký entry 'sheet-rope' vào interact3d, fragment 'sheetRopes'
// vào save3d — 2 bundle riêng sẽ có 2 registry khác nhau).
export * from '../src/renderer3d/sheetrope3d';
export { resolveInteract, interactPrompt, interactEntries, clearInteracts } from '../src/renderer3d/interact3d';
export { assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';

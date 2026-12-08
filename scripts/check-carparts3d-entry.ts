// Entry cho scripts/check_carparts3d.mjs: bundle 1 lần để check dùng
// chung 1 instance registry save + hourly (carparts3d đăng ký
// fragment 'carParts' vào save3d, block 'carparts' vào clock3d —
// 2 bundle riêng sẽ có 2 registry khác nhau).
export * from '../src/renderer3d/carparts3d';
export { assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
export { hourlyEntryIds, runHourlyCallbacks } from '../src/renderer3d/clock3d';

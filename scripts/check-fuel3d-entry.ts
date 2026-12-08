// Entry cho scripts/check_fuel3d.mjs: bundle 1 lần để check dùng
// chung 1 instance registry [E] + save registry (fuel3d đăng ký
// entry 'fuel-pump' vào interact3d, fragment 'fuelStations' vào
// save3d — 2 bundle riêng sẽ có 2 registry khác nhau).
export * from '../src/renderer3d/fuel3d';
export { resolveInteract, interactPrompt, interactEntries, clearInteracts } from '../src/renderer3d/interact3d';
export { assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
export { gridOn, generatorPowerAt } from '../src/renderer3d/power3d';
export { rollVehicleFuel } from '../src/renderer3d/vehicles3d';

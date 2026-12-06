// Entry point for the GĐ2 node self-check: re-exports the pure modules so
// esbuild can bundle them into one file. Not part of the game itself.
export * from '../src/items';
export * from '../src/interior';
export * from '../src/survival';
export * from '../src/iso';
export * from '../src/zombies';
export * from '../src/crafting';
export * from '../src/food';
export * from '../src/medical';
export * from '../src/skills';
export * from '../src/weather';
export * from '../src/vehicles'; // GĐ9
export * from '../src/difficulty'; // GĐ10
export * from '../src/audio'; // GĐ10
export * from '../src/save'; // GĐ10
export * from '../src/render'; // GĐ10
export * from '../src/ui'; // UI polish (font + panel constants)
export * from '../src/touch'; // Mobile (joystick / layout / context — pure, không kéo Phaser runtime)
export * from '../src/display'; // HiDPI (DPR cap + backing size — pure, không kéo Phaser runtime)
export * from '../src/firearms'; // GĐ11
export * from '../src/helicopter'; // GĐ12
export * from '../src/alarms'; // GĐ13
export * from '../src/lootRespawn'; // GĐ13: loot respawn (container refill)
export * from '../src/corpses'; // GĐ13: corpse loot
export * from '../src/books'; // GĐ13: skill books
export * from '../src/electrical'; // GĐ14: electrical skill
export * from '../src/metalworking'; // GĐ14: metalworking (welding)
export * from '../src/fire'; // GĐ14: fire — campfires, molotov pools, burning corpses
export * from '../src/tailoring'; // GĐ14: tailoring (may vá)
export * from '../src/trapping'; // GĐ15: trapping (bẫy thú)
export * from '../src/ninjapix'; // PIXELLAB TRIAL: ninja sprite swap (direction map + frame timing — pure)
export * from '../src/controls'; // controls-rework: bảng phím chuẩn Zomboid + layout panel Điều khiển (pure)
export * from '../src/safearea'; // uiux-fix (5): vùng an toàn màn hình — notch / home indicator (pure)
export * from '../src/uilayout'; // uiux-hud: unified screen-space UI layout (scale, clusters, panels — pure)
export * from '../src/surfacedetail'; // GĐ16 (3/3): surface detail — litter / cracks / puddles / grime / poles / laundry / AC / signs (pure)
export * from '../src/worldcover'; // GĐ16 (2/3): phủ kín map — vỉa hè / ngõ / sân / công viên / chợ / công trường (pure)
export * from '../src/blocks'; // GĐ16 (1/3): real-street blocks + population (pure)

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
export * from '../src/vhs'; // GĐ45: VHS skill tapes (pure)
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
export * from '../src/windows'; // GĐ17 (1/2): cửa sổ, rèm cửa, mảnh kính & chắn ván (pure)
export * from '../src/floors'; // GĐ17 (2/2): cầu thang đa tầng & dây vải thoát hiểm (pure)
export * from '../src/vision'; // GĐ18: tầm nhìn khuất (vision cone occlusion) & ánh sáng động ban đêm (pure)
export * from '../src/twowheel'; // GĐ19 (1/2): xe 2 bánh Hà Nội 1993 (Phượng Hoàng / Cub 81 / Minsk) (pure)
export * from '../src/landmarks'; // GĐ19 (2/2): địa danh & bảng loot Hà Nội 1993 quanh Hoàng Cầu (pure)
export * from '../src/worldmap'; // GĐ20 (1/3): bản đồ giấy & ghi chú bút chì (pure)
export * from '../src/safehouse'; // GĐ20 (2/3): survivor safehouses & bản đồ kho báu (pure)
export * from '../src/legacy'; // GĐ20 (3/3): kế thừa thế giới khi chết — shared-world respawn (pure)
export * from '../src/sprites8'; // GĐ21: 8-dir pixel sprites & sprite pooling helpers (pure)
export * from '../src/graphicsSettings'; // GĐ22: cài đặt chất lượng đồ họa & phong cách nhân vật (pure)
export * from '../src/lighting'; // GĐ22: lightmap atmosphere, sun shadows, flicker & vignette (pure)
export * from '../src/textures'; // GĐ23: procedural surface grain, lake shimmer & Hanoi 1993 architecture (pure)
export * from '../src/worldSprites'; // GĐ24: Hanoi 1993 survivor, 4 car types, 4 trees & corpses sprites (pure)
export * from '../src/vfx'; // GĐ25: blood decals, combat/gun/glass VFX & ambient particles (pure)
export * from '../src/itemIcons'; // GĐ26 (1/2): item icon badges (pure)
export * from '../src/moodles'; // GĐ26 (2/2): Zomboid Moodles computation (pure)
export * from '../src/mapDetails'; // GĐ27: clipped water, bridges, crosswalks, Hanoi 1993 streetscape & map labels (pure)
export * from '../src/mobileUx'; // GĐ28: mobile touch soft auto-aim & phone zoom (pure)
export * from '../src/combat'; // GĐ29: shove knockdown, ground stomp, multi-hit, backstab & zombie windows (pure)
export * from '../src/metaEvents'; // GĐ30: Hanoi 1993 meta events & survival milestones (pure)
export * from '../src/sceneHelpers'; // GĐ31: extracted viewport culling, nearest search & UI formatters (pure)
export * from '../src/npcs'; // GĐ32: Hanoi 1993 NPC survivors, barter economy & bandit AI (pure)
export * from '../src/campaign'; // GĐ33: Escape from Hanoi 4-stage extraction & 4 challenge modes (pure)
export * from '../src/paperDoll'; // GĐ34: Visual Paper-Doll clothing/backpacks & Hanoi zombie professions (pure)
export * from '../src/zones'; // GĐ35: multi-zone registry, manifest gating & border portals (pure)
export * from '../src/netProtocol'; // GĐ36 (1/3): Co-op 2–4p wire protocol & room codes (pure)
export * from '../src/coopRoom'; // GĐ36 (2/3): Co-op room state machine (pure)
export * from '../src/netClient'; // GĐ36 (3/3): Co-op WebSocket client wrapper (pure)
export * from '../src/colony'; // GĐ37: Living Colony safehouse claiming, NPC jobs & perimeter traps (pure)
export * from '../src/typhoon'; // GĐ38: Hanoi Typhoon, lightning & urban floodwaters (pure)
export * from '../src/bunkers'; // GĐ39: 1972 B52 shelters, sewer escape tunnels & Bach Mai Knox Serum (pure)
export * from '../src/siege'; // GĐ40: Red Alert Siege Nights & 3 Hanoi special infected (pure)
export * from '../src/zomboidTextures'; // GĐ41: Zomboid 2.5D AO, textured roofs/walls, curbs & 1993 tile floors (pure)
export * from '../src/zomboidLighting'; // GĐ42: Zomboid raycasted FOV shadow shroud & wall-clipped light beams (pure)
export * from '../src/zomboidSprites'; // GĐ43: Zomboid 2:1 isometric furniture & street props sprite atlases (pure)
export * from '../src/erosion'; // GĐ46: erosion — hoang hóa theo ngày đã sống (pure)
export * from '../src/exercise'; // GĐ47: exercise — hít đất / gập bụng / burpee / squat (pure)
export * from '../src/weight'; // GĐ51: weight — cân nặng theo calo, Thiếu cân / Thừa cân (pure)
export * from '../src/compost'; // GĐ52: compost — ủ phân + bón phân cho luống (pure)
export * from '../src/smoking'; // GĐ56: smoking — thuốc lá giải stress, cai thuốc của Smoker (pure)
export * from '../src/carparts'; // GĐ57: carparts — ắc-quy / gai lốp / phanh từng xe (pure)
export * from '../src/carrust'; // GĐ83: carrust — xe rỉ theo Erosion, sàn thân 10%, sửa thân hết rỉ (pure)
export * from '../src/meds'; // GĐ63: meds — beta-blocker / thuốc ngủ / thuốc chống trầm cảm (pure)
export * from '../src/sleep'; // GĐ58: sleep — chất lượng giấc ngủ theo chỗ ngủ (pure)
export * from '../src/blood'; // GĐ60: blood — dính máu + Sợ máu (pure)
export * from '../src/foodpoison'; // GĐ61: foodpoison — thang đo ngộ độc thực phẩm kiểu Zomboid B42 (pure)
export * from '../src/press'; // GĐ62: press — báo / tạp chí kỹ năng / đồng hồ báo thức (pure)
export * from '../src/zonetransfer'; // GĐ64: zone transfer — character slice a district hop must carry (pure)
export * from '../src/alcohol'; // GĐ65: alcohol — rượu bia, thang say, khử trùng bằng rượu mạnh (pure)
export * from '../src/clothing'; // GĐ66: clothing — giữ ấm / chống nước theo mức, phạt nóng khi mặc dày (pure)
export * from '../src/heavyload'; // GĐ67: heavyload — vác nặng khi di chuyển cho XP Sức mạnh (pure)
export * from '../src/burns'; // GĐ68: burns — đứng trong lửa thì bị bỏng (pure)
export * from '../src/gunrepair'; // GĐ82: gunrepair — gộp 2 súng cùng họ, donor tiêu hao, 50/20/10%, Ngắm bắn 2/3/4 (vanilla B42, pure)
export * from '../src/fishing'; // GĐ70: fishing — mồi giun, mòn cần, loài cá theo cấp/giờ/mùa (pure)
export * from '../src/carwindows'; // GĐ72: car windows — kính xe: đập kính vào xe khóa, zombie đập kính cắn người trong xe (pure)
export * from '../src/windowrepair'; // GĐ73: window repair — tháo kính xe hỏng + lắp kính mới (tua vít + Cơ khí 3, B42) (pure)
export * from '../src/animals'; // GĐ74: animals — thỏ hoang sống, chạy trốn, xẻ thịt lấy thịt + da (pure)
export * from '../src/bloodtrail'; // GĐ76: blood trail — vệt máu thú bị thương, mất máu dần (pure)
export * from '../src/tutorial'; // fix-tutorial-rebind (B5/A9): nhiệm vụ mở đầu 5 bước + đổi phím (pure)
export * from '../src/floatprompt'; // FLOAT PROMPT: nhãn tương tác nổi ngay cạnh vật + hành động cửa trong menu (pure)
export * from '../src/mapFingerprint'; // map fingerprint — build-time constant, pure (no deps)
export * from '../src/renderer3d/loot3d'; // 3D container loot tables + roll (pure)

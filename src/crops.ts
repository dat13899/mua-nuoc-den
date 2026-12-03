// Cây trồng: 65 cây theo bảng CROPS + CropSystem (refactor vòng 2).
//
// Trước đây mỗi cây là một khối if ~30 dòng trong tryDeltaInteract + một
// nhánh prompt + một dòng bình minh + một khối spawn xoắn ốc + một khối vẽ
// + một dòng bóng đổ + một chấm bản đồ + một field + một counter mang theo
// + một dòng reset + một mã nguyên liệu bếp — giờ tất cả cùng đọc một bảng
// CROPS duy nhất. Thêm một cây mới chỉ cần thêm một dòng vào CROPS (đúng vị
// trí trong thứ tự tương tác muốn ưu tiên) + giữ đúng thứ tự spawn (mảng
// `taken` tích lũy nên thứ tự spawn quyết định vị trí mọc).
//
// Khung chung (6 hình):
// - fruit: cây ăn quả gieo 1 rau, mỗi sáng ra 1 quả (tối đa cap rồi tàn),
//   hái ăn +eat bụng hoặc bán $sell; sầu riêng có gai 25% -5 máu; bơ hái
//   vô giỏ thay vì bán (carryInstead), đầy giỏ mới bán $20.
// - pod: dây/củ gieo 1 rau, 1-2 đêm sau hái yield quả (mang tối đa
//   carryMax); ổi/chùm ruột/mãng cầu đói thì ăn tại chỗ; nghệ/gừng đang
//   mang củ thì báo "để kho cá".
// - leaf: bụi lá mỗi sáng ra 2 lá, hái harvest lá (mang tối đa carryMax);
//   mía đói thì ăn sống +15 bụng; trầu hái 1 bộ lá+cau; chuối hái 2 lá/
//   ngày (pickedDay); tre mưa tạnh mới nhú măng; cói cắt xong dệt chiếu
//   2 cói + 1 tre bán $30.
// - preFruit: cây có sẵn (vú sữa, nhãn), mỗi sáng ra 1 quả (tối đa 2),
//   hái ăn hoặc bán, không gieo không tàn.
// - mango: xoài gieo 1 rau, 2 đêm sau hái: ăn 1 quả +25 bụng, bán 2 quả
//   +$20 (không kiểm tra đói).
// - sweetPotato: khoai lang gieo 1 rau, 2 đêm sau đào 3 củ; đói thì nướng
//   ăn +25 bụng, no thì bán ve chai $8/củ.
//
// Giữ code riêng trong Game (không theo khung chung):
// - herbGarden: thuốc nam — hái lá + sắc uống (+30 máu/-30 nóng/-10 sợ),
//   gieo cần 1 rau, counter herbs dùng riêng.
// - lotusPond: ao sen + cá chép nuôi/thả/cúng Ông Táo/phóng sinh, 2 prompt
//   (1 prompt thả cá bán kính 300), dawn báo sen nở — cơ chế riêng.
// - mangrove: bụi đước chặt củi +2 tre/ngày, 20% gai cào -5 máu, spawn
//   k<320 có guard độ cao + figs/tombs.
// - coconutPalm: trèo dừa 1 lần/ngày +2 dừa, spawn k<320, bóng castPalm.
// - banTrees/nipa: mảng cây (không phải 1 cây), cơ chế trồng/thu riêng.
import * as PS from './plant_sprites';
import * as VP from './village_props';
import type { Camera } from './camera';
import type { DeltaWorld } from './delta_world';
import type { ParticleSystem } from './particles';
import type { ShadowPass } from './shadows';
import type { SoundManager } from './audio';

// Bang cay trong (refactor vong 2): 65 cay theo dung thu tu tuong tac cu trong
// tryDeltaInteract. Them cay moi chi can them 1 dong vao CROPS + 1 dong spawn.
// Tin nhan la template {n}=so dang mang sau thao tac, {f}=so qua tren cay,
// {d:N}=plantedDay+N-nightNumber, {dm:N}=max(1, plantedDay+N-nightNumber).
export type CropId = "mangoTree" | "papaya" | "sweetPotato" | "turmeric" | "ginger" | "durian" | "jackfruit" | "rambutan" | "pomelo" | "guava" | "starGoose" | "chili" | "gac" | "gourd" | "passion" | "custardApple" | "cashew" | "loofah" | "okra" | "bitterGourd" | "dragonFruit" | "sapodilla" | "leKiMa" | "mangosteen" | "bonBon" | "avocado" | "lychee" | "camSanh" | "quytDuong" | "trungCa" | "dauTam" | "luu" | "saKe" | "man" | "pumpkin" | "starfruit" | "hogPlum" | "tac" | "tamarind" | "mulberry" | "pandan" | "laLot" | "boNgot" | "docMung" | "pennywort" | "laGiang" | "hungQue" | "tiaTo" | "rauNgo" | "rauRam" | "diepCa" | "ngoGai" | "he" | "bitterHerb" | "ramie" | "lemongrass" | "sugarcane" | "betel" | "bananaBush" | "soDuaTree" | "starApple" | "longan" | "bambooGrove" | "sedgeBed" | "crabHerb" | "ngaiCuu" | "vanTho" | "nhanLong" | "khoQuaRung";

export const CROPS: CropDef[] = [
  { id: "mangoTree", shape: "mango", dot: null,
    spawn: {"step":2.9,"offset":2,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawMango(c, s.x, s.y, s.plantedDay >= 0 && _night > s.plantedDay + 1, s.plantedDay >= 0),
    shadow: {"kind":"blob","w":63,"h":130,"planted":true},
    delay: 1, eat: 25, sell: 20, plantSound: "mine",
    msgs: {"take":{"t":"Hái 3 xoài cát chín cây: ăn 1 quả +25 bụng, bán 2 quả +$20","c":"#ffd27a","s":11,"y":50},"need":{"t":"Trồng xoài cần 1 bó rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt xoài xuống đất · 2 đêm sau cây lớn, hái xoài cát","c":"#ffd27a","s":11,"y":50},"grow":{"t":"Cây xoài mới trồng, 2 đêm nữa mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? 'HÁI XOÀI CÁT (ăn 1 +25 bụng, bán 2 +$20)' : s.plantedDay < 0 ? 'TRỒNG XOÀI (1 rau làm giống)' : 'XOÀI ĐANG LỚN (còn ' + (s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "papaya", shape: "fruit", dot: "#ffd23a",
    spawn: {"step":3.1,"offset":0.6,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawPapaya(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: null,
    eat: 20, sell: 8,
    delay: 0, cap: 3, thorn: null, carryInstead: null, carried: null, code: null,
    bark: null, plantSound: "mine",
    msgs: {"eat":{"t":"Hái đu đủ chín cây ăn liền: +20 bụng, ngọt lịm","c":"#ffd27a","s":11,"y":50},"sell":{"t":"Hái đu đủ chín bán $8 (còn {f} quả trên cây)","c":"#ffd27a","s":11,"y":50},"wither":{"t":"Cây đu đủ tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng đu đủ cần 1 bó rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt đu đủ xuống đất · mai cây lớn, mỗi sáng ra 1 quả","c":"#ffd27a","s":11,"y":50},"grow":{"t":"Cây đu đủ mới trồng, mai mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? `HÁI ĐU ĐỦ CHÍN (còn ${s.fruits} quả — ăn +20 bụng, no thì bán $8)` : s.plantedDay < 0 ? 'TRỒNG ĐU ĐỦ (1 rau làm giống)' : 'ĐU ĐỦ ĐANG MỌC (còn ' + (s.plantedDay + 1 - s.night) + ' đêm)' },
  { id: "sweetPotato", shape: "sweetPotato", dot: "#c89050",
    spawn: {"step":2.7,"offset":0.9,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawSweetPotato(c, s.x, s.y, s.plantedDay, _night > s.plantedDay + 1),
    shadow: null,
    delay: 1, eat: 25, sell: 8, yield: 3, carried: "potatoes", plantSound: "pickup",
    msgs: {"take":{"t":"Đào được 3 củ khoai lang (đang có {n} củ — đói thì nướng ăn, no thì bán ve chai $8)","c":"#e8b060","s":11,"y":50},"eat":{"t":"Nướng khoai lang ăn: +25 bụng (còn {n} củ)","c":"#e8b060","s":11,"y":50},"full":{"t":"Khoai nướng ngon nhất lúc đói — đang no rồi, đem bán ve chai $8/củ đi","c":"#c8b890","s":11,"y":50},"need":{"t":"Gieo khoai lang cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo khoai lang xuống luống — 2 đêm nữa đào được 3 củ","c":"#e8b060","s":11,"y":50},"grow":{"t":"Khoai lang đang lớn ({d:2} đêm nữa mới đào được)","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? 'ĐÀO KHOAI LANG (3 củ)' : s.n > 0 && s.hunger < 60 ? 'NƯỚNG KHOAI LANG ĂN (+25 bụng)' : s.plantedDay < 0 ? (s.rau >= 1 ? 'GIEO KHOAI LANG (1 rau làm giống)' : 'LUỐNG KHOAI (cần 1 rau làm giống)') : 'KHOAI LANG ĐANG LỚN (còn ' + (s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "turmeric", shape: "pod", dot: "#e8a820",
    spawn: {"step":2.7,"offset":2.2,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawTurmeric(c, s.x, s.y, s.plantedDay, _night > s.plantedDay + 1),
    shadow: {"kind":"blob","w":10,"h":30,"planted":true},
    delay: 1, yield: 3, carryMax: 6, carried: "turmericRoots", code: "NGH", eat: null, keep: true, plantSound: "pickup",
    msgs: {"full":{"t":"Nghệ đầy giỏ (6) — đem kho cá ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Đào được 3 củ nghệ vàng ươm (đang có {n}/6 củ — 1 cá + 1 nghệ kho nghệ)","c":"#e8a820","s":11,"y":50},"keep":{"t":"Củ nghệ để kho cá ở bếp, ăn sống cay lắm — đem kho cá đi","c":"#c8b890","s":11,"y":50},"need":{"t":"Gieo nghệ cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo nghệ xuống luống — 2 đêm nữa đào được 3 củ","c":"#e8a820","s":11,"y":50},"grow":{"t":"Cây nghệ đang lớn ({d:2} đêm nữa mới đào được)","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? (s.n >= 6 ? 'NGHỆ CHÍN (đầy giỏ 6 củ rồi)' : 'ĐÀO NGHỆ (đang có ' + s.n + '/6 củ — 1 cá + 1 nghệ kho nghệ)') : s.plantedDay < 0 ? 'GIEO NGHỆ (1 rau làm giống)' : 'NGHỆ ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "ginger", shape: "pod", dot: "#e8a820",
    spawn: {"step":2.7,"offset":3.4,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawGinger(c, s.x, s.y, s.plantedDay, _night > s.plantedDay + 1),
    shadow: {"kind":"blob","w":10,"h":30,"planted":true},
    delay: 1, yield: 3, carryMax: 6, carried: "gingerRoots", code: "GUN", eat: null, keep: true, plantSound: "pickup",
    msgs: {"full":{"t":"Gừng đầy giỏ (6) — đem kho cá ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Đào được 3 củ gừng thơm cay (đang có {n}/6 củ — 1 cá + 1 gừng kho gừng)","c":"#e8c860","s":11,"y":50},"keep":{"t":"Củ gừng để kho cá ở bếp, ăn sống cay lắm — đem kho cá đi","c":"#c8b890","s":11,"y":50},"need":{"t":"Gieo gừng cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo gừng xuống luống — 2 đêm nữa đào được 3 củ","c":"#e8c860","s":11,"y":50},"grow":{"t":"Cây gừng đang lớn ({d:2} đêm nữa mới đào được)","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? (s.n >= 6 ? 'GỪNG CHÍN (đầy giỏ 6 củ rồi)' : 'ĐÀO GỪNG (đang có ' + s.n + '/6 củ — 1 cá + 1 gừng kho gừng)') : s.plantedDay < 0 ? 'GIEO GỪNG (1 rau làm giống)' : 'GỪNG ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "durian", shape: "fruit", dot: "#d8b25a",
    spawn: {"step":2.7,"offset":1.9,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawDurian(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: null,
    eat: 35, sell: 20,
    delay: 0, cap: 2, thorn: {"p":0.25,"dmg":5}, carryInstead: null, carried: null, code: null,
    bark: null, plantSound: "mine",
    msgs: {"thorn":{"t":"Gai sầu riêng đâm đau điếng tay: -5 máu","c":"#f87171","s":11,"y":70},"eat":{"t":"Hái sầu riêng chín cây ăn liền: +35 bụng, thơm nức mũi","c":"#d8c25a","s":11,"y":50},"sell":{"t":"Hái sầu riêng chín bán $20 (còn {f} quả trên cây)","c":"#d8c25a","s":11,"y":50},"wither":{"t":"Cây sầu riêng tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng sầu riêng cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt sầu riêng xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#d8c25a","s":11,"y":50},"grow":{"t":"Cây sầu riêng mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI SẦU RIÊNG (còn ' + s.fruits + ' quả — ăn +35 bụng, no thì bán $20)' : s.plantedDay < 0 ? 'TRỒNG SẦU RIÊNG (1 rau làm giống)' : 'SẦU RIÊNG ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "jackfruit", shape: "fruit", dot: "#e8c832",
    spawn: {"step":2.7,"offset":3.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawJackfruit(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: null,
    eat: 40, sell: 25,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: null, plantSound: "mine",
    msgs: {"eat":{"t":"Bổ mít chín cây ăn liền: +40 bụng, ngọt lịm tới tận cuống","c":"#e8c832","s":11,"y":50},"sell":{"t":"Hái mít chín bán $25 (còn {f} quả trên cây)","c":"#e8c832","s":11,"y":50},"wither":{"t":"Cây mít tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng mít cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt mít xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả to","c":"#e8c832","s":11,"y":50},"grow":{"t":"Cây mít mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI MÍT (còn ' + s.fruits + ' quả — ăn +40 bụng, no thì bán $25)' : s.plantedDay < 0 ? 'TRỒNG MÍT (1 rau làm giống)' : 'MÍT ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "rambutan", shape: "fruit", dot: "#e8503a",
    spawn: {"step":2.7,"offset":4.4,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawRambutan(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: null,
    eat: 30, sell: 18,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: null, plantSound: "mine",
    msgs: {"eat":{"t":"Bóc chôm chôm chín cây ăn liền: +30 bụng, ngọt thơm","c":"#e8503a","s":11,"y":50},"sell":{"t":"Hái chôm chôm bán $18 (còn {f} quả trên cây)","c":"#e8503a","s":11,"y":50},"wither":{"t":"Cây chôm chôm tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng chôm chôm cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt chôm chôm xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả đỏ","c":"#e8503a","s":11,"y":50},"grow":{"t":"Cây chôm chôm mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI CHÔM CHÔM (còn ' + s.fruits + ' quả — ăn +30 bụng, no thì bán $18)' : s.plantedDay < 0 ? 'TRỒNG CHÔM CHÔM (1 rau làm giống)' : 'CHÔM CHÔM ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "pomelo", shape: "fruit", dot: "#c8e86a",
    spawn: {"step":2.6,"offset":2.2,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawPomelo(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":54,"h":246,"planted":true},
    eat: 30, sell: 18,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: null, plantSound: "mine",
    msgs: {"eat":{"t":"Bóc bưởi da xanh ăn liền: +30 bụng, ngọt thanh mát ruột","c":"#c8e86a","s":11,"y":50},"sell":{"t":"Hái bưởi da xanh bán $18 (còn {f} quả trên cây)","c":"#c8e86a","s":11,"y":50},"wither":{"t":"Cây bưởi tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng bưởi cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt bưởi da xanh xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#c8e86a","s":11,"y":50},"grow":{"t":"Cây bưởi mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI BƯỞI DA XANH (còn ' + s.fruits + ' quả — ăn +30 bụng, no thì bán $18)' : s.plantedDay < 0 ? 'TRỒNG BƯỞI (1 rau làm giống)' : 'BƯỞI ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "guava", shape: "pod", dot: "#f0a0b0",
    spawn: {"step":2.6,"offset":3.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawGuava(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay),
    shadow: {"kind":"blob","w":21,"h":111,"planted":true},
    delay: 0, yield: 3, carryMax: 6, carried: "guavaPods", code: "OI", eat: 25, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Ổi đầy giỏ (6) — đem chấm muối ớt ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 3 trái ổi chín giòn (đang có {n}/6 trái — 1 ổi + 1 muối chấm muối ớt)","c":"#a8c85a","s":11,"y":50},"eat":{"t":"Ăn ổi chín chấm muối ớt tại chỗ: +25 bụng (còn {n} trái)","c":"#a8c85a","s":11,"y":50},"need":{"t":"Trồng ổi cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt ổi xuống đất · mai hái được 3 trái","c":"#a8c85a","s":11,"y":50},"grow":{"t":"Cây ổi mới trồng, mai mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay) ? (s.n >= 6 ? 'ỔI CHÍN (đầy giỏ 6 quả rồi)' : 'HÁI ỔI (đang có ' + s.n + '/6 quả — 1 ổi + 1 muối chấm muối ớt)') : s.n > 0 && s.hunger < 60 ? 'ĂN ỔI (đang có ' + s.n + ' trái — +25 bụng)' : s.plantedDay < 0 ? 'TRỒNG ỔI (1 rau làm giống)' : 'ỔI ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 1 - s.night) + ' đêm)' },
  { id: "starGoose", shape: "pod", dot: "#e8d878",
    spawn: {"step":2.9,"offset":0.6,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawStarGooseberry(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay),
    shadow: {"kind":"blob","w":18,"h":111,"planted":true},
    delay: 0, yield: 3, carryMax: 6, carried: "starGoosePods", code: "CR", eat: 20, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Chùm ruột đầy giỏ (6) — đem chấm muối ớt ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 3 chùm ruột vàng ươm (đang có {n}/6 chùm — 1 chùm + 1 muối chấm muối ớt)","c":"#e8d878","s":11,"y":50},"eat":{"t":"Ăn chùm ruột chua chua tại chỗ: +20 bụng (còn {n} chùm)","c":"#e8d878","s":11,"y":50},"need":{"t":"Trồng chùm ruột cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt chùm ruột xuống đất · mai hái được 3 chùm","c":"#e8d878","s":11,"y":50},"grow":{"t":"Cây chùm ruột mới trồng, mai mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay) ? (s.n >= 6 ? 'CHÙM RUỘT CHÍN (đầy giỏ 6 chùm rồi)' : 'HÁI CHÙM RUỘT (đang có ' + s.n + '/6 chùm — 1 chùm + 1 muối chấm muối ớt)') : s.n > 0 && s.hunger < 60 ? 'ĂN CHÙM RUỘT (đang có ' + s.n + ' chùm — +20 bụng)' : s.plantedDay < 0 ? 'TRỒNG CHÙM RUỘT (1 rau làm giống)' : 'CHÙM RUỘT ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 1 - s.night) + ' đêm)' },
  { id: "chili", shape: "pod", dot: "#e83828",
    spawn: {"step":2.5,"offset":3.3,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawChili(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay),
    shadow: null,
    delay: 0, yield: 3, carryMax: 6, carried: "chiliPods", code: "OT", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Ớt hiểm đầy giỏ (6) — đem kho cá ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 3 trái ớt hiểm đỏ au (đang có {n}/6 trái — 1 cá + 1 ớt kho ớt hiểm)","c":"#e83828","s":11,"y":50},"need":{"t":"Trồng ớt hiểm cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt ớt hiểm xuống đất · mai hái được 3 trái","c":"#e83828","s":11,"y":50},"grow":{"t":"Cây ớt hiểm mới trồng, mai mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay) ? (s.n >= 6 ? 'ỚT HIỂM CHÍN (đầy giỏ 6 trái rồi)' : 'HÁI ỚT HIỂM (đang có ' + s.n + '/6 trái — 1 cá + 1 ớt kho ớt hiểm)') : s.plantedDay < 0 ? 'TRỒNG ỚT HIỂM (1 rau làm giống)' : 'ỚT HIỂM ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 1 - s.night) + ' đêm)' },
  { id: "gac", shape: "pod", dot: "#f07030",
    spawn: {"step":2.5,"offset":0.4,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawGac(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay + 1),
    shadow: null,
    delay: 1, yield: 2, carryMax: 4, carried: "gacPods", code: "GAC", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Gấc đầy giỏ (4) — đem nấu xôi gấc ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 quả gấc đỏ cam (đang có {n}/4 quả — 1 gấc + 1 gạo nấu xôi gấc)","c":"#f07030","s":11,"y":50},"need":{"t":"Trồng gấc cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt gấc xuống đất · 2 đêm nữa hái được 2 quả đỏ cam","c":"#f07030","s":11,"y":50},"grow":{"t":"Cây gấc mới trồng, 2 đêm nữa mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? (s.n >= 4 ? 'GẤC CHÍN (đầy giỏ 4 quả rồi)' : 'HÁI GẤC (đang có ' + s.n + '/4 quả — 1 gấc + 1 gạo nấu xôi gấc)') : s.plantedDay < 0 ? 'TRỒNG GẤC (1 rau làm giống)' : 'GẤC ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "gourd", shape: "pod", dot: "#a8d878",
    spawn: {"step":2.5,"offset":2,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawGourd(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay + 1),
    shadow: null,
    delay: 1, yield: 2, carryMax: 6, carried: "bauPods", code: "BAU", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Bầu đầy giỏ (6) — đem nấu canh ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 quả bầu non xanh mướt (đang có {n}/6 quả — 1 cá + 1 bầu nấu canh bầu)","c":"#a8d878","s":11,"y":50},"need":{"t":"Trồng bầu cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt bầu xuống đất · 2 đêm nữa hái được 2 quả non","c":"#a8d878","s":11,"y":50},"grow":{"t":"Dây bầu mới trồng, 2 đêm nữa mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? (s.n >= 6 ? 'BẦU CHÍN (đầy giỏ 6 quả rồi)' : 'HÁI BẦU (đang có ' + s.n + '/6 quả — 1 cá + 1 bầu nấu canh bầu)') : s.plantedDay < 0 ? 'TRỒNG BẦU (1 rau làm giống)' : 'BẦU ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "passion", shape: "pod", dot: "#b08ad8",
    spawn: {"step":2.6,"offset":2.5,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawPassion(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay + 1),
    shadow: {"kind":"blob","w":10,"h":30,"planted":true},
    delay: 1, yield: 2, carryMax: 6, carried: "passionPods", code: "CD", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Chanh dây đầy giỏ (6) — đem pha nước chanh dây ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 quả chanh dây vàng thơm (đang có {n}/6 quả — 2 quả pha nước chanh dây)","c":"#d8b25a","s":11,"y":50},"need":{"t":"Trồng chanh dây cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt chanh dây xuống đất · 2 đêm nữa hái được 2 quả","c":"#d8b25a","s":11,"y":50},"grow":{"t":"Dây chanh dây mới trồng, 2 đêm nữa mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? (s.n >= 6 ? 'CHANH DÂY CHÍN (đầy giỏ 6 quả rồi)' : 'HÁI CHANH DÂY (đang có ' + s.n + '/6 quả — 2 quả pha nước chanh dây)') : s.plantedDay < 0 ? 'TRỒNG CHANH DÂY (1 rau làm giống)' : 'CHANH DÂY ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "custardApple", shape: "pod", dot: "#c8e8a0",
    spawn: {"step":2.4,"offset":4.2,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawCustardApple(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay + 1),
    shadow: {"kind":"blob","w":28,"h":122,"planted":true},
    delay: 1, yield: 2, carryMax: 6, carried: "custardPods", code: "MC", eat: 30, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Mãng cầu đầy giỏ (6) — đem xay sinh tố với dừa ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 quả mãng cầu chín mềm (đang có {n}/6 quả — 1 quả + 1 dừa xay sinh tố)","c":"#c8e8a0","s":11,"y":50},"eat":{"t":"Ăn mãng cầu chín tại chỗ: +30 bụng (còn {n} quả)","c":"#c8e8a0","s":11,"y":50},"need":{"t":"Trồng mãng cầu cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt mãng cầu xuống đất · 2 đêm nữa hái được 2 quả","c":"#c8e8a0","s":11,"y":50},"grow":{"t":"Cây mãng cầu mới trồng, 2 đêm nữa mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? (s.n >= 6 ? 'MÃNG CẦU CHÍN (đầy giỏ 6 quả rồi)' : 'HÁI MÃNG CẦU (đang có ' + s.n + '/6 quả — 1 quả + 1 dừa xay sinh tố)') : s.n > 0 && s.hunger < 60 ? 'ĂN MÃNG CẦU (đang có ' + s.n + ' quả — +30 bụng)' : s.plantedDay < 0 ? 'TRỒNG MÃNG CẦU (1 rau làm giống)' : 'MÃNG CẦU ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "cashew", shape: "pod", dot: "#a85a3a",
    spawn: {"step":2.5,"offset":0.9,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawCashew(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay + 1),
    shadow: {"kind":"blob","w":49,"h":238,"planted":true},
    delay: 1, yield: 2, carryMax: 6, carried: "cashewPods", code: "HD", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Hạt điều đầy giỏ (6) — đem rang muối với muối ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 hạt điều chín khô (đang có {n}/6 hạt — 2 hạt + 1 muối rang muối)","c":"#e8c832","s":11,"y":50},"need":{"t":"Trồng cây điều cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt điều xuống đất · 2 đêm nữa hái được 2 hạt","c":"#e8c832","s":11,"y":50},"grow":{"t":"Cây điều mới trồng, 2 đêm nữa mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? (s.n >= 6 ? 'HẠT ĐIỀU CHÍN (đầy giỏ 6 hạt rồi)' : 'HÁI HẠT ĐIỀU (đang có ' + s.n + '/6 hạt — 2 hạt + 1 muối rang muối)') : s.plantedDay < 0 ? 'TRỒNG CÂY ĐIỀU (1 rau làm giống)' : 'CÂY ĐIỀU ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "loofah", shape: "pod", dot: "#a8d878",
    spawn: {"step":2.5,"offset":5.4,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawLoofah(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay + 1),
    shadow: {"kind":"blob","w":10,"h":30,"planted":true},
    delay: 1, yield: 2, carryMax: 6, carried: "loofahPods", code: "MP", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Mướp đầy giỏ (6) — đem nấu canh mướp với cá ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 quả mướp non xanh mướt (đang có {n}/6 quả — 1 cá + 1 mướp nấu canh)","c":"#a8d878","s":11,"y":50},"need":{"t":"Trồng mướp cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt mướp xuống đất · 2 đêm nữa hái được 2 quả non","c":"#a8d878","s":11,"y":50},"grow":{"t":"Dây mướp mới trồng, 2 đêm nữa mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? (s.n >= 6 ? 'MƯỚP CHÍN (đầy giỏ 6 quả rồi)' : 'HÁI MƯỚP (đang có ' + s.n + '/6 quả — 1 cá + 1 mướp nấu canh)') : s.plantedDay < 0 ? 'TRỒNG MƯỚP (1 rau làm giống)' : 'DÂY MƯỚP ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "okra", shape: "pod", dot: "#5a9a3a",
    spawn: {"step":2.6,"offset":4.2,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawOkra(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay + 1),
    shadow: {"kind":"blob","w":10,"h":30,"planted":true},
    delay: 1, yield: 2, carryMax: 6, carried: "okraPods", code: "DB", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Đậu bắp đầy giỏ (6) — đem nấu canh đậu bắp với cá ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 quả đậu bắp non xanh mướt (đang có {n}/6 quả — 1 cá + 1 đậu bắp nấu canh)","c":"#a8d878","s":11,"y":50},"need":{"t":"Trồng đậu bắp cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt đậu bắp xuống đất · 2 đêm nữa hái được 2 quả non","c":"#a8d878","s":11,"y":50},"grow":{"t":"Dây đậu bắp mới trồng, 2 đêm nữa mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? (s.n >= 6 ? 'ĐẬU BẮP CHÍN (đầy giỏ 6 quả rồi)' : 'HÁI ĐẬU BẮP (đang có ' + s.n + '/6 quả — 1 cá + 1 đậu bắp nấu canh)') : s.plantedDay < 0 ? 'TRỒNG ĐẬU BẮP (1 rau làm giống)' : 'DÂY ĐẬU BẮP ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "bitterGourd", shape: "pod", dot: "#2a6a2a",
    spawn: {"step":2.6,"offset":5.4,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawBitterGourd(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay + 1),
    shadow: {"kind":"blob","w":10,"h":30,"planted":true},
    delay: 1, yield: 2, carryMax: 6, carried: "bitterGourdPods", code: "KQ", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Khổ qua đầy giỏ (6) — đem nấu canh khổ qua với cá ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 quả khổ qua xanh non sần sùi (đang có {n}/6 quả — 1 cá + 1 khổ qua nấu canh)","c":"#7ac85a","s":11,"y":50},"need":{"t":"Trồng khổ qua cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt khổ qua xuống đất · 2 đêm nữa hái được 2 quả non","c":"#7ac85a","s":11,"y":50},"grow":{"t":"Dây khổ qua mới trồng, 2 đêm nữa mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? (s.n >= 6 ? 'KHỔ QUA CHÍN (đầy giỏ 6 quả rồi)' : 'HÁI KHỔ QUA (đang có ' + s.n + '/6 quả — 1 cá + 1 khổ qua nấu canh)') : s.plantedDay < 0 ? 'TRỒNG KHỔ QUA (1 rau làm giống)' : 'DÂY KHỔ QUA ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "dragonFruit", shape: "fruit", dot: "#f0709a",
    spawn: {"step":2.6,"offset":6.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawDragonFruit(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":28,"h":108,"planted":true},
    eat: 30, sell: 20,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: null, plantSound: "mine",
    msgs: {"eat":{"t":"Bổ thanh long ruột trắng ăn liền: +30 bụng, mát ruột","c":"#f0709a","s":11,"y":50},"sell":{"t":"Hái thanh long chín bán $20 (còn {f} quả trên cây)","c":"#f0709a","s":11,"y":50},"wither":{"t":"Cây thanh long tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng thanh long cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt thanh long xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#f0709a","s":11,"y":50},"grow":{"t":"Cây thanh long mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI THANH LONG (còn ' + s.fruits + ' quả — ăn +30 bụng, no thì bán $20)' : s.plantedDay < 0 ? 'TRỒNG THANH LONG (1 rau làm giống)' : 'THANH LONG ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "sapodilla", shape: "fruit", dot: "#c8a070",
    spawn: {"step":2.7,"offset":0.6,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawSapodilla(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":49,"h":220,"planted":true},
    eat: 25, sell: 12,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: null, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn sapoche chín cây: +25 bụng, ngọt như đường thốt nốt","c":"#c8a070","s":11,"y":50},"sell":{"t":"Hái sapoche chín bán $12 (còn {f} quả trên cây)","c":"#c8a070","s":11,"y":50},"wither":{"t":"Cây sapoche tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng sapoche cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt sapoche xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#c8a070","s":11,"y":50},"grow":{"t":"Cây sapoche mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI SAPOCHE (còn ' + s.fruits + ' quả — ăn +25 bụng, no thì bán $12)' : s.plantedDay < 0 ? 'TRỒNG SAPOCHE (1 rau làm giống)' : 'SAPOCHE ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "leKiMa", shape: "fruit", dot: "#e8a83a",
    spawn: {"step":2.9,"offset":1.7,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawLeKiMa(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":49,"h":220,"planted":true},
    eat: 30, sell: 15,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: {"dog":"Gâu gâu! Cây lê ki ma ra quả trứng gà chín vàng rồi — đói thì hái ăn +30 bụng, không thì bán $15!","banner":"🥚 Lê ki ma chín vàng trên cây! Mực sủa báo — hái ăn +30 bụng hoặc bán $15/quả."}, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn lê ki ma chín cây: +30 bụng, bùi bùi như lòng đỏ trứng gà","c":"#e8a83a","s":11,"y":50},"sell":{"t":"Hái lê ki ma chín bán $15 (còn {f} quả trên cây)","c":"#e8a83a","s":11,"y":50},"wither":{"t":"Cây lê ki ma tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng lê ki ma cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt lê ki ma xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#e8a83a","s":11,"y":50},"grow":{"t":"Cây lê ki ma mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI LÊ KI MA (còn ' + s.fruits + ' quả — ăn +30 bụng, no thì bán $15)' : s.plantedDay < 0 ? 'TRỒNG LÊ KI MA (1 rau làm giống)' : 'LÊ KI MA ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "mangosteen", shape: "fruit", dot: "#6a3a8a",
    spawn: {"step":2.7,"offset":3.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawMangosteen(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":49,"h":220,"planted":true},
    eat: 30, sell: 22,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: {"dog":"Gâu gâu! Cây măng cụt ra quả tím thẫm rồi — đói thì hái ăn +30 bụng, không thì bán $22!","banner":"🟣 Măng cụt chín tím trên cây! Mực sủa báo — hái ăn +30 bụng hoặc bán $22/quả."}, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn măng cụt chín tím ngọt lịm: +30 bụng","c":"#8a5aa8","s":11,"y":50},"sell":{"t":"Hái măng cụt chín bán $22 (còn {f} quả trên cây)","c":"#8a5aa8","s":11,"y":50},"wither":{"t":"Cây măng cụt tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng măng cụt cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt măng cụt xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#8a5aa8","s":11,"y":50},"grow":{"t":"Cây măng cụt mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI MĂNG CỤT (còn ' + s.fruits + ' quả — ăn +30 bụng, no thì bán $22)' : s.plantedDay < 0 ? 'TRỒNG MĂNG CỤT (1 rau làm giống)' : 'MĂNG CỤT ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "bonBon", shape: "fruit", dot: "#d8b060",
    spawn: {"step":2.6,"offset":4.2,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawBonBon(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":49,"h":220,"planted":true},
    eat: 30, sell: 16,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: {"dog":"Gâu gâu! Cây bòn bon ra chùm vàng rồi — đói thì hái ăn +30 bụng, không thì bán $16!","banner":"🟡 Bòn bon chín vàng trên cây! Mực sủa báo — hái ăn +30 bụng hoặc bán $16/quả."}, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn bòn bon chín vàng ngọt thanh: +30 bụng","c":"#d8b060","s":11,"y":50},"sell":{"t":"Hái bòn bon chín bán $16 (còn {f} quả trên cây)","c":"#d8b060","s":11,"y":50},"wither":{"t":"Cây bòn bon tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng bòn bon cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt bòn bon xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 chùm vàng","c":"#d8b060","s":11,"y":50},"grow":{"t":"Cây bòn bon mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI BÒN BON (còn ' + s.fruits + ' quả — ăn +30 bụng, no thì bán $16)' : s.plantedDay < 0 ? 'TRỒNG BÒN BON (1 rau làm giống)' : 'BÒN BON ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "avocado", shape: "fruit", dot: "#2a5a1a",
    spawn: {"step":2.9,"offset":6.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawAvocado(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":49,"h":220,"planted":true},
    eat: 35, sell: 20,
    delay: 1, cap: 2, thorn: null, carryInstead: {"counter":"avocadoPods","max":6}, carried: "avocadoPods", code: "BO",
    bark: {"dog":"Gâu gâu! Cây bơ ra quả rồi — đói thì hái ăn +35 bụng, không thì bán $20!","banner":"🥑 Bơ chín trên cây! Mực sủa báo — hái ăn +35 bụng hoặc bán $20/quả."}, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn bơ sáp chín dẻo béo ngậy: +35 bụng","c":"#7aa84a","s":11,"y":50},"sellFull":{"t":"Bơ đầy giỏ (6) — hái bán $20 (còn {f} quả trên cây)","c":"#7aa84a","s":11,"y":50},"take":{"t":"Hái bơ sáp vô giỏ (đang có {n}/6 trái — 1 bơ + 1 dừa xay sinh tố bơ)","c":"#7aa84a","s":11,"y":50},"wither":{"t":"Cây bơ tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng bơ cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt bơ xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#7aa84a","s":11,"y":50},"grow":{"t":"Cây bơ mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI BƠ (còn ' + s.fruits + ' quả — ăn +35 bụng, không thì vô giỏ xay sinh tố)' : s.plantedDay < 0 ? 'TRỒNG BƠ (1 rau làm giống)' : 'BƠ ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "lychee", shape: "fruit", dot: "#e85a6a",
    spawn: {"step":2.6,"offset":8.3,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawLychee(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":49,"h":220,"planted":true},
    eat: 30, sell: 18,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: {"dog":"Gâu gâu! Cây vải ra quả rồi — đói thì hái ăn +30 bụng, không thì bán $18!","banner":"🍒 Vải chín trên cây! Mực sủa báo — hái ăn +30 bụng hoặc bán $18/quả."}, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn vải thiều chín đỏ ngọt lịm: +30 bụng","c":"#e85a6a","s":11,"y":50},"sell":{"t":"Hái vải bán $18 (còn {f} quả trên cây)","c":"#e85a6a","s":11,"y":50},"wither":{"t":"Cây vải tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng vải cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt vải xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#e85a6a","s":11,"y":50},"grow":{"t":"Cây vải mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI VẢI (còn ' + s.fruits + ' quả — ăn +30 bụng, no thì bán $18)' : s.plantedDay < 0 ? 'TRỒNG VẢI (1 rau làm giống)' : 'VẢI ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "camSanh", shape: "fruit", dot: "#f0a030",
    spawn: {"step":2.9,"offset":3.7,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawCamSanh(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":28,"h":128,"planted":true},
    eat: 30, sell: 16,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: {"dog":"Gâu gâu! Cây cam sành ra quả rồi — đói thì hái ăn +30 bụng, không thì bán $16!","banner":"🍊 Cam sành chín trên cây! Mực sủa báo — hái ăn +30 bụng hoặc bán $16/quả."}, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn cam sành chín mọng chua ngọt: +30 bụng","c":"#8ac85a","s":11,"y":50},"sell":{"t":"Hái cam sành bán $16 (còn {f} quả trên cây)","c":"#8ac85a","s":11,"y":50},"wither":{"t":"Cây cam sành tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng cam sành cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt cam sành xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#8ac85a","s":11,"y":50},"grow":{"t":"Cây cam sành mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI CAM SÀNH (còn ' + s.fruits + ' quả — ăn +30 bụng, no thì bán $16)' : s.plantedDay < 0 ? 'TRỒNG CAM SÀNH (1 rau làm giống)' : 'CAM SÀNH ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "quytDuong", shape: "fruit", dot: "#e8c820",
    spawn: {"step":2.9,"offset":5.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawQuytDuong(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":28,"h":128,"planted":true},
    eat: 30, sell: 17,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: {"dog":"Gâu gâu! Cây quýt đường ra quả rồi — đói thì hái ăn +30 bụng, không thì bán $17!","banner":"🍊 Quýt đường chín trên cây! Mực sủa báo — hái ăn +30 bụng hoặc bán $17/quả."}, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn quýt đường chín vàng ngọt thanh: +30 bụng","c":"#e8c820","s":11,"y":50},"sell":{"t":"Hái quýt đường bán $17 (còn {f} quả trên cây)","c":"#e8c820","s":11,"y":50},"wither":{"t":"Cây quýt đường tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng quýt đường cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt quýt đường xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#e8c820","s":11,"y":50},"grow":{"t":"Cây quýt đường mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI QUÝT ĐƯỜNG (còn ' + s.fruits + ' quả — ăn +30 bụng, no thì bán $17)' : s.plantedDay < 0 ? 'TRỒNG QUÝT ĐƯỜNG (1 rau làm giống)' : 'QUÝT ĐƯỜNG ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "trungCa", shape: "fruit", dot: "#e84a4a",
    spawn: {"step":2.7,"offset":4.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawTrungCa(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":28,"h":136,"planted":true},
    eat: 25, sell: 12,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: {"dog":"Gâu gâu! Cây trứng cá ra quả rồi — đói thì hái ăn +25 bụng, không thì bán $12!","banner":"🍒 Trứng cá chín trên cây! Mực sủa báo — hái ăn +25 bụng hoặc bán $12/chùm."}, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn chùm trứng cá đỏ ngọt lịm: +25 bụng","c":"#e84a4a","s":11,"y":50},"sell":{"t":"Hái trứng cá bán $12 (còn {f} chùm trên cây)","c":"#e84a4a","s":11,"y":50},"wither":{"t":"Cây trứng cá tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng trứng cá cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt trứng cá xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 chùm quả","c":"#e84a4a","s":11,"y":50},"grow":{"t":"Cây trứng cá mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI TRỨNG CÁ (còn ' + s.fruits + ' chùm — ăn +25 bụng, no thì bán $12)' : s.plantedDay < 0 ? 'TRỒNG TRỨNG CÁ (1 rau làm giống)' : 'TRỨNG CÁ ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "dauTam", shape: "fruit", dot: "#8a4a9a",
    spawn: {"step":2.7,"offset":4.9,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawDauTam(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":28,"h":136,"planted":true},
    eat: 25, sell: 14,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: {"dog":"Gâu gâu! Cây dâu tằm ra quả rồi — đói thì hái ăn +25 bụng, không thì bán $14!","banner":"🍇 Dâu tằm chín trên cây! Mực sủa báo — hái ăn +25 bụng hoặc bán $14/chùm."}, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn chùm dâu tằm tím đen ngọt lịm: +25 bụng","c":"#8a4a9a","s":11,"y":50},"sell":{"t":"Hái dâu tằm bán $14 (còn {f} chùm trên cây)","c":"#8a4a9a","s":11,"y":50},"wither":{"t":"Cây dâu tằm tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng dâu tằm cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt dâu tằm xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 chùm dâu","c":"#8a4a9a","s":11,"y":50},"grow":{"t":"Cây dâu tằm mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI DÂU TẰM (còn ' + s.fruits + ' chùm — ăn +25 bụng, no thì bán $14)' : s.plantedDay < 0 ? 'TRỒNG DÂU TẰM (1 rau làm giống)' : 'DÂU TẰM ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "luu", shape: "fruit", dot: "#c03a3a",
    spawn: {"step":2.9,"offset":6.3,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawLuu(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":21,"h":105,"planted":true},
    eat: 30, sell: 18,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: {"dog":"Gâu gâu! Cây lựu ra quả rồi — đói thì hái ăn +30 bụng, không thì bán $18!","banner":"🍎 Lựu chín trên cây! Mực sủa báo — hái ăn +30 bụng hoặc bán $18/quả."}, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn quả lựu đỏ mọng ngọt lịm: +30 bụng","c":"#c03a3a","s":11,"y":50},"sell":{"t":"Hái lựu bán $18 (còn {f} quả trên cây)","c":"#c03a3a","s":11,"y":50},"wither":{"t":"Cây lựu tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng lựu cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt lựu xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#c03a3a","s":11,"y":50},"grow":{"t":"Cây lựu mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI LỰU (còn ' + s.fruits + ' quả — ăn +30 bụng, no thì bán $18)' : s.plantedDay < 0 ? 'TRỒNG LỰU (1 rau làm giống)' : 'LỰU ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "saKe", shape: "fruit", dot: "#5a8a2a",
    spawn: {"step":2.7,"offset":1.9,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawSaKe(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":49,"h":231,"planted":true},
    eat: 30, sell: 18,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: {"dog":"Gâu gâu! Cây sa kê ra quả rồi — đói thì hái ăn +30 bụng, không thì bán $18!","banner":"🍈 Sa kê chín trên cây! Mực sủa báo — hái ăn +30 bụng hoặc bán $18/quả."}, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn quả sa kê bùi bùi thơm phức: +30 bụng","c":"#7a9a3a","s":11,"y":50},"sell":{"t":"Hái sa kê bán $18 (còn {f} quả trên cây)","c":"#7a9a3a","s":11,"y":50},"wither":{"t":"Cây sa kê tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng sa kê cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt sa kê xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#7a9a3a","s":11,"y":50},"grow":{"t":"Cây sa kê mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI SA KÊ (còn ' + s.fruits + ' quả — ăn +30 bụng, no thì bán $18)' : s.plantedDay < 0 ? 'TRỒNG SA KÊ (1 rau làm giống)' : 'SA KÊ ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "man", shape: "fruit", dot: "#e85a7a",
    spawn: {"step":2.6,"offset":3.7,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawMan(c, s.x, s.y, s.plantedDay >= 0, s.fruits),
    shadow: {"kind":"blob","w":28,"h":128,"planted":true},
    eat: 30, sell: 16,
    delay: 1, cap: 2, thorn: null, carryInstead: null, carried: null, code: null,
    bark: {"dog":"Gâu gâu! Cây mận ra quả rồi — đói thì hái ăn +30 bụng, không thì bán $16!","banner":"🍒 Mận chín trên cây! Mực sủa báo — hái ăn +30 bụng hoặc bán $16/quả."}, plantSound: "mine",
    msgs: {"eat":{"t":"Ăn mận An Phước chín đỏ ngọt giòn: +30 bụng","c":"#e85a7a","s":11,"y":50},"sell":{"t":"Hái mận bán $16 (còn {f} quả trên cây)","c":"#e85a7a","s":11,"y":50},"wither":{"t":"Cây mận tàn rồi — gieo cây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng mận cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt mận xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả","c":"#e85a7a","s":11,"y":50},"grow":{"t":"Cây mận mới trồng, 2 đêm nữa mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI MẬN (còn ' + s.fruits + ' quả — ăn +30 bụng, no thì bán $16)' : s.plantedDay < 0 ? 'TRỒNG MẬN (1 rau làm giống)' : 'MẬN ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "pumpkin", shape: "pod", dot: "#f0a020",
    spawn: {"step":2.8,"offset":5.6,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawPumpkin(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay + 1),
    shadow: {"kind":"blob","w":12,"h":40,"planted":true},
    delay: 1, yield: 2, carryMax: 6, carried: "pumpkinPods", code: "BI", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Bí đỏ đầy giỏ (6) — đem nấu canh bí đỏ ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 quả bí đỏ vàng ươm (đang có {n}/6 quả — 1 cá + 1 bí nấu canh bí đỏ)","c":"#f0a020","s":11,"y":50},"need":{"t":"Trồng bí đỏ cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt bí đỏ xuống đất · 2 đêm nữa hái được 2 quả vàng","c":"#f0a020","s":11,"y":50},"grow":{"t":"Dây bí mới trồng, 2 đêm nữa mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay + 1) ? (s.n >= 6 ? 'BÍ ĐỎ CHÍN (đầy giỏ 6 quả rồi)' : 'HÁI BÍ ĐỎ (đang có ' + s.n + '/6 quả — 1 cá + 1 bí nấu canh bí đỏ)') : s.plantedDay < 0 ? 'TRỒNG BÍ ĐỎ (1 rau làm giống)' : 'BÍ ĐỎ ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 2 - s.night) + ' đêm)' },
  { id: "starfruit", shape: "pod", dot: "#c8e85a",
    spawn: {"step":2.5,"offset":5.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawStarfruit(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay),
    shadow: null,
    delay: 0, yield: 3, carryMax: 6, carried: "starfruitPods", code: "KHE", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Khế chua đầy giỏ (6) — đem kho cá ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 3 trái khế chua xanh giòn (đang có {n}/6 trái — 1 cá + 2 khế kho khế)","c":"#c8e85a","s":11,"y":50},"need":{"t":"Trồng khế chua cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt khế chua xuống đất · mai hái được 3 trái","c":"#c8e85a","s":11,"y":50},"grow":{"t":"Cây khế chua mới trồng, mai mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay) ? (s.n >= 6 ? 'KHẾ CHUA CHÍN (đầy giỏ 6 trái rồi)' : 'HÁI KHẾ CHUA (đang có ' + s.n + '/6 trái — 1 cá + 2 khế kho khế)') : s.plantedDay < 0 ? 'TRỒNG KHẾ CHUA (1 rau làm giống)' : 'KHẾ CHUA ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 1 - s.night) + ' đêm)' },
  { id: "hogPlum", shape: "pod", dot: "#a8d85a",
    spawn: {"step":2.7,"offset":4.3,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawHogPlum(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay),
    shadow: null,
    delay: 0, yield: 3, carryMax: 6, carried: "hogPlumPods", code: "COC", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Cóc đầy giỏ (6) — đem nấu canh chua ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 3 trái cóc chua giòn (đang có {n}/6 trái — 1 cá + 1 cóc nấu canh chua)","c":"#b8c85a","s":11,"y":50},"need":{"t":"Trồng cóc cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt cóc xuống đất · mai hái được 3 trái","c":"#b8c85a","s":11,"y":50},"grow":{"t":"Cây cóc mới trồng, mai mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay) ? (s.n >= 6 ? 'CÓC CHÍN (đầy giỏ 6 trái rồi)' : 'HÁI CÓC (đang có ' + s.n + '/6 trái — 1 cá + 1 cóc nấu canh chua)') : s.plantedDay < 0 ? 'TRỒNG CÓC (1 rau làm giống)' : 'CÓC ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 1 - s.night) + ' đêm)' },
  { id: "tac", shape: "pod", dot: "#f0d060",
    spawn: {"step":2.6,"offset":0.4,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawTac(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay),
    shadow: {"kind":"blob","w":12,"h":45,"planted":true},
    delay: 0, yield: 3, carryMax: 6, carried: "tacPods", code: "TAC", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Tắc đầy giỏ (6) — đem vắt nước tắc đá ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 3 trái tắc vàng ươm (đang có {n}/6 trái — 2 tắc vắt nước tắc đá)","c":"#f0c040","s":11,"y":50},"need":{"t":"Trồng tắc cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt tắc xuống đất · mai hái được 3 trái","c":"#f0c040","s":11,"y":50},"grow":{"t":"Cây tắc mới trồng, mai mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay) ? (s.n >= 6 ? 'TẮC CHÍN (đầy giỏ 6 trái rồi)' : 'HÁI TẮC (đang có ' + s.n + '/6 trái — 2 tắc vắt nước tắc đá)') : s.plantedDay < 0 ? 'TRỒNG TẮC (1 rau làm giống)' : 'TẮC ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 1 - s.night) + ' đêm)' },
  { id: "tamarind", shape: "pod", dot: "#a85a2a",
    spawn: {"step":2.7,"offset":5.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawTamarind(c, s.x, s.y, s.plantedDay >= 0, s.plantedDay >= 0 && _night > s.plantedDay),
    shadow: {"kind":"blob","w":49,"h":238,"planted":true},
    delay: 0, yield: 3, carryMax: 6, carried: "tamarindPods", code: "ME", eat: null, keep: false, plantSound: "mine",
    msgs: {"full":{"t":"Me đầy giỏ (6) — đem nấu canh chua ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 3 trái me chua dốt (đang có {n}/6 trái — 1 cá + 1 me nấu canh chua)","c":"#c8a060","s":11,"y":50},"need":{"t":"Trồng me cần 1 rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt me xuống đất · mai hái được 3 trái","c":"#c8a060","s":11,"y":50},"grow":{"t":"Cây me mới trồng, mai mới hái được","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => (s.plantedDay >= 0 && s.night > s.plantedDay) ? (s.n >= 6 ? 'ME CHÍN (đầy giỏ 6 trái rồi)' : 'HÁI ME (đang có ' + s.n + '/6 trái — 1 cá + 1 me nấu canh chua)') : s.plantedDay < 0 ? 'TRỒNG ME (1 rau làm giống)' : 'ME ĐANG LỚN (còn ' + Math.max(1, s.plantedDay + 1 - s.night) + ' đêm)' },
  { id: "mulberry", shape: "leaf", dot: null,
    spawn: {"step":2.1,"offset":2.2,"rx0":165,"rxk":2.5,"ry0":122,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => VP.drawMulberry(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":10,"h":30,"planted":false},
    stock: "leaves", harvest: 1, capTake: false, carryMax: 3, carried: "silkLeaves", code: null, daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Cây dâu hết lá non rồi, mai lại ra lá mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Mang đủ 3 lá dâu rồi — đem cho tằm ăn đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái lá dâu non cho tằm ăn (đang mang {n} lá)","c":"#7ac85a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? `HÁI LÁ DÂU (còn ${s.stock} lá, đang mang ${s.n} lá)` : 'CÂY DÂU (mai lại ra lá non)' },
  { id: "pandan", shape: "leaf", dot: "#8ad88a",
    spawn: {"step":2.3,"offset":2.6,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawPandan(c, s.x, s.y, s.stock),
    shadow: null,
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "pandanLeaves", code: "DU", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết lá dứa rồi, mai bụi lại ra lá mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Lá dứa đầy giỏ (6) — đem nấu chè lá dứa ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 lá dứa thơm ngát (đang có {n}/6 lá — 2 lá + 1 gạo nấu chè lá dứa)","c":"#8ad88a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI LÁ DỨA (đầy giỏ 6 lá rồi)' : 'HÁI LÁ DỨA (đang có ' + s.n + '/6 lá — 2 lá + 1 gạo nấu chè lá dứa)') : 'BỤI LÁ DỨA (mai lại ra lá mới)' },
  { id: "laLot", shape: "leaf", dot: "#1e5a2a",
    spawn: {"step":2.4,"offset":0.7,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawLaLot(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":5,"h":20,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "laLotLeaves", code: "LL", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết lá lốt rồi, mai bụi lại ra lá mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Lá lốt đầy giỏ (6) — đem nướng cá ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 lá lốt xanh mướt (đang có {n}/6 lá — 1 cá + 2 lá nướng lá lốt)","c":"#4a9a3a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI LÁ LỐT (đầy giỏ 6 lá rồi)' : 'HÁI LÁ LỐT (đang có ' + s.n + '/6 lá — 1 cá + 2 lá nướng lá lốt)') : 'BỤI LÁ LỐT (mai lại ra lá mới)' },
  { id: "boNgot", shape: "leaf", dot: "#2a6a3a",
    spawn: {"step":2.6,"offset":3.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawBoNgot(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":5,"h":20,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "boNgotLeaves", code: "BN", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết bồ ngót rồi, mai bụi lại ra nắm mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Bồ ngót đầy giỏ (6) — đem nấu canh với tôm càng ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 nắm bồ ngót non mơn mởn (đang có {n}/6 nắm — 2 nắm + 1 tôm càng nấu canh)","c":"#5ac85a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI BỒ NGÓT (đầy giỏ 6 nắm rồi)' : 'HÁI BỒ NGÓT (đang có ' + s.n + '/6 nắm — 2 nắm + 1 tôm càng nấu canh)') : 'BỤI BỒ NGÓT (mai lại ra nắm mới)' },
  { id: "docMung", shape: "leaf", dot: "#7ac87a",
    spawn: {"step":2.6,"offset":1.9,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawDocMung(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":5,"h":20,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "docMungLeaves", code: "DM", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết dọc mùng rồi, mai bụi lại ra nắm mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Dọc mùng đầy giỏ (6) — đem nấu canh chua với cá ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 nắm dọc mùng non giòn (đang có {n}/6 nắm — 1 cá + 2 dọc mùng nấu canh chua)","c":"#7ac87a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI DỌC MÙNG (đầy giỏ 6 nắm rồi)' : 'HÁI DỌC MÙNG (đang có ' + s.n + '/6 nắm — 1 cá + 2 dọc mùng nấu canh chua)') : 'BỤI DỌC MÙNG (mai lại ra nắm mới)' },
  { id: "pennywort", shape: "leaf", dot: "#8ad08a",
    spawn: {"step":2.7,"offset":7.4,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawPennywort(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":10,"h":25,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "pennywortLeaves", code: "RM", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết rau má rồi, mai bụi lại ra nắm mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Rau má đầy giỏ (6) — đem xay nước rau má ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 nắm rau má non xanh (đang có {n}/6 nắm — 2 nắm xay nước rau má)","c":"#6ac86a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI RAU MÁ (đầy giỏ 6 nắm rồi)' : 'HÁI RAU MÁ (đang có ' + s.n + '/6 nắm — 2 nắm xay nước rau má)') : 'BỤI RAU MÁ (mai lại ra nắm mới)' },
  { id: "laGiang", shape: "leaf", dot: "#2a6a2a",
    spawn: {"step":2.7,"offset":7.9,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawLaGiang(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":10,"h":25,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "laGiangLeaves", code: "LG", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết lá giang rồi, mai bụi lại ra lá mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Lá giang đầy giỏ (6) — đem nấu canh chua lá giang ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 lá giang non xanh đậm (đang có {n}/6 lá — 1 cá + 2 lá nấu canh chua)","c":"#3a8a34","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI LÁ GIANG (đầy giỏ 6 lá rồi)' : 'HÁI LÁ GIANG (đang có ' + s.n + '/6 lá — 1 cá + 2 lá nấu canh chua)') : 'BỤI LÁ GIANG (mai lại ra lá mới)' },
  { id: "hungQue", shape: "leaf", dot: "#3a7a3a",
    spawn: {"step":2.7,"offset":1.2,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawHungQue(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":10,"h":25,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "hungQueLeaves", code: "HQ", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết húng quế rồi, mai bụi lại ra lá mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Húng quế đầy giỏ (6) — đem nướng cá nướng húng quế ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 lá húng quế thơm nồng (đang có {n}/6 lá — 1 cá + 2 lá nướng cá)","c":"#5a8a4a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI HÚNG QUẾ (đầy giỏ 6 lá rồi)' : 'HÁI HÚNG QUẾ (đang có ' + s.n + '/6 lá — 1 cá + 2 lá nướng cá)') : 'BỤI HÚNG QUẾ (mai lại ra lá mới)' },
  { id: "tiaTo", shape: "leaf", dot: "#7a4a9a",
    spawn: {"step":2.7,"offset":4.9,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawTiaTo(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":10,"h":25,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "tiaToLeaves", code: "TT", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết tía tô rồi, mai bụi lại ra lá mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Tía tô đầy giỏ (6) — đem hấp cá hấp tía tô ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 lá tía tô thơm nồng (đang có {n}/6 lá — 1 cá + 2 lá hấp cá)","c":"#7a4a9a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI TÍA TÔ (đầy giỏ 6 lá rồi)' : 'HÁI TÍA TÔ (đang có ' + s.n + '/6 lá — 1 cá + 2 lá hấp cá)') : 'BỤI TÍA TÔ (mai lại ra lá mới)' },
  { id: "rauNgo", shape: "leaf", dot: "#3a7a2a",
    spawn: {"step":2.4,"offset":1.9,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawRauNgo(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":10,"h":25,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "rauNgoLeaves", code: "NGO", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết rau ngổ rồi, mai bụi lại ra nắm mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Rau ngổ đầy giỏ (6) — đem nấu canh chua cá rau ngổ ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 nắm rau ngổ thơm mùi ngò om (đang có {n}/6 nắm — 1 cá + 2 nắm nấu canh chua)","c":"#4a8a3a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI RAU NGỔ (đầy giỏ 6 nắm rồi)' : 'HÁI RAU NGỔ (đang có ' + s.n + '/6 nắm — 1 cá + 2 nắm nấu canh chua)') : 'BỤI RAU NGỔ (mai lại ra nắm mới)' },
  { id: "rauRam", shape: "leaf", dot: "#3a7a2a",
    spawn: {"step":2.3,"offset":5.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawRauRam(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":10,"h":25,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "rauRamLeaves", code: "RR", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết rau răm rồi, mai bụi lại ra nắm mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Rau răm đầy giỏ (6) — đem nấu canh chua cá rau răm ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 nắm rau răm thơm nồng (đang có {n}/6 nắm — 1 cá + 2 nắm nấu canh chua)","c":"#7a3a8a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI RAU RĂM (đầy giỏ 6 nắm rồi)' : 'HÁI RAU RĂM (đang có ' + s.n + '/6 nắm — 1 cá + 2 nắm nấu canh chua)') : 'BỤI RAU RĂM (mai lại ra nắm mới)' },
  { id: "diepCa", shape: "leaf", dot: "#3a7a2a",
    spawn: {"step":2.3,"offset":5.9,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawDiepCa(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":10,"h":25,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "diepCaLeaves", code: "DC", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết diếp cá rồi, mai bụi lại ra nắm mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Diếp cá đầy giỏ (6) — đem trộn gỏi cá diếp cá ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 nắm diếp cá thơm nồng (đang có {n}/6 nắm — 1 cá + 2 nắm trộn gỏi cá)","c":"#2a7a2a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI DIẾP CÁ (đầy giỏ 6 nắm rồi)' : 'HÁI DIẾP CÁ (đang có ' + s.n + '/6 nắm — 1 cá + 2 nắm trộn gỏi cá)') : 'BỤI DIẾP CÁ (mai lại ra nắm mới)' },
  { id: "ngoGai", shape: "leaf", dot: "#2a7a3a",
    spawn: {"step":2.6,"offset":3.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawNgoGai(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":10,"h":25,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "ngoGaiLeaves", code: "NG", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết ngò gai rồi, mai bụi lại ra nắm mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Ngò gai đầy giỏ (6) — đem nấu canh chua cá ngò gai ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 nắm ngò gai thơm nồng (đang có {n}/6 nắm — 1 cá + 2 nắm nấu canh chua)","c":"#2a7a3a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI NGÒ GAI (đầy giỏ 6 nắm rồi)' : 'HÁI NGÒ GAI (đang có ' + s.n + '/6 nắm — 1 cá + 2 nắm nấu canh chua)') : 'BỤI NGÒ GAI (mai lại ra nắm mới)' },
  { id: "he", shape: "leaf", dot: "#2a9a5a",
    spawn: {"step":2.4,"offset":5.7,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawHe(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":10,"h":25,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "heLeaves", code: "HE", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết hẹ rồi, mai bụi lại ra nắm mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Hẹ đầy giỏ (6) — đem nấu canh hẹ nấu cá ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 nắm hẹ xanh mướt (đang có {n}/6 nắm — 1 cá + 2 nắm nấu canh hẹ)","c":"#2a9a5a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI HẸ (đầy giỏ 6 nắm rồi)' : 'HÁI HẸ (đang có ' + s.n + '/6 nắm — 1 cá + 2 nắm nấu canh hẹ)') : 'BỤI HẸ (mai lại ra nắm mới)' },
  { id: "bitterHerb", shape: "leaf", dot: "#3a7a4a",
    spawn: {"step":2.5,"offset":6.2,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawBitterHerb(c, s.x, s.y, s.stock),
    shadow: null,
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "bitterLeaves", code: "RD", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết rau đắng rồi, mai lại ra nắm mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Rau đắng đầy giỏ (6) — đem nấu lẩu cá kèo ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 nắm rau đắng xanh non (đang có {n}/6 nắm — 1 cá + 2 nắm nấu lẩu cá kèo)","c":"#8ac85a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI RAU ĐẮNG (đầy giỏ 6 nắm rồi)' : 'HÁI RAU ĐẮNG (đang có ' + s.n + '/6 nắm — 1 cá + 2 nắm nấu lẩu cá kèo)') : 'BỤI RAU ĐẮNG (mai lại ra nắm mới)' },
  { id: "ramie", shape: "leaf", dot: "#2a6a2a",
    spawn: {"step":2.5,"offset":5.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawRamie(c, s.x, s.y, s.stock),
    shadow: null,
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "ramieLeaves", code: "GAI", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết lá gai rồi, mai bụi lại ra lá mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Lá gai đầy giỏ (6) — đem gói bánh ít ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 lá gai to bản (đang có {n}/6 lá — 2 lá + 1 gạo gói bánh ít lá gai)","c":"#5a9a4a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI LÁ GAI (đầy giỏ 6 lá rồi)' : 'HÁI LÁ GAI (đang có ' + s.n + '/6 lá — 2 lá + 1 gạo gói bánh ít)') : 'BỤI LÁ GAI (mai lại ra lá mới)' },
  { id: "lemongrass", shape: "leaf", dot: "#8ad88a",
    spawn: {"step":2.5,"offset":1.2,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawLemongrass(c, s.x, s.y, s.stock),
    shadow: null,
    stock: "stalks", harvest: null, capTake: false, carryMax: 6, carried: "lemongrassStalks", code: "SA", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết sả rồi, mai bụi lại ra tép mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Sả đầy giỏ (6) — đem kho sả ớt ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Nhổ 2 tép sả thơm nức (đang có {n}/6 tép — 1 cá + 1 sả kho sả ớt)","c":"#8ad88a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI SẢ (đầy giỏ 6 tép rồi)' : 'NHỔ SẢ (đang có ' + s.n + '/6 tép — 1 cá + 1 sả kho sả ớt)') : 'BỤI SẢ (mai lại ra tép mới)' },
  { id: "sugarcane", shape: "leaf", dot: "#7ac85a",
    spawn: {"step":2.5,"offset":1.1,"rx0":175,"rxk":2.5,"ry0":128,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawSugarcane(c, s.x, s.y, s.stock),
    shadow: null,
    stock: "stalks", harvest: 1, capTake: false, carryMax: 4, carried: "mia", code: "MIA", daily: false, eatCane: true, weave: false, pair: false,
    msgs: {"empty":{"t":"Bụi mía hết cây rồi, mai lại mọc cây mới","c":"#c8b890","s":11,"y":50},"eat":{"t":"Chặt mía ăn sống ngọt lịm: +15 bụng","c":"#b8e88a","s":11,"y":50},"full":{"t":"Mang đủ 4 cây mía rồi — đem ép nước mía ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Chặt 1 cây mía (đang mang {n} cây — 2 cây ép được nước mía ở bếp)","c":"#b8e88a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.hunger < 60 ? 'CHẶT MÍA ĂN SỐNG (+15 bụng)' : s.n >= 4 ? 'BỤI MÍA (mang đủ 4 cây rồi)' : 'CHẶT MÍA (đang mang ' + s.n + ' cây, 2 cây ép nước mía)') : 'BỤI MÍA (mai lại mọc cây mới)' },
  { id: "betel", shape: "leaf", dot: "#e86a8a",
    spawn: {"step":2.9,"offset":1.7,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => VP.drawBetel(c, s.x, s.y, s.stock, s.stock2),
    shadow: null,
    stock: "leaves", harvest: 1, capTake: false, carryMax: 2, carried: "betelSets", code: null, daily: false, eatCane: false, weave: false, pair: true,
    msgs: {"empty":{"t":"Giàn trầu hết lá cau rồi, mai lại ra lá mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Mang đủ 2 bộ trầu cau rồi — đem biếu bà Tư ở sân làng đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 1 bộ trầu cau (đang mang {n} bộ — biếu bà Tư ở sân làng)","c":"#e8a8b8","s":11,"y":50}},
    prompt: (s) => s.stock > 0 && s.stock2 > 0 ? (s.n >= 2 ? 'GIÀN TRẦU CAU (mang đủ 2 bộ rồi)' : 'HÁI TRẦU CAU (đang mang ' + s.n + ' bộ)') : 'GIÀN TRẦU CAU (mai lại ra lá mới)' },
  { id: "bananaBush", shape: "leaf", dot: "#4a9a3a",
    spawn: {"step":2.3,"offset":1.4,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawBananaBush(c, s.x, s.y, s.pickedDay === _night),
    shadow: null,
    stock: null, harvest: 2, capTake: false, carryMax: 6, carried: "bananaLeaves", code: "LA", daily: true, eatCane: false, weave: false, pair: false,
    msgs: {"daily":{"t":"Hôm nay hái đủ 2 lá rồi, mai hái tiếp","c":"#c8b890","s":11,"y":50},"full":{"t":"Lá chuối đầy giỏ (6) — đem gói bánh tét ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 lá chuối xanh mướt (đang có {n}/6 lá — đủ 4 lá + 1 gạo thì gói bánh tét)","c":"#9fe8a8","s":11,"y":50}},
    prompt: (s) => s.pickedDay === s.night ? 'BỤI CHUỐI (hôm nay hái đủ rồi)' : s.n >= 6 ? 'BỤI CHUỐI (lá đầy giỏ — gói bánh tét đi)' : `HÁI LÁ CHUỐI (đang có ${s.n}/6 lá)` },
  { id: "soDuaTree", shape: "leaf", dot: "#f0f0e0",
    spawn: {"step":1.9,"offset":2.2,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawSoDua(c, s.x, s.y, s.stock),
    shadow: null,
    stock: "flowers", harvest: 2, capTake: false, carryMax: 6, carried: "soDua", code: "SD", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết bông rồi, mai cây lại nở","c":"#c8b890","s":11,"y":50},"full":{"t":"Bông so đũa đầy giỏ (6) — đem nấu canh chua ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 bông so đũa trắng muốt (đang có {n}/6 bông — 1 cá + 2 bông nấu canh chua)","c":"#f0f0e0","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? `HÁI BÔNG SO ĐŨA (đang có ${s.n}/6 bông)` : 'CÂY SO ĐŨA (hôm nay hái hết rồi)' },
  { id: "starApple", shape: "preFruit", dot: "#b08ad8",
    spawn: {"step":2.9,"offset":0.4,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawStarApple(c, s.x, s.y, s.fruits),
    shadow: null,
    eat: 25, sell: 10,
    msgs: {"eat":{"t":"Hái vú sữa chín cây ăn liền: +25 bụng, ngọt mát","c":"#c8a8e8","s":11,"y":50},"sell":{"t":"Hái vú sữa chín bán $10 (còn {f} quả trên cây)","c":"#c8a8e8","s":11,"y":50},"empty":{"t":"Cây vú sữa hết quả rồi, mai lại ra quả mới","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI VÚ SỮA (còn ' + s.fruits + ' quả — ăn +25 bụng, no thì bán $10)' : 'CÂY VÚ SỮA (mai lại có quả)' },
  { id: "longan", shape: "preFruit", dot: "#f0d060",
    spawn: {"step":2.9,"offset":1.2,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawLongan(c, s.x, s.y, s.fruits),
    shadow: null,
    eat: 20, sell: 12,
    msgs: {"eat":{"t":"Hái chùm nhãn chín cây ăn liền: +20 bụng, ngọt thanh","c":"#f0d060","s":11,"y":50},"sell":{"t":"Hái chùm nhãn chín bán $12 (còn {f} chùm trên cây)","c":"#f0d060","s":11,"y":50},"empty":{"t":"Cây nhãn hết chùm rồi, mai lại ra chùm mới","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? 'HÁI NHÃN (còn ' + s.fruits + ' chùm — ăn +20 bụng, no thì bán $12)' : 'CÂY NHÃN (mai lại có chùm)' },
  { id: "bambooGrove", shape: "leaf", dot: "#c8d878",
    spawn: {"step":2.4,"offset":0.6,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawBambooGrove(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":38,"h":256,"planted":false},
    stock: "shoots", harvest: 2, capTake: true, carryMax: 4, carried: "bambooShoots", code: "MANG", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Bụi tre im lìm — mưa tạnh măng mới nhú, trời nắng thì không có măng","c":"#c8b890","s":11,"y":50},"full":{"t":"Măng đầy giỏ (4) — đem nấu canh măng chua ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Đào 2 búp măng tre non mập (đang có {n}/4 măng — 1 cá + 2 măng nấu canh măng chua)","c":"#c8d878","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 4 ? 'BỤI TRE (đầy giỏ 4 măng rồi)' : 'ĐÀO MĂNG TRE (đang có ' + s.n + '/4 măng — 1 cá + 2 măng nấu canh măng chua)') : 'BỤI TRE (mưa tạnh măng mới nhú)' },
  { id: "sedgeBed", shape: "leaf", dot: "#7ac8a0",
    spawn: {"step":2.5,"offset":3.3,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawSedgeBed(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":12,"h":30,"planted":false},
    stock: "bundles", harvest: 2, capTake: true, carryMax: 6, carried: "sedgeCarried", code: null, daily: false, eatCane: false, weave: true, pair: false,
    msgs: {"full":{"t":"Cói đầy giỏ (6) — đem dệt chiếu bán đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Cắt 2 bó cói xanh dai (đang có {n}/6 bó — 2 cói + 1 tre dệt chiếu bán $30)","c":"#7ac8a0","s":11,"y":50},"weave":{"t":"Dệt xong chiếu cói mới tinh, thương lái lấy ngay $30 (còn {n} bó cói)","c":"#ffd27a","s":12,"y":50},"needTre":{"t":"Dệt chiếu cần thêm 1 tre — ra bụi đước chặt củi hay lượm củi trôi đi","c":"#c8b890","s":11,"y":50},"empty":{"t":"Hôm nay cắt hết cói rồi, mai bãi lại ra bó mới","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BÃI CÓI (đầy giỏ 6 bó rồi)' : 'CẮT CÓI (đang có ' + s.n + '/6 bó — 2 cói + 1 tre dệt chiếu $30)') : s.n >= 2 && s.tre >= 1 ? 'DỆT CHIẾU CÓI (2 cói + 1 tre — bán $30)' : s.n >= 2 ? 'BÃI CÓI (dệt chiếu cần thêm 1 tre)' : 'BÃI CÓI (mai lại ra bó mới)' },
  { id: "crabHerb", shape: "leaf", dot: "#7ac85a",
    spawn: {"step":2.7,"offset":0.9,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawCrabHerb(c, s.x, s.y, s.stock),
    shadow: {"kind":"blob","w":10,"h":25,"planted":false},
    stock: "leaves", harvest: 2, capTake: false, carryMax: 6, carried: "crabHerbLeaves", code: "CC", daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết rau càng cua rồi, mai bụi lại ra nắm mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Rau càng cua đầy giỏ (6) — đem nấu gỏi ở bếp đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 nắm rau càng cua mọng nước (đang có {n}/6 nắm — 2 nắm + 1 trứng nấu gỏi)","c":"#8ad88a","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 6 ? 'BỤI RAU CÀNG CUA (đầy giỏ 6 nắm rồi)' : 'HÁI RAU CÀNG CUA (đang có ' + s.n + '/6 nắm — 2 nắm + 1 trứng nấu gỏi)') : 'BỤI RAU CÀNG CUA (mai lại ra nắm mới)' },
  // Audit 2.7: 4 cay co hieu qua dac biet (khong chi an/ban) — dung lai hinh san co.
  { id: "ngaiCuu", shape: "fruit", dot: "#7a9a5a", special: "WARD",
    spawn: {"step":2.6,"offset":5.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawLemongrass(c, s.x, s.y, s.plantedDay >= 0 ? 2 : 1),
    shadow: null,
    eat: 10, sell: 5,
    delay: 0, cap: 4, thorn: null, carryInstead: null, carried: null, code: null,
    bark: null, plantSound: "mine",
    msgs: {"eat":{"t":"Hái lá ngải cứu ăn liền: +10 bụng (cây vẫn trồng đó, Người Chìm tới gần vẫn chậm lại)","c":"#7a9a5a","s":11,"y":50},"sell":{"t":"Hái lá ngải cứu bán $5 (còn {f} lá trên cây)","c":"#7a9a5a","s":11,"y":50},"wither":{"t":"Cây ngải cứu tàn rồi — gieo cây mới để giữ vòng trừ ma","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng ngải cứu cần 1 bó rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Trồng ngải cứu quanh nhà · Người Chìm tới gần cây chậm lại 25%","c":"#7a9a5a","s":11,"y":50},"grow":{"t":"Ngải cứu mới trồng, mai mới có lá","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? `HÁI LÁ NGẢI CỨU (còn ${s.fruits} lá — ăn +10 bụng, no thì bán $5)` : s.plantedDay < 0 ? 'TRỒNG NGẢI CỨU (1 rau làm giống — đuổi Người Chìm quanh cây)' : 'NGẢI CỨU ĐANG MỌC (cây đã trồng, Người Chìm tới gần chậm lại)' },
  { id: "vanTho", shape: "leaf", dot: "#e8a020", special: "FLOWER",
    spawn: {"step":2.6,"offset":6.3,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawSoDua(c, s.x, s.y, s.stock),
    shadow: null,
    stock: "flowers", harvest: 2, capTake: false, carryMax: 10, carried: "flowers", code: null, daily: false, eatCane: false, weave: false, pair: false,
    msgs: {"empty":{"t":"Hôm nay hái hết vạn thọ rồi, mai bụi lại nở bông mới","c":"#c8b890","s":11,"y":50},"full":{"t":"Vạn thọ đầy giỏ (10) — đem cúng sao đêm rằm đi","c":"#c8b890","s":11,"y":50},"take":{"t":"Hái 2 bông vạn thọ vàng rực (đang có {n}/10 bông — 2 bông cúng sao đêm rằm thay $15)","c":"#e8a020","s":11,"y":50}},
    prompt: (s) => s.stock > 0 ? (s.n >= 10 ? 'BỤI VẠN THỌ (đầy giỏ 10 bông rồi)' : 'HÁI VẠN THỌ (đang có ' + s.n + '/10 bông — 2 bông cúng sao đêm rằm)') : 'BỤI VẠN THỌ (mai lại nở bông mới)' },
  { id: "nhanLong", shape: "fruit", dot: "#c8e86a", special: "CALM",
    spawn: {"step":2.7,"offset":8.1,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawPassion(c, s.x, s.y, s.plantedDay >= 0, s.fruits > 0),
    shadow: null,
    eat: 20, sell: 10,
    delay: 0, cap: 3, thorn: null, carryInstead: null, carried: null, code: null,
    bark: null, plantSound: "mine",
    msgs: {"eat":{"t":"Hái nhãn lồng ăn liền: +20 bụng, lòng nhẹ hẳn, bớt 15 sợ","c":"#c8e86a","s":11,"y":50},"sell":{"t":"Hái nhãn lồng bán $10 (còn {f} quả trên cây)","c":"#c8e86a","s":11,"y":50},"wither":{"t":"Dây nhãn lồng tàn rồi — gieo dây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng nhãn lồng cần 1 bó rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt nhãn lồng xuống đất · mai cây lớn, mỗi sáng ra 1 quả hồi sợ","c":"#c8e86a","s":11,"y":50},"grow":{"t":"Nhãn lồng mới trồng, mai mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? `HÁI NHÃN LỒNG (còn ${s.fruits} quả — ăn +20 bụng, bớt 15 sợ)` : s.plantedDay < 0 ? 'TRỒNG NHÃN LỒNG (1 rau làm giống)' : 'NHÃN LỒNG ĐANG MỌC (còn ' + (s.plantedDay + 1 - s.night) + ' đêm)' },
  { id: "khoQuaRung", shape: "fruit", dot: "#4a8a3a", special: "HEAL",
    spawn: {"step":2.7,"offset":9.4,"rx0":170,"rxk":2.5,"ry0":125,"ryk":1.8,"kMax":300,"elev":null,"onPath":20,"taken":150,"figs":false},
    draw: (c, s, _night) => PS.drawBitterGourd(c, s.x, s.y, s.plantedDay >= 0, s.fruits > 0),
    shadow: null,
    eat: 15, sell: 10,
    delay: 0, cap: 3, thorn: null, carryInstead: null, carried: null, code: null,
    bark: null, plantSound: "mine",
    msgs: {"eat":{"t":"Hái khổ qua rừng ăn liền: +15 bụng, đắng mà lành, +15 máu","c":"#4a8a3a","s":11,"y":50},"sell":{"t":"Hái khổ qua rừng bán $10 (còn {f} quả trên cây)","c":"#4a8a3a","s":11,"y":50},"wither":{"t":"Dây khổ qua rừng tàn rồi — gieo dây mới đi","c":"#c8b890","s":11,"y":70},"need":{"t":"Trồng khổ qua rừng cần 1 bó rau làm giống","c":"#f87171","s":11,"y":50},"plant":{"t":"Gieo hạt khổ qua rừng xuống đất · mai cây lớn, mỗi sáng ra 1 quả hồi máu","c":"#4a8a3a","s":11,"y":50},"grow":{"t":"Khổ qua rừng mới trồng, mai mới có quả","c":"#c8b890","s":11,"y":50}},
    prompt: (s) => s.fruits > 0 ? `HÁI KHỔ QUA RỪNG (còn ${s.fruits} quả — ăn +15 bụng, +15 máu)` : s.plantedDay < 0 ? 'TRỒNG KHỔ QUA RỪNG (1 rau làm giống)' : 'KHỔ QUA RỪNG ĐANG MỌC (còn ' + (s.plantedDay + 1 - s.night) + ' đêm)' },
];

export interface CropMsg {
  /** Template: {n}=số đang mang sau thao tác, {f}=số quả trên cây, {d:N}=plantedDay+N-night, {dm:N}=max(1, plantedDay+N-night). */
  t: string;
  c: string;
  s: number;
  /** Độ lệch y so với gốc cây (50 thường, 70 cho tin tàn/gai). */
  y: number;
}

export interface CropPromptState {
  fruits: number;
  plantedDay: number;
  stock: number;
  stock2: number;
  pickedDay: number;
  /** Số nguyên liệu đang mang (counter của cây, 0 nếu cây không có counter). */
  n: number;
  night: number;
  hunger: number;
  rau: number;
  tre: number;
}

export interface CropDef {
  id: CropId;
  shape: 'fruit' | 'pod' | 'leaf' | 'preFruit' | 'mango' | 'sweetPotato';
  /** Chấm bản đồ, null = không có chấm (xoài, dâu). */
  dot: string | null;
  /** Tham số spawn xoắn ốc quanh làng (giữ đúng thứ tự spawn cũ). */
  spawn: { step: number; offset: number; rx0: number; rxk: number; ry0: number; ryk: number; kMax: number; elev: number | null; onPath: number; taken: number; figs: boolean };
  draw: (c: CanvasRenderingContext2D, s: CropState, night: number) => void;
  shadow: { kind: 'blob' | 'palm'; w: number; h: number; planted: boolean } | null;
  eat?: number | null;
  sell?: number | null;
  /** Số đêm chờ sau khi gieo (0 = mai hái được, 1 = 2 đêm sau). */
  delay?: number;
  /** Cây ăn quả: tối đa bao nhiêu quả rồi tàn. */
  cap?: number;
  thorn?: { p: number; dmg: number } | null;
  carryInstead?: { counter: string; max: number } | null;
  carried?: string | null;
  code?: string | null;
  bark?: { dog: string; banner: string } | null;
  /** Audit 2.7: hieu qua dac biet (ngoai an/ban) — WARD: trong thi quai toi gan
   * cham lai; CALM: an bot so; HEAL: an hoi mau; FLOWER: hai hoa de cung sao. */
  special?: 'WARD' | 'CALM' | 'HEAL' | 'FLOWER' | null;
  plantSound?: 'mine' | 'pickup' | null;
  yield?: number;
  carryMax?: number;
  keep?: boolean;
  stock?: string | null;
  harvest?: number | null;
  /** Hái 2 lá có lấy min(carryMax, +2) không (tre, cói: có; lá dứa, so đũa: không). */
  capTake?: boolean;
  daily?: boolean;
  eatCane?: boolean;
  weave?: boolean;
  pair?: boolean;
  msgs: Partial<Record<'thorn' | 'eat' | 'sell' | 'sellFull' | 'take' | 'wither' | 'need' | 'plant' | 'grow' | 'full' | 'empty' | 'keep' | 'daily' | 'weave' | 'needTre', CropMsg>>;
  prompt: (s: CropPromptState) => string;
}

/** Một cây: mọi hình dùng chung một state, field nào không dùng thì để mặc định. */
export interface CropState {
  x: number;
  y: number;
  /** -1 = chưa gieo (pod/fruit/mango/sweetPotato). */
  plantedDay: number;
  fruits: number;
  total: number;
  /** Lá/thân/búp/bó/bông trên cây (bình minh ra 2). */
  stock: number;
  /** Hạt cau (trầu): bình minh ra 2. */
  stock2: number;
  /** Bụi chuối: ngày đã hái 2 lá. */
  pickedDay: number;
  /** Cây ăn quả vòng 33-44: ngày Mực đã sủa báo chín. */
  barkDay: number;
}

export interface CropCtx {
  player: { x: number; y: number; cash: number; health: number; maxHealth: number };
  pantry: { RAU: number };
  hunger: number;
  isNight: boolean;
  nightNumber: number;
  dog: { barked: string | null };
  ui: { showEventBanner: (text: string, ms: number) => void };
  sound: SoundManager;
  particles: ParticleSystem;
  camera: Camera;
  delta: DeltaWorld | null;
  villageRes: { TRE: number };
  eat: (n: number) => void;
  /** Giam so (cho cay nhan long CALM). */
  calmFear: (n: number) => void;
}

function fmt(tpl: string, n: number, f: number, plantedDay: number, night: number): string {
  return tpl.replace(/\{n\}/g, String(n)).replace(/\{f\}/g, String(f))
    .replace(/\{d:(\d+)\}/g, (_m, k) => String(plantedDay + Number(k) - night))
    .replace(/\{dm:(\d+)\}/g, (_m, k) => String(Math.max(1, plantedDay + Number(k) - night)));
}

function newState(x: number, y: number): CropState {
  return { x, y, plantedDay: -1, fruits: 0, total: 0, stock: 0, stock2: 0, pickedDay: -1, barkDay: -1 };
}

// Audit 2.7: ngai cuu tru ma — ban kinh tru + toc quai con lai khi toi gan.
export const WARD_RADIUS = 260;
export const WARD_SLOW = 0.75;

export class CropSystem {
  private states = new Map<CropId, CropState>();
  private carriedMap = new Map<string, number>();
  private defById = new Map<CropId, CropDef>(CROPS.map((d) => [d.id, d]));

  reset(): void {
    this.states.clear();
    this.carriedMap.clear();
  }

  get(id: CropId): CropState | null {
    return this.states.get(id) ?? null;
  }

  def(id: CropId): CropDef {
    return this.defById.get(id)!;
  }

  /** Vi tri cac cay ngai cuu dang trong (special WARD): quai toi gan cham lai. */
  wardSpots(): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = [];
    for (const def of CROPS) {
      if (def.special !== 'WARD') continue;
      const s = this.states.get(def.id);
      if (s && s.plantedDay >= 0) out.push({ x: s.x, y: s.y });
    }
    return out;
  }

  /** Số nguyên liệu đang mang (khoai, trầu, lá dâu, măng...), để ghe ve chai / bà Tư / giỏ tằm đọc. */
  carried(id: string): number {
    return this.carriedMap.get(id) ?? 0;
  }

  addCarried(id: string, n: number): void {
    this.carriedMap.set(id, this.carried(id) + n);
  }

  setCarried(id: string, n: number): void {
    this.carriedMap.set(id, n);
  }

  /** Đặt lại stock của một cây (tre: mưa tạnh nhú măng / qua 0.95 tàn). */
  setStock(id: CropId, n: number): void {
    const s = this.states.get(id);
    if (s) s.stock = n;
  }

  /** Một khối tương tác E: đứng gần cây (60 world, ban ngày) thì làm theo hình của nó. */
  tryOne(id: CropId, ctx: CropCtx): boolean {
    const def = this.defById.get(id);
    const s = this.states.get(id);
    if (!def || !s || ctx.isNight) return false;
    if (Math.hypot(s.x - ctx.player.x, s.y - ctx.player.y) >= 60) return false;
    const say = (m: CropMsg | undefined, f: number) => {
      if (!m) return;
      ctx.particles.spawnFloatingText(fmt(m.t, def.carried ? this.carried(def.carried) : 0, f, s.plantedDay, ctx.nightNumber), s.x, s.y - m.y, m.c, m.s);
    };
    const plant = (): boolean => {
      if (ctx.pantry.RAU < 1) { say(def.msgs.need, s.fruits); return false; }
      ctx.pantry.RAU--;
      s.plantedDay = ctx.nightNumber;
      if (def.shape === 'fruit') { s.fruits = 0; s.total = 0; }
      if (def.plantSound === 'mine') ctx.sound.playMinePlace();
      else ctx.sound.playPickup();
      say(def.msgs.plant, s.fruits);
      return true;
    };
    switch (def.shape) {
      case 'fruit': {
        if (s.fruits > 0) {
          s.fruits--;
          if (def.thorn && Math.random() < def.thorn.p) {
            ctx.player.health = Math.max(1, ctx.player.health - def.thorn.dmg);
            say(def.msgs.thorn, s.fruits);
          }
          if (ctx.hunger < 60) {
            ctx.eat(def.eat!);
            // Audit 2.7: qua dac biet — nhan long bot so, kho qua rung hoi mau.
            if (def.special === 'CALM') ctx.calmFear(15);
            if (def.special === 'HEAL') ctx.player.health = Math.min(ctx.player.maxHealth, ctx.player.health + 15);
            ctx.sound.playEat();  // R-C#6: eat khong dung tieng tien nua
            say(def.msgs.eat, s.fruits);
          } else if (def.carryInstead) {
            if (this.carried(def.carryInstead.counter) >= def.carryInstead.max) {
              ctx.player.cash += def.sell!;
              ctx.sound.playPickup();
              say(def.msgs.sellFull, s.fruits);
            } else {
              this.addCarried(def.carryInstead.counter, 1);
              ctx.sound.playHarvest();  // R-C#6: take khong dung tieng tien nua
              say(def.msgs.take, s.fruits);
            }
          } else {
            ctx.player.cash += def.sell!;
            ctx.sound.playPickup();
            say(def.msgs.sell, s.fruits);
          }
          if (s.total >= def.cap! && s.fruits === 0) {
            s.plantedDay = -1;
            s.total = 0;
            say(def.msgs.wither, s.fruits);
          }
        } else if (s.plantedDay < 0) plant();
        else say(def.msgs.grow, s.fruits);
        return true;
      }
      case 'preFruit': {
        if (s.fruits > 0) {
          s.fruits--;
          if (ctx.hunger < 60) {
            ctx.eat(def.eat!);
            ctx.sound.playEat();  // R-C#6: eat khong dung tieng tien nua
            say(def.msgs.eat, s.fruits);
          } else {
            ctx.player.cash += def.sell!;
            ctx.sound.playPickup();
            say(def.msgs.sell, s.fruits);
          }
        } else say(def.msgs.empty, s.fruits);
        return true;
      }
      case 'pod': {
        const ready = s.plantedDay >= 0 && ctx.nightNumber > s.plantedDay + def.delay!;
        if (ready) {
          if (this.carried(def.carried!) >= def.carryMax!) say(def.msgs.full, s.fruits);
          else {
            s.plantedDay = -1;
            this.setCarried(def.carried!, Math.min(def.carryMax!, this.carried(def.carried!) + def.yield!));
            ctx.sound.playHarvest();  // R-C#6: take khong dung tieng tien nua
            say(def.msgs.take, s.fruits);
          }
        } else if (def.eat && this.carried(def.carried!) > 0 && ctx.hunger < 60) {
          this.addCarried(def.carried!, -1);
          ctx.eat(def.eat);
          ctx.sound.playEat();  // R-C#6: eat khong dung tieng tien nua
          say(def.msgs.eat, s.fruits);
        } else if (def.keep && this.carried(def.carried!) > 0) say(def.msgs.keep, s.fruits);
        else if (s.plantedDay < 0) plant();
        else say(def.msgs.grow, s.fruits);
        return true;
      }
      case 'leaf': {
        if (def.weave) {
          if (s.stock > 0) {
            if (this.carried(def.carried!) >= def.carryMax!) say(def.msgs.full, s.fruits);
            else {
              s.stock = 0;
              this.setCarried(def.carried!, Math.min(def.carryMax!, this.carried(def.carried!) + def.harvest!));
              ctx.sound.playHarvest();  // R-C#6: take khong dung tieng tien nua
              say(def.msgs.take, s.fruits);
            }
          } else if (this.carried(def.carried!) >= 2 && ctx.villageRes.TRE >= 1) {
            this.addCarried(def.carried!, -2);
            ctx.villageRes.TRE -= 1;
            ctx.player.cash += 30;
            ctx.sound.playPickup();
            say(def.msgs.weave, s.fruits);
          } else if (this.carried(def.carried!) >= 2) say(def.msgs.needTre, s.fruits);
          else say(def.msgs.empty, s.fruits);
          return true;
        }
        if (def.daily) {
          if (s.pickedDay === ctx.nightNumber) say(def.msgs.daily, s.fruits);
          else if (this.carried(def.carried!) >= def.carryMax!) say(def.msgs.full, s.fruits);
          else {
            s.pickedDay = ctx.nightNumber;
            this.addCarried(def.carried!, def.harvest!);
            ctx.sound.playHarvest();  // R-C#6: take khong dung tieng tien nua
            say(def.msgs.take, s.fruits);
          }
          return true;
        }
        const empty = def.pair ? (s.stock <= 0 || s.stock2 <= 0) : s.stock <= 0;
        if (empty) say(def.msgs.empty, s.fruits);
        else if (def.eatCane && ctx.hunger < 60) {
          s.stock--;
          ctx.eat(15);
          ctx.sound.playEat();  // R-C#6: eat khong dung tieng tien nua
          say(def.msgs.eat, s.fruits);
        } else if (this.carried(def.carried!) >= def.carryMax!) say(def.msgs.full, s.fruits);
        else {
          if (def.harvest === 2) s.stock = 0;
          else s.stock--;
          if (def.pair) s.stock2--;
          if (def.capTake) this.setCarried(def.carried!, Math.min(def.carryMax!, this.carried(def.carried!) + def.harvest!));
          else this.addCarried(def.carried!, def.harvest!);
          ctx.sound.playHarvest();  // R-C#6: take khong dung tieng tien nua
          say(def.msgs.take, s.fruits);
        }
        return true;
      }
      case 'mango': {
        const ready = s.plantedDay >= 0 && ctx.nightNumber > s.plantedDay + def.delay!;
        if (ready) {
          s.plantedDay = -1;
          ctx.eat(def.eat!);
          ctx.player.cash += def.sell!;
          ctx.sound.playHarvest();  // R-C#6: mango-take khong dung tieng tien nua
          say(def.msgs.take, s.fruits);
        } else if (s.plantedDay < 0) plant();
        else say(def.msgs.grow, s.fruits);
        return true;
      }
      case 'sweetPotato': {
        const ready = s.plantedDay >= 0 && ctx.nightNumber > s.plantedDay + def.delay!;
        if (ready) {
          s.plantedDay = -1;
          this.addCarried(def.carried!, 3);
          ctx.sound.playHarvest();  // R-C#6: take khong dung tieng tien nua
          say(def.msgs.take, s.fruits);
        } else if (this.carried(def.carried!) > 0 && ctx.hunger < 60) {
          this.addCarried(def.carried!, -1);
          ctx.eat(def.eat!);
          ctx.sound.playEat();  // R-C#6: eat khong dung tieng tien nua
          say(def.msgs.eat, s.fruits);
        } else if (this.carried(def.carried!) > 0) say(def.msgs.full, s.fruits);
        else if (s.plantedDay < 0) plant();
        else say(def.msgs.grow, s.fruits);
        return true;
      }
    }
  }

  /** Bình minh: cây ăn quả ra thêm 1 quả (+ Mực sủa báo), cây có sẵn ra quả, bụi lá ra 2 lá. */
  onDawnOne(id: CropId, ctx: { nightNumber: number; dog: { barked: string | null }; ui: { showEventBanner: (text: string, ms: number) => void } }): void {
    const def = this.defById.get(id);
    const s = this.states.get(id);
    if (!def || !s) return;
    if (def.shape === 'fruit') {
      if (s.plantedDay >= 0 && s.total < def.cap! && ctx.nightNumber > s.plantedDay + def.delay!) {
        s.fruits++;
        s.total++;
        if (def.bark && s.fruits === 1 && s.barkDay !== ctx.nightNumber) {
          s.barkDay = ctx.nightNumber;
          ctx.dog.barked = def.bark.dog;
          ctx.ui.showEventBanner(def.bark.banner, 5000);
        }
      }
    } else if (def.shape === 'preFruit') {
      s.fruits = Math.min(2, s.fruits + 1);
    } else if (def.shape === 'leaf') {
      // Tre nhú măng theo mưa (code riêng trong Game), chuối hái theo ngày (pickedDay) — bình minh không ra lá.
      if (id === 'bambooGrove' || id === 'bananaBush') return;
      s.stock = 2;
      if (def.pair) s.stock2 = 2;
    }
  }

  /** Spawn xoắn ốc quanh làng (giữ đúng thứ tự cũ: mảng `taken` tích lũy nên vị trí mọc giống hệt). */
  spawnOne(id: CropId, delta: DeltaWorld, taken: Array<{ x: number; y: number } | null>, blockers?: Array<{ x: number; y: number }>): void {
    const def = this.defById.get(id);
    if (!def || this.states.has(id)) return;
    const sp = def.spawn;
    for (let k = 0; k < sp.kMax && !this.states.has(id); k++) {
      const a = k * sp.step + sp.offset;
      const gx = delta.village.x + Math.cos(a) * (sp.rx0 + k * sp.rxk);
      const gy = delta.village.y + Math.sin(a) * (sp.ry0 + k * sp.ryk);
      if (delta.depthAt(gx, gy) > 0 || (sp.elev !== null && delta.elevationAt(gx, gy) < sp.elev) || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, sp.onPath)) continue;
      if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < sp.taken)) continue;
      if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
      if (sp.figs && blockers && blockers.some((o) => Math.hypot(o.x - gx, o.y - gy) < 200)) continue;
      this.states.set(id, newState(gx, gy));
    }
    taken.push(this.states.get(id) ?? null);
  }

  /** Vẽ một cây (kèm culling 80 world như cũ). */
  renderOne(id: CropId, ctx2d: CanvasRenderingContext2D, ctx: { camera: Camera; nightNumber: number }): void {
    const def = this.defById.get(id);
    const s = this.states.get(id);
    if (!def || !s) return;
    if (!ctx.camera.isVisible(s.x, s.y, 260)) return; // mapscale step 2: cay cao nhat 246
    ctx.camera.applyTransform(ctx2d);
    def.draw(ctx2d, s, ctx.nightNumber);
    ctx.camera.restoreTransform(ctx2d);
  }

  /** Bóng đổ theo nắng/mặt trăng (mức Vừa/Cao như cũ). */
  shadowOne(id: CropId, sp: ShadowPass, camera: Camera): void {
    const def = this.defById.get(id);
    const s = this.states.get(id);
    if (!def || !s || !def.shadow) return;
    if (def.shadow.planted && s.plantedDay < 0) return;
    if (!camera.isVisible(s.x, s.y, 260)) return; // mapscale step 2: bong cay cao
    if (def.shadow.kind === 'palm') sp.castPalm(s.x, s.y, def.shadow.w, def.shadow.h);
    else sp.castBlob(s.x, s.y, def.shadow.w, def.shadow.h);
  }

  /** Ve tat ca cay trong — audit 10.4: thay 69 dong renderOne viet tay o game.ts.
   * Them cay moi chi can 1 dong vao CROPS; thu tu ve doi sang thu tu CROPS
   * (cac cay cach nhau >= 150 world nen khong chong lap, gio tam cung nam trong
   * danh sach 'taken' tranh vi tri cay). */
  renderAll(ctx2d: CanvasRenderingContext2D, ctx: { camera: Camera; nightNumber: number }): void {
    for (const def of CROPS) this.renderOne(def.id, ctx2d, ctx);
  }

  /** Bong do tat ca cay trong — audit 10.4: thay 45 dong shadowOne viet tay o game.ts.
   * Cay khong co shadow (shadow: null) thi shadowOne tu tra som, ket qua nhu cu. */
  shadowAll(sp: ShadowPass, camera: Camera): void {
    for (const def of CROPS) this.shadowOne(def.id, sp, camera);
  }

  /** Một chấm bản đồ (thay cho dòng `if (this.X) dot(...)` cũ). */
  dotOne(id: CropId, dot: (x: number, y: number, color: string, size: number) => void, size: number): void {
    const def = this.defById.get(id);
    const s = this.states.get(id);
    if (!def || !s || !def.dot) return;
    dot(s.x, s.y, def.dot, size);
  }

  /** Nhãn prompt E khi đứng gần cây (60 world, ban ngày). */
  promptAt(id: CropId, ctx: CropCtx): { label: string; x: number; y: number } | null {
    const def = this.defById.get(id);
    const s = this.states.get(id);
    if (!def || !s || ctx.isNight) return null;
    if (Math.hypot(s.x - ctx.player.x, s.y - ctx.player.y) >= 60) return null;
    const label = def.prompt({
      fruits: s.fruits, plantedDay: s.plantedDay, stock: s.stock, stock2: s.stock2, pickedDay: s.pickedDay,
      n: def.carried ? this.carried(def.carried) : 0, night: ctx.nightNumber, hunger: ctx.hunger,
      rau: ctx.pantry.RAU, tre: ctx.villageRes.TRE,
    });
    const sc = ctx.camera.worldToScreen(s.x, s.y - 70);
    return { label, x: sc.x, y: sc.y };
  }

  /** Bảng nguyên liệu bếp đang có (mã -> số lượng), để ingredientHave() tra. */
  have(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const def of CROPS) if (def.code && def.carried) out[def.code] = this.carried(def.carried);
    return out;
  }

  /** Trừ nguyên liệu theo mã bếp (takeIngredients), true = mã thuộc cây trồng. */
  take(code: string, n: number): boolean {
    for (const def of CROPS) {
      if (def.code === code && def.carried) {
        this.addCarried(def.carried, -n);
        return true;
      }
    }
    return false;
  }
}

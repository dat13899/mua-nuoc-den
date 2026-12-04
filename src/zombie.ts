import { FOLK, renderFolkBoss, type FolkState } from './folk_bosses';
import { ZombieConfig, ZombieType, EliteAffix, BossVariant, AdaptKind } from './types';
import type { WeaponFrameId } from './types';
import { GameAssets } from './assets';
import { renderWadeOverlay } from './delta_render';
import { VerletChain } from './kinematics';
import { drawContactShadow, snapWorldPx } from './palette';
import { haloSprite } from './sprite_kit';

/** Roster 3 (31-36): 6 trum mini — sheet bossV3 128x128, khong affix,
 *  khong di qua pool VO_TAN_UNLOCK, spawn theo luat boss dem moc. */
export const MINI_BOSS_TYPES: ZombieType[] = [
  ZombieType.MUD_TYRANT, ZombieType.RIVER_WITCH, ZombieType.DROWNED_CROC,
  ZombieType.GIANT, ZombieType.WAILING_MAIDEN, ZombieType.BLACKWATER_KING,
];
export function isMiniBossType(type: ZombieType): boolean {
  return MINI_BOSS_TYPES.includes(type);
}

/** Y tuong 2 (mua): quai nuoc — troi mua lội nhanh hơn (xem Game, cho
 *  speedMultiplier). Quai lua (affix BLAZING) thi cham lai khi mua. */
export const RAIN_SWIFT_TYPES: ZombieType[] = [
  ZombieType.REGROWER, ZombieType.MISTLING, ZombieType.MUDDY,
  ZombieType.MUD_TYRANT, ZombieType.RIVER_WITCH, ZombieType.DROWNED_CROC,
  ZombieType.BLACKWATER_KING,
];
export function isRainSwiftType(type: ZombieType): boolean {
  return RAIN_SWIFT_TYPES.includes(type);
}

export const ZOMBIE_DEFINITIONS: Record<ZombieType, ZombieConfig> = {
  [ZombieType.WALKER]: {
    type: ZombieType.WALKER,
    name: 'Người Chìm',
    description: 'Dân làng chết đuối năm ấy. Đi thành bầy, bủa vây từ mọi phía.',
    maxHealth: 65,
    speed: 112,
    damage: 14,
    attackRate: 1.2,
    radius: 16,
    scoreValue: 20,
    cashValue: 10,
    bioValue: 1,
    color: '#4a6b53',
    headColor: '#2d4a34',
  },
  [ZombieType.RUNNER]: {
    type: ZombieType.RUNNER,
    name: 'Kẻ Lội Nhanh',
    description: 'Lội nước như chạy, lao tới dồn người vào góc.',
    maxHealth: 42,
    speed: 202,
    damage: 10,
    attackRate: 1.8,
    radius: 14,
    scoreValue: 30,
    cashValue: 15,
    bioValue: 1,
    color: '#993b3b',
    headColor: '#5c1d1d',
  },
  [ZombieType.TANK]: {
    type: ZombieType.TANK,
    name: 'Xác Phình',
    description: 'Trương phình, quấn lưới cá, da dày khó hạ. Húc sập rào rất nhanh.',
    maxHealth: 360,
    speed: 80,
    damage: 32,
    attackRate: 0.9,
    radius: 24,
    scoreValue: 85,
    cashValue: 40,
    bioValue: 3,
    color: '#334155',
    headColor: '#1e293b',
  },
  [ZombieType.EXPLODER]: {
    type: ZombieType.EXPLODER,
    name: 'Bọng Khí Đầm',
    description: 'Bụng căng khí đầm lầy. Bị hạ là nổ tung, văng độc ra cả vùng.',
    maxHealth: 82,
    speed: 134,
    damage: 20,
    attackRate: 1.0,
    radius: 18,
    scoreValue: 45,
    cashValue: 22,
    bioValue: 2,
    color: '#16a34a',
    headColor: '#14532d',
  },
  [ZombieType.SPITTER]: {
    type: ZombieType.SPITTER,
    name: 'Kẻ Phun Bùn',
    description: 'Bò bằng bốn chân, phun bùn độc từ xa, rớt xuống thành vũng.',
    maxHealth: 72,
    speed: 102,
    damage: 15,
    attackRate: 1.0,
    radius: 16,
    scoreValue: 55,
    cashValue: 25,
    bioValue: 2,
    color: '#65a30d',
    headColor: '#365314',
  },
  [ZombieType.STALKER]: {
    type: ZombieType.STALKER,
    name: 'Bóng Rừng Đước',
    description: 'Rễ đước mọc xuyên người. Lẩn trong bóng tối, lại gần mới thấy rõ.',
    maxHealth: 58,
    speed: 178,
    damage: 19,
    attackRate: 1.6,
    radius: 15,
    scoreValue: 65,
    cashValue: 30,
    bioValue: 2,
    color: '#312e81',
    headColor: '#1e1b4b',
  },
  [ZombieType.SUMMONER]: {
    type: ZombieType.SUMMONER,
    name: 'Bà Đồng Nước',
    description: 'Giơ nhang gọi sông, kéo thêm Kẻ Lội Nhanh lên không ngớt cho tới khi bà gục.',
    maxHealth: 155,
    speed: 82,
    damage: 16,
    attackRate: 1.0,
    radius: 20,
    scoreValue: 110,
    cashValue: 55,
    bioValue: 4,
    color: '#6b21a8',
    headColor: '#3b0764',
  },
  [ZombieType.SWIMMER]: {
    type: ZombieType.SWIMMER,
    name: 'Kẻ Bơi',
    description: 'Lặn hụp dưới nước như cá, lên bờ thì lết chậm. Dụ nó lên cạn rồi bắn.',
    maxHealth: 60,
    speed: 170,
    damage: 13,
    attackRate: 1.3,
    radius: 15,
    scoreValue: 35,
    cashValue: 16,
    bioValue: 1,
    color: '#2a6a72',
    headColor: '#163a40',
  },
  [ZombieType.GRABBER]: {
    type: ZombieType.GRABBER,
    name: 'Ma Da',
    description: 'Tay dài gấp đôi thân, quắp lấy người rồi lôi về phía nước. Bắn đứt tay lúc nó vươn ra.',
    maxHealth: 90,
    speed: 105,
    damage: 18,
    attackRate: 1.0,
    radius: 16,
    scoreValue: 60,
    cashValue: 28,
    bioValue: 2,
    color: '#7a8a6a',
    headColor: '#4a5a3a',
  },
  [ZombieType.DIVER]: {
    type: ZombieType.DIVER,
    name: 'Kẻ Lặn',
    description: 'Lặn mất dạng dưới nước, chỉ thấy bong bóng nổi lên — rồi trồi lên ngay cạnh người chơi.',
    maxHealth: 70,
    speed: 120,
    damage: 16,
    attackRate: 1.1,
    radius: 15,
    scoreValue: 50,
    cashValue: 24,
    bioValue: 2,
    color: '#1e3a5a',
    headColor: '#0f1e30',
  },
  [ZombieType.CLIMBER]: {
    type: ZombieType.CLIMBER,
    name: 'Kẻ Leo',
    description: 'Tay chân dài, trèo nhà sàn, tháp canh, tường rào. Bắn rụng nó lúc đang leo — lúc đó nó yếu gấp đôi.',
    maxHealth: 66,
    speed: 150,
    damage: 14,
    attackRate: 1.4,
    radius: 14,
    scoreValue: 55,
    cashValue: 26,
    bioValue: 2,
    color: '#4a5a3a',
    headColor: '#2e3626',
  },
  [ZombieType.BURROWER]: {
    type: ZombieType.BURROWER,
    name: 'Kẻ Chui',
    description: 'Chui dưới bùn, chỉ thấy ụ bùn động và vệt bùn — bắn nó lúc vừa trồi lên, đừng để nó vòng ra sau lưng.',
    maxHealth: 78,
    speed: 130,
    damage: 15,
    attackRate: 1.5,
    radius: 15,
    scoreValue: 55,
    cashValue: 26,
    bioValue: 2,
    color: '#4a3826',
    headColor: '#2e2418',
  },
  [ZombieType.WISP]: {
    type: ZombieType.WISP,
    name: 'Lân Tinh',
    description: 'Đốm lửa ma xanh lơ lửng trên mặt nước, xuyên qua rào mỏng. Nó mờ đi khi xa — lại gần đèn pin nó hiện hình và yếu đi, lúc đó bắn mới đau.',
    maxHealth: 45,
    speed: 155,
    damage: 12,
    attackRate: 1.6,
    radius: 12,
    scoreValue: 60,
    cashValue: 28,
    bioValue: 2,
    color: '#7ad8e8',
    headColor: '#bdeef7',
  },
  [ZombieType.CHARGER]: {
    type: ZombieType.CHARGER,
    name: 'Kẻ Húc',
    description: 'Vai u thịt bắp, lấy đà rống một tiếng rồi húc thẳng — húc đổ cả rào mỏng. Thấy nó rống, né sang bên là sống.',
    maxHealth: 200,
    speed: 130,
    damage: 26,
    attackRate: 1.8,
    radius: 20,
    scoreValue: 80,
    cashValue: 34,
    bioValue: 3,
    color: '#5a3a28',
    headColor: '#3a2418',
  },
  [ZombieType.THROWER]: {
    type: ZombieType.THROWER,
    name: 'Kẻ Ném',
    description: 'Đứng xa ném đá, xác cá, bùn theo đường vòng cung. Thấy nó giơ tay lên thì di chuyển là né được.',
    maxHealth: 68,
    speed: 100,
    damage: 14,
    attackRate: 1.6,
    radius: 15,
    scoreValue: 60,
    cashValue: 28,
    bioValue: 2,
    color: '#6a5a3a',
    headColor: '#4a3e26',
  },
  [ZombieType.LEECHER]: {
    type: ZombieType.LEECHER,
    name: 'Kẻ Hút',
    description: 'Bám chặt vào người chơi, hút 6 máu/giây và hồi lại cho nó; hút đủ 40 thì tự rớt (no). Đánh trúng lúc đang bám là nó văng ra ngay.',
    maxHealth: 75,
    speed: 110,
    damage: 16,
    attackRate: 1.2,
    radius: 15,
    scoreValue: 65,
    cashValue: 30,
    bioValue: 2,
    color: '#4a5c50',
    headColor: '#2a1418',
  },
  [ZombieType.SLAMMER]: {
    type: ZombieType.SLAMMER,
    name: 'Kẻ Quật',
    description: 'Tới gần thì giơ tay 0,5s rồi đập xuống, sóng xung kích lan tới 260. Thấy vòng đỏ thì chạy ra xa, lội lên ghe/xuồng, hoặc lướt qua sóng lúc nó tới.',
    maxHealth: 220,
    speed: 95,
    damage: 30,
    attackRate: 1.8,
    radius: 21,
    scoreValue: 95,
    cashValue: 40,
    bioValue: 3,
    color: '#334155',
    headColor: '#1e293b',
  },
  [ZombieType.BLINDER]: {
    type: ZombieType.BLINDER,
    name: 'Kẻ Mù',
    description: 'Phun bùn đen từ xa (130–420); dính bùn thì mờ mắt 2,5s, ngắm lệch. Né cục bùn lúc nó bay tới, hoặc giết nhanh trước khi nó phun.',
    maxHealth: 70,
    speed: 100,
    damage: 14,
    attackRate: 1.4,
    radius: 15,
    scoreValue: 60,
    cashValue: 28,
    bioValue: 2,
    color: '#9a7550',
    headColor: '#2a1418',
  },
  [ZombieType.SCREAMER]: {
    type: ZombieType.SCREAMER,
    name: 'Kẻ Gào',
    description: 'Hít hơi 0,6s rồi gào: choáng bạn 1 giây + bầy gần đó chạy nhanh hơn 35% trong 4 giây. Bắn trúng lúc nó đang hít hơi là ngắt được.',
    maxHealth: 85,
    speed: 115,
    damage: 12,
    attackRate: 1.2,
    radius: 16,
    scoreValue: 75,
    cashValue: 34,
    bioValue: 2,
    color: '#1e3a5a',
    headColor: '#0f1e30',
  },
  [ZombieType.MENDER]: {
    type: ZombieType.MENDER,
    name: 'Kẻ Hồi',
    description: 'Đứng sau hồi 8% máu/giây cho quái trong vòng 130 (vòng xanh lá). Thấy bầy khó chết thì tìm nó mà giết đầu — nó đứng xa, ít lao lên.',
    maxHealth: 95,
    speed: 90,
    damage: 10,
    attackRate: 1.4,
    radius: 16,
    scoreValue: 85,
    cashValue: 36,
    bioValue: 3,
    color: '#4a6b53',
    headColor: '#14532d',
  },
  [ZombieType.BLOATER]: {
    type: ZombieType.BLOATER,
    name: 'Kẻ Phình',
    description: 'Bụng căng nước, chậm chạp. Chết thì vỡ ra 2–3 Kẻ Lết con ngay tại chỗ — bắn từ xa, đừng để nó vỡ sát tường.',
    maxHealth: 170,
    speed: 70,
    damage: 18,
    attackRate: 0.9,
    radius: 20,
    scoreValue: 75,
    cashValue: 34,
    bioValue: 3,
    color: '#2a6a72',
    headColor: '#163a40',
  },
  [ZombieType.SHIELDER]: {
    type: ZombieType.SHIELDER,
    name: 'Kẻ Khiên',
    description: 'Khiên bùn 120 máu chặn đạn thường từ phía trước. Vòng sang hông, dùng lựu/đạn nổ, hoặc đạn xuyên (railgun) — khiên vỡ thì hết chặn.',
    maxHealth: 220,
    speed: 85,
    damage: 20,
    attackRate: 1.0,
    radius: 18,
    scoreValue: 80,
    cashValue: 36,
    bioValue: 3,
    color: '#6a5a3a',
    headColor: '#3a2418',
  },
  [ZombieType.DRUMMER]: {
    type: ZombieType.DRUMMER,
    name: 'Kẻ Trống',
    description: 'Gõ trống bụng, quái trong vòng 180 chạy nhanh hơn 35% (vòng cam). Nghe tiếng trống thì lần theo mà giết nó trước.',
    maxHealth: 95,
    speed: 105,
    damage: 14,
    attackRate: 1.0,
    radius: 16,
    scoreValue: 70,
    cashValue: 32,
    bioValue: 2,
    color: '#6a4a2a',
    headColor: '#3a2418',
  },
  [ZombieType.SHELLBACK]: {
    type: ZombieType.SHELLBACK,
    name: 'Kẻ Giáp',
    description: 'Mai cứng trước/sườn chỉ chịu 35% sát thương; khe hở sau lưng (đốm vàng sáng) chịu gấp đôi. Vòng ra sau mà bắn.',
    maxHealth: 280,
    speed: 88,
    damage: 24,
    attackRate: 1.0,
    radius: 19,
    scoreValue: 90,
    cashValue: 42,
    bioValue: 3,
    color: '#8190ab',
    headColor: '#334155',
  },
  [ZombieType.MIMIC]: {
    type: ZombieType.MIMIC,
    name: 'Kẻ Giả',
    description: 'Giả làm thùng gỗ đứng yên — tới gần (130) hoặc bị bắn trúng mới lộ hình. Để ý thùng có 2 khe mắt phát sáng.',
    maxHealth: 85,
    speed: 110,
    damage: 18,
    attackRate: 1.2,
    radius: 15,
    scoreValue: 75,
    cashValue: 34,
    bioValue: 2,
    color: '#6a4a2a',
    headColor: '#3a2418',
  },
  [ZombieType.REGROWER]: {
    type: ZombieType.REGROWER,
    name: 'Kẻ Tái',
    description: 'Bị thương thì mọc lại thịt rất nhanh: hồi 6% máu tối đa/giây trong 4 giây sau khi bị đánh (thịt mọc xanh lá). Đánh nhấp nhả là nó hồi đầy — dồn sát thương giết dứt điểm luôn. Trời mưa nó lội nhanh hơn.',
    maxHealth: 150,
    speed: 105,
    damage: 18,
    attackRate: 1.2,
    radius: 16,
    scoreValue: 80,
    cashValue: 36,
    bioValue: 3,
    color: '#4a6b53',
    headColor: '#14532d',
  },
  [ZombieType.MISTLING]: {
    type: ZombieType.MISTLING,
    name: 'Bóng Sương',
    description: 'Nửa trong suốt trong sương và đêm — đạn thường chỉ 50% trúng (nó né qua). Đèn pin/đèn lồng rọi vào, hoặc lúc nó tấn công, thì nó hiện rõ và mất né trong 3 giây. Rọi đèn rồi bắn. Trời mưa nó lướt nhanh hơn.',
    maxHealth: 70,
    speed: 150,
    damage: 14,
    attackRate: 1.4,
    radius: 14,
    scoreValue: 85,
    cashValue: 38,
    bioValue: 2,
    color: '#7ad8e8',
    headColor: '#bdeef7',
  },
  [ZombieType.MUDDY]: {
    type: ZombieType.MUDDY,
    name: 'Kẻ Bùn',
    description: 'Thân bùn nhão, đạn thường xuyên qua chỉ gây 50% sát thương. Sợ lửa — lửa làm bùn khô cứng rồi vỡ vụn, chịu gấp đôi sát thương lửa. Dùng súng phun lửa, đạn lửa hoặc lựu cháy. Trời mưa, bùn trơn, nó lội nhanh hơn.',
    maxHealth: 240,
    speed: 85,
    damage: 20,
    attackRate: 1.0,
    radius: 18,
    scoreValue: 85,
    cashValue: 38,
    bioValue: 3,
    color: '#6a5a3a',
    headColor: '#3a2418',
  },
  [ZombieType.TRAPPER]: {
    type: ZombieType.TRAPPER,
    name: 'Kẻ Bẫy',
    description: 'Cứ 7 giây lại đào một hố bùn ngụy trang tại chỗ (tối đa 3 hố); người hoặc dân bước vào bị kẹt 2 giây không di chuyển được. Hố hơi sậm màu hơn đất xung quanh — chó Mực đánh hơi sủa báo trước. Để ý mặt đất, cho chó đi trước.',
    maxHealth: 110,
    speed: 100,
    damage: 16,
    attackRate: 1.2,
    radius: 15,
    scoreValue: 85,
    cashValue: 38,
    bioValue: 2,
    color: '#6a4a2a',
    headColor: '#3a2a18',
  },
  [ZombieType.MUD_TYRANT]: {
    type: ZombieType.MUD_TYRANT,
    name: 'TRÙM BÙN',
    description: 'Trùm mini mỗi mốc 5 đêm. Tay bùn khổng lồ giơ lên 0,8 giây (vòng đỏ nở dưới chân) rồi quật xuống, sóng xung kích lan tới 340, 40 sát thương. Thấy vòng đỏ thì chạy ra xa hoặc lội lên ghe/xuồng. Trời mưa nó lội nhanh hơn.',
    maxHealth: 950,
    speed: 80,
    damage: 38,
    attackRate: 1.0,
    radius: 34,
    scoreValue: 600,
    cashValue: 260,
    bioValue: 20,
    color: '#6a4a2a',
    headColor: '#2e2418',
  },
  [ZombieType.RIVER_WITCH]: {
    type: ZombieType.RIVER_WITCH,
    name: 'BÀ ĐỒNG SÔNG',
    description: 'Trùm mini đêm 10, bay lơ lửng trên nước. Nó gọi sương mù dày (tầm nhìn đêm giảm gần một nửa) và gọi bầy nhỏ liên tục; mỗi con bầy nhỏ chết làm nó yếu đi 5% máu. Giết bầy nhỏ trước rồi mới đánh nó. Trời mưa nó trôi nhanh hơn.',
    maxHealth: 1100,
    speed: 95,
    damage: 30,
    attackRate: 1.0,
    radius: 30,
    scoreValue: 700,
    cashValue: 300,
    bioValue: 22,
    color: '#6b21a8',
    headColor: '#3b0764',
  },
  [ZombieType.DROWNED_CROC]: {
    type: ZombieType.DROWNED_CROC,
    name: 'CÁ SẤU CHÌM',
    description: 'Trùm mini đêm 15. Lao đớp từ dưới nước; da dày, sát thương thường chỉ còn 60%. Lúc nó há miệng đớp (giơ đầu 0,7 giây, bụng vàng sáng) thì hở bụng chịu gấp đôi — bắn vào bụng lúc đó. Trời mưa nó bơi nhanh hơn.',
    maxHealth: 1300,
    speed: 120,
    damage: 40,
    attackRate: 1.0,
    radius: 34,
    scoreValue: 800,
    cashValue: 340,
    bioValue: 24,
    color: '#2a6a72',
    headColor: '#163a40',
  },
  [ZombieType.GIANT]: {
    type: ZombieType.GIANT,
    name: 'KẺ KHỔNG LỒ',
    description: 'Trùm mini đêm 20, cao gấp đôi người thường. Bước chậm nhưng mỗi bước rung màn hình, phá tường rào bằng tay không (gấp 3 sát thương công trình). Kìm chân bằng bẫy rồi tập trung lửa — đừng để nó tới sát tường.',
    maxHealth: 1800,
    speed: 55,
    damage: 45,
    attackRate: 0.8,
    radius: 40,
    scoreValue: 900,
    cashValue: 380,
    bioValue: 26,
    color: '#5a3a28',
    headColor: '#3a2418',
  },
  [ZombieType.WAILING_MAIDEN]: {
    type: ZombieType.WAILING_MAIDEN,
    name: 'MA NỮ SÔNG',
    description: 'Trùm mini đêm 25. Tiếng khóc làm SỢ tăng nhanh (+14/giây trong vòng 500) và gọi Bóng Sương tới hỗ trợ. Lúc khóc thì nó đứng yên 2,5 giây — đó là lúc áp sát an toàn nhất, đánh xong lùi ra trước khi nó khóc tiếp.',
    maxHealth: 1400,
    speed: 100,
    damage: 32,
    attackRate: 1.0,
    radius: 30,
    scoreValue: 850,
    cashValue: 360,
    bioValue: 24,
    color: '#8190ab',
    headColor: '#334155',
  },
  [ZombieType.BLACKWATER_KING]: {
    type: ZombieType.BLACKWATER_KING,
    name: 'VUA NƯỚC ĐEN',
    description: 'Trùm cuối vô tận, mỗi 10 đêm xuất hiện 1 lần (thêm, không thay boss đêm đó), mỗi lần mạnh hơn (+50% máu, +15% sát thương theo số lần đã giết). Đổi chiêu theo chu kỳ 8 giây: dâng nước (mực nước lên, bạn chậm lại) → gọi đủ loại bầy → hút đèn (đèn pin/đèn lồng tắt 6 giây). Giết rớt nhiều Hồn. Trời mưa nó lội nhanh hơn.',
    maxHealth: 2600,
    speed: 85,
    damage: 48,
    attackRate: 1.0,
    radius: 38,
    scoreValue: 1500,
    cashValue: 600,
    bioValue: 60,
    color: '#1e293b',
    headColor: '#0f1e30',
  },
  [ZombieType.BOSS]: {
    type: ZombieType.BOSS,
    name: 'THỦY QUÁI',
    description: 'Chúa đáy sông. Thủy Quái gầm rồi húc thẳng một đường; Mẹ Nước Đen trút mưa bùn độc.',
    maxHealth: 1850,
    speed: 92,
    damage: 42,
    attackRate: 1.0,
    radius: 34,
    scoreValue: 550,
    cashValue: 240,
    bioValue: 18,
    color: '#7f1d1d',
    headColor: '#450a0a',
  },
};

export interface ZombieActionResult {
  spitTargets?: { x: number; y: number }[];
  summonCount?: number;
  /** V3: Ma Da keo nguoi choi ve phia no — toc do keo (world/s), Game ap dung. */
  grabPull?: number;
  /** V3: Kẻ Ném — diem roi cua da/xac ca nem (Game tao projectile rieng, khong de lai vung axit). */
  throwTargets?: { x: number; y: number }[];
  /** V3: Kẻ Húc bat dau rống bao truoc (Game phat am rống, gioi han tan suat). */
  roar?: boolean;
  /** A#5: Kẻ Chui trồi lên tại chỗ, để lại hố bùn làm chậm (Game tạo hố bùn). */
  mudPit?: { x: number; y: number };
  /** R-A#3: Kẻ Lặn/Chui lặn xuống hoặc trồi lên gần người chơi (<400 world)
   * — Game phát cue âm thanh playSplashBig (tối đa 1 tiếng/1,5s cho cả bầy). */
  diveCue?: boolean;
  /** Mech 17-26 (dot 2): Kẻ Hút — HP hút được trong tick này (Game trừ vào
   * người chơi + hồi cho chính nó). */
  leechDrain?: number;
  /** Mech 17-26: Kẻ Hút đã hút no (đủ 40 HP) thì tự rớt ra — Game hiện text. */
  leechSated?: boolean;
  /** Mech 17-26: Kẻ Quật vừa đập xuống — Game tạo sóng xung kích tại điểm này. */
  slamWave?: { x: number; y: number };
  /** Mech 17-26: Kẻ Mù vừa phun bùn — Game tạo cục bùn bay tới điểm này. */
  blinderTargets?: { x: number; y: number }[];
  /** Mech 17-26: Kẻ Gào vừa gào xong — Game choáng người chơi + tăng tốc bầy gần đó. */
  scream?: { x: number; y: number };
  /** Mech 27-36: Kẻ Tái vừa hồi 1 tick thịt mọc (6% máu tối đa) — Game hiện text. */
  regrowHeal?: number;
  /** Mech 27-36: Kẻ Bẫy vừa đào 1 hố bùn ngụy trang tại chỗ — Game tạo hố bẫy. */
  trapperPit?: { x: number; y: number };
  /** Mech 27-36: Trùm Bùn vừa quật xuống — Game tạo sóng xung kích lớn (340). */
  miniSlamWave?: { x: number; y: number };
  /** Mech 27-36: Kẻ Khổng Lồ vừa bước 1 bước — Game rung màn hình. */
  giantStep?: boolean;
  /** Mech 27-36: Ma Nữ Sông đang khóc trong khung này — Game tăng SỢ. */
  maidenWail?: boolean;
  /** Mech 27-36: Ma Nữ Sông vừa bắt đầu khóc — Game hiện text + âm (1 lần/khóc). */
  maidenWailStart?: boolean;
  /** Mech 27-36: Vua Nước Đen đang ở pha dâng nước trong khung này —
   *  Game giữ mực nước cao thêm (+0,12 floodBoost) tới khi pha hết. */
  kingFlood?: boolean;
  /** Mech 27-36: Vua Nước Đen vừa vào pha hút đèn — Game tắt đèn 6 giây. */
  kingLightsOut?: boolean;
  /** Mech 27-36: trùm mini vừa gọi bầy nhỏ — Game sinh từng con, gan
   *  summonedBy = con goi (Ba Dong Song / Ma Nu Song / Vua Nuoc Den). */
  summonMinions?: { type: ZombieType; count: number }[];
}

/** Audit5 B#10: mau mat dem theo loai — ban dem nhan loai quai bang mau mat, khong chi thay bong den */
export const NIGHT_EYE_COLOR: Record<ZombieType, string> = {
  [ZombieType.WALKER]: '#eaffb0',
  [ZombieType.RUNNER]: '#ffd27a',
  [ZombieType.SWIMMER]: '#6ac8e0',
  [ZombieType.GRABBER]: '#ff9a6a',
  [ZombieType.DIVER]: '#4ad8c8',
  [ZombieType.CLIMBER]: '#c8e060',
  [ZombieType.CHARGER]: '#ff5a3c',
  [ZombieType.TANK]: '#ff8a3a',
  [ZombieType.EXPLODER]: '#ffb84d',
  [ZombieType.SPITTER]: '#a8e040',
  [ZombieType.STALKER]: '#c86ae0',
  [ZombieType.SUMMONER]: '#a870f0',
  [ZombieType.THROWER]: '#e8c860',
  [ZombieType.LEECHER]: '#ff5a3c', // dung lai mau mat do cua CHARGER/BOSS — khong them mau moi (ky luat palette)
  [ZombieType.SLAMMER]: '#ffb84d',
  [ZombieType.BLINDER]: '#8a6a3a',
  [ZombieType.SCREAMER]: '#f2ffb0',
  [ZombieType.MENDER]: '#a8e040', // dung lai mau mat xanh la cua SPITTER — khong them mau moi (ky luat palette)
  [ZombieType.BURROWER]: '#d8a860',
  [ZombieType.WISP]: '#7ad8e8',
  [ZombieType.BLOATER]: '#6ac8e0',
  [ZombieType.SHIELDER]: '#d8a860',
  [ZombieType.DRUMMER]: '#ffd27a',
  [ZombieType.SHELLBACK]: '#8190ab',
  [ZombieType.MIMIC]: '#eaffb0',
  [ZombieType.REGROWER]: '#a8e040',
  [ZombieType.MISTLING]: '#bdeef7',
  [ZombieType.MUDDY]: '#d8a860',
  [ZombieType.TRAPPER]: '#ffd27a',
  [ZombieType.MUD_TYRANT]: '#ff8a3a',
  [ZombieType.RIVER_WITCH]: '#a870f0',
  [ZombieType.DROWNED_CROC]: '#6ac8e0',
  [ZombieType.GIANT]: '#ff5a3c',
  [ZombieType.WAILING_MAIDEN]: '#eaffb0',
  [ZombieType.BLACKWATER_KING]: '#ff5a3c',
  [ZombieType.BOSS]: '#ff5a3c',
};

/** Vi tri mat dem + dinh dau do tu sprite v2 (zombie-v2-scripts/eyes-v2.json, grid idle0).
    eyes: tam 2 mat, toa do frame 64x64 (goc tren-trai); top: ymin bbox (dinh dau).
    Boss co trong bang cho du Record, nhung renderNightGlow bo qua BOSS. */
const ZOMBIE_NIGHT_EYES: Record<ZombieType, { eyes: [number, number][]; top: number }> = {
  [ZombieType.WALKER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.RUNNER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.TANK]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.EXPLODER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.SPITTER]: { eyes: [[35, 24], [42, 24]], top: 13 },
  [ZombieType.STALKER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.SUMMONER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.SWIMMER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.GRABBER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.DIVER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.CLIMBER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.BURROWER]: { eyes: [[32, 25], [39, 25]], top: 14 },
  [ZombieType.WISP]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.CHARGER]: { eyes: [[34, 20], [41, 20]], top: 9 },
  [ZombieType.THROWER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.LEECHER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.SLAMMER]: { eyes: [[32, 19], [39, 19]], top: 8 },
  // BLINDER: khong co mat — ban ngay bi bit vai, ban dem TAT mat phat sang
  // (renderNightGlows bo qua loai co eyes rong).
  [ZombieType.BLINDER]: { eyes: [], top: 7 },
  [ZombieType.SCREAMER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.MENDER]: { eyes: [[32, 18], [39, 18]], top: 7 },
  [ZombieType.BLOATER]: { eyes: [[28, 17], [36, 18]], top: 7 },
  [ZombieType.SHIELDER]: { eyes: [[28, 17], [36, 18]], top: 7 },
  [ZombieType.DRUMMER]: { eyes: [[28, 17], [36, 18]], top: 7 },
  [ZombieType.SHELLBACK]: { eyes: [[28, 17], [36, 18]], top: 4 },
  [ZombieType.MIMIC]: { eyes: [[28, 31], [36, 31]], top: 24 },
  // Roster 3 (27-30): so do mat dem do tu sprite v2 (grid idle0, frame 64x64).
  // TRAPPER top 9 (luoi xeng len toi y3, head_top 9 de lua blazing khong bi cat).
  [ZombieType.REGROWER]: { eyes: [[27, 17], [36, 18]], top: 7 },
  [ZombieType.MISTLING]: { eyes: [[26, 17], [35, 18]], top: 7 },
  [ZombieType.MUDDY]: { eyes: [[27, 17], [36, 18]], top: 7 },
  [ZombieType.TRAPPER]: { eyes: [[27, 19], [36, 20]], top: 9 },
  // Roster 3 (31-36): mat trum mini lay tu points.eyes (huong S) trong JSON
  // tung sheet (frame 128x128); top = hitbox.y trong JSON.
  // WAILING_MAIDEN chi co 1 mat S (renderNightGlow chap nhan >=1 mat).
  [ZombieType.MUD_TYRANT]: { eyes: [[57, 32], [71, 32]], top: 20 },
  [ZombieType.RIVER_WITCH]: { eyes: [[59, 32], [69, 32]], top: 9 },
  [ZombieType.DROWNED_CROC]: { eyes: [[51, 20], [77, 20]], top: 12 },
  [ZombieType.GIANT]: { eyes: [[52, 22], [75, 22]], top: 8 },
  [ZombieType.WAILING_MAIDEN]: { eyes: [[68, 25]], top: 6 },
  [ZombieType.BLACKWATER_KING]: { eyes: [[56, 24], [72, 24]], top: 2 },
  [ZombieType.BOSS]: { eyes: [[22, 12], [40, 12]], top: 2 },
};


export class Zombie {
  id: number;
  x: number;
  y: number;
  type: ZombieType;
  config: ZombieConfig;
  affix: EliteAffix = 'NONE';
  bossVariant: BossVariant = 'TYRANT';

  health: number;
  maxHealth: number;
  radius: number;
  baseSpeed: number;
  currentSpeed: number;
  speedMultiplier: number = 1.0;
  /** Seconds left caught in a spike pit or fishing net (heavy slow) */
  trapSlow: number = 0;
  /** Seconds it stays soaked after leaving the water */
  wetTimer: number = 0;
  /** Seconds it stays slick with oil after wading through a slick; a burning oily one drips fire */
  oilTimer: number = 0;

  angle: number = 0;
  isDead: boolean = false;
  isBurning: boolean = false;
  freezeTimer: number = 0;
  stunTimer: number = 0;

  /** Huong C phase 2: dot tu nhanh sung (lua/doc) — cung element lay dps
   *  manh nhat, khong cong don. Game tru dot moi khung (updateZombies). */
  dotDps: number = 0;
  dotTimer: number = 0;
  dotElement: 'fire' | 'poison' | null = null;
  dotSpread: boolean = false;
  dotTickT: number = 0;
  dotTextT: number = 0;
  /** Lam cham nhe (doc No B5, vung dau): toc x slowMult trong slowTimer. */
  slowTimer: number = 0;
  slowMult: number = 1;
  /** Khung sung cua nguoi choi gay sat thuong gan nhat — de tinh kill XP
   *  khung khi quai chet (ke ca chet do dot/no sau do, trong 5s). */
  lastGunFrameId: WeaponFrameId | null = null;
  lastGunHitAtMs: number = 0;
  /** Da cong kill XP khung cho cai chet nay chua (phong goi 2 lan). */
  gunKillCredited: boolean = false;

  knockbackX: number = 0;
  knockbackY: number = 0;

  attackCooldown: number = 0;
  walkCycle: number = Math.random() * 10;
  animClock: number = Math.random() * 10;
  /** Tuoi (giay) ke tu luc spawn — dung de hoan chuyen hoa boss TYRANT 5s (user chot 2026-12-03). */
  age: number = 0;
  attackAnimTimer: number = 0;
  /** Redraw-chars: thoi gian con lai cua hoat anh chet (hang die, 0,6s). */
  deathTimer: number = 0;
  /** Redraw-chars: thoi gian con lai cua don rieng (hang special). */
  specialTimer: number = 0;
  hurtFlashTimer: number = 0;
  burnFlashTimer: number = 0;
  staggerTimer: number = 0;
  isSlippingOnIce: boolean = false;
  /** Audit 6.7: cache he so moi truong — tinh lai moi 0.25s (xem updateZombies). */
  envStamp: number = -1;
  envMult: number = 1;
  envWade: number = 0;
  envSlippery: boolean = false;
  envChemSurface: number = 0;
  envChemFire: boolean = false;
  envChemShock: boolean = false;
  tendrilChain: VerletChain | null = null;

  spitCooldown: number = 2.2;
  summonCooldown: number = 5.5;

  /** V3: che do hanh vi rieng (Ma Da: 0 tim, 1 vươn tay, 2 keo). */
  v3Mode: number = 0;
  /** V3: dem nguoc che do hanh vi hien tai. */
  v3Timer: number = 0;
  /** V3: hoi chieu giua 2 lan dung chiêu rieng. */
  v3Cooldown: number = 0;
  /** V3: Kẻ Leo dang treo tren tuong/nha (x2 sat thuong khi leo). */
  climbing: boolean = false;
  /** V3: Kẻ Lặn / Kẻ Chui dang an duoi nuoc/bun (dan khong trung). */
  submerged: boolean = false;
  /** V3: Kẻ Húc: 0 binh thuong, 1 rống bao truoc, 2 dang húc. */
  chargeState: 0 | 1 | 2 = 0;
  /** V3: Ma Da dang keo nguoi choi. */
  grabbing: boolean = false;
  /** Mech 17-26: Kẻ Hút — tổng HP đã hút trong lần bám này (đủ 40 thì tự rớt, no). */
  leechDrained: number = 0;
  /** Mech 17-26: Kẻ Hút — tích lũy để hút theo tick 1s (6 HP/tick). */
  leechTickT: number = 0;
  /** Mech 17-26: Kẻ Giả — còn đang giả làm thùng gỗ (true) hay đã lộ hình (false). */
  disguised: boolean = false;
  /** Mech 17-26: Kẻ Giả vừa lộ hình — Game phát cue (âm + text), rồi reset. */
  mimicRevealFx: boolean = false;
  /** Mech 17-26: Kẻ Khiên — HP khiên còn lại (0 = đã vỡ, không chặn nữa). */
  shieldHp: number = 0;
  /** Mech 17-26: Kẻ Khiên — HP khiên tối đa (để vẽ khiên nứt khi yếu). */
  shieldMax: number = 0;
  /** Mech 17-26: Kẻ Khiên vừa vỡ khiên — Game phát cue, rồi reset. */
  shieldBreakFx: boolean = false;
  /** Mech 17-26: Kẻ Khiên vừa chặn 1 phát đạn — Game vẽ tia lửa, rồi reset. */
  shieldBlockFx: boolean = false;
  /** Mech 17-26: Kẻ Khiên — hồi chiêu hiện text "KHÔNG XUYÊN" (chống spam). */
  shieldBlockTextT: number = 0;
  /** Mech 17-26: Kẻ Giáp — đã hiện text "ĐIỂM YẾU!" lần nào chưa (chỉ 1 lần/con). */
  weakPointShown: boolean = false;
  /** Mech 17-26: Kẻ Giáp vừa bị đánh trúng sau lưng — Game hiện text, rồi reset. */
  weakHitFx: boolean = false;
  /** Mech 17-26: Kẻ Gào — thời gian còn lại được tăng tốc (bầy gào xong). */
  rageTimer: number = 0;
  /** Mech 17-26: Kẻ Phình — đã vỡ ra Kẻ Lết con chưa (onZombieKilled có
   * thể bị gọi lặp từ nhiều nguồn sát thương, chỉ vỡ 1 lần). */
  splitDone: boolean = false;
  /** Mech 27-36: Kẻ Tái — thời gian còn lại của đợt hồi thịt (4s sau khi
   * bị đánh, 6% máu tối đa/giây); 0 = không hồi. */
  regrowTimer: number = 0;
  /** Mech 27-36: Kẻ Tái — tích lũy để hồi theo tick 1s. */
  regrowTickT: number = 0;
  /** Mech 27-36: Bóng Sương — thời gian còn hiện rõ (đèn pin rọi / lúc
   * tấn công); >0 thì đạn trúng bình thường, hết thì né 50%. */
  mistRevealedT: number = 0;
  /** Mech 27-36: Vua Nước Đen — hệ số sát thương theo số lần đã giết
   *  (1 + 0,15 × kingKills, spawner set lúc sinh; các loại khác = 1). */
  kingPower: number = 1;
  /** Mech 27-36: Vua Nước Đen — thời gian còn lại của pose đổi pha
   *  (hang phase 6 khung); >0 thì zombieFrameIndex() vẽ hang phase. */
  kingPhaseT: number = 0;
  /** Mech 27-36: tổng thời gian windup hiện tại (để zombieFrameIndex()
   *  tính tiến độ pose roar/attack2 cho trùm mini). */
  v3TimerMax: number = 0;
  /** Mech 27-36: Kẻ Khổng Lồ — đếm ngược tới bước chân tiếp theo (0,9s). */
  giantStepT: number = 0;
  /** Mech 27-36: con nào đã gọi con này ra (Ba Dong Song / Ma Nu Song /
   *  Vua Nuoc Den) — chết thì con gọi yếu đi (xem onZombieKilled). */
  summonedBy: Zombie | null = null;

  bossState: 'CHASE' | 'TELEGRAPH' | 'CHARGE' | 'WINDUP' = 'CHASE';
  /** A#4: 5 diem ban cua volley OVERLORD — chot luc vao WINDUP de ve tia bao truoc. */
  bossVolleyTargets: { x: number; y: number }[] = [];
  /** A#12: Kẻ Ném giơ tay 0,3s truoc khi nem (pose rieng, thay duoc tu xa). */
  throwWindupT: number = 0;
  /** A#1: do dai lane huc that (toc huc x 1,2s) — tinh luc rong, ve thay vi 300 co dinh. */
  chargeLaneLen: number = 0;
  /** A folk-tale boss (or one of the fox's false copies): Game runs its trick, it draws itself */
  folk: FolkState | null = null;
  decoy = false;
  /** Bà Đồng: mends the drowned around her */
  healer = false;
  /** Kẻ đánh trống: its war drum hurries the drowned around it */
  drummer = false;
  decoyT = 0;
  /** Bullets pass it (in the air, under water) */
  untargetable = false;
  /** Damage taken multiplier, set each frame for a folk boss's weakness */
  dmgTakenMult = 1;
  bossStateTimer: number = 3.2;
  bossChargeDir: { x: number; y: number } = { x: 1, y: 0 };
  /** V3: Kẻ Húc — hướng húc đã ngắm lúc rống xong. */
  chargeDir: { x: number; y: number } = { x: 1, y: 0 };

  trail: { x: number; y: number }[] = [];

  constructor(
    id: number,
    x: number,
    y: number,
    type: ZombieType,
    healthScale: number = 1.0,
    affix: EliteAffix = 'NONE',
    bossVariant: BossVariant = 'TYRANT'
  ) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.type = type;
    this.affix = affix;
    this.bossVariant = bossVariant;
    this.config = ZOMBIE_DEFINITIONS[type];

    const eliteHpMult = affix !== 'NONE' ? 1.75 : 1.0;
    const armorMult = affix === 'ARMORED' ? 1.35 : 1.0;
    this.maxHealth = Math.round(this.config.maxHealth * healthScale * eliteHpMult * armorMult);
    this.health = this.maxHealth;
    this.radius = affix !== 'NONE' ? Math.round(this.config.radius * 1.15) : this.config.radius;
    // A6-C#1: SHOCK khong nhan toc cho RUNNER — 202 x 1,2 x nightSpeedMult(2)
    // = 254,5 > 250 (toc chay nguoi choi), lach qua bao dam kite cua R-A#1
    // (chi khoa toc base). Cac loai khac giu x1,2: CLIMBER SHOCK dem 8 chi
    // 220 < 250; DIVER duoi nuoc / CHARGER trong cu huc la chu y + co
    // telegraph. SHOCK RUNNER van giu HP tinh anh x1,75, radius x1,15 va
    // aura cyan — van la tinh anh nguy hiem, chi khong nhanh hon nguoi choi.
    // (Trong code hien tai SHOCK khong co hieu ung "giat dien" nao khac
    // ngoai toc + aura, nen khong co gi khac de giu lai cho RUNNER.)
    this.baseSpeed = affix === 'SHOCK' && type !== ZombieType.RUNNER ? this.config.speed * 1.2 : this.config.speed;
    this.currentSpeed = this.baseSpeed;
    // Mech 17-26: Kẻ Hồi (MENDER) luôn có vòng hồi máu, Kẻ Trống (DRUMMER)
    // luôn có vòng tăng tốc — dùng chung cờ healer/drummer đã có sẵn (aura ở
    // game.ts, vòng vẽ ở game.ts + render()). Không cộng thêm HP như cờ
    // ngẫu nhiên lúc spawn (game.ts:9186 chỉ cộng HP cho cờ ngẫu nhiên).
    if (type === ZombieType.MENDER) this.healer = true;
    if (type === ZombieType.DRUMMER) this.drummer = true;
    // Mech 17-26: Kẻ Giả (MIMIC) sinh ra đã giả làm thùng gỗ.
    if (type === ZombieType.MIMIC) this.disguised = true;
    // Mech 17-26: Kẻ Khiên (SHIELDER) sinh ra đã có khiên bùn 120 HP.
    if (type === ZombieType.SHIELDER) {
      this.shieldMax = 120;
      this.shieldHp = 120;
    }
    // Mech 27-36: Vua Nước Đen sinh ra đã ở pha dâng nước, đủ 8s mới đổi
    // pha (không thì update() đầu tiên đổi pha ngay vì v3Timer = 0).
    if (type === ZombieType.BLACKWATER_KING) this.v3Timer = 8;
    if (type === ZombieType.SUMMONER || (type === ZombieType.BOSS && bossVariant === 'OVERLORD')) {
      this.tendrilChain = new VerletChain(5, 8.5, 0.85);
      this.tendrilChain.reset(x, y, Math.PI);
    }
  }

  canExecute(threshold: number = 0.3): boolean {
    if (this.isDead || this.type === ZombieType.BOSS) return false;
    return this.health / this.maxHealth <= threshold || this.freezeTimer > 0 || this.stunTimer > 0 || this.staggerTimer > 0;
  }

  getDisplayName(): string {
    if (this.folk) return FOLK[this.folk.id].name;
    // Mech 17-26: Kẻ Hồi / Kẻ Trống (loại thật) hiện tên loại, không hiện tên
    // cờ ngẫu nhiên — cờ healer/drummer của 2 loại này luôn bật từ constructor.
    if (this.type === ZombieType.MENDER || this.type === ZombieType.DRUMMER) return this.config.name;
    if (this.healer) return 'BÀ ĐỒNG CHỮA THƯƠNG';
    if (this.drummer) return 'KẺ ĐÁNH TRỐNG';
    if (this.type === ZombieType.BOSS) {
      return this.bossVariant === 'OVERLORD' ? 'MẸ NƯỚC ĐEN' : 'THỦY QUÁI';
    }
    return this.config.name;
  }

  applyFreeze(duration: number) {
    this.freezeTimer = Math.max(this.freezeTimer, duration);
  }

  applyStun(duration: number) {
    this.stunTimer = Math.max(this.stunTimer, duration);
  }

  /** Huong C phase 2: gan dot — cung element chi giu dps manh nhat (khong
   *  cong don); dot manh hon thay the, dot yeu hon chi noi thoi gian. */
  applyDot(dps: number, durationSec: number, element: 'fire' | 'poison', spread: boolean = false) {
    if (this.dotElement === element && dps < this.dotDps) {
      this.dotTimer = Math.max(this.dotTimer, durationSec);
      return;
    }
    this.dotDps = dps;
    this.dotTimer = Math.max(this.dotTimer, durationSec);
    this.dotElement = element;
    this.dotSpread = this.dotSpread || spread;
    this.dotTickT = Math.min(this.dotTickT, 0.25);
  }

  /** Lam cham: toc nhan mult trong durationSec (vd 0,7 = cham 30%). */
  applySlow(mult: number, durationSec: number) {
    if (durationSec > this.slowTimer) {
      this.slowTimer = durationSec;
      this.slowMult = Math.min(this.slowMult, mult);
    }
  }

  update(
    dt: number,
    flowDir: { x: number; y: number },
    neighbors: Zombie[],
    playerPos: { x: number; y: number },
    distToPlayer: number,
    hasLOS: boolean,
    opts?: { wallAhead?: boolean; inLight?: boolean }
  ): ZombieActionResult {
    const result: ZombieActionResult = {};
    if (this.isDead) return result;
    if (this.specialTimer > 0) this.specialTimer = Math.max(0, this.specialTimer - dt);
    if (this.shieldBlockTextT > 0) this.shieldBlockTextT = Math.max(0, this.shieldBlockTextT - dt);

    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.attackAnimTimer > 0) this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    if (this.hurtFlashTimer > 0) this.hurtFlashTimer -= dt;
    if (this.staggerTimer > 0) this.staggerTimer = Math.max(0, this.staggerTimer - dt);
    if (this.freezeTimer > 0) this.freezeTimer = Math.max(0, this.freezeTimer - dt);
    if (this.tendrilChain) {
      this.tendrilChain.update(this.x, this.y - 20, this.animClock);
    }
    this.animClock += dt * (this.freezeTimer > 0 ? 0.55 : 1.0);
    this.age += dt;
    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      return result;
    }

    if (this.burnFlashTimer > 0) {
      this.burnFlashTimer -= dt;
    } else {
      this.isBurning = false;
    }

    if (this.type === ZombieType.RUNNER || this.type === ZombieType.STALKER || (this.type === ZombieType.BOSS && this.bossState === 'CHARGE') || (this.type === ZombieType.BURROWER && this.submerged)) {
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 6) this.trail.shift();
    } else if (this.trail.length > 0) {
      this.trail.shift();
    }

    const freezeFactor = this.freezeTimer > 0 ? 0.35 : 1.0;

    // V3: Lân Tinh — gần ánh sáng thì hiện hình + yếu đi (nhận x1.5 sát thương).
    // A#14: check THAT vung sang (den long/den lon/lua trai/anh sang nguoi choi),
    // khong chi khoang cach tran — Game truyen opts.inLight.
    if (this.type === ZombieType.WISP) {
      this.dmgTakenMult = opts?.inLight ? 1.5 : 1;
    }

    // BOSS STATE MACHINE
    if (this.type === ZombieType.BOSS) {
      this.bossStateTimer -= dt * freezeFactor;
      if (this.bossVariant === 'TYRANT') {
        if (this.bossState === 'TELEGRAPH') {
          if (this.bossStateTimer > 0.25) {
            this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
            this.bossChargeDir = { x: Math.cos(this.angle), y: Math.sin(this.angle) };
          }
          if (this.bossStateTimer <= 0) {
            this.bossState = 'CHARGE';
            this.bossStateTimer = 0.55;
          }
          this.speedMultiplier = 1.0;
          return result;
        } else if (this.bossState === 'CHARGE') {
          const chargeSpeed = 560 * freezeFactor;
          this.x += this.bossChargeDir.x * chargeSpeed * dt;
          this.y += this.bossChargeDir.y * chargeSpeed * dt;
          if (this.bossStateTimer <= 0) {
            this.bossState = 'CHASE';
            this.bossStateTimer = 4.2;
          }
          this.speedMultiplier = 1.0;
          return result;
        } else if (this.bossStateTimer <= 0 && distToPlayer > 140 && distToPlayer < 460 && hasLOS) {
          this.bossState = 'TELEGRAPH';
          this.bossStateTimer = 0.85;
          this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
          this.bossChargeDir = { x: Math.cos(this.angle), y: Math.sin(this.angle) };
          this.speedMultiplier = 1.0;
          return result;
        }
      } else {
        // OVERLORD: 5-way acid volley + summon runners — A#4: KHONG ban ngay.
        // Vao WINDUP 0,8s truoc (troi len + gam + 5 vet sang hoi tu ve 5 huong
        // ban, ve o render), het windup moi ban + trieu hoi.
        if (this.bossState === 'WINDUP') {
          this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
          if (this.bossStateTimer <= 0) {
            this.bossState = 'CHASE';
            this.bossStateTimer = 4.6;
            result.spitTargets = this.bossVolleyTargets;
            result.summonCount = 2;
          }
          this.speedMultiplier = 1.0;
          return result;
        }
        if (this.bossStateTimer <= 0) {
          const baseA = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
          const targets: { x: number; y: number }[] = [];
          for (const offset of [-0.36, -0.18, 0, 0.18, 0.36]) {
            targets.push({
              x: this.x + Math.cos(baseA + offset) * 280,
              y: this.y + Math.sin(baseA + offset) * 280,
            });
          }
          this.bossVolleyTargets = targets;
          this.bossState = 'WINDUP';
          this.bossStateTimer = 0.8;
          this.angle = baseA;
          result.roar = true;
          this.speedMultiplier = 1.0;
          return result;
        }
      }
    }

    // SPITTER RANGED ATTACK
    if (this.type === ZombieType.SPITTER) {
      this.spitCooldown -= dt * freezeFactor;
      if (this.spitCooldown <= 0 && distToPlayer >= 130 && distToPlayer <= 420 && hasLOS) {
        this.spitCooldown = 3.2;
        this.attackAnimTimer = 0.42;
        result.spitTargets = [{ x: playerPos.x, y: playerPos.y }];
      }
    }

    // V3: Kẻ Ném — ném đá/xác cá theo vòng cung; dùng chung spitCooldown, giữ khoảng cách như SPITTER.
    // A#12: giơ tay 0,3s rieng truoc khi nem (pose thay duoc tu xa) — khong nem ngay nhu SPITTER.
    if (this.type === ZombieType.THROWER) {
      if (this.throwWindupT > 0) {
        this.throwWindupT -= dt * freezeFactor;
        this.attackAnimTimer = Math.max(this.attackAnimTimer, 0.3);
        if (this.throwWindupT <= 0 && distToPlayer >= 130 && distToPlayer <= 420 && hasLOS) {
          this.spitCooldown = 3.2;
          this.attackAnimTimer = 0.42;
          result.throwTargets = [{ x: playerPos.x, y: playerPos.y }];
        } else if (this.throwWindupT <= 0) {
          this.spitCooldown = 1.0;
        }
        return result;
      }
      this.spitCooldown -= dt * freezeFactor;
      if (this.spitCooldown <= 0 && distToPlayer >= 130 && distToPlayer <= 420 && hasLOS) {
        this.throwWindupT = 0.3;
        this.attackAnimTimer = 0.3;
      }
    }

    // SUMMONER PACK SPAWN
    if (this.type === ZombieType.SUMMONER) {
      this.summonCooldown -= dt * freezeFactor;
      if (this.summonCooldown <= 0) {
        this.summonCooldown = 6.5;
        this.attackAnimTimer = 0.42;
        result.summonCount = 2;
      }
    }

    // V3: Ma Da — vươn tay (0.45s, dung yen) roi keo nguoi choi ve phia no (toi da 1.5s).
    if (this.type === ZombieType.GRABBER) {
      if (this.v3Mode === 1) {
        this.v3Timer -= dt * freezeFactor;
        this.speedMultiplier = 1.0;
        if (this.v3Timer <= 0) {
          if (distToPlayer < 240 && hasLOS) {
            this.v3Mode = 2;
            this.grabbing = true;
            this.v3Timer = 1.5;
          } else {
            this.v3Mode = 0;
            this.v3Cooldown = 4;
          }
        }
        return result;
      }
      if (this.v3Mode === 2) {
        this.v3Timer -= dt * freezeFactor;
        this.speedMultiplier = 1.0;
        if (this.v3Timer <= 0 || distToPlayer > 320) {
          this.v3Mode = 0;
          this.grabbing = false;
          this.v3Cooldown = 4;
        } else {
          result.grabPull = 130;
        }
        return result;
      }
      this.v3Cooldown -= dt * freezeFactor;
      if (this.v3Cooldown <= 0 && distToPlayer < 150 && hasLOS) {
        this.v3Mode = 1;
        this.v3Timer = 0.45;
        this.attackAnimTimer = 0.45;
      }
    }

    // V3: Kẻ Lặn — lặn mất dạng (đạn không trúng), bơi ngầm về phía người chơi rồi trồi lên cạnh.
    if (this.type === ZombieType.DIVER) {
      if (this.submerged) {
        this.v3Timer -= dt * freezeFactor;
        const dd = Math.hypot(playerPos.x - this.x, playerPos.y - this.y) || 1;
        const ds = this.baseSpeed * 1.25 * this.speedMultiplier * freezeFactor;
        this.x += ((playerPos.x - this.x) / dd) * ds * dt;
        this.y += ((playerPos.y - this.y) / dd) * ds * dt;
        this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
        this.walkCycle += dt * 2;
        if (this.v3Timer <= 0 || distToPlayer < 60) {
          this.submerged = false;
          this.untargetable = false;
          this.emergeTimer = 0.8;
          this.v3Cooldown = 3 + Math.random() * 2;
          // R-A#3: troi len gan nguoi choi (<400 world) -> cue am thanh.
          if (distToPlayer < 400) result.diveCue = true;
        }
        return result;
      }
      this.v3Cooldown -= dt * freezeFactor;
      if (this.v3Cooldown <= 0 && distToPlayer < 520 && distToPlayer > 90) {
        this.submerged = true;
        this.untargetable = true;
        this.v3Timer = 2.5;
        // R-A#3: lan xuong gan nguoi choi (<400 world) -> cue am thanh.
        if (distToPlayer < 400) result.diveCue = true;
      }
    }

    // V3: Kẻ Leo — leo qua tường/nhà/rào (Game cho qua va chạm, trừ tường đá), lúc leo x2 sát thương.
    if (this.type === ZombieType.CLIMBER) {
      if (this.climbing) {
        this.v3Timer -= dt * freezeFactor;
        const cd2 = Math.hypot(playerPos.x - this.x, playerPos.y - this.y) || 1;
        const cs = this.baseSpeed * 1.5 * this.speedMultiplier * freezeFactor;
        this.x += ((playerPos.x - this.x) / cd2) * cs * dt;
        this.y += ((playerPos.y - this.y) / cd2) * cs * dt;
        this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
        this.walkCycle += dt * 2;
        if (this.v3Timer <= 0) {
          this.climbing = false;
          this.dmgTakenMult = 1;
          this.v3Cooldown = 5 + Math.random() * 3;
        }
        return result;
      }
      this.v3Cooldown -= dt * freezeFactor;
      // A#6: chi leo khi phia truoc (huong di chuyen) that su co tuong/nha/rao
      // trong ~120 world — Game truyen opts.wallAhead. O san trong khong leo
      // vo co (vua nhanh hon 50% vua chiu x2 sat thuong).
      if (this.v3Cooldown <= 0 && distToPlayer < 700 && (opts?.wallAhead ?? true)) {
        this.climbing = true;
        this.v3Timer = 1.6;
        this.dmgTakenMult = 2;
      }
    }

    // V3: Kẻ Chui — chui dưới bùn (đạn không trúng), trồi lên TẠI CHỖ sau 2,2s
    // và để lại hố bùn làm chậm (bẫy khu vực). A#5: tach han khoi Ke Lan —
    // Ke Chui khong bo ngam ve phia nguoi choi nua; cach khac che rieng:
    // thay u bun thi tranh xa cho no troi, dung dap vao ho bun no de lai.
    if (this.type === ZombieType.BURROWER) {
      if (this.submerged) {
        this.v3Timer -= dt * freezeFactor;
        if (this.v3Timer <= 0) {
          this.submerged = false;
          this.untargetable = false;
          this.emergeTimer = 0.8;
          this.v3Cooldown = 3 + Math.random() * 2;
          result.mudPit = { x: this.x, y: this.y };
          // R-A#3: troi len gan nguoi choi (<400 world) -> cue am thanh.
          if (distToPlayer < 400) result.diveCue = true;
        }
        return result;
      }
      this.v3Cooldown -= dt * freezeFactor;
      if (this.v3Cooldown <= 0 && distToPlayer < 520 && distToPlayer > 90) {
        this.submerged = true;
        this.untargetable = true;
        this.v3Timer = 2.2;
        // R-A#3: chui xuong gan nguoi choi (<400 world) -> cue am thanh.
        if (distToPlayer < 400) result.diveCue = true;
      }
    }

    // V3: Kẻ Húc — rống 0.7s (đứng yên, ngắm hướng) rồi húc thẳng tốc x2.2 trong 1.2s.
    if (this.type === ZombieType.CHARGER) {
      if (this.chargeState === 1) {
        this.v3Timer -= dt * freezeFactor;
        this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
        // A#1: chot do dai lane theo quang huc that (toc huc x 1,2s) ngay luc
        // rong — speedMultiplier luc nay la he so game set truoc update.
        this.chargeLaneLen = Math.round(this.baseSpeed * 2.2 * this.speedMultiplier * 1.2);
        this.speedMultiplier = 1.0;
        if (this.v3Timer <= 0) {
          this.chargeState = 2;
          this.v3Timer = 1.2;
          this.chargeDir = { x: Math.cos(this.angle), y: Math.sin(this.angle) };
        }
        return result;
      }
      if (this.chargeState === 2) {
        this.v3Timer -= dt * freezeFactor;
        const cs = this.baseSpeed * 2.2 * this.speedMultiplier * freezeFactor;
        this.x += this.chargeDir.x * cs * dt;
        this.y += this.chargeDir.y * cs * dt;
        this.walkCycle += dt * 2;
        if (this.v3Timer <= 0) {
          this.chargeState = 0;
          this.v3Cooldown = 4 + Math.random() * 2;
        }
        return result;
      }
      this.v3Cooldown -= dt * freezeFactor;
      if (this.v3Cooldown <= 0 && distToPlayer < 450 && distToPlayer > 120 && hasLOS) {
        this.chargeState = 1;
        this.v3Timer = 0.7;
        this.attackAnimTimer = 0.7;
        result.roar = true;
      }
    }

    // Mech 17-26: Kẻ Hút — đang bám thì dính chặt vào người chơi, hút 6 HP/s
    // (tick 1s, Game trừ máu + hồi cho chính nó); hút đủ 40 HP thì tự rớt
    // (no). Đánh trúng lúc đang bám thì nó văng ra (xem takeDamage).
    // Bám vào bằng đòn cận chiến ở game.ts (thay cho cắn thường).
    if (this.type === ZombieType.LEECHER) {
      if (this.v3Mode === 1) {
        const offA = (this.id % 8) * (Math.PI / 4);
        this.x = playerPos.x + Math.cos(offA) * 14;
        this.y = playerPos.y + Math.sin(offA) * 14;
        this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
        this.speedMultiplier = 1.0;
        this.specialTimer = Math.max(this.specialTimer, 0.3);
        this.leechTickT += dt * freezeFactor;
        if (this.leechTickT >= 1) {
          this.leechTickT = 0;
          result.leechDrain = 6;
        }
        if (this.leechDrained >= 40) {
          this.v3Mode = 0;
          this.leechDrained = 0;
          this.v3Cooldown = 4;
          result.leechSated = true;
        }
        return result;
      }
      this.v3Cooldown -= dt * freezeFactor;
    }

    // Mech 17-26: Kẻ Quật — tới gần (160) thì giơ tay 0,5s (đứng yên, vòng
    // đỏ báo trước) rồi đập xuống, Game tạo sóng xung kích lan tới 260.
    if (this.type === ZombieType.SLAMMER) {
      if (this.v3Mode === 1) {
        this.v3Timer -= dt * freezeFactor;
        this.speedMultiplier = 1.0;
        this.specialTimer = Math.max(this.specialTimer, 0.3);
        this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
        if (this.v3Timer <= 0) {
          this.v3Mode = 0;
          this.v3Cooldown = 6;
          result.slamWave = { x: this.x, y: this.y };
        }
        return result;
      }
      this.v3Cooldown -= dt * freezeFactor;
      if (this.v3Cooldown <= 0 && distToPlayer < 160 && hasLOS) {
        this.v3Mode = 1;
        this.v3Timer = 0.5;
        this.attackAnimTimer = 0.5;
      }
    }

    // Mech 17-26: Kẻ Mù — phun bùn từ xa (như SPITTER, tầm 130–420), cục
    // bùn rơi trúng người chơi thì mờ mắt 2,5s (Game tạo cục bùn bay).
    // Đêm tắt mắt đã có từ đợt redraw (eyes rỗng, renderNightGlow bỏ qua).
    // DỪNG LẠI NGẮM khi đã vào tầm phun: forwardWeight KHÔNG giảm tốc độ
    // thật (moveDir được normalize lại sau đó), nên giảm trực tiếp
    // speedMultiplier — không thì nó lao vào sát trong 2s, chưa kịp phun
    // (hồi chiêu 2,2s, tầm tối thiểu 130) đã tới sát rồi không bao giờ phun.
    if (this.type === ZombieType.BLINDER) {
      if (distToPlayer >= 130 && distToPlayer <= 420 && hasLOS) {
        this.speedMultiplier *= 0.2;
      }
      this.spitCooldown -= dt * freezeFactor;
      if (this.spitCooldown <= 0 && distToPlayer >= 130 && distToPlayer <= 420 && hasLOS) {
        this.spitCooldown = 4.0;
        this.attackAnimTimer = 0.42;
        this.specialTimer = Math.max(this.specialTimer, 0.3);
        result.blinderTargets = [{ x: playerPos.x, y: playerPos.y }];
      }
    }

    // Mech 17-26: Kẻ Gào — thấy người chơi (420, có LOS) thì hít hơi 0,6s
    // (đứng yên, pose special) rồi gào: choáng người chơi 1s + tăng tốc bầy
    // gần đó. Bắn trúng lúc đang hít hơi thì ngắt được (xem takeDamage).
    if (this.type === ZombieType.SCREAMER) {
      if (this.v3Mode === 1) {
        this.v3Timer -= dt * freezeFactor;
        this.speedMultiplier = 1.0;
        this.specialTimer = Math.max(this.specialTimer, 0.3);
        this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
        if (this.v3Timer <= 0) {
          this.v3Mode = 0;
          this.v3Cooldown = 7;
          result.scream = { x: this.x, y: this.y };
        }
        return result;
      }
      this.v3Cooldown -= dt * freezeFactor;
      if (this.v3Cooldown <= 0 && distToPlayer < 420 && hasLOS) {
        this.v3Mode = 1;
        this.v3Timer = 0.6;
        this.attackAnimTimer = 0.6;
      }
    }

    // Mech 17-26: Kẻ Giả — đang giả thùng thì đứng yên, không đi không đánh.
    // Người chơi tới gần (130) thì lộ hình. Bị bắn trúng cũng lộ (takeDamage).
    if (this.type === ZombieType.MIMIC && this.disguised) {
      this.speedMultiplier = 1.0;
      if (distToPlayer < 130) {
        this.disguised = false;
        this.mimicRevealFx = true;
        this.attackAnimTimer = 0.42;
        this.specialTimer = Math.max(this.specialTimer, 0.6);
      }
      return result;
    }

    // Mech 27-36: Kẻ Tái — sau khi bị đánh, hồi 6% máu tối đa/giây trong
    // 4s (tick 1s, Game hiện text "+X THỊT MỌC"). Không tự hồi nếu không
    // bị đánh — đánh nhấp nhả là nó hồi đầy.
    if (this.type === ZombieType.REGROWER && this.regrowTimer > 0) {
      this.regrowTimer -= dt * freezeFactor;
      this.regrowTickT += dt * freezeFactor;
      if (this.regrowTickT >= 1) {
        this.regrowTickT = 0;
        const heal = Math.round(this.maxHealth * 0.06);
        this.health = Math.min(this.maxHealth, this.health + heal);
        result.regrowHeal = heal;
      }
    }

    // Mech 27-36: Bóng Sương — đèn pin rọi vào thì hiện rõ 3s; lúc tấn
    // công (attackAnimTimer > 0) cũng hiện rõ 3s. Hết thì đạn thường né
    // 50% (xem shouldDodgeBullet — Game gọi lúc đạn trúng).
    if (this.type === ZombieType.MISTLING) {
      if (opts?.inLight) this.mistRevealedT = 3;
      if (this.attackAnimTimer > 0) this.mistRevealedT = 3;
      if (this.mistRevealedT > 0) this.mistRevealedT = Math.max(0, this.mistRevealedT - dt);
    }

    // Mech 27-36: Kẻ Bẫy — cứ 7s đào 1 hố bùn ngụy trang tại chỗ (Game
    // giữ tối đa 3 hố cùng lúc, hố sống 20s). Đào xong giơ xẻng 0,42s.
    if (this.type === ZombieType.TRAPPER) {
      this.v3Cooldown -= dt * freezeFactor;
      if (this.v3Cooldown <= 0 && distToPlayer < 550) {
        this.v3Cooldown = 7;
        this.attackAnimTimer = 0.42;
        this.specialTimer = Math.max(this.specialTimer, 0.6);
        result.trapperPit = { x: this.x, y: this.y };
      }
    }

    // Mech 27-36: Trùm Bùn — tới gần (220, có LOS) thì giơ tay bùn 0,8s
    // (đứng yên, vòng đỏ báo trước) rồi quật xuống, Game tạo sóng xung
    // kích lớn (bán kính 340, 40 sát thương). Hồi chiêu 8s.
    if (this.type === ZombieType.MUD_TYRANT) {
      if (this.v3Mode === 1) {
        this.v3Timer -= dt * freezeFactor;
        this.speedMultiplier = 1.0;
        this.specialTimer = Math.max(this.specialTimer, 0.3);
        this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
        if (this.v3Timer <= 0) {
          this.v3Mode = 0;
          this.v3Cooldown = 8;
          result.miniSlamWave = { x: this.x, y: this.y };
        }
        return result;
      }
      this.v3Cooldown -= dt * freezeFactor;
      if (this.v3Cooldown <= 0 && distToPlayer < 220 && hasLOS) {
        this.v3Mode = 1;
        this.v3Timer = 0.8;
        this.v3TimerMax = 0.8;
        this.attackAnimTimer = 0.8;
      }
    }

    // Mech 27-36: Bà Đồng Sông — bay lơ lửng, giữ khoảng cách như ranged,
    // cứ 9s gọi 2 Kẻ Lết con (Game giới hạn tối đa 6 con còn sống/trùm).
    // Sương mù dày do Game áp (tầm nhìn đêm ×0,55 khi nó còn sống).
    if (this.type === ZombieType.RIVER_WITCH) {
      this.v3Cooldown -= dt * freezeFactor;
      if (this.v3Cooldown <= 0) {
        this.v3Cooldown = 9;
        this.attackAnimTimer = 0.42;
        this.specialTimer = Math.max(this.specialTimer, 0.6);
        result.summonMinions = [{ type: ZombieType.WALKER, count: 2 }];
      }
    }

    // Mech 27-36: Cá Sấu Chìm — thấy người chơi (120–420, có LOS) thì há
    // miệng 0,7s (đứng yên, bụng vàng sáng = điểm yếu ×2) rồi lao đớp tốc
    // ×3,2 trong 0,8s. Hồi chiêu 6s.
    if (this.type === ZombieType.DROWNED_CROC) {
      if (this.v3Mode === 1) {
        this.v3Timer -= dt * freezeFactor;
        this.speedMultiplier = 1.0;
        this.specialTimer = Math.max(this.specialTimer, 0.3);
        this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
        if (this.v3Timer <= 0) {
          this.v3Mode = 2;
          this.v3Timer = 0.8;
          this.v3TimerMax = 0.8;
          this.chargeDir = { x: Math.cos(this.angle), y: Math.sin(this.angle) };
        }
        return result;
      }
      if (this.v3Mode === 2) {
        this.v3Timer -= dt * freezeFactor;
        const cs = this.baseSpeed * 3.2 * this.speedMultiplier * freezeFactor;
        this.x += this.chargeDir.x * cs * dt;
        this.y += this.chargeDir.y * cs * dt;
        this.walkCycle += dt * 2;
        if (this.v3Timer <= 0) {
          this.v3Mode = 0;
          this.v3Cooldown = 6;
        }
        return result;
      }
      this.v3Cooldown -= dt * freezeFactor;
      if (this.v3Cooldown <= 0 && distToPlayer < 420 && distToPlayer > 120 && hasLOS) {
        this.v3Mode = 1;
        this.v3Timer = 0.7;
        this.v3TimerMax = 0.7;
        this.attackAnimTimer = 0.7;
      }
    }

    // Mech 27-36: Ma Nữ Sông — thấy người chơi (500) thì khóc 2,5s (đứng
    // yên — lúc áp sát an toàn nhất) rồi gọi 2 Bóng Sương; trong lúc khóc
    // SỢ tăng +14/giây (Game áp). Hồi chiêu 10s.
    if (this.type === ZombieType.WAILING_MAIDEN) {
      if (this.v3Mode === 1) {
        this.v3Timer -= dt * freezeFactor;
        this.speedMultiplier = 1.0;
        this.specialTimer = Math.max(this.specialTimer, 0.3);
        result.maidenWail = true;
        if (this.v3Timer <= 0) {
          this.v3Mode = 0;
          this.v3Cooldown = 10;
        }
        return result;
      }
      this.v3Cooldown -= dt * freezeFactor;
      if (this.v3Cooldown <= 0 && distToPlayer < 500 && hasLOS) {
        this.v3Mode = 1;
        this.v3Timer = 2.5;
        this.v3TimerMax = 2.5;
        this.attackAnimTimer = 2.5;
        result.maidenWailStart = true;
        result.summonMinions = [{ type: ZombieType.MISTLING, count: 2 }];
      }
    }

    // Mech 27-36: Vua Nước Đen — đổi chiêu theo chu kỳ 8s/pha: 0 dâng nước
    // (Game giữ floodBoost +0,12 trong pha) → 1 gọi bầy (2 Kẻ Lết + 1 Kẻ
    // Phun) → 2 hút đèn (Game tắt đèn 6s). Đổi pha thì pose phase 0,6s.
    if (this.type === ZombieType.BLACKWATER_KING) {
      if (this.kingPhaseT > 0) this.kingPhaseT = Math.max(0, this.kingPhaseT - dt);
      this.v3Timer -= dt * freezeFactor;
      if (this.v3Mode === 0) result.kingFlood = true;
      if (this.v3Timer <= 0) {
        this.v3Mode = (this.v3Mode + 1) % 3;
        this.v3Timer = 8;
        this.kingPhaseT = 0.6;
        this.attackAnimTimer = 0.6;
        if (this.v3Mode === 1) {
          result.summonMinions = [
            { type: ZombieType.WALKER, count: 2 },
            { type: ZombieType.SPITTER, count: 1 },
          ];
        } else if (this.v3Mode === 2) {
          result.kingLightsOut = true;
        }
      }
    }

    // Separation force
    let sepX = 0;
    let sepY = 0;
    let sepCount = 0;

    for (const other of neighbors) {
      if (other.id === this.id || other.isDead) continue;
      const dx = this.x - other.x;
      const dy = this.y - other.y;
      const dSq = dx * dx + dy * dy;
      const minDist = this.radius + other.radius + 6;

      if (dSq < minDist * minDist && dSq > 0.001) {
        const d = Math.sqrt(dSq);
        sepX += (dx / d) * ((minDist - d) / minDist);
        sepY += (dy / d) * ((minDist - d) / minDist);
        sepCount++;
      }
    }

    if (sepCount > 0) {
      sepX /= sepCount;
      sepY /= sepCount;
    }

    let forwardWeight = 1.0;
    // Mech 17-26: Kẻ Hồi đứng sau hồi máu cho bầy — giữ khoảng cách như
    // SPITTER/SUMMONER/THROWER, đừng lao lên tuyến đầu.
    // Mech 17-26: Kẻ Mù cũng giữ khoảng cách (phun bùn từ xa 130–420) —
    // không thì nó lao thẳng vào người chơi trong 2s, chưa kịp phun đã tới
    // sát (tầm phun tối thiểu 130) rồi không bao giờ phun được.
    // Mech 27-36: Bà Đồng Sông + Ma Nữ Sông cũng giữ khoảng cách (gọi bầy /
    // khóc từ xa) — xem BLINDER, forwardWeight KHÔNG giảm tốc độ thật nên
    // 2 trùm này vẫn tới gần được nếu người chơi đuổi theo.
    if ((this.type === ZombieType.SPITTER || this.type === ZombieType.SUMMONER || this.type === ZombieType.THROWER || this.type === ZombieType.MENDER || this.type === ZombieType.BLINDER || this.type === ZombieType.RIVER_WITCH || this.type === ZombieType.WAILING_MAIDEN) && distToPlayer < 270 && hasLOS) {
      forwardWeight = 0.22;
    }

    let moveDirX = flowDir.x * forwardWeight + sepX * 1.9;
    let moveDirY = flowDir.y * forwardWeight + sepY * 1.9;
    const moveLen = Math.hypot(moveDirX, moveDirY);
    if (moveLen > 0.001) {
      moveDirX /= moveLen;
      moveDirY /= moveLen;
    }

    const desiredAngle =
      (this.type === ZombieType.SPITTER || this.type === ZombieType.THROWER) && hasLOS
        ? Math.atan2(playerPos.y - this.y, playerPos.x - this.x)
        : Math.atan2(moveDirY, moveDirX);
    let diff = desiredAngle - this.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.angle += diff * Math.min(1, dt * 12);

    this.currentSpeed = this.baseSpeed * this.speedMultiplier * freezeFactor;
    // V3: Kẻ Bơi — nhanh dưới nước, chậm trên cạn.
    if (this.type === ZombieType.SWIMMER) this.currentSpeed *= this.wadeDepth > 0 ? 1.45 : 0.55;
    this.x += moveDirX * this.currentSpeed * dt;
    this.y += moveDirY * this.currentSpeed * dt;

    this.x += this.knockbackX * dt;
    this.y += this.knockbackY * dt;
    const kbDecay = Math.exp(-10 * dt);
    this.knockbackX *= kbDecay;
    this.knockbackY *= kbDecay;

    // Redraw-chars: don rieng (hang special) — bao truoc cho loai co co che,
    // doc thoang qua cho loai chi co dang.
    if (this.type === ZombieType.SPITTER && this.spitCooldown <= 0.6
      && distToPlayer >= 130 && distToPlayer <= 420 && hasLOS) {
      this.specialTimer = Math.max(this.specialTimer, 0.3);
    }
    if (this.type === ZombieType.SUMMONER && this.summonCooldown <= 0.6) {
      this.specialTimer = Math.max(this.specialTimer, 0.3);
    }
    if (this.type === ZombieType.THROWER && this.throwWindupT > 0) {
      this.specialTimer = Math.max(this.specialTimer, 0.3);
    }
    if (this.type === ZombieType.GRABBER && this.v3Mode > 0) {
      this.specialTimer = Math.max(this.specialTimer, 0.3);
    }
    if (this.type === ZombieType.CHARGER && this.chargeState === 1) {
      this.specialTimer = Math.max(this.specialTimer, 0.3);
    }
    if (this.specialTimer <= 0 && (this.type === ZombieType.WALKER
      || this.type === ZombieType.RUNNER || this.type === ZombieType.TANK
      || this.type === ZombieType.EXPLODER || this.type === ZombieType.STALKER
      || this.type === ZombieType.SWIMMER || this.type === ZombieType.DIVER
      || this.type === ZombieType.CLIMBER || this.type === ZombieType.BURROWER
      || this.type === ZombieType.WISP || this.type === ZombieType.SCREAMER
      || this.type === ZombieType.REGROWER || this.type === ZombieType.MISTLING
      || this.type === ZombieType.MUDDY || this.type === ZombieType.TRAPPER
      || this.type === ZombieType.MENDER)) {
      if (Math.random() < dt * 0.1) this.specialTimer = 0.6;
    }

    // Mech 27-36: Kẻ Khổng Lồ — mỗi bước (0,9s lúc đang di chuyển) rung
    // màn hình (Game addShake). currentSpeed là tốc khung trước, đủ chính
    // xác cho nhịp bước.
    if (this.type === ZombieType.GIANT) {
      this.giantStepT -= dt;
      if (this.giantStepT <= 0 && this.currentSpeed >= 12) {
        this.giantStepT = 0.9;
        result.giantStep = true;
      }
    }

    this.walkCycle += dt * (this.currentSpeed / 18);
    this.speedMultiplier = 1.0;
    return result;
  }

  applyKnockback(angle: number, force: number, bypassResistance: boolean = false) {
    const resistance =
      bypassResistance ? 1.0
      : this.type === ZombieType.BOSS ? 0.08
      // Mech 27-36: trùm mini nặng, khó hất văng (Kẻ Khổng Lồ như TANK);
      // Bà Đồng / Ma Nữ nhẹ hơn một chút.
      : isMiniBossType(this.type) ? (this.type === ZombieType.RIVER_WITCH || this.type === ZombieType.WAILING_MAIDEN ? 0.5 : 0.25)
      : this.type === ZombieType.TANK || this.affix === 'ARMORED' || (this.type === ZombieType.CHARGER && this.chargeState === 2) ? 0.25 : 1.0;
    this.knockbackX += Math.cos(angle) * force * resistance;
    this.knockbackY += Math.sin(angle) * force * resistance;
  }

  /** Mech 27-36: Bóng Sương — đạn thường có 50% né qua khi nó chưa hiện
   * rõ (mistRevealedT = 0). Chỉ Game gọi, lúc đạn trúng (không áp cho
   * cận chiến / nổ / dot). */
  shouldDodgeBullet(): boolean {
    if (this.type !== ZombieType.MISTLING || this.isDead) return false;
    if (this.mistRevealedT > 0) return false;
    return Math.random() < 0.5;
  }

  takeDamage(amount: number, hitAngle?: number, knockbackForce: number = 0, knockbackBypass: boolean = false, opts?: { bypassShield?: boolean; element?: 'fire' | 'physical' }): boolean {
    if (this.isDead) return false;

    if (this.untargetable) return false;
    amount *= this.dmgTakenMult;
    // Mech 27-36: Kẻ Bùn — thân bùn nhão hấp thụ đạn thường (×0,5), lửa
    // làm bùn khô cứng rồi vỡ (×2). Không có element = đạn thường.
    if (this.type === ZombieType.MUDDY) {
      amount *= opts?.element === 'fire' ? 2 : 0.5;
    }
    // Mech 27-36: Cá Sấu Chìm — da dày, sát thương thường ×0,6; lúc há
    // miệng đớp (v3Mode 1, bụng hở) thì chịu ×2. Dot/lửa cũng theo luật
    // này (không có hướng riêng).
    if (this.type === ZombieType.DROWNED_CROC) {
      amount *= this.v3Mode === 1 ? 2 : 0.6;
    }
    // Mech 17-26: huong don — hitAngle la huong BAY cua don (dan/beam/no).
    // Don bay cung huong zombie dang quay (diff ~ 0) = danh tu SAU LUNG;
    // don bay nguoc huong (diff ~ PI) = danh TRUC DIEN.
    let hitDiff: number | null = null;
    if (hitAngle !== undefined) {
      hitDiff = hitAngle - this.angle;
      while (hitDiff > Math.PI) hitDiff -= Math.PI * 2;
      while (hitDiff < -Math.PI) hitDiff += Math.PI * 2;
    }
    // Mech 17-26: Kẻ Khiên — khiên bùn chặn đòn có hướng từ TRƯỚC (>120°).
    // Nổ/lựu/đạn xuyên (bypassShield) đi xuyên khiên; dot/lửa (không có
    // hitAngle) cũng không bị chặn. Sát thương thừa tràn qua khiên vào người.
    if (this.type === ZombieType.SHIELDER && this.shieldHp > 0 && hitDiff !== null && Math.abs(hitDiff) > (2 * Math.PI) / 3 && !opts?.bypassShield) {
      const absorbed = Math.min(this.shieldHp, amount);
      this.shieldHp -= absorbed;
      amount -= absorbed;
      if (this.shieldHp <= 0) this.shieldBreakFx = true;
      else if (this.shieldBlockTextT <= 0) {
        this.shieldBlockFx = true;
        this.shieldBlockTextT = 0.8;
      }
      if (amount <= 0) {
        this.hurtFlashTimer = 0.14;
        return true;
      }
    }
    // Mech 17-26: Kẻ Giáp — mai cứng trước/sườn giảm mạnh (x0,35), khe hở
    // sau lưng (<60°) chịu gấp đôi (x2). Dot/lửa (không hitAngle) không đổi.
    if (this.type === ZombieType.SHELLBACK && hitDiff !== null) {
      if (Math.abs(hitDiff) < Math.PI / 3) {
        amount *= 2;
        if (!this.weakPointShown) {
          this.weakPointShown = true;
          this.weakHitFx = true;
        }
      } else {
        amount *= 0.35;
      }
    }
    const dmg = this.affix === 'ARMORED' ? Math.max(1, Math.round(amount * 0.78)) : amount;
    this.health -= dmg;
    // A420: cua so squash 0,1 -> 0,14s de doc duoc o 60 FPS.
    this.hurtFlashTimer = 0.14;
    // Mech 27-36: Kẻ Tái — bị thương mà còn sống thì bắt đầu hồi thịt:
    // 6% máu tối đa/giây trong 4s (xem update()).
    if (this.type === ZombieType.REGROWER && this.health > 0) {
      this.regrowTimer = 4;
      this.regrowTickT = 0;
    }
    // V3: Ma Da — ban trung luc dang vươn tay/keo thi dut tay, tha nguoi choi ra.
    if (this.type === ZombieType.GRABBER && (this.v3Mode > 0 || this.grabbing)) {
      this.v3Mode = 0;
      this.grabbing = false;
      this.v3Cooldown = 4;
    }
    // Mech 17-26: Kẻ Hút — đánh trúng lúc đang bám thì nó văng ra (không
    // hút nữa, 4s sau mới bám lại được).
    if (this.type === ZombieType.LEECHER && this.v3Mode === 1) {
      this.v3Mode = 0;
      this.leechDrained = 0;
      this.leechTickT = 0;
      this.v3Cooldown = 4;
    }
    // Mech 17-26: Kẻ Gào — bắn trúng lúc đang hít hơi thì ngắt tiếng gào.
    if (this.type === ZombieType.SCREAMER && this.v3Mode === 1) {
      this.v3Mode = 0;
      this.v3Cooldown = 5;
    }
    // Mech 17-26: Kẻ Giả — bắn trúng thùng thì lộ hình (vẫn chịu sát thương).
    if (this.type === ZombieType.MIMIC && this.disguised) {
      this.disguised = false;
      this.mimicRevealFx = true;
      this.specialTimer = Math.max(this.specialTimer, 0.6);
    }

    if (hitAngle !== undefined && knockbackForce > 0) {
      this.applyKnockback(hitAngle, knockbackForce, knockbackBypass);
    }

    if (this.health <= 0) {
      this.health = 0;
      this.isDead = true;
      this.deathTimer = this.type === ZombieType.BOSS || isMiniBossType(this.type) ? 1.0 : 0.6; // redraw-chars: giu xac de chay hang die (boss 8 khung = 1,0s)
    }
    return true;
  }

  canAttack(): boolean {
    return this.attackCooldown <= 0 && !this.isDead && this.stunTimer <= 0;
  }

  onAttack() {
    this.attackCooldown = 1 / this.config.attackRate;
    this.attackAnimTimer = 0.42; // 8 frames @ 19 FPS
  }

  /** World units of the body under water (set each frame by the game on tidal maps) */
  wadeDepth: number = 0;
  /** Damage kind this zombie shrugs off (adaptive horde) */
  adaptation: AdaptKind = 'NONE';
  /** Seconds left of rising out of the water after spawning */
  emergeTimer: number = 0;

  /** A torn nón lá, a fishing net, river weed, an anchor chain or a cowrie string: one per body, by id */
  private renderRelic(ctx: CanvasRenderingContext2D, drawH: number) {
    // Sheets leave a few empty rows above the head
    const top = -drawH + 8;
    const sway = Math.round(Math.sin(this.animClock * 6) * 1) * 2;
    const r = (c: string, x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };
    switch (this.id % 7) {
      case 2: // nón lá, split down one side, tied on with a rotten strap
        r('#2a2214', -14, top + 2, 28, 4);
        r('#c8b07a', -12, top + 2, 24, 2);
        r('#a88a52', -8, top, 16, 2);
        r('#d8c890', -4, top - 2, 8, 2);
        r('#2a2214', 4, top, 2, 6);
        r('#5a4a2a', -10, top + 6, 2, 8);
        break;
      case 3: // a fishing net draped over head and shoulders
        for (let y = 0; y < 18; y += 4) for (let x = -12; x < 12; x += 4) r('rgba(210, 200, 170, 0.75)', x + ((y / 4) % 2) * 2, top + 6 + y, 2, 2);
        r('#c8a860', 10, top + 22 + sway, 4, 4); // a float still knotted to it
        break;
      case 4: // river weed hanging off the head and arms, dripping
        r('#2e5a24', -10, top + 4, 4, 16 + sway);
        r('#4a7a2e', -6, top + 2, 2, 12);
        r('#2e5a24', 8, top + 10, 4, 14 - sway);
        r('#6a9a3a', 8, top + 10, 2, 4);
        r('rgba(200, 230, 240, 0.7)', -10, top + 22 + ((Math.floor(this.animClock * 5) % 3) * 2), 2, 2);
        break;
      case 5: { // a rusted anchor chain dragging from the waist
        const y0 = top + Math.round(drawH * 0.55);
        for (let i = 0; i < 6; i++) r(i % 2 ? '#5a4a3a' : '#8a5a3a', -14 - i * 4, y0 + i * 2 + (i > 3 ? sway : 0), 4, 2);
        r('#3a3028', -38, y0 + 10, 8, 4);
        r('#3a3028', -36, y0 + 6, 2, 8);
        break;
      }
      case 6: // a string of cowries and a little brass bell round the neck
        for (let i = 0; i < 5; i++) r('#e8e0c8', -8 + i * 4, top + 18 + (i === 2 ? 2 : i % 2), 2, 2);
        r('#c8a040', -2, top + 22, 4, 4);
        break;
    }
  }

  // A326 — overlay trang thai "song" (theo pixelfx status/burning + status/frozen):
  // lua: luoi lua 3-4px o 6 diem nong + khoi day + tia lua + luoi lua bam me than
  // (A6-G#2: bo khung chu nhat strokeRect — doc thanh khung chon/UI)
  // bang: duong xi bang moc tu vien ngoai + cot bang o chan + tuyet tren dau/vai
  // + bang treo duoi cam/tay + hoi tho + run moi ~1s. Ve bang fillRect trong khong
  // gian cuc bo cua render() (goc 0,0 = chan, y am huong len), chi dung mau da co
  // trong file (khoa mau check_assetsweep_g1). Tint phang van giu lam nen lua/bang
  // (pixelfx cung flash ca than moi tick) — overlay la phan "song" them vao.
  private renderBurningOverlay(ctx: CanvasRenderingContext2D, drawW: number, drawH: number): void {
    const t = this.animClock;
    const top = -drawH + 8;
    // R-B#4: 6 diem nong — dinh dau, 2 vai, bung + LUNG (tren) + CHAN (duoi)
    const spots = [
      { x: 0, y: top + 2, ph: 0 },
      { x: -Math.round(drawW * 0.28), y: top + Math.round(drawH * 0.28), ph: 1.7 },
      { x: Math.round(drawW * 0.28), y: top + Math.round(drawH * 0.28), ph: 3.1 },
      { x: 0, y: top + Math.round(drawH * 0.55), ph: 4.4 },
      { x: -Math.round(drawW * 0.18), y: top + Math.round(drawH * 0.42), ph: 2.6 }, // lung
      { x: Math.round(drawW * 0.2), y: -8, ph: 5.2 }, // chan
    ];
    // Flare moi 0,6s: lua bung len roi diu (exp decay theo pha tick)
    const tickPh = (t % 0.6) / 0.6;
    const flare = Math.exp(-tickPh / 0.18);
    // A6-G#2: BO strokeRect vien cam quanh than — khung chu nhat cam nhap nhay
    // doc thanh khung chon/UI (giong reticle ket lieu), trong khi dong bang
    // khong co khung tuong tu nen 2 trang thai lech ngon ngu hinh. Thay bang
    // luoi lua BAM SAT contour than: 4 luoi o me trai/phai, cao theo flare,
    // mo nhat dung luc lua bung — van doc la "dang chay" o 1x, khong tao hinh khung.
    const hw = Math.round(drawW / 2);
    const edgeFlames = [
      { x: -hw - 1, y: top + Math.round(drawH * 0.32), ph: 0.9 },
      { x: hw - 2, y: top + Math.round(drawH * 0.48), ph: 2.4 },
      { x: -hw - 1, y: top + Math.round(drawH * 0.66), ph: 4.1 },
      { x: hw - 2, y: top + Math.round(drawH * 0.78), ph: 5.5 },
    ];
    for (const ef of edgeFlames) {
      const eflick = 0.8 + 0.2 * Math.sin(t * 13 + ef.ph * 5);
      const eh = Math.max(4, Math.round((5 + 3 * flare) * eflick));
      ctx.fillStyle = '#ff8a3a';
      ctx.fillRect(ef.x, ef.y - eh, 3, eh);
      ctx.fillStyle = '#ff5a3c';
      ctx.fillRect(ef.x, ef.y - 4, 3, 4);
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(ef.x + 1, ef.y - eh - 1, 1, 3);
    }
    for (const sp of spots) {
      const flick = 0.8 + 0.2 * Math.sin(t * 13 + sp.ph * 5);
      const h = Math.max(4, Math.round((5 + 3 * flare) * flick));
      const lean = Math.round(Math.sin(t * 7 + sp.ph * 3));
      const x = Math.round(sp.x) + lean;
      const y = Math.round(sp.y);
      // Luoi lua 3 lop, RONG 3-4px (cu 2px): goc do cam -> than cam -> chop vang
      ctx.fillStyle = '#ff8a3a';
      ctx.fillRect(x - 2, y - h, 4, h);
      ctx.fillStyle = '#ff5a3c';
      ctx.fillRect(x - 2, y - 4, 4, 4);
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(x - 1, y - h - 1, 2, 3);
      // Khoi DAY hon: 2 cum khoi 3x3 (cu 1 cum 2x2 mo 0.35), mo dan theo do cao
      for (const [dx, dy] of [[-2, 0], [1, -3]] as const) {
        const rise = (t * 9 + sp.ph * 7 + dy * 3) % 12;
        ctx.globalAlpha = 0.5 * (1 - rise / 12);
        ctx.fillStyle = '#8a8a70';
        ctx.fillRect(x + dx, y - 5 - Math.round(rise), 3, 3);
      }
      ctx.globalAlpha = 1;
      // Tia lua 1px bay cheo len, chi hien nua chu ky
      const sparkPh = (t * 3 + sp.ph) % 1;
      if (sparkPh < 0.5) {
        ctx.fillStyle = '#ffb84d';
        ctx.fillRect(x + 2 - Math.round(sparkPh * 4), y - 6 - Math.round(sparkPh * 10), 1, 1);
      }
    }
  }

  private renderFrozenOverlay(ctx: CanvasRenderingContext2D, drawW: number, drawH: number): void {
    const t = this.animClock;
    const top = -drawH + 8;
    const hw = Math.round(drawW / 2);
    // Run moi ~1s (nhu pixelfx SHIVER): lech ngang 1px trong 0,22s dau chu ky
    const shiver = (t % 1) < 0.22 ? (Math.floor(t * 50) % 2 ? 1 : -1) : 0;
    ctx.save();
    ctx.translate(shiver, 0);
    // Duong xi bang: 3 nhanh moc tu vien ngoai vao — than cheo 3px + 2 nhanh phu
    ctx.fillStyle = '#bdeef7';
    const ferns = [
      { x: -hw + 3, y: top + Math.round(drawH * 0.30), dx: 1, dy: -1 },
      { x: hw - 4, y: top + Math.round(drawH * 0.48), dx: -1, dy: -1 },
      { x: -hw + 5, y: top + Math.round(drawH * 0.62), dx: 1, dy: 1 },
    ];
    for (const f of ferns) {
      ctx.fillRect(f.x, f.y, 1, 1);
      ctx.fillRect(f.x + f.dx, f.y + f.dy, 1, 1);
      ctx.fillRect(f.x + f.dx * 2, f.y + f.dy * 2, 1, 1);
      ctx.fillRect(f.x + f.dx, f.y, 1, 1);
      ctx.fillRect(f.x, f.y + f.dy, 1, 1);
    }
    // Tuyet dong tren dinh dau + 2 vai
    ctx.fillRect(-Math.round(hw * 0.45), top, Math.round(hw * 0.9), 1);
    ctx.fillRect(-hw + 2, top + Math.round(drawH * 0.26), 6, 1);
    ctx.fillRect(hw - 8, top + Math.round(drawH * 0.26), 6, 1);
    // Bang treo: duoi cam + 2 tay — dai 3-4px, dai ra roi ngan lai theo chu ky
    const icicles = [
      { x: 0, y: top + Math.round(drawH * 0.16), ph: 0 },
      { x: -hw + 3, y: top + Math.round(drawH * 0.42), ph: 1.3 },
      { x: hw - 4, y: top + Math.round(drawH * 0.42), ph: 2.6 },
    ];
    for (const ic of icicles) {
      const len = 3 + (Math.sin(t * 2 + ic.ph) > 0 ? 1 : 0);
      ctx.fillStyle = '#bdeef7';
      ctx.fillRect(ic.x, ic.y, 1, len);
      ctx.fillStyle = '#6fb8d8';
      ctx.fillRect(ic.x + 1, ic.y, 1, Math.max(1, len - 2));
    }
    // Hoi tho tu mieng giua 2 con run (pha 0,35-0,8 cua chu ky 1s)
    const breathPh = t % 1;
    if (breathPh > 0.35 && breathPh < 0.8) {
      const rise = Math.round((breathPh - 0.35) * 6);
      ctx.globalAlpha = 0.4 * (1 - (breathPh - 0.35) / 0.45);
      ctx.fillStyle = '#bdeef7';
      ctx.fillRect(2, top + Math.round(drawH * 0.14) - rise, 2, 1);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // Cot bang 2 ben chan + lop suong tren mat dat (khong run theo than)
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = '#6fb8d8';
    ctx.fillRect(-hw - 1, -8, 2, 8);
    ctx.fillRect(hw - 1, -8, 2, 8);
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = '#bdeef7';
    ctx.fillRect(-hw, -1, drawW, 1);
    ctx.globalAlpha = 1;
  }

  /** Khung sprite redraw-chars (sheet 6 cot x 8 hang: idle, walk, attack,
      hurt, stun, die, emerge, special). Boss giu layout cu 5x1. */
  private zombieFrameIndex(): number {
    if (this.type === ZombieType.BOSS || isMiniBossType(this.type)) {
      // Boss redraw-chars: sheet 128x128, 8 cot x 21 hang, H3 (S 0-6,
      // E 7-13, N 14-20) — huong lay theo goc nhu heroDir (hero v11).
      // Roster 3: 6 trum mini dung chung layout nay (bossV3).
      const COLS = 8;
      const ay = Math.sin(this.angle);
      const dirOff = ay > 0.866 ? 0 : ay < -0.866 ? 14 : 7;
      const row = (r: number) => (dirOff + r) * COLS;
      if (this.isDead) {
        // die: 8 khung trong 1,0s (deathTimer boss = 1,0), giu khung cuoi
        const p = 1 - this.deathTimer / 1.0;
        return row(5) + Math.min(7, Math.floor(p * 8));
      }
      // Mech 27-36: trum mini — pose rieng theo v3Mode (truoc bossState,
      // vi trum mini khong dung bossState machine cua BOSS).
      if (isMiniBossType(this.type)) {
        // Vua doi pha: hang phase (6 khung, 0,6s).
        if (this.kingPhaseT > 0) {
          const p = 1 - this.kingPhaseT / 0.6;
          return row(6) + Math.min(5, Math.floor(p * 6));
        }
        // Windup (Trum Bun giơ tay / Ca Sau ha mieng / Ma Nu khoc): hang
        // roar, 4 khung chay theo animClock de thay duoc luc bao truoc.
        if (this.v3Mode === 1) return row(4) + 1 + (Math.floor(this.animClock * 8) % 4);
        // Ca Sau lao dop: hang attack2, 3 khung sau.
        if (this.v3Mode === 2) {
          const p = this.v3TimerMax > 0 ? 1 - this.v3Timer / this.v3TimerMax : 0;
          return row(3) + 2 + Math.min(2, Math.floor(p * 3));
        }
        if (this.attackAnimTimer > 0) {
          // can thuong / goi bay: hang attack1
          const p = 1 - this.attackAnimTimer / 0.42;
          return row(2) + Math.min(4, Math.floor(p * 5));
        }
        if (this.hurtFlashTimer > 0) return row(4);
        if (this.freezeTimer > 0 || this.stunTimer > 0) {
          return Math.floor(this.animClock * 2) % 2 === 0 ? row(4) : row(0);
        }
        if (this.currentSpeed < 12) return row(0) + (Math.floor(this.animClock * 2.5) % 4);
        return row(1) + (Math.floor(this.walkCycle) % 6);
      }
      if (this.bossState === 'WINDUP') {
        // OVERLORD gam truoc khi phun: hang roar (cot 1-4)
        const p = 1 - this.bossStateTimer / 0.8;
        return row(4) + 1 + Math.min(3, Math.floor(p * 4));
      }
      if (this.bossState === 'TELEGRAPH') {
        // TYRANT ngam huc: hang attack2, 2 khung dau (cum nguoi)
        const p = 1 - this.bossStateTimer / 0.85;
        return row(3) + Math.min(1, Math.floor(p * 2));
      }
      if (this.bossState === 'CHARGE') {
        // TYRANT lao: hang attack2, 3 khung sau
        const p = 1 - this.bossStateTimer / 0.55;
        return row(3) + 2 + Math.min(2, Math.floor(p * 3));
      }
      if (this.attackAnimTimer > 0) {
        // can thuong: hang attack1, hitFrame 2
        const p = 1 - this.attackAnimTimer / 0.42;
        return row(2) + Math.min(4, Math.floor(p * 5));
      }
      if (this.hurtFlashTimer > 0) return row(4);
      if (this.freezeTimer > 0 || this.stunTimer > 0) {
        return Math.floor(this.animClock * 2) % 2 === 0 ? row(4) : row(0);
      }
      if (this.currentSpeed < 12) return row(0) + (Math.floor(this.animClock * 2.5) % 4);
      return row(1) + (Math.floor(this.walkCycle) % 6);
    }
    const COLS = 6;
    if (this.isDead) {
      // die: 5 khung trong 0,6s, giu khung cuoi
      const p = 1 - this.deathTimer / 0.6;
      return 5 * COLS + Math.min(4, Math.floor(p * 5));
    }
    if (this.specialTimer > 0) {
      const p = 1 - this.specialTimer / 0.6;
      return 7 * COLS + Math.min(3, Math.floor(p * 4));
    }
    if (this.attackAnimTimer > 0) {
      const p = 1 - this.attackAnimTimer / 0.42;
      return 2 * COLS + Math.min(3, Math.floor(p * 4));
    }
    if (this.hurtFlashTimer > 0) return 3 * COLS;
    if (this.freezeTimer > 0 || this.stunTimer > 0) {
      return 4 * COLS + (Math.floor(this.animClock * 2) % 2);
    }
    if (this.emergeTimer > 0) {
      const p = 1 - this.emergeTimer / 0.8;
      return 6 * COLS + Math.min(3, Math.floor(p * 4));
    }
    if (this.currentSpeed < 12) return Math.floor(this.animClock * 2) % 2;
    return 1 * COLS + (Math.floor(this.walkCycle) % 4);
  }

  render(
    ctx: CanvasRenderingContext2D,
    playerPos?: { x: number; y: number },
    assets?: GameAssets,
    showExecuteReticle: boolean = false,
    opts?: { dark?: boolean; inLight?: boolean }
  ) {
    if (this.isDead && this.deathTimer <= 0) return;
    if (this.folk) {
      if (this.bossState === 'TELEGRAPH') {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.fillStyle = `rgba(217, 74, 56, ${0.25 + 0.2 * Math.sin(this.bossStateTimer * 24)})`;
        ctx.fillRect(0, -this.radius, 340, this.radius * 2);
        ctx.restore();
      }
      renderFolkBoss(ctx, this.x, this.y, this.folk, Math.cos(this.angle) < 0 ? -1 : 1, this.hurtFlashTimer > 0, this.bossState === 'CHARGE', this.animClock, this.decoy);
      return;
    }

    // V3: Kẻ Chui đang chui — chỉ thấy ụ bùn động + vệt bùn (trail).
    // R-A#3: ụ bùn cũ 26x11 world (13x5,5px màn hình) không đọc được trên
    // nền bùn — phóng to ~40x18 world + viền sáng + vòng cảnh báo nhấp nháy
    // + dấu "!" phía trên. Chỉ dùng màu đã có trong file (palette lock).
    if (this.submerged && this.type === ZombieType.BURROWER) {
      const bob = Math.sin(this.animClock * 6) * 2;
      const pulse = 0.8 + 0.2 * Math.sin(this.animClock * 6);
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#ffd27a';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(this.x - 22), Math.round(this.y - 11), 44, 22);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#2a1c10';
      ctx.fillRect(Math.round(this.x - 20), Math.round(this.y - 9 + bob * 0.4), 40, 18);
      ctx.fillStyle = '#5a4026';
      ctx.fillRect(Math.round(this.x - 18), Math.round(this.y - 7 + bob * 0.4), 36, 14);
      ctx.fillStyle = '#8a6a3e';
      ctx.fillRect(Math.round(this.x - 12), Math.round(this.y - 11 + bob * 0.4), 24, 9);
      ctx.strokeStyle = '#ffd27a';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(this.x - 20), Math.round(this.y - 9 + bob * 0.4), 40, 18);
      ctx.fillStyle = '#3a2a18';
      ctx.fillRect(Math.round(this.x - 6), Math.round(this.y - 10 + bob * 0.4), 4, 4);
      ctx.fillRect(Math.round(this.x + 8), Math.round(this.y - 6 + bob * 0.4), 4, 4);
      // Dau "!" canh bao (2 fillRect, khong dung font): thanh + cham, ve
      // DAC (khong nhap nhay) de luc nao cung co diem sang doc duoc.
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(Math.round(this.x - 2), Math.round(this.y - 26 + bob * 0.4), 4, 10);
      ctx.fillRect(Math.round(this.x - 2), Math.round(this.y - 13 + bob * 0.4), 4, 4);
      return;
    }

    // V3: Kẻ Lặn đang lặn — chỉ thấy bong bóng nổi lên + vòng gợn trên mặt nước.
    // R-A#3: bong bóng cũ 3x3 world (1,5px) + gợn 28x8 alpha 0,5 không thấy
    // được ở cỡ thật — bong bóng 6x6, gợn rộng gấp đôi + sáng hơn + thêm
    // vòng gợn ngoài nhấp nháy.
    if (this.submerged && this.type === ZombieType.DIVER) {
      for (let i = 0; i < 3; i++) {
        const bx = this.x - 12 + i * 12 + Math.sin(this.animClock * 2 + i * 2) * 2;
        const by = this.y - 8 - ((this.animClock * 12 + i * 9) % 18);
        ctx.fillStyle = 'rgba(200, 230, 240, 0.85)';
        ctx.fillRect(Math.round(bx), Math.round(by), 6, 6);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.fillRect(Math.round(bx), Math.round(by), 2, 2);
      }
      ctx.strokeStyle = 'rgba(180, 220, 235, 0.85)';
      ctx.lineWidth = 3;
      ctx.strokeRect(Math.round(this.x - 28), Math.round(this.y - 8), 56, 16);
      ctx.globalAlpha = 0.6 + 0.3 * Math.sin(this.animClock * 6);
      ctx.strokeStyle = 'rgba(220, 240, 250, 0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(this.x - 34), Math.round(this.y - 11), 68, 22);
      ctx.globalAlpha = 1;
      return;
    }

    // Mech 17-26: Kẻ Giả đang giả thùng — chỉ thấy thùng gỗ, không thấy
    // zombie. Dấu hiệu duy nhất: 2 khe mắt phát sáng trên thân thùng (nhấp
    // nháy nhẹ). Không vẽ thanh máu, không vẽ sprite.
    if (this.type === ZombieType.MIMIC && this.disguised) {
      const bob = Math.sin(this.animClock * 2) * 1;
      const bx = Math.round(this.x);
      const by = Math.round(this.y + bob * 0.5);
      // Than thung: dai 30, cao 36, day 2px (chi dung mau da co trong file)
      ctx.fillStyle = '#6a4a2a';
      ctx.fillRect(bx - 15, by - 36, 30, 36);
      ctx.fillStyle = '#3a2a18';
      ctx.fillRect(bx - 15, by - 36, 2, 36);
      ctx.fillRect(bx - 5, by - 36, 2, 36);
      ctx.fillRect(bx + 5, by - 36, 2, 36);
      ctx.fillRect(bx + 13, by - 36, 2, 36);
      ctx.fillStyle = '#5a4a3a';
      ctx.fillRect(bx - 15, by - 30, 30, 3);
      ctx.fillRect(bx - 15, by - 12, 30, 3);
      ctx.fillStyle = '#8a6a3e';
      ctx.fillRect(bx - 15, by - 36, 30, 2);
      // Khe mat phat sang — nhap nhay nhe (alpha 0,55-0,9) de tinh mat van
      // thay duoc neu de y, nhung khong lo lieu nhu mat dem.
      const eyeA = 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(this.animClock * 3));
      ctx.globalAlpha = eyeA;
      ctx.fillStyle = '#eaffb0';
      ctx.fillRect(bx - 7, by - 26, 5, 2);
      ctx.fillRect(bx + 2, by - 26, 5, 2);
      ctx.globalAlpha = 1;
      return;
    }

    if (this.tendrilChain) {
      this.tendrilChain.renderRibbon(
        ctx,
        5.5,
        1.8,
        this.type === ZombieType.BOSS ? '#a855f7' : '#d946ef',
        '#e879f9',
        0.85
      );
    }

    if (this.type === ZombieType.BOSS && this.bossState === 'TELEGRAPH') {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      const pulse = 0.25 + 0.2 * Math.sin(this.bossStateTimer * 24);
      ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
      ctx.fillRect(0, -this.radius, 340, this.radius * 2);
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, -this.radius, 340, this.radius * 2);
      ctx.restore();
    }

    // Stalker stealth alpha based on proximity to player — A#13: chi an khi
    // troi toi/suong (opts.dark); ban ngay alpha=1 de dem bay duoc.
    // WISP — A#14: chi an khi ngoai vung sang (opts.inLight=false); trong
    // anh sang thi hien hinh han (alpha=1).
    // Mech 27-36: MISTLING — nua trong suot khi chua hien ro (0,55), hien
    // hinh han (1,0) trong 3s sau khi bi den pin roi / luc tan cong.
    let stealthAlpha = 1.0;
    if (this.type === ZombieType.STALKER && playerPos) {
      const d = Math.hypot(playerPos.x - this.x, playerPos.y - this.y);
      stealthAlpha = d > 230 ? ((opts?.dark ?? true) ? 0.34 : 1.0) : 0.95;
    } else if (this.type === ZombieType.WISP && playerPos) {
      const d = Math.hypot(playerPos.x - this.x, playerPos.y - this.y);
      stealthAlpha = opts?.inLight ? 1.0 : d > 230 ? 0.35 : 1.0;
    } else if (this.type === ZombieType.MISTLING) {
      stealthAlpha = this.mistRevealedT > 0 ? 1.0 : 0.55;
    }

    if (this.trail.length > 1) {
      ctx.save();
      for (let i = 0; i < this.trail.length; i++) {
        ctx.globalAlpha = (i / this.trail.length) * (this.type === ZombieType.BURROWER ? 0.6 : 0.32) * stealthAlpha;
        ctx.fillStyle = this.type === ZombieType.STALKER ? '#863eb8' : this.type === ZombieType.BURROWER ? '#6a4a2a' : '#d94a38';
        const trSz = Math.max(4, snapWorldPx(this.radius * 0.8));
        ctx.fillRect(snapWorldPx(this.trail[i].x - trSz * 0.5), snapWorldPx(this.trail[i].y - trSz), trSz, trSz);
      }
      ctx.restore();
    }

    const zx = snapWorldPx(this.x);
    const zy = snapWorldPx(this.y);
    const facingLeft = Math.cos(this.angle) < 0;

    ctx.save();
    ctx.globalAlpha = stealthAlpha;
    ctx.translate(zx, zy);

    // Ground contact pixel shadow & floor aura
    const shHalf = Math.max(10, snapWorldPx(this.radius * 0.85));
    if (this.wadeDepth <= 0 && this.emergeTimer <= 0 && !this.climbing && this.type !== ZombieType.WISP) drawContactShadow(ctx, shHalf);

    // Affix v2: overlay blit rieng tren base (xem sau khoi tint); chi ve aura rect khi overlay chua load xong
    const affixSheet = this.affix !== 'NONE' ? assets?.getPixelAffixSheet(this.type, this.affix) : undefined;
    if (this.affix !== 'NONE' && !(affixSheet && GameAssets.isReady(affixSheet.img))) {
      const auraColor =
        this.affix === 'SHOCK'
          ? '#2de2e6'
          : this.affix === 'BLAZING'
            ? '#ff7a33'
            : this.affix === 'VAMPIRIC'
              ? '#d96eff'
              : '#8190ab';
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(-shHalf - 4, -6, (shHalf + 4) * 2, 12);
    }

    if (this.type === ZombieType.BOSS && this.bossState === 'TELEGRAPH') {
      ctx.save();
      ctx.rotate(this.angle);
      const pulse = 0.25 + 0.2 * Math.sin(this.bossStateTimer * 24);
      ctx.fillStyle = `rgba(217, 74, 56, ${pulse})`;
      ctx.fillRect(0, -this.radius, 340, this.radius * 2);
      ctx.strokeStyle = '#ff7a33';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, -this.radius, 340, this.radius * 2);
      ctx.restore();
    }

    // A#4: OVERLORD dang WINDUP — 5 vet sang mo hoi tu ve 5 huong ban + vong
    // tron o diem roi, de nguoi choi thay truoc 0,8s roi moi co dan axit.
    // (render da translate ve (zx, zy) nen dung toa do tuong doi.)
    if (this.type === ZombieType.BOSS && this.bossState === 'WINDUP' && this.bossVolleyTargets.length) {
      const pulse = 0.3 + 0.25 * Math.sin(this.animClock * 24);
      ctx.save();
      for (const t of this.bossVolleyTargets) {
        const dx = t.x - this.x;
        const dy = t.y - this.y;
        ctx.strokeStyle = `rgba(168, 85, 247, ${pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(dx, dy);
        ctx.stroke();
        ctx.fillStyle = `rgba(168, 85, 247, ${pulse})`;
        ctx.fillRect(Math.round(dx) - 5, Math.round(dy) - 5, 10, 10);
      }
      ctx.strokeStyle = `rgba(216, 180, 254, ${0.5 + 0.3 * Math.sin(this.animClock * 24)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 8 + Math.sin(this.animClock * 12) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // V3: Kẻ Húc đang rống — vạch đường húc đỏ để người chơi né sang bên.
    if (this.type === ZombieType.CHARGER && this.chargeState === 1) {
      ctx.save();
      ctx.rotate(this.angle);
      const pulse = 0.4 + 0.15 * Math.sin(this.animClock * 24);
      // A#1: lane dai theo quang huc that (toc huc x 1,2s), khong phai 300 co dinh.
      const laneLen = this.chargeLaneLen > 0 ? this.chargeLaneLen : Math.round(this.baseSpeed * 2.2 * 1.2);
      ctx.fillStyle = `rgba(217, 74, 56, ${pulse})`;
      ctx.fillRect(0, -this.radius, laneLen, this.radius * 2);
      ctx.strokeStyle = '#ff7a33';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, -this.radius, laneLen, this.radius * 2);
      ctx.restore();
    }

    // Mech 17-26: Kẻ Quật đang giơ tay — vòng đỏ nhấp nháy dưới chân, nở dần
    // theo tiến độ giơ tay (0,5s), báo sóng xung kích sắp tới (bán kính 260).
    // (render đã translate về (zx, zy) nên vẽ ở tọa độ local (0,0) —
    // KHÔNG translate thêm, không thì vòng lệch gấp đôi tọa độ.)
    if (this.type === ZombieType.SLAMMER && this.v3Mode === 1) {
      const p = 1 - this.v3Timer / 0.5;
      const pulse = 0.35 + 0.25 * Math.sin(this.animClock * 24);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#d94a38';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.round(30 + p * 30), Math.round(12 + p * 10), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = pulse * 0.5;
      ctx.fillStyle = '#d94a38';
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.round(30 + p * 30), Math.round(12 + p * 10), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Mech 27-36: Trùm Bùn đang giơ tay — vòng đỏ NHẤP NHÁY dưới chân, nở
    // dần theo tiến độ giơ tay (0,8s), báo sóng xung kích lớn sắp tới
    // (bán kính 340, gấp rưỡi Kẻ Quật — vòng vẽ to gấp đôi để đọc được).
    if (this.type === ZombieType.MUD_TYRANT && this.v3Mode === 1) {
      const p = this.v3TimerMax > 0 ? 1 - this.v3Timer / this.v3TimerMax : 0;
      const pulse = 0.35 + 0.25 * Math.sin(this.animClock * 24);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#d94a38';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.round(50 + p * 55), Math.round(20 + p * 22), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = pulse * 0.5;
      ctx.fillStyle = '#d94a38';
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.round(50 + p * 55), Math.round(20 + p * 22), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // V3: Kẻ Leo dang leo — nhấc cả người lên khỏi mặt đất.
    if (this.climbing) ctx.translate(0, -16);
    // V3: Lân Tinh lơ lửng — bob nhẹ trên mặt nước.
    if (this.type === ZombieType.WISP) ctx.translate(0, -6 + Math.sin(this.animClock * 3) * 2);
    // Mech 27-36: Bà Đồng Sông bay lơ lửng — gấu áo ở y~105, cách neo 17px
    // (hover trong JSON, giữ anchor (64,122), sương dưới áo chạm đất y~122
    // trong art); chỉ bob nhẹ ±2 để thấy nó lơ lửng, không hạ thấp sprite.
    if (this.type === ZombieType.RIVER_WITCH) ctx.translate(0, -5 + Math.sin(this.animClock * 2.5) * 2);
    // Mech 27-36: Ma Nữ Sông không chân thật, tua váy sương chạm neo y121
    // (hoverOffset 10 trong JSON notes); bob nhẹ ±2 như Bà Đồng.
    if (this.type === ZombieType.WAILING_MAIDEN) ctx.translate(0, -3 + Math.sin(this.animClock * 2.5) * 2);

    const pSheet = assets?.getPixelZombieSheet(this.type, this.bossVariant);
    const hasSheet = Boolean(pSheet && GameAssets.isReady(pSheet.img));
    // Exact 1:1 texel scale: code-drawn x2 sheet = 1 px = 1 world; PNG fallback cu (khong tints) giu *2
    // Boss redraw-chars: sheet 128x128 ve 128 world (khung 128 = 1:1, khong
    // x2 nua); sheet boss cu 64x64 van ve 128 world. Hitbox (radius 34,
    // hitbox 68) khong doi. Roster 3: 6 trum mini cung sheet 128.
    const bossDrawScale = (this.type === ZombieType.BOSS || isMiniBossType(this.type)) ? ((pSheet?.frameW ?? 64) >= 128 ? 1 : 2) : 1;
    const drawW = (pSheet?.frameW ?? 28) * (pSheet?.tints ? 1 : 2) * bossDrawScale;
    const drawH = (pSheet?.frameH ?? 28) * (pSheet?.tints ? 1 : 2) * bossDrawScale;
    const lungeX =
      this.staggerTimer > 0
        ? Math.round(Math.sin(this.animClock * 40)) * 2
        : this.attackAnimTimer > 0
          ? (facingLeft ? -4 : 4)
          : 0;
    const frame = this.zombieFrameIndex();

    if (showExecuteReticle) {
      const blink = Math.sin(this.animClock * 16) > 0;
      ctx.strokeStyle = blink ? '#ffb838' : '#ff7a33';
      ctx.lineWidth = 2;
      const bw = Math.round(drawW * 0.72);
      const bh = Math.round(drawH * 0.85);
      ctx.strokeRect(-Math.round(bw * 0.5), -bh, bw, bh);
    }

    ctx.save();
    ctx.translate(lungeX, 0);
    if (facingLeft) ctx.scale(-1, 1);
    // Squash & stretch khi vua bi danh: lun xuong nua dau cua hit-flash roi nay len
    if (this.hurtFlashTimer > 0) {
      // A420: lun manh hon, nua sau cua so nay len.
      // Audit-scene2x 2a: ti le ve luoi 1/16 (sprite 64: 76x52 / 60x72, so nguyen;
      // truoc 1.18/.8 va .94/1.1 cho kich thuoc dich le -> lay mau khong deu).
      if (this.hurtFlashTimer > 0.07) ctx.scale(1.1875, 0.8125);
      else ctx.scale(0.9375, 1.125);
    }

    if (hasSheet && pSheet) {
      GameAssets.drawSheetFrameBottomAnchored(ctx, pSheet, frame, drawW, drawH, 2);
    } else {
      ctx.fillStyle = this.config.color;
      ctx.fillRect(-12, -drawH, 24, drawH);
    }

    // Mech 17-26: Kẻ Khiên — khiên bùn dựng TRƯỚC mặt (local +x = hướng mặt,
    // đã lật theo facingLeft). Đặt theo radius (mép thân) chứ không theo
    // drawW (mép khung 64 — thân hẹp hơn nên khiên lơ lửng cách thân ~10px).
    // Khiên yếu (<50% HP) thì vẽ vết nứt.
    if (this.type === ZombieType.SHIELDER && this.shieldHp > 0 && !this.isDead) {
      const shX = Math.round(this.radius) + 1;
      const shTop = -drawH + 10;
      const shH = drawH - 14;
      ctx.fillStyle = '#6a5a3a';
      ctx.fillRect(shX, shTop, 5, shH);
      ctx.fillStyle = '#8a6a3e';
      ctx.fillRect(shX, shTop, 5, 2);
      ctx.fillRect(shX, shTop + shH - 2, 5, 2);
      ctx.fillStyle = '#3a2a18';
      ctx.fillRect(shX + 2, shTop + Math.round(shH * 0.45), 1, Math.round(shH * 0.1));
      if (this.shieldHp < this.shieldMax * 0.5) {
        ctx.fillStyle = '#2a1c10';
        ctx.fillRect(shX + 1, shTop + Math.round(shH * 0.25), 3, 1);
        ctx.fillRect(shX + 2, shTop + Math.round(shH * 0.25) + 1, 1, Math.round(shH * 0.2));
        ctx.fillRect(shX + 1, shTop + Math.round(shH * 0.65), 3, 1);
      }
    }
    // (Diem yeu Kẻ Giáp ve SAU renderRelic o duoi — relic ve sau se de len
    // neu dat o day.)

    // Status tints and the hit flash use the sheet's baked silhouettes, so they hug the figure
    if (hasSheet && pSheet && !this.isDead) {
      if (this.freezeTimer > 0) {
        GameAssets.drawTint(ctx, pSheet, 'ice', frame, drawW, drawH, 2, 0.5);
        this.renderFrozenOverlay(ctx, drawW, drawH);
      } else if (this.isBurning) {
        GameAssets.drawTint(ctx, pSheet, 'fire', frame, drawW, drawH, 2, 0.5 + 0.15 * Math.sin(this.animClock * 20));
        this.renderBurningOverlay(ctx, drawW, drawH);
      }
      if (this.hurtFlashTimer > 0) GameAssets.drawTint(ctx, pSheet, 'white', frame, drawW, drawH, 2, 0.85);
    }
    // Affix v2: overlay rieng blit tren base (khung idle/attack), thay aura rect — walk dung lai overlay idle
    if (hasSheet && pSheet && affixSheet && GameAssets.isReady(affixSheet.img) && !this.isDead) {
      GameAssets.drawSheetFrameBottomAnchored(ctx, affixSheet, this.attackAnimTimer > 0 ? 1 : 0, drawW, drawH, 2);
    }
    // What each drowned one was wearing when the river took it (hidden under hit flashes)
    if (hasSheet && this.type !== ZombieType.BOSS && this.hurtFlashTimer <= 0 && !this.isDead) {
      this.renderRelic(ctx, drawH);
    }
    // Mech 17-26: Kẻ Giáp — điểm yếu sau lưng (local -x = sau lưng): dấu
    // sáng vàng nhấp nháy để người chơi biết đánh vào đâu. Alpha sàn 0,3
    // (không xuống 0,1 như trước — lúc mờ nhất vẫn thấy được). Đặt ở nửa
    // sau thân (radius*0,55) chứ không ở mép ngoài (radius+4) — ở mép thì
    // nửa dấu ra ngoài nền tan, tương phản kém. Viền tối quanh dấu cộng để
    // nổi trên mọi nền (giáp xám, nền tan, nước). Ve SAU renderRelic (o
    // tren) de relic khong de len — relic phu vung giua than.
    if (this.type === ZombieType.SHELLBACK && !this.isDead) {
      const wp = 0.65 + 0.35 * Math.sin(this.animClock * 6);
      ctx.save();
      ctx.globalAlpha = wp;
      const wx = -Math.round(this.radius * 0.55);
      const wy = -Math.round(drawH * 0.55);
      ctx.fillStyle = '#2a1c10';
      ctx.fillRect(wx - 1, wy - 2, 7, 4);
      ctx.fillRect(wx, wy - 4, 3, 8);
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(wx, wy - 1, 5, 2);
      ctx.fillRect(wx + 1, wy - 3, 2, 6);
      ctx.fillStyle = '#ff5a3c';
      ctx.fillRect(wx + 2, wy - 1, 1, 2);
      ctx.restore();
    }
    // Mech 27-36: Kẻ Tái đang hồi thịt — dấu thập xanh lá nhấp nháy trên
    // ngực + thịt non mọc (2 đốm xanh nhạt ở vai) để người chơi thấy nó
    // đang hồi và phải dồn sát thương. Vẽ SAU renderRelic như điểm yếu
    // Kẻ Giáp (relic đè lên vùng giữa thân).
    if (this.type === ZombieType.REGROWER && this.regrowTimer > 0 && !this.isDead) {
      const rp = 0.6 + 0.4 * Math.sin(this.animClock * 8);
      ctx.save();
      ctx.globalAlpha = rp;
      const rx = 0;
      const ry = -Math.round(drawH * 0.5);
      ctx.fillStyle = '#2a1c10';
      ctx.fillRect(rx - 2, ry - 1, 4, 8);
      ctx.fillRect(rx - 4, ry + 1, 8, 4);
      ctx.fillStyle = '#a8e040';
      ctx.fillRect(rx - 1, ry, 2, 6);
      ctx.fillRect(rx - 3, ry + 2, 6, 2);
      ctx.fillStyle = '#eaffb0';
      ctx.fillRect(-Math.round(this.radius * 0.5), -Math.round(drawH * 0.3), 3, 3);
      ctx.fillRect(Math.round(this.radius * 0.4), -Math.round(drawH * 0.62), 3, 3);
      ctx.restore();
    }
    // Mech 27-36: Cá Sấu Chìm há miệng đớp — bụng hở (điểm yếu ×2): đốm
    // vàng nhấp nháy ở bụng dưới để người chơi biết bắn vào đâu, chỉ hiện
    // trong lúc windup (v3Mode 1). Vẽ SAU renderRelic như điểm yếu Kẻ Giáp.
    if (this.type === ZombieType.DROWNED_CROC && this.v3Mode === 1 && !this.isDead) {
      const bp = 0.65 + 0.35 * Math.sin(this.animClock * 10);
      ctx.save();
      ctx.globalAlpha = bp;
      const bx = 0;
      const by = -Math.round(drawH * 0.28);
      ctx.fillStyle = '#2a1c10';
      ctx.fillRect(bx - 9, by - 5, 18, 10);
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(bx - 7, by - 3, 14, 6);
      ctx.fillStyle = '#ff5a3c';
      ctx.fillRect(bx - 2, by - 3, 4, 6);
      ctx.restore();
    }
    ctx.restore();
    // Redraw-chars: vong hoi mau nhap nhay duoi chan MENDER — loai nay phai
    // nhan ra ngay de giet dau (ao choang + tui thuoc + vong). Ke co co healer
    // (bat ky loai nao) da co vong lon 130x70 rieng o game.ts.
    if (this.type === ZombieType.MENDER && !this.isDead) {
      const pulse = 0.35 + 0.2 * Math.sin(this.animClock * 6);
      ctx.save();
      ctx.translate(zx, zy);
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#a8e040';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -2, 26, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = pulse * 0.8;
      ctx.fillStyle = '#a8e040';
      const crossY = -drawH - 12 + Math.round(Math.sin(this.animClock * 6) * 2);
      ctx.fillRect(-1, crossY, 2, 6);
      ctx.fillRect(-3, crossY + 2, 6, 2);
      ctx.restore();
    }
    // Mech 27-36: Ma Nữ Sông đang khóc — 2 vòng sóng âm nở ra từ người nó
    // (bán kính tới 500 = tầm SỢ tăng), nhấp nháy theo nhịp khóc.
    if (this.type === ZombieType.WAILING_MAIDEN && this.v3Mode === 1 && !this.isDead) {
      const wp = 0.4 + 0.3 * Math.sin(this.animClock * 10);
      ctx.save();
      ctx.translate(zx, zy);
      ctx.globalAlpha = wp;
      ctx.strokeStyle = '#e8e0c8';
      ctx.lineWidth = 2;
      const wr = 30 + ((this.animClock * 60) % 60);
      ctx.beginPath();
      ctx.ellipse(0, -2, wr, Math.round(wr * 0.4), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = wp * 0.6;
      ctx.beginPath();
      ctx.ellipse(0, -2, Math.max(12, wr - 30), Math.max(5, Math.round((wr - 30) * 0.4)), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // V3: Ma Da — canh tay dai vươn ve phia nguoi choi luc dang vuon tay/keo.
    if (this.type === ZombieType.GRABBER && this.v3Mode > 0 && playerPos) {
      const ga = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
      const gl = this.v3Mode === 2 ? 56 : 44;
      ctx.save();
      ctx.translate(zx, zy);
      ctx.rotate(ga);
      ctx.fillStyle = '#8a9a72';
      ctx.fillRect(0, -3, gl, 6);
      ctx.fillStyle = '#5a6a48';
      ctx.fillRect(gl, -5, 8, 10);
      ctx.fillStyle = '#e8e0c8';
      ctx.fillRect(gl + 2, -4, 2, 3);
      ctx.fillRect(gl + 2, 1, 2, 3);
      ctx.restore();
    }
    // Adapted Người Chìm wear their adaptation: soaked (fire), mud-caked (shock), bark-plated (blast), silt-armoured (lead)
    if (this.adaptation !== 'NONE') {
      const col = { FIRE: '#6fb8d8', SHOCK: '#6b5338', BLAST: '#8a8a70', LEAD: '#4d3a29' }[this.adaptation];
      ctx.fillStyle = col;
      const top = -drawH + 8;
      for (let i = 0; i < 4; i++) {
        const dx = -10 + i * 6;
        const drip = this.adaptation === 'FIRE' ? (Math.floor(this.animClock * 6 + i) % 4) * 2 : 0;
        ctx.fillRect(dx, top + (i % 2) * 4 + drip, 4, this.adaptation === 'FIRE' ? 2 : 4);
      }
    }
    // Slick with oil: a black sheen running down the body, a rainbow glint on top
    if (this.oilTimer > 0) {
      const top = -drawH + 10;
      for (let i = 0; i < 3; i++) {
        const drip = (Math.floor(this.animClock * 4 + i * 1.7) % 5) * 2;
        ctx.fillStyle = '#0c0a10';
        ctx.fillRect(-8 + i * 6, top + 6 + drip, 2, 6);
      }
      ctx.fillStyle = Math.floor(this.animClock * 3) % 2 ? '#7ab8a0' : '#b87ac8';
      ctx.fillRect(-4, top + 6, 4, 2);
    }
    // Vong 17 — cai thien D: Nguoi Chim vua loi nuoc thi vet uot lap lanh tren nguoi
    if (this.wetTimer > 0 && this.oilTimer <= 0) {
      const wtop = -drawH + 10;
      ctx.fillStyle = Math.floor(this.animClock * 3) % 2 ? '#9fd8e8' : '#7ab8d8';
      for (let i = 0; i < 3; i++) {
        const wdrip = (Math.floor(this.animClock * 4 + i * 1.7) % 4) * 2;
        ctx.fillRect(-8 + i * 6, wtop + 4 + wdrip, 2, 5);
      }
    }
    // Người Chìm rise out of the river: submerged deeper while emerging, then wading
    // Troi len theo 3 nac ro rang (chi con dau -> ngang vai -> ca nguoi) thay vi chim dan deu
    const emStep = this.emergeTimer > 0 ? Math.ceil((this.emergeTimer / 1.2) * 3) : 0;
    const sub = Math.max(this.wadeDepth, emStep > 0 ? (emStep / 3) * drawH * 0.85 : 0);
    if (sub > 0) renderWadeOverlay(ctx, drawW * 0.3, Math.min(sub, drawH - 4), this.animClock, this.id);
    ctx.restore();

    if (!this.isDead && this.type !== ZombieType.BOSS && (this.health < this.maxHealth || this.type === ZombieType.TANK || this.affix !== 'NONE')) {
      // Roster 3: trùm mini thanh máu rộng 64 (sprite 128) thay vì 28.
      const barW = isMiniBossType(this.type) ? 64 : 28;
      const barH = 4;
      const barX = zx - Math.round(barW / 2);
      const barY = zy - drawH - 6;
      const hpPct = Math.max(0, this.health / this.maxHealth);

      ctx.fillStyle = '#060812';
      ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
      ctx.fillStyle = this.freezeTimer > 0 ? '#2de2e6' : hpPct > 0.45 ? '#64c496' : hpPct > 0.2 ? '#ffb838' : '#d94a38';
      ctx.fillRect(barX, barY, Math.round(barW * hpPct * 0.5) * 2, barH);
    }
  }

  /**
   * Night visibility, drawn AFTER the lighting pass so the dark does not swallow it: a faint
   * cold rim-light lifting the silhouette off the black water, plus two small eye glints.
   * Deliberately dim — the drowned stay scary, just no longer invisible. Bosses already
   * carry their own light (and folk bosses their own rendering), so both skip this. A far
   * stalker keeps its stealth: no glow until it is close enough to spot anyway.
   */
  renderNightGlow(ctx: CanvasRenderingContext2D, assets: GameAssets | undefined, playerPos?: { x: number; y: number }, bloodMoon: boolean = false) {
    if (this.isDead || this.folk || this.submerged || this.type === ZombieType.BOSS) return;
    if ((this.type === ZombieType.STALKER || this.type === ZombieType.WISP) && playerPos && Math.hypot(playerPos.x - this.x, playerPos.y - this.y) > 230) return;
    const pSheet = assets?.getPixelZombieSheet(this.type, this.bossVariant);
    const drawH = (pSheet?.frameH ?? 28) * (pSheet?.tints ? 1 : 2);
    const facingLeft = Math.cos(this.angle) < 0;
    // Mat dem + dinh dau do tu sprite v2 (bang ZOMBIE_NIGHT_EYES): tam mat + ymin bbox, toa do frame 64x64.
    // Doi sang toa do cuc bo (goc 0,0 = chan, frame ve tu -drawH+2); +x huong ve phia nguoi choi sau flip.
    const nightEyes = ZOMBIE_NIGHT_EYES[this.type] ?? ZOMBIE_NIGHT_EYES[ZombieType.WALKER];
    const drawW = (pSheet?.frameW ?? 28) * (pSheet?.tints ? 1 : 2);
    // BLINDER co eyes rong: chi ve halo, khong ve mat/vien sang.
    // Roster 3: WAILING_MAIDEN chi co 1 mat S — chap nhan >=1 mat (truoc
    // day >=2); headCx/headBarW tinh tu min/max mat (2 mat thi giong cu).
    const hasEyes = nightEyes.eyes.length >= 1;
    const eyes: [number, number][] = hasEyes
      ? nightEyes.eyes.map(([fx, fy]) => [fx - drawW / 2 - 2, -drawH + 2 + fy - 2] as [number, number])
      : [];
    const eyeXs = nightEyes.eyes.map(([fx]) => fx);
    const headCx = hasEyes ? (Math.min(...eyeXs) + Math.max(...eyeXs)) / 2 - drawW / 2 : 0;
    const headBarW = hasEyes ? Math.max(...eyeXs) - Math.min(...eyeXs) + 12 : 0;
    const headTopY = -drawH + nightEyes.top;
    ctx.save();
    ctx.translate(snapWorldPx(this.x), snapWorldPx(this.y));
    if (facingLeft) ctx.scale(-1, 1);
    ctx.globalCompositeOperation = 'lighter';
    // Audit 6.3: halo bake san, ve bang drawImage (truoc day 1-2 gradient moi con moi khung)
    const haloR = drawH * 1.05;
    ctx.drawImage(haloSprite('night', 64, [[0, 'rgba(190, 225, 200, 0.22)'], [1, 'rgba(190, 225, 200, 0)']]), -haloR, -drawH * 0.45 - haloR, haloR * 2, haloR * 2);
    if (bloodMoon) {
      ctx.drawImage(haloSprite('night-blood', 64, [[0, 'rgba(255, 60, 40, 0.24)'], [1, 'rgba(255, 60, 40, 0)']]), -haloR, -drawH * 0.45 - haloR, haloR * 2, haloR * 2);
    }
    // Audit5 B#10: mat TO hon (6x4, cu 4x3) + ma mau theo loai; rim-light cung mau loai
    const eyeColor = bloodMoon ? '#ff5a3c' : (NIGHT_EYE_COLOR[this.type] ?? '#eaffb0');
    ctx.fillStyle = eyeColor;
    // Rim-light: duong sang mo tren dinh dau/vai, tach silhouette khoi nen nuoc toi — neo theo dinh dau do that
    // Audit-scene2x 4b: giam alpha (0,5 -> 0,3) — 'lighter' tren nen toi
    // lam vach trang choi nhu vet UI; giu do day de van tach dang dem.
    ctx.globalAlpha = 0.3;
    ctx.fillRect(Math.round(headCx - headBarW / 2), headTopY, Math.round(headBarW), 2);
    // G1-07: 4 loai toi mau nhat (WALKER/DIVER/RUNNER/CLIMBER) them vien sang mau
    // loai day hon 1px o dau + 1 dai o vai, de ban dem van phan biet duoc nhau.
    // R-B#7: day them 1px nua (dau 3 -> 4px, vai 2 -> 3px) — vien cu mo qua,
    // nhin dem chi thay mat, khong phan duoc dang.
    // Audit-scene2x 4b: GIU do day 4px/3px (check G1-07 khang dinh + can phan
    // biet loai dem), chi giam alpha dau 0,65 -> 0,45, vai 0,65 -> 0,35.
    if (
      this.type === ZombieType.WALKER ||
      this.type === ZombieType.DIVER ||
      this.type === ZombieType.RUNNER ||
      this.type === ZombieType.CLIMBER
    ) {
      ctx.globalAlpha = 0.45;
      ctx.fillRect(Math.round(headCx - headBarW / 2), headTopY, Math.round(headBarW), 4);
      ctx.globalAlpha = 0.35;
      ctx.fillRect(Math.round(headCx - headBarW / 2), headTopY + 12, Math.round(headBarW), 3);
    }
    ctx.globalAlpha = 1;
    // Redraw-chars: tach 2 o glow ra 3px (cu 1px) — 'lighter' + halo lam
    // khe 1px bi lap kin, ban dem nhin thanh 1 vach (Climber). Dich tam
    // mat: mat trai −1, mat phai +1 truoc khi ve; o ve van 6x4 loi trang.
    const eyesSep = eyes.map(([ex, ey], i) => [i === 0 ? ex - 1 : ex + 1, ey] as [number, number]);
    for (const [ex, ey] of eyesSep) {
      ctx.fillStyle = eyeColor;
      ctx.fillRect(ex - 1, ey, 6, 4);
      ctx.fillStyle = '#f0f0e0';
      ctx.fillRect(ex, ey + 1, 3, 2);
    }
    // Affix tinh anh: ve lai overlay SAU lop sang (cung co che 'lighter' nhu
    // halo/rim/mat o tren). Overlay trong render() bi lop toi nhan chim:
    // dem ambientDarkness 0.64 -> tia dien/lua/giap/suong chi con ~1/3 do
    // sang, 4 affix nhin giong nhau o 1x. Ve lai o day (chi chay khi
    // terrain.isNight — renderNightGlows chi goi luc dem) de affix nao
    // cung doc duoc: SHOCK cyan, BLAZING cam, ARMORED thep trang, VAMPIRIC
    // tim/do. Khong doi balance/luat — chi them anh sang. Alpha 0.65
    // (QA N4 2026-12-03: tang tu 0.55 vi ARMORED doc kem nhat dem; truoc day
    // mock offline top20 lum 61-66 -> 175-197); chinh 0.45-0.75 neu muon
    // nhe/nang hon. Luu y: khong co lungeX/squash nhu render()
    // nen glow co the lech 1-4px trong 0,1s luc zombie lao danh — chap nhan.
    if (this.affix !== 'NONE') {
      const affixSheet = assets?.getPixelAffixSheet(this.type, this.affix);
      if (affixSheet && GameAssets.isReady(affixSheet.img)) {
        ctx.globalAlpha = 0.65;
        GameAssets.drawSheetFrameBottomAnchored(ctx, affixSheet, this.attackAnimTimer > 0 ? 1 : 0, drawW, drawH, 2);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }

  /** Draws vertically flipped 1:1 pixel reflection anchored at feet for Kingdom Two Crowns water surface */
  renderReflection(ctx: CanvasRenderingContext2D, assets?: GameAssets) {
    if (this.isDead || this.submerged) return;
    const pSheet = assets?.getPixelZombieSheet(this.type, this.bossVariant);
    if (!pSheet || !GameAssets.isReady(pSheet.img)) return;
    const facingLeft = Math.cos(this.angle) < 0;
    // Boss redraw-chars: phan chieu cung co voi than (sheet 128 ve 128).
    // Roster 3: 6 trum mini cung sheet 128.
    const bossDrawScale = (this.type === ZombieType.BOSS || isMiniBossType(this.type)) ? ((pSheet?.frameW ?? 64) >= 128 ? 1 : 2) : 1;
    const drawW = pSheet.frameW * (pSheet.tints ? 1 : 2) * bossDrawScale;
    const drawH = pSheet.frameH * (pSheet.tints ? 1 : 2) * bossDrawScale;
    const frame = this.zombieFrameIndex();

    ctx.save();
    ctx.translate(snapWorldPx(this.x), snapWorldPx(this.y + 4));
    ctx.scale(facingLeft ? -1 : 1, -1);
    GameAssets.drawSheetFrameBottomAnchored(ctx, pSheet, frame, drawW, drawH, 2);
    ctx.restore();
  }
}

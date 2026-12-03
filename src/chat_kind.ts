// Phan loai tin nhan cho o chat thong bao ben trai (Fix text chat box).
// 3 loai that trong code: SU KIEN (the gioi/dem dien ra — mua, trang, le hoi,
// khach ghe tham, sinh vat la...), THUONG (tin chinh la duoc tien/Hon/ngoc/
// tuoc hieu), HE THONG (save, canh bao, mo khoa, con lai). Tab "TAT CA" giu
// du lich su; moi tab con hien so tin chua doc cua loai do.
// Toi da 3 loai + TAT CA = 4 tab (user dan: dung chia vun qua).
export type ChatKind = 'event' | 'reward' | 'system';
export type ChatTab = ChatKind | 'all';

export const CHAT_TABS: { id: ChatTab; label: string }[] = [
  { id: 'all', label: 'TẤT CẢ' },
  { id: 'event', label: 'SỰ KIỆN' },
  { id: 'reward', label: 'THƯỞNG' },
  { id: 'system', label: 'HỆ THỐNG' },
];

// Thuong: tin chinh la duoc tien/Hon/ngoc/tuoc hieu. Hep co y — cac tin su
// kien van hay nhac tien ("ban lua kho duoc $20", "thang cuoc $50" trong tin
// dua ghe) nhung diem chinh cua chung la su kien, khong phai khoan thu.
const REWARD_RE =
  /thắng cược|tước hiệu|được \+\d+ hồn|qua đêm an toàn|được thưởng|nhận được|bán được \$\d+|thu về \$\d+|\+ ?\d+ ngọc trai|huy hiệu mới|\+\$\d+|đào trúng[^$]*\$\d+/i;

// Su kien: the gioi/dem dien ra. "dem" tran khong dung (nhieu tin he thong
// cung nhac dem) — chi dung cum cu the cua tieu de su kien. Ghe/ganh chi bat
// cac ghe that (ghe ngo/cho/ve chai/thu mua/lang/xom/don/hat, ganh hat/roi)
// — "ghe " tran bat ca ten nguoi choi "ANH TU GHE". "Muc sua bao —" bat tin
// sinh vat xuat hien (de/chuon chuon/buom...); canh bao cho dung dau ":"
// ("Muc sua bao: Co quai toi gan lang!") nen van o HE THONG. "dinh" bat cac
// tin o san lang. "gia dinh" bat tin cuu gia dinh (truoc day trung qua "dinh").
const EVENT_RE =
  /mùa |chập tối|đêm xuống|đêm rằm|trăng rằm|trăng máu|bóng trăng|nửa đêm|đêm hội|vua ma|quẻ|phước|mẹ nước|bão|sương mù|triều cường|nước ròng|cồn cát|bãi vàng|bãi bồi|chợ phiên|gánh hát|gánh rối|đội lân|đờn ca|hoa đăng|đua ghe|ghe ngo|ghe chợ|ghe ve chai|ghe thu mua|ghe làng|ghe xóm|ghe đờn|ghe hát|rùa vàng|trâu|nghé|yến về|sao băng|hội ma|ma lai|rắn hổ|thầy lang|ông táo|khai hạ|cầu khỉ|đền giữa hồ|vũng nước|rối nước|cúng sao|bà đồ|lạc đường|trốn đi chơi|chiều xuống|trưa nước ròng|hôm nay|đài trong làng|mai là đêm|sân làng|gia đình|mực sủa báo —/i;

export function classifyChatKind(text: string): ChatKind {
  if (REWARD_RE.test(text)) return 'reward';
  if (EVENT_RE.test(text)) return 'event';
  return 'system';
}

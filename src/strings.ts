// Audit 10.10: bang chuoi UI tieng Viet dung trong game.ts — sua text o 1 cho.
// Chi gom chuoi tinh (khong noi bien); chuoi co ${} van o cho dung vi can
// gia tri chay. Chuoi "DOI MUA SAU..." da bo khoi dai HUD o cum 7 (4.7) nen
// khong dua vao day nua; chuoi nao khong con dung thi khong gom.
export const STRINGS = {
  /** Goi y nghi khi bo song tam yen (dem). */
  REST_HINT_CALM: 'Bờ sông tạm yên — ráng giữ làng tới sáng',
  /** Goi y nghi khi nuoc rong, bai bun lo ra. */
  REST_HINT_LOW_TIDE: 'Nước đang ròng, bãi bùn lộ ra — đi tìm đồ thôi',
  /** Goi y nghi ban ngay binh thuong. */
  REST_HINT_DAY: 'Tranh thủ trời sáng: đi dò, cứu người, thắp đèn. 18:30 trời tối.',
  /** Nut nghi toi chieu tren HUD. */
  REST_BUTTON: 'NGHỈ TỚI CHIỀU [Enter]',
  /** Prompt dat do bat ca (1 tre). */
  PROMPT_FISH_TRAP_SET: 'ĐẶT ĐÓ BẮT CÁ (1 tre, sáng thu cá)',
  /** Prompt do da dat, cho sang thu ca. */
  PROMPT_FISH_TRAP_WAITING: 'CÁI ĐÓ ĐANG ĐẶT (sáng ra thu cá)',
  /** Prompt soi ech dem mua. */
  PROMPT_FROG: 'SOI ẾCH (đói thì nướng ăn +15 bụng, không thì bán $6)',
  /** Prompt bat cua dong. */
  PROMPT_CRAB: 'BẮT CUA ĐỒNG (bán $5/con, coi chừng kẹp càng)',
  /** Prompt vot muc ong. */
  PROMPT_SQUID: 'VỚT MỰC ỐNG (bán $15/con)',
  /** Prompt thu bay thoi loi. */
  PROMPT_MUD_TRAP_COLLECT: 'THU BẪY THÒI LÒI (2–3 con — nướng ăn +20 bụng, bán $8/con)',
  /** Prompt hai la dua nuoc da lon. */
  PROMPT_NIPA_HARVEST: 'HÁI LÁ DỪA NƯỚC (2 tàu lá — lợp mái dột không tốn tre)',
  /** Prompt cung ca ong (du 2 ca + $10). */
  PROMPT_CA_ONG: 'CÚNG CÁ ÔNG (2 cá + $10 — đêm nay Thuồng Luồng không trồi lên, ghe hàng ghé thêm)',
  /** Prompt cung ca ong (thieu do). */
  PROMPT_CA_ONG_NEED: 'CÚNG CÁ ÔNG CẦN 2 CÁ + $10',
  /** Tieu de the chuong (hoang hon/binh minh/mo chuong). */
  CHAPTER_CARD_TITLE: 'MÙA NƯỚC ĐEN',
  /** Nhan man ket game (qua chuong 3). */
  ENDING_BADGE: 'MÙA NƯỚC ĐEN · HẾT',
  /** Tieu de man ket game. */
  ENDING_TITLE: 'NƯỚC CÓ NGUỒN',
  /** Nhan dem o man ket / man game-over co story. */
  ENDING_WAVE_LABEL: 'ĐÊM ĐÃ QUA',
  /** Nhan so quai ha o man ket / man game-over co story. */
  ENDING_KILLS_LABEL: 'NGƯỜI CHÌM ĐÃ HẠ',
  /** Nut choi lai o man ket game. */
  ENDING_PLAY_LABEL: 'ĐI LẠI TỪ BẾN ĐẦU NGUỒN',
} as const;

export type StringKey = keyof typeof STRINGS;

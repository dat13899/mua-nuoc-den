// Cấp độ & thuộc tính (Sinh tồn vô tận): kills, nights and rescues give experience; every level brings
// 3 points to put into one of twelve attributes, each nudging a different part of how you play.
// Game reads the totals through the getters; nothing here touches the world.

export type Attr = 'THE' | 'BEN' | 'NHANH' | 'MANH' | 'NGAM' | 'LANH' | 'HIEM' | 'HUT' | 'GAN' | 'HOI' | 'SONG' | 'LOC';

export const ATTRS: { key: Attr; name: string; per: string; max: number }[] = [
  { key: 'THE', name: 'Thể lực', per: '+12 máu tối đa', max: 20 },
  { key: 'BEN', name: 'Sức bền', per: '+10 áo tơi tối đa, bụng đói chậm 4%', max: 15 },
  { key: 'NHANH', name: 'Nhanh nhẹn', per: '+3% tốc chạy, lướt hồi nhanh 4%', max: 15 },
  { key: 'MANH', name: 'Sức mạnh', per: '+5% sát thương súng, +10% dao rựa', max: 20 },
  { key: 'NGAM', name: 'Tay ngắm', per: '−6% độ tản, nở tâm chậm hơn', max: 10 },
  { key: 'LANH', name: 'Lanh tay', per: '+6% tốc thay đạn, +3% tốc bắn', max: 15 },
  { key: 'HIEM', name: 'Hiểm', per: '+3% chí mạng, +8% sát thương chí mạng', max: 15 },
  { key: 'HUT', name: 'Khát máu', per: 'Hạ một con hồi 1 máu', max: 10 },
  { key: 'GAN', name: 'Gan dạ', per: 'Nỗi sợ lên chậm 7%', max: 10 },
  { key: 'HOI', name: 'Hồi sức', per: 'Tự hồi 0.2 máu mỗi giây', max: 10 },
  { key: 'SONG', name: 'Sông nước', per: '+5% tốc lội nước, ma da nắm ngắn hơn', max: 8 },
  { key: 'LOC', name: 'Lộc', per: '+6% tiền nhặt được', max: 15 },
];

export class Character {
  level = 1;
  xp = 0;
  points = 0;
  attrs: Record<Attr, number> = { THE: 0, BEN: 0, NHANH: 0, MANH: 0, NGAM: 0, LANH: 0, HIEM: 0, HUT: 0, GAN: 0, HOI: 0, SONG: 0, LOC: 0 };

  get need() {
    return 60 + this.level * 45;
  }

  /** Returns how many levels were gained */
  gain(n: number): number {
    this.xp += n;
    let up = 0;
    while (this.xp >= this.need) {
      this.xp -= this.need;
      this.level++;
      this.points += 3;
      up++;
    }
    return up;
  }

  canRaise(k: Attr) {
    return this.points > 0 && this.attrs[k] < ATTRS.find((a) => a.key === k)!.max;
  }

  raise(k: Attr): boolean {
    if (!this.canRaise(k)) return false;
    this.points--;
    this.attrs[k]++;
    return true;
  }
}

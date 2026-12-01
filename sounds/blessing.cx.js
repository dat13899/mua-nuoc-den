// R-C#1: sting chon phuoc/nguyen dem — thiet ke bang chirp, cai dat trong
// src/audio.ts (playBlessingSting) bang Web Audio theo dung not/nhip nay.
// Game tong hop am thanh bang code, khong load file WAV — file nay la tai
// lieu thiet ke + de nghe thu bang `CHIRP serve sounds/blessing.cx.js`.
// Phuoc: arpeggio len Do truong C5-E5-G5-C6 (sang, len = duoc loi).
// Nguyen: di xuong A3-F3-D3-A2 + thump tram (toi, xuong = mat hai).
// Muc peak: -6..-12 dBFS nhu cac sting khac (levelUp -6,98, victory -5,26).

// Phuoc dem: 4 not triangle di len, cach nhau 0,09s + pad sine C5 nhe.
sfx("blessing", { vol: 0.45 },
  tone({ wave: "triangle", freq: "C5", dur: 0.16, env: [0.001, 0.05, 0.6, 0.1] }),
  at(0.09, tone({ wave: "triangle", freq: "E5", dur: 0.16, env: [0.001, 0.05, 0.6, 0.1] })),
  at(0.18, tone({ wave: "triangle", freq: "G5", dur: 0.16, env: [0.001, 0.05, 0.6, 0.1] })),
  at(0.27, tone({ wave: "triangle", freq: "C6", dur: 0.34, env: [0.001, 0.08, 0.6, 0.24] })),
  at(0.27, tone({ wave: "sine", freq: "C5", dur: 0.6, env: [0.01, 0.1, 0.4, 0.4], vol: 0.3 })))

// Nguyen dem: 4 not sine di xuong, cach nhau 0,14s + thump tram 110->55 Hz.
// R-C#1: vol 0,45 -> 0,3 (ban dau peak -2,63 dBFS, qua to so voi muc -6..-12).
sfx("curse", { vol: 0.3 },
  tone({ wave: "sine", freq: "A3", dur: 0.3, env: [0.005, 0.1, 0.6, 0.18] }),
  at(0.14, tone({ wave: "sine", freq: "F3", dur: 0.3, env: [0.005, 0.1, 0.6, 0.18] })),
  at(0.28, tone({ wave: "sine", freq: "D3", dur: 0.3, env: [0.005, 0.1, 0.6, 0.18] })),
  at(0.42, tone({ wave: "sine", freq: "A2", dur: 0.5, env: [0.005, 0.12, 0.6, 0.34] })),
  tone({ wave: "sine", freq: 110, to: 55, dur: 0.5, env: [0.002, 0.15, 0.5, 0.3], vol: 0.45 }))

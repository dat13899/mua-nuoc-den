// Polish P1 — SFX nau an + nhat trung rieng (thiet ke bang chirp, cai dat
// trong src/audio.ts: playCookSizzle / playEggPickup bang Web Audio theo
// dung not/nhip nay). Game tong hop am thanh bang code, khong load file
// WAV — file nay la tai lieu thiet ke + de nghe thu bang
// `CHIRP serve sounds/polish_p1.cx.js` (CHIRP = node
// ~/workspace/custom-skills/chirp/vendor/chirp/bin/chirp.js).
// Muc peak: -6..-12 dBFS nhu cac SFX khac (playCoin/playHarvest khoang
// -13..-6; playEat chirp -7 dBFS). Nau an truoc day dung chung
// playAchievement, nhat trung dung chung playPickup (playCoin).

// Nau an xong: xeo tren bep — lop noise hong LP quet 5000->1500 Hz trong
// 0,9s + 5 tieng tach lanh (bandpass ~2600 Hz) + 1 not "ting" nhe E6 bao
// mon xong (khong dung arpeggio nhu playAchievement nua).
// V1 peak -21,81 dBFS: lop xeo qua mo (vol 0,3) — V2 tang bed 0,85 +
// sfx vol 0,6, giam ting 0,22 -> 0,15 de xeo lam chu, muc dich ~-10 dBFS.
sfx("cook_sizzle", { vol: 0.6 },
  noise({ color: "pink", dur: 0.9, env: [0.02, 0.15, 0.85, 0.55], filter: { type: "lp", from: 5000, to: 1500 }, vol: 0.85 }),
  at(0.08, noise({ color: "white", dur: 0.03, filter: { type: "bp", cutoff: 2600, q: 2 }, vol: 0.3 })),
  at(0.22, noise({ color: "white", dur: 0.03, filter: { type: "bp", cutoff: 2900, q: 2 }, vol: 0.3 })),
  at(0.41, noise({ color: "white", dur: 0.03, filter: { type: "bp", cutoff: 2400, q: 2 }, vol: 0.3 })),
  at(0.58, noise({ color: "white", dur: 0.03, filter: { type: "bp", cutoff: 3100, q: 2 }, vol: 0.3 })),
  at(0.74, noise({ color: "white", dur: 0.03, filter: { type: "bp", cutoff: 2700, q: 2 }, vol: 0.3 })),
  at(0.85, tone({ wave: "triangle", freq: "E6", dur: 0.3, env: [0.001, 0.05, 0.6, 0.24], vol: 0.15 })))

// Nhat trung: 1 tieng "cop" tram nhe (sine 340->150 Hz, 0,08s) + 2 tieng
// chim chich (sine glide 2800->3600 va 3200->3900 Hz) — phan biet voi
// tieng tien playCoin (arpeggio 660/880/1320) va tieng gat playHarvest.
sfx("egg_pickup", { vol: 0.45 },
  tone({ wave: "sine", freq: 340, to: 150, dur: 0.08, env: [0.001, 0.03, 0.6, 0.04], vol: 0.5 }),
  tone({ wave: "square", freq: 1250, dur: 0.03, env: [0.001, 0.01, 0.6, 0.015], vol: 0.15 }),
  at(0.09, tone({ wave: "sine", freq: 2800, to: 3600, dur: 0.07, env: [0.001, 0.03, 0.6, 0.03], vol: 0.2 })),
  at(0.18, tone({ wave: "sine", freq: 3200, to: 3900, dur: 0.07, env: [0.001, 0.03, 0.6, 0.03], vol: 0.18 })))

# SIM PHASE 0 — VŨ KHÍ ROGUELITE HƯỚNG C
# Nguồn số gốc: src/weapons.ts (import trực tiếp), src/spawner.ts + src/rogue_night.ts
# (số quái/đêm, hệ số máu), src/zombie.ts (HP quái). Chí mạng mặc định 8% ×1,85 (×1,068).
# DPS bền = đã tính nạp đạn. DPS đơn = 1 mục tiêu; DPS bầy = quái thành cụm (xuyên/nhảy/AoE có tác dụng).
# Các hệ nhân khác (perk/kỹ năng/meta/Ấn/phước) GIỮ NGUYÊN như hiện tại — §2 sim KHÔNG tính, §2b tính riêng.

## §1 DPS bền từng khung, Lv1–Lv5 (đường thuần A / B / C + hỗn hợp A-B-A-B)

### Lục Cũ — Lv1 đơn 123 (bầy 123)
   A   Lv2 đơn 154 (×1.25) / bầy 123 (×1.00) | Lv3 đơn 177 (×1.44) / bầy 123 (×1.00) | Lv4 đơn 212 (×1.73) / bầy 148 (×1.20) | Lv5 đơn 286 (×2.33) / bầy 148 (×1.20)
   B   Lv2 đơn 154 (×1.25) / bầy 123 (×1.00) | Lv3 đơn 184 (×1.50) / bầy 123 (×1.00) | Lv4 đơn 204 (×1.66) / bầy 109 (×0.88) | Lv5 đơn 265 (×2.16) / bầy 109 (×0.88)
   C   Lv2 đơn 144 (×1.17) / bầy 144 (×1.17) | Lv3 đơn 182 (×1.48) / bầy 182 (×1.48) | Lv4 đơn 217 (×1.76) / bầy 217 (×1.76) | Lv5 đơn 301 (×2.45) / bầy 301 (×2.45)
  MIX  Lv2 đơn 154 (×1.25) / bầy 123 (×1.00) | Lv3 đơn 184 (×1.50) / bầy 123 (×1.00) | Lv4 đơn 221 (×1.80) / bầy 148 (×1.20) | Lv5 đơn 288 (×2.34) / bầy 148 (×1.20)
### Hoa Cải — Lv1 đơn 188 (bầy 188)
   A   Lv2 đơn 197 (×1.05) / bầy 234 (×1.25) | Lv3 đơn 207 (×1.10) / bầy 281 (×1.50) | Lv4 đơn 227 (×1.21) / bầy 337 (×1.80) | Lv5 đơn 250 (×1.33) / bầy 439 (×2.34)
   B   Lv2 đơn 225 (×1.20) / bầy 225 (×1.20) | Lv3 đơn 259 (×1.38) / bầy 281 (×1.50) | Lv4 đơn 311 (×1.66) / bầy 337 (×1.80) | Lv5 đơn 388 (×2.07) / bầy 439 (×2.34)
   C   Lv2 đơn 219 (×1.17) / bầy 219 (×1.17) | Lv3 đơn 239 (×1.27) / bầy 239 (×1.27) | Lv4 đơn 281 (×1.50) / bầy 281 (×1.50) | Lv5 đơn 391 (×2.09) / bầy 391 (×2.09)
  MIX  Lv2 đơn 197 (×1.05) / bầy 234 (×1.25) | Lv3 đơn 226 (×1.21) / bầy 293 (×1.56) | Lv4 đơn 249 (×1.33) / bầy 352 (×1.88) | Lv5 đơn 311 (×1.66) / bầy 457 (×2.44)
### Súng Trường — Lv1 đơn 253 (bầy 253)
   A   Lv2 đơn 253 (×1.00) / bầy 341 (×1.35) | Lv3 đơn 253 (×1.00) / bầy 426 (×1.69) | Lv4 đơn 253 (×1.00) / bầy 512 (×2.02) | Lv5 đơn 265 (×1.05) / bầy 640 (×2.53)
   B   Lv2 đơn 300 (×1.19) / bầy 300 (×1.19) | Lv3 đơn 348 (×1.38) / bầy 348 (×1.38) | Lv4 đơn 448 (×1.77) / bầy 448 (×1.77) | Lv5 đơn 605 (×2.39) / bầy 550 (×2.18)
   C   Lv2 đơn 270 (×1.07) / bầy 235 (×0.93) | Lv3 đơn 367 (×1.45) / bầy 266 (×1.05) | Lv4 đơn 495 (×1.96) / bầy 299 (×1.18) | Lv5 đơn 619 (×2.45) / bầy 389 (×1.54)
  MIX  Lv2 đơn 253 (×1.00) / bầy 341 (×1.35) | Lv3 đơn 285 (×1.13) / bầy 385 (×1.52) | Lv4 đơn 285 (×1.13) / bầy 462 (×1.83) | Lv5 đơn 369 (×1.46) / bầy 543 (×2.15)
### M79 — Lv1 đơn 138 (bầy 138)
   A   Lv2 đơn 159 (×1.15) / bầy 179 (×1.30) | Lv3 đơn 175 (×1.26) / bầy 224 (×1.63) | Lv4 đơn 201 (×1.45) / bầy 280 (×2.03) | Lv5 đơn 241 (×1.75) / bầy 364 (×2.64)
   B   Lv2 đơn 166 (×1.20) / bầy 173 (×1.25) | Lv3 đơn 199 (×1.44) / bầy 207 (×1.50) | Lv4 đơn 238 (×1.73) / bầy 248 (×1.80) | Lv5 đơn 298 (×2.16) / bầy 323 (×2.34)
   C   Lv2 đơn 153 (×1.11) / bầy 153 (×1.11) | Lv3 đơn 167 (×1.21) / bầy 167 (×1.21) | Lv4 đơn 221 (×1.60) / bầy 221 (×1.60) | Lv5 đơn 290 (×2.10) / bầy 290 (×2.10)
  MIX  Lv2 đơn 159 (×1.15) / bầy 179 (×1.30) | Lv3 đơn 190 (×1.38) / bầy 215 (×1.56) | Lv4 đơn 219 (×1.59) / bầy 269 (×1.95) | Lv5 đơn 274 (×1.98) / bầy 350 (×2.54)
### Phun Dầu — Lv1 đơn 220 (bầy 220)
   A   Lv2 đơn 252 (×1.15) / bầy 274 (×1.25) | Lv3 đơn 290 (×1.32) / bầy 329 (×1.50) | Lv4 đơn 334 (×1.52) / bầy 395 (×1.80) | Lv5 đơn 417 (×1.90) / bầy 514 (×2.34)
   B   Lv2 đơn 263 (×1.20) / bầy 285 (×1.30) | Lv3 đơn 303 (×1.38) / bầy 357 (×1.63) | Lv4 đơn 364 (×1.66) / bầy 446 (×2.03) | Lv5 đơn 454 (×2.07) / bầy 580 (×2.64)
   C   Lv2 đơn 252 (×1.15) / bầy 242 (×1.10) | Lv3 đơn 290 (×1.32) / bầy 266 (×1.21) | Lv4 đơn 367 (×1.67) / bầy 292 (×1.33) | Lv5 đơn 507 (×2.31) / bầy 336 (×1.53)
  MIX  Lv2 đơn 252 (×1.15) / bầy 274 (×1.25) | Lv3 đơn 290 (×1.32) / bầy 343 (×1.56) | Lv4 đơn 334 (×1.52) / bầy 412 (×1.88) | Lv5 đơn 417 (×1.90) / bầy 535 (×2.44)
### Súng Sét — Lv1 đơn 178 (bầy 178)
   A   Lv2 đơn 178 (×1.00) / bầy 231 (×1.30) | Lv3 đơn 187 (×1.05) / bầy 289 (×1.62) | Lv4 đơn 196 (×1.10) / bầy 347 (×1.95) | Lv5 đơn 216 (×1.21) / bầy 434 (×2.44)
   B   Lv2 đơn 213 (×1.20) / bầy 205 (×1.15) | Lv3 đơn 267 (×1.50) / bầy 235 (×1.32) | Lv4 đơn 294 (×1.65) / bầy 306 (×1.72) | Lv5 đơn 382 (×2.15) / bầy 398 (×2.24)
   C   Lv2 đơn 222 (×1.25) / bầy 178 (×1.00) | Lv3 đơn 267 (×1.50) / bầy 178 (×1.00) | Lv4 đơn 320 (×1.80) / bầy 178 (×1.00) | Lv5 đơn 416 (×2.34) / bầy 213 (×1.20)
  MIX  Lv2 đơn 178 (×1.00) / bầy 231 (×1.30) | Lv3 đơn 222 (×1.25) / bầy 266 (×1.49) | Lv4 đơn 234 (×1.31) / bầy 319 (×1.79) | Lv5 đơn 304 (×1.71) / bầy 415 (×2.33)
### Bắn Cá — Lv1 đơn 272 (bầy 272)
   A   Lv2 đơn 272 (×1.00) / bầy 327 (×1.20) | Lv3 đơn 272 (×1.00) / bầy 359 (×1.32) | Lv4 đơn 286 (×1.05) / bầy 359 (×1.32) | Lv5 đơn 300 (×1.10) / bầy 431 (×1.58)
   B   Lv2 đơn 340 (×1.25) / bầy 340 (×1.25) | Lv3 đơn 408 (×1.50) / bầy 408 (×1.50) | Lv4 đơn 469 (×1.72) / bầy 469 (×1.72) | Lv5 đơn 587 (×2.16) / bầy 587 (×2.16)
   C   Lv2 đơn 354 (×1.30) / bầy 272 (×1.00) | Lv3 đơn 424 (×1.56) / bầy 272 (×1.00) | Lv4 đơn 509 (×1.87) / bầy 272 (×1.00) | Lv5 đơn 688 (×2.53) / bầy 272 (×1.00)
  MIX  Lv2 đơn 272 (×1.00) / bầy 327 (×1.20) | Lv3 đơn 327 (×1.20) / bầy 392 (×1.44) | Lv4 đơn 343 (×1.26) / bầy 392 (×1.44) | Lv5 đơn 429 (×1.57) / bầy 490 (×1.80)
### Súng Máy — Lv1 đơn 344 (bầy 344)
   A   Lv2 đơn 396 (×1.15) / bầy 448 (×1.30) | Lv3 đơn 436 (×1.26) / bầy 560 (×1.63) | Lv4 đơn 501 (×1.45) / bầy 700 (×2.03) | Lv5 đơn 601 (×1.75) / bầy 909 (×2.64)
   B   Lv2 đơn 402 (×1.17) / bầy 402 (×1.17) | Lv3 đơn 502 (×1.46) / bầy 502 (×1.46) | Lv4 đơn 591 (×1.72) / bầy 591 (×1.72) | Lv5 đơn 755 (×2.19) / bầy 755 (×2.19)
   C   Lv2 đơn 399 (×1.16) / bầy 399 (×1.16) | Lv3 đơn 461 (×1.34) / bầy 461 (×1.34) | Lv4 đơn 543 (×1.58) / bầy 543 (×1.58) | Lv5 đơn 793 (×2.30) / bầy 793 (×2.30)
  MIX  Lv2 đơn 396 (×1.15) / bầy 448 (×1.30) | Lv3 đơn 526 (×1.53) / bầy 594 (×1.73) | Lv4 đơn 605 (×1.76) / bầy 743 (×2.16) | Lv5 đơn 784 (×2.28) / bầy 963 (×2.80)
### Săn Đêm — Lv1 đơn 295 (bầy 295)
   A   Lv2 đơn 367 (×1.24) / bầy 333 (×1.13) | Lv3 đơn 445 (×1.51) / bầy 385 (×1.30) | Lv4 đơn 537 (×1.82) / bầy 423 (×1.43) | Lv5 đơn 698 (×2.36) / bầy 423 (×1.43)
   B   Lv2 đơn 340 (×1.15) / bầy 369 (×1.25) | Lv3 đơn 391 (×1.32) / bầy 443 (×1.50) | Lv4 đơn 469 (×1.59) / bầy 554 (×1.88) | Lv5 đơn 610 (×2.06) / bầy 748 (×2.53)
   C   Lv2 đơn 295 (×1.00) / bầy 295 (×1.00) | Lv3 đơn 295 (×1.00) / bầy 295 (×1.00) | Lv4 đơn 340 (×1.15) / bầy 295 (×1.00) | Lv5 đơn 374 (×1.26) / bầy 295 (×1.00)
  MIX  Lv2 đơn 367 (×1.24) / bầy 333 (×1.13) | Lv3 đơn 422 (×1.43) / bầy 400 (×1.35) | Lv4 đơn 502 (×1.70) / bầy 433 (×1.47) | Lv5 đơn 653 (×2.21) / bầy 585 (×1.98)
### Mắt Đại Bàng — Lv1 đơn 298 (bầy 298)
   A   Lv2 đơn 372 (×1.25) / bầy 298 (×1.00) | Lv3 đơn 447 (×1.50) / bầy 298 (×1.00) | Lv4 đơn 536 (×1.80) / bầy 298 (×1.00) | Lv5 đơn 724 (×2.43) / bầy 298 (×1.00)
   B   Lv2 đơn 313 (×1.05) / bầy 402 (×1.35) | Lv3 đơn 328 (×1.10) / bầy 503 (×1.69) | Lv4 đơn 345 (×1.16) / bầy 603 (×2.02) | Lv5 đơn 379 (×1.27) / bầy 754 (×2.53)
   C   Lv2 đơn 357 (×1.20) / bầy 357 (×1.20) | Lv3 đơn 411 (×1.38) / bầy 411 (×1.38) | Lv4 đơn 443 (×1.49) / bầy 422 (×1.42) | Lv5 đơn 609 (×2.04) / bầy 527 (×1.77)
  MIX  Lv2 đơn 372 (×1.25) / bầy 298 (×1.00) | Lv3 đơn 391 (×1.31) / bầy 372 (×1.25) | Lv4 đơn 469 (×1.57) / bầy 372 (×1.25) | Lv5 đơn 516 (×1.73) / bầy 465 (×1.56)
### Song Sát — Lv1 đơn 303 (bầy 303)
   A   Lv2 đơn 348 (×1.15) / bầy 333 (×1.10) | Lv3 đơn 400 (×1.32) / bầy 366 (×1.21) | Lv4 đơn 480 (×1.59) / bầy 421 (×1.39) | Lv5 đơn 624 (×2.06) / bầy 505 (×1.67)
   B   Lv2 đơn 378 (×1.25) / bầy 303 (×1.00) | Lv3 đơn 454 (×1.50) / bầy 303 (×1.00) | Lv4 đơn 528 (×1.74) / bầy 281 (×0.93) | Lv5 đơn 686 (×2.27) / bầy 281 (×0.93)
   C   Lv2 đơn 333 (×1.10) / bầy 333 (×1.10) | Lv3 đơn 366 (×1.21) / bầy 366 (×1.21) | Lv4 đơn 448 (×1.48) / bầy 390 (×1.29) | Lv5 đơn 620 (×2.05) / bầy 414 (×1.37)
  MIX  Lv2 đơn 348 (×1.15) / bầy 333 (×1.10) | Lv3 đơn 417 (×1.38) / bầy 333 (×1.10) | Lv4 đơn 501 (×1.66) / bầy 383 (×1.26) | Lv5 đơn 651 (×2.15) / bầy 383 (×1.26)
### Nỏ Vô Thanh — Lv1 đơn 291 (bầy 291)
   A   Lv2 đơn 320 (×1.10) / bầy 320 (×1.10) | Lv3 đơn 352 (×1.21) / bầy 352 (×1.21) | Lv4 đơn 440 (×1.51) / bầy 440 (×1.51) | Lv5 đơn 593 (×2.04) / bầy 571 (×1.97)
   B   Lv2 đơn 349 (×1.20) / bầy 334 (×1.15) | Lv3 đơn 401 (×1.38) / bầy 384 (×1.32) | Lv4 đơn 481 (×1.66) / bầy 480 (×1.65) | Lv5 đơn 602 (×2.07) / bầy 601 (×2.07)
   C   Lv2 đơn 305 (×1.05) / bầy 392 (×1.35) | Lv3 đơn 320 (×1.10) / bầy 490 (×1.69) | Lv4 đơn 336 (×1.16) / bầy 588 (×2.02) | Lv5 đơn 370 (×1.27) / bầy 736 (×2.53)
  MIX  Lv2 đơn 320 (×1.10) / bầy 320 (×1.10) | Lv3 đơn 368 (×1.26) / bầy 368 (×1.26) | Lv4 đơn 460 (×1.58) / bầy 460 (×1.58) | Lv5 đơn 574 (×1.98) / bầy 574 (×1.98)

Nhận xét §1: mỗi đường có 3 hướng đo (đơn / bầy / boss). "TB" = trung bình 3 hướng — thước đo
đường đó có phải bẫy không (đường hỗn hợp không spike nhưng đều). "Max" = hướng mạnh nhất.
FLAG nếu TB <1,50 (yếu toàn diện) hoặc Max >2,80 (spike vượt xa hệ cũ ×2,24).
  Lục Cũ         A:TB1.95/Max2.33 B:TB1.73/Max2.16 C:TB2.45/Max2.45 MIX:TB1.96/Max2.34  OK
  Hoa Cải        A:TB1.67/Max2.34 B:TB2.16/Max2.34 C:TB2.09/Max2.09 MIX:TB1.92/Max2.44  OK
  Súng Trường    A:TB1.54/Max2.53 B:TB2.32/Max2.39 C:TB2.15/Max2.45 MIX:TB1.69/Max2.15  OK
  M79            A:TB2.04/Max2.64 B:TB2.22/Max2.34 C:TB2.10/Max2.10 MIX:TB2.17/Max2.54  OK
  Phun Dầu       A:TB2.05/Max2.34 B:TB2.26/Max2.64 C:TB2.05/Max2.31 MIX:TB2.08/Max2.44  OK
  Súng Sét       A:TB1.62/Max2.44 B:TB2.18/Max2.24 C:TB1.96/Max2.34 MIX:TB1.91/Max2.33  OK
  Bắn Cá         A:TB1.62/Max2.19 B:TB2.16/Max2.16 C:TB2.02/Max2.53 MIX:TB1.88/Max2.26  OK
  Súng Máy       A:TB2.04/Max2.64 B:TB2.19/Max2.19 C:TB2.30/Max2.30 MIX:TB2.45/Max2.80  OK
  Săn Đêm        A:TB2.05/Max2.36 B:TB2.22/Max2.53 C:TB1.59/Max2.51 MIX:TB2.13/Max2.21  OK
  Mắt Đại Bàng   A:TB1.95/Max2.43 B:TB1.69/Max2.53 C:TB1.95/Max2.04 MIX:TB1.68/Max1.73  OK
  Song Sát       A:TB1.93/Max2.06 B:TB1.82/Max2.27 C:TB1.82/Max2.05 MIX:TB1.86/Max2.15  OK
  Nỏ Vô Thanh    A:TB2.02/Max2.04 B:TB2.07/Max2.07 C:TB1.69/Max2.53 MIX:TB1.98/Max1.98  OK

## §2 TTK (giây) — KHÔNG perk/meta/Ấn, chỉ chí mạng mặc định. Đường BEST = max(A,B,C,MIX) từng ô.
### §2a TTK vs Người Chìm (Walker) — DPS đơn, BEST
  Súng             đêm 1 Lv1/Lv3/Lv5   đêm 5 Lv1/Lv3/Lv5   đêm 10 Lv1/Lv3/Lv5   đêm 20 Lv1/Lv3/Lv5
  Lục Cũ        0.53/0.35/0.22      1.01/0.68/0.41      2.11/1.41/0.86      2.31/1.54/0.95
  Hoa Cải       0.35/0.25/0.17      0.67/0.48/0.32      1.38/1.00/0.66      1.52/1.10/0.73
  Súng Trường   0.26/0.18/0.11      0.49/0.34/0.20      1.03/0.71/0.42      1.13/0.77/0.46
  M79           0.47/0.33/0.22      0.90/0.63/0.42      1.88/1.31/0.87      2.06/1.43/0.95
  Phun Dầu      0.30/0.21/0.13      0.57/0.41/0.25      1.18/0.86/0.51      1.30/0.94/0.56
  Súng Sét      0.37/0.24/0.16      0.70/0.47/0.30      1.46/0.97/0.62      1.60/1.07/0.68
  Bắn Cá        0.24/0.15/0.09      0.46/0.29/0.18      0.95/0.61/0.38      1.05/0.67/0.41
  Súng Máy      0.19/0.12/0.08      0.36/0.24/0.16      0.75/0.49/0.33      0.83/0.54/0.36
  Săn Đêm       0.22/0.15/0.09      0.42/0.28/0.18      0.88/0.58/0.37      0.96/0.64/0.41
  Mắt Đại Bàng  0.22/0.15/0.09      0.42/0.28/0.17      0.87/0.58/0.36      0.96/0.64/0.39
  Song Sát      0.21/0.14/0.09      0.41/0.28/0.18      0.86/0.57/0.38      0.94/0.63/0.41
  Nỏ Vô Thanh   0.22/0.16/0.11      0.43/0.31/0.21      0.89/0.65/0.43      0.98/0.71/0.47
### §2b TTK vs Xác Phình (Tank) — DPS đơn, BEST
  Súng             đêm 1 Lv1/Lv3/Lv5   đêm 5 Lv1/Lv3/Lv5   đêm 10 Lv1/Lv3/Lv5   đêm 20 Lv1/Lv3/Lv5
  Lục Cũ        2.9/2.0/1.2      5.6/3.7/2.3      11.7/7.8/4.8      12.8/8.5/5.2
  Hoa Cải       1.9/1.4/0.9      3.7/2.7/1.8      7.7/5.6/3.7      8.4/6.1/4.0
  Súng Trường   1.4/1.0/0.6      2.7/1.9/1.1      5.7/3.9/2.3      6.2/4.3/2.5
  M79           2.6/1.8/1.2      5.0/3.5/2.3      10.4/7.2/4.8      11.4/7.9/5.3
  Phun Dầu      1.6/1.2/0.7      3.1/2.3/1.4      6.6/4.7/2.8      7.2/5.2/3.1
  Súng Sét      2.0/1.3/0.9      3.9/2.6/1.7      8.1/5.4/3.5      8.9/5.9/3.8
  Bắn Cá        1.3/0.8/0.5      2.5/1.6/1.0      5.3/3.4/2.1      5.8/3.7/2.3
  Súng Máy      1.0/0.7/0.5      2.0/1.3/0.9      4.2/2.7/1.8      4.6/3.0/2.0
  Săn Đêm       1.2/0.8/0.5      2.3/1.6/1.0      4.9/3.2/2.1      5.3/3.5/2.3
  Mắt Đại Bàng  1.2/0.8/0.5      2.3/1.5/1.0      4.8/3.2/2.0      5.3/3.5/2.2
  Song Sát      1.2/0.8/0.5      2.3/1.5/1.0      4.8/3.2/2.1      5.2/3.5/2.3
  Nỏ Vô Thanh   1.2/0.9/0.6      2.4/1.7/1.1      4.9/3.6/2.4      5.4/3.9/2.6
### §2c TTK vs Boss (THỦY QUÁI, HP theo công thức audit §4.1) — DPS boss, BEST
  Súng             đêm 1 Lv1/Lv3/Lv5   đêm 5 Lv1/Lv3/Lv5   đêm 10 Lv1/Lv3/Lv5   đêm 20 Lv1/Lv3/Lv5
  Lục Cũ        8.3/5.5/3.4      28.9/19.3/11.8      114.2/76.1/46.7      214.0/142.7/87.5
  Hoa Cải       5.4/3.9/2.6      18.9/13.7/9.1      74.9/54.3/35.9      140.4/101.7/67.3
  Súng Trường   4.0/2.8/1.6      14.1/9.7/5.7      55.6/38.2/22.7      104.2/71.7/42.5
  M79           7.4/5.1/3.4      25.7/17.9/11.9      101.8/70.7/47.1      190.7/132.4/88.3
  Phun Dầu      4.6/3.4/2.0      16.2/11.7/7.0      64.0/46.3/27.7      119.9/86.9/51.9
  Súng Sét      5.7/3.8/2.4      20.0/13.3/8.5      78.9/52.6/33.7      147.9/98.6/63.2
  Bắn Cá        3.7/2.4/1.5      13.1/8.4/5.2      51.6/33.1/20.4      96.7/62.0/38.3
  Súng Máy      3.0/1.9/1.3      10.3/6.8/4.5      40.8/26.7/17.7      76.4/50.0/33.2
  Săn Đêm       3.4/2.3/1.4      12.0/8.0/4.8      47.5/31.6/18.9      89.1/59.2/35.5
  Mắt Đại Bàng  3.4/2.3/1.4      11.9/8.0/4.9      47.2/31.4/19.4      88.4/58.9/36.4
  Song Sát      3.4/2.2/1.5      11.7/7.8/5.2      46.4/30.9/20.5      87.0/58.0/38.4
  Nỏ Vô Thanh   3.5/2.5/1.7      12.2/8.9/5.9      48.3/35.0/23.3      90.6/65.6/43.8
### §2d TTK boss đêm 10, Lv5, từng đường (để thấy nhánh crowd đánh đổi bao nhiêu vs boss)
  Lục Cũ        A:49.0s  B:52.9s  C:46.7s  MIX:48.8s
  Hoa Cải       A:56.1s  B:36.2s  C:35.9s  MIX:45.1s
  Súng Trường   A:52.9s  B:23.2s  C:22.7s  MIX:38.1s
  M79           A:58.3s  B:47.1s  C:48.4s  MIX:51.3s
  Phun Dầu      A:33.6s  B:30.9s  C:27.7s  MIX:33.6s
  Súng Sét      A:65.1s  B:36.8s  C:33.7s  MIX:46.3s
  Bắn Cá        A:23.6s  B:23.9s  C:20.4s  MIX:22.8s
  Súng Máy      A:23.4s  B:18.6s  C:17.7s  MIX:17.9s
  Săn Đêm       A:20.1s  B:23.0s  C:18.9s  MIX:21.5s
  Mắt Đại Bàng  A:19.4s  B:37.0s  C:23.1s  MIX:27.2s
  Song Sát      A:22.5s  B:20.5s  C:22.7s  MIX:21.6s
  Nỏ Vô Thanh   A:23.7s  B:23.3s  C:37.9s  MIX:24.4s

### §2e Đối chiếu meta: TTK boss đêm 10, Lv5 BEST, với meta +40% và với full stack
  Full stack mới = nhánh × meta 1,4 × Ấn Sắt 1,2 × perk Đạn Nhồi Chặt 1,22 = ×2,05.
  Hệ cũ nâng tối đa: bare ×2,24; full stack ×4,59 (audit §4.2) → boss đêm 10 ~9s.
  Súng           Lv5 bare | +meta40% | +full-stack | hệ cũ max bare | hệ cũ max full
  Lục Cũ         46.7s | 33.3s | 22.8s | 51.0s | 24.9s
  Hoa Cải        35.9s | 25.6s | 17.5s | 33.4s | 16.3s
  Súng Trường    22.7s | 16.2s | 11.1s | 24.8s | 12.1s
  M79            47.1s | 33.6s | 23.0s | 45.4s | 22.2s
  Phun Dầu       27.7s | 19.8s | 13.5s | 28.6s | 13.9s
  Súng Sét       33.7s | 24.1s | 16.5s | 35.2s | 17.2s
  Bắn Cá         20.4s | 14.6s | 10.0s | 23.0s | 11.2s
  Súng Máy       17.7s | 12.6s | 8.6s | 18.2s | 8.9s
  Săn Đêm        18.9s | 13.5s | 9.2s | 21.2s | 10.4s
  Mắt Đại Bàng   19.4s | 13.9s | 9.5s | 21.1s | 10.3s
  Song Sát       20.5s | 14.6s | 10.0s | 20.7s | 10.1s
  Nỏ Vô Thanh    23.3s | 16.7s | 11.4s | 21.6s | 10.5s
  Kiểm tra §6: Lv5 + full stack mới lệch vs hệ cũ max full (~9s) quá ±30% (6,3–11,7s) thì FLAG.
  Lục Cũ         mới 22.8s vs cũ 24.9s (-8%) OK
  Hoa Cải        mới 17.5s vs cũ 16.3s (+7%) OK
  Súng Trường    mới 11.1s vs cũ 12.1s (-9%) OK
  M79            mới 23.0s vs cũ 22.2s (+4%) OK
  Phun Dầu       mới 13.5s vs cũ 13.9s (-3%) OK
  Súng Sét       mới 16.5s vs cũ 17.2s (-4%) OK
  Bắn Cá         mới 10.0s vs cũ 11.2s (-11%) OK
  Súng Máy       mới 8.6s vs cũ 8.9s (-3%) OK
  Săn Đêm        mới 9.2s vs cũ 10.4s (-11%) OK
  Mắt Đại Bàng   mới 9.5s vs cũ 10.3s (-8%) OK
  Song Sát       mới 10.0s vs cũ 10.1s (-1%) OK
  Nỏ Vô Thanh    mới 11.4s vs cũ 10.5s (+8%) OK

## §3 Pacing XP súng (kill tích lũy với súng đó)
  Số quái/đêm (spawner, STANDARD): đ1=41, đ2=47, đ3=54, đ4=121, đ5=181, đ6=250, đ7=331, đ8=422, đ9=523, đ10=635, đ15=762, đ20=898
  Chia kill: súng chính 60%, súng 2 (draft từ đêm 2) 25%, súng 3/4 (draft đêm 3/4) 7,5% mỗi khẩu.
  Ngưỡng cũ Lv2/3/4/5 = 10/25/50/90 kill. Ngưỡng đề xuất = 20/50/100/180 kill.
  --- Ngưỡng CŨ 10/25/50/90 (ngưỡng 10/25/50/90) ---
  Súng chính (Lục, 60%, từ đ1)   Lv2 đ1 | Lv3 đ2 | Lv4 đ2 | Lv5 đ4
  Súng 2 (25%, từ đ2)            Lv2 đ2 | Lv3 đ3 | Lv4 đ4 | Lv5 đ5
  Súng 3 (7,5%, từ đ3)           Lv2 đ4 | Lv3 đ5 | Lv4 đ7 | Lv5 đ8
  --- Ngưỡng MỚI đề xuất 20/50/100/180 (ngưỡng 20/50/100/180) ---
  Súng chính (Lục, 60%, từ đ1)   Lv2 đ1 | Lv3 đ2 | Lv4 đ4 | Lv5 đ5
  Súng 2 (25%, từ đ2)            Lv2 đ3 | Lv3 đ4 | Lv4 đ5 | Lv5 đ7
  Súng 3 (7,5%, từ đ3)           Lv2 đ5 | Lv3 đ7 | Lv4 đ8 | Lv5 đ10
  Nhạy cảm (ngưỡng MỚI): súng chính chỉ ăn 40% kill (người chơi xoay súng nhiều):
  Súng chính 40%                 Lv2 đ2 | Lv3 đ3 | Lv4 đ4 | Lv5 đ6
  Súng chính 80% (one-trick)     Lv2 đ1 | Lv3 đ2 | Lv4 đ3 | Lv5 đ4
  Catch-up: súng draft muộn chỉ ăn 7,5% kill — với ngưỡng MỚI, súng 3 đạt Lv5 đêm 10.
  Đề xuất: kill XP ×2 cho súng dưới Lv3 (tới 50 kill) để súng draft muộn không bị bỏ xó vĩnh viễn.

## §4 Kinh tế đạn — Đạn Thường $40/100 viên ($0,40/viên), tỉ lệ trúng 70%
  Viên/đêm = kill súng chính × HP tb/kill / (dmg mỗi phát × chí mạng) / 0,7.
  Đạn rơi: quái × 5,98% lần rơi × 65 viên. Đây là CẬN TRÊN tiêu hao (tháp/chó/mìn/cận chiến
  cũng giết quái nhưng sim tính như súng chính giết hết; thực tế tốn ít hơn).
  "Phút bóp cò" = số phát cần / tốc độ phát bền — đêm 10 cần ~8 phút bóp cò liên tục với
  súng Lv5 (tổng HP bầy đêm 10 ~291k), nên đừng đọc viên/đêm như chi phí của 1 đêm ngắn.
  Kịch bản giảm nhẹ (đề xuất): đạn rơi 65→100 viên/lần + 25% kill từ tháp/chó/mìn (pulls ×0,75).
  --- Đêm 1: 41 quái, súng chính 25 kill, HP tb/kill 63, đạn rơi ~159 viên (65/lần) / ~245 viên (100/lần) ---
  Lục Cũ         đạn VÔ HẠN — 0$ (phao cứu sinh khi hết tiền)
  Hoa Cải        Lv1: cần 13 viên (0.2 phút bóp cò), rơi 159, thiếu 0 → mua $0 | giảm nhẹ: $0
  Súng Trường    Lv1: cần 59 viên (0.1 phút bóp cò), rơi 159, thiếu 0 → mua $0 | giảm nhẹ: $0
  M79            Lv1: cần 10 viên (0.3 phút bóp cò), rơi 159, thiếu 0 → mua $0 | giảm nhẹ: $0
  Phun Dầu       Lv1: cần 132 viên (0.2 phút bóp cò), rơi 159, thiếu 0 → mua $0 | giảm nhẹ: $0
  Súng Sét       Lv1: cần 25 viên (0.2 phút bóp cò), rơi 159, thiếu 0 → mua $0 | giảm nhẹ: $0
  Bắn Cá         Lv1: cần 7 viên (0.1 phút bóp cò), rơi 159, thiếu 0 → mua $0 | giảm nhẹ: $0
  Súng Máy       Lv1: cần 98 viên (0.1 phút bóp cò), rơi 159, thiếu 0 → mua $0 | giảm nhẹ: $0
  Săn Đêm        Lv1: cần 6 viên (0.1 phút bóp cò), rơi 159, thiếu 0 → mua $0 | giảm nhẹ: $0
  Mắt Đại Bàng   Lv1: cần 5 viên (0.1 phút bóp cò), rơi 159, thiếu 0 → mua $0 | giảm nhẹ: $0
  Song Sát       Lv1: cần 45 viên (0.1 phút bóp cò), rơi 159, thiếu 0 → mua $0 | giảm nhẹ: $0
  Nỏ Vô Thanh    đạn VÔ HẠN — 0$ (phao cứu sinh khi hết tiền)
  --- Đêm 5: 181 quái, súng chính 109 kill, HP tb/kill 220, đạn rơi ~704 viên (65/lần) / ~1,082 viên (100/lần) ---
  Lục Cũ         đạn VÔ HẠN — 0$ (phao cứu sinh khi hết tiền)
  Hoa Cải        Lv5: cần 118 viên (1.8 phút bóp cò), rơi 704, thiếu 0 → mua $0 | giảm nhẹ: $0
  Súng Trường    Lv5: cần 618 viên (1.5 phút bóp cò), rơi 704, thiếu 0 → mua $0 | giảm nhẹ: $0
  M79            Lv5: cần 75 viên (2.1 phút bóp cò), rơi 704, thiếu 0 → mua $0 | giảm nhẹ: $0
  Phun Dầu       Lv5: cần 1,062 viên (1.4 phút bóp cò), rơi 704, thiếu 358 → mua $143 | giảm nhẹ: $0
  Súng Sét       Lv5: cần 228 viên (1.9 phút bóp cò), rơi 704, thiếu 0 → mua $0 | giảm nhẹ: $0
  Bắn Cá         Lv5: cần 64 viên (1.3 phút bóp cò), rơi 704, thiếu 0 → mua $0 | giảm nhẹ: $0
  Súng Máy       Lv5: cần 892 viên (0.7 phút bóp cò), rơi 704, thiếu 188 → mua $75 | giảm nhẹ: $0
  Săn Đêm        Lv5: cần 51 viên (0.9 phút bóp cò), rơi 704, thiếu 0 → mua $0 | giảm nhẹ: $0
  Mắt Đại Bàng   Lv5: cần 44 viên (1.1 phút bóp cò), rơi 704, thiếu 0 → mua $0 | giảm nhẹ: $0
  Song Sát       Lv5: cần 319 viên (0.9 phút bóp cò), rơi 704, thiếu 0 → mua $0 | giảm nhẹ: $0
  Nỏ Vô Thanh    đạn VÔ HẠN — 0$ (phao cứu sinh khi hết tiền)
  --- Đêm 10: 635 quái, súng chính 381 kill, HP tb/kill 458, đạn rơi ~2,468 viên (65/lần) / ~3,797 viên (100/lần) ---
  Lục Cũ         đạn VÔ HẠN — 0$ (phao cứu sinh khi hết tiền)
  Hoa Cải        Lv5: cần 859 viên (13.4 phút bóp cò), rơi 2,468, thiếu 0 → mua $0 = 0.0% thu nhập đêm 10 | giảm nhẹ: $0 = 0.0%
  Súng Trường    Lv5: cần 4,497 viên (11.3 phút bóp cò), rơi 2,468, thiếu 2,029 → mua $812 = 5.1% thu nhập đêm 10 | giảm nhẹ: $0 = 0.0%
  M79            Lv5: cần 547 viên (15.2 phút bóp cò), rơi 2,468, thiếu 0 → mua $0 = 0.0% thu nhập đêm 10 | giảm nhẹ: $0 = 0.0%
  Phun Dầu       Lv5: cần 7,721 viên (10.0 phút bóp cò), rơi 2,468, thiếu 5,253 → mua $2,101 = 13.3% thu nhập đêm 10 | giảm nhẹ: $797 = 5.0%
  Súng Sét       Lv5: cần 1,662 viên (13.7 phút bóp cò), rơi 2,468, thiếu 0 → mua $0 = 0.0% thu nhập đêm 10 | giảm nhẹ: $0 = 0.0%
  Bắn Cá         Lv5: cần 466 viên (9.7 phút bóp cò), rơi 2,468, thiếu 0 → mua $0 = 0.0% thu nhập đêm 10 | giảm nhẹ: $0 = 0.0%
  Súng Máy       Lv5: cần 6,485 viên (5.3 phút bóp cò), rơi 2,468, thiếu 4,017 → mua $1,607 = 10.1% thu nhập đêm 10 | giảm nhẹ: $427 = 2.7%
  Săn Đêm        Lv5: cần 368 viên (6.4 phút bóp cò), rơi 2,468, thiếu 0 → mua $0 = 0.0% thu nhập đêm 10 | giảm nhẹ: $0 = 0.0%
  Mắt Đại Bàng   Lv5: cần 320 viên (8.1 phút bóp cò), rơi 2,468, thiếu 0 → mua $0 = 0.0% thu nhập đêm 10 | giảm nhẹ: $0 = 0.0%
  Song Sát       Lv5: cần 2,318 viên (6.4 phút bóp cò), rơi 2,468, thiếu 0 → mua $0 = 0.0% thu nhập đêm 10 | giảm nhẹ: $0 = 0.0%
  Nỏ Vô Thanh    đạn VÔ HẠN — 0$ (phao cứu sinh khi hết tiền)
  --- Đêm 20: 898 quái, súng chính 539 kill, HP tb/kill 502, đạn rơi ~3,491 viên (65/lần) / ~5,370 viên (100/lần) ---
  Lục Cũ         đạn VÔ HẠN — 0$ (phao cứu sinh khi hết tiền)
  Hoa Cải        Lv5: cần 1,331 viên (20.7 phút bóp cò), rơi 3,491, thiếu 0 → mua $0 = 0.0% thu nhập đêm 20 | giảm nhẹ: $0 = 0.0%
  Súng Trường    Lv5: cần 6,971 viên (17.5 phút bóp cò), rơi 3,491, thiếu 3,480 → mua $1,392 = 37.5% thu nhập đêm 20 | giảm nhẹ: $0 = 0.0%
  M79            Lv5: cần 848 viên (23.5 phút bóp cò), rơi 3,491, thiếu 0 → mua $0 = 0.0% thu nhập đêm 20 | giảm nhẹ: $0 = 0.0%
  Phun Dầu       Lv5: cần 11,968 viên (15.4 phút bóp cò), rơi 3,491, thiếu 8,477 → mua $3,391 = 91.4% thu nhập đêm 20 | giảm nhẹ: $1,443 = 38.9%
  Súng Sét       Lv5: cần 2,576 viên (21.2 phút bóp cò), rơi 3,491, thiếu 0 → mua $0 = 0.0% thu nhập đêm 20 | giảm nhẹ: $0 = 0.0%
  Bắn Cá         Lv5: cần 722 viên (15.0 phút bóp cò), rơi 3,491, thiếu 0 → mua $0 = 0.0% thu nhập đêm 20 | giảm nhẹ: $0 = 0.0%
  Súng Máy       Lv5: cần 10,053 viên (8.2 phút bóp cò), rơi 3,491, thiếu 6,562 → mua $2,625 = 70.8% thu nhập đêm 20 | giảm nhẹ: $868 = 23.4%
  Săn Đêm        Lv5: cần 570 viên (9.9 phút bóp cò), rơi 3,491, thiếu 0 → mua $0 = 0.0% thu nhập đêm 20 | giảm nhẹ: $0 = 0.0%
  Mắt Đại Bàng   Lv5: cần 496 viên (12.5 phút bóp cò), rơi 3,491, thiếu 0 → mua $0 = 0.0% thu nhập đêm 20 | giảm nhẹ: $0 = 0.0%
  Song Sát       Lv5: cần 3,593 viên (9.9 phút bóp cò), rơi 3,491, thiếu 102 → mua $41 = 1.1% thu nhập đêm 20 | giảm nhẹ: $0 = 0.0%
  Nỏ Vô Thanh    đạn VÔ HẠN — 0$ (phao cứu sinh khi hết tiền)

## §5 Kinh tế Hồn + draft pool
  Tổng mở hết 4 khung Hồn = 200+300+250+60 = 810 Hồn (giữ giá cũ, bigupdate.ts:490-496).
  --- (a) Theo run 3 đêm kiểu GĐ7 (mới 26 / khá 299 / giỏi 374 Hồn/run) ---
  Nỏ Vô Thanh    60 Hồn (tích lũy 60): mới 2.3 run | khá 0.2 run | giỏi 0.2 run
  Săn Đêm        200 Hồn (tích lũy 260): mới 10.0 run | khá 0.9 run | giỏi 0.7 run
  Song Sát       250 Hồn (tích lũy 510): mới 19.6 run | khá 1.7 run | giỏi 1.4 run
  Mắt Đại Bàng   300 Hồn (tích lũy 810): mới 31.2 run | khá 2.7 run | giỏi 2.2 run
  --- (b) Theo run VÔ TẬN (sống tới đêm N, Hồn/kill tb ~1,3 + 20 Hồn/đêm sống sót) ---
  Sống tới đêm 1: tích lũy ~73 Hồn (41 kill) — đủ Nỏ (60)
  Sống tới đêm 2: tích lũy ~154 Hồn (88 kill) — đủ Nỏ (60)
  Sống tới đêm 3: tích lũy ~245 Hồn (142 kill) — đủ Nỏ (60)
  Sống tới đêm 5: tích lũy ~677 Hồn (444 kill) — đủ Nỏ (60)
  Sống tới đêm 6: tích lũy ~1,022 Hồn (694 kill) — ĐỦ MỞ HẾT 4 KHUNG
  Sống tới đêm 8: tích lũy ~2,041 Hồn (1,447 kill) — ĐỦ MỞ HẾT 4 KHUNG
  Sống tới đêm 10: tích lũy ~3,587 Hồn (2,605 kill) — ĐỦ MỞ HẾT 4 KHUNG
  --- (c) Draft loãng? 1 lá draft = 3 khung khác nhau trong pool ---
  Pool 8 khung: P(1 khung cụ thể trong 1 draft) = 37.5% | thấy trong 3 draft đầu = 76% | trong 5 draft = 90% | số draft kỳ vọng để gặp = 2.7
  Pool 12 khung: P(1 khung cụ thể trong 1 draft) = 25.0% | thấy trong 3 draft đầu = 58% | trong 5 draft = 76% | số draft kỳ vọng để gặp = 4.0
  Lưu ý: draft chỉ mời khung CHƯA có (giả định) — nếu mời cả khung đã có thì loãng hơn nữa.

## §7 SPEC NHÁNH CHỐT CHO PHASE 1 (đọc từ bảng BRANCHES trong script này)
  Ngưỡng XP chốt: Lv2 20 / Lv3 50 / Lv4 100 / Lv5 180 kill tích lũy với súng đó.
  Kill XP ×2 cho súng dưới Lv3 (tới 50 kill) — catch-up cho súng draft muộn.
  Đạn Thường $40/100 viên, không leo theo đêm. Đạn rơi: +100 viên/lần (ĐÃ TĂNG từ 65).
  Draft: mỗi hoàng hôn 3 lá, chỉ mời khung chưa có; pool 8 khung $ + 4 khung Hồn (khi đã mở).
  ### Lục Cũ (khung $ cơ bản) — đạn vô hạn
    Nhánh A: Lv2: Kết liễu: +50% dmg quái <50% HP | Lv3: Kết liễu <15% HP chết ngay | Lv4: Kết liễu: +50% dmg quái <50% HP (cộng dồn) | Lv5: THỨC TỈNH Hành quyết: quái <25% HP chết ngay
    Nhánh B: Lv2: Bắn đôi: 25% phát bắn ra 2 viên | Lv3: Bắn đôi: 50% phát bắn ra 2 viên | Lv4: Bắn đôi luôn, tốc bắn -15% | Lv5: THỨC TỈNH 3 viên/phát
    Nhánh C: Lv2: Tốc bắn +25% | Lv3: Tốc bắn +25%, băng +4 | Lv4: Tốc bắn +20%, thay đạn nhanh 15% | Lv5: THỨC TỈNH Tốc bắn +30%, dmg +10%, không kẹt nòng
  ### Hoa Cải (khung $ cơ bản)
    Nhánh A: Lv2: Hất văng +60%, quái thường bay xa gấp đôi | Lv3: Hất văng cả quái đang chạy | Lv4: Hất văng +40% nữa, đạn xuyên 1 con | Lv5: THỨC TỈNH Hất văng cả Tank
    Nhánh B: Lv2: Đạn lửa: đốt 8/s trong 3s | Lv3: Đạn lửa lan sang con kề bên | Lv4: Đốt mạnh gấp đôi (16/s) | Lv5: THỨC TỈNH Lửa xanh: đốt 24/s + lan
    Nhánh C: Lv2: Băng 6→12 viên | Lv3: Băng +50%, nạp nhanh 25% | Lv4: Đạn nặng hơn +15% dmg | Lv5: THỨC TỈNH Băng 24 + dmg +20% + tốc bắn +15%
  ### Súng Trường (khung $ cơ bản)
    Nhánh A: Lv2: Xuyên +1 con (2 con) | Lv3: Xuyên +1 con (3 con) | Lv4: Xuyên +1 con (4 con) | Lv5: THỨC TỈNH Xuyên 3 + dmg xuyên không giảm
    Nhánh B: Lv2: Chí mạng +10% (8%→18%) + dmg +10% | Lv3: Chí mạng ×2,2 (thay 1,85) + dmg +10% | Lv4: Chí mạng +12% (18%→30%) + dmg +15% | Lv5: THỨC TỈNH Chí mạng ×2,5 + lan 40% dmg + dmg +15%
    Nhánh C: Lv2: Bắn loạt 3 viên, tốc bắn -10% | Lv3: Loạt 3 + tốc bắn +20% | Lv4: Loạt 3 + tốc bắn +20% | Lv5: THỨC TỈNH Loạt 3 viên xuyên 1 con
  ### M79 (khung $ cơ bản)
    Nhánh A: Lv2: Chùm nổ: AoE +30% (220→286) | Lv3: Chùm nổ: AoE +30% nữa | Lv4: Nổ phụ 50% dmg sau 0,5s | Lv5: THỨC TỈNH Chùm 3 nổ phụ
    Nhánh B: Lv2: Lửa nền: đất cháy 3s, 12/s | Lv3: Lửa nền 5s + rộng hơn | Lv4: Lửa nền 20/s | Lv5: THỨC TỈNH Lửa nền 30/s + lan
    Nhánh C: Lv2: Nạp nhanh 25% (2,0s→1,5s) | Lv3: Nạp nhanh 25% nữa (→1,1s) | Lv4: Băng 3→4 + dmg +15% | Lv5: THỨC TỈNH Băng 5 + dmg +20%, nạp 0,5s
  ### Phun Dầu (khung $ cơ bản)
    Nhánh A: Lv2: Tường lửa đứng 4s sau khi phun | Lv3: Tường lửa 6s + cao hơn | Lv4: Tường lửa đốt 2× | Lv5: THỨC TỈNH Tường lửa xanh chặn cả Tank
    Nhánh B: Lv2: Dầu loang: vũng dầu cháy 3s | Lv3: Vũng dầu rộng gấp đôi | Lv4: Dầu dính: quái trong vũng chậm 40% | Lv5: THỨC TỈNH Dầu loang tự châm lửa
    Nhánh C: Lv2: Tầm xa +40% (340→476) | Lv3: Tầm xa +40% nữa | Lv4: Phun xa 700 + dmg +10% | Lv5: THỨC TỈNH Tầm 800 + dmg +15%
  ### Súng Sét (khung $ cơ bản)
    Nhánh A: Lv2: Sét nhảy 4 con (thay 3) | Lv3: Sét nhảy 5 con | Lv4: Sét nhảy 6 con | Lv5: THỨC TỈNH Nhảy 6 + vòng xoáy sét
    Nhánh B: Lv2: Sét ướt ×1,5 (thay ×1,5 gốc → tính trung bình) | Lv3: Sét ướt ×2 | Lv4: Sét lan khi đánh con ướt | Lv5: THỨC TỈNH Ướt ×2,5 + giật lan
    Nhánh C: Lv2: Tụ điện: mỗi 5 phát, 1 phát ×3 dmg | Lv3: Tụ điện: mỗi 4 phát ×3 | Lv4: Tụ điện: phát tụ ×4 | Lv5: THỨC TỈNH Tụ điện: phát tụ ×5 + lan
  ### Bắn Cá (khung $ cơ bản)
    Nhánh A: Lv2: Xuyên boss: dmg vs boss ×1,25 | Lv3: Xuyên boss ×1,2 nữa | Lv4: Xuyên boss ×1,15 nữa | Lv5: THỨC TỈNH Dmg vs boss ×2 tổng + xuyên cả đường
    Nhánh B: Lv2: Tia phụ: 1 tia 40% dmg | Lv3: Tia phụ: 2 tia 40% dmg | Lv4: Tia phụ 55% dmg (như Void Prism cũ) | Lv5: THỨC TỈNH 3 tia phụ 55%
    Nhánh C: Lv2: Tụ lực: ngắm 0,5s, phát ×2 dmg | Lv3: Tụ lực ×2,5 | Lv4: Tụ lực nhanh hơn (0,3s) | Lv5: THỨC TỈNH Tụ lực ×3
  ### Súng Máy (khung $ cơ bản)
    Nhánh A: Lv2: Đạn nổ R=58 khi nòng nóng | Lv3: Đạn nổ luôn (không cần nóng) | Lv4: Đạn nổ R=80 | Lv5: THỨC TỈNH Đạn nổ R=100 + lửa
    Nhánh B: Lv2: Băng 120→240 viên | Lv3: Băng +50% (→360), nạp nhanh 20%, dmg +15% | Lv4: Đạn nặng +15% dmg | Lv5: THỨC TỈNH Băng 480 + tốc bắn +15% + dmg +10%
    Nhánh C: Lv2: Không nóng nòng: tốc bắn +15%, thay đạn nhanh 15% | Lv3: Tốc bắn +15% nữa, thay đạn nhanh 15% | Lv4: Tốc bắn +15% nữa, thay đạn nhanh 20% | Lv5: THỨC TỈNH Tốc bắn +25%, dmg +15%, không kẹt nòng
  ### Săn Đêm (mở bằng 200 Hồn)
    Nhánh A: Lv2: 2 nòng xen kẽ: nạp nhanh 40% | Lv3: 2 nòng: tốc bắn +20% | Lv4: 2 nòng: không cần nạp giữa 2 phát | Lv5: THỨC TỈNH 2 nòng bắn cùng lúc
    Nhánh B: Lv2: Choáng 0,3s khi áp sát | Lv3: Choáng 0,5s | Lv4: Choáng lan sang con kề | Lv5: THỨC TỈNH Choáng 1s + hất văng
    Nhánh C: Lv2: Đạn bạc: dmg vs boss ×1,25 | Lv3: Đạn bạc: vs boss ×1,2 nữa | Lv4: Đạn bạc xuyên giáp (dmg +15% quái giáp) | Lv5: THỨC TỈNH Đạn bạc vs boss ×2 tổng
  ### Mắt Đại Bàng (mở bằng 300 Hồn)
    Nhánh A: Lv2: Hành quyết: ×2 dmg quái <30% HP | Lv3: Hành quyết <40% HP | Lv4: Hành quyết: 1 viên hạ Walker yếu | Lv5: THỨC TỈNH Hành quyết <50% HP
    Nhánh B: Lv2: Xuyên +1 con | Lv3: Xuyên +1 con nữa | Lv4: Đạn xuyên không giảm dmg | Lv5: THỨC TỈNH Xuyên 2 + chí mạng xuyên
    Nhánh C: Lv2: Ngắm xa: dmg +20% | Lv3: Ngắm xa: dmg +15% nữa | Lv4: Ngắm xa: chí mạng ×2,2 | Lv5: THỨC TỈNH Ngắm xa: dmg +25% + tầm +30%
  ### Song Sát (mở bằng 250 Hồn)
    Nhánh A: Lv2: Chạy bắn: không mất chính xác khi chạy | Lv3: Chạy bắn + tốc chạy +10% khi bắn | Lv4: Chạy bắn: lướt không ngắt loạt bắn | Lv5: THỨC TỈNH Vừa chạy vừa bắn như đứng yên
    Nhánh B: Lv2: Bắn đôi: 25% phát bắn ra 2 viên | Lv3: Bắn đôi: 50% phát bắn ra 2 viên | Lv4: Bắn đôi luôn, tốc bắn -10% | Lv5: THỨC TỈNH Mỗi tay bắn đôi (3 viên/phát)
    Nhánh C: Lv2: Đạn nối: 15% phát không tốn đạn | Lv3: Đạn nối: 25% phát không tốn đạn | Lv4: Đạn nối: 35% + tốc bắn +10% | Lv5: THỨC TỈNH Đạn nối 50% + tốc bắn +10%
  ### Nỏ Vô Thanh (mở bằng 60 Hồn) — đạn vô hạn
    Nhánh A: Lv2: Im lặng: không đánh thức tổ quái | Lv3: Im lặng: quái không kéo về phía tiếng bắn | Lv4: Im lặng: bắn từ xa không lộ vị trí | Lv5: THỨC TỈNH Vô thanh tuyệt đối + dmg +20% lén
    Nhánh B: Lv2: Độc: 10/s trong 4s | Lv3: Độc 15/s | Lv4: Độc lan sang con kề | Lv5: THỨC TỈNH Độc 25/s + làm chậm
    Nhánh C: Lv2: Tên xuyên +1 con | Lv3: Tên xuyên +1 con nữa | Lv4: Tên xuyên không giảm dmg | Lv5: THỨC TỈNH Tên xuyên 3 + tên phụ

## §6 Verdict tự động (đọc tay lại ở báo cáo)
  Tổng FLAG: 0
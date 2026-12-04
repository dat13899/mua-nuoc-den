# POI redraw — Ma tran 14.3 + van de con lai

Chup bang `scripts/shot_poi_redraw.cjs` (lang ngay/dem/mua, POI song, doi
trang thai, 844x390) + `scripts/shot_poi_redraw_missing.cjs` (POI chuong
sau, chen tam vao `delta.pois`/`wrecks`) + `scripts/shot_poi_redraw_zoom.cjs`
(zoom 2x) + `scripts/shot_poi_redraw_844.cjs` (chup lai 844x390).
Anh o `docs/art_tests/poi/matrix/` (+ copy o
`~/workspace/pilot-previews/redraw-chars/poi-matrix/`).

## Ket qua ma tran (2026-12-04, nhanh redraw-chars)

| O | Anh | Ket qua |
|---|---|---|
| Gio: ngay | 01-village-day | PASS — gieng/lu/da mai/sap/bep lua/mo/den long doc ro giua lang |
| Gio: dem | 02-village-night | PASS — bep lua + den long la diem nhan am giua dem toi; mieu dem (08) nen trang van doc duoc duoc pass dem lam toi |
| Thoi tiet: mua | 03-village-rain | PASS — POI van doc duoc duoi mua |
| Nen: co/bun/nuoc/dem/sang | preview 5 nen + matrix | PASS |
| Trang thai gieng | 04-well-covered / 05-well-dipping | PASS — day nap go khac han mo mieng + gau ha thap |
| Trang thai cong | 06-sluice-open | PASS — cua keo len, nuoc chay |
| POI song (chuong 1) | 07-poi-note/cache/boat/shrine/lantern | PASS |
| Trang thai coc giay | 08-note-read / 08-note-scarecrow | PASS — doc roi giay o + gap goc; bu nhin non rom dung |
| Trang thai ruong | 08-cache-looted | PASS — trong rong, khong con tien |
| Trang thai mieu | 08-shrine-night-lit | PASS — dem nen trang sang trong kham |
| Trang thai den long | 08-lantern-lit | PASS — lua do sang |
| Vo be | 08-liftnet | PASS — khung chu A + can vo + luoi co ca tren mat nuoc, dir=-1 lat dung |
| Do phan giai | 09-village-844x390 | PASS — POI van doc o 844x390 |
| POI chuong sau | 10-stele/bottle/skiff/bigcache/ruined/wreck + 11-*-zoom | PASS — deu ve bang sheet moi (bia da, chai 16x8, xuong, ruong lon, mieu do, xac ghe co ruong) |

## Ghi chu ky thuat (khong phai loi game)

1. **POI chuong sau khong co trong run chuong 1** (STELE/BOTTLE/SKIFF/
   BIG_CACHE/RUINED_SHRINE/WRECK): chi xuat hien o chuong sau nen ma tran
   phai chen tam vao `delta.pois` / `g.wrecks`. Lan dau chen thieu
   `elev` nen `isExposed()` tra false → khong ve; da sua: `elev =
   waterLine + 0.1`, `e = waterLine + 0.1`.
2. **Dialog phuoc dem mo khi set gio sang dem** (`time01 = 0.78`):
   phai bam qua 3 dialog noi nhau (phuoc → khan → draft sung) roi moi
   pause chup; script da co `dismissAllDialogs()`.
3. **Nut deploy o 844x390**: `page.click('#deployBtn')` khong an do nut
   ngoai man hinh nho — phai bam bang `evaluate(...click())` + thu lai
   (script rieng `shot_poi_redraw_844.cjs`).
4. **Chai thu 16x8 rat nho trong game** (dung thiet ke): chi doc ro o
   zoom 2x; trong game co sparkle xanh tren dau de goi y bam E.

## Khong con loi mo

- check_sheet PASS 19/19 (fishtrap 2 WARN co ly do: chan lech do than
  ca + cay chong — cue trang thai co y).
- art_as_shown PASS 19/19 ti le 1. audit_palette OK. build PASS.
- `npm run check:fast` PASS (exit 0, 2026-12-04). Full check 129 buoc de
  coordinator chay sau.
- **Sua sau check:fast lan 1**: G3 A301 fail vi bep lua ve lai dung mau
  ngoai FIRE ramp (da/vang/reu/cui). Da ve lai bep lua CHI bang mau
  trong ramp (#262422 #8a3a26 #a8261a #d94a38 #ee6420 #ff7a33 #ffb84d
  #ffd27a #fffbe0 #6a6a62): da 1 xam, cui chay do, dau cat hong than,
  bo reu; G3 PASS (diff f0-f3 = 221px > 200), check:fast lan 2 PASS.

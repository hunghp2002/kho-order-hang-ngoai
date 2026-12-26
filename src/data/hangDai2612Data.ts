import type { Product } from '../types';
import { COUNTRY_DEFAULT_CURRENCY } from '../types';
import { parseManualSheetTsv } from '../utils/sourcing';

/**
 * Exact 55 rows from the user's manual Google Sheet "Hàng Đài 26/12"
 * (https://docs.google.com/spreadsheets/d/11Q0mgXembjTSyhwkAlBRX0J0zjcTi5OcYCsM9vC0UJA/edit)
 */
export const HANG_DAI_2612_RAW_TSV = `1	Quất mứt	1(quất chua)	300-230	Các siêu thị	https://www.facebook.com/share/1EXxTXRfKm/?mibextid=wwXIfr	https://tw.shp.ee/zKWkkrnL
2	Quýt cam thảo bát tiên	3hũ	390-750	聯通漢芳	https://www.facebook.com/share/1E1aFpTJp1/?mibextid=wwXIfr
3	Mặt nạ beauty diary	1(ngọc trai)- 1( xanh nc biển)	350	Waston- quầy mỹ phẩm	https://www.facebook.com/share/1E52R1MVC2/?mibextid=wwXIfr
4	Sốt XO	1	700-600sỉ	Din tai fung	https://www.facebook.com/share/18piszUXxF/?mibextid=wwXIfr
5	Bàn chải set jordan	1	500	Costco	https://www.facebook.com/share/1FcihVaNvY/?mibextid=wwXIfr
6	Sạc 40W	5	1390k	Shopee
7	Cốt bưởi stb	3👌+4(18/12)	390- 320sỉ	Startbuck	https://www.facebook.com/share/1JHN6yVwVQ/?mibextid=wwXIfr
8	Cốt caramel	2	350-280sỉ	Startbuck	https://www.facebook.com/share/1HguhTH6Sn/?mibextid=wwXIfr
9	Chiate dứa	3(hộp 12c)	390-590k- 320(sỉ)500(sỉ)	Chiate bakery	https://www.facebook.com/share/1Fdo2dE8KB/?mibextid=wwXIfr
10	Chiate hành	1(hộp 12c)-1(hộp 24c)	350k/550k- 280/450sỉ	Chiate bakery	https://www.facebook.com/share/1WGkTdsWgY/?mibextid=wwXIfr
11	Pan cake dứa	1(hộp 12c- trứng muối)	550-600	Pan's cake	https://www.facebook.com/share/1AAHJZZMGo/?mibextid=wwXIfr
12	Thuốc bôi vết thương	1	190k	Hiệu thuốc	https://www.facebook.com/share/1GW9a8wTZz/?mibextid=wwXIfr
13	Hạt hãng xiaogo	1	250k	Sthi	https://www.facebook.com/share/1A6GQARNw1/?mibextid=wwXIfr
14	Scl rượu	1	850k	Costco	https://www.facebook.com/share/198BhWu9JS/?mibextid=wwXIfr
15	Khô bò loại 320k	1(vàng)	320k-250sỉ	Sthi	https://www.facebook.com/share/1ChVq3C8QT/?mibextid=wwXIfr
16	Kẹo starbucks	2(xanh)👌🏻-1(17/12xanh)	180-350k	Starbucks	https://www.facebook.com/share/p/1LPf13SGqg/?mibextid=wwXIfr
17	Dâu sấy	1	400k	Costco	https://www.facebook.com/share/1FopBshGpi/?mibextid=wwXIfr
18	Trà 913 - 150gram	2	850k-750sỉ	Trà tenren	https://www.facebook.com/share/1CWymg44fQ/?mibextid=wwXIfr
19	Mochi	2(đậu phộng)-3(mè đen)-1(đậu đỏ)	160k-110sỉ	Sthi PX mart	https://www.facebook.com/share/1EB51jVTdy/?mibextid=wwXIfr
20	Cafe sweedom	4	450k-850k(2hộp)	Sweedom	https://www.facebook.com/share/1972yDFABc/?mibextid=wwXIfr
21	Lạp xưởng mini	1	350k- 280sỉ	Costco	https://www.facebook.com/share/1Ds5nJ6Z3n/?mibextid=wwXIfr
22	Kẹo nougat	3	300k - 240sỉ	Chiate bakery	https://www.facebook.com/share/1Ds5nJ6Z3n/?mibextid=wwXIfr
23	Trà sữa	3(matcha)👌🏻- 1(earl grey👌🏻)- 1(matcha)	300k-230sỉ	Px mart hoặc shopee	https://www.facebook.com/share/p/1FWkX3bfbE/?mibextid=wwXIfr	https://tw.shp.ee/RYGVhwsA
24	Set trị ho tì bà	1 set- 1 lọ	400-750k	Costco	https://www.facebook.com/share/18evFFwLbi/?mibextid=wwXIfr
25	Dầu gió xanh	1(5gr)	150k-180k-250k	Hiệu thuốc hoặc shopee	https://www.facebook.com/share/1CWnopFwDf/?mibextid=wwXIfr	https://tw.shp.ee/zgFGv4vi
26	Kẹo chan pui mu	1👌🏻-1(17/12)	350k-280sỉ	Sthi or shopee	https://www.facebook.com/share/p/1A9nM8VwCd/?mibextid=wwXIfr
27	Trà tenren set hồng	2	1010(sỉ)	Trà tenren	https://www.facebook.com/share/1ADkqoFruD/?mibextid=wwXIfr
28	Matcha kenji	1	600-500sỉ	Costco	https://www.facebook.com/share/1Coe7iHdsC/?mibextid=wwXIfr
29	Đậu phộng đen	3	260-200sỉ	Siêu thị hoặc shopee	https://www.facebook.com/share/1Ci2uX2gxJ/?mibextid=wwXIfr	https://tw.shp.ee/cQBiQyRa
30	Vòng chow sang sang	1(đỏ-sz bé nhất)	K rõ giá	Chow Sang Sang	https://www.facebook.com/share/p/19sZXVQyiq/?mibextid=wwXIfr
31	Điều nhất căn	2(dạng lăn10ml)	150k	Hiệu thuốc or shopee	https://www.facebook.com/share/p/1GtbS3mowb/?mibextid=wwXIfr	https://tw.shp.ee/tEE7LDmE
32	The ordinary toner	1(240ml)	550k	Shopee	https://www.facebook.com/share/p/1FN3dpfyc7/?mibextid=wwXIfr	https://tw.shp.ee/fDTJHE5N
33	Kỷ tử organic	1	650k	Costco	https://www.facebook.com/share/p/1QavoMTcbm/?mibextid=wwXIfr
34	Táo đỏ organic	1	490k	Costco	https://www.facebook.com/share/p/1QavoMTcbm/?mibextid=wwXIfr
35	Ốp ripple kitty	1(18promax)	1950(lẻ)-1750(sỉ)	Casetify	https://www.facebook.com/share/19kDerfEB2/?mibextid=wwXIfr
36	Vị hành sweedom	2	390-750-320(sỉ)	Sweedom	https://www.facebook.com/share/p/18JbfmT8vC/?mibextid=wwXIfr
37	Trân châu ĐL	1	300k-230(sỉ)	Siêu thị	https://www.facebook.com/share/18WL6EtH4x/?mibextid=wwXIfr
38	Trà sữa I-mei	1(truyền thống)	290k-240(sỉ)	Siêu thị-Shopee	https://www.facebook.com/share/1JWEBKGu4t/?mibextid=wwXIfr	https://tw.shp.ee/zJKyaXUW
39	Ô mai, xí muội	2(omai đào)	190-140(sỉ)	台北譽展蜜餞行	https://www.facebook.com/share/p/1cYsYzCjyY/?mibextid=wwXIfr	https://tw.shp.ee/Nv68BzUf
40	Trà gừng táo đỏ	1	390k-320sỉ	Sthi - shopee	https://www.facebook.com/share/p/1HmzJgJJfL/?mibextid=wwXIfr
41	Thỏi vàng	1	699k-sỉ600	Costco	https://www.facebook.com/share/1CNwZEu3qE/?mibextid=wwXIfr
42	Bánh my motto tiramisu	1	550k-450sỉ	Costco	https://www.facebook.com/share/1KqNouAe6m/?mibextid=wwXIfr
43	Phấn phủ kiềm dầu	4	200-sỉ150	Wastson ở Ximending	https://www.facebook.com/share/1EFioUJZiP/?mibextid=wwXIfr
44	Set trà tenren loại 3h	1	499-410sỉ	Tenren	https://www.facebook.com/share/1CTZDs83bX/?mibextid=wwXIfr
45	Cao tì bà quả la hán	1	490-410sỉ	Hiệu thuốc	https://www.facebook.com/share/1ETc2PDmid/?mibextid=wwXIfr
46	Cao lê likao	2	390-320sỉ	Hiệu thuốc	https://www.facebook.com/share/1ZUr21gafc/?mibextid=wwXIfr
47	Máy pha cafe	1	1900k	Shopee	https://tw.shp.ee/3AWXzCSq
48	Kẹo hsin tung yang	1(truyền thống)- 1( đường nâu)	190k	Hsin tung yang	https://www.facebook.com/share/1AEz7KwMrk/?mibextid=wwXIfr
49	Bánh dứa mini	1	290k -sỉ230k	Fong Da Coffe - No. 42, Chengdu Rd, Wanhua District, Taipei City (台北市萬華區成都路42號 - Khu Tây Môn Đinh / Ximending).	https://www.facebook.com/share/1EEz7sYkPN/?mibextid=wwXIfr
50	Bánh đậu xanh hsin tung yang	1	380k-300sỉ	Hsin tung yang	https://www.facebook.com/share/p/1ESbzesdah/?mibextid=wwXIfr
51	Trà sữa cô gái	20 gói	110-200k	Costco	https://www.facebook.com/share/p/1JMs5MG7em/?mibextid=wwXIfr
52	Lạp xưởng cầu đen	1(truyền thống)-1(rượu)	520/500-	Black Bridge Hankou Store 黑橋牌《漢口店》(西門町)	https://www.facebook.com/share/p/1A2g1eHqjk/?mibextid=wwXIfr
53	Cafe old town	2(cf&creamer)	350k	Sthi-shopee	https://www.facebook.com/share/p/1Vaj1B2KRX/?mibextid=wwXIfr	https://tw.shp.ee/iJvCatZg
54	Kẹo starbucks (mâm xôi)	1(mâm xôi)	180k	Startbuck/ shopee	https://www.facebook.com/share/p/1JC8bHMe4v/?mibextid=wwXIfr
55	Kẹo mút tuổi thơ	1(truyền thống)	150-260k	Shopee	https://www.facebook.com/share/p/1FJvRyETiF/?mibextid=wwXIfr	https://tw.shp.ee/cReHmFRL`;

export function buildHangDai2612Products(
  ownerId: string,
  createdByUid: string,
  createdByEmail: string
): Array<Omit<Product, 'id'> & { id: string }> {
  const parsed = parseManualSheetTsv(HANG_DAI_2612_RAW_TSV, 'TW', 'TW2612');
  const now = Date.now();

  return parsed.map((item, idx) => ({
    id: `tw2612-${String(idx + 1).padStart(2, '0')}-${ownerId.slice(0, 6)}`,
    sku: item.sku,
    name: item.name,
    category: item.category,
    batchName: 'Hàng Đài 26/12',
    originCountry: 'TW',
    unit: item.unit,
    shelfLocation: 'Đợt Hàng Đài 26/12',
    variantBreakdown: item.variantBreakdown,
    pickupStatus: item.pickupStatus,
    foreignPrice: item.costPrice > 0 ? Math.round(item.costPrice / 815) : 0,
    foreignCurrency: COUNTRY_DEFAULT_CURRENCY.TW,
    costPrice: item.costPrice,
    wholesalePrice: item.wholesalePrice,
    minWholesaleQty: 5,
    retailPrice: item.retailPrice,
    priceNote: item.priceNote,
    stockQty: item.stockQty,
    minStockAlert: 2,
    imageUrl: '',
    supplierName: item.supplierName,
    sourceLink: item.sourceLink,
    fbLink: item.fbLink,
    nativeKeyword: item.nativeKeyword,
    notes: item.variantBreakdown
      ? `Phân loại: ${item.variantBreakdown} | Giá gốc sheet: ${item.priceNote}`
      : `Giá gốc sheet: ${item.priceNote}`,
    ownerId,
    createdByUid,
    createdByEmail,
    createdAt: now - (55 - idx) * 20,
    updatedAt: now,
  }));
}

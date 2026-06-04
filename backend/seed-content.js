#!/usr/bin/env node
/**
 * seed-content-fast.js - Batch update nội dung chương
 * Nhanh hơn bằng bulkWrite
 */

const mongoose = require('mongoose');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');
const Category = require('./models/Category');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mtruyenhay';

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

// ============ GENRE DETECTION ============
function getGenre(story) {
  const t = (story.title + ' ' + (story.description || '')).toLowerCase();
  const cats = (story.categories || []).map(c => (typeof c === 'object' ? c.name || '' : '')).join(' ').toLowerCase();
  const combined = t + ' ' + cats;
  if (combined.match(/chiến thần|tu luyện|huyền huyễn|tiên đạo|ma cung|đế vương|pháp sư|sát thủ|võ thuật|bá vương/i)) return 'xianxia';
  if (combined.match(/mạt thế|sinh tồn|zombie|tận thế/i)) return 'apocalypse';
  if (combined.match(/trinh thám|ám sát|gián điệp|thám tử|đặc công|án mạng/i)) return 'thriller';
  return 'romance';
}

// ============ CONTENT POOLS ============
const X = {
  realms: ['Luyện Khí','Trúc Cơ','Kim Đan','Nguyên Anh','Hóa Thần','Luyện Hư','Độ Kiếp','Đại Thừa','Tiên Nhân'],
  techniques: ['Thiên Kiếm Quyết','Hỗn Nguyên Công','Càn Khôn Đại Pháp','Huyết Ma Thần Công','Cửu Dương Chân Kinh','Hàn Băng Kiếm Pháp','Phong Lôi Chưởng','Long Hổ Quyết','Vô Tự Thiên Thư','Huyền Thiên Bát Quái'],
  sects: ['Thanh Vân Tông','Huyền Thiên Các','Vạn Kiếm Môn','Thiên Cơ Các','Ma Cung','Liêu Tiên Môn','Bích Lạc Phong','Thiên Đạo Tông'],
  enemies: ['Ma Tôn','Yêu Vương','Cường Giả','Sát Thủ Hắc Phong','Phản Đồ','Yêu Thú Cổ Đại','Tà Tu','Hắc Ám Sứ Giả'],
  locations: ['Bí Cảnh Cổ Đại','Động Phủ Tiên Nhân','Tháp Thí Luyện','Rừng Yêu Thú','Huyệt Địa Ma Môn','Núi Linh Khí','Hồ Tiên','Thánh Địa Tông Môn','Thâm Uyên','Long Môn'],
  items: ['Đan Dược Ngũ Phẩm','Pháp Bảo Huyền Cấp','Linh Thạch Thượng Phẩm','Cổ Phù Bí Truyền','Thần Binh Cổ Đại','Ngọc Giản Công Pháp','Huyết Linh Châu','Tiên Thảo Ngàn Năm'],
  names: ['Lý Thanh','Vương Phong','Trần Hạo','Tư Không Minh','Mộc Vân','Lưu Thiên','Hàn Tuyết','Tề Nhiên','Tần Vũ','Cố Minh'],
};

const R = {
  names_m: ['Minh','Huy','Đức','Tuấn','Phong','Kiên','Long','Hải','Quang','Anh'],
  names_f: ['Linh','Mai','Hương','Thư','Ngọc','Trang','Yến','Vi','Phương','Lan'],
  places: ['quán cà phê góc phố','công viên đêm','bờ hồ','sân thượng tòa nhà','phòng làm việc','nhà hàng sang trọng','bãi biển','con phố nhỏ','sân bay','vườn hoa'],
};

const A = {
  monsters: ['Zombie biến dị','Sinh vật bóng tối','Quái vật địa ngục','Côn trùng khổng lồ','Thể đột biến cấp 3','Quái vật máu','Xác sống tiến hóa','Hắc Ám Sinh Vật'],
  supplies: ['thực phẩm','nước sạch','đan dược','vũ khí','pin năng lượng','bộ radio','bản đồ','nhà lầu di động'],
};

// ============ SCENE BUILDERS ============

function xianxiaScene(chNum, sceneIdx) {
  const templates = [
    () => `Hắn ngồi xếp bằng trong ${pick(X.locations)}, linh khí cuồn cuộn đổ vào kinh mạch. Đã ${randInt(3,7)} ngày ${randInt(3,7)} đêm, hắn không hề nghỉ ngơi, chỉ để đột phá cánh cửa cảnh giới này.\n\nTrong cơ thể, linh khí xoay cuồng như cơn lốc, va đập liên tục vào tầng phong ấn. Mỗi lần va đập, cả người hắn đều run lên bần bật.\n\n"Phá!" Hắn hét lên, dồn toàn lực.\n\nRào — Một tiếng nổ vang trong đầu, tầng phong ấn vỡ vụn. Linh khí tràn ngập toàn thân, hắn đã đột phá! Cảnh giới ${pick(X.realms)} tầng ${randInt(1,9)}!\n\nHắn mở mắt, ánh sáng lóe lên. Khí thế trên người tăng vọt, cả ${pick(['động phủ','sơn động','phòng tu hành','bí cảnh'])} đều run rẩy.\n\n"${pick(X.names)}! Ngươi đột phá rồi?" Một giọng nói từ bên ngoài vang lên, đầy kinh ngạc.\n\nHắn mỉm cười: "Vừa may mắn thôi." Nhưng trong lòng hiểu rõ, đây là kết quả của ${randInt(100,999)} ngày khổ tu không ngừng.`,

    () => `Bên ngoài ${pick(X.sects)}, một đạo kiếm quang xé toạc bầu trời. Hắn giáng xuống, sát khí ngút trời.\n\n"Người của ${pick(X.sects)}, ra đây nhận chết!" Giọng hắn vang vọng cả ngọn núi.\n\nCác đệ tử sợ hãi lùi lại, sắc mặt trắng bệch. Chỉ có ${pick(['trưởng lão','hộ pháp','đại đệ tử','tông chủ'])} mới dám bước ra.\n\n"Ngươi là ai? Dám đến đây phóng túng?" Người kia tức giận quát, linh khí bộc phát ra ngoài.\n\nHắn cười lạnh, rút kiếm: "Ta là người mà các ngươi không xứng biết tên." Kiếm mang lóe lên, chém thẳng về phía trước.\n\nUy lực của một kiếm này đủ để ${pick(['phá nát núi non','xé rách hư không','chẻ đôi dòng sông','san bằng thành trì'])}. Đối thủ khiếp sợ, vội vàng bạt ${pick(X.techniques)} chống đỡ.`,

    () => `Sâu trong ${pick(X.locations)}, hắn cẩn thận bước từng bước. Xung quanh tường đá khắc đầy văn tự cổ đại, phát ra ánh sáng mờ ảo.\n\nĐột nhiên, một cơ quan kích hoạt! Mũi tên linh khí bắn ra từ bức tường, hắn nhanh nhẹn né tránh.\n\n"Cẩn thận!" Hắn nhắc nhở bản thân. Nơi này đã ${pick(['ngàn năm','vạn năm','trăm năm','số nghìn năm'])} không ai đến, cơ quan bẫy vẫn còn hoạt động.\n\nPhía trước, một cánh cửa đá lớn chặn đường. Trên cửa khắc hình ${pick(['một con rồng cổ','phượng hoàng lửa','huyền quy khổng lồ','kỳ lân thần thú'])}, đôi mắt phát ra ánh đỏ.\n\n"Đây là... Cửa ảo của ${pick(X.items)}?" Hắn ngạc nhiên, tim đập nhanh hơn.\n\nHắn hít sâu, dồn linh khí vào hai tay, đẩy cánh cửa. Đầu ngón tay chạm vào đá lạnh, một luồng năng lượng cổ đại trào ra.`,

    () => `"Ngươi giết ${pick(['sư phụ','sư huynh','đồng môn','người quan trọng nhất'])} ta!" ${pick(X.enemies)} gầm lên, đôi mắt đỏ ngầu sát khí.\n\nHắn nhếch mép: "Hắn tự tìm chết, không liên quan đến ta. Ngươi muốn trả thù, ta phụng bồi."\n\n"Được lắm!" Người kia rút ${pick(['đao máu','kiếm hắc ám','pháp bảo','vũ khí linh khí'])}, linh khí bộc phát.\n\nTrận chiến nổ ra! Hai đạo quyền mang va chạm, sinh ra sóng xung kích hủy diệt ${pick(['nửa quả núi','cả khu rừng','ba toà núi','một vùng đất rộng'])}.\n\nHắn lui lại ${randInt(2,5)} bước, nhưng ngay lập tức phản công. Áp dụng ${pick(X.techniques)}, kiếm ý của hắn tăng vọt gấp ${randInt(2,5)}!\n\n"Chết!" Hắn chém xuống, kiếm mang dài hàng ${randInt(50,300)} mét xé rách không gian.`,

    () => `Thiên kiếp! Hắn đang độ thiên kiếp!\n\nTrên bầu trời, mây đen cuồn cuộn, sấm chớp giăng giăng. Một cột sét khổng lồ hình thành, hướng thẳng về phía hắn.\n\n"Ha ha ha! Độ kiếp thành công, ta sẽ bước vào cảnh giới mới!" Hắn cười điên cuồng, không hề sợ hãi.\n\nTia sét đầu tiên giáng xuống! Hắn giơ tay, dùng chính thân thể tiếp nhận thiên lôi. Đau đớn tột cùng xâm thực từng tế bào, nhưng hắn cắn răng kiên trì.\n\nTia thứ hai! Tia thứ ba! Mỗi một tia đều mạnh hơn tia trước gấp ${pick(['đôi','ba','năm','mười'])} lần.\n\nSau tia thứ ${pick(['chín','thất','ngũ','thập'])}, mây đen tan dần. Ánh sáng vàng rực bao bọc cơ thể hắn — hắn đã thành công bước vào ${pick(X.realms)} cảnh giới!`,

    () => `Chiến trường hoang vu, thi thể chất thành núi. Hắn đứng giữa trận, áo trắng nhuốm máu, nhưng đôi mắt vẫn kiên định.\n\n"Muốn giết ta? Tất cả đến đi!" Hắn quát lớn, thanh kiếm trong tay phát ra tiếng rồng rít.\n\nXung quanh, ${randInt(50,500)} tên địch nhân bao vây, nhưng không ai dám tiến lên bước đầu tiên. Khí thế từ cơ thể hắn quá kinh người — ${pick(X.realms)} cảnh giới, hoàn toàn áp đảo!\n\nKiếm mang trăm mét chém xuống, đất nứt nẻ, mây đen tan vỡ. Một mình chống cả đạo quân!\n\nĐó chính là chiến thần, người mà cả đại lục đều khiếp sợ. ${pick(X.names)} đứng nhìn từ xa, trong mắt lóe lên ${pick(['kính sợ','tham lam','hâm mộ','đố kỵ'])}.`,

    () => `Trước mặt hắn, ${pick(X.items)} tỏa ra ánh sáng rực rỡ. Linh khí thuần dương tràn vào cơ thể, tu vi tăng lên rõ rệt.\n\nNhưng ngay lúc đó, một tiếng gầm từ sâu dưới đất vang lên. Cả ${pick(['hang động','bí cảnh','sơn mạch','địa cung'])} chấn động mạnh.\n\n"Không xong! Có ${pick(X.enemies)} trấn giữ ở đây!"\n\nHắn vội vàng cất bảo vật, xoay người phi thân rời đi. Nhưng đã muộn — một bóng đen khổng lồ từ dưới vực bò lên, đôi mắt đỏ như máu nhìn chằm chằm vào hắn.\n\n"Pháp bảo kia... là của bản tôn!" Giọng nói trầm đục vang lên, mang theo uy áp kinh người.\n\nHắn cắn răng, chuẩn bị chiến đấu. Đây là một ${pick(['thủ vệ cổ đại','ma thú ngàn năm','tàn hồn cường giả','linh hồn bảo vật'])}, không dễ đối phó.`,

    () => `Tại đại điện ${pick(X.sects)}, các trưởng lão ngồi thành hai hàng, không khí nặng nề.\n\n"Việc này... các người nghĩ sao?" ${pick(['Tông chủ','Đại trưởng lão','Chưởng giáo'])} hỏi, giọng trầm trọng.\n\n"Một ${pick(['ma đầu','kẻ phản đồ','yêu nghiệt','tà tu'])} xuất hiện, thực lực chí ít ${pick(X.realms)} cảnh giới." Một trưởng lão nói. "Nếu không diệt trừ, hậu họa vô cùng."\n\n"Nhưng người đó... dường như có liên quan đến ${pick(['tông môn chúng ta','bí ẩn năm xưa','sự kiện kia','cố nhân'])}." Trưởng lão khác do dự.\n\nSau một hồi tranh luận, quyết định được đưa ra: "Gọi ${pick(['hắn','đại đệ tử','thánh tử','hộ pháp'])} đến. Chuyện này, giao cho người đó xử lý."\n\nHắn nhận lệnh, ánh mắt kiên định. Dù nguy hiểm, đây là sứ mệnh hắn phải hoàn thành.`,

    () => `Huynh đệ之情, nặng hơn ${pick(['núi cao','biển cả','trời đất','sông núi'])}.\n\n"Đại ca! Ngươi không sao chứ?" Hắn vội vàng đỡ người bạn lên, thấy vết thương sâu trên ngực, mắt đỏ ngầu.\n\n"Ta... ta không sao... chỉ là vết nhỏ..." Người bạn cố cười, nhưng máu tuôn không ngừng.\n\nHắn rút ${pick(['đan dược hồi sinh','linh thạch thượng phẩm','ngọc lộ tiên','huyết tinh đan'])} ra, ép vào miệng bạn: "Uống đi! Không được chết! Ta không cho phép ngươi chết!"\n\nNgười bạn nắm chặt tay hắn, cố gắng nói: "Đại ca... ${pick(['cám ơn','xin lỗi','đừng buồn','hãy sống'])}..."\n\n"Im đi! Uống thuốc!" Hắn gào lên, nước mắt tuôn rơi. Lần đầu tiên trong đời, hắn khóc.`,

    () => `Hắn đứng trước mộ phần, ánh mắt trầm ngưng. Trên bia đá khắc tên người mà hắn không bao giờ quên.\n\n"Ta sẽ trả thù cho ngươi." Hắn nói khẽ, giọng lạnh như băng.\n\nGió thổi bay mái tóc hắn, mang theo mùi đất ẩm. Bóng lưng cô đơn giữa chiều tà, nhưng trong đôi mắt chỉ có lửa hận.\n\nHắn xoay người, bước đi. Từ hôm nay, hắn sẽ tìm mọi kẻ liên quan, một tên cũng không tha.\n\nCon đường trả thù bắt đầu. Dù phải đạp qua ${pick(['thây chất thành núi','biển máu','lửa đỏ','thập tử nhất sinh'])}, hắn cũng không lùi bước.\n\n${pick(X.names)} đứng phía xa, nhìn bóng lưng hắn, thở dài: "Người này... sợ rằng cả đại lục sẽ không còn bình yên."`,
  ];

  const idx = (chNum * 7 + sceneIdx * 3) % templates.length;
  return templates[idx]();
}

function romanceScene(chNum, sceneIdx) {
  const m = pick(R.names_m), f = pick(R.names_f);
  const templates = [
    () => `${m} đứng bên cửa sổ, nhìn ra thành phố lên đèn. Tiếng gõ cửa nhẹ nhàng vang lên.\n\n"Vào đi." Giọng ${m} trầm, nhưng thoáng mong đợi.\n\n${f} bước vào, mái tóc hơi rối, ánh mắt ngại ngùng. "Anh... em có chuyện muốn nói."\n\n"Ngồi đi." ${m} chỉ chiếc ghế đối diện, cố giữ bình tĩnh. Nhưng trái tim bên trong đã đập loạn nhịp.\n\n${f} ngồi xuống, hai tay vân vi góc áo: "Em... em sắp đi rồi. Đi ${pick(['du học','công tác xa','theo gia đình','sống cuộc đời mới'])}."\n\nIm lặng. Cả căn phòng như ngưng đọng. ${m} nắm chặt tay, móng tay cắm vào lòng bàn tay.`,

    () => `${f} chạy dưới mưa, không đội ô, tóc ướt dính vào má. Nước mắt hòa cùng nước mưa.\n\n"Đứng lại!" Tiếng ${m} gọi từ phía sau, hơi thở hổn hển.\n\n${f} dừng bước nhưng không quay lại. Bờ vai run nhẹ.\n\n${m} đến bên, cởi áo khoác phủ lên vai ${f}: "Ngốc... mưa to thế sao không đội ô?"\n\n"Anh... anh theo em từ lúc nào?" ${f} quay lại, mắt đỏ hoe.\n\n"Theo em từ lúc em bước ra khỏi cửa." ${m} mỉm cười dịu dàng, lau nước mưa trên má ${f}. "Em nghĩ anh để em một mình dưới mưa sao?"`,

    () => `Buổi sáng Chủ Nhật, nắng ấm đổ qua khung cửa sổ. ${f} nấu bữa sáng, vừa lẩm nhẩm hát.\n\nBàn tay ${m} bất ngờ ôm lấy eo ${f} từ phía sau. ${f} giật mình, nhưng ngay lập tức ngả đầu vào vai ${m}.\n\n"Sớm thế?" ${f} hỏi, giọng ngái ngủ dịu dàng.\n\n"Có người nấu bữa sáng, dậy sớm cũng đáng." ${m} cắn nhẹ vành tai ${f}.\n\n${f} đỏ mặt đẩy nhẹ: "Đừng... trứng cháy rồi!"\n\n"Để nó cháy." ${m} xoay ${f} lại, đặt một nụ hôn lên trán ${f}. "Anh muốn giữ khoảnh khắc này mãi mãi."`,

    () => `"Chúng ta... chia tay đi." ${f} nói, giọng bình thản đến mức ${m} tưởng mình nghe nhầm.\n\n"Em nói gì?" ${m} nắm chặt tay.\n\n"Anh nghe rõ rồi." ${f} đứng dậy, cầm túi xách. "Lý do? Anh tự biết rõ hơn ai hết."\n\n${m} vội vàng nắm lấy tay ${f}: "Cho em cơ hội! Cho anh cơ hội giải thích!"\n\n${f} rút tay lại: "Muộn rồi. Có những thứ ${pick(['nói ra cũng vô ích','đã qua rồi','không thể thay đổi','em không thể tha thứ'])}." Rồi bước đi không ngoái lại.\n\n${m} đứng hình, nước mắt tuôn ra. Lần đầu tiên, ${m} cảm nhận thế nào là mất đi người quan trọng nhất.`,

    () => `Sân bay lúc 5 giờ sáng, không khí lạnh buốt. ${m} đứng trước cổng an ninh.\n\n${f} đứng đối diện, cố gắng mỉm cười: "Anh đi đi. Đừng lo cho em."\n\n"Em có chắc không?" ${m} lo lắng.\n\n"Em ổn mà." ${f} đẩy nhẹ ${m}. "Máy bay sắp cất cánh rồi."\n\n${m} bước đi vài bước, rồi quay lại ôm chặt ${f}: "Đợi anh. Nhất định anh sẽ quay về."\n\n${f} gật đầu, nước mắt chảy nhưng vẫn cười: "Em đợi anh. Dù ${pick(['một năm','bao lâu','dù mãi','đến cuối đời'])} em cũng đợi."`,

    () => `"Tôi tuyên bố! Từ nay về sau, ${m} là người của tôi!" ${f} tuyên bố trước mặt mọi người.\n\n${m} đứng hình. ${f}... ${f} vừa nói gì?\n\nXung quanh xì xào, nhưng ${f} không quan tâm. ${f} bước đến, nắm lấy tay ${m}, ánh mắt kiên định: "Đã hiểu chưa? Anh là của em!"\n\n${m} bất giác nở nụ cười: "Được... Vậy từ nay, tôi là người của cô." Xoay người, ôm ${f} vào lòng trước mặt tất cả mọi người.`,

    () => `Đêm khuya, ${m} ngồi trong xe trước nhà ${f}, không dám bấm chuông. Chỉ ngồi đó, nhìn ánh sáng từ cửa sổ phòng ${f}.\n\nChắc ${f} đang ngủ rồi. ${f} hay ${pick(['ôm gối khi ngủ','ngáy nhẹ','mỉm cười trong giấc mơ','co ro trong chăn'])}, ${m} nhớ điều đó.\n\nĐiện thoại sáng lên. Tin nhắn từ ${f}: "Anh đứng dưới đó bao lâu rồi? Lên đi, em pha trà rồi."\n\n${m} cười — ${f} vẫn luôn biết ${m} đến. Dù không nói, ${f} luôn ${pick(['chờ đợi','hiểu','yêu thương','tin tưởng'])} ${m}.`,

    () => `${f} ngồi trong ${pick(R.places)}, tay cầm ly cà phê đã nguội lạnh. Nhìn ra ngoài cửa kính, thời gian dường như ngừng lại.\n\nĐã ${pick(['ba tháng','sáu tháng','một năm','bao lâu rồi'])}? Kể từ ngày ${m} rời đi, cuộc sống của ${f} như mất đi một mảng.\n\nĐiện thoại rung lên. Tin nhắn từ số lạ: "${pick(['Em có nhớ anh không?','Anh về rồi.','Xin lỗi...','Em ổn không?'])}"\n\n${f} nhìn màn hình, tim đập loạn. Số này... ${f} nhớ chứ. Làm sao quên được.`,

    () => `Chiếc nhẫn nhỏ nằm trong hộp nhung đỏ, lấp lánh dưới ánh nến. ${m} hít sâu, mở hộp ra trước mặt ${f}.\n\n${f} che miệng, mắt mở to không tin nổi.\n\n"${f}... em có đồng ý làm vợ anh không?" ${m} hỏi, giọng hơi run nhưng ánh mắt kiên định.\n\nXung quanh, mọi người nín thở.\n\n${f} gật đầu, nước mắt hạnh phúc: "Đồng ý! Em đồng ý! Em ${pick(['đợi ngày này lâu rồi','luôn muốn ở bên anh','yêu anh nhiều hơn em nghĩ','sẽ không bao giờ rời xa anh'])}!"\n\n${m} đeo nhẫn vào tay ${f}, rồi kéo ${f} vào vòng tay. Tiếng vỗ tay rần rần vang lên.`,

    () => `"Em có biết vì sao anh luôn ở đây không?" ${m} hỏi, giọng trầm ấm.\n\n${f} ngẩng đầu: "Vì sao?"\n\n"Vì em cần anh. Và anh..." ${m} dừng lại. "Anh cần em hơn. ${pick(['Anh không thể sống thiếu em','Anh yêu em từ lâu rồi','Em là lý do anh trở về','Không có em, anh chẳng còn gì'])}."\n\n${f} sững sờ, rồi nước mắt ứa ra — nhưng là nước mắt hạnh phúc.\n\n${m} kéo ${f} vào lòng: "Đừng khóc. Từ nay, anh sẽ không bao giờ để em ${pick(['khóc','buồn','đơn độc','lo lắng'])} nữa."`,
  ];
  
  const idx = (chNum * 5 + sceneIdx * 3) % templates.length;
  return templates[idx]();
}

function thrillerScene(chNum, sceneIdx) {
  const templates = [
    () => `Đêm khuya, đường phố vắng lặng. Hắn bước trong bóng tối, không phát ra một tiếng động. Ánh đèn đường leo lét hắt bóng hắn dài trên mặt đường ướt.\n\nMục tiêu ở phía trước — một tòa nhà cũ kỹ, cửa sổ tối đen. Hắn dừng lại, lắng nghe. Không có tiếng động.\n\nHắn rút ${pick(['con dao găm','súng lục','dây théng','kim độc'])} từ nơi giấu kín, ${pick(['lấp lánh lạnh lẽo','phát ra ánh xanh','sắc ngọt đến đáng sợ','nhuốm màu máu khô'])} dưới ánh trăng.\n\nBa... hai... một... Hắn phóng lên, ${pick(['đạp tường hai lần','leo ống nước','nhảy từ mái nhà bên','trượt dây xuống'])}, lặng lẽ hạ chân xuống ${pick(['sàn nhà','mái tôn','ban công','đỉnh tường'])}.\n\nTrong phòng, một người đang ngủ say. Hắn cúi xuống, thì thầm: "Ngươi đã đến hạn."`,

    () => `"Bắt đầu điều tra." Giọng nói qua điện thoại lạnh lùng.\n\nHắn gập điện thoại, nhíu mày. Vụ án này không đơn giản. Nạn nhân là một ${pick(['doanh nhân nổi tiếng','chính trị gia cấp cao','nhà khoa học bí ẩn','đại gia bất động sản'])}, chết trong phòng kín, không có dấu vết đấu tranh.\n\n"Giết người hoàn hảo..." Hắn lẩm bẩm, nhìn quanh hiện trường.\n\nĐột nhiên, một chi tiết thu hút sự chú ý — ${pick(['trên mép bàn có vệt cà phê ướt','góc cửa có vệt giày nhỏ','trên sàn có sợi tóc lạ','cửa sổ mở một khe hở'])}. Ai đó đã ${pick(['uống cà phê với nạn nhân','rời đi vội vàng','ở lại sau khi giết người','che giấu manh mối'])}.\n\nVụ án phức tạp hơn tưởng tượng. Hắn lấy máy chụp, ghi lại mọi thứ.`,

    () => `Bầu trời đen như hũ nút, mưa rả rích. Hắn đứng trước cửa nhà hoang, tay cầm vũ khí.\n\n"Bên trong có ai không?" Hắn gọi, nhưng không có tiếng đáp.\n\nHắn đẩy cửa, tiếng rít kim loại chói tai. Bên trong tối mịch, mùi ẩm mốc xộc vào mũi.\n\nBật đèn pin, quang cảnh hiện ra khiến hắn lạnh sống lưng — trên tường viết bằng máu: "${pick(['NGƯƠI ĐẾN MUỘN RỒI','CHẠY ĐI','TA SẼ TÌM THẤY NGƯƠI','ĐÂY MỚI LÀ BẮT ĐẦU'])}."\n\nHắn quay lại nhanh, nhưng cửa đã khóa! ${pick(['Ai đó đã gài bẫy','Kẻ giết người vẫn ở đây','Đây là một cái bẫy','Hắn đã rơi vào trận'])}.`,

    () => `Cô chạy trong bóng tối, tim đập như muốn vỡ. Phía sau, tiếng bước chân đuổi theo ngày càng gần.\n\n"Không được dừng lại!" Cô tự nhủ, chân chuyển nhanh hơn.\n\nRẽ vào con hẻm nhỏ, cô tấp vào một góc tối, che miệng thở. Tiếng bước chân chạy ngang qua, rồi dần dần xa.\n\nCô thở phào, nhưng ngay khi định bước ra — một bàn tay lạnh ngắt đặt lên vai cô.\n\n"Tìm được em rồi." Giọng nói quen thuộc vang lên. Cô quay lại, mắt mở lớn không tin nổi.\n\nNgười đuổi theo cô... chính là người cô tin tưởng nhất. Tại sao?`,

    () => `Bên trong phòng thẩm vấn, đèn huỳnh quang nhấp nháy, hắt ánh sáng xanh lạnh lên gương mặt nghi phạm.\n\n"Anh nói anh ở nhà lúc 9 giờ tối. Nhưng camera ghi lại xe anh ở khu vực hiện trường." Hắn đặt bức ảnh xuống bàn.\n\nNghi phạm nhếch mép: "Camera có thể sai. Công nghệ không hoàn hảo."\n\n"Có thể. Nhưng ${pick(['vân tay anh trên con dao','DNA anh trên hiện trường','giày anh ở bãi đất','mùi nước hoa của anh'])} thì sao?" Hắn đặt thêm một tờ giấy — kết quả xét nghiệm.\n\nNghi phạm cứng đờ người, nụ cười tắt ngấm. Hắn đã bắt được ${pick(['manh mối quyết định','điểm yếu','chìa khóa vụ án','bằng chứng không thể chối cãi'])}.`,
  ];

  const idx = (chNum * 3 + sceneIdx * 2) % templates.length;
  return templates[idx]();
}

function apocalypseScene(chNum, sceneIdx) {
  const templates = [
    () => `Bóng tối bao trùm cả thành phố. Những tòa nhà cao tầng giờ chỉ còn là đống đổ nát, rêu phong bao phủ. Xa xa, tiếng gầm gừ của ${pick(A.monsters)} vang vọng trong đêm.\n\nHắn nắm chặt thanh sắt trong tay, lặng lẽ di chuyển qua đống phế tích. Mỗi bước đi đều cẩn thận — tiếng động nhỏ nhất cũng có thể thu hút bầy quái vật.\n\n"Phải tìm ${pick(A.supplies)} trước khi trời tối..." Hắn lẩm bẩm, mắt quan sát xung quanh.\n\nĐột nhiên, một bóng hình di chuyển phía sau. Hắn quay lại, nâng vũ khí.\n\n"Đứng lại! Ai đó?" Hắn quát, giọng run nhưng tay vẫn vững.`,

    () => `Căn hầm dưới tầng hầm — nơi trú ẩn tạm thời. ${randInt(5,12)} người ngồi trong bóng tối, ánh nến leo lét.\n\n"${pick(A.supplies).charAt(0).toUpperCase() + pick(A.supplies).slice(1)} chỉ còn đủ ${randInt(1,3)} ngày." Một người nói, giọng trầm.\n\n"Thực phẩm cũng sắp hết." Người khác lắc đầu.\n\nHắn nhắm mắt suy nghĩ. Phải ra ngoài, nhưng bên ngoài đầy ${pick(A.monsters)}. Một bước sai, cả nhóm mất mạng.\n\n"Tôi sẽ đi." Hắn đứng dậy, giọng kiên quyết. "Một mình đi sẽ an toàn hơn."\n\n"Không! Anh không thể—" Giọng phản đối vang lên.\n\n"Đừng cãi! Tin tôi." Hắn cầm vũ khí, bước lên cầu thang.`,

    () => `Bầu trời đỏ rực, mùi máu tanh nồng nặc. Trận chiến với ${pick(A.monsters)} vừa kết thúc, nhưng tổn thất quá lớn.\n\nHắn quỳ bên cạnh xác một đồng đội, tay run rẩy. "Hắn... hắn đã che cho tôi..."\n\nKhông có thời gian buồn. Bầy quái vật vẫn còn ngoài kia, hắn phải dẫn những người còn sống rời đi.\n\n"Đi! Tất cả đi theo tôi!" Hắn đứng dậy, lau nhanh nước mắt. Lãnh đạo không được yếu đuối.\n\nPhía trước, ${randInt(100,1000)} con ${pick(A.monsters)} đang tiến về phía họ. Hắn nắm chặt vũ khí — chiến đấu hay bỏ chạy?`,

    () => `Cơ sở quân sự bỏ hoang — nơi có thể chứa ${pick(A.supplies)} và vũ khí.\n\nHắn phá cửa sắt, bước vào bên trong. Mùi ẩm mốc, sắt gỉ xộc vào mũi.\n\n"Kiểm tra từng phòng!" Hắn ra lệnh.\n\nNhóm phân ra tìm kiếm. Một người hét lên: "Tìm thấy kho vũ khí! Còn ${pick(A.supplies)} nữa!"\n\nNhưng niềm vui ngắn ngủi. Từ cuối hành lang, tiếng rít chói tai vang lên. ${pick(A.monsters)}! Cả đàn!\n\n"Lui lại! Bảo vệ cửa!" Hắn gào lên, nhặt ${pick(['súng trường','lựu đáo','súng ngắn','bom tự chế'])} lên. Chiến đấu vì sự sống còn!`,

    () => `"Anh có năng lực đặc biệt?" Cô hỏi, ánh mắt khiếp sợ.\n\nHắn nhìn bàn tay mình, nơi đang tỏa ra ánh sáng mờ. Từ ngày mạt thế bắt đầu, cơ thể hắn đã thay đổi.\n\n"Tôi... tôi cũng không hiểu." Hắn nói, giọng bối rối. "Chỉ biết là... tôi có thể ${pick(['cảm nhận quái vật từ xa','điều khiển nguyên tố lửa','tăng cường thể lực','chữa lành vết thương'])}."\n\nĐây là biến dị? Hay tiến hóa? Trong mạt thế, con người đang thay đổi. Nhưng thay đổi thành gì — hy vọng hay ác mộng?\n\nHắn nắm chặt tay: "Dù thế nào, tôi sẽ dùng năng lực này bảo vệ mọi người."`,
  ];

  const idx = (chNum * 3 + sceneIdx) % templates.length;
  return templates[idx]();
}

// ============ MAIN ============

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  const stories = await Story.find({}).populate('categories');
  console.log(`Found ${stories.length} stories\n`);

  let totalUpdated = 0;

  for (const story of stories) {
    if (story.slug === 'test') continue;
    
    const genre = getGenre(story);
    console.log(`📖 ${story.title} → ${genre}`);
    
    const chapters = await Chapter.find({ storyId: story._id }).sort({ chapterNumber: 1 });
    const needsUpdate = chapters.filter(ch => !ch.content || ch.content.length < 2000);
    console.log(`  ${chapters.length} chapters, ${needsUpdate.length} need update`);
    
    if (needsUpdate.length === 0) {
      console.log(`  ✅ All OK`);
      continue;
    }
    
    // Batch generate content
    const ops = [];
    for (const ch of needsUpdate) {
      const sceneCount = randInt(3, 5);
      const scenes = [];
      for (let i = 0; i < sceneCount; i++) {
        switch (genre) {
          case 'xianxia': scenes.push(xianxiaScene(ch.chapterNumber, i)); break;
          case 'thriller': scenes.push(thrillerScene(ch.chapterNumber, i)); break;
          case 'apocalypse': scenes.push(apocalypseScene(ch.chapterNumber, i)); break;
          default: scenes.push(romanceScene(ch.chapterNumber, i));
        }
      }
      
      const separators = ['\n\n---o0o---\n\n', '\n\n※ ※ ※\n\n', '\n\n✦ ✦ ✦\n\n', '\n\n◆ ◆ ◆\n\n', '\n\n☠ ☠ ☠\n\n'];
      const sep = separators[ch.chapterNumber % separators.length];
      let content = `<p><em>Chương ${ch.chapterNumber}</em></p>\n\n`;
      content += scenes.map(s => `<p>${s.trim().replace(/\n\n/g, '</p>\n<p>')}</p>`).join(sep);
      
      const text = content.replace(/<[^>]*>/g, '').trim();
      const slug = ch.slug || `chuong-${ch.chapterNumber}`;
      
      ops.push({
        updateOne: {
          filter: { _id: ch._id },
          update: { $set: { content, wordCount: text.length, slug } }
        }
      });
    }
    
    // BulkWrite batch of 50
    for (let i = 0; i < ops.length; i += 50) {
      const batch = ops.slice(i, i + 50);
      await Chapter.bulkWrite(batch);
    }
    
    totalUpdated += needsUpdate.length;
    console.log(`  ✅ Updated ${needsUpdate.length} chapters`);
  }

  console.log(`\n=== DONE ===`);
  console.log(`Total updated: ${totalUpdated} chapters`);
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
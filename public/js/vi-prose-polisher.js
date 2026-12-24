/**
 * PaperInk Vietnamese Literary Prose Polisher & Curated Series Overviews
 * Shared UMD module (Browser + Node.js)
 *
 * Ensures series and book descriptions read like polished, natural Vietnamese
 * literary copy rather than literal machine translation.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PaperInkViProse = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  function canonicalSeriesLookupKey(name) {
    return String(name || '')
      .trim()
      .toLowerCase()
      .replace(/^(?:the|a|an)\s+/i, '')
      .replace(/[’‘`]/g, "'")
      .replace(/\s+/g, ' ');
  }

  // Hand-crafted, publication-grade literary Vietnamese overviews for active series
  const CURATED_SERIES_DESCRIPTIONS_VI = {
    'in death':
      'In Death là bộ tiểu thuyết trinh thám – giật gân tương lai trứ danh của Nora Roberts dưới bút danh J. D. Robb. Lấy bối cảnh thành phố New York giữa thế kỷ 21, câu chuyện xoay quanh Trung úy Đội Trọng án NYPSD Eve Dallas — nữ cảnh sát sắc sảo, kiên định với quá khứ nhiều thương tổn — cùng người chồng tỷ phú bí ẩn Roarke.\n\nĐồng hành cùng Đại úy Ryan Feeney, Thám tử Delia Peabody, Ian McNab và Tiến sĩ tâm lý học Charlotte Mira, Eve liên tục dấn thân vào những kỳ án đẫm máu giữa lòng đô thị hiện đại. Sức hút bền bỉ của bộ truyện nằm ở sự hòa quyện tinh tế giữa nhịp điều tra gay cấn, chiều sâu tâm lý nhân vật và tình cảm gắn bó đầy bản lĩnh của hai nhân vật chính.',

    'alex cross':
      'Alex Cross là bộ tiểu thuyết trinh thám hình sự và giật gân tâm lý ăn khách bậc nhất của James Patterson. Nhân vật trung tâm là Tiến sĩ Alex Cross — nhà tâm lý học pháp y kiêm cựu thám tử Sở Cảnh sát Washington, D.C., người về sau cộng tác cùng FBI trong những chuyên án đặc biệt nguy hiểm.\n\nKết hợp khả năng phác họa chân dung tâm lý tội phạm sắc bén với nghiệp vụ điều tra quả quyết, Alex Cross đối đầu những kẻ chủ mưu xảo quyệt và các tên sát nhân hàng loạt tàn nhẫn nhất nước Mỹ, trong khi luôn hết lòng bảo vệ gia đình cùng bà nội Nana Mama thân yêu.',

    'gabriel allon':
      'Gabriel Allon là bộ tiểu thuyết gián điệp – giật gân đẳng cấp quốc tế do Daniel Silva chấp bút. Tác phẩm xoay quanh Gabriel Allon, bậc thầy phục chế tranh cổ lừng danh khắp châu Âu, đồng thời là điệp viên tinh nhuệ — về sau trở thành người đứng đầu cơ quan tình báo Israel.\n\nTừ những phòng tranh cổ kính ở Rome, Venice hay London cho tới các chiến dịch truy kích khủng bố, sát thủ ngầm và mạng lưới tài phiệt xuyên quốc gia, Gabriel Allon luôn bước đi trên lằn ranh mong manh giữa người gìn giữ cái đẹp và chiến binh bảo vệ công lý, mang theo nỗi ám ảnh lịch sử cùng nguyên tắc danh dự bất di bất dịch.',

    'meg langslow':
      'Meg Langslow là bộ tiểu thuyết trinh thám nhẹ nhàng giàu duyên dáng và hài hước của Donna Andrews. Câu chuyện theo chân Meg Langslow — nữ nghệ nhân rèn mỹ thuật thông minh, nhanh trí sống tại thị trấn nhỏ Caerphilly, bang Virginia — người dường như luôn vô tình có mặt đúng lúc những vụ án mạng oái oăm nhất xảy ra.\n\nGiữa đại gia đình ồn ào nhưng ấm áp, hàng xóm lập dị, những sự kiện lễ hội sôi nổi và đủ loài chim gắn với tựa đề đầy chơi chữ ở mỗi tập, Meg kết hợp óc quan sát tinh tường với sự điềm tĩnh để lần ra sự thật trong bầu không khí vừa lôi cuốn vừa ngập tràn tiếng cười.',

    'joe ledger':
      'Joe Ledger là bộ tiểu thuyết hành động – giật gân khoa học viễn tưởng có nhịp độ dồn dập của Jonathan Maberry. Tác phẩm theo chân Joe Ledger, cựu cảnh sát Baltimore và lính biệt kích quân đội, được Cục Khoa học Quân sự (DMS) — một cơ quan tình báo tuyệt mật của chính phủ Mỹ — chiêu mộ.\n\nCùng đội đặc nhiệm Echo, Joe liên tiếp đối mặt những hiểm họa phi truyền thống vượt xa trí tưởng tượng: từ mầm bệnh biến dị, vũ khí sinh học tối tân cho đến các tổ chức khủng bố khoa học cực đoan đang âm mưu đẩy nhân loại tới bờ vực diệt vong.',

    'rogue team international':
      'Rogue Team International là phần tiếp nối đầy kịch tính trong vũ trụ Joe Ledger của Jonathan Maberry. Sau khi Cục Khoa học Quân sự (DMS) giải thể, Joe Ledger tập hợp những đặc vụ chống khủng bố tinh nhuệ nhất toàn cầu lập nên một lực lượng hành động độc lập, sẵn sàng nhận những nhiệm vụ mà không chính phủ nào dám công khai thừa nhận.\n\nVới nhịp văn dồn dập và tầm vóc toàn cầu, bộ truyện đưa người đọc vào cuộc chạy đua nghẹt thở chống lại vũ khí hủy diệt hàng loạt thế hệ mới, chiến tranh mạng tinh vi và những cơn ác mộng công nghệ sinh học.',

    'jack reacher':
      'Jack Reacher là bộ tiểu thuyết hành động – hình sự lừng danh thế giới của nhà văn người Anh Lee Child. Nhân vật chính là Jack Reacher, cựu Thiếu tá Quân cảnh Hoa Kỳ chọn lối sống du mục ẩn dật, không nhà cửa, không điện thoại, chỉ mang theo một chiếc bàn chải gấp khi rong ruổi khắp mọi miền nước Mỹ.\n\nỞ bất cứ thị trấn hẻo lánh nào anh đặt chân đến, rắc rối dường như luôn tự tìm tới. Dựa vào thể lực áp đảo, tư duy phân tích sắc lạnh và tinh thần trượng nghĩa thẳng thắn, Reacher sẵn sàng đứng ra thực thi công lý khi pháp luật bị thao túng hoặc làm ngơ.',

    'detective kim stone':
      'Detective Kim Stone là bộ tiểu thuyết trinh thám điều tra hình sự nổi bật của tác giả người Anh Angela Marsons. Lấy bối cảnh vùng Black Country và West Midlands u ám, bộ truyện xoay quanh Thanh tra Thám tử Kim Stone — nữ điều tra viên sắc sảo, thẳng tính, cứng cỏi nhưng mang nhiều vết sẹo tuổi thơ sâu thẳm.\n\nCùng đội điều tra trọng án gắn bó như gia đình, Kim kiên quyết truy đến tận cùng những tên sát nhân hàng loạt tàn độc, vạch trần các bí mật bị chôn vùi hàng thập kỷ và đòi lại công bằng cho những nạn nhân yếu thế.',

    'lucas davenport':
      'Lucas Davenport (còn gọi là loạt tiểu thuyết Prey) là bộ trinh thám hình sự kinh điển dài kỳ của John Sandford. Tác phẩm tập trung vào Lucas Davenport — điều tra viên tài ba, sắc sảo và giàu kinh nghiệm tại Minneapolis (sau này công tác tại Cục Điều tra Minnesota và lực lượng Cảnh sát Tư pháp Hoa Kỳ).\n\nNổi tiếng với lối tư duy thực tế, chiến thuật tâm lý cao tay và bản lĩnh quyết đoán, Lucas liên tục đối đầu những kẻ săn mồi hàng loạt xảo quyệt, các mạng lưới tội phạm tinh vi cùng những cuộc đấu trí căng thẳng đến nghẹt thở.',

    'tracy crosswhite':
      'Tracy Crosswhite là bộ tiểu thuyết điều tra hình sự và pháp đình ăn khách của Robert Dugoni. Lấy bối cảnh thành phố Seattle mờ sương, câu chuyện theo chân Tracy Crosswhite — nữ thám tử đội trọng án mang trong lòng nỗi đau suốt hai mươi năm vì vụ mất tích và sát hại người em gái Sarah chưa từng được sáng tỏ.\n\nBằng lòng kiên trì không khuất phục và phương pháp điều tra chặt chẽ, Tracy từng bước bóc tách những âm mưu đen tối, các kỳ án bị bỏ ngỏ và sự che đậy quyền lực để tìm lại sự thật cho những người đã khuất.',

    'bakeshop':
      'Bakeshop là bộ tiểu thuyết trinh thám ẩm thực nhẹ nhàng, ấm áp của Ellie Alexander. Lấy bối cảnh thị trấn Ashland xinh đẹp thuộc bang Oregon — nơi nổi tiếng với lễ hội sân khấu Shakespeare — bộ truyện xoay quanh đầu bếp làm bánh Juliet Capshaw khi cô trở về tiếp quản tiệm bánh gia đình Torte.\n\nGiữa hương thơm ngọt ngào của bánh nướng thủ công, cà phê rang xay và nhịp sống thị trấn nhỏ thân tình, những vụ án mạng bất ngờ liên tiếp ập đến, buộc Juliet phải vận dụng trực giác tinh nhạy để bảo vệ cộng đồng mà cô yêu thương.',

    'rizzoli & isles':
      'Rizzoli & Isles là bộ tiểu thuyết trinh thám y khoa – hình sự nổi tiếng của nữ nhà văn kiêm cựu bác sĩ Tess Gerritsen. Lấy bối cảnh thành phố Boston, bộ truyện tạo nên cặp bài trùng đối lập đầy lôi cuốn giữa nữ thám tử đội trọng án Jane Rizzoli gai góc, quyết liệt và bác sĩ pháp y Maura Isles điềm tĩnh, chuẩn mực.\n\nSự kết hợp giữa bản năng phá án đường phố sắc bén của Jane và tri thức giải phẫu pháp y uyên thâm của Maura giúp họ phơi bày những tội ác rùng rợn nhất, đồng thời khắc họa một tình bạn tri kỷ bền chặt đáng quý.',

    'sun eater':
      'Sun Eater là bộ sử thi khoa học viễn tưởng kỳ vĩ của Christopher Ruocchio, được kể dưới dạng hồi ký của Hadrian Marlowe — con người vừa được thiên hà tôn thờ như vị anh hùng tiêu diệt chủng tộc ngoài hành tinh Cielcin, vừa bị nguyền rủa như ác quỷ đã thiêu rụi cả một mặt trời cùng hàng tỷ sinh mạng.\n\nHòa quyện tầm vóc đồ sộ của sử thi không gian với chiều sâu triết lý, mưu lược đế chế và chất bi tráng cổ điển, bộ truyện theo chân hành trình trưởng thành đầy mất mát của Hadrian qua hàng thế kỷ giữa các vì sao.',

    'veronica speedwell':
      'Veronica Speedwell là bộ tiểu thuyết trinh thám phiêu lưu lấy bối cảnh nước Anh thời Victoria cuối thế kỷ 19 của Deanna Raybourn. Nhân vật trung tâm là Veronica Speedwell — nữ nhà nghiên cứu bướm học mồ côi, độc lập, táo bạo và giàu khát khao khám phá thế giới.\n\nĐồng hành cùng nhà tự nhiên học tài hoa nhưng cộc cằn Stoker (Revelstoke Templeton-Vane), Veronica liên tục cuốn vào những vụ án mạng nơi giới quý tộc, bí mật hoàng gia và các âm mưu ngầm, chinh phục độc giả bằng giọng văn dí dỏm, lãng mạn tinh tế và suy luận sắc bén.',

    'harry bosch universe':
      'Harry Bosch Universe là vũ trụ trinh thám hình sự – pháp đình lừng danh của Michael Connelly lấy bối cảnh thành phố Los Angeles. Nòng cốt của vũ trụ này là Thám tử đội trọng án LAPD Hieronymus "Harry" Bosch — người sống theo phương châm bất biến: "Mọi sinh mạng đều đáng giá, hoặc chẳng sinh mạng nào đáng giá."\n\nBộ truyện mở rộng đan xen cùng các nhánh nhân vật xuất sắc khác như luật sư bào chữa tài ba Mickey Haller (The Lincoln Lawyer), nữ thám tử ca đêm kiên cường Renée Ballard, cựu đặc vụ FBI Terry McCaleb và nhà báo điều tra Jack McEvoy, tạo nên bức tranh chân thực và sâu sắc về công lý nước Mỹ hiện đại.',

    'matthew shardlake':
      'Matthew Shardlake là bộ tiểu thuyết trinh thám lịch sử xuất sắc của C. J. Sansom, đưa người đọc trở về nước Anh thế kỷ 16 đầy sóng gió dưới triều đại Vua Henry VIII. Nhân vật chính là luật sư Matthew Shardlake — con người gù lưng, giàu lòng trắc ẩn và luôn giữ vững chuẩn mực đạo đức giữa thời buổi loạn lạc.\n\nThường bị cuốn vào những nhiệm vụ mật của Thomas Cromwell hay triều đình Tudor, Shardlake phải phá giải các vụ án mạng phức tạp và âm mưu tôn giáo hiểm ác trong bối cảnh cuộc Cải cách Anh đầy biến động, nơi chỉ một bước sẩy chân cũng có thể trả giá bằng mạng sống.',

    'detective erika foster':
      'Detective Erika Foster là bộ tiểu thuyết trinh thám điều tra hình sự cuốn hút của Robert Bryndza lấy bối cảnh thành phố London. Nhân vật chính là Chánh thanh tra Thám tử gốc Slovakia Erika Foster — nữ cảnh sát quả cảm, trực tính và kiên cường sau bi kịch mất chồng trong một chiến dịch truy quét tội phạm.\n\nBất chấp sự quan liêu và cản trở từ cấp trên, Erika không ngừng dấn thân vào những vụ án ám ảnh nhất thủ đô nước Anh, đối đầu các tên sát nhân tàn bạo để mang sự thật ra ánh sáng.',

    'dublin murder squad':
      'Dublin Murder Squad là bộ tiểu thuyết trinh thám tâm lý giàu chất văn chương của nhà văn người Ireland Tana French. Lấy bối cảnh thủ đô Dublin, mỗi tập truyện chuyển góc nhìn sang một thám tử khác nhau trong Đội Trọng án, đi sâu khắc họa cái giá tâm lý nặng nề đằng sau mỗi cuộc điều tra án mạng.\n\nNổi tiếng nhờ văn phong tinh tế, không khí ám ảnh và những vùng xám đạo đức đầy day dứt, bộ truyện không chỉ truy tìm hung thủ mà còn phơi bày những rạn nứt ngầm trong ký ức, bản sắc và xã hội Ireland đương đại.',

    'maggie hope':
      'Maggie Hope là bộ tiểu thuyết trinh thám lịch sử – gián điệp lấy bối cảnh Thế chiến thứ hai của Susan Elia MacNeal. Nhân vật trung tâm là Maggie Hope, nữ cử nhân toán học xuất sắc từng tốt nghiệp Cambridge, ban đầu làm thư ký đánh máy tại số 10 phố Downing cho Thủ tướng Winston Churchill.\n\nSở hữu trí tuệ giải mã siêu việt cùng lòng quả cảm phi thường, Maggie nhanh chóng bước vào thế giới điệp báo bí mật của nước Anh, đảm nhận những sứ mệnh sinh tử giữa bầu không khí căng thẳng tại London và khắp châu Âu thời chiến.',

    'millennium':
      'Millennium là bộ tiểu thuyết trinh thám – giật gân Bắc Âu lừng danh toàn cầu, do nhà văn Thụy Điển Stieg Larsson sáng lập và được tiếp nối bởi David Lagercrantz cùng Karin Smirnoff. Câu chuyện xoay quanh nhà báo điều tra chính trực Mikael Blomkvist và nữ hacker thiên tài Lisbeth Salander mang quá khứ đầy tổn thương.\n\nGiữa không khí lạnh giá của Thụy Điển, bộ đôi khác biệt này liên tục vạch trần những đường dây tham nhũng tài chính quyền lực, âm mưu tình báo ngầm và các tội ác tàn nhẫn nhắm vào những người yếu thế.',

    'john cleaver':
      'John Cleaver là bộ tiểu thuyết giật gân tâm lý pha kinh dị siêu nhiên đầy táo bạo của Dan Wells. Nhân vật chính là John Wayne Cleaver — cậu thiếu niên phụ giúp gia đình tại nhà tang lễ ở một thị trấn nhỏ miền Trung Tây nước Mỹ, mang chứng rối loạn nhân cách chống đối xã hội và nỗi ám ảnh kỳ lạ với những tên sát nhân hàng loạt.\n\nĐể tự kìm giữ bản thân không trở thành quái vật, John đặt ra hàng loạt quy tắc sống nghiêm ngặt — cho đến khi một thực thể siêu nhiên khát máu thực sự xuất hiện tàn sát thị trấn, buộc cậu phải đánh thức phần bóng tối trong mình để săn lùng nó.',

    'homefront sleuths':
      'Homefront Sleuths là bộ tiểu thuyết trinh thám lịch sử ấm áp lấy bối cảnh hậu phương nước Anh trong Thế chiến thứ hai của bộ đôi tác giả Charles Veley và Anna Elliott. Giữa những đêm tắt đèn phòng không, tem phiếu thời chiến và những ngôi làng yên bình bị chiến tranh làm xáo trộn, các thám tử nghiệp dư sắc sảo cùng nhau phá giải những vụ án mạng và âm mưu gián điệp ẩn giấu sau vẻ ngoài đời thường.',

    'magical bakery':
      'Magical Bakery là bộ tiểu thuyết trinh thám kỳ ảo pha ẩm thực ngọt ngào của Bailey Cates. Câu chuyện xoay quanh thợ làm bánh Katie Lightfoot tại tiệm bánh Honeybee ở thành phố cổ kính Savannah — nơi cô khám phá ra dòng máu phép thuật trong gia đình mình và khả năng gửi gắm bùa phép dịu dàng vào từng mẻ bánh thơm lừng.\n\nKhi những cái chết bí ẩn bất ngờ xảy đến quanh khu phố lịch sử, Katie cùng cộng đồng phù thủy thân thiện phải kết hợp trực giác, phép màu đời thường và sự nhạy bén để tìm ra hung thủ.',

    '4mk thriller':
      '4MK Thriller là bộ tiểu thuyết giật gân tâm lý u tối và đầy cú ngoặt bất ngờ của J. D. Barker. Câu chuyện xoay quanh thám tử đội trọng án Sam Porter tại Chicago trong cuộc đấu trí sinh tử với Anson Bishop — "Tên Sát Nhân Bốn Con Khỉ" xảo quyệt, kẻ luôn gửi những chiếc hộp trắng rùng rợn để thách thức cảnh sát trước khi nạn nhân bị sát hại.\n\nĐan xen giữa cuộc truy đuổi nghẹt thở của cảnh sát và những trang nhật ký đen tối hé lộ quá khứ của kẻ thủ ác, bộ truyện giữ người đọc trong trạng thái căng thẳng đến trang cuối cùng.',

    'amos decker':
      'Amos Decker (còn được biết đến với tên Memory Man) là bộ tiểu thuyết trinh thám – giật gân ăn khách của David Baldacci. Nhân vật trung tâm là Amos Decker, cựu cầu thủ bóng bầu dục kiêm thám tử cảnh sát, người sau một chấn thương đầu nghiêm trọng đã mắc hội chứng siêu trí nhớ (hyperthymesia) — không thể quên bất cứ chi tiết nào mình từng thấy.\n\nMang theo nỗi đau khôn nguôi sau thảm kịch sát hại gia đình, Decker gia nhập lực lượng đặc nhiệm FBI, vận dụng năng lực ghi nhớ phi thường như một lời nguyền lẫn vũ khí sắc bén để phá giải những vụ án tưởng chừng bế tắc.',

    'secret, book, & scone society':
      'Secret, Book, & Scone Society là bộ tiểu thuyết trinh thám nhẹ nhàng giàu tình thân và tình yêu sách của Ellery Adams. Lấy bối cảnh thị trấn nhỏ Miracle Springs thơ mộng thuộc bang Bắc Carolina, bộ truyện xoay quanh chủ hiệu sách Miracle Books — Nora Pennington — người tin rằng mỗi cuốn tiểu thuyết đều ẩn chứa sức mạnh chữa lành.\n\nCùng hội bạn tri kỷ gồm thợ làm bánh, chủ spa và nhân viên cứu hỏa, Nora lập nên nhóm "Bí Mật, Sách và Bánh Scone", nơi họ vừa sẻ chia những vết thương lòng, vừa cùng nhau lần tìm sự thật đằng sau các vụ án mạng kỳ bí trong thị trấn.',

    'william warwick':
      'William Warwick là bộ tiểu thuyết trinh thám hình sự – gia tộc đậm chất Anh quốc của bậc thầy kể chuyện Jeffrey Archer. Thay vì đi theo con đường luật sư danh giá của cha mình, William Warwick quyết tâm gia nhập Sở Cảnh sát Thủ đô London từ những bước chân đầu tiên với vai trò cảnh sát tuần tra.\n\nQua từng tập truyện từ Đội Điều tra Nghệ thuật, Đội Phòng chống Ma túy cho đến các chuyên án quốc tế, độc giả chứng kiến hành trình trưởng thành của một thám tử chính trực cùng cuộc đối đầu dai dẳng với kẻ thù không đội trời chung — nhà sưu tầm nghệ thuật xảo quyệt Miles Faulkner.',

    'dream harbor':
      'Dream Harbor là bộ tiểu thuyết tình cảm hài hước ấm áp lấy bối cảnh thị trấn ven biển nhỏ xinh của Laurie Gilmore. Tại thị trấn Dream Harbor quyến rũ vùng New England, mỗi tập truyện mở ra một câu chuyện tình ngọt ngào quanh những địa điểm thân thương như quán cà phê bí ngô, hiệu sách bánh quế hay trang trại thông Giáng sinh.\n\nĐầy ắp bầu không khí dễ chịu, những cư dân thị trấn nhiệt tình đôi khi hơi thích "se duyên", các lễ hội theo mùa và những rung động lãng mạn dịu dàng, bộ truyện là lựa chọn hoàn hảo để thư giãn và chữa lành.',

    'evidence: under fire':
      'Evidence: Under Fire là bộ tiểu thuyết lãng mạn giật gân pha khảo cổ – hành động đầy kịch tính của Rachel Grant. Bộ truyện theo chân những nhà khảo cổ học tài năng, chuyên gia nhân chủng học pháp y và các cựu đặc nhiệm quân đội khi họ dấn thân vào vùng chiến sự, các cuộc khai quật hiểm trở và những âm mưu chính trị xuyên biên giới.\n\nGiữa hiểm nguy cận kề và cuộc đua bảo vệ cổ vật quý giá trước các thế lực ngầm, lòng tin và tình cảm giữa các nhân vật được tôi luyện qua từng thử thách sinh tử.',

    'hope street church':
      'Hope Street Church là bộ tiểu thuyết trinh thám nhẹ nhàng ấm áp của Ellery Adams (dưới bút danh Jennifer Stanley). Nhân vật chính là Cooper Lee — cô gái đang tìm kiếm khởi đầu mới tại thị trấn nhỏ ở Virginia khi tham gia câu lạc bộ đọc sách và sinh hoạt tại nhà thờ phố Hope.\n\nTưởng chừng chỉ tìm thấy tình bạn và sự bình yên, Cooper cùng những người bạn tốt bụng lại liên tục bị cuốn vào các vụ án bí ẩn trong cộng đồng, nơi lòng nhân hậu và óc quan sát giúp họ phơi bày sự thật.',

    'penn cage':
      'Penn Cage là bộ tiểu thuyết giật gân pháp đình và chính trị đầy gai góc của Greg Iles. Lấy bối cảnh thành phố cổ Natchez bên dòng Mississippi — nơi giàu có truyền thống miền Nam nhưng cũng chất chứa bao tội lỗi bị chôn vùi hàng thập kỷ — bộ truyện theo chân cựu công tố viên kiêm thị trưởng Penn Cage.\n\nTrở về quê nhà sau bi kịch cá nhân với hy vọng tìm lại bình yên, Penn sớm phát hiện chính gia đình mình bị cuốn vào những bí mật đen tối về phân biệt chủng tộc, tham nhũng và các tổ chức ngầm sẵn sàng thủ tiêu bất cứ ai dám đào xới quá khứ.',

    'timeless':
      'Timeless là bộ tiểu thuyết lãng mạn lịch sử pha yếu tố xuyên thời gian đầy cuốn hút của Gabrielle Meyer. Mỗi cuốn sách xoay quanh một nhân vật nữ mang năng lực đặc biệt: mỗi khi chìm vào giấc ngủ, họ thức dậy ở một thời đại hoàn toàn khác nhau trong lịch sử, song song sống hai cuộc đời riêng biệt.\n\nTrước cột mốc tuổi 21 hoặc 25, họ buộc phải đưa ra lựa chọn định mệnh — giữ lại một dòng thời gian và vĩnh viễn từ bỏ thế giới còn lại, giữa những biến cố lịch sử chân thực, tình yêu sâu sắc và trách nhiệm với những người thương yêu.',

    'dollar princess':
      'Dollar Princess là bộ tiểu thuyết tình cảm lịch sử thời Thời đại Mạ Vàng (Gilded Age) tinh tế của Gabrielle Meyer. Lấy cảm hứng từ những nữ thừa kế giàu có người Mỹ cuối thế kỷ 19 vượt Đại Tây Dương kết hôn cùng tầng lớp quý tộc Anh sa sút, bộ truyện khắc họa khát vọng tự do, bản lĩnh và tình yêu đích thực của những tiểu thư không cam chịu làm món hàng trao đổi danh tước.\n\nGiữa những buổi dạ vũ lộng lẫy ở London và New York, những rào cản giai cấp và định kiến thời đại, mỗi câu chuyện tình đều tỏa sáng bằng sự chân thành và lòng dũng cảm.',

    'holiday cozy':
      'Holiday Cozy là bộ tiểu thuyết trinh thám nhẹ nhàng mang chủ đề các ngày lễ trong năm của Tonya Kappes. Lấy bối cảnh thị trấn nhỏ sôi động nơi mọi dịp lễ — từ Ngày Thánh Patrick, Cá tháng Tư, Halloween, Ngày của Cha cho đến Giáng sinh — đều được tổ chức rộn ràng, bộ truyện đưa độc giả theo chân những màn phá án hóm hỉnh, ấm cúng và giàu màu sắc lễ hội.',

    'iq':
      'IQ là bộ tiểu thuyết trinh thám hiện đại độc đáo và đầy sắc sảo của Joe Ide. Lấy bối cảnh khu Đông Long Beach gai góc ở Los Angeles, nhân vật trung tâm là Isaiah Quintabe — biệt danh "IQ" — một chàng trai trẻ sở hữu trí tuệ thiên tài tựa Sherlock Holmes thời hiện đại.\n\nSau bi kịch mất anh trai, Isaiah chọn làm thám tử tư không giấy phép cho những cư dân nghèo khó trong khu phố, thu phí tùy tâm từ một chiếc bánh nướng cho đến vài đồng lẻ, nhưng đồng thời cũng nhận những phi vụ nguy hiểm cho giới rapper và ông trùm để duy trì cuộc sống và tìm lại công lý.',

    'noelle marshall':
      'Noelle Marshall là bộ tiểu thuyết trinh thám – lãng mạn giật gân cuốn hút của Kendra Elliot. Lấy bối cảnh vùng Tây Bắc Thái Bình Dương phủ sương, câu chuyện theo chân cựu kỹ thuật viên pháp y FBI Noelle Marshall cùng các điều tra viên địa phương trong hành trình lật mở những kỳ án bị bỏ ngỏ, các vụ án mạng nơi thị trấn nhỏ biệt lập và những bí mật gia tộc bị che giấu suốt nhiều năm.',

    'detective sebastian wolff':
      'Detective Sebastian Wolff là bộ tiểu thuyết trinh thám lịch sử – gián điệp nghẹt thở của Rory Clements. Lấy bối cảnh Munich và Berlin cuối thập niên 1930 khi chủ nghĩa phát xít Đức leo thang quyền lực, bộ truyện theo chân Sebastian Wolff — thám tử đội trọng án kiêm cựu binh Thế chiến thứ nhất kiên quyết chống lại chế độ độc tài.\n\nGiữa mạng lưới giám sát khốc liệt của mật vụ Gestapo và những âm mưu ám sát chính trị cấp cao, Wolff chấp nhận đánh cược cả tính mạng để bảo vệ lẽ phải và giữ trọn lương tri trong thời đại đen tối.',

    'finlay donovan':
      'Finlay Donovan là bộ tiểu thuyết trinh thám hài hước dí dỏm và cực kỳ lôi cuốn của Elle Cosimano. Nhân vật chính là Finlay Donovan — bà mẹ đơn thân kiêm nhà văn tiểu thuyết trinh thám đang túng quẫn — người tình cờ bị một vị khách bàn bên hiểu lầm là sát thủ chuyên nghiệp khi đang thảo luận cốt truyện mới cùng biên tập viên tại quán ăn.\n\nTừ một tờ giấy nhắn kèm khoản tiền lớn ngoài sức tưởng tượng, Finlay cùng cô bảo mẫu tháo vát Vero bị cuốn vào hết rắc rối dở khóc dở cười này đến vụ án thật sự khác, vừa phải nuôi con, vừa giữ kín bí mật trước cảnh sát và giới tội phạm.',

    'perveen mistry':
      'Perveen Mistry là bộ tiểu thuyết trinh thám lịch sử giàu màu sắc văn hóa của Sujata Massey. Lấy bối cảnh thành phố Bombay (Ấn Độ) thập niên 1920 thời thuộc địa Anh, câu chuyện xoay quanh Perveen Mistry — nữ luật sư đầu tiên của Bombay, xuất thân từ gia đình Parsi danh giá và từng chịu nhiều tổn thương trong hôn nhân.\n\nVì những góa phụ sống trong chế độ ẩn mình (purdah) không thể tiếp xúc với đàn ông lạ, Perveen trở thành cầu nối duy nhất giúp bảo vệ quyền lợi pháp lý cho họ, đồng thời dấn thân phá giải những vụ án mạng và âm mưu ẩn sau các gia tộc giàu có.',

    'fae of snow & ice':
      'Fae of Snow & Ice là bộ tiểu thuyết lãng mạn kỳ ảo (romantasy) đầy mê hoặc của Krista Street. Lấy bối cảnh một vương quốc băng giá bị chia cắt giữa loài người yếu thế và các triều đình Tiên tộc bất tử đầy kiêu hãnh, câu chuyện theo chân nữ chính kiên cường chấp nhận một khế ước nguy hiểm với vị hoàng tử Fae lạnh lùng để cứu lấy đồng loại.\n\nGiữa những âm mưu chốn cung đình, phép thuật cổ xưa và mối liên kết định mệnh khó cưỡng, bộ truyện mang đến bầu không khí kỳ ảo lộng lẫy cùng diễn biến tình cảm sâu sắc.',

    'frost easton':
      'Frost Easton là bộ tiểu thuyết trinh thám – giật gân tâm lý giàu bầu không khí của Brian Freeman. Lấy bối cảnh thành phố San Francisco ẩn hiện trong sương mù và những con dốc quanh co, bộ truyện theo chân thám tử đội trọng án Frost Easton — điều tra viên sở hữu trực giác sắc sảo và phương pháp phá án không theo lối mòn.\n\nCùng mạng lưới tin báo đường phố và chú mèo lập dị của mình, Frost đối đầu những kẻ chủ mưu tinh vi chuyên thao túng tâm lý, ký ức và giăng bẫy trả thù công phu.',

    'grave expectations':
      'Grave Expectations là bộ tiểu thuyết trinh thám siêu nhiên hài hước và duyên dáng của Alice Bell. Nhân vật chính là Claire Cavendish — nhà ngoại cảm bất đắc dĩ có khả năng nhìn thấy và trò chuyện với người đã khuất — cùng người bạn thân nhất là Sophie, một hồn ma quý tộc thế kỷ 17 tinh nghịch.\n\nCặp đôi khác thường này liên tục vướng vào những vụ án mạng kỳ quái nơi trang viên cổ nước Anh, mang đến sự hòa trộn thú vị giữa chất suy luận cổ điển và tiếng cười hóm hỉnh.',

    'john matherson':
      'John Matherson (khởi đầu bằng tác phẩm kinh điển One Second After) là bộ tiểu thuyết khoa học viễn tưởng hậu tận thế đầy ám ảnh của William R. Forstchen. Câu chuyện bắt đầu khi một đòn tấn công xung điện từ (EMP) làm tê liệt toàn bộ hệ thống điện lưới, thông tin và giao thông của nước Mỹ chỉ trong chớp mắt.\n\nQua góc nhìn của cựu đại tá kiêm giáo sư lịch sử John Matherson tại thị trấn nhỏ Black Mountain, bang Bắc Carolina, bộ truyện khắc họa chân thực cuộc chiến sinh tồn khốc liệt, tinh thần đoàn kết cộng đồng và nỗ lực tái thiết trật tự giữa một thế giới sụp đổ.',

    'mrs sidhu investigates':
      'Mrs Sidhu Investigates là bộ tiểu thuyết trinh thám ẩm thực đậm chất Anh quốc duyên dáng của Suk Pannu. Câu chuyện xoay quanh bà Sidhu — góa phụ người Anh gốc Ấn hoạt bát, chủ dịch vụ tiệc cao cấp tại vùng Berkshire, người sở hữu đôi tay nấu nướng tuyệt hảo cùng trực giác phá án sắc bén hiếm có.\n\nGiữa những bữa tiệc thượng lưu thơm lừng hương gia vị Ấn Độ, sự tinh tế, ấm áp và bản năng quan sát nhạy bén của bà Sidhu hết lần này đến lần khác vượt mặt cả thanh tra cảnh sát để tìm ra hung thủ.',

    'rose gallagher':
      'Rose Gallagher là bộ tiểu thuyết trinh thám lịch sử pha siêu nhiên lấy bối cảnh New York thời Thời đại Mạ Vàng cuối thế kỷ 19 của Erin Lindsey. Nhân vật trung tâm là Rose Gallagher — cô hầu gái người Ireland lanh lợi, dũng cảm, bất ngờ bước vào công việc trợ lý cho ông chủ lập dị Thomas Wiltshire, một quý tộc sở hữu năng lực giao tiếp với linh hồn.\n\nGiữa những dinh thự tráng lệ trên đại lộ Millionaires’ Row và những khu ổ chuột tối tăm của Manhattan, cả hai cùng nhau phá giải những vụ án mạng nhuốm màu huyền bí và vạch trần góc khuất giới thượng lưu.',

    'girl with all the gifts':
      'The Girl With All the Gifts là bộ tiểu thuyết khoa học viễn tưởng hậu tận thế đầy xúc động và ám ảnh của M. R. Carey (gồm tác phẩm chính cùng phần tiền truyện The Boy on the Bridge). Trong một nước Anh hoang tàn bị tàn phá bởi chủng nấm ký sinh biến con người thành những sinh vật khát máu, một nhóm nhỏ trẻ em thế hệ thứ hai lại mang mầm bệnh nhưng vẫn giữ trọn trí tuệ và cảm xúc nhân bản.\n\nTâm điểm câu chuyện là cô bé thiên tài Melanie và hành trình đầy giằng xé giữa bản năng sinh tồn, tình thầy trò và tương lai của cả nhân loại.',

    'aaron falk':
      'Aaron Falk là bộ tiểu thuyết trinh thám tâm lý đậm chất không khí vùng hẻo lánh nước Úc của Jane Harper. Nhân vật trung tâm là đặc vụ liên bang Aaron Falk — con người trầm lặng, thấu cảm nhưng mang nhiều ẩn ức quá khứ — người liên tiếp trở về những vùng quê khô hạn, rừng sâu hay thị trấn rượu vang nước Úc để điều tra các vụ án mạng và mất tích đầy uẩn khúc.\n\nBằng lối kể chậm rãi mà giàu sức nặng, bộ truyện phơi bày những bí mật bị chôn giấu nhiều năm dưới ánh nắng chói chang và sự im lặng của cộng đồng nhỏ.',

    'ali dawson':
      'Ali Dawson là bộ tiểu thuyết trinh thám pha du hành thời gian đầy mới lạ của Elly Griffiths. Câu chuyện theo chân nữ thám tử Ali Dawson thuộc một đơn vị đặc nhiệm bí mật chuyên điều tra những kỳ án cổ xưa bằng cách trực tiếp quay ngược dòng thời gian về quá khứ.\n\nTừ nước Anh thời Victoria giá lạnh cho đến những vụ án chưa bao giờ có lời giải trong lịch sử, Ali vừa phải tuân thủ quy tắc không làm xáo trộn lịch sử, vừa tìm cách sống sót trở về hiện tại với sự thật trong tay.',

    "antique hunter's mysteries":
      "Antique Hunter's Mysteries là bộ tiểu thuyết trinh thám nhẹ nhàng mang đậm hơi thở cổ vật Anh quốc của C. L. Miller. Nhân vật chính là Freya Lockwood — cựu chuyên gia săn tìm đồ cổ đã rời bỏ nghề suốt hai mươi năm — buộc phải quay lại thế giới đầy cạm bẫy của giới sưu tầm sau cái chết bí ẩn của người thầy cũ Arthur Crockleford.\n\nSát cánh cùng người dì lập dị Carole, Freya lần theo những món cổ vật bị đánh tráo, các biệt thự cổ biệt lập và những bí mật quý giá để truy tìm kẻ thủ ác trước khi quá muộn.",

    'captain alexei dimitrevich korolev':
      'Captain Alexei Dimitrevich Korolev là bộ tiểu thuyết trinh thám lịch sử sâu sắc của William Ryan, lấy bối cảnh Moscow năm 1936 dưới thời Liên Xô đầy căng thẳng. Nhân vật chính là Đại úy Đội Điều tra Hình sự Alexei Korolev — một cảnh sát tận tụy, trung thực và giàu lòng nhân ái.\n\nKhi buộc phải điều tra những vụ án mạng liên quan đến các nhân vật nhạy cảm dưới con mắt giám sát gắt gao của mật vụ NKVD, Korolev phải vận dụng toàn bộ trí tuệ và lòng quả cảm để tìm ra sự thật mà không đánh mất nhân tính lẫn sinh mạng của mình.',

    'lily adler':
      'Lily Adler là bộ tiểu thuyết trinh thám lịch sử lấy bối cảnh nước Anh thời Nhiếp chính (Regency) thanh lịch của Katharine Schellman. Nhân vật trung tâm là Lily Adler — góa phụ trẻ thông minh, điềm tĩnh vừa trở lại đời sống thượng lưu London sau thời gian chịu tang.\n\nGiữa những buổi vũ hội lộng lẫy, những ngôi trang viên miền quê và các quy tắc xã giao khắt khe đầu thế kỷ 19, Lily cùng những người bạn đồng hành sắc sảo liên tiếp vạch trần những vụ đầu độc, âm mưu thừa kế và bí mật ẩn sau vẻ ngoài hào nhoáng của giới quý tộc.',

    'lovecraft country':
      'Lovecraft Country là bộ tiểu thuyết kinh dị lịch sử – kỳ ảo đen tối đầy táo bạo của Matt Ruff. Lấy bối cảnh nước Mỹ thập niên 1950 giữa thời kỳ phân biệt chủng tộc Jim Crow, câu chuyện theo chân cựu binh Atticus Turner cùng gia đình trên hành trình xuyên nước Mỹ đi tìm người cha mất tích.\n\nTrên chặng đường ấy, họ đồng thời phải đối mặt hai nỗi ám ảnh song song: sự tàn bạo có thật của nạn phân biệt chủng tộc và những thế lực huyền bí rùng rợn mang âm hưởng thần thoại vũ trụ Lovecraft.',

    'secret bookcase':
      'Secret Bookcase là bộ tiểu thuyết trinh thám nhẹ nhàng giàu không khí cổ điển của Ellie Alexander. Lấy bối cảnh thị trấn nhỏ Redwood Grove bên những khu rừng tùng bách rợp bóng, bộ truyện xoay quanh Annie Murray — cô gái mang nỗi đau quá khứ đang gây dựng cuộc sống mới tại hiệu sách chuyên dòng truyện trinh thám The Secret Bookcase.\n\nTừ những buổi tiệc tối bí ẩn, hội chợ sách cho đến các dinh thự cổ, Annie vận dụng vốn hiểu biết uyên thâm về văn học trinh thám để hỗ trợ phá giải những vụ án mạng có thật xảy ra quanh mình.',

    'shadow of the leviathan':
      'Shadow of the Leviathan là bộ tiểu thuyết trinh thám kỳ ảo xuất sắc của Robert Jackson Bennett (từng đoạt giải Hugo và World Fantasy). Lấy bối cảnh một đế chế rộng lớn vận hành bằng công nghệ sinh học ma thuật và luôn bị đe dọa bởi những đại thủy quái Leviathan khổng lồ, bộ truyện tạo nên cặp đôi phá án đặc sắc: nữ điều tra viên lập dị thiên tài Ana Dolabra và trợ lý Dinios Kol có trí nhớ hoàn hảo.\n\nHòa quyện nghệ thuật suy luận cổ điển kiểu Sherlock Holmes với thế giới giả tưởng kỳ vĩ, độc đáo, mỗi vụ án đều mở ra những âm mưu chấn động cả đế chế.',

    'light':
      'The Light là bộ đôi tiểu thuyết giật gân tâm lý – lãng mạn đầy kịch tính của Aleatha Romig (gồm Into the Light và Away From the Dark). Câu chuyện xoay quanh Sara Adams — cô gái trưởng thành trong một giáo phái khép kín và đầy kiểm soát mang tên The Light ẩn sâu giữa vùng đồi núi Montana.\n\nKhi một người đàn ông bí ẩn bất ngờ xâm nhập ranh giới cấm, Sara bị đẩy ra thế giới bên ngoài rộng lớn, buộc phải đối diện những sự thật chấn động về thân thế của chính mình và chiến đấu giành lại tự do.',

    'power of the dog':
      'The Power of the Dog là bộ ba tiểu thuyết tội phạm sử thi dữ dội và sâu sắc bậc nhất của Don Winslow (gồm The Power of the Dog, The Cartel và The Border). Trải dài hơn bốn thập kỷ khốc liệt của cuộc chiến chống ma túy xuyên biên giới Mỹ – Mexico, tác phẩm theo chân đặc vụ DEA Art Keller trong mối thù truyền kiếp với ông trùm băng đảng Adán Barrera.\n\nBằng nguồn tư liệu dày dặn và văn phong sắc lạnh, bộ ba tác phẩm phơi bày trọn vẹn mạng lưới tham nhũng, bạo lực và những đánh đổi đạo đức nghiệt ngã ở cả hai phía chiến tuyến.',

    'villains':
      'Villains là bộ tiểu thuyết kỳ ảo đô thị u tối và sắc sảo của V. E. Schwab (khởi đầu với Vicious và Vengeful). Câu chuyện xoay quanh Victor Vale và Eli Ever — hai sinh viên xuất chúng từng là bạn thân, cùng phát hiện ra cách đánh thức siêu năng lực dị thường (EO) thông qua những trải nghiệm cận tử.\n\nTừ tình bạn rạn nứt thành mối thù sinh tử kéo dài hàng thập kỷ, bộ truyện thách thức ranh giới mong manh giữa anh hùng và kẻ phản diện, nơi tham vọng, nỗi ám ảnh và khát vọng quyền năng đẩy từng nhân vật tới tận cùng bóng tối.',

    'ask for andrea':
      'Ask for Andrea là bộ tiểu thuyết giật gân tâm lý pha yếu tố siêu nhiên đầy ám ảnh của Noelle W. Ihli. Lấy bối cảnh vùng Utah, câu chuyện theo chân linh hồn của những người phụ nữ từng trở thành nạn nhân của một kẻ sát nhân mang vẻ ngoài lịch thiệp, quyến rũ.\n\nMắc kẹt giữa lằn ranh sinh tử, họ buộc phải nương tựa vào nhau, học cách vận dụng năng lực mong manh của linh hồn để cảnh báo và bảo vệ mục tiêu tiếp theo trước khi bi kịch lặp lại.',

    'convenience store':
      'Convenience Store (Cửa Hàng Tiện Lợi Bên Bờ Biển) là bộ tiểu thuyết văn học đương đại – chữa lành dịu dàng của tác giả Nhật Bản Sonoko Machida. Lấy bối cảnh cửa hàng tiện lợi 24 giờ mang tên Tenderness nằm tại thị trấn cảng cổ kính Mojikō vùng Kyushu, nơi đây trở thành chốn dừng chân ấm áp cho những tâm hồn cô đơn và mỏi mệt.\n\nQua những cuộc gặp gỡ đời thường cùng vị quản lý lập dị mà giàu lòng thấu cảm, từng nhân vật dần tìm lại niềm tin, sự kết nối và cơ hội bắt đầu lại cuộc đời.',

    'if he had been with me':
      'If He Had Been with Me là bộ đôi tiểu thuyết tình cảm tuổi mới lớn sâu lắng và đầy day dứt của Laura Nowlin (gồm If He Had Been with Me và If Only I Had Told Her). Tác phẩm khắc họa tình bạn thuở ấu thơ cùng mối tình thầm lặng nhiều lỡ hẹn giữa Autumn và Finny — hai người hàng xóm từng gắn bó như hình với bóng trước khi những ngã rẽ tuổi trưởng thành kéo họ xa nhau.\n\nĐược kể qua nhiều góc nhìn đan xen, hai cuốn sách chạm tới những rung động trong trẻo nhất của thanh xuân và nỗi tiếc nuối khôn nguôi trước sự mong manh của số phận.',

    'jane doe':
      'Jane Doe là bộ đôi tiểu thuyết giật gân tâm lý sắc lạnh và táo bạo của Victoria Helen Stone (gồm Jane Doe và Problem Child). Nhân vật chính là Jane — một phụ nữ thông minh, lạnh lùng và không bị chi phối bởi cảm xúc thông thường — người lên kế hoạch trả thù tỉ mỉ nhắm vào kẻ đã đẩy người bạn thân nhất của cô vào bi kịch.\n\nVới góc nhìn sắc sảo, không khoan nhượng và những màn thao túng tâm lý căng như dây đàn, bộ truyện đảo ngược mọi mô-típ quen thuộc về nạn nhân và kẻ đi săn.',

    'kiss, merry, kill':
      'Kiss, Merry, Kill là bộ tiểu thuyết trinh thám hài hước pha lãng mạn mùa lễ hội đầy duyên dáng của Ally Carter. Câu chuyện xoay quanh cặp tác giả oan gia ngõ hẹp — một nữ nhà văn chuyên viết trinh thám nhẹ nhàng và một nam tác giả tiểu thuyết giật gân đình đám — buộc phải bất đắc dĩ hợp tác phá án giữa những dinh thự tuyết phủ mùa Giáng sinh.\n\nĐan xen những màn đấu khẩu sắc sảo, tình huống trớ trêu và bí ẩn án mạng kín đáo, bộ truyện mang lại bầu không khí rộn ràng mà vẫn kịch tính.',

    'my grandfather, the master detective':
      'My Grandfather, the Master Detective (Ông Nội Tôi Là Thám Tử Bậc Thầy) là bộ tiểu thuyết trinh thám nhẹ nhàng giàu cảm xúc của tác giả Nhật Bản Masateru Konishi. Câu chuyện xoay quanh cô sinh viên đại học Kaede và người ông nội từng là thầy giáo — nay sống chung với chứng sa sút trí tuệ thể Lewy.\n\nDù ký ức đời thường lúc nhớ lúc quên, mỗi khi Kaede kể cho ông nghe về những bí ẩn khó hiểu ngoài đời thực, đôi mắt ông lại sáng rực và trí tuệ suy luận sắc bén phi thường lại trỗi dậy, gắn kết hai thế hệ bằng tình thương sâu sắc.',

    'north falls':
      'North Falls là bộ tiểu thuyết giật gân tâm lý gai góc của Karin Slaughter lấy bối cảnh một thị trấn nhỏ miền Nam nước Mỹ nơi mọi cư dân đều tường tận từng góc khuất đời tư của nhau. Khi một tội ác rúng động bất ngờ giáng xuống cộng đồng tưởng chừng yên bình ấy, những bí mật gia tộc bị chôn vùi lâu năm, mối thù tuổi trẻ và những vết nứt ẩn giấu dần bị phơi bày trong cuộc chạy đua nghẹt thở tìm ra sự thật.',

    'novel detectives':
      'Novel Detectives là bộ tiểu thuyết trinh thám nhẹ nhàng giàu tình yêu văn chương của Ellie Alexander. Bộ truyện theo chân những người yêu sách đam mê thể loại trinh thám khi họ bất ngờ bước từ trang giấy ra đời thực để lần theo manh mối và phá giải những vụ án mạng bí ẩn xảy ra ngay trong cộng đồng địa phương.',

    'sami kierce':
      'Sami Kierce là bộ tiểu thuyết trinh thám – giật gân tâm lý có tiết tấu dồn dập của Harlan Coben. Nhân vật trung tâm là Roger "Sami" Kierce — cựu thám tử cảnh sát New York từng gục ngã vì bi kịch cá nhân, nay trở thành điều tra viên tư sắc sảo chuyên nhận những vụ án phức tạp ở vùng New York và New Jersey.\n\nĐặc trưng bởi những bí mật gia đình chồng chéo, lời nói dối tưởng chừng hoàn hảo và cú đảo chiều bất ngờ ở chương cuối, bộ truyện cuốn người đọc vào hành trình không thể đoán trước.',

    'silent child':
      'Silent Child là bộ đôi tiểu thuyết giật gân tâm lý đầy ám ảnh của Sarah A. Denzil (gồm Silent Child và Stolen Girl). Khởi đầu bằng sự trở về kỳ diệu nhưng đầy nghi vấn của cậu bé Aiden sau mười năm mất tích — nay hoàn toàn im lặng và sợ hãi — bộ truyện dẫn dắt người đọc lần theo chuỗi bí mật đau lòng của người mẹ Emma và sự thật đen tối ẩn giấu suốt một thập kỷ.',

    'martini club':
      'The Martini Club là bộ tiểu thuyết trinh thám – gián điệp duyên dáng và giàu kịch tính của Tess Gerritsen. Nhân vật chính là Maggie Bird, cựu điệp viên CIA đã nghỉ hưu chọn cuộc sống bình lặng bên trang trại gà tại thị trấn ven biển Purity, bang Maine, cùng hội bạn tri kỷ gồm những cựu đặc vụ tình báo tự gọi mình là "Câu lạc bộ Martini".\n\nKhi một thi thể bất ngờ xuất hiện trước nhà Maggie, cả nhóm điệp viên kỳ cựu buộc phải tái xuất, vận dụng bản lĩnh tác chiến lão luyện để hóa giải mối thù gắn liền với một chiến dịch thất bại năm xưa.',

    'thousand boy kisses':
      'Thousand Boy Kisses là bộ đôi tiểu thuyết tình cảm tuổi mới lớn tràn đầy cảm xúc và nước mắt của Tillie Cole (gồm A Thousand Boy Kisses và A Thousand Broken Pieces). Tác phẩm kể về chuyện tình khắc cốt ghi tâm giữa Poppy Litchfield và Rune Kristiansen cùng hành trình chữa lành sau mất mát của cô em gái Savannah.\n\nVới giọng văn giàu xúc cảm, bộ truyện tôn vinh giá trị của từng khoảnh khắc hiện tại, tình yêu tri kỷ và sức mạnh vượt qua nỗi đau để tiếp tục sống trọn vẹn.',

    'big little lies':
      'Big Little Lies là bộ tiểu thuyết tâm lý châm biếm sâu cay pha trinh thám của Liane Moriarty. Lấy bối cảnh cộng đồng ven biển giàu có quanh Trường Tiểu học Pirriwee tại Úc, câu chuyện đan xen cuộc sống của ba người mẹ với những hoàn cảnh trái ngược — Madeline sôi nổi, Celeste hoàn hảo bề ngoài và bà mẹ đơn thân Jane mới chuyển đến.\n\nSau vẻ ngoài bình lặng của những lời nói dối vô hại và mâu thuẫn phụ huynh là những vết rạn hôn nhân đau đớn, dẫn tới một đêm hội gây quỹ kết thúc bằng bi kịch án mạng chấn động.',

    'chibineko kitchen':
      'Chibineko Kitchen là bộ tiểu thuyết văn học đương đại – chữa lành ấm áp của tác giả Nhật Bản Yuta Takahashi. Nằm nép mình bên bờ biển Shonan yên bình, quán ăn nhỏ Chibineko do vị đầu bếp lặng lẽ cùng chú mèo nhỏ điều hành đón tiếp những vị khách đang mang nỗi thương nhớ người thân đã khuất.\n\nChỉ cần tái hiện đúng món ăn gắn liền với ký ức năm xưa, phép màu dịu dàng của ẩm thực và hồi ức sẽ giúp người ở lại tìm thấy sự an ủi, hóa giải day dứt và nhẹ lòng bước tiếp.',

    'dark future':
      'Dark Future là chuỗi tiểu thuyết khoa học viễn tưởng – giật gân tâm lý tương lai gần sắc bén của John Marrs (gồm The One, The Passengers, The Minders, The Marriage Act và The Family Experiment). Lấy bối cảnh nước Anh siêu kết nối công nghệ, mỗi tác phẩm đặt ra một giả thuyết táo bạo — từ xét nghiệm ADN tìm bạn đời hoàn hảo cho tới xe tự lái bị tin tặc chiếm quyền điều khiển.\n\nVới nhịp độ căng thẳng và góc nhìn đa chiều, bộ truyện phơi bày những hệ lụy đạo đức đáng sợ khi con người trao quá nhiều quyền kiểm soát cho thuật toán và công nghệ.',

    'dead of night':
      'Dead of Night là bộ tiểu thuyết kinh dị sinh tồn hậu tận thế khốc liệt của Jonathan Maberry. Khởi phát tại thị trấn nhà tù yên ả Stebbins thuộc bang Pennsylvania khi một thí nghiệm y sinh vượt khỏi tầm kiểm soát, dịch bệnh kỳ dị nhanh chóng đánh thức người chết sống dậy và đẩy lực lượng cảnh sát địa phương cùng người dân vào cuộc chiến sinh tồn tuyệt vọng giữa đêm tối.',

    'sano ichiro':
      'Sano Ichiro là bộ tiểu thuyết trinh thám lịch sử đặc sắc lấy bối cảnh Nhật Bản thời kỳ Mạc phủ Tokugawa thế kỷ 17 của Laura Joh Rowland. Nhân vật chính là võ sĩ đạo Sano Ichiro — vị quan điều tra liêm chính, thông tuệ phụng sự dưới trướng Tướng quân tại kinh thành Edo.\n\nGiữa những quy tắc danh dự nghiêm ngặt của giới samurai, các âm mưu tranh quyền đoạt vị chốn hậu cung và thế giới ngầm phồn hoa, Sano phải dùng trí tuệ sắc bén để phá giải những vụ án mạng phức tạp.',

    'twisted tales (disney)':
      'Twisted Tales là bộ tiểu thuyết kỳ ảo tuổi mới lớn nổi tiếng của Disney, tái hiện những câu chuyện cổ tích kinh điển qua một câu hỏi đầy kịch tính: "Điều gì sẽ xảy ra nếu một khoảnh khắc định mệnh thay đổi hoàn toàn?"\n\nTừ những vương quốc quen thuộc cho tới truyền thuyết cổ xưa, mỗi tập truyện mở ra một nhánh diễn biến mới đen tối hơn, giàu chiều sâu hơn, nơi các nhân vật được yêu mến phải tự mình đối mặt thử thách và viết lại số phận.',

    'walter nash':
      'Walter Nash là bộ tiểu thuyết giật gân chính trị – pháp lý có tiết tấu nhanh của David Baldacci. Tác phẩm theo chân Walter Nash — nhà điều tra kỳ cựu và chiến lược gia sắc sảo hoạt động giữa những hành lang quyền lực đầy cạm bẫy — khi ông lần theo dấu vết các đường dây tham nhũng thể chế, âm mưu che đậy và gián điệp kinh tế nơi chỉ một bước sẩy chân cũng phải trả giá bằng sinh mạng.',

    'outsiders sequence':
      'Outsiders Sequence là bộ tiểu thuyết giật gân tâm lý – kỳ bí đầy ngột ngạt của Annie Neugebauer. Khởi đầu từ những cuộc chạm trán rợn người với bản sao song trùng (doppelgänger) tưởng như không tưởng, các tập truyện nối tiếp nhau bóc tách nỗi sợ hãi ẩn sâu trong bản ngã con người và thử thách giới hạn niềm tin giữa những người thân thiết nhất.',

    'if we survive':
      'If We Survive là bộ tiểu thuyết phiêu lưu – giật gân sinh tồn có nhịp độ dồn dập của Jo Salazar. Theo chân một nhóm học sinh trung học trong chuyến thiện nguyện ở nước ngoài bất ngờ kẹt giữa cuộc đảo chính vũ trang bạo lực, câu chuyện đẩy các nhân vật vào hành trình trốn chạy nghẹt thở xuyên rừng rậm để bảo toàn mạng sống và tìm đường trở về nhà.',

    'beacon bakeshop':
      'Beacon Bakeshop là bộ tiểu thuyết trinh thám ẩm thực ấm áp của Darci Hannah. Lấy bối cảnh ngọn hải đăng cổ bên bờ hồ Michigan được cải tạo thành tiệm bánh duyên dáng, bộ truyện theo chân Lindsey Bakewell khi cô vừa tạo nên những mẻ bánh thơm ngon, vừa bất ngờ trở thành người đi tìm sự thật đằng sau những vụ án bí ẩn tại thị trấn nhỏ Beacon Harbor.',

    'christmas tree farm':
      'Christmas Tree Farm là bộ tiểu thuyết trinh thám nhẹ nhàng ngập tràn không khí Giáng sinh của Jacqueline Frost. Lấy bối cảnh thị trấn Mistletoe ấm cúng ở bang Maine với trang trại thông Noel gia truyền của Holly White, bộ truyện kết hợp hương vị mùa đông ngọt ngào cùng những vụ án mạng đầy bất ngờ giữa mùa lễ hội.',

    'uplifting christmas romance':
      'Uplifting Christmas Romance là chuỗi tiểu thuyết tình cảm Giáng sinh ấm áp và ngọt ngào của Jenny Hale. Giữa khung cảnh tuyết trắng, những lá thư tháng Chạp và không khí sum vầy mùa lễ hội, mỗi câu chuyện là hành trình chữa lành trái tim và tìm thấy hạnh phúc bình dị bên người thương.',

    'overlord or breeding slave':
      'Overlord or Breeding Slave là bộ tiểu thuyết kỳ ảo phiêu lưu (dark fantasy) của Jay Aury, mở ra một thế giới ma thuật khắc nghiệt nơi các thế lực tranh đoạt quyền lực trong những thành phố đầy tham vọng, mưu lược và thử thách sinh tồn.',
  };

  // Canonical aliases mapping variant series keys -> curated key above
  const SERIES_OVERVIEW_ALIASES = {
    'eve dallas': 'in death',
    'dallas': 'in death',
    'harry bosch': 'harry bosch universe',
    'lincoln lawyer': 'harry bosch universe',
    'terry mccaleb 01': 'harry bosch universe',
    'homefront sleuths cozy': 'homefront sleuths',
    'william warwick chronicle': 'william warwick',
    "detective roger 'sami' kierce": 'sami kierce',
    "antique hunter's": "antique hunter's mysteries",
    'secret, book and scone': 'secret, book, & scone society',
    'ana and din': 'shadow of the leviathan',
    'after': 'john matherson',
    'power of the dog': 'power of the dog',
    'the power of the dog': 'power of the dog',
    'the light': 'light',
    'the martini club': 'martini club',
    'the girl with all the gifts': 'girl with all the gifts',
  };

  function getCuratedSeriesDescriptionVi(seriesName) {
    const rawKey = canonicalSeriesLookupKey(seriesName);
    if (!rawKey) return '';
    const mapped = SERIES_OVERVIEW_ALIASES[rawKey] || rawKey;
    return CURATED_SERIES_DESCRIPTIONS_VI[mapped] || '';
  }

  /**
   * Translates Goodreads series header subtitle like "63 primary works • 78 total works"
   * into natural Vietnamese: "gồm 63 tập chính truyện và 15 ngoại truyện trên Goodreads".
   */
  function formatGoodreadsSubtitleVi(subtitle) {
    const raw = String(subtitle || '').trim();
    if (!raw) return '';
    const m = raw.match(/(\d+)\s+primary\s+works?(?:\s*[•·\-]\s*(\d+)\s+total\s+works?)?/i);
    if (m) {
      const primary = Number(m[1]);
      const total = m[2] ? Number(m[2]) : primary;
      if (Number.isFinite(primary) && primary > 0) {
        if (Number.isFinite(total) && total > primary) {
          return `gồm ${primary} tập chính truyện và ${total - primary} ngoại truyện trên Goodreads`;
        }
        return `gồm ${primary} tập chính truyện trên Goodreads`;
      }
    }
    const mSingle = raw.match(/(\d+)\s+total\s+works?/i);
    if (mSingle) {
      return `gồm ${mSingle[1]} tác phẩm trên Goodreads`;
    }
    return '';
  }

  /**
   * Preprocesses English book/series blurbs BEFORE machine translation so Google Translate
   * produces accurate literary Vietnamese instead of movie/broken-idiom mistranslations.
   */
  function preprocessEnglishBookBlurb(text) {
    let s = String(text || '').trim();
    if (!s) return '';

    // Strip zero-width & weird control chars
    s = s.replace(/[\u200b\u200c\u200d\ufeff]/g, '');

    // Remove EPUB/Amazon/Goodreads boilerplate review headers & marketing banners
    s = s
      .replace(/^\s*(?:#\d+\s+)?(?:NEW YORK TIMES|USA TODAY|WALL STREET JOURNAL|NATIONAL|INTERNATIONAL|SUNDAY TIMES)\s+BESTSELLER\b[^.\n]*?(?:[•|]\s*[^.\n]*?)*\s*(?:\n+|(?=[A-Z][a-z]))/g, '')
      .replace(/\bFrom\s+(?:Publishers\s+Weekly|Booklist|Kirkus\s+Reviews|Library\s+Journal)\b(?:\s*\*?Starred\s+Review\*?)?\s*:?\s*/gi, '')
      .replace(/\bFrom\s+the\s+(?:Paperback|Hardcover|Trade\s+Paperback)\s+edition\.?\s*/gi, '')
      .replace(/\bAll\s+rights\s+reserved\.?\s*/gi, '')
      .replace(/\bThis\s+(?:Deluxe|Special)\s+Edition\s+features?:[\s\S]*?(?=\n\n|$)/gi, '')
      .replace(/\bThis\s+edition\s+features?\s+a\s+special\s+preview\s+of[\s\S]*?(?=[.!?]|$)/gi, '');

    // Disambiguate English literary & crime terms Google Translate routinely mistranslates
    const preReplacements = [
      [/\bAshland,\s*OR\b/g, 'Ashland, Oregon'],
      [/\bPortland,\s*OR\b/g, 'Portland, Oregon'],
      [/\bBend,\s*OR\b/g, 'Bend, Oregon'],
      [/\bEugene,\s*OR\b/g, 'Eugene, Oregon'],
      [/\bSalem,\s*OR\b/g, 'Salem, Oregon'],
      [/\bburner\s+phones?\b/gi, 'disposable prepaid phone'],
      [/\bhomicide\s+detective\b/gi, 'murder-investigation detective'],
      [/\bhomicide\s+lieutenant\b/gi, 'murder-squad lieutenant'],
      [/\bhomicide\s+cop\b/gi, 'murder-investigation officer'],
      [/\bpolice\s+procedural\s+series\b/gi, 'police detective novel series'],
      [/\bpolice\s+procedural\b/gi, 'police detective fiction'],
      [/\bcozy\s+myster(?:y|ies)\b/gi, 'lighthearted detective mystery'],
      [/\bduology\b/gi, 'two-book novel series'],
      [/\btrilogy\b/gi, 'three-book novel series'],
      [/\bcold\s+cases?\b/gi, 'unsolved past cases'],
      [/\bshe\s+hates\s+his\s+guts\b/gi, 'she deeply despises him'],
      [/\bhe\s+hates\s+her\s+guts\b/gi, 'he deeply despises her'],
      [/\bfamily\s+skeletons\b/gi, 'buried family secrets'],
      [/\bskeletons\s+in\s+the\s+closet\b/gi, 'buried secrets'],
      [/\beveryone\s+knows\s+each\s+other'?s\s+business\b/gi, 'everyone knows each other’s private affairs'],
      [/\bhigh-octane\b/gi, 'fast-paced, gripping'],
      [/\boff\s+the\s+grid\b/gi, 'living anonymously without a trace'],
      [/\bcrime\s+fiction\b/gi, 'crime literature'],
      [/\bemergency\s+dispatch\b/gi, 'urgent police call'],
    ];

    for (const [re, rep] of preReplacements) {
      s = s.replace(re, rep);
    }

    return s.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }

  /**
   * Trims descriptions that were abruptly cut off mid-sentence (e.g. from 700-char Apple/Goodreads slices)
   * back to the last complete sentence boundary without losing meaningful content.
   */
  function trimIncompleteEnding(text) {
    const s = String(text || '').trim();
    if (!s || s.length < 160) return s;
    // Already ends cleanly with sentence punctuation, closing quote, or closing paren
    if (/[.!?…]["”’')]*\s*$/.test(s)) return s;

    // Look for the last clean sentence ending preserving at least 58% of the text
    const minKeep = Math.floor(s.length * 0.58);
    let lastEnd = -1;
    const stopRe = /[.!?…]["”’')]*(\s+|$)/g;
    let m;
    while ((m = stopRe.exec(s)) !== null) {
      const endPos = m.index + m[0].trimEnd().length;
      if (endPos >= minKeep) {
        lastEnd = endPos;
      }
    }
    if (lastEnd >= minKeep) {
      return s.slice(0, lastEnd).trim();
    }
    // Otherwise drop any dangling truncated word fragment at the very end and add clean ellipsis
    return s.replace(/\s+\S*$/, '').replace(/[,;:\-–—]+$/, '').trim() + '…';
  }

  // Unicode-aware word boundary RegExp builder for Vietnamese (ASCII \b fails on đ, ộ, ả, ư, etc.!)
  function viRe(pattern, flags = 'giu') {
    const withBounds = pattern
      .replace(/\\<b/g, '(?<!\\p{L})')
      .replace(/\\>b/g, '(?!\\p{L})');
    return new RegExp(withBounds, flags);
  }

  /**
   * Polishes Vietnamese book & series descriptions into smooth, natural literary Vietnamese.
   * Safe to run idempotently on any Vietnamese text.
   */
  function polishVietnameseBookProse(text, { kind = 'book' } = {}) {
    let s = String(text || '');
    if (!s.trim()) return '';

    // 1. Clean invisible Unicode noise & normalize basic punctuation spacing
    s = s
      .replace(/[\u200b\u200c\u200d\ufeff]/g, '')
      .replace(/\r\n?/g, '\n')
      .replace(/\.\s+\.\s+\./g, '...')
      .replace(/""+/g, '"')
      .replace(/““+/g, '“')
      .replace(/””+/g, '”')
      // Fix missing space between glued sentences/quotes (e.g. "hàng tuầnThật", "O'BrienĐánh giá", "KirkusTừ")
      .replace(/(\p{Ll})([.!?])(\p{Lu}|["“])/gu, '$1$2 $3')
      .replace(/(\p{Ll})(["“])(\p{Lu})/gu, '$1 $2$3')
      .replace(/(\p{Ll})(\p{Lu}\p{Ll}{1,})/gu, (full, a, b) => {
        if (/^(?:Mc|Mac|De|La|Le|Di|Van|Von|O')/.test(a + b)) return full;
        if (/(?:Mc|Mac|iP|You|Java|Good|Word|Play|eB|eR)$/i.test(a + b.slice(0, 1))) return full;
        if (/(?:Mc|Mac)$/.test(a)) return full;
        return `${a} ${b}`;
      })
      .replace(/\s+--\s*(\p{Lu})/gu, ' — $1')
      .replace(/\s+([,.;!?])/g, '$1');

    // 2. Translate leftover Goodreads "(N primary works • M total works trên Goodreads)"
    s = s.replace(
      /\(\s*(\d+)\s+primary\s+works?(?:\s*[•·\-]\s*(\d+)\s+total\s+works?)?(?:\s+trên\s+Goodreads)?\s*\)/gi,
      (_, p, t) => {
        const formatted = formatGoodreadsSubtitleVi(t ? `${p} primary works • ${t} total works` : `${p} primary works`);
        return formatted ? `(${formatted})` : '';
      }
    );

    // 3. Strip publisher/review boilerplate, piracy watermarks & shouty ALL-CAPS hype banners
    s = s
      .replace(/(?:Tải\s+(?:xuống|về)\s+từ|Downloaded\s+from|Download\s+more\s+at)?\s*(?:Thư\s+viện\s+Z|Z-Library|OceanofPDF|Anna[’']?s\s+Archive)?\s*(?:https?:\/\/)?\S*(?:z-library\.sk|1lib\.sk|z-lib\.sk|oceanofpdf\.com|annas-archive\.\w+)\S*/gi, '')
      .replace(/(?:^|\n)\s*Alternative\s+cover\s+edition\s+of\s+[A-Z0-9-]+\s*(?=\n|$)/gi, '')
      .replace(/(?:^|\n)\s*A\s+Book\s*Tok\s+Viral\s+Sensation\s*(?=\n|$)/gi, '')
      .replace(/(?:^|\n)\s*An?\s+(?:Instant\s+)?(?:USA\s+TODAY|New\s+York\s+Times|Sunday\s+Times|National|International)\s+Bestseller!?\s*(?=\n|$)/gi, '')
      .replace(/\*\*\*\s*[^*\n]{3,80}\s*\*\*\*[\s\S]*$/i, '')
      .replace(/(?:^|\n)\s*#?\d*\s*(?:BÁN\s+HÀNG\s+NHẤT|BÁN\s+CHẠY\s+NHẤT|NEW\s+YORK\s+TIMES\s+BESTSELLER|BÁN\s+HÀNG\s+QUỐC\s+GIA)\b[^\n]*?(?:•[^\n]*?)+(?=\s+\p{Lu}\p{Ll}|\n|$)/gu, ' ')
      .replace(/#1\s+NEW\s+YORK\s+TIMES\s+BESTSELLER\s*(?:\d+\s+USA\s+TODAY\s+BESTSELLER)?\s*(?:\d+\s+BÍ\s+MẬT\s+TỐT\s+NHẤT[^\n.]*)?/gi, '')
      .replace(/TỪ\s+NEW\s+YORK\s+TIMES\s+TÁC\s+GIẢ\s+BÁN\s+HÀNG\s+NHẤT(?:\s+VÀ\s+ĐẠT\s+GIẢI\s+THƯỞNG)?/gi, '')
      .replace(/TÁC\s+GIẢ\s+BÁN\s+HÀNG\s+SỐ\s+1\s+NEW\s+YORK\s+TIMES/gi, 'tác giả bán chạy số 1 của New York Times')
      .replace(/GIỚI\s+THIỆU\s+LỒNG\s+PENN\.{0,3}\s*/gi, '')
      .replace(viRe('\\<bTừ\\s+(?:Nhà\\s+xuất\\s+bản\\s+hàng\\s+tuần|Danh\\s+sách\\s+sách|Tuần\\s+báo\\s+Nhà\\s+xuất\\s+bản)\\>b(?:\\s*\\*?Đánh\\s+giá\\s+có\\s+gắn\\s+dấu\\s+sao\\*?)?\\s*[:.]?\\s*'), '')
      .replace(/\*\*?Từ\s+cuốn\s+tiểu\s+thuyết\s+thứ\s+\d+\s+bán\s+chạy\s+nhất\s+của\s+Nhà\s+xuất\s+bản\b[^.\n]*\.?\s*/gi, '')
      .replace(viRe('\\<bTừ\\s+ấn\\s+bản\\s+bìa\\s+(?:mềm|cứng)\\.?\\s*'), '')
      .replace(viRe('\\<bMọi\\s+quyền\\s+được\\s+bảo\\s+lưu\\.?\\s*'), '')
      .replace(viRe('\\<bPhiên\\s+bản\\s+(?:Deluxe|Đặc\\s+biệt)\\s+này\\s+có:[^.\\n]*\\.?\\s*'), '')
      .replace(viRe('\\<bẤn\\s+bản\\s+này\\s+có\\s+bản\\s+xem\\s+trước\\s+đặc\\s+biệt\\s+của[^.\\n]*\\.?\\s*'), '')
      .replace(/\s*[-—–]\s*(?:Bài\s+)?Đánh\s+giá\s+của\s+Kirkus\b/gi, ' — Kirkus Reviews')
      .replace(/\s*[-—–]\s*Tuần\s+báo\s+Nhà\s+xuất\s+bản\b/gi, ' — Publishers Weekly')
      .replace(/\s*[-—–]\s*Tạp\s+chí\s+Phố\s+Wall\b/gi, ' — The Wall Street Journal')
      .replace(/\s*[-—–]\s*Tạp\s+chí\s+Thư\s+viện\b/gi, ' — Library Journal')
      .replace(/\s*[-—–]\s*Nhà\s+xuất\s+bản\s+hàng\s+tuần\b/gi, ' — Publishers Weekly')
      .replace(/--[A-Z][^"“\n]{2,40}Đánh\s+giá\s*/g, '\n\n')
      .replace(/\[E\]pic\s+khoa\s+học\s+viễn\s+tưởng/gi, 'Sử thi khoa học viễn tưởng');

    // 4. Context-safe Film/TV -> Book/Series terminology corrections (Unicode-safe boundaries!)
    const bookFilmRules = [
      [viRe('\\<bbộ\\s+phim\\s+song\\s+ca\\>b'), 'bộ đôi tiểu thuyết'],
      [viRe('\\<bphim\\s+song\\s+ca\\>b'), 'bộ đôi tiểu thuyết'],
      [viRe('\\<bbộ\\s+ba\\s+phim\\>b'), 'bộ ba tiểu thuyết'],
      [viRe('\\<bloạt\\s+phim\\s+tâm\\s+lý\\s+kinh\\s+dị\\>b'), 'bộ truyện giật gân tâm lý'],
      [viRe('\\<bloạt\\s+phim\\s+kinh\\s+dị\\s+tâm\\s+lý\\>b'), 'bộ truyện giật gân tâm lý'],
      [viRe('\\<bbộ\\s+phim\\s+kinh\\s+dị\\s+tâm\\s+lý\\>b'), 'tác phẩm giật gân tâm lý'],
      [viRe('\\<bbộ\\s+phim\\s+tâm\\s+lý\\s+và\\s+hồi\\s+hộp\\>b'), 'bộ tiểu thuyết tâm lý giật gân'],
      [viRe('\\<bbộ\\s+phim\\s+tâm\\s+lý\\s+hài\\s+hước\\s+đen\\s+tối\\>b'), 'bộ tiểu thuyết tâm lý châm biếm sâu cay'],
      [viRe('\\<bloạt\\s+phim\\s+kinh\\s+dị\\s+(?:về\\s+)?gián\\s+điệp\\>b'), 'bộ truyện gián điệp giật gân'],
      [viRe('\\<bbộ\\s+phim\\s+kinh\\s+dị\\s+(?:về\\s+)?gián\\s+điệp\\>b'), 'tiểu thuyết gián điệp giật gân'],
      [viRe('\\<bloạt\\s+phim\\s+kinh\\s+dị\\s+(?:về\\s+)?tội\\s+phạm\\>b'), 'bộ truyện hình sự giật gân'],
      [viRe('\\<bbộ\\s+phim\\s+kinh\\s+dị\\s+(?:về\\s+)?tội\\s+phạm\\>b'), 'tiểu thuyết hình sự giật gân'],
      [viRe('\\<bbộ\\s+phim\\s+ly\\s+kỳ\\s+tội\\s+phạm\\>b'), 'tác phẩm trinh thám hình sự đầy kịch tính'],
      [viRe('\\<bbộ\\s+phim\\s+ly\\s+kỳ\\>b'), 'tác phẩm giật gân ly kỳ'],
      [viRe('\\<bbộ\\s+phim\\s+hành\\s+động,\\s*kinh\\s+dị\\s+tội\\s+phạm\\>b'), 'bộ tiểu thuyết hành động – hình sự'],
      [viRe('\\<bloạt\\s+phim\\s+kinh\\s+dị\\s+khoa\\s+học\\s+viễn\\s+tưởng\\>b'), 'bộ truyện khoa học viễn tưởng giật gân'],
      [viRe('\\<bbộ\\s+phim\\s+kinh\\s+dị\\s+khoa\\s+học\\s+viễn\\s+tưởng\\>b'), 'tác phẩm khoa học viễn tưởng giật gân'],
      [viRe('\\<bloạt\\s+phim\\s+kinh\\s+dị\\s+sinh\\s+tồn\\>b'), 'bộ truyện kinh dị sinh tồn'],
      [viRe('\\<bloạt\\s+phim\\s+kinh\\s+dị\\s+lịch\\s+sử\\>b'), 'bộ truyện kinh dị lịch sử'],
      [viRe('\\<bloạt\\s+phim\\s+kinh\\s+dị\\s+chính\\s+trị\\>b'), 'bộ truyện giật gân chính trị'],
      [viRe('\\<bloạt\\s+phim\\s+kinh\\s+dị\\s+khảo\\s+cổ\\>b'), 'bộ truyện giật gân khảo cổ'],
      [viRe('\\<bloạt\\s+phim\\s+kinh\\s+dị\\s+lãng\\s+mạn\\s+hồi\\s+hộp\\>b'), 'bộ truyện lãng mạn giật gân'],
      [viRe('\\<bloạt\\s+phim\\s+kinh\\s+dị\\s+về\\s+y\\s+tế\\>b'), 'bộ truyện trinh thám y khoa'],
      [viRe('\\<bloạt\\s+phim\\s+kinh\\s+dị\\s+về\\s+thủ\\s+tục\\s+và\\s+pháp\\s+lý\\s+cảnh\\s+sát\\>b'), 'bộ truyện điều tra hình sự và pháp đình'],
      [viRe('\\<bloạt\\s+phim\\s+(?:tố\\s+tụng|thủ\\s+tục)(?:\\s+hấp\\s+dẫn)?\\s+(?:của\\s+)?cảnh\\s+sát\\>b'), 'bộ truyện điều tra hình sự'],
      [viRe('\\<bloạt\\s+thủ\\s+tục\\s+cảnh\\s+sát\\>b'), 'bộ truyện điều tra hình sự'],
      [viRe('\\<bbộ\\s+phim\\s+lãng\\s+mạn\\s+giả\\s+tưởng\\>b'), 'bộ tiểu thuyết lãng mạn kỳ ảo'],
      [viRe('\\<bbộ\\s+phim\\s+hài\\s+lãng\\s+mạn\\>b'), 'bộ tiểu thuyết hài lãng mạn'],
      [viRe('\\<bbộ\\s+phim\\s+sử\\s+thi\\s+tội\\s+phạm\\>b'), 'tiểu thuyết sử thi tội phạm'],
      [viRe('\\<bloạt\\s+phim\\s+giả\\s+tưởng\\>b'), 'bộ truyện kỳ ảo'],
      [viRe('\\<bloạt\\s+phim\\s+gián\\s+điệp\\>b'), 'bộ truyện gián điệp'],
      [viRe('\\<bloạt\\s+phim\\s+hồi\\s+hộp\\>b'), 'bộ truyện giật gân'],
      [viRe('\\<bloạt\\s+phim\\s+bí\\s+ẩn\\>b'), 'bộ truyện trinh thám'],
      [viRe('\\<bloạt\\s+phim\\s+tâm\\s+lý\\>b'), 'bộ truyện tâm lý'],
      [viRe('\\<bloạt\\s+phim\\s+kinh\\s+dị\\>b'), 'bộ truyện giật gân'],
      [viRe('\\<bbộ\\s+phim\\s+kinh\\s+dị\\s+cổ\\s+điển\\>b'), 'dòng văn học kinh dị cổ điển'],
      [viRe('\\<bbộ\\s+phim\\s+kinh\\s+dị\\s+(thông\\s+minh|gay\\s+cấn|hấp\\s+dẫn|không\\s+thể\\s+bỏ\\s+qua|mới\\s+nhất|mới\\s+hấp\\s+dẫn|mới\\s+đầy|hoàn\\s+toàn\\s+mới|đầy\\s+ám\\s+ảnh|nghẹt\\s+thở|rùng\\s+rợn|ly\\s+kỳ|hồi\\s+hộp|đỉnh\\s+cao|này)\\>b'), 'tác phẩm giật gân $1'],
      [viRe('\\<bbộ\\s+phim\\s+kinh\\s+dị\\s+và\\s+khoa\\s+học\\s+viễn\\s+tưởng\\>b'), 'bộ truyện giật gân và khoa học viễn tưởng'],
      [viRe('(?<!nhà\\s+làm\\s+|chuyển\\s+thể\\s+thành\\s+|xem\\s+|rạp\\s+chiếu\\s+)\\<bbộ\\s+phim\\s+kinh\\s+dị\\>b'), 'tác phẩm giật gân'],
      [viRe('\\<bcác\\s+phim\\s+kinh\\s+dị\\s+tương\\s+lai\\s+gần\\>b'), 'các tiểu thuyết giật gân tương lai gần'],
      [viRe('\\<bbộ\\s+phim\\s+hồi\\s+hộp\\>b'), 'tác phẩm giật gân'],
      [viRe('\\<bbộ\\s+phim\\s+giật\\s+gân\\s+tâm\\s+lý\\>b'), 'tiểu thuyết giật gân tâm lý'],
      [viRe('\\<bbộ\\s+phim\\s+giật\\s+gân\\>b'), 'tiểu thuyết giật gân'],
      [viRe('\\<bbộ\\s+phim\\s+lãng\\s+mạn[-\\s]+bí\\s+ẩn\\s+từ\\s+đối\\s+thủ\\s+thành\\s+người\\s+yêu\\>b'), 'tiểu thuyết trinh thám – lãng mạn theo mô-típ oan gia ngõ hẹp'],
      [viRe('\\<bbộ\\s+phim\\s+lãng\\s+mạn[-\\s]+bí\\s+ẩn\\>b'), 'tiểu thuyết trinh thám – lãng mạn'],
      [viRe('\\<bbộ\\s+phim\\s+đầy\\s+cảm\\s+xúc\\s+về\\>b'), 'cuốn tiểu thuyết đầy cảm xúc về'],
      [viRe('\\<bbộ\\s+phim\\s+ăn\\s+khách\\>b'), 'tác phẩm ăn khách'],
      [viRe('\\<bPhim\\s+hay\\s+nhất\\s+trong\\s+năm\\>b'), 'Cuốn sách hay nhất trong năm'],
      [viRe('\\<bbộ\\s+phim\\s+truyền\\s+hình\\s+ở\\s+trường\\s+đại\\s+học\\>b'), 'những rắc rối kịch tính nơi giảng đường đại học'],
      [viRe('\\<bbộ\\s+phim\\s+trinh\\s+thám\\>b'), 'tiểu thuyết trinh thám'],
      [viRe('\\<bbộ\\s+phim\\s+này\\s+(theo\\s+chân|kể\\s+về|tập\\s+trung|xoay\\s+quanh|khám\\s+phá|đưa|mở\\s+ra)\\>b'), 'tác phẩm này $1'],
      [viRe('\\<btập\\s+phim\\s+(mới\\s+nhất|tiếp\\s+theo|đầu\\s+tiên|cuối\\s+cùng|này)\\>b'), 'tập truyện $1'],
      [viRe('\\<bloạt\\s+phim\\s+(kể\\s+về|tập\\s+trung|theo\\s+chân|xoay\\s+quanh|có\\s+sự\\s+(?:tham\\s+gia|góp\\s+mặt)\\s+của|đưa|này|hoàn\\s+toàn\\s+mới|bán\\s+chạy|nổi\\s+tiếng)\\>b'), 'bộ truyện $1'],
      [viRe('(?<!chuyển\\s+thể\\s+thành\\s+|truyền\\s+cảm\\s+hứng\\s+cho\\s+)\\<bloạt\\s+phim\\>b(?!\\s+truyền\\s+hình|\\s+điện\\s+ảnh|\\s+Netflix|\\s+HBO|\\s+BBC|\\s+Amazon)'), 'bộ truyện'],
      [/(^|[.!?]\s+)Phim\s+(kể\s+về|tập\s+trung\s+vào|theo\s+chân|xoay\s+quanh)(?!\p{L})/gu, '$1Câu chuyện $2'],
      [/(^|[.!?]\s+)Phim\s+có\s+sự\s+(?:tham\s+gia|góp\s+mặt)\s+của(?!\p{L})/gu, '$1Tác phẩm xoay quanh'],
      [viRe(',\\s*phim\\s+có\\s+sự\\s+(?:tham\\s+gia|góp\\s+mặt)\\s+của\\>b'), ', câu chuyện xoay quanh'],
      [viRe(',\\s*phim\\s+(kể\\s+về|theo\\s+chân|tập\\s+trung\\s+vào)\\>b'), ', câu chuyện $1'],
      [viRe('(?<!bộ\\s+phim\\s+với\\s+|điện\\s+ảnh\\s+với\\s+)\\<bcó\\s+sự\\s+(?:tham\\s+gia|góp\\s+mặt)\\s+của\\>b'), 'xoay quanh nhân vật'],
      [viRe('\\<bdo\\s+([^.,\\n]{2,48}?)\\s+viết\\s+kịch\\s+bản\\>b'), 'do $1 chấp bút'],
      [viRe('\\<bSê-ri\\s+', 'gu'), 'Bộ truyện '],
      [viRe('\\<bsê-ri\\s+', 'gu'), 'bộ truyện '],
      [/(\p{Lu}[\p{L}'’\-]{2,24})\s+Series(?!\p{L})/gu, 'bộ truyện $1'],
      [/Series\s+(\p{Lu})/gu, 'bộ truyện $1'],
    ];

    for (const [re, rep] of bookFilmRules) {
      s = s.replace(re, rep);
    }

    // 5. Literary, detective & natural Vietnamese idiom upgrades (all Unicode-safe!)
    const literaryRules = [
      // Crime & detective terminology
      [viRe('\\<b(?:cảnh\\s+sát|thám\\s+tử)\\s+giết\\s+người\\>b'), 'thám tử đội trọng án'],
      [viRe('\\<bđiều\\s+tra\\s+viên\\s+giết\\s+người\\>b'), 'điều tra viên trọng án'],
      [viRe('\\<btrung\\s+úy\\s+sát\\s+nhân\\>b'), 'Trung úy Đội Trọng án'],
      [viRe('\\<bBiệt\\s+đội\\s+sát\\s+nhân\\>b', 'gu'), 'Đội Trọng án'],
      [viRe('\\<bbiệt\\s+đội\\s+sát\\s+nhân\\>b', 'gu'), 'đội trọng án'],
      [viRe('\\<b(?:đội|đội\\s+điều\\s+tra)\\s+sát\\s+nhân\\s+Dublin\\>b'), 'Đội Trọng án Dublin'],
      [viRe('\\<bsát\\s+nhân\\s+Dublin\\>b'), 'Đội Trọng án Dublin'],
      [viRe('\\<bphó\\s+tướng\\s+trẻ\\>b'), 'phó cảnh sát trưởng trẻ tuổi'],
      [viRe('\\<bvũ\\s+công\\s+khôi\\s+hài\\>b'), 'nữ vũ công burlesque'],
      [viRe('\\<bngôi\\s+nhà\\s+trẻ\\s+em\\s+gặp\\s+rắc\\s+rối\\>b'), 'trại trẻ mồ côi nhiều tai tiếng'],
      [viRe('\\<bmột\\s+kẻ\\s+đột\\s+nhập\\s+vào\\s+nhà\\s+đeo\\s+mặt\\s+nạ\\s+đột\\s+nhập\\s+vào\\s+nhà\\>b'), 'một kẻ lạ mặt đeo mặt nạ đột nhập vào nhà'],
      [viRe('\\<bBị\\s+rút\\s+khỏi\\s+bữa\\s+tiệc\\s+sinh\\s+nhật\\s+của\\s+Mama\\s+Mama\\>b'), 'Phải rời gấp khỏi bữa tiệc sinh nhật của bà nội Nana Mama'],
      [viRe('\\<bMama\\s+Mama\\>b'), 'Nana Mama'],
      [viRe('\\<bSearching\\s+Maiden\\s+Pond\\>b'), 'Cuộc tìm kiếm quanh hồ Maiden Pond'],
      [viRe('\\<bTừ\\s+(tác\\s+giả[^,\\n]{2,56}),\\s*chúng\\s+tôi\\s+mang\\s+đến\\>b'), 'Tác giả $1 mang đến'],
      [viRe('\\<bSách\\s+bán\\s+chạy\\s+nhất\\s+của\\s+New\\s+York\\s+Times\\s+Từ\\s+tác\\s+giả\\s+sách\\s+bán\\s+chạy\\s+nhất\\s+của\\>b'), 'Tác phẩm ăn khách của New York Times — từ tác giả của'],
      [viRe('\\<bđược\\s+tìm\\s+thấy\\s+chết\\s+cóng\\>b'), 'được phát hiện chết cóng'],
      [viRe('\\<bmột\\s+người\\s+chiến\\s+thắng\\s+nữa\\>b'), 'một tác phẩm ấn tượng nữa'],
      [viRe('\\<bđộc\\s+giả\\s+bí\\s+ẩn\\>b'), 'độc giả yêu trinh thám'],
      [/\bOtis,\s*an\s+elderly\s+vestryman\./gi, 'Otis, một thành viên cao tuổi trong ban quản trị nhà thờ.'],
      [/\bMr\.\s*Otis\s+is\s+discovered\s+dead\./gi, 'ông Otis được phát hiện đã tử vong.'],
      [/^\s*A\s+compilation\s+of\s+short\s+stories\.?\s*$/i, 'Tuyển tập các truyện ngắn đặc sắc mở rộng thế giới của bộ truyện.'],
      [viRe('\\<bthủ\\s+tục\\s+cảnh\\s+sát\\>b'), 'điều tra hình sự'],
      [viRe('\\<btội\\s+phạm\\s+viễn\\s+tưởng\\>b'), 'tiểu thuyết hình sự'],
      [viRe('\\<bĐơn\\s+vị\\s+Vụ\\s+án\\s+Lạnh\\>b'), 'Đội Điều tra Án Tồn đọng'],
      [viRe('\\<bvụ\\s+án\\s+lạnh\\s+lùng\\>b'), 'kỳ án bị bỏ ngỏ'],
      [viRe('\\<bnhững\\s+vụ\\s+án\\s+lạnh\\s+lùng\\>b'), 'những kỳ án bị bỏ ngỏ'],
      [viRe('\\<bvụ\\s+án\\s+lạnh\\>b'), 'kỳ án tồn đọng'],
      [viRe('\\<btham\\s+gia\\s+Vụ\\s+án\\s+mạng\\s+ở\\s+Seattle\\>b'), 'công tác tại Đội Trọng án Seattle'],
      [viRe('\\<bnhà\\s+nghiên\\s+cứu\\s+bệnh\\s+bạch\\s+cầu\\>b'), 'nhà nghiên cứu bướm học'],
      [viRe('\\<bnhà\\s+nhà\\s+thám\\s+hiểm\\s+người\\s+Victoria\\>b'), 'nữ nhà thám hiểm thời Victoria'],
      [viRe('\\<bngười\\s+Victoria\\s+(Veronica\\s+Speedwell)\\>b'), 'thời Victoria $1'],
      [viRe('\\<bđỏ\\s+đỏ\\>b'), 'đỏ thẫm'],
      [viRe('\\<bđiện\\s+thoại\\s+có\\s+ổ\\s+ghi\\>b'), 'điện thoại dùng một lần'],
      [viRe('\\<bcông\\s+văn\\s+khẩn\\s+cấp\\>b'), 'tin báo khẩn cấp'],
      [viRe('\\<bđối\\s+tác\\s+(cũ|mới|của\\s+(?:Cross|Bosch|Dallas|Tracy|Erika|Kim|Lucas|Rizzoli|Reacher|anh|cô|ông|họ))\\>b'), 'cộng sự $1'],
      [viRe('\\<bđã\\s+được\\s+phân\\s+loại\\>b'), 'tuyệt mật'],
      [viRe('\\<bđược\\s+phân\\s+loại\\s+mật\\>b'), 'tuyệt mật'],
      [viRe('\\<bnhững\\s+kẻ\\s+giết\\s+người\\s+hàng\\s+loạt\\>b'), 'những tên sát nhân hàng loạt'],
      [viRe('\\<bkẻ\\s+giết\\s+người\\s+hàng\\s+loạt\\>b'), 'tên sát nhân hàng loạt'],
      [viRe('\\<btruy\\s+lùng\\s+kẻ\\s+giết\\s+(cô|anh|ông|bà|em|họ)\\>b'), 'truy lùng hung thủ sát hại $1'],
      [viRe('\\<bđược\\s+tìm\\s+thấy\\s+(bị\\s+sát\\s+hại|đã\\s+chết|tử\\s+vong)\\>b'), 'được phát hiện $1'],
      [viRe('\\<bgiải\\s+quyết\\s+tội\\s+phạm\\>b'), 'phá giải các vụ án'],
      [viRe('\\<bgiải\\s+quyết\\s+(?:các|những)\\s+vụ\\s+giết\\s+người\\>b'), 'phá giải những vụ án mạng'],
      [viRe('\\<bgiải\\s+quyết\\s+một\\s+tội\\s+ác\\>b'), 'phá giải một vụ án'],
      [viRe('\\<bgiải\\s+quyết\\s+(những|các)\\s+vụ\\s+án\\>b'), 'phá giải $1 vụ án'],
      [viRe('\\<bgiải\\s+quyết\\s+một\\s+vụ\\s+án\\>b'), 'phá giải một vụ án'],
      [viRe('\\<bcông\\s+việc\\s+thám\\s+tử\\>b'), 'nghiệp vụ điều tra'],
      [viRe('\\<bđóng\\s+vai\\s+thám\\s+tử\\>b'), 'bất đắc dĩ hóa thân thành thám tử'],
      [viRe('\\<bmột\\s+cái\\s+chết\\s+đáng\\s+ngờ\\>b'), 'một cái chết đầy uẩn khúc'],

      // Genre & book phrasing
      [viRe('\\<bBí\\s+ẩn\\s+ấm\\s+cúng\\>b', 'gu'), 'Trinh thám nhẹ nhàng'],
      [viRe('\\<bbí\\s+ẩn\\s+ấm\\s+cúng\\>b'), 'trinh thám nhẹ nhàng'],
      [viRe('\\<blãng\\s+mạn\\s+giả\\s+tưởng\\>b'), 'lãng mạn kỳ ảo'],
      [viRe('\\<bbí\\s+ẩn\\s+giả\\s+tưởng\\>b'), 'trinh thám kỳ ảo'],
      [viRe('\\<bWorld\\s+Kỳ\\s+ảo\\s*&\\s*Huyền\\s+huyễn\\>b'), 'World Fantasy'],
      [viRe('\\<bvở\\s+opera\\s+không\\s+gian\\>b'), 'sử thi không gian'],
      [viRe('\\<btâm\\s+lý\\s+kinh\\s+dị\\>b'), 'giật gân tâm lý'],
      [viRe('\\<bkinh\\s+dị\\s+tâm\\s+lý\\>b'), 'giật gân tâm lý'],
      [viRe('\\<bkinh\\s+dị\\s+tội\\s+phạm\\>b'), 'hình sự giật gân'],
      [viRe('\\<bcuốn\\s+tiểu\\s+thuyết\\s+kinh\\s+dị\\s+mới\\s+nhất\\>b'), 'cuốn tiểu thuyết giật gân mới nhất'],
      [viRe('\\<btruyện\\s+bí\\s+ẩn\\s+lịch\\s+sử\\>b'), 'tiểu thuyết trinh thám lịch sử'],
      [viRe('\\<bbộ\\s+truyện\\s+viễn\\s+tưởng\\s+cổ\\s+điển\\s+và\\s+văn\\s+học\\>b'), 'bộ tiểu thuyết văn học đương đại'],
      [viRe('\\<bgói\\s+sách\\s+điện\\s+tử\\s+này\\>b'), 'tuyển tập này'],
      [viRe('\\<bcuốn\\s+sách\\s+điện\\s+tử\\s+này\\>b'), 'tác phẩm này'],
      [viRe('\\<bMột\\s+phần\\s+hấp\\s+dẫn\\s+khác\\s+trong\\>b', 'gu'), 'Tập truyện lôi cuốn tiếp theo trong'],
      [viRe('\\<bmột\\s+phần\\s+hấp\\s+dẫn\\s+khác\\s+trong\\>b'), 'tập truyện lôi cuốn tiếp theo trong'],

      // Publishing / bestseller phrasing
      [viRe('\\<btác\\s+giả\\s+(?:cuốn\\s+)?sách\\s+bán\\s+chạy\\s+(?:nhất\\s+)?(?:số\\s+1\\s+)?(?:của\\s+)?(?:tờ\\s+)?(?:Thời\\s+báo\\s+New\\s+York|New\\s+York\\s+Times)\\>b'), 'tác giả ăn khách hàng đầu của New York Times'],
      [viRe('\\<btác\\s+giả\\s+bán\\s+chạy\\s+(?:nhất\\s+)?(?:số\\s+1\\s+)?(?:của\\s+)?(?:tờ\\s+)?(?:Thời\\s+báo\\s+New\\s+York|New\\s+York\\s+Times)\\>b'), 'tác giả ăn khách hàng đầu của New York Times'],
      [viRe('\\<bbán\\s+chạy\\s+số\\s+1\\s+(?:của\\s+)?New\\s+York\\s+Times\\>b'), 'ăn khách hàng đầu của New York Times'],
      [viRe('\\<bThời\\s+báo\\s+New\\s+York\\>b'), 'New York Times'],
      [viRe('\\<bBÁN\\s+HÀNG\\s+NHẤT\\>b'), 'bán chạy nhất'],
      [viRe('\\<bbán\\s+hàng\\s+nhất\\>b'), 'bán chạy nhất'],
      [viRe('\\<bBÁN\\s+HÀNG\\s+QUỐC\\s+GIA\\>b'), 'bán chạy toàn quốc'],

      // Specific awkward Google Translate idioms found in real library blurbs
      [/,\s*HOẶC(?!\p{L})/gu, ', bang Oregon'],
      [/,\s*OR(?=[!\.,\s]|$)/g, ', bang Oregon'],
      [viRe('\\<bKiệt\\s+sức\\s+vì\\s+sự\\s+kiệt\\s+sức\\s+của\\s+công\\s+ty\\>b'), 'Kiệt quệ trước áp lực công sở'],
      [viRe('\\<bsự\\s+kiệt\\s+sức\\s+của\\s+công\\s+ty\\>b'), 'áp lực công sở kiệt quệ'],
      [viRe('\\<blấy\\s+bối\\s+cảnh\\s+là\\>b'), 'lấy bối cảnh tại'],
      [viRe('\\<bghét\\s+lòng\\s+can\\s+đảm\\s+của\\>b'), 'ghét cay ghét đắng'],
      [viRe('\\<bkỳ\\s+nghỉ\\s+mèo\\s+và\\s+chuột\\>b'), 'cuộc đấu trí mèo vờn chuột mùa lễ hội'],
      [viRe('\\<bđang\\s+ấp\\s+ủ\\s+bị\\s+ám\\s+ảnh\\>b'), 'mang trong lòng nỗi ám ảnh khôn nguôi'],
      [viRe('\\<bmột\\s+chương\\s+êm\\s+đềm\\s+hơn\\>b'), 'quãng thời gian bình yên hơn'],
      [viRe('\\<bmột\\s+trường\\s+hợp\\s+nghệ\\s+thuật\\s+mô\\s+phỏng\\s+cái\\s+chết\\>b'), 'một vụ án nơi nghệ thuật tái hiện cái chết'],
      [viRe('\\<bnhà\\s+nuôi\\s+bướm\\s*\\(thợ\\s+săn\\s+bướm\\)'), 'nhà nghiên cứu bướm học'],
      [viRe('\\<bchứng\\s+cường\\s+giáp\\s*\\([^)]*trí\\s+nhớ[^)]*\\)'), 'hội chứng siêu trí nhớ (hyperthymesia — ghi nhớ tuyệt đối từng chi tiết)'],
      [viRe('\\<bchứng\\s+bệnh\\s+xã\\s+hội\\>b'), 'chứng rối loạn nhân cách chống đối xã hội'],
      [viRe('\\<bbộ\\s+xương\\s+gia\\s+đình\\s+ẩn\\s+giấu\\>b'), 'những bí mật gia tộc bị chôn vùi'],
      [viRe('\\<bcông\\s+việc\\s+kinh\\s+doanh\\s+của\\s+nhau\\>b'), 'mọi chuyện riêng tư của nhau'],
      [viRe('\\<bchỉ\\s+số\\s+octan\\s+cao\\>b'), 'nhịp độ dồn dập nghẹt thở'],
      [viRe('\\<bngoài\\s+lưới\\s+điện\\>b'), 'ẩn dật, không dấu vết'],
      [viRe('\\<bsức\\s+mạnh\\s+quang\\s+phổ\\>b'), 'năng lực siêu nhiên của linh hồn'],
      [viRe('\\<bmầm\\s+bệnh\\s+lừa\\s+đảo\\>b'), 'mầm bệnh biến dị nguy hiểm'],
      [viRe('\\<btàn\\s+khốc,\\s*tàn\\s+khốc\\>b'), 'khốc liệt và tàn nhẫn'],
      [viRe('\\<btrọn\\s+vẹn\\s+và\\s+trọn\\s+vẹn\\>b'), 'trọn vẹn và đầy cảm xúc'],
      [viRe('\\<bnhững\\s+người\\s+hâm\\s+mộ\\s+(?:của\\s+)?'), 'độc giả yêu thích '],
      [viRe('\\<bngười\\s+hâm\\s+mộ\\s+của\\s+'), 'độc giả yêu mến '],
      [viRe('\\<bđiều\\s+hướng\\s+(những|các)\\s+(âm\\s+mưu|hành\\s+lang|bí\\s+mật|vụ\\s+án|thế\\s+giới|mối\\s+nguy)\\>b'), 'dấn thân giữa $1 $2'],
      [viRe('\\<bđiều\\s+hướng\\s+những\\s+lễ\\s+hội\\>b'), 'hòa mình vào những lễ hội'],
      [viRe('\\<blối\\s+văn\\s+xuôi\\s+phong\\s+phú\\>b'), 'văn phong giàu chiều sâu'],
      [viRe('\\<bmột\\s+động\\s+thái\\s+sai\\s+lầm\\>b'), 'chỉ một bước sẩy chân'],
      [viRe('\\<bkỹ\\s+năng\\s+chết\\s+người\\>b'), 'kỹ năng tác chiến điêu luyện'],
      [viRe('\\<bngười\\s+đồng\\s+cốt\\>b'), 'nhà ngoại cảm'],
      [/(^|[.!?]\s+)Nó\s+(kể\s+về|ghi\s+lại|khám\s+phá|xoay\s+quanh)(?!\p{L})/gu, '$1Tác phẩm $2'],
      [viRe('\\<btrò\\s+tung\\s+hứng\\s+thú\\s+vị\\>b'), 'màn dẫn dắt khéo léo và lôi cuốn'],
      [viRe('\\<bcuộc\\s+phiêu\\s+lưu\\s+chim\\s+thứ\\s+ba\\>b'), 'tập truyện thứ ba đầy hóm hỉnh'],
      [viRe('\\<bđeo\\s+khẩu\\s+súng\\>b'), 'mang khẩu súng'],
      [viRe('\\<bcuốn\\s+sách\\s+đáng\\s+kinh\\s+ngạc\\s+này\\s+là\\s+cuốn\\s+sách\\s+không\\s+thể\\s+bỏ\\s+qua\\>b'), 'tác phẩm xuất sắc này là lựa chọn không thể bỏ lỡ'],
      [viRe('\\<bkhông\\s+thể\\s+bỏ\\s+qua\\s+đối\\s+với\\>b'), 'không thể bỏ lỡ dành cho'],
      [viRe('\\<btrở\\s+nên\\s+ác\\s+mộng\\>b'), 'biến thành cơn ác mộng'],
      [viRe('\\<bthuộc\\s+thể\\s+loại\\s+khoa\\s+học\\s+vt\\>b'), 'thuộc thể loại Khoa học Viễn tưởng'],
      [viRe('\\<bTrinh\\s+thám\\s*&\\s*Điều\\s+tra\\s*&\\s*Giật\\s+gân\\s*&\\s*Hồi\\s+hộp\\>b'), 'Trinh thám & Giật gân'],
      [viRe('\\<bTrinh\\s+thám\\s*&\\s*Điều\\s+tra\\s*&\\s*Tiểu\\s+thuyết\\s+Lịch\\s+sử\\>b'), 'Trinh thám & Lịch sử'],
      [viRe('\\<bTrinh\\s+thám\\s*&\\s*Điều\\s+tra\\s*&\\s*Kỳ\\s+ảo\\s*&\\s*Huyền\\s+huyễn\\>b'), 'Trinh thám & Kỳ ảo'],
      [viRe('\\<bTrinh\\s+thám\\s*&\\s*Điều\\s+tra\\s*&\\s*Văn\\s+học\\s+Đương\\s+đại\\>b'), 'Trinh thám & Văn học'],
      [viRe('\\<bVăn\\s+học\\s+Đương\\s+đại\\s*&\\s*Trinh\\s+thám\\s*&\\s*Điều\\s+tra\\>b'), 'Trinh thám & Văn học'],
    ];

    // Revert generic "được viết bởi" -> "của" when clearly authoring a book/series
    s = s.replace(viRe('(bộ\\s+(?:truyện|tiểu\\s+thuyết)|cuốn\\s+tiểu\\s+thuyết|tác\\s+phẩm|câu\\s+chuyện\\s+[^.,\\n]{0,45}?)\\s+được\\s+viết\\s+bởi\\s+'), '$1 của ');

    for (const [re, rep] of literaryRules) {
      s = s.replace(re, rep);
    }

    // 6. Clean whitespace & paragraph breaks, capitalize sentence start if leading banner was stripped
    s = s
      .split(/\n{2,}/)
      .map((para) => para.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n\n')
      .replace(/^[\s•·\-—–:,;]+/, '')
      .trim();

    // 7. Trim truncated dangling mid-sentence endings cleanly
    s = trimIncompleteEnding(s);

    // Ensure first character is capitalized if it's a lowercase letter after stripping a prefix
    if (s && /^\p{Ll}/u.test(s)) {
      s = s.charAt(0).toUpperCase() + s.slice(1);
    }

    if (kind === 'series' && s.length < 40) {
      return s;
    }
    return s;
  }

  return {
    VI_PROSE_VERSION: 202612241,
    CURATED_SERIES_DESCRIPTIONS_VI,
    SERIES_OVERVIEW_ALIASES,
    canonicalSeriesLookupKey,
    getCuratedSeriesDescriptionVi,
    formatGoodreadsSubtitleVi,
    preprocessEnglishBookBlurb,
    polishVietnameseBookProse,
    trimIncompleteEnding,
  };
});

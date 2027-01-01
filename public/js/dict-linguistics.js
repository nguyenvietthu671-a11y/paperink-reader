/**
 * PaperInk Dictionary Linguistics Engine (Shared UMD: Browser + Node.js)
 * - Language & script detection (English, Vietnamese, Chinese Hanzi)
 * - Multi-word expression analysis: Idiom (Thành ngữ), Phrasal Verb (Cụm động từ),
 *   Fixed Collocation (Cụm từ cố định), Chinese Chengyu (Thành ngữ Trung Quốc · 成语)
 * - Inflected & separable English phrasal verb matching ("turned it down" -> "turn down")
 * - Curated collocations, synonyms & antonyms + Datamuse collocation builder
 */
(function (root, factory) {
  const exportsObj = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = exportsObj;
  }
  if (root) {
    root.PaperInkDictLinguistics = exportsObj;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const HANZI_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/;
  const VI_DIACRITIC_RE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
  const VI_COMMON_ASCII_WORDS = new Set([
    'khong', 'nhung', 'nguoi', 'trong', 'cua', 'voi', 'cho', 'nhu', 'nay', 'khi',
    'quyet', 'dinh', 'hanh', 'phuc', 'yeu', 'thuong', 'hoc', 'tap', 'sach', 'truyen',
  ]);

  const IRREGULAR_VERBS = {
    arose: 'arise', arisen: 'arise',
    awoke: 'awake', awoken: 'awake',
    was: 'be', were: 'be', been: 'be', am: 'be', is: 'be', are: 'be', being: 'be',
    bore: 'bear', borne: 'bear', born: 'bear',
    beat: 'beat', beaten: 'beat',
    became: 'become',
    began: 'begin', begun: 'begin',
    bent: 'bend',
    bet: 'bet',
    bit: 'bite', bitten: 'bite',
    bled: 'bleed',
    blew: 'blow', blown: 'blow',
    broke: 'break', broken: 'break',
    brought: 'bring',
    built: 'build',
    burnt: 'burn', burned: 'burn',
    burst: 'burst',
    bought: 'buy',
    caught: 'catch',
    chose: 'choose', chosen: 'choose',
    clung: 'cling',
    came: 'come',
    cost: 'cost',
    crept: 'creep',
    cut: 'cut',
    dealt: 'deal',
    dug: 'dig',
    did: 'do', done: 'do', does: 'do',
    drew: 'draw', drawn: 'draw',
    dreamt: 'dream',
    drank: 'drink', drunk: 'drink',
    drove: 'drive', driven: 'drive',
    ate: 'eat', eaten: 'eat',
    fell: 'fall', fallen: 'fall',
    fed: 'feed',
    felt: 'feel',
    fought: 'fight',
    found: 'find',
    fled: 'flee',
    flew: 'fly', flown: 'fly',
    forbade: 'forbid', forbidden: 'forbid',
    forgot: 'forget', forgotten: 'forget',
    forgave: 'forgive', forgiven: 'forgive',
    froze: 'freeze', frozen: 'freeze',
    got: 'get', gotten: 'get',
    gave: 'give', given: 'give',
    went: 'go', gone: 'go', goes: 'go',
    grew: 'grow', grown: 'grow',
    hung: 'hang', hanged: 'hang',
    had: 'have', has: 'have',
    heard: 'hear',
    hid: 'hide', hidden: 'hide',
    hit: 'hit',
    held: 'hold',
    hurt: 'hurt',
    kept: 'keep',
    knelt: 'kneel',
    knew: 'know', known: 'know',
    laid: 'lay',
    led: 'lead',
    leapt: 'leap',
    learnt: 'learn',
    left: 'leave',
    lent: 'lend',
    let: 'let',
    lay: 'lie', lain: 'lie', lying: 'lie',
    lit: 'light',
    lost: 'lose',
    made: 'make',
    meant: 'mean',
    met: 'meet',
    paid: 'pay',
    put: 'put',
    quit: 'quit',
    read: 'read',
    rode: 'ride', ridden: 'ride',
    rang: 'ring', rung: 'ring',
    rose: 'rise', risen: 'rise',
    ran: 'run',
    said: 'say',
    saw: 'see', seen: 'see',
    sought: 'seek',
    sold: 'sell',
    sent: 'send',
    set: 'set',
    shook: 'shake', shaken: 'shake',
    shone: 'shine',
    shot: 'shoot',
    showed: 'show', shown: 'show',
    shrank: 'shrink', shrunk: 'shrink',
    shut: 'shut',
    sang: 'sing', sung: 'sing',
    sank: 'sink', sunk: 'sink',
    sat: 'sit',
    slept: 'sleep',
    slid: 'slide',
    slipped: 'slip',
    spoke: 'speak', spoken: 'speak',
    spent: 'spend',
    spilled: 'spill', spilt: 'spill',
    spun: 'spin',
    split: 'split',
    spread: 'spread',
    sprang: 'spring', sprung: 'spring',
    stood: 'stand',
    stole: 'steal', stolen: 'steal',
    stuck: 'stick',
    stung: 'sting',
    stank: 'stink', stunk: 'stink',
    struck: 'strike', stricken: 'strike',
    swore: 'swear', sworn: 'swear',
    swept: 'sweep',
    swam: 'swim', swum: 'swim',
    swung: 'swing',
    took: 'take', taken: 'take',
    taught: 'teach',
    tore: 'tear', torn: 'tear',
    told: 'tell',
    thought: 'think',
    threw: 'throw', thrown: 'throw',
    understood: 'understand',
    woke: 'wake', woken: 'wake',
    wore: 'wear', worn: 'wear',
    wept: 'weep',
    won: 'win',
    wound: 'wind',
    withdrew: 'withdraw', withdrawn: 'withdraw',
    wrote: 'write', written: 'write',
  };

  const PHRASAL_PARTICLES = new Set([
    'up', 'down', 'out', 'in', 'into', 'off', 'on', 'onto', 'away', 'back',
    'over', 'through', 'across', 'along', 'around', 'round', 'about', 'by',
    'after', 'for', 'forward', 'apart', 'aside', 'ahead', 'together', 'with',
    'to', 'of', 'from', 'against', 'upon', 'behind', 'under', 'without',
  ]);

  const CORE_PARTICLES_STRICT = new Set([
    'up', 'down', 'out', 'off', 'away', 'back', 'over', 'through', 'across',
    'along', 'around', 'apart', 'aside', 'ahead', 'forward', 'into', 'onto',
    'in', 'on', 'by', 'after',
  ]);

  const OBJECT_PRONOUNS = new Set([
    'me', 'you', 'him', 'her', 'it', 'us', 'them', 'this', 'that', 'these', 'those',
    'someone', 'somebody', 'something', 'everything', 'anything', 'nothing',
    'myself', 'yourself', 'himself', 'herself', 'itself', 'ourselves', 'themselves',
    'one', 'all', 'both',
  ]);

  const POSSESSIVE_SLOTS = new Set([
    'my', 'your', 'his', 'her', 'its', 'our', 'their', "one's", "someone's",
  ]);

  const COMMON_PHRASAL_BASE_VERBS = new Set([
    'act', 'add', 'ask', 'back', 'bail', 'bear', 'beat', 'blow', 'boil', 'break',
    'bring', 'brush', 'build', 'burn', 'burst', 'buy', 'call', 'calm', 'care', 'carry',
    'catch', 'check', 'cheer', 'chip', 'clean', 'clear', 'close', 'come', 'cool',
    'count', 'crack', 'cross', 'cut', 'deal', 'die', 'dig', 'do', 'drag', 'draw',
    'dress', 'drift', 'drink', 'drive', 'drop', 'dry', 'eat', 'end', 'face', 'fade',
    'fall', 'feel', 'fight', 'figure', 'fill', 'find', 'finish', 'fit', 'fix', 'flip',
    'follow', 'freak', 'freeze', 'get', 'give', 'go', 'grow', 'hand', 'hang', 'head',
    'hear', 'heat', 'help', 'hide', 'hit', 'hold', 'hook', 'hurry', 'iron', 'join',
    'jump', 'keep', 'kick', 'kill', 'knock', 'know', 'lash', 'laugh', 'lay', 'lead',
    'leak', 'lean', 'leave', 'let', 'lie', 'lift', 'light', 'line', 'live', 'lock',
    'log', 'look', 'loosen', 'make', 'map', 'mark', 'mess', 'mix', 'move', 'narrow',
    'nod', 'open', 'opt', 'own', 'pack', 'pan', 'pass', 'pay', 'phase', 'pick', 'pile',
    'pin', 'play', 'plug', 'point', 'pop', 'pour', 'pull', 'push', 'put', 'reach',
    'read', 'rely', 'ring', 'rip', 'roll', 'root', 'rule', 'run', 'rush', 'save',
    'scale', 'scare', 'screw', 'seal', 'see', 'sell', 'send', 'set', 'settle', 'shake',
    'shoot', 'shop', 'show', 'shut', 'sign', 'sink', 'sit', 'size', 'skip', 'sleep',
    'slip', 'slow', 'smash', 'snap', 'sneak', 'sober', 'sort', 'speak', 'speed', 'spell',
    'spend', 'spill', 'spin', 'split', 'spread', 'spring', 'stand', 'start', 'stay',
    'steal', 'step', 'stick', 'stir', 'stop', 'storm', 'strike', 'stumble', 'sum',
    'sweep', 'switch', 'take', 'talk', 'tear', 'tell', 'think', 'throw', 'tick', 'tidy',
    'tie', 'tip', 'tone', 'top', 'touch', 'track', 'trade', 'trip', 'try', 'tuck',
    'tune', 'turn', 'use', 'wait', 'wake', 'walk', 'wander', 'warm', 'warn', 'wash',
    'watch', 'water', 'wear', 'weigh', 'wind', 'wipe', 'work', 'wrap', 'write', 'zero',
    'zoom',
  ]);

  const STOPWORDS = new Set([
    'the', 'a', 'an', 'of', 'to', 'in', 'on', 'at', 'by', 'for', 'with', 'from',
    'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'and', 'or', 'but',
    'not', 'no', 'if', 'so', 'it', 'its', 'he', 'she', 'they', 'we', 'you', 'i',
    'his', 'her', 'their', 'our', 'my', 'your', 'this', 'that', 'these', 'those',
    'has', 'have', 'had', 'do', 'does', 'did', 'will', 'would', 'shall', 'should',
    'can', 'could', 'may', 'might', 'must', 'than', 'then', 'there', 'here', 'who',
    'which', 'what', 'when', 'where', 'why', 'how', 'all', 'any', 'some', 'such',
    'very', 'just', 'only', 'also', 'more', 'most', 'much', 'many', 'own', 'same',
  ]);

  // ==================== CURATED ENGLISH PHRASAL VERBS (100+) ====================
  // Format: key (normalized base form) -> [viMeaning, literalNote, example, synonyms[], antonyms[], collocations[]]
  const PHRASAL_VERBS = {
    'account for': ['Giải thích nguyên nhân; chiếm tỷ lệ', 'account (tài khoản/báo cáo) + for → lý giải hoặc chiếm phần trong tổng số', 'How do you account for the missing files?', ['explain', 'justify', 'constitute'], [], ['account for the difference', 'account for most of']],
    'act up': ['Trở chứng, hỏng hóc; cư xử hư (trẻ em)', 'act (hành động) + up → vận hành trục trặc hoặc quấy phá', 'My knee started acting up after the run.', ['malfunction', 'misbehave'], ['behave', 'work properly'], ['car acting up', 'kids acting up']],
    'add up': ['Có lý, khớp nhau; cộng dồn lại', 'add (cộng) + up → các chi tiết khớp logic với nhau', 'His alibi just doesn’t add up.', ['make sense', 'total', 'tally'], ['contradict'], ['doesn’t add up', 'costs add up']],
    'ask out': ['Mời đi hẹn hò', 'ask (hỏi/mời) + out → rủ ai đó đi chơi riêng', 'He finally asked her out to dinner.', ['invite on a date'], ['turn down'], ['ask someone out']],
    'back down': ['Nhượng bộ, rút lui khỏi lập trường', 'back (lùi) + down → chịu thua, không còn khăng khăng', 'She refused to back down despite the threats.', ['yield', 'retreat', 'relent'], ['stand firm', 'insist'], ['refuse to back down']],
    'back up': ['Ủng hộ, xác nhận; sao lưu dữ liệu; lùi xe', 'back (phía sau) + up → đứng sau hỗ trợ hoặc lưu dự phòng', 'Can you back up your claim with evidence?', ['support', 'corroborate', 'save'], ['contradict', 'abandon'], ['back up a claim', 'back up files']],
    'blow up': ['Nổ tung; nổi giận đùng đùng; phóng to', 'blow (thổi) + up → phát nổ hoặc bùng nổ cơn giận', 'He blew up when he heard the truth.', ['explode', 'erupt', 'lose temper'], ['calm down'], ['blow up in anger', 'blow up a photo']],
    'break down': ['Hỏng hóc (máy móc); suy sụp tinh thần; phân tích nhỏ', 'break (vỡ) + down → ngừng chạy hoặc bật khóc suy sụp', 'The witness broke down during questioning.', ['collapse', 'malfunction', 'analyze'], ['recover', 'hold together'], ['break down in tears', 'break down the data']],
    'break in': ['Đột nhập; ngắt lời; đi giày cho mềm', 'break (phá) + in → xông vào trái phép', 'Someone broke in through the kitchen window.', ['burglarize', 'intrude', 'interrupt'], [], ['break in through', 'break in new shoes']],
    'break into': ['Đột nhập vào; bất ngờ bật (cười/khóc/chạy)', 'break + into → đột nhập hoặc chuyển trạng thái đột ngột', 'She broke into a cold sweat.', ['burglarize', 'burst into'], [], ['break into a house', 'break into tears', 'break into a smile']],
    'break off': ['Chấm dứt đột ngột (quan hệ/đàm phán); bẻ gãy', 'break + off → cắt đứt nửa chừng', 'They broke off their engagement last fall.', ['end', 'sever', 'halt'], ['continue', 'resume'], ['break off negotiations', 'break off an engagement']],
    'break out': ['Bùng phát (dịch bệnh/chiến tranh); vượt ngục', 'break + out → thoát ra ngoài hoặc nổ ra dữ dội', 'A fire broke out in the old warehouse.', ['erupt', 'escape', 'flare up'], ['subside'], ['break out of prison', 'war broke out']],
    'break through': ['Đột phá, phá vỡ rào cản', 'break + through → vượt qua chướng ngại lớn', 'Detectives finally broke through the wall of silence.', ['penetrate', 'overcome', 'succeed'], ['stall'], ['break through barriers']],
    'break up': ['Chia tay; giải tán đám đông; mất sóng', 'break + up → tách rời thành từng mảnh hoặc tan vỡ', 'The phone signal kept breaking up.', ['split up', 'separate', 'disperse'], ['get together', 'reconcile'], ['break up with someone', 'break up a fight']],
    'bring about': ['Gây ra, mang lại (sự thay đổi)', 'bring (mang) + about → dẫn đến kết quả mới', 'The scandal brought about major reforms.', ['cause', 'trigger', 'produce'], ['prevent'], ['bring about change']],
    'bring up': ['Đề cập đến (chủ đề); nuôi dưỡng (con cái)', 'bring + up → đưa chuyện lên bàn nói hoặc nuôi lớn', 'Don’t bring up the past at dinner.', ['mention', 'raise', 'rear'], ['drop', 'suppress'], ['bring up a topic', 'bring up children']],
    'brush off': ['Phớt lờ, gạt phắt đi', 'brush (phủi) + off → coi nhẹ lời chỉ trích hay cảnh báo', 'He brushed off her warning with a laugh.', ['dismiss', 'ignore', 'shrug off'], ['heed', 'take seriously'], ['brush off criticism']],
    'brush up': ['Ôn lại, trau dồi lại (kỹ năng/ngoại ngữ)', 'brush + up → làm mới kiến thức cũ', 'I need to brush up on my Chinese.', ['review', 'refresh', 'polish'], ['forget'], ['brush up on a language']],
    'burn out': ['Kiệt sức hoàn toàn vì làm việc quá tải', 'burn (cháy) + out → cạn kiệt năng lượng thể chất lẫn tinh thần', 'Many doctors burn out after years of night shifts.', ['exhaust', 'wear out'], ['recharge', 'recover'], ['burn out from work']],
    'call off': ['Hủy bỏ (kế hoạch/sự kiện)', 'call + off → ra lệnh dừng, hủy không làm nữa', 'They called off the search at dusk.', ['cancel', 'abort', 'scrap'], ['proceed', 'go ahead'], ['call off a search', 'call off a wedding']],
    'calm down': ['Bình tĩnh lại, trấn tĩnh', 'calm + down → hạ nhiệt cảm xúc căng thẳng', 'Take a deep breath and calm down.', ['relax', 'settle down', 'compose oneself'], ['panic', 'blow up'], ['calm down immediately']],
    'care for': ['Chăm sóc; thích (thường dùng trong câu hỏi/phủ định)', 'care + for → trông nom hoặc ưa chuộng', 'Would you care for some tea?', ['look after', 'tend', 'like'], ['neglect', 'dislike'], ['care for the elderly', 'would you care for']],
    'carry on': ['Tiếp tục làm gì; làm ầm ĩ', 'carry (mang) + on → duy trì không ngừng nghỉ', 'Carry on as if nothing happened.', ['continue', 'persist', 'proceed'], ['stop', 'give up'], ['carry on working', 'carry on a conversation']],
    'carry out': ['Tiến hành, thực hiện (kế hoạch/nghiên cứu/mệnh lệnh)', 'carry + out → triển khai thực tế đến nơi đến chốn', 'Police carried out a thorough search.', ['execute', 'conduct', 'implement'], ['abandon', 'neglect'], ['carry out an investigation', 'carry out a plan']],
    'catch on': ['Hiểu ra; trở nên phổ biến thịnh hành', 'catch (bắt) + on → nắm bắt ý hoặc lan rộng nhanh', 'It took him a moment to catch on.', ['understand', 'grasp', 'become popular'], ['miss the point'], ['catch on quickly']],
    'catch up': ['Đuổi kịp, bắt kịp; trò chuyện cập nhật tin tức', 'catch + up → theo kịp tiến độ hoặc hàn huyên sau thời gian xa cách', 'Let’s grab coffee and catch up.', ['keep pace', 'reconnect', 'update'], ['fall behind'], ['catch up with friends', 'catch up on sleep']],
    'check in': ['Làm thủ tục nhận phòng / lên máy bay; hỏi thăm báo tin', 'check + in → đăng ký có mặt hoặc liên lạc xác nhận an toàn', 'She checked in at the hotel around noon.', ['register', 'report'], ['check out'], ['check in at a hotel', 'check in on someone']],
    'check out': ['Trả phòng; xem thử, kiểm tra; thanh toán', 'check + out → rời khách sạn hoặc kiểm chứng thông tin', 'Detectives decided to check out the witness’s story.', ['inspect', 'verify', 'leave'], ['check in'], ['check out a lead', 'check out of a hotel']],
    'cheer up': ['Vui lên, làm ai đó phấn chấn trở lại', 'cheer + up → xua tan nỗi buồn', 'She brought flowers to cheer him up.', ['brighten', 'encourage', 'uplift'], ['depress', 'sadden'], ['cheer someone up']],
    'clear up': ['Làm sáng tỏ (bí ẩn/hiểu lầm); dọn dẹp; trời quang mây tạnh', 'clear + up → gạt bỏ sự mơ hồ hay bừa bộn', 'This clue should clear up the mystery.', ['clarify', 'resolve', 'tidy'], ['confuse', 'complicate'], ['clear up a misunderstanding']],
    'come across': ['Tình cờ gặp / bắt gặp; tạo ấn tượng như thế nào', 'come + across → vô tình tìm thấy hoặc hiện lên trong mắt người khác', 'I came across an old letter in the attic.', ['stumble upon', 'encounter', 'seem'], [], ['come across a clue', 'come across as friendly']],
    'come along': ['Đi cùng; tiến triển, phát triển', 'come + along → đồng hành hoặc có tiến độ tốt', 'How is your new novel coming along?', ['progress', 'accompany', 'develop'], ['stall'], ['come along nicely']],
    'come apart': ['Rời ra từng mảnh, tan vỡ', 'come + apart → bung rã cấu trúc', 'The old ledger came apart in her hands.', ['fall apart', 'disintegrate'], ['hold together'], ['come apart at the seams']],
    'come around': ['Tỉnh lại; đổi ý đồng thuận; ghé chơi', 'come + around → hồi tỉnh hoặc dần đổi quan điểm', 'Give him time—he’ll come around.', ['regain consciousness', 'relent', 'visit'], ['pass out', 'resist'], ['come around to the idea']],
    'come back': ['Quay trở lại; ùa về (ký ức)', 'come + back → trở về nơi cũ hoặc hiện lại trong trí nhớ', 'Memories of that night suddenly came back.', ['return', 'resurface'], ['leave', 'depart'], ['come back to life']],
    'come down with': ['Bắt đầu mắc bệnh (cảm, cúm...)', 'come down + with → ngã bệnh nhẹ', 'I think I’m coming down with a cold.', ['catch', 'contract', 'fall ill'], ['recover from'], ['come down with the flu']],
    'come out': ['Được xuất bản/phát hành; lộ ra sự thật; công khai', 'come + out → bước ra ánh sáng', 'The truth always comes out eventually.', ['emerge', 'be published', 'be revealed'], ['stay hidden'], ['the truth comes out', 'book comes out']],
    'come over': ['Ghé sang nhà chơi; bất chợt xâm chiếm (cảm xúc)', 'come + over → tới thăm hoặc cảm giác ập đến', 'A strange calm came over her.', ['drop by', 'visit', 'overwhelm'], [], ['come over for dinner']],
    'come up': ['Được nhắc đến; bất ngờ xảy ra (việc đột xuất)', 'come + up → xuất hiện bất ngờ trong cuộc trò chuyện hoặc lịch trình', 'Something urgent came up at the precinct.', ['arise', 'occur', 'surface'], [], ['something came up']],
    'come up with': ['Nghĩ ra, nảy ra (ý tưởng, kế hoạch, lời giải)', 'come up + with → sáng tạo hoặc tìm được đáp án', 'She came up with a brilliant theory.', ['devise', 'invent', 'propose'], [], ['come up with an idea', 'come up with a plan']],
    'count on': ['Tin cậy, trông cậy, dựa vào', 'count (đếm) + on → đặt trọn niềm tin vào ai/điều gì', 'You can always count on me.', ['rely on', 'depend on', 'trust'], ['distrust', 'doubt'], ['count on someone']],
    'cut back': ['Cắt giảm (chi tiêu, tiêu thụ)', 'cut + back → giảm bớt lượng dùng', 'We need to cut back on coffee.', ['reduce', 'trim', 'curtail'], ['increase', 'expand'], ['cut back on spending']],
    'cut down': ['Giảm bớt; đốn hạ', 'cut + down → hạ mức tiêu thụ hoặc chặt cây', 'Try to cut down on sugar.', ['reduce', 'lessen', 'fell'], ['increase'], ['cut down on']],
    'cut off': ['Cắt đứt (liên lạc, điện nước); ngắt lời; chặn đầu xe', 'cut + off → ngắt kết nối đột ngột', 'The storm cut off power to the island.', ['disconnect', 'sever', 'interrupt'], ['connect', 'restore'], ['cut off communication', 'cut off power']],
    'deal with': ['Giải quyết, xử lý; đối phó với; đề cập về', 'deal + with → trực tiếp xử lý vấn đề hoặc con người', 'She knows how to deal with tough suspects.', ['handle', 'tackle', 'cope with'], ['ignore', 'avoid'], ['deal with a problem', 'deal with stress']],
    'do without': ['Xoay xở mà không cần có thứ gì', 'do + without → sống/làm việc thiếu thứ gì đó', 'I can’t do without my morning tea.', ['manage without', 'forgo'], ['need', 'depend on'], ['do without sleep']],
    'drop by': ['Ghé thăm chốc lát không hẹn trước', 'drop + by → tạt qua thăm', 'Feel free to drop by anytime.', ['stop by', 'visit', 'swing by'], [], ['drop by for coffee']],
    'drop off': ['Thả ai đó xuống xe / giao đồ; thiếp đi ngủ; giảm sút', 'drop + off → đưa tới nơi hoặc chìm vào giấc ngủ', 'He dropped off the package at reception.', ['deliver', 'doze off', 'decline'], ['pick up', 'wake up'], ['drop off to sleep', 'drop someone off']],
    'drop out': ['Bỏ học giữa chừng; rút lui khỏi cuộc thi', 'drop + out → rời bỏ trước khi hoàn thành', 'He dropped out of law school to write.', ['withdraw', 'quit'], ['enroll', 'graduate'], ['drop out of college']],
    'end up': ['Cuối cùng lại trở thành / rơi vào tình cảnh nào đó', 'end + up → kết cục ngoài dự tính ban đầu', 'We ended up staying until midnight.', ['wind up', 'finish', 'turn out'], ['start out'], ['end up alone', 'end up winning']],
    'fall apart': ['Tan vỡ, sụp đổ; rã rời từng mảnh', 'fall + apart → hỏng cấu trúc hoặc suy sụp tinh thần', 'Their alibi fell apart under pressure.', ['collapse', 'crumble', 'disintegrate'], ['hold together'], ['fall apart completely']],
    'fall behind': ['Tụt lại phía sau, chậm tiến độ', 'fall + behind → không theo kịp nhịp chung', 'Don’t fall behind on your reading.', ['lag', 'trail'], ['catch up', 'get ahead'], ['fall behind schedule']],
    'fall for': ['Phải lòng, say mê ai đó; mắc lừa, tin sái cổ', 'fall + for → rơi vào lưới tình hoặc sập bẫy', 'Don’t fall for his charming smile.', ['be deceived by', 'fall in love with'], ['see through'], ['fall for a trick', 'fall for someone']],
    'fall out': ['Cãi vã rồi nghỉ chơi; rụng (tóc/răng)', 'fall + out → rạn nứt tình bạn vì bất hòa', 'The two sisters fell out over the inheritance.', ['quarrel', 'feud', 'argue'], ['make up', 'reconcile'], ['fall out with someone']],
    'fall through': ['Đổ bể, bất thành (kế hoạch/thỏa thuận)', 'fall + through → lọt khe, thất bại vào phút chót', 'The real estate deal fell through.', ['fail', 'collapse', 'miscarry'], ['succeed', 'go through'], ['deal fell through', 'plans fell through']],
    'figure out': ['Tìm ra lời giải, hiểu ra bản chất vấn đề', 'figure (tính toán) + out → suy luận cho ra đáp án', 'Eve finally figured out who sent the note.', ['solve', 'work out', 'understand'], ['miss', 'overlook'], ['figure out a mystery', 'figure out how to']],
    'fill in': ['Điền thông tin; cập nhật tình hình cho ai; làm thay', 'fill + in → lấp chỗ trống thông tin hoặc công việc', 'Let me fill you in on what happened.', ['brief', 'inform', 'substitute'], [], ['fill someone in', 'fill in a form']],
    'fill out': ['Điền đầy đủ vào biểu mẫu', 'fill + out → hoàn tất đơn/phiếu', 'Please fill out this registration form.', ['complete'], [], ['fill out a form']],
    'find out': ['Phát hiện ra, tìm hiểu ra sự thật', 'find + out → khám phá điều trước đó bị giấu', 'We need to find out where he was last night.', ['discover', 'uncover', 'learn'], ['conceal', 'hide'], ['find out the truth']],
    'get along': ['Hòa thuận, ăn ý với nhau; xoay xở', 'get + along → chung sống hoặc hợp tác êm thấm', 'Surprisingly, the two detectives got along well.', ['get on', 'harmonize', 'coexist'], ['clash', 'fall out'], ['get along with someone']],
    'get away': ['Trốn thoát; đi nghỉ xả hơi', 'get + away → thoát khỏi nơi nào đó', 'The thief got away before police arrived.', ['escape', 'flee', 'vacation'], ['get caught'], ['get away from it all']],
    'get away with': ['Thoát tội, làm điều sai mà không bị trừng phạt', 'get away + with → trót lọt không chịu hậu quả', 'He thought he could get away with murder.', ['escape punishment', 'go unpunished'], ['pay for', 'get caught'], ['get away with murder']],
    'get back': ['Quay về; lấy lại được; trả đũa', 'get + back → trở về hoặc thu hồi', 'I’ll get back to you tomorrow.', ['return', 'recover', 'respond'], ['leave'], ['get back to someone']],
    'get by': ['Sống tạm đủ, xoay xở qua ngày', 'get + by → vừa đủ xoay xở với nguồn lực ít ỏi', 'She barely got by on her small salary.', ['manage', 'cope', 'scrape by'], ['thrive'], ['get by on little money']],
    'get into': ['Hứng thú, say mê; vướng vào (rắc rối); lên xe', 'get + into → bước sâu vào một hoạt động hay rắc rối', 'How did you get into mystery novels?', ['become interested in', 'enter', 'become involved in'], ['get out of'], ['get into trouble']],
    'get over': ['Vượt qua (nỗi buồn, cú sốc, bệnh tật)', 'get + over → bước qua được rào cản cảm xúc', 'He never truly got over losing his brother.', ['recover from', 'overcome', 'move past'], ['dwell on'], ['get over a loss', 'get over a cold']],
    'get rid of': ['Loại bỏ, vứt bỏ, thoát khỏi thứ phiền toái', 'get rid + of → thanh lý hoặc cắt đuôi', 'He tried to get rid of the evidence.', ['dispose of', 'eliminate', 'discard'], ['keep', 'retain'], ['get rid of evidence']],
    'get through': ['Vượt qua giai đoạn khó; liên lạc được (điện thoại); làm xong', 'get + through → đi xuyên qua thử thách hoặc nối máy thành công', 'I tried calling, but I couldn’t get through.', ['survive', 'connect', 'complete'], ['fail'], ['get through a crisis']],
    'give away': ['Tặng miễn phí; vô tình làm lộ bí mật', 'give + away → trao đi hoặc để hở manh mối', 'His nervous glance gave everything away.', ['donate', 'reveal', 'betray'], ['keep', 'conceal'], ['give away a secret']],
    'give in': ['Đầu hàng, nhượng bộ, chịu thua', 'give + in → thôi chống cự trước áp lực', 'Never give in to fear.', ['surrender', 'yield', 'capitulate'], ['resist', 'hold out'], ['give in to pressure']],
    'give up': ['Từ bỏ, bỏ cuộc; cai (thói quen xấu)', 'give + up → buông tay không tiếp tục nữa', 'She refused to give up on the cold case.', ['quit', 'abandon', 'surrender'], ['persevere', 'keep going'], ['give up hope', 'give up smoking']],
    'go ahead': ['Cứ tiến hành đi, cứ tự nhiên', 'go + ahead → bắt đầu thực hiện', 'Go ahead and ask your question.', ['proceed', 'continue'], ['hold back', 'pause'], ['go ahead with a plan']],
    'go off': ['Reo lên (chuông báo thức); phát nổ; ôi thiu (đồ ăn); mất điện', 'go + off → kích hoạt bất ngờ hoặc hỏng', 'The alarm went off at 3 a.m.', ['ring', 'explode', 'spoil'], ['turn off'], ['alarm went off', 'bomb went off']],
    'go on': ['Tiếp tục; diễn ra, xảy ra', 'go + on → duy trì hoặc đang xảy ra chuyện gì', 'What is going on in that house?', ['continue', 'happen', 'proceed'], ['stop'], ['what is going on', 'go on talking']],
    'go over': ['Xem xét kỹ lại, rà soát lại', 'go + over → kiểm tra từng chi tiết lần nữa', 'Let’s go over the timeline one more time.', ['review', 'examine', 'inspect'], ['skim', 'overlook'], ['go over the details']],
    'go through': ['Trải qua (khó khăn); lục soát, kiểm tra kỹ; được thông qua', 'go + through → đi xuyên qua biến cố hoặc rà từng trang', 'Police went through every box in the basement.', ['experience', 'endure', 'search'], ['avoid'], ['go through a hard time', 'go through files']],
    'grow up': ['Lớn lên, trưởng thành', 'grow + up → phát triển từ nhỏ đến lớn', 'She grew up in a quiet coastal town.', ['mature', 'come of age'], [], ['grow up fast']],
    'hand in': ['Nộp (bài tập, đơn từ, báo cáo)', 'hand + in → trao tận tay cho cấp trên/giáo viên', 'He handed in his resignation letter.', ['submit', 'turn in'], ['withdraw'], ['hand in a report']],
    'hand out': ['Phát (tài liệu, đồ ăn) cho nhiều người', 'hand + out → phân phát tận tay', 'Volunteers handed out flyers downtown.', ['distribute', 'dispense'], ['collect'], ['hand out leaflets']],
    'hang on': ['Chờ một chút; bám chặt; kiên trì giữ vững', 'hang + on → đợi giây lát hoặc nắm chắc', 'Hang on—I just spotted a clue!', ['wait', 'hold on', 'cling'], ['let go'], ['hang on a second']],
    'hang out': ['Đi chơi, tụ tập thư giãn cùng bạn bè', 'hang + out → dành thời gian thoải mái bên nhau', 'They used to hang out at the old bookshop.', ['spend time', 'socialize', 'chill'], [], ['hang out with friends']],
    'hang up': ['Cúp máy điện thoại; treo đồ lên', 'hang + up → kết thúc cuộc gọi', 'She hung up before he could reply.', ['disconnect', 'end the call'], ['pick up', 'answer'], ['hang up the phone']],
    'hold back': ['Kìm nén (cảm xúc); cản trở; giấu giếm không nói hết', 'hold + back → giữ lại không bộc lộ hoặc ngăn bước', 'I know you’re holding something back.', ['restrain', 'withhold', 'suppress'], ['release', 'reveal'], ['hold back tears', 'hold back the truth']],
    'hold on': ['Đợi một lát; giữ chặt; kiên cường trụ vững', 'hold + on → chờ chút hoặc bám trụ', 'Hold on to your hat.', ['wait', 'grip', 'persevere'], ['let go'], ['hold on tight', 'hold on a minute']],
    'hold up': ['Làm chậm trễ; cướp có vũ trang; đứng vững trước thử thách', 'hold + up → gây trì hoãn hoặc chứng minh độ bền', 'Will his story hold up in court?', ['delay', 'rob', 'withstand'], ['speed up', 'collapse'], ['hold up in court', 'hold up traffic']],
    'keep on': ['Tiếp tục làm gì không ngừng', 'keep + on → bền bỉ duy trì', 'Keep on reading to find the twist.', ['continue', 'persist'], ['stop', 'quit'], ['keep on trying']],
    'keep up': ['Theo kịp, bắt kịp; duy trì phong độ', 'keep + up → giữ vững tốc độ hoặc nhịp độ', 'Walk slower, I can’t keep up with you.', ['keep pace', 'maintain', 'sustain'], ['fall behind'], ['keep up the good work', 'keep up with']],
    'lay off': ['Sa thải (do cắt giảm nhân sự); thôi làm phiền ai', 'lay + off → cho nghỉ việc hoặc ngừng quấy rầy', 'The factory laid off two hundred workers.', ['dismiss', 'let go', 'back off'], ['hire'], ['lay off staff']],
    'leave out': ['Bỏ sót, gạt ra ngoài không đưa vào', 'leave + out → loại trừ một chi tiết hay người nào', 'He deliberately left out an important detail.', ['omit', 'exclude', 'skip'], ['include'], ['leave out details']],
    'let down': ['Làm ai đó thất vọng', 'let + down → không đáp ứng kỳ vọng', 'She promised not to let her partner down.', ['disappoint', 'fail'], ['impress', 'support'], ['let someone down']],
    'look after': ['Chăm sóc, trông nom', 'look + after → để mắt chăm lo cho ai/cái gì', 'Her aunt looked after her for years.', ['take care of', 'care for', 'tend'], ['neglect'], ['look after children']],
    'look back': ['Nhìn lại quá khứ, hồi tưởng', 'look + back → ngoái nhìn quãng thời gian đã qua', 'Looking back, the warning signs were everywhere.', ['reflect', 'reminisce'], ['look ahead'], ['look back on the past']],
    'look down on': ['Coi thường, khinh miệt ai đó', 'look down + on → nhìn từ trên xuống đầy khinh thị', 'Never look down on people who work hard.', ['despise', 'scorn', 'belittle'], ['look up to', 'respect'], ['look down on others']],
    'look for': ['Tìm kiếm', 'look + for → dõi mắt đi tìm', 'Detectives are looking for the murder weapon.', ['search for', 'seek'], ['find'], ['look for clues']],
    'look forward to': ['Háo hức mong chờ điều gì đó', 'look forward + to → hướng tới tương lai đầy mong đợi', 'I look forward to reading the next chapter.', ['anticipate', 'await eagerly'], ['dread'], ['look forward to seeing']],
    'look into': ['Điều tra, xem xét kỹ lưỡng', 'look + into → nhìn sâu vào bên trong vụ việc', 'The inspector promised to look into the matter.', ['investigate', 'examine', 'probe'], ['ignore', 'overlook'], ['look into a case']],
    'look out': ['Cẩn thận, coi chừng nguy hiểm', 'look + out → quan sát đề phòng xung quanh', 'Look out! There’s a car coming!', ['watch out', 'beware'], [], ['look out for danger']],
    'look up': ['Tra cứu (từ điển/thông tin); khởi sắc hơn; ghé thăm', 'look + up → tìm thông tin hoặc tình hình sáng sủa hơn', 'Swipe any phrase to look it up instantly.', ['search', 'research', 'improve'], ['deteriorate'], ['look up a word', 'things are looking up']],
    'look up to': ['Ngưỡng mộ, kính trọng ai đó', 'look up + to → ngước nhìn đầy tôn kính', 'She always looked up to her grandfather.', ['admire', 'respect', 'revere'], ['look down on'], ['look up to a mentor']],
    'make out': ['Nhìn rõ / nghe rõ / hiểu ra; xoay xở; hôn nhau', 'make + out → nhận diện được trong điều kiện mờ nhạt', 'I could barely make out the name on the envelope.', ['discern', 'decipher', 'understand'], ['miss'], ['make out a signature']],
    'make up': ['Bịa đặt (chuyện/lý do); làm lành; trang điểm; tạo nên/bù đắp', 'make + up → dựng chuyện, hàn gắn hoặc cấu thành', 'Are you sure he didn’t make that story up?', ['invent', 'fabricate', 'reconcile', 'compose'], ['fall out'], ['make up an excuse', 'make up for lost time']],
    'make up for': ['Bù đắp cho (sai lầm/thiệt hại/thời gian mất)', 'make up + for → đền bù lại phần thiếu hụt', 'She worked late to make up for lost time.', ['compensate for', 'atone for'], [], ['make up for lost time']],
    'pass away': ['Qua đời, mất (cách nói trang trọng, giảm nhẹ)', 'pass + away → ra đi thanh thản', 'Her mentor passed away peacefully in winter.', ['die', 'decease', 'perish'], ['be born'], ['pass away peacefully']],
    'pass out': ['Ngất xỉu, bất tỉnh; phân phát', 'pass + out → mất ý thức đột ngột', 'He nearly passed out from exhaustion.', ['faint', 'black out', 'distribute'], ['come around', 'wake up'], ['pass out from shock']],
    'pay off': ['Trả hết nợ; đền đáp xứng đáng (nỗ lực); hối lộ bịt miệng', 'pay + off → thanh toán dứt điểm hoặc gặt hái thành quả', 'Years of patient investigation finally paid off.', ['succeed', 'yield results', 'settle'], ['fail', 'backfire'], ['hard work paid off', 'pay off a debt']],
    'pick out': ['Chọn lọc ra, nhận diện ra trong đám đông', 'pick + out → nhặt ra đúng đối tượng', 'The witness picked him out of the lineup.', ['select', 'choose', 'spot'], [], ['pick out a suspect']],
    'pick up': ['Nhặt lên; đón ai đó; học lỏm nhanh; nhấc máy; cải thiện', 'pick + up → nâng lên, đón người hoặc tiếp thu nhanh', 'She picked up a faint scent of lavender.', ['collect', 'lift', 'learn', 'detect'], ['drop off', 'put down'], ['pick up a clue', 'pick up the phone']],
    'point out': ['Chỉ ra, vạch rõ (chi tiết/lỗi sai)', 'point + out → hướng sự chú ý vào điểm quan trọng', 'He pointed out a flaw in the timeline.', ['indicate', 'highlight', 'note'], ['overlook'], ['point out a mistake']],
    'pull off': ['Thực hiện trót lọt việc khó khăn; tấp xe vào lề', 'pull + off → hoàn thành ngoạn mục điều tưởng bất khả thi', 'How did they pull off such a daring heist?', ['accomplish', 'achieve', 'succeed in'], ['botch', 'fail'], ['pull off a heist', 'pull off a miracle']],
    'pull through': ['Vượt qua cơn nguy kịch / khủng hoảng nặng', 'pull + through → thoát khỏi hiểm nguy', 'Doctors believe she will pull through.', ['recover', 'survive'], ['succumb'], ['pull through surgery']],
    'put away': ['Cất gọn vào chỗ cũ; tống vào tù', 'put + away → thu dọn hoặc đưa tội phạm ra sau song sắt', 'They finally put the killer away for life.', ['tidy', 'imprison', 'store'], ['take out', 'release'], ['put away for life']],
    'put down': ['Đặt xuống; hạ thấp, chê bai; ghi chép lại', 'put + down → buông xuống hoặc mỉa mai ai', 'I couldn’t put this novel down!', ['set down', 'belittle', 'criticize'], ['pick up', 'praise'], ['can’t put a book down']],
    'put off': ['Trì hoãn; làm ai đó mất hứng / e ngại', 'put + off → dời sang lúc khác hoặc gây phản cảm', 'Never put off until tomorrow what you can do today.', ['postpone', 'delay', 'deter'], ['bring forward', 'attract'], ['put off a decision']],
    'put on': ['Mặc vào (quần áo); tăng cân; giả vờ (vẻ ngoài); trình diễn', 'put + on → khoác lên người hoặc tạo vỏ bọc', 'She put on a brave face despite her fear.', ['wear', 'don', 'stage', 'feign'], ['take off'], ['put on a brave face']],
    'put out': ['Dập tắt (lửa); làm phiền ai; xuất bản/phát hành', 'put + out → dập lửa hoặc gây bất tiện', 'Firefighters put out the blaze by dawn.', ['extinguish', 'inconvenience', 'release'], ['ignite', 'light'], ['put out a fire']],
    'put up with': ['Chịu đựng, nhẫn nhịn điều khó chịu', 'put up + with → cố nhịn dù không hài lòng', 'I won’t put up with his lies any longer.', ['tolerate', 'endure', 'bear'], ['reject', 'refuse'], ['put up with nonsense']],
    'rule out': ['Loại trừ (khả năng/nghi phạm)', 'rule + out → gạch bỏ khỏi danh sách nghi vấn', 'Police haven’t ruled out foul play yet.', ['exclude', 'eliminate', 'dismiss'], ['include', 'consider'], ['rule out foul play', 'rule out a suspect']],
    'run into': ['Tình cờ chạm mặt; đâm sầm vào; gặp phải (vấn đề)', 'run + into → bắt gặp bất ngờ hoặc vấp phải trở ngại', 'We ran into an unexpected snag.', ['bump into', 'encounter', 'collide with'], ['avoid'], ['run into trouble', 'run into an old friend']],
    'run out': ['Cạn kiệt, hết sạch (thời gian, tiền bạc, kiên nhẫn)', 'run + out → dùng đến giọt cuối cùng', 'Time is running out for the hostages.', ['expire', 'be depleted', 'exhaust'], ['replenish', 'abound'], ['run out of time', 'run out of patience']],
    'run out of': ['Hết sạch, cạn kiệt thứ gì đó', 'run out + of → không còn dự trữ', 'They ran out of leads after a week.', ['exhaust', 'deplete'], ['stock up on'], ['run out of time', 'run out of luck']],
    'see off': ['Tiễn ai đó lên đường; xua đuổi kẻ xâm nhập', 'see + off → ra tiễn hoặc đánh đuổi', 'We went to the station to see her off.', ['bid farewell', 'fend off'], ['welcome'], ['see someone off']],
    'see through': ['Nhìn thấu (lời nói dối/âm mưu); theo đuổi tới cùng', 'see + through → nhìn xuyên lớp vỏ ngụy trang', 'She saw right through his polite facade.', ['detect', 'unmask', 'complete'], ['fall for'], ['see through a lie']],
    'set off': ['Khởi hành; kích nổ / làm chuông báo động reo; khơi mào', 'set + off → lên đường hoặc châm ngòi sự việc', 'They set off at sunrise toward the manor.', ['depart', 'trigger', 'detonate'], ['arrive', 'prevent'], ['set off an alarm', 'set off on a journey']],
    'set up': ['Thiết lập, thành lập; gài bẫy đổ tội cho ai', 'set + up → dựng nên hệ thống hoặc giăng bẫy hãm hại', 'He swore someone had set him up.', ['establish', 'arrange', 'frame'], ['dismantle', 'clear'], ['set up a trap', 'set up a meeting']],
    'settle down': ['Ổn định cuộc sống; yên vị, lắng xuống', 'settle + down → an cư hoặc thôi xôn xao', 'She settled down by the fire with a novel.', ['calm down', 'establish roots'], ['wander'], ['settle down for the night']],
    'show off': ['Khoe khoang, phô trương', 'show + off → cố làm nổi bật để người khác chú ý', 'He loves showing off his rare collection.', ['boast', 'flaunt', 'brag'], ['be modest'], ['show off skills']],
    'show up': ['Xuất hiện, có mặt; làm lộ rõ', 'show + up → đến nơi hẹn hoặc lộ diện', 'The key witness failed to show up.', ['appear', 'arrive', 'turn up'], ['disappear', 'miss'], ['show up late']],
    'shut down': ['Đóng cửa, ngừng hoạt động; dập tắt cuộc tranh luận', 'shut + down → tắt máy hoặc chấm dứt hoạt động', 'The agency shut down the secret lab.', ['close', 'halt', 'terminate'], ['open', 'start up'], ['shut down operations']],
    'sort out': ['Giải quyết ổn thỏa; phân loại, sắp xếp gọn gàng', 'sort + out → gỡ rối từng đầu mối', 'Give me an hour to sort out these files.', ['resolve', 'organize', 'untangle'], ['mess up', 'complicate'], ['sort out a problem']],
    'speak up': ['Nói to lên; mạnh dạn lên tiếng bảo vệ quan điểm', 'speak + up → cất tiếng rõ ràng không ngại ngần', 'Witnesses were too afraid to speak up.', ['voice out', 'speak louder'], ['stay silent', 'keep quiet'], ['speak up for justice']],
    'stand by': ['Sẵn sàng chờ lệnh; ủng hộ sát cánh bên ai; khoanh tay đứng nhìn', 'stand + by → đứng cạnh trợ giúp hoặc trực chiến', 'She stood by her friend through the trial.', ['support', 'be ready', 'watch idly'], ['abandon'], ['stand by someone']],
    'stand for': ['Viết tắt cho; đại diện cho; chịu đựng (thường câu phủ định)', 'stand + for → biểu trưng hoặc chấp nhận', 'What do the initials M.I.5 stand for?', ['represent', 'signify', 'tolerate'], [], ['stand for freedom']],
    'stand out': ['Nổi bật, vượt trội hẳn lên so với xung quanh', 'stand + out → dễ nhận thấy ngay lập tức', 'One detail in the autopsy stood out immediately.', ['excel', 'be conspicuous', 'shine'], ['blend in'], ['stand out from the crowd']],
    'stand up for': ['Đứng lên bảo vệ, bênh vực cho ai/điều gì', 'stand up + for → kiên quyết đấu tranh bảo vệ', 'He stood up for what he believed in.', ['defend', 'champion', 'support'], ['betray', 'abandon'], ['stand up for oneself']],
    'step down': ['Từ chức, rút lui khỏi vị trí lãnh đạo', 'step + down → rời ghế quyền lực', 'The commissioner stepped down amid the scandal.', ['resign', 'retire', 'abdicate'], ['take over', 'step up'], ['step down from office']],
    'stick to': ['Kiên trì bám sát (kế hoạch, nguyên tắc, sự thật)', 'stick + to → gắn chặt không chệch hướng', 'Stick to the facts, please.', ['adhere to', 'follow', 'keep to'], ['deviate from', 'abandon'], ['stick to the plan', 'stick to the facts']],
    'take after': ['Giống (cha/mẹ/người thân về tính cách hoặc ngoại hình)', 'take + after → thừa hưởng nét giống người đi trước', 'She takes after her mother in stubbornness.', ['resemble', 'mirror'], ['differ from'], ['take after one’s parents']],
    'take back': ['Rút lại lời nói; nhận lại; gợi nhớ về quá khứ', 'take + back → thu hồi lời phát biểu hoặc đưa ký ức quay về', 'That song takes me back to summer.', ['retract', 'withdraw', 'remind'], ['insist on'], ['take back one’s words']],
    'take care of': ['Chăm sóc; xử lý lo liệu một việc gì', 'take care + of → trông nom hoặc giải quyết gọn', 'Don’t worry, I’ll take care of it.', ['look after', 'handle', 'attend to'], ['neglect'], ['take care of business']],
    'take in': ['Tiếp thu, tiêu hóa (thông tin sốc); cho ở nhờ; lừa phỉnh', 'take + in → hấp thụ toàn bộ cảnh tượng/tin tức', 'She paused to take in the grim scene.', ['absorb', 'comprehend', 'shelter', 'deceive'], [], ['hard to take in']],
    'take off': ['Cất cánh (máy bay); cởi ra (áo/mũ); thành công phất lên nhanh', 'take + off → rời mặt đất hoặc bỏ đồ khỏi người', 'Her career really took off after that book.', ['depart', 'remove', 'soar'], ['land', 'put on'], ['flight took off', 'career took off']],
    'take on': ['Đảm nhận (trách nhiệm/vụ án); đối đầu với ai; tuyển thêm người', 'take + on → gánh vác thử thách mới', 'Bosch decided to take on the unsolved case.', ['undertake', 'accept', 'confront', 'hire'], ['turn down', 'avoid'], ['take on a challenge', 'take on a case']],
    'take over': ['Tiếp quản, nắm quyền kiểm soát', 'take + over → nhận quyền điều hành từ người khác', 'The FBI took over the investigation.', ['assume control', 'acquire', 'succeed'], ['hand over', 'step down'], ['take over a company', 'take over a case']],
    'take up': ['Bắt đầu một sở thích mới; chiếm (thời gian/không gian)', 'take + up → theo đuổi thói quen mới hoặc tiêu tốn thời gian', 'Writing took up most of her evenings.', ['start', 'occupy', 'consume'], ['give up'], ['take up space', 'take up a hobby']],
    'think over': ['Cân nhắc kỹ lưỡng trước khi quyết định', 'think + over → suy đi tính lại cẩn thận', 'Take the weekend to think it over.', ['consider', 'ponder', 'deliberate'], ['rush'], ['think an offer over']],
    'throw away': ['Vứt bỏ; lãng phí (cơ hội)', 'throw + away → ném bỏ hoặc phung phí', 'Don’t throw away your second chance.', ['discard', 'waste', 'squander'], ['keep', 'cherish'], ['throw away an opportunity']],
    'turn down': ['Từ chối (lời mời/đề nghị); vặn nhỏ (âm lượng/nhiệt độ)', 'turn + down → lắc đầu khước từ hoặc hạ mức', 'She turned down the lucrative job offer.', ['reject', 'decline', 'refuse', 'lower'], ['accept', 'turn up'], ['turn down an offer', 'turn down the volume']],
    'turn in': ['Đi ngủ; giao nộp (tội phạm/bài làm)', 'turn + in → về giường nghỉ hoặc đầu thú/nộp lên', 'The fugitive finally turned himself in.', ['surrender', 'submit', 'go to bed'], [], ['turn oneself in']],
    'turn into': ['Biến thành, chuyển hóa thành', 'turn + into → đổi hẳn sang trạng thái khác', 'A quiet holiday turned into a nightmare.', ['transform into', 'become', 'evolve into'], [], ['turn into a nightmare']],
    'turn off': ['Tắt (thiết bị); làm ai đó mất cảm tình', 'turn + off → ngắt nguồn hoặc gây tụt hứng', 'Please turn off the lights.', ['switch off', 'repel'], ['turn on'], ['turn off the engine']],
    'turn on': ['Bật (đèn/máy); bất ngờ trở mặt tấn công ai', 'turn + on → khởi động hoặc phản bội quay giáo', 'His own allies turned on him.', ['switch on', 'betray', 'attack'], ['turn off', 'support'], ['turn on a friend']],
    'turn out': ['Hóa ra là, kết quả là; có mặt tham dự', 'turn + out → lộ rõ kết cục bất ngờ ở cuối', 'It turned out the butler was innocent.', ['prove to be', 'result', 'attend'], [], ['turn out to be', 'turn out well']],
    'turn up': ['Xuất hiện bất ngờ; tìm thấy tình cờ; vặn to (âm thanh)', 'turn + up → bất thình lình lộ diện hoặc tăng âm lượng', 'A crucial clue turned up in the archive.', ['appear', 'emerge', 'arrive', 'increase'], ['vanish', 'turn down'], ['turn up unexpectedly']],
    'wake up': ['Thức giấc; tỉnh ngộ nhận ra thực tế', 'wake + up → rời giấc ngủ hoặc bừng tỉnh', 'She woke up to the sound of rain.', ['awaken', 'rouse', 'realize'], ['fall asleep'], ['wake up early', 'wake up to reality']],
    'watch out': ['Coi chừng, đề phòng cẩn thận', 'watch + out → cảnh giác cao độ trước mối nguy', 'Watch out for slippery steps.', ['look out', 'beware', 'be careful'], ['ignore'], ['watch out for']],
    'wear off': ['Phai nhạt dần, hết tác dụng (thuốc/cảm giác)', 'wear + off → giảm hiệu lực theo thời gian', 'The shock was finally starting to wear off.', ['fade', 'subside', 'diminish'], ['intensify'], ['painkillers wear off']],
    'wear out': ['Làm kiệt sức; dùng đến mòn rách', 'wear + out → hao mòn hoàn toàn', 'Long flights always wear me out.', ['exhaust', 'tire', 'fray'], ['energize', 'refresh'], ['wear someone out']],
    'wind up': ['Kết thúc ở tình cảnh nào đó; khép lại (cuộc họp); lên dây cót', 'wind + up → đi đến hồi kết hoặc kết cục bất ngờ', 'We wound up at a tiny seaside café.', ['end up', 'conclude', 'wrap up'], ['start'], ['wind up a meeting']],
    'work out': ['Tìm ra giải pháp; diễn ra suôn sẻ; tập thể dục', 'work + out → tính toán ra lời giải hoặc rèn luyện cơ thể', 'Everything will work out in the end.', ['solve', 'succeed', 'exercise'], ['fail', 'fall through'], ['work out a solution', 'work out well']],
    'wrap up': ['Hoàn tất, khép lại (công việc/buổi họp); gói quà', 'wrap + up → gói gọn phần cuối', 'Let’s wrap up the briefing.', ['conclude', 'finish', 'complete'], ['begin', 'start'], ['wrap up a case']],
  };

  // ==================== CURATED ENGLISH IDIOMS (85+) ====================
  // Format: canonicalKey -> [viMeaning, literalNote, example, synonyms[], antonyms[], collocations[]]
  const ENGLISH_IDIOMS = {
    'a blessing in disguise': ['Trong cái rủi có cái may', 'Nghĩa đen: “phước lành cải trang” — chuyện tưởng xui nhưng hóa ra lại tốt đẹp', 'Losing that job turned out to be a blessing in disguise.', ['silver lining', 'hidden advantage'], ['curse', 'misfortune'], []],
    'a piece of cake': ['Dễ như trở bàn tay, quá dễ dàng', 'Nghĩa đen: “một miếng bánh ngọt” — việc gì đó cực kỳ đơn giản', 'The final test was a piece of cake.', ['effortless', 'a breeze', 'child’s play'], ['uphill battle', 'rocket science'], []],
    'piece of cake': ['Dễ như trở bàn tay, quá dễ dàng', 'Nghĩa đen: “một miếng bánh ngọt” — việc gì đó cực kỳ đơn giản', 'Decoding that cipher was a piece of cake for her.', ['effortless', 'a breeze'], ['tough nut to crack'], []],
    'at the drop of a hat': ['Ngay lập tức, không chút do dự', 'Nghĩa đen: “ngay khi chiếc mũ vừa rơi” — phản ứng tức thì', 'He would travel across the country at the drop of a hat.', ['instantly', 'immediately', 'without hesitation'], ['reluctantly'], []],
    'back to square one': ['Quay lại vạch xuất phát, làm lại từ đầu', 'Nghĩa đen: “trở về ô số một” (như trò chơi bàn cờ)', 'With their prime suspect cleared, detectives were back to square one.', ['start over', 'from scratch'], ['finish line'], []],
    'barking up the wrong tree': ['Nhắm nhầm đối tượng, đi sai hướng suy luận', 'Nghĩa đen: “chó sủa nhầm gốc cây” — nghi ngờ hoặc tìm kiếm sai chỗ', 'If you think I leaked the report, you’re barking up the wrong tree.', ['mistaken', 'on the wrong track'], ['spot on', 'on the right track'], []],
    'bark up the wrong tree': ['Nhắm nhầm đối tượng, đi sai hướng suy luận', 'Nghĩa đen: “sủa nhầm gốc cây” — nghi ngờ sai người hoặc sai cách', 'The police were barking up the wrong tree for weeks.', ['misguided', 'off track'], ['hit the nail on the head'], []],
    'beat around the bush': ['Nói vòng vo tam quốc, né tránh trọng tâm', 'Nghĩa đen: “đập xung quanh bụi rậm” thay vì đi thẳng vào giữa', 'Stop beating around the bush and tell me the truth.', ['evade', 'equivocate', 'stall'], ['get to the point', 'be blunt'], []],
    'bite the bullet': ['Cắn răng chịu đựng, dũng cảm làm việc khó tránh khỏi', 'Nghĩa đen: “cắn viên đạn” (từ thời phẫu thuật chiến trường không thuốc mê)', 'She decided to bite the bullet and confront her boss.', ['face the music', 'endure', 'persevere'], ['chicken out', 'avoid'], []],
    "bite one's tongue": ['Cố nhịn không nói ra điều định nói', 'Nghĩa đen: “cắn lưỡi mình” để giữ im lặng dù rất muốn phản bác', 'I had to bite my tongue during the entire meeting.', ['hold back', 'keep quiet', 'refrain'], ['speak out', 'blurt out'], []],
    'break a leg': ['Chúc may mắn nhé! (nhất là trước khi biểu diễn/thi đấu)', 'Nghĩa đen: “gãy chân nhé” — câu chúc ngược mang ý nghĩa may mắn trong sân khấu', 'Break a leg at tonight’s opening!', ['good luck', 'all the best'], [], []],
    'break the ice': ['Phá vỡ bầu không khí ngượng ngùng ban đầu', 'Nghĩa đen: “phá lớp băng” — khởi đầu câu chuyện cho thân mật hơn', 'He told a dry joke to break the ice.', ['warm up', 'ease tension'], ['create awkwardness'], []],
    'burn bridges': ['Đốt cầu, tự cắt đứt đường lui hoặc quan hệ cũ', 'Nghĩa đen: “đốt cây cầu sau lưng” — hành động khiến không thể quay lại', 'Try not to burn bridges when you leave a company.', ['sever ties', 'alienate'], ['build bridges', 'keep in touch'], []],
    'burn the midnight oil': ['Thức khuya cặm cụi làm việc hoặc học tập', 'Nghĩa đen: “đốt dầu đèn lúc nửa đêm”', 'She burned the midnight oil finishing her manuscript.', ['stay up late', 'work overtime'], ['call it a day'], []],
    "by the skin of one's teeth": ['Thoát hiểm trong gang tấc, suýt soát sát nút', 'Nghĩa đen: “bằng lớp da của răng” — khoảng cách cực kỳ mong manh', 'They escaped the burning building by the skin of their teeth.', ['narrowly', 'barely', 'by a hair'], ['effortlessly', 'easily'], []],
    'call it a day': ['Nghỉ tay thôi, kết thúc công việc trong ngày', 'Nghĩa đen: “coi như hết ngày”', 'We’ve reviewed forty files—let’s call it a day.', ['wrap up', 'stop for the day'], ['keep going', 'burn the midnight oil'], []],
    'cat and mouse': ['Trò mèo vờn chuột, cuộc đấu trí rượt đuổi giằng co', 'Nghĩa đen: “mèo và chuột” — kẻ săn đuổi và mục tiêu vờn nhau căng thẳng', 'The killer drew the detective into a deadly game of cat and mouse.', ['mind game', 'chase', 'pursuit'], [], ['game of cat and mouse']],
    "change one's mind": ['Đổi ý, thay đổi quyết định', 'Nghĩa đen: “thay đổi tâm trí”', 'She changed her mind at the last minute.', ['reconsider', 'reverse decision'], ['stand firm'], []],
    'cold feet': ['Chùn bước, bỗng dưng lo lắng sợ hãi vào phút chót', 'Nghĩa đen: “lạnh chân” — mất hết can đảm trước việc trọng đại', 'He got cold feet the night before the wedding.', ['second thoughts', 'hesitation', 'nerves'], ['courage', 'confidence'], ['get cold feet']],
    'cost an arm and a leg': ['Đắt cắt cổ, tốn kém cực kỳ nhiều tiền', 'Nghĩa đen: “tốn cả một cánh tay và một cái chân”', 'That antique watch must have cost an arm and a leg.', ['exorbitant', 'pricey', 'steep'], ['dirt cheap', 'a bargain'], []],
    'cry over spilled milk': ['Tiếc nuối chuyện đã lỡ không thể cứu vãn', 'Nghĩa đen: “khóc vì sữa đã đổ”', 'There’s no use crying over spilled milk; let’s move forward.', ['regret the past', 'dwell on'], ['move on'], []],
    'cut corners': ['Làm ẩu, rút bớt công đoạn để tiết kiệm công sức/chi phí', 'Nghĩa đen: “cắt góc cua” — đi tắt bất chấp chất lượng hoặc an toàn', 'Never cut corners during a forensic inspection.', ['skimp', 'take shortcuts'], ['be thorough', 'go the extra mile'], []],
    "devil's advocate": ['Người cố tình phản biện trái chiều để kiểm tra lập luận', 'Nghĩa đen: “luật sư của quỷ” — đóng vai phản đối để tìm lỗ hổng', 'Let me play devil’s advocate for a moment.', ['contrarian', 'skeptic'], ['yes-man'], ["play devil's advocate"]],
    'draw the line': ['Đặt ra giới hạn cuối cùng không thể vượt qua', 'Nghĩa đen: “vạch một lằn ranh”', 'I’ll help you investigate, but I draw the line at breaking the law.', ['set a limit', 'refuse'], ['cross the line'], ['draw the line at']],
    'elephant in the room': ['Vấn đề hiển nhiên ai cũng biết nhưng cố lờ đi không nói', 'Nghĩa đen: “con voi giữa phòng” — chuyện lớn sờ sờ nhưng ngại nhắc', 'Nobody wanted to mention the elephant in the room.', ['unspoken truth', 'taboo topic'], [], ['the elephant in the room']],
    'every cloud has a silver lining': ['Trong rủi có may, sau cơn mưa trời lại sáng', 'Nghĩa đen: “mỗi đám mây đen đều có viền bạc”', 'Remember that every cloud has a silver lining.', ['blessing in disguise', 'hope'], ['hopelessness'], []],
    'face the music': ['Dũng cảm đối mặt với hậu quả từ việc mình làm', 'Nghĩa đen: “đối diện với tiếng nhạc”', 'Eventually, he had to return home and face the music.', ['accept consequences', 'own up'], ['run away', 'evade'], []],
    'far cry from': ['Khác một trời một vực so với', 'Nghĩa đen: “một tiếng gọi rất xa từ...”', 'This tiny cabin is a far cry from her London townhouse.', ['vastly different', 'worlds apart'], ['identical to', 'just like'], ['a far cry from']],
    'get out of hand': ['Vượt khỏi tầm kiểm soát', 'Nghĩa đen: “tuột khỏi bàn tay”', 'The protest quickly got out of hand.', ['spiral out of control', 'escalate'], ['stay under control'], []],
    'get wind of': ['Đánh hơi được, tình cờ nghe phong phanh tin bí mật', 'Nghĩa đen: “bắt được luồng gió mang tin”', 'If the press gets wind of this, we’re finished.', ['hear about', 'catch wind of', 'learn'], ['remain oblivious'], []],
    'give someone the cold shoulder': ['Lạnh nhạt, cố tình phớt lờ ai đó', 'Nghĩa đen: “chìa bờ vai lạnh về phía ai”', 'Ever since the trial, her neighbors gave her the cold shoulder.', ['snub', 'ignore', 'shun'], ['welcome warmly'], []],
    'go the extra mile': ['Nỗ lực vượt mong đợi, làm tận tâm hơn mức yêu cầu', 'Nghĩa đen: “đi thêm một dặm nữa”', 'She always goes the extra mile for her clients.', ['make extra effort', 'exceed expectations'], ['cut corners'], []],
    'hang in there': ['Cố gắng lên, đừng bỏ cuộc nhé!', 'Nghĩa đen: “bám trụ ở đó”', 'Hang in there—help is on the way.', ['persevere', 'stay strong', 'hold on'], ['give up', 'throw in the towel'], []],
    "hate someone's guts": ['Ghét cay ghét đắng, căm ghét tận xương tủy', 'Nghĩa đen: “ghét đến tận ruột gan của ai”', 'They had been rivals for years and hated each other’s guts.', ['despise', 'loathe', 'detest'], ['adore', 'cherish'], []],
    'hit the nail on the head': ['Nói trúng phóc, đánh trúng trọng tâm vấn đề', 'Nghĩa đen: “đóng búa trúng ngay đầu đinh”', 'You hit the nail on the head with that deduction.', ['spot on', 'be exact', 'nail it'], ['miss the mark', 'bark up the wrong tree'], []],
    'hit the sack': ['Đi ngủ (lối nói thân mật)', 'Nghĩa đen: “đập mình xuống đệm rơm”', 'It’s past midnight—time to hit the sack.', ['go to bed', 'turn in'], ['wake up', 'stay up'], []],
    "hold one's horses": ['Khoan đã, bình tĩnh chậm lại chút nào!', 'Nghĩa đen: “ghìm cương ngựa lại”', 'Hold your horses—we haven’t checked the DNA yet.', ['slow down', 'wait a moment', 'hold on'], ['rush ahead'], []],
    'in broad daylight': ['Giữa thanh thiên bạch nhật, công khai ban ngày', 'Nghĩa đen: “dưới ánh sáng ban ngày rộng mở”', 'The painting was stolen in broad daylight.', ['openly', 'blatantly'], ['under cover of darkness'], []],
    'in hot water': ['Gặp rắc rối lớn, bị kẹt trong tình thế nan giải', 'Nghĩa đen: “ngâm mình trong nước nóng”', 'He landed in hot water after leaking the memo.', ['in trouble', 'in a jam'], ['off the hook', 'in the clear'], []],
    'in the nick of time': ['Vừa kịp lúc, vào giây phút chót trước khi quá muộn', 'Nghĩa đen: “ngay tại khấc thời gian cuối cùng”', 'Backup arrived in the nick of time.', ['just in time', 'at the eleventh hour'], ['too late'], []],
    'in the same boat': ['Cùng chung cảnh ngộ, cùng hội cùng thuyền', 'Nghĩa đen: “ngồi chung một con thuyền”', 'Stop arguing—we’re all in the same boat here.', ['in the same predicament'], [], []],
    'jump on the bandwagon': ['Hùa theo trào lưu, chạy theo đám đông', 'Nghĩa đen: “nhảy lên xe diễu hành ban nhạc”', 'Everyone jumped on the bandwagon once the trend went viral.', ['follow the crowd', 'conform'], ['go against the grain'], []],
    'jump the gun': ['Cầm đèn chạy trước ô tô, hành động quá sớm vội vàng', 'Nghĩa đen: “xuất phát trước khi súng hiệu nổ”', 'Let’s not jump the gun before the forensics arrive.', ['act prematurely', 'rush'], ['hold back', 'wait'], []],
    'keep an eye on': ['Để mắt trông chừng, theo dõi sát sao', 'Nghĩa đen: “giữ ánh mắt hướng về...”', 'Keep an eye on the back exit.', ['watch over', 'monitor', 'guard'], ['neglect', 'ignore'], []],
    'kill two birds with one stone': ['Một mũi tên trúng hai đích, một công đôi việc', 'Nghĩa đen: “bắn hai con chim bằng một hòn đá”', 'Reading in English lets you relax and build vocabulary—killing two birds with one stone.', ['achieve two goals at once'], [], []],
    'leave no stone unturned': ['Tìm mọi cách, lật tung mọi manh mối không bỏ sót gì', 'Nghĩa đen: “không để viên đá nào chưa được lật lên”', 'The inspector promised to leave no stone unturned.', ['search thoroughly', 'try everything'], ['cut corners', 'overlook'], []],
    'let the cat out of the bag': ['Lỡ miệng làm lộ bí mật', 'Nghĩa đen: “thả con mèo ra khỏi túi”', 'Who let the cat out of the bag about the surprise party?', ['spill the beans', 'reveal a secret'], ['keep a secret', 'bite one’s tongue'], []],
    "lose one's mind": ['Mất trí, phát điên hoặc quá đỗi kinh ngạc', 'Nghĩa đen: “đánh mất lý trí”', 'For a second, I thought I was losing my mind.', ['go crazy', 'panic'], ['stay calm', 'keep one’s cool'], []],
    'make ends meet': ['Xoay xở đủ sống, thu vén cân bằng thu chi', 'Nghĩa đen: “kéo hai đầu dây chạm nhau”', 'She worked two jobs just to make ends meet.', ['get by', 'scrape by'], ['live in luxury'], []],
    "make up one's mind": ['Đưa ra quyết định dứt khoát', 'Nghĩa đen: “định hình tâm trí mình”', 'You need to make up your mind before Friday.', ['decide', 'resolve', 'determine'], ['hesitate', 'sit on the fence'], []],
    'miss the boat': ['Bỏ lỡ cơ hội tốt vì chậm chân', 'Nghĩa đen: “lỡ chuyến tàu”', 'If we wait any longer, we’ll miss the boat.', ['miss an opportunity', 'be too late'], ['seize the day'], []],
    'no pain no gain': ['Có công mài sắt có ngày nên kim; muốn thành công phải chịu khó', 'Nghĩa đen: “không vất vả thì không có thành quả”', 'Training hurts at first, but no pain, no gain.', ['hard work pays off'], [], []],
    'no strings attached': ['Không ràng buộc điều kiện ẩn nào kèm theo', 'Nghĩa đen: “không có sợi dây nào buộc kèm”', 'It’s a genuine gift—no strings attached.', ['unconditional', 'free of obligations'], ['conditional'], []],
    'off the grid': ['Sống ẩn dật, tách biệt hoàn toàn khỏi mạng lưới điện/công nghệ', 'Nghĩa đen: “ngoài lưới điện” — không để lại dấu vết liên lạc', 'Reacher lived completely off the grid.', ['untraceable', 'disconnected', 'reclusive'], ['connected', 'on the radar'], []],
    'off the hook': ['Thoát tội, thoát khỏi rắc rối hoặc trách nhiệm', 'Nghĩa đen: “tuột khỏi lưỡi câu”', 'The alibi got him off the hook.', ['in the clear', 'acquitted', 'relieved'], ['in hot water', 'on the hook'], []],
    'on the ball': ['Nhanh nhạy, sắc bén, nắm bắt việc rất tốt', 'Nghĩa đen: “theo sát trái bóng”', 'You have to stay on the ball during cross-examination.', ['alert', 'sharp', 'competent'], ['careless', 'asleep at the wheel'], []],
    'on the same page': ['Cùng chung quan điểm, hiểu ý thống nhất với nhau', 'Nghĩa đen: “đang đọc cùng một trang sách”', 'Let’s make sure everyone is on the same page.', ['in agreement', 'aligned'], ['at odds', 'divided'], []],
    'on thin ice': ['Đang ở tình thế rất nguy hiểm, mong manh dễ gặp họa', 'Nghĩa đen: “bước đi trên lớp băng mỏng”', 'After that blunder, he knew he was on thin ice.', ['in danger', 'at risk', 'walking on eggshells'], ['on solid ground', 'safe'], []],
    'once in a blue moon': ['Hiếm khi xảy ra, năm thì mười họa', 'Nghĩa đen: “một lần vào kỳ trăng xanh”', 'He visits his hometown once in a blue moon.', ['rarely', 'seldom', 'hardly ever'], ['frequently', 'all the time'], []],
    'out of the blue': ['Bất thình lình, hoàn toàn bất ngờ không báo trước', 'Nghĩa đen: “rơi xuống từ bầu trời xanh quang đãng”', 'An old friend called me out of the blue.', ['unexpectedly', 'suddenly', 'all of a sudden'], ['predictably'], []],
    'play it by ear': ['Tùy cơ ứng biến, tới đâu tính tới đó không lên kịch bản cứng', 'Nghĩa đen: “chơi nhạc theo tai nghe” không cần bản nhạc', 'We don’t know the weather yet—let’s play it by ear.', ['improvise', 'adapt'], ['plan ahead'], []],
    "pull someone's leg": ['Trêu chọc, nói đùa cho ai đó tin sái cổ', 'Nghĩa đen: “kéo chân ai đó”', 'Relax, I’m just pulling your leg!', ['tease', 'joke', 'kid'], ['be serious'], []],
    'read between the lines': ['Hiểu ẩn ý sâu xa đằng sau câu chữ', 'Nghĩa đen: “đọc khoảng trống giữa các dòng chữ”', 'Reading between the lines, I sensed she was asking for help.', ['infer', 'detect hidden meaning'], ['take literally'], []],
    'red herring': ['Manh mối giả đánh lạc hướng (rất hay gặp trong truyện trinh thám)', 'Nghĩa đen: “cá trích đỏ hun khói” (dùng đánh lạc hướng chó săn)', 'The broken watch turned out to be a clever red herring.', ['decoy', 'distraction', 'false lead'], ['smoking gun', 'key clue'], []],
    'ring a bell': ['Nghe quen quen, gợi nhớ mang máng', 'Nghĩa đen: “rung lên tiếng chuông ký ức”', 'Does the name Marcus Vance ring a bell?', ['sound familiar', 'jog one’s memory'], ['draw a blank'], []],
    'rule of thumb': ['Quy tắc kinh nghiệm thực tế (không tuyệt đối nhưng rất hữu ích)', 'Nghĩa đen: “thước đo bằng ngón tay cái”', 'As a rule of thumb, never trust an alibi too tidy.', ['guideline', 'general principle'], ['strict law'], []],
    'second thoughts': ['Sự do dự, phân vân nghi ngờ lại quyết định trước đó', 'Nghĩa đen: “những suy nghĩ thứ hai”', 'She began having second thoughts about the trip.', ['doubts', 'hesitation', 'cold feet'], ['certainty', 'conviction'], ['have second thoughts']],
    'see eye to eye': ['Đồng quan điểm, hoàn toàn nhất trí với nhau', 'Nghĩa đen: “nhìn thẳng ngang tầm mắt nhau”', 'They rarely saw eye to eye on politics.', ['agree', 'concur', 'be on the same page'], ['disagree', 'clash'], []],
    'silver tongue': ['Tài ăn nói khéo léo, dẻo miệng thuyết phục', 'Nghĩa đen: “chiếc lưỡi bạc”', 'The con artist had a silver tongue.', ['eloquence', 'persuasiveness'], [], []],
    'sit on the fence': ['Do dự đứng giữa, không chịu chọn phe hoặc quyết định', 'Nghĩa đen: “ngồi vắt vẻo trên hàng rào”', 'You can’t sit on the fence forever—pick a side.', ['hesitate', 'waver', 'stay neutral'], ['take a stand', 'decide'], []],
    'skeletons in the closet': ['Những bí mật đen tối, đáng xấu hổ bị che giấu trong quá khứ', 'Nghĩa đen: “những bộ xương giấu trong tủ”', 'Every wealthy family in this town has skeletons in the closet.', ['dark secrets', 'hidden scandals'], ['open book'], []],
    'speak of the devil': ['Vừa nhắc Tào Tháo thì Tào Tháo đến', 'Nghĩa đen: “vừa nhắc đến quỷ” — người vừa được nói tới bỗng xuất hiện', 'Speak of the devil—here comes Sarah now!', [], [], []],
    'spill the beans': ['Tiết lộ bí mật, khai hết sự thật', 'Nghĩa đen: “làm đổ hạt đậu ra ngoài”', 'Under interrogation, the accomplice finally spilled the beans.', ['confess', 'reveal', 'let the cat out of the bag'], ['keep quiet', 'conceal'], []],
    "steal someone's thunder": ['Cướp công, giành hết sự chú ý của người khác', 'Nghĩa đen: “đánh cắp tiếng sấm của ai”', 'Her announcement stole his thunder at the gala.', ['upstage', 'overshadow'], [], []],
    'take with a grain of salt': ['Nghe có chọn lọc, giữ thái độ bán tín bán nghi', 'Nghĩa đen: “dùng kèm một hạt muối” — không tin hoàn toàn', 'Take gossip with a grain of salt.', ['be skeptical', 'question'], ['take at face value'], []],
    'take the plunge': ['Đánh liều quyết định bước ngoặt lớn', 'Nghĩa đen: “nhảy ùm xuống nước”', 'After years of hesitation, she took the plunge and opened a bookshop.', ['commit', 'leap', 'take a risk'], ['hold back', 'get cold feet'], []],
    'the last straw': ['Giọt nước tràn ly', 'Nghĩa đen: “cọng rơm cuối cùng làm gãy lưng lạc đà”', 'His betrayal was the last straw.', ['breaking point', 'final blow'], [], []],
    'throw in the towel': ['Chịu thua, tung khăn trắng đầu hàng', 'Nghĩa đen: “ném khăn vào võ đài quyền anh” để xin dừng đấu', 'Exhausted, he was ready to throw in the towel.', ['give up', 'surrender', 'quit'], ['persevere', 'hang in there'], []],
    'tip of the iceberg': ['Phần nổi của tảng băng chìm (chỉ là phần rất nhỏ của vấn đề lớn)', 'Nghĩa đen: “đỉnh của tảng băng trôi”', 'Those missing funds were just the tip of the iceberg.', ['small fraction', 'surface sign'], [], []],
    'turn a blind eye': ['Nhắm mắt làm ngơ trước sai phạm', 'Nghĩa đen: “hướng con mắt mù về phía sự việc”', 'The guards turned a blind eye to the smuggling.', ['ignore', 'overlook', 'condone'], ['confront', 'intervene'], []],
    'turn the tables': ['Lật ngược tình thế, đảo chiều cục diện', 'Nghĩa đen: “xoay ngược bàn cờ”', 'A single recording turned the tables in the courtroom.', ['reverse the situation', 'flip the script'], [], []],
    'twist the knife': ['Xát muối vào vết thương, làm nỗi đau thêm trầm trọng', 'Nghĩa đen: “xoáy con dao trong vết thương”', 'His cold remark only twisted the knife deeper.', ['rub salt in the wound', 'worsen'], ['comfort', 'soothe'], []],
    'under the radar': ['Âm thầm kín đáo, tránh bị phát hiện chú ý', 'Nghĩa đen: “bay dưới tầm quét của ra-đa”', 'The spy operated under the radar for a decade.', ['unnoticed', 'discreetly', 'secretly'], ['in the spotlight'], []],
    'under the weather': ['Cảm thấy không được khỏe, hơi mệt mỏi ốm vặt', 'Nghĩa đen: “dưới ảnh hưởng thời tiết xấu”', 'I’m feeling a bit under the weather today.', ['unwell', 'ill', 'sick'], ['healthy', 'fit as a fiddle'], []],
    'up in the air': ['Còn bỏ ngỏ, chưa chắc chắn ngã ngũ', 'Nghĩa đen: “còn lơ lửng trên không”', 'Our travel plans are still up in the air.', ['uncertain', 'undecided', 'pending'], ['settled', 'confirmed'], []],
    'walking on eggshells': ['Đi nhẹ nói khẽ đầy căng thẳng, sợ chọc giận ai', 'Nghĩa đen: “bước đi trên vỏ trứng mỏng”', 'Everyone walked on eggshells around the grieving widower.', ['tread carefully', 'on edge'], ['at ease', 'relaxed'], []],
    'walk on eggshells': ['Đi nhẹ nói khẽ đầy căng thẳng, sợ làm phật lòng', 'Nghĩa đen: “đi trên vỏ trứng”', 'Living with him felt like walking on eggshells.', ['be overly cautious'], ['feel relaxed'], []],
    'wild goose chase': ['Cuộc tìm kiếm vô ích, công cốc đuổi theo ảo ảnh', 'Nghĩa đen: “cuộc săn ngỗng trời”', 'That anonymous tip sent us on a wild goose chase.', ['futile search', 'dead end'], ['fruitful search'], []],
    'word of mouth': ['Truyền miệng (từ người này sang người khác)', 'Nghĩa đen: “lời từ miệng nói ra”', 'The little bakery became famous solely by word of mouth.', ['hearsay', 'personal recommendation'], [], ['by word of mouth']],
  };

  // ==================== CURATED FIXED EXPRESSIONS / COLLOCATIONS ====================
  const FIXED_EXPRESSIONS = {
    'as a matter of fact': ['Thực tế là, nói đúng ra thì', 'Cụm liên kết nhấn mạnh sự thật hoặc bổ sung chi tiết', 'As a matter of fact, I was there myself.', ['in fact', 'actually', 'indeed'], [], []],
    'at all costs': ['Bằng mọi giá', 'Cụm cố định diễn tả sự quyết tâm tuyệt đối', 'The secret had to be protected at all costs.', ['no matter what', 'by any means'], [], []],
    'at first sight': ['Ngay từ cái nhìn đầu tiên', 'Cụm cố định thường dùng cho ấn tượng hoặc tình yêu', 'It wasn’t exactly love at first sight.', ['at first glance', 'initially'], [], ['love at first sight']],
    'at stake': ['Đang bị đặt cược, đứng trước nguy cơ mất mát', 'Cụm cố định mang nghĩa bị đe dọa nghiêm trọng', 'Innocent lives are at stake.', ['at risk', 'in jeopardy', 'on the line'], ['safe'], ['lives at stake']],
    'by accident': ['Vô tình, tình cờ ngoài ý muốn', 'Cụm trạng ngữ cố định', 'She discovered the hidden door by accident.', ['accidentally', 'unintentionally', 'by chance'], ['on purpose', 'deliberately'], []],
    'by all means': ['Cứ tự nhiên, chắc chắn rồi', 'Cụm cố định bày tỏ sự đồng ý nhiệt tình', 'By all means, take a look at the files.', ['certainly', 'of course', 'definitely'], ['by no means'], []],
    'by the way': ['Nhân tiện, tiện thể nhắc đến', 'Cụm chuyển ý tự nhiên trong giao tiếp', 'By the way, did you lock the studio?', ['incidentally', 'speaking of which'], [], []],
    'come to terms with': ['Chấp nhận sự thật đau lòng, nguôi ngoai đối diện', 'Cụm động từ cố định mang nghĩa thích nghi tâm lý', 'He slowly came to terms with the tragedy.', ['accept', 'reconcile with'], ['deny', 'resist'], []],
    'for good': ['Mãi mãi, vĩnh viễn không quay lại', 'Cụm cố định (không mang nghĩa “vì điều tốt”)', 'She left the city for good.', ['forever', 'permanently'], ['temporarily'], []],
    'for the sake of': ['Vì lợi ích của, nể tình', 'Cụm giới từ cố định', 'Let’s stay calm for the sake of the children.', ['for the benefit of', 'on behalf of'], [], []],
    'in charge of': ['Phụ trách, chịu trách nhiệm quản lý', 'Cụm tính ngữ/giới từ cố định', 'Who is in charge of this precinct?', ['responsible for', 'leading'], [], []],
    'in spite of': ['Mặc dù, bất chấp', 'Cụm giới từ nhượng bộ cố định', 'In spite of the storm, the ferry sailed.', ['despite', 'regardless of'], ['because of'], []],
    'in the dark': ['Mù mờ không hề hay biết sự thật', 'Cụm cố định diễn tả việc bị giấu thông tin', 'The detective kept the press in the dark.', ['uninformed', 'clueless', 'oblivious'], ['in the know', 'informed'], ['keep someone in the dark']],
    'in the long run': ['Về lâu dài, xét trong tương lai xa', 'Cụm cố định', 'Honesty always pays off in the long run.', ['eventually', 'ultimately', 'over time'], ['in the short term'], []],
    'in vain': ['Vô ích, uổng công không đạt kết quả', 'Cụm trạng ngữ cố định', 'They searched the forest in vain.', ['fruitlessly', 'to no avail', 'uselessly'], ['successfully'], []],
    'keep in mind': ['Ghi nhớ, lưu ý trong đầu', 'Collocation động từ cố định', 'Keep in mind that every witness has a motive.', ['remember', 'bear in mind', 'note'], ['forget', 'overlook'], []],
    'keep in touch': ['Giữ liên lạc', 'Collocation cố định', 'Promise you’ll keep in touch.', ['stay in contact'], ['lose touch'], []],
    'lose touch': ['Mất liên lạc theo thời gian', 'Collocation cố định', 'We lost touch after graduation.', ['drift apart'], ['keep in touch'], []],
    'make a difference': ['Tạo ra sự khác biệt, có ý nghĩa tích cực', 'Collocation cố định', 'One small clue can make a huge difference.', ['matter', 'have an impact'], [], []],
    'make sense': ['Có lý, dễ hiểu, hợp lý', 'Collocation cực kỳ phổ biến', 'Suddenly, every piece of the puzzle made sense.', ['be logical', 'add up'], ['be nonsensical'], []],
    'on purpose': ['Cố tình, có chủ đích', 'Cụm trạng ngữ cố định', 'He left the window unlocked on purpose.', ['deliberately', 'intentionally'], ['by accident', 'accidentally'], []],
    'on the other hand': ['Mặt khác, trái lại', 'Cụm chuyển ý đối lập', 'The alibi is solid; on the other hand, he had a motive.', ['conversely', 'however', 'alternatively'], ['similarly'], []],
    'out of order': ['Bị hỏng (máy móc); không đúng trình tự / vô phép', 'Cụm cố định', 'The elevator was out of order again.', ['broken', 'malfunctioning'], ['working', 'in order'], []],
    'out of the question': ['Hoàn toàn không thể chấp nhận, miễn bàn', 'Cụm cố định', 'Leaving her alone now is out of the question.', ['impossible', 'unthinkable'], ['possible'], []],
    'pay attention': ['Chú ý, tập trung lắng nghe/quan sát', 'Collocation cố định', 'Pay close attention to her tone of voice.', ['focus', 'heed', 'concentrate'], ['ignore', 'tune out'], ['pay close attention']],
    'so far so good': ['Cho đến lúc này mọi thứ vẫn ổn', 'Cụm giao tiếp cố định', 'How is the investigation going? — So far, so good.', ['going well so far'], [], []],
    'take advantage of': ['Tận dụng (cơ hội); lợi dụng (người khác)', 'Cụm động từ cố định', 'He took advantage of her trust.', ['exploit', 'utilize', 'capitalize on'], [], []],
    'take for granted': ['Coi là điều hiển nhiên, không biết trân trọng', 'Cụm động từ cố định', 'We often take peaceful days for granted.', ['underappreciate', 'assume'], ['cherish', 'appreciate'], []],
    'take place': ['Diễn ra, xảy ra (sự kiện)', 'Collocation cố định', 'The gala takes place every October.', ['occur', 'happen', 'transpire'], [], []],
    'to say the least': ['Nói một cách giảm nhẹ nhất thì là vậy (thực tế còn hơn thế)', 'Cụm nhấn mạnh cố định', 'The verdict was shocking, to say the least.', ['to put it mildly'], [], []],
    'under pressure': ['Chịu áp lực lớn', 'Cụm cố định', 'She stays remarkably calm under pressure.', ['stressed', 'strained'], ['at ease'], []],
    'without a doubt': ['Không còn nghi ngờ gì nữa, chắc chắn tuyệt đối', 'Cụm khẳng định cố định', 'Without a doubt, this is his finest novel.', ['undoubtedly', 'certainly', 'definitely'], ['doubtfully'], []],
  };

  // ==================== CURATED CHINESE IDIOMS (成语 · 50+) ====================
  // Format: hanzi -> { pinyin, hanViet, viMeaning, literalNote, example, synonyms, antonyms, collocations }
  const CHINESE_IDIOMS = {
    '一举两得': { pinyin: 'yī jǔ liǎng dé', hanViet: 'Nhất cử lưỡng đắc', viMeaning: 'Một công đôi việc, một hành động đạt hai mục đích cùng lúc', literalNote: '一举 (một lần làm) + 两得 (được hai lợi ích)', example: '边散步边听有声书，真是一举两得。', synonyms: ['一石二鸟', '一箭双雕'], antonyms: ['得不偿失', '顾此失彼'], collocations: ['真是一举两得', '一举两得的好办法'] },
    '画蛇添足': { pinyin: 'huà shé tiān zú', hanViet: 'Họa xà thiêm túc', viMeaning: 'Vẽ rắn thêm chân — làm thừa thãi khiến hỏng cả việc', literalNote: 'Vẽ xong con rắn lại vẽ thêm chân khiến mất luôn phần thưởng', example: '文章结尾已经很好了，再加一段反而画蛇添足。', synonyms: ['多此一举', '弄巧成拙'], antonyms: ['画龙点睛', '恰到好处'], collocations: ['未免画蛇添足', '不要画蛇添足'] },
    '半途而废': { pinyin: 'bàn tú ér fèi', hanViet: 'Bán đồ nhi phế', viMeaning: 'Bỏ cuộc giữa chừng, không kiên trì tới đích', literalNote: 'Đi được nửa đường (半途) thì bỏ ngang (废)', example: '学外语贵在坚持，千万不能半途而废。', synonyms: ['功亏一篑', '有始无终'], antonyms: ['坚持不懈', '持之以恒', '善始善终'], collocations: ['不能半途而废', '切忌半途而废'] },
    '马马虎虎': { pinyin: 'mǎ mǎ hū hū', hanViet: 'Mã mã hổ hổ', viMeaning: 'Qua loa đại khái, tàm tạm, thiếu cẩn thận', literalNote: 'Vẽ nửa giống ngựa (马) nửa giống hổ (虎) — cẩu thả không rõ ràng', example: '这件事非常重要，不能马马虎虎地应付。', synonyms: ['草草了事', '敷衍了事'], antonyms: ['一丝不苟', '认认真真'], collocations: ['做事马马虎虎', '汉语说得马马虎虎'] },
    '不可思议': { pinyin: 'bù kě sī yì', hanViet: 'Bất khả tư nghị', viMeaning: 'Không thể tin nổi, kỳ diệu hoặc khó hiểu vượt sức tưởng tượng', literalNote: 'Không thể suy nghĩ hay bàn luận lý giải nổi', example: '他竟然解开了这个百年谜案，真是不可思议。', synonyms: ['难以置信', '匪夷所思'], antonyms: ['理所当然', '司空见惯'], collocations: ['感到不可思议', '不可思议的事'] },
    '一见钟情': { pinyin: 'yī jiàn zhōng qíng', hanViet: 'Nhất kiến chung tình', viMeaning: 'Yêu ngay từ cái nhìn đầu tiên', literalNote: 'Mới gặp lần đầu (一见) đã trao trọn trái tim (钟情)', example: '他们在海边书店相遇，从此一见钟情。', synonyms: ['情投意合'], antonyms: ['日久生情', '反目成仇'], collocations: ['对她一见钟情'] },
    '雪中送炭': { pinyin: 'xuě zhōng sòng tàn', hanViet: 'Tuyết trung tống thán', viMeaning: 'Giúp đỡ kịp lúc người khác đang gặp khốn khó nhất', literalNote: 'Giữa trời tuyết lạnh (雪中) mang than sưởi tới (送炭)', example: '在公司最困难的时候，他的资助真是雪中送炭。', synonyms: ['扶危济困', '急人之难'], antonyms: ['雪上加霜', '落井下石'], collocations: ['真是雪中送炭'] },
    '雪上加霜': { pinyin: 'xuě shàng jiā shuāng', hanViet: 'Tuyết thượng gia sương', viMeaning: 'Họa vô đơn chí, khó khăn chồng chất khó khăn', literalNote: 'Trên lớp tuyết lại phủ thêm băng giá', example: '刚丢了工作又生了大病，真是雪上加霜。', synonyms: ['祸不单行', '屋漏偏逢连夜雨'], antonyms: ['雪中送炭', '锦上添花'], collocations: ['更是雪上加霜'] },
    '锦上添花': { pinyin: 'jǐn shàng tiān huā', hanViet: 'Cẩm thượng thiêm hoa', viMeaning: 'Tốt đẹp lại càng thêm rực rỡ (thêm hoa trên gấm)', literalNote: 'Dệt thêm hoa trên tấm gấm vốn đã đẹp', example: '这部小说获得大奖，真是锦上添花。', synonyms: ['美上加美', '如虎添翼'], antonyms: ['雪上加霜', '画蛇添足'], collocations: ['起到锦上添花的作用'] },
    '井底之蛙': { pinyin: 'jǐng dǐ zhī wā', hanViet: 'Tỉnh để chi oa', viMeaning: 'Ếch ngồi đáy giếng — tầm nhìn hạn hẹp, kiến thức nông cạn', literalNote: 'Con ếch dưới đáy giếng chỉ thấy khoảng trời bé bằng miệng giếng', example: '多读书多旅行，才能避免成为井底之蛙。', synonyms: ['目光短浅', '坐井观天'], antonyms: ['见多识广', '博学多才'], collocations: ['不要做井底之蛙'] },
    '对牛弹琴': { pinyin: 'duì niú tán qín', hanViet: 'Đối ngưu đàn cầm', viMeaning: 'Đàn gảy tai trâu — nói điều tinh tế với người không hiểu', literalNote: 'Gảy đàn trước mặt con trâu', example: '跟不懂艺术的人讨论这幅名画，简直是对牛弹琴。', synonyms: ['白费口舌'], antonyms: ['知音难觅', '心领神会'], collocations: ['简直是对牛弹琴'] },
    '掩耳盗铃': { pinyin: 'yǎn ěr dào líng', hanViet: 'Yểm nhĩ đạo linh', viMeaning: 'Bịt tai trộm chuông — tự lừa dối bản thân', literalNote: 'Bịt tai mình lại để trộm chuông mà tưởng người khác không nghe thấy', example: '隐瞒错误只会掩耳盗铃，解决不了问题。', synonyms: ['自欺欺人'], antonyms: ['实事求是', '光明磊落'], collocations: ['不过是掩耳盗铃'] },
    '水落石出': { pinyin: 'shuǐ luò shí chū', hanViet: 'Thủy lạc thạch xuất', viMeaning: 'Sự thật phơi bày hoàn toàn rõ ràng', literalNote: 'Nước rút xuống thì đá dưới đáy lộ ra hết', example: '经过缜密调查，这起悬案终于水落石出。', synonyms: ['真相大白', '大白于天下'], antonyms: ['扑朔迷离', '不明不白'], collocations: ['案情水落石出', '终于水落石出'] },
    '世外桃源': { pinyin: 'shì wài táo yuán', hanViet: 'Thế ngoại đào nguyên', viMeaning: 'Chốn bồng lai tiên cảnh yên bình, tách biệt với ồn ào trần thế', literalNote: 'Vườn hoa đào ngoài thế tục (từ Đào Hoa Nguyên Ký của Đào Uyên Minh)', example: '这座海边小镇安静得像世外桃源一样。', synonyms: ['人间仙境', '桃源胜境'], antonyms: ['红尘俗世', '人间地狱'], collocations: ['宛如世外桃源'] },
    '一心一意': { pinyin: 'yī xīn yī yì', hanViet: 'Nhất tâm nhất ý', viMeaning: 'Một lòng một dạ, toàn tâm toàn ý tập trung', literalNote: 'Trọn một tấm lòng và một ý chí', example: '他一心一意地投入到写作中。', synonyms: ['专心致志', '全心全意'], antonyms: ['三心二意', '朝三暮四'], collocations: ['一心一意地工作'] },
    '三心二意': { pinyin: 'sān xīn èr yì', hanViet: 'Tam tâm nhị ý', viMeaning: 'Đứng núi này trông núi nọ, thiếu tập trung, hay thay đổi', literalNote: 'Ba lòng hai dạ', example: '做事不能三心二意，否则一事无成。', synonyms: ['心猿意马', '见异思迁'], antonyms: ['一心一意', '专心致志'], collocations: ['做事三心二意'] },
    '千方百计': { pinyin: 'qiān fāng bǎi jì', hanViet: 'Thiên phương bách kế', viMeaning: 'Tìm đủ mọi cách, trăm phương nghìn kế', literalNote: 'Nghìn phương pháp, trăm mưu kế', example: '侦探千方百计寻找失踪的证人。', synonyms: ['想方设法', '费尽心机'], antonyms: ['束手无策'], collocations: ['千方百计地寻找'] },
    '不约而同': { pinyin: 'bù yuē ér tóng', hanViet: 'Bất ước nhi đồng', viMeaning: 'Không hẹn mà cùng làm hoặc nghĩ giống nhau', literalNote: 'Chẳng hề hẹn trước nhưng lại trùng khớp', example: '听到这个消息，大家不约而同地笑了。', synonyms: ['异口同声', '不谋而合'], antonyms: ['各行其是'], collocations: ['不约而同地说道'] },
    '鹤立鸡群': { pinyin: 'hè lì jī qún', hanViet: 'Hạc lập kê quần', viMeaning: 'Nổi bật hẳn lên giữa đám đông (như hạc đứng giữa bầy gà)', literalNote: 'Chim hạc cao thanh tao đứng giữa đàn gà', example: '她的才华在同行中可谓鹤立鸡群。', synonyms: ['出类拔萃', '脱颖而出'], antonyms: ['平淡无奇', '庸庸碌碌'], collocations: ['显得鹤立鸡群'] },
    '破釜沉舟': { pinyin: 'pò fǔ chén zhōu', hanViet: 'Phá phủ trầm chu', viMeaning: 'Đập nồi dìm thuyền — quyết tâm sống còn không chừa đường lui', literalNote: 'Điển tích Hạng Vũ dìm thuyền đập nồi trước trận Cự Lộc', example: '他辞掉高薪工作创业，抱定了破釜沉舟的决心。', synonyms: ['背水一战', '孤注一掷'], antonyms: ['犹豫不决', '优柔寡断'], collocations: ['破釜沉舟的勇气'] },
    '卧薪尝胆': { pinyin: 'wò xīn cháng dǎn', hanViet: 'Ngọa tân thường đảm', viMeaning: 'Nằm gai nếm mật — chịu gian khổ để nuôi chí phục thù/thành công', literalNote: 'Điển tích Việt Vương Câu Tiễn nằm củi nếm mật đắng', example: '失败后他卧薪尝胆三年，终于东山再起。', synonyms: ['发愤图强', '忍辱负重'], antonyms: ['安于现状', '贪图享乐'], collocations: ['卧薪尝胆多年'] },
    '塞翁失马': { pinyin: 'sài wēng shī mǎ', hanViet: 'Tái ông thất mã', viMeaning: 'Trong rủi có may, họa phúc khôn lường', literalNote: 'Ông lão biên ải mất ngựa nhưng sau đó lại hóa thành chuyện tốt', example: '没录取也别难过，塞翁失马，焉知非福。', synonyms: ['因祸得福'], antonyms: ['乐极生悲'], collocations: ['塞翁失马，焉知非福'] },
    '东山再起': { pinyin: 'dōng shān zài qǐ', hanViet: 'Đông sơn tái khởi', viMeaning: 'Gây dựng lại sự nghiệp sau thất bại, trở lại mạnh mẽ', literalNote: 'Điển tích Tạ An rời núi Đông Sơn ra gánh vác triều chính', example: '他从未放弃，几年后成功东山再起。', synonyms: ['卷土重来', '重整旗鼓'], antonyms: ['一蹶不振'], collocations: ['成功东山再起'] },
    '一帆风顺': { pinyin: 'yī fān fēng shùn', hanViet: 'Nhất phàm phong thuận', viMeaning: 'Thuận buồm xuôi gió, mọi việc suôn sẻ không trở ngại', literalNote: 'Cánh buồm căng gió thuận đường tiến tới', example: '祝你旅途平安，一切一帆风顺！', synonyms: ['顺顺利利', '无往不利'], antonyms: ['一波三折', '坎坷不平'], collocations: ['祝你一帆风顺'] },
    '心想事成': { pinyin: 'xīn xiǎng shì chéng', hanViet: 'Tâm tưởng sự thành', viMeaning: 'Cầu được ước thấy, mọi mong ước đều thành hiện thực', literalNote: 'Lòng nghĩ điều gì thì việc ấy thành công', example: '新年快乐，祝你万事如意、心想事成！', synonyms: ['万事如意', '如愿以偿'], antonyms: ['事与愿违'], collocations: ['祝您心想事成'] },
    '自相矛盾': { pinyin: 'zì xiāng máo dùn', hanViet: 'Tự tương mâu thuẫn', viMeaning: 'Tự mâu thuẫn với chính lời nói hoặc hành động của mình', literalNote: 'Người bán mâu (giáo) và thuẫn (khiên) tự khoe đâm thủng mọi thứ lẫn đỡ được mọi thứ', example: '证人的两份口供自相矛盾。', synonyms: ['前后矛盾', '漏洞百出'], antonyms: ['自圆其说', '天衣无缝'], collocations: ['证词自相矛盾'] },
    '守株待兔': { pinyin: 'shǒu zhū dài tù', hanViet: 'Thủ chu đãi thố', viMeaning: 'Ôm cây đợi thỏ — thụ động trông chờ may mắn lặp lại', literalNote: 'Ngồi canh gốc cây chờ thỏ tự chạy tới đâm đầu chết nữa', example: '机会要靠自己争取，不能守株待兔。', synonyms: ['坐享其成', '墨守成规'], antonyms: ['主动出击', '随机应变'], collocations: ['不能守株待兔'] },
    '刻舟求剑': { pinyin: 'kè zhōu qiú jiàn', hanViet: 'Khắc chu cầu kiếm', viMeaning: 'Khắc dấu mạn thuyền tìm kiếm — cứng nhắc bảo thủ, không biết hoàn cảnh đã đổi thay', literalNote: 'Đánh rơi kiếm xuống sông lại khắc dấu lên mạn thuyền đang chạy', example: '时代变了，再用老办法就是刻舟求剑。', synonyms: ['墨守成规', '拘泥不化'], antonyms: ['与时俱进', '随机应变'], collocations: ['无异于刻舟求剑'] },
    '拔苗助长': { pinyin: 'bá miáo zhù zhǎng', hanViet: 'Bạt miêu trợ trưởng', viMeaning: 'Nhổ mạ giúp lúa lớn — nóng vội đốt cháy giai đoạn gây phản tác dụng', literalNote: 'Kéo mầm lúa lên cho cao khiến cả ruộng lúa chết khô', example: '教育孩子要循序渐进，不可拔苗助长。', synonyms: ['急于求成', '欲速不达'], antonyms: ['循序渐进', '水到渠成'], collocations: ['切忌拔苗助长'] },
    '狐假虎威': { pinyin: 'hú jiǎ hǔ wēi', hanViet: 'Hồ giả hổ uy', viMeaning: 'Cáo mượn oai hùm — dựa hơi kẻ quyền thế để hống hách', literalNote: 'Cáo đi trước hổ khiến muôn thú sợ hãi tưởng sợ cáo', example: '他不过是仗着上司的权势狐假虎威罢了。', synonyms: ['仗势欺人', '狗仗人势'], antonyms: ['德高望重'], collocations: ['只会狐假虎威'] },
    '画龙点睛': { pinyin: 'huà lóng diǎn jīng', hanViet: 'Họa long điểm tinh', viMeaning: 'Vẽ rồng điểm mắt — thêm chi tiết đắt giá làm toàn bộ tác phẩm bừng sáng', literalNote: 'Điển tích Trương Tăng Do vẽ rồng chấm mắt khiến rồng bay lên trời', example: '结尾的反转起到了画龙点睛的效果。', synonyms: ['点石成金', '恰到好处'], antonyms: ['画蛇添足', '弄巧成拙'], collocations: ['画龙点睛之笔'] },
    '胸有成竹': { pinyin: 'xiōng yǒu chéng zhú', hanViet: 'Hung hữu thành trúc', viMeaning: 'Đã có tính toán nắm chắc phần thắng trong lòng trước khi hành động', literalNote: 'Trước khi vẽ tre, dáng cây tre đã hiện rõ trọn vẹn trong tâm trí', example: '面对记者的刁难，他显得胸有成竹。', synonyms: ['成竹在胸', '稳操胜券'], antonyms: ['手足无措', '心神不定'], collocations: ['一副胸有成竹的样子'] },
    '脱颖而出': { pinyin: 'tuō yǐng ér chū', hanViet: 'Thoát dĩnh nhi xuất', viMeaning: 'Tài năng xuất chúng nổi bật hẳn lên giữa số đông', literalNote: 'Mũi dùi nhọn (颖) xuyên qua túi vải lộ hẳn ra ngoài', example: '这部推理小说在众多作品中脱颖而出。', synonyms: ['出类拔萃', '崭露头角'], antonyms: ['默默无闻', '相形见绌'], collocations: ['在竞争中脱颖而出'] },
    '实事求是': { pinyin: 'shí shì qiú shì', hanViet: 'Thực sự cầu thị', viMeaning: 'Tôn trọng sự thật khách quan, làm việc thực chất đúng đắn', literalNote: 'Dựa vào sự việc thực tế để tìm ra chân lý', example: '调查案件必须坚持实事求是的原则。', synonyms: ['脚踏实地', '求真务实'], antonyms: ['弄虚作假', '纸上谈兵'], collocations: ['坚持实事求是'] },
    '入乡随俗': { pinyin: 'rù xiāng suí sú', hanViet: 'Nhập hương tùy tục', viMeaning: 'Nhập gia tùy tục — đến nơi nào thì tôn trọng phong tục nơi đó', literalNote: 'Vào làng quê nào thì theo tập tục ở đó', example: '到了新的国家，我们应当入乡随俗。', synonyms: ['随遇而安'], antonyms: ['特立独行', '格格不入'], collocations: ['懂得入乡随俗'] },
    '莫名其妙': { pinyin: 'mò míng qí miào', hanViet: 'Mạc danh kỳ diệu', viMeaning: 'Khó hiểu, kỳ quặc chẳng rõ đầu đuôi nguyên do', literalNote: 'Không thể gọi tên hay giải thích được sự kỳ lạ đó', example: '他今天莫名其妙地发了一通火。', synonyms: ['不可思议', '百思不解'], antonyms: ['一清二楚', '一目了然'], collocations: ['感到莫名其妙'] },
    '一丝不苟': { pinyin: 'yī sī bù gǒu', hanViet: 'Nhất ti bất cẩu', viMeaning: 'Cẩn thận tỉ mỉ từng chút một, không hề cẩu thả', literalNote: 'Dù chỉ một sợi tơ nhỏ cũng không làm qua loa', example: '法医工作要求一丝不苟，容不得半点差错。', synonyms: ['精益求精', '谨小慎微'], antonyms: ['马马虎虎', '粗心大意'], collocations: ['工作一丝不苟'] },
    '迫不及待': { pinyin: 'pò bù jí dài', hanViet: 'Bách bất cập đãi', viMeaning: 'Nóng lòng không thể chờ đợi thêm được nữa', literalNote: 'Gấp gáp đến mức không đợi kịp', example: '我迫不及待想看下一集的故事。', synonyms: ['急不可耐', '心急如焚'], antonyms: ['不慌不忙', '从容不迫'], collocations: ['迫不及待地打开'] },
    '喜出望外': { pinyin: 'xǐ chū wàng wài', hanViet: 'Hỉ xuất vọng ngoại', viMeaning: 'Mừng rỡ bất ngờ vượt ngoài mong đợi', literalNote: 'Niềm vui đến vượt quá sự trông đợi ban đầu', example: '意外收到老友的来信，她喜出望外。', synonyms: ['大喜过望', '欣喜若狂'], antonyms: ['大失所望', '悲痛欲绝'], collocations: ['令她喜出望外'] },
    '口是心非': { pinyin: 'kǒu shì xīn fēi', hanViet: 'Khẩu thị tâm phi', viMeaning: 'Ngoài miệng nói một đằng, trong lòng nghĩ một nẻo', literalNote: 'Miệng nói phải nhưng lòng nghĩ trái', example: '他嘴上说不在乎，其实只是口是心非。', synonyms: ['言不由衷', '表里不一'], antonyms: ['心口如一', '表里如一'], collocations: ['真是口是心非'] },
    '落井下石': { pinyin: 'luò jǐng xià shí', hanViet: 'Lạc tỉnh hạ thạch', viMeaning: 'Thừa nước đục thả câu, hại thêm người đang sa cơ lỡ vận', literalNote: 'Thấy người rơi xuống giếng không cứu mà còn ném đá theo', example: '朋友有难时怎能落井下石？', synonyms: ['雪上加霜', '乘人之危'], antonyms: ['雪中送炭', '扶危济困'], collocations: ['绝不落井下石'] },
    '无微不至': { pinyin: 'wú wēi bù zhì', hanViet: 'Vô vi bất chí', viMeaning: 'Quan tâm chăm sóc chu đáo đến từng chi tiết nhỏ nhất', literalNote: 'Không có điểm nhỏ nào mà không chăm lo tới', example: '她对生病的母亲照顾得无微不至。', synonyms: ['体贴入微', '关怀备至'], antonyms: ['漠不关心', '置之不理'], collocations: ['关怀无微不至'] },
    '同甘共苦': { pinyin: 'tóng gān gòng kǔ', hanViet: 'Đồng cam cộng khổ', viMeaning: 'Cùng chia ngọt sẻ bùi, sát cánh lúc sướng cũng như lúc khổ', literalNote: 'Cùng hưởng vị ngọt (甘) và chịu nỗi đắng (苦)', example: '这对夫妻携手同甘共苦了三十年。', synonyms: ['患难与共', '生死相依'], antonyms: ['同床异梦', '大难临头各自飞'], collocations: ['一起同甘共苦'] },
    '惊弓之鸟': { pinyin: 'jīng gōng zhī niǎo', hanViet: 'Kinh cung chi điểu', viMeaning: 'Chim sợ cành cong — từng gặp nạn nên hơi động đã hoảng sợ', literalNote: 'Con chim từng trúng tên nên chỉ nghe tiếng dây cung đã giật mình rơi xuống', example: '经历过那场骗局后，他成了惊弓之鸟。', synonyms: ['草木皆兵', '杯弓蛇影'], antonyms: ['镇定自若', '处变不惊'], collocations: ['如同惊弓之鸟'] },
    '名副其实': { pinyin: 'míng fù qí shí', hanViet: 'Danh phó kỳ thực', viMeaning: 'Danh xứng với thực, hoàn toàn xứng đáng với danh tiếng', literalNote: 'Tên gọi hoàn toàn khớp với thực chất bên trong', example: '她是一位名副其实的推理大师。', synonyms: ['货真价实', '实至名归'], antonyms: ['名不副实', '徒有虚名'], collocations: ['名副其实的冠军'] },
  };

  // ==================== CURATED WORD COLLOCATIONS (High-frequency English & Vietnamese) ====================
  const WORD_COLLOCATIONS_EN = {
    decision: ['make a decision', 'reach a decision', 'tough decision', 'final decision', 'life-changing decision'],
    break: ['break the news', 'break a habit', 'break the silence', 'take a break', 'break the law'],
    time: ['spend time', 'waste time', 'save time', 'run out of time', 'in the nick of time'],
    chance: ['take a chance', 'second chance', 'slim chance', 'stand a chance', 'by chance'],
    mistake: ['make a mistake', 'costly mistake', 'fatal mistake', 'learn from a mistake', 'by mistake'],
    secret: ['keep a secret', 'reveal a secret', 'dark secret', 'open secret', 'share a secret'],
    clue: ['follow a clue', 'crucial clue', 'vital clue', 'miss a clue', 'uncover a clue'],
    evidence: ['hard evidence', 'gather evidence', 'destroy evidence', 'lack of evidence', 'conclusive evidence'],
    truth: ['tell the truth', 'hide the truth', 'face the truth', 'uncover the truth', 'the naked truth'],
    doubt: ['beyond a shadow of a doubt', 'cast doubt on', 'have doubts', 'reasonable doubt', 'without a doubt'],
    risk: ['take a risk', 'run the risk', 'calculated risk', 'at risk', 'high risk'],
    effort: ['make an effort', 'worth the effort', 'joint effort', 'vain effort', 'spare no effort'],
    attention: ['pay attention', 'attract attention', 'undivided attention', 'draw attention to', 'catch attention'],
    pressure: ['under pressure', 'peer pressure', 'relieve pressure', 'put pressure on', 'crack under pressure'],
    memory: ['vivid memory', 'fade from memory', 'jog someone’s memory', 'short-term memory', 'in memory of'],
    promise: ['keep a promise', 'break a promise', 'make a promise', 'empty promise', 'solemn promise'],
    crime: ['commit a crime', 'solve a crime', 'crime scene', 'violent crime', 'organized crime'],
    murder: ['commit murder', 'cold-blooded murder', 'murder weapon', 'murder suspect', 'get away with murder'],
    suspect: ['prime suspect', 'question a suspect', 'rule out a suspect', 'arrest a suspect', 'suspicious behavior'],
    trust: ['earn trust', 'betray trust', 'blind trust', 'build trust', 'put trust in'],
    habit: ['break a habit', 'kick a habit', 'form a habit', 'force of habit', 'bad habit'],
    dream: ['chase a dream', 'vivid dream', 'shattered dream', 'come true', 'daydream'],
    fear: ['overcome fear', 'deep-seated fear', 'paralyzed by fear', 'strike fear into', 'face one’s fears'],
    hope: ['lose hope', 'glimmer of hope', 'false hope', 'hold out hope', 'pin hopes on'],
    love: ['fall in love', 'unconditional love', 'love at first sight', 'first love', 'deeply in love'],
    idea: ['bright idea', 'come up with an idea', 'vague idea', 'have no idea', 'reject an idea'],
    plan: ['stick to the plan', 'backup plan', 'master plan', 'hatched a plan', 'go according to plan'],
    power: ['abuse of power', 'come to power', 'willpower', 'stay in power', 'absolute power'],
    silence: ['dead silence', 'break the silence', 'awkward silence', 'wall of silence', 'keep silent'],
    sense: ['make sense', 'common sense', 'sixth sense', 'sense of humor', 'lose one’s sense of'],
  };

  function detectQueryScript(raw) {
    const s = String(raw || '').trim();
    if (!s) return 'en';
    if (HANZI_RE.test(s)) return 'zh';
    if (VI_DIACRITIC_RE.test(s)) return 'vi';
    const toks = s.toLowerCase().split(/\s+/).filter(Boolean);
    if (toks.length >= 2 && toks.filter((t) => VI_COMMON_ASCII_WORDS.has(t)).length >= 2) {
      return 'vi';
    }
    return 'en';
  }

  /**
   * Resolves requested mode ('auto' | 'en-vi' | 'zh-vi' | 'vi-zh' | 'vi-en')
   * into concrete { mode, sl, tl, label }.
   */
  function resolveDictMode(query, requestedMode = 'auto') {
    const script = detectQueryScript(query);
    const req = String(requestedMode || 'auto').toLowerCase();

    if (req === 'en-vi') {
      return { mode: 'en-vi', sl: 'en', tl: 'vi', script, label: 'Anh – Việt' };
    }
    if (req === 'zh-vi') {
      return { mode: 'zh-vi', sl: 'zh-CN', tl: 'vi', script, label: 'Trung – Việt' };
    }
    if (req === 'vi-zh') {
      if (script === 'zh') {
        return { mode: 'zh-vi', sl: 'zh-CN', tl: 'vi', script, label: 'Trung – Việt' };
      }
      return { mode: 'vi-zh', sl: 'vi', tl: 'zh-CN', script, label: 'Việt – Trung' };
    }
    if (req === 'vi-en') {
      return { mode: 'vi-en', sl: 'vi', tl: 'en', script, label: 'Việt – Anh' };
    }

    // Auto detection
    if (script === 'zh') {
      return { mode: 'zh-vi', sl: 'zh-CN', tl: 'vi', script, label: 'Trung – Việt' };
    }
    if (script === 'vi') {
      return { mode: 'vi-zh', sl: 'vi', tl: 'zh-CN', script, label: 'Việt – Trung' };
    }
    return { mode: 'en-vi', sl: 'en', tl: 'vi', script, label: 'Anh – Việt' };
  }

  function lemmatizeEnglishVerb(word) {
    const w = String(word || '').toLowerCase().replace(/^['’]+|['’]+$/g, '');
    if (!w) return [];
    const out = [w];
    if (IRREGULAR_VERBS[w]) out.unshift(IRREGULAR_VERBS[w]);
    if (w.endsWith('ies') && w.length > 4) out.push(w.slice(0, -3) + 'y');
    if (w.endsWith('ied') && w.length > 4) out.push(w.slice(0, -3) + 'y');
    if (w.endsWith('ing') && w.length > 5) {
      const stem = w.slice(0, -3);
      out.push(stem);
      out.push(stem + 'e');
      if (stem.length >= 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
        out.push(stem.slice(0, -1));
      }
    }
    if (w.endsWith('ed') && w.length > 4) {
      const stem = w.slice(0, -2);
      out.push(stem);
      out.push(w.slice(0, -1));
      if (stem.length >= 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
        out.push(stem.slice(0, -1));
      }
    }
    if (w.endsWith('es') && w.length > 4) out.push(w.slice(0, -2));
    if (w.endsWith('s') && w.length > 3 && !w.endsWith('ss')) out.push(w.slice(0, -1));
    return Array.from(new Set(out));
  }

  function normalizeEnglishPhraseTokens(raw) {
    return String(raw || '')
      .replace(/[\u2018\u2019`]/g, "'")
      .toLowerCase()
      .replace(/[^a-z'\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);
  }

  function makePackagedEntry(type, badge, canonical, arr, extra = {}) {
    return {
      isExpression: true,
      type, // 'idiom' | 'phrasal_verb' | 'collocation' | 'chinese_idiom' | 'phrase'
      badge,
      canonical,
      viMeaning: arr[0] || '',
      literalNote: arr[1] || '',
      example: arr[2] || '',
      synonyms: Array.isArray(arr[3]) ? arr[3] : [],
      antonyms: Array.isArray(arr[4]) ? arr[4] : [],
      collocations: Array.isArray(arr[5]) ? arr[5] : [],
      confidence: extra.confidence || 'exact',
      ...extra,
    };
  }

  /**
   * Analyzes whether a selected word or multi-word span is an:
   * - English Phrasal Verb (including inflected & separable forms like "turned it down")
   * - English Idiom (including pronoun/possessive variants like "bit her tongue", "hates his guts")
   * - English Fixed Expression / Collocation
   * - Chinese Chengyu / Idiom (成语)
   * - Ordinary multi-word phrase (explicitly flagged so users know it's NOT an idiom/phrasal verb!)
   */
  function analyzeExpression(rawQuery, scriptHint = null) {
    const cleaned = String(rawQuery || '').replace(/\s+/g, ' ').trim();
    if (!cleaned) return null;
    const script = scriptHint || detectQueryScript(cleaned);

    // 1. Chinese Hanzi Idiom (成语) check
    if (script === 'zh') {
      const hanziOnly = cleaned.replace(/[^\u4e00-\u9fff\u3400-\u4dbf]/g, '');
      if (CHINESE_IDIOMS[hanziOnly]) {
        const it = CHINESE_IDIOMS[hanziOnly];
        return {
          isExpression: true,
          type: 'chinese_idiom',
          badge: 'Thành ngữ Trung Quốc · 成语',
          canonical: hanziOnly,
          pinyin: it.pinyin,
          hanViet: it.hanViet,
          viMeaning: it.viMeaning,
          literalNote: it.literalNote,
          example: it.example,
          synonyms: it.synonyms || [],
          antonyms: it.antonyms || [],
          collocations: it.collocations || [],
          confidence: 'exact',
        };
      }
      // Substring Chengyu detection if user swiped a slightly wider Chinese phrase
      for (const [key, it] of Object.entries(CHINESE_IDIOMS)) {
        if (hanziOnly.includes(key)) {
          return {
            isExpression: true,
            type: 'chinese_idiom',
            badge: 'Chứa thành ngữ Trung · 成语',
            canonical: key,
            pinyin: it.pinyin,
            hanViet: it.hanViet,
            viMeaning: it.viMeaning,
            literalNote: it.literalNote,
            example: it.example,
            synonyms: it.synonyms || [],
            antonyms: it.antonyms || [],
            collocations: it.collocations || [],
            confidence: 'contained',
          };
        }
      }
      if (/^[\u4e00-\u9fff]{4}$/.test(hanziOnly)) {
        return {
          isExpression: true,
          type: 'chinese_idiom_candidate',
          badge: 'Cụm 4 chữ / Thành ngữ Trung (成语)',
          canonical: hanziOnly,
          viMeaning: '',
          literalNote: 'Cấu trúc 4 chữ Hán đặc trưng (thường là thành ngữ 成语 hoặc quán dụng ngữ cố định).',
          example: '',
          synonyms: [],
          antonyms: [],
          collocations: [],
          confidence: 'heuristic',
        };
      }
      if (hanziOnly.length >= 2) {
        return {
          isExpression: false,
          type: 'phrase',
          badge: 'Từ ghép / Cụm từ tiếng Trung',
          canonical: hanziOnly,
          viMeaning: '',
          literalNote: '',
          example: '',
          synonyms: [],
          antonyms: [],
          collocations: [],
          confidence: 'none',
        };
      }
      return null;
    }

    // 2. English multi-word expression analysis
    if (script !== 'en') {
      const words = cleaned.split(/\s+/).filter(Boolean);
      if (words.length >= 2) {
        return {
          isExpression: false,
          type: 'phrase',
          badge: 'Cụm từ tiếng Việt',
          canonical: cleaned,
          viMeaning: '',
          literalNote: '',
          example: '',
          synonyms: [],
          antonyms: [],
          collocations: [],
          confidence: 'none',
        };
      }
      return null;
    }

    const tokens = normalizeEnglishPhraseTokens(cleaned);
    if (tokens.length < 2) return null;

    const joined = tokens.join(' ');

    // 2A. Exact match against Idioms, Phrasal Verbs, and Fixed Expressions
    if (ENGLISH_IDIOMS[joined]) {
      return makePackagedEntry('idiom', 'Idiom · Thành ngữ', joined, ENGLISH_IDIOMS[joined]);
    }
    if (PHRASAL_VERBS[joined]) {
      return makePackagedEntry('phrasal_verb', 'Phrasal Verb · Cụm động từ', joined, PHRASAL_VERBS[joined]);
    }
    if (FIXED_EXPRESSIONS[joined]) {
      return makePackagedEntry('collocation', 'Cụm từ cố định · Collocation', joined, FIXED_EXPRESSIONS[joined]);
    }

    // 2B. Lemmatized first verb + rest (e.g. "gave up" -> "give up", "looking forward to" -> "look forward to", "bit the bullet" -> "bite the bullet")
    const firstLemmas = lemmatizeEnglishVerb(tokens[0]);
    const tail = tokens.slice(1).join(' ');

    // Also normalize possessive/pronoun slots ("bit her tongue" -> "bite one's tongue", "hates his guts" -> "hate someone's guts", "pulling my leg" -> "pull someone's leg")
    const buildSlotVariants = (toks) => {
      const variants = new Set([toks.join(' ')]);
      const replacedOne = toks.map((t, idx) => (idx > 0 && POSSESSIVE_SLOTS.has(t) ? "one's" : t)).join(' ');
      const replacedSomeone = toks.map((t, idx) => (idx > 0 && (POSSESSIVE_SLOTS.has(t) || t.endsWith("'s")) ? "someone's" : t)).join(' ');
      const replacedObj = toks.map((t, idx) => (idx > 0 && OBJECT_PRONOUNS.has(t) ? 'someone' : t)).join(' ');
      variants.add(replacedOne);
      variants.add(replacedSomeone);
      variants.add(replacedObj);
      // Strip optional leading "a/the" ("the last straw" / "last straw", "a piece of cake" / "piece of cake")
      if (toks[0] === 'a' || toks[0] === 'an' || toks[0] === 'the') {
        variants.add(toks.slice(1).join(' '));
      } else {
        variants.add(`a ${toks.join(' ')}`);
        variants.add(`the ${toks.join(' ')}`);
      }
      return Array.from(variants);
    };

    for (const lemma of firstLemmas) {
      const reToks = [lemma, ...tokens.slice(1)];
      for (const cand of buildSlotVariants(reToks)) {
        if (ENGLISH_IDIOMS[cand]) {
          return makePackagedEntry('idiom', 'Idiom · Thành ngữ', cand, ENGLISH_IDIOMS[cand]);
        }
        if (PHRASAL_VERBS[cand]) {
          return makePackagedEntry('phrasal_verb', 'Phrasal Verb · Cụm động từ', cand, PHRASAL_VERBS[cand]);
        }
        if (FIXED_EXPRESSIONS[cand]) {
          return makePackagedEntry('collocation', 'Cụm từ cố định · Collocation', cand, FIXED_EXPRESSIONS[cand]);
        }
      }
    }

    // 2C. Separable Phrasal Verb detection! (e.g. "turn it down" -> "turn down", "figure this out" -> "figure out", "put the meeting off" -> "put off")
    if (tokens.length >= 3 && tokens.length <= 5) {
      const lastTok = tokens[tokens.length - 1];
      const lastTwo = `${tokens[tokens.length - 2]} ${lastTok}`;
      for (const lemma of firstLemmas) {
        // Check 3-word phrasal verb split: Verb + obj + particle1 + particle2 (rare, e.g. "put him up to")
        if (tokens.length >= 4 && PHRASAL_VERBS[`${lemma} ${lastTwo}`]) {
          const canon = `${lemma} ${lastTwo}`;
          return makePackagedEntry('phrasal_verb', 'Phrasal Verb · Cụm động từ (tách tân ngữ)', canon, PHRASAL_VERBS[canon], {
            separableNote: `Dạng tách có tân ngữ ở giữa: “${cleaned}” → gốc “${canon}”`,
          });
        }
        // Check 2-word separable phrasal verb: Verb + [pronoun / 1-2 word object] + particle
        if (PHRASAL_VERBS[`${lemma} ${lastTok}`]) {
          const middle = tokens.slice(1, -1);
          const middleLooksLikeObj =
            middle.length === 1 ||
            (middle.length === 2 && (['the', 'a', 'an', 'this', 'that', 'my', 'his', 'her', 'our', 'their', 'your'].includes(middle[0]) || OBJECT_PRONOUNS.has(middle[0])));
          if (middleLooksLikeObj) {
            const canon = `${lemma} ${lastTok}`;
            return makePackagedEntry('phrasal_verb', 'Phrasal Verb · Cụm động từ (tách tân ngữ)', canon, PHRASAL_VERBS[canon], {
              separableNote: `Dạng tách tân ngữ “${middle.join(' ')}” ở giữa → động từ gốc “${canon}”`,
            });
          }
        }
      }
    }

    // 2D. Contained idiom / phrasal verb inside a slightly longer selected span (e.g. "he gave up hope" -> contains "give up")
    if (tokens.length >= 3 && tokens.length <= 8) {
      for (let start = 0; start < tokens.length - 1; start++) {
        const subLemmas = lemmatizeEnglishVerb(tokens[start]);
        for (let len = Math.min(6, tokens.length - start); len >= 2; len--) {
          const slice = tokens.slice(start, start + len);
          for (const sl of subLemmas) {
            const candToks = [sl, ...slice.slice(1)];
            for (const cand of buildSlotVariants(candToks)) {
              if (ENGLISH_IDIOMS[cand]) {
                return makePackagedEntry('idiom', 'Chứa Idiom · Thành ngữ', cand, ENGLISH_IDIOMS[cand], {
                  confidence: 'contained',
                });
              }
              if (len >= 2 && len <= 3 && PHRASAL_VERBS[cand]) {
                return makePackagedEntry('phrasal_verb', 'Chứa Phrasal Verb · Cụm động từ', cand, PHRASAL_VERBS[cand], {
                  confidence: 'contained',
                });
              }
              if (len >= 3 && FIXED_EXPRESSIONS[cand]) {
                return makePackagedEntry('collocation', 'Chứa Cụm từ cố định', cand, FIXED_EXPRESSIONS[cand], {
                  confidence: 'contained',
                });
              }
            }
          }
        }
      }
    }

    // 2E. Structural Heuristic Phrasal Verb Detector (catches uncurated phrasal verbs like "fess up", "zoned out", "bottled up", "zero in on")
    if (tokens.length === 2 || tokens.length === 3) {
      const baseVerb = firstLemmas.find((l) => COMMON_PHRASAL_BASE_VERBS.has(l));
      if (baseVerb) {
        if (tokens.length === 2 && CORE_PARTICLES_STRICT.has(tokens[1])) {
          const canon = `${baseVerb} ${tokens[1]}`;
          return {
            isExpression: true,
            type: 'phrasal_verb',
            badge: 'Phrasal Verb · Cụm động từ',
            canonical: canon,
            viMeaning: '',
            literalNote: `Cấu trúc cụm động từ: động từ “${baseVerb}” + tiểu từ “${tokens[1]}” (nghĩa thường mở rộng so với nghĩa gốc).`,
            example: '',
            synonyms: [],
            antonyms: [],
            collocations: [],
            confidence: 'heuristic',
          };
        }
        if (
          tokens.length === 3 &&
          ((CORE_PARTICLES_STRICT.has(tokens[1]) && PHRASAL_PARTICLES.has(tokens[2])) ||
            (OBJECT_PRONOUNS.has(tokens[1]) && CORE_PARTICLES_STRICT.has(tokens[2])))
        ) {
          const isSplit = OBJECT_PRONOUNS.has(tokens[1]);
          const canon = isSplit ? `${baseVerb} ${tokens[2]}` : `${baseVerb} ${tokens[1]} ${tokens[2]}`;
          return {
            isExpression: true,
            type: 'phrasal_verb',
            badge: isSplit ? 'Phrasal Verb · Cụm động từ (tách tân ngữ)' : 'Phrasal Verb · Cụm động từ',
            canonical: canon,
            viMeaning: '',
            literalNote: isSplit
              ? `Cụm động từ tách tân ngữ “${tokens[1]}” ở giữa → dạng gốc “${canon}”.`
              : `Cụm động từ 3 thành phần: “${baseVerb}” + “${tokens[1]}” + “${tokens[2]}”.`,
            example: '',
            synonyms: [],
            antonyms: [],
            collocations: [],
            confidence: 'heuristic',
          };
        }
      }
    }

    // 2F. Ordinary multi-word phrase (clearly tell user it is NOT a fixed idiom or phrasal verb)
    return {
      isExpression: false,
      type: 'phrase',
      badge: 'Cụm từ thông thường',
      canonical: cleaned,
      viMeaning: '',
      literalNote: 'Không phải thành ngữ (Idiom) hay cụm động từ cố định (Phrasal Verb) — dịch trực tiếp theo ngữ cảnh.',
      example: '',
      synonyms: [],
      antonyms: [],
      collocations: [],
      confidence: 'none',
    };
  }

  function getCuratedWordCollocations(word) {
    const key = String(word || '').toLowerCase().trim();
    if (!key) return [];
    if (WORD_COLLOCATIONS_EN[key]) return WORD_COLLOCATIONS_EN[key].slice();
    // Also surface any curated phrasal verb / fixed expression that starts with this verb!
    const derived = [];
    for (const pv of Object.keys(PHRASAL_VERBS)) {
      if (pv.startsWith(`${key} `) && derived.length < 6) {
        derived.push(pv);
      }
    }
    return derived;
  }

  /**
   * Builds clean, natural English collocations from Datamuse API word lists:
   * - jjb: adjectives that commonly precede a noun ("final decision", "heavy rain")
   * - jja: nouns commonly modified by an adjective ("deep breath", "heavy traffic")
   * - bga: frequent right-hand followers ("commit murder", "break silence")
   * - bgb: frequent left-hand words ("make decision", "pay attention")
   */
  function buildCollocationsFromDatamuse(word, { jjb = [], jja = [], bga = [], bgb = [], curated = [] } = {}) {
    const base = String(word || '').toLowerCase().trim();
    if (!base) return [];
    const seen = new Set();
    const out = [];

    const pushPhrase = (phrase) => {
      const clean = String(phrase || '').replace(/\s+/g, ' ').trim();
      if (!clean || clean.length < 4 || clean.length > 38) return;
      const k = clean.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push(clean);
    };

    for (const c of curated) pushPhrase(c);

    const isValidWord = (w) => {
      const t = String(w || '').toLowerCase().trim();
      return t.length >= 2 && /^[a-z][a-z'-]+$/.test(t) && !STOPWORDS.has(t) && t !== base;
    };

    for (const item of (jjb || []).slice(0, 6)) {
      if (isValidWord(item?.word)) pushPhrase(`${item.word} ${base}`);
      if (out.length >= 8) break;
    }
    for (const item of (jja || []).slice(0, 6)) {
      if (isValidWord(item?.word)) pushPhrase(`${base} ${item.word}`);
      if (out.length >= 8) break;
    }
    for (const item of (bgb || []).slice(0, 5)) {
      if (isValidWord(item?.word)) pushPhrase(`${item.word} ${base}`);
      if (out.length >= 8) break;
    }
    for (const item of (bga || []).slice(0, 5)) {
      if (isValidWord(item?.word)) pushPhrase(`${base} ${item.word}`);
      if (out.length >= 8) break;
    }

    return out.slice(0, 8);
  }

  function normalizeTextNfc(str) {
    const s = String(str || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    return typeof s.normalize === 'function' ? s.normalize('NFC') : s;
  }

  function cleanExampleText(raw) {
    let s = String(raw || '')
      .replace(/<\/?b>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s) return '';
    if (typeof s.normalize === 'function') s = s.normalize('NFC');
    return s;
  }

  function formatViSenseText(raw) {
    let s = normalizeTextNfc(raw);
    if (!s) return '';
    // Capitalize first letter cleanly without breaking acronyms
    s = s.charAt(0).toUpperCase() + s.slice(1);
    return s;
  }

  /**
   * Selects up to `maxSenses` distinct English senses balanced across parts of speech,
   * preferring senses that already have real usage examples, and pairing any remaining
   * senses with unused fallback examples (e.g. from Google Translate `dt=ex`).
   */
  function selectTopEnglishSenses(enMeanings = [], mdMeanings = [], fallbackExamples = [], maxSenses = 5) {
    const bucketsByPos = new Map();
    const seenDefKeys = new Set();

    const addGroup = (group) => {
      if (!group || !Array.isArray(group.definitions)) return;
      const pos = normalizeTextNfc(group.pos || group.posEn || '');
      const posKey = (group.posEn || pos || 'other').toLowerCase();
      if (!bucketsByPos.has(posKey)) bucketsByPos.set(posKey, []);
      const bucket = bucketsByPos.get(posKey);

      for (const d of group.definitions) {
        const def = normalizeTextNfc(d?.definition || '');
        if (!def) continue;
        const key = `${posKey}::${def.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 44)}`;
        if (seenDefKeys.has(key)) continue;
        seenDefKeys.add(key);
        bucket.push({
          pos,
          posEn: normalizeTextNfc(group.posEn || ''),
          enDefinition: def,
          example: cleanExampleText(d?.example || ''),
        });
      }
    };

    for (const m of enMeanings || []) addGroup(m);
    for (const m of mdMeanings || []) addGroup(m);

    // Within each POS bucket, prefer entries that have an example sentence first
    for (const list of bucketsByPos.values()) {
      list.sort((a, b) => Number(Boolean(b.example)) - Number(Boolean(a.example)));
    }

    // Round-robin across POS buckets so nouns, verbs, adjectives all get fair representation
    const selected = [];
    const queues = Array.from(bucketsByPos.values()).map((arr) => arr.slice());
    let addedInPass = true;
    while (selected.length < maxSenses && addedInPass) {
      addedInPass = false;
      for (const q of queues) {
        if (q.length && selected.length < maxSenses) {
          selected.push(q.shift());
          addedInPass = true;
        }
      }
    }

    // Fill missing examples from fallbackExamples (e.g. Google `dt=ex`)
    const usedEx = new Set(selected.map((s) => s.example.toLowerCase()).filter(Boolean));
    const poolEx = (fallbackExamples || [])
      .map(cleanExampleText)
      .filter((ex) => ex.length >= 8 && !usedEx.has(ex.toLowerCase()));

    for (const item of selected) {
      if (!item.example && poolEx.length) {
        const nextEx = poolEx.shift();
        if (nextEx) {
          item.example = nextEx;
          usedEx.add(nextEx.toLowerCase());
        }
      }
    }

    return selected;
  }

  /**
   * Builds canonical numbered Vietnamese senses with paired examples:
   *   1. Nghĩa tiếng Việt 1 + ví dụ
   *   2. Nghĩa tiếng Việt 2 + ví dụ
   * Works identically for pre-enriched schema v3 results, legacy v2 caches,
   * idioms/phrasal verbs, and vi-zh / zh-vi lookups.
   */
  function buildStructuredSenses(data = {}, { maxSenses = 5 } = {}) {
    const out = [];
    const seenMeaningKeys = new Set();
    const usedExamples = new Set();

    const poolExamples = (data.examples || [])
      .map(cleanExampleText)
      .filter((s) => s.length >= 6);

    const claimFallbackExample = () => {
      while (poolExamples.length) {
        const cand = poolExamples.shift();
        const k = cand.toLowerCase();
        if (!usedExamples.has(k)) {
          usedExamples.add(k);
          return cand;
        }
      }
      return '';
    };

    const pushSense = ({ pos = '', viMeaning = '', enDefinition = '', example = '', exampleVi = '', note = '' }) => {
      if (out.length >= maxSenses) return;
      const cleanVi = formatViSenseText(viMeaning);
      const cleanEn = normalizeTextNfc(enDefinition);
      const primary = cleanVi || cleanEn;
      if (!primary) return;
      const key = `${normalizeTextNfc(pos).toLowerCase()}::${primary.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 48)}`;
      if (seenMeaningKeys.has(key)) return;
      seenMeaningKeys.add(key);

      let cleanEx = cleanExampleText(example);
      if (cleanEx) {
        usedExamples.add(cleanEx.toLowerCase());
      } else {
        cleanEx = claimFallbackExample();
      }

      out.push({
        index: out.length + 1,
        pos: normalizeTextNfc(pos),
        viMeaning: cleanVi,
        enDefinition: cleanEn,
        example: cleanEx,
        exampleVi: normalizeTextNfc(exampleVi),
        note: normalizeTextNfc(note),
      });
    };

    const expr = data.expressionInfo || null;
    if (expr && expr.isExpression && expr.viMeaning) {
      const exprPos =
        expr.type === 'idiom' || expr.type === 'chinese_idiom'
          ? 'Thành ngữ'
          : expr.type === 'phrasal_verb'
          ? 'Cụm động từ'
          : expr.type === 'collocation'
          ? 'Cụm từ cố định'
          : '';
      pushSense({
        pos: exprPos,
        viMeaning: expr.viMeaning,
        example: expr.example || '',
        note: expr.separableNote || expr.literalNote || '',
      });
    }

    // 1. Pre-enriched Vietnamese senses (schema v3)
    if (Array.isArray(data.senses) && data.senses.length) {
      for (const s of data.senses) {
        pushSense({
          pos: s.pos || '',
          viMeaning: s.viMeaning || '',
          enDefinition: s.enDefinition || '',
          example: s.example || '',
          exampleVi: s.exampleVi || '',
          note: s.note || '',
        });
      }
    }

    // 2. Fallback from POS dictionary groups (`viDict`) when structured senses are empty
    if (out.length === 0 || (out.length === 1 && expr?.isExpression && Array.isArray(data.viDict) && data.viDict.length)) {
      for (const g of data.viDict || []) {
        const terms = (g?.terms || []).map(normalizeTextNfc).filter(Boolean).slice(0, 5);
        if (!terms.length) continue;
        // Skip duplicating exact same Vietnamese meaning already added from expressionInfo
        const joined = terms.join(', ');
        pushSense({
          pos: g.pos || '',
          viMeaning: joined,
          example: '',
        });
      }
    }

    // 3. Fallback from primary `viTranslation`
    if (out.length === 0 && data.viTranslation) {
      pushSense({
        pos: '',
        viMeaning: data.viTranslation,
        example: expr?.example || '',
        note: data.literalTranslation ? `Dịch sát chữ: ${data.literalTranslation}` : '',
      });
    }

    // 4. Last-resort fallback from `enMeanings` if no Vietnamese text was available at all
    if (out.length === 0 && Array.isArray(data.enMeanings) && data.enMeanings.length) {
      const top = selectTopEnglishSenses(data.enMeanings, [], poolExamples, maxSenses);
      for (const item of top) {
        pushSense({
          pos: item.pos,
          viMeaning: '',
          enDefinition: item.enDefinition,
          example: item.example,
        });
      }
    }

    // Re-index cleanly 1..N
    return out.map((item, idx) => ({ ...item, index: idx + 1 }));
  }

  return {
    DICT_SCHEMA_VERSION: 3,
    HANZI_RE,
    VI_DIACRITIC_RE,
    PHRASAL_VERBS,
    ENGLISH_IDIOMS,
    FIXED_EXPRESSIONS,
    CHINESE_IDIOMS,
    WORD_COLLOCATIONS_EN,
    detectQueryScript,
    resolveDictMode,
    lemmatizeEnglishVerb,
    analyzeExpression,
    getCuratedWordCollocations,
    buildCollocationsFromDatamuse,
    normalizeTextNfc,
    selectTopEnglishSenses,
    buildStructuredSenses,
  };
});

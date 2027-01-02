import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const meta = require('../public/js/metadata-enricher.js');
const gr = require('../lib/goodreads.js');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');

test('DTV eBook taxonomy accurately classifies Vietnamese genres and suppresses coarse umbrellas', () => {
  const cases = [
    {
      label: 'Tiên Hiệp (Đấu Phá Thương Khung / Thiên Tàm Thổ Đậu)',
      input: { title: 'Đấu Phá Thương Khung', author: 'Thiên Tàm Thổ Đậu', language: 'vi' },
      expect: ['Xianxia & Cultivation'],
      forbid: ['Fantasy'],
    },
    {
      label: 'Tiên Hiệp (Phàm Nhân Tu Tiên / Vong Ngữ)',
      input: { title: 'Phàm Nhân Tu Tiên', author: 'Vong Ngữ', language: 'vi' },
      expect: ['Xianxia & Cultivation'],
      forbid: ['Fantasy'],
    },
    {
      label: 'Kiếm Hiệp - Võ Hiệp (Thiên Long Bát Bộ / Kim Dung)',
      input: { title: 'Thiên Long Bát Bộ', author: 'Kim Dung', language: 'vi' },
      expect: ['Wuxia & Martial Arts'],
      forbid: ['Fantasy'],
    },
    {
      label: 'Đam Mỹ (Ma Đạo Tổ Sư / Mặc Hương Đồng Khứu)',
      input: { title: 'Ma Đạo Tổ Sư', author: 'Mặc Hương Đồng Khứu', language: 'vi' },
      expect: ['Danmei & BL'],
      forbid: ['Romance'],
    },
    {
      label: 'Ngôn Tình Cổ Đại & Xuyên Không (Bộ Bộ Kinh Tâm / Đồng Hoa)',
      input: { title: 'Bộ Bộ Kinh Tâm', author: 'Đồng Hoa', language: 'vi' },
      expect: ['Ancient Romance & Palace', 'Time-Slip & Rebirth'],
      forbid: ['Romance'],
    },
    {
      label: 'Ngôn Tình Hiện Đại (Bên Nhau Trọn Đời / Cố Mạn)',
      input: { title: 'Bên Nhau Trọn Đời', author: 'Cố Mạn', language: 'vi' },
      expect: ['Contemporary Romance'],
      forbid: ['Romance'],
    },
    {
      label: 'Trộm Mộ · Linh Dị (Đạo Mộ Bút Ký / Nam Phái Tam Thúc)',
      input: { title: 'Đạo Mộ Bút Ký', author: 'Nam Phái Tam Thúc', language: 'vi' },
      expect: ['Tomb Raiding & Occult'],
      forbid: ['Horror'],
    },
    {
      label: 'Võng Du · Vô Hạn Lưu (Toàn Chức Cao Thủ / Hồ Điệp Lam)',
      input: { title: 'Toàn Chức Cao Thủ', author: 'Hồ Điệp Lam', language: 'vi' },
      expect: ['LitRPG & Infinite Flow'],
      forbid: ['Fantasy'],
    },
    {
      label: 'Huyền Ảo · Dị Năng (Quỷ Bí Chi Chủ / Mực Thích Lặn Nước)',
      input: { title: 'Quỷ Bí Chi Chủ', author: 'Mực Thích Lặn Nước', language: 'vi' },
      expect: ['Xuanhuan & Superpowers'],
      forbid: ['Fantasy'],
    },
    {
      label: 'Đô Thị · Quan Trường (via Vietnamese description)',
      input: {
        title: 'Hầu Vệ Quan Lộ',
        author: 'Tiểu Kiều Lão Thụ',
        description: 'Một bộ tiểu thuyết đô thị - quan trường nổi tiếng khắc họa cuộc đấu trí chốn quan trường và chính trường đầy sóng gió.',
        language: 'vi',
      },
      expect: ['Urban & Officialdom'],
      forbid: [],
    },
    {
      label: 'Khoa Huyễn · Mạt Thế (via Vietnamese description)',
      input: {
        title: 'Mạt Thế Trọng Sinh Chi Dị Năng Giả',
        author: 'Unknown Author',
        description: 'Bối cảnh mạt thế đầy tang thi và tận thế sinh tồn, nhân vật chính thức tỉnh dị năng và điều khiển cơ giáp trong thế giới khoa huyễn.',
        language: 'vi',
      },
      expect: ['Khoa Huyen & Apocalypse'],
      forbid: ['Sci-Fi'],
    },
    {
      label: 'Văn Học Việt Nam (Số Đỏ / Vũ Trọng Phụng)',
      input: { title: 'Số Đỏ', author: 'Vũ Trọng Phụng', language: 'vi' },
      expect: ['Vietnamese Literature'],
      forbid: ['Classic & Literary Fiction'],
    },
    {
      label: 'Văn Học Việt Nam (Cánh Đồng Bất Tận / Nguyễn Ngọc Tư)',
      input: { title: 'Cánh Đồng Bất Tận', author: 'Nguyễn Ngọc Tư', language: 'vi' },
      expect: ['Vietnamese Literature'],
      forbid: ['Classic & Literary Fiction'],
    },
    {
      label: 'Tâm Linh · Phong Thủy (Muôn Kiếp Nhân Sinh / Nguyên Phong)',
      input: { title: 'Muôn Kiếp Nhân Sinh', author: 'Nguyên Phong', language: 'vi' },
      expect: ['Spirituality & Feng Shui'],
      forbid: [],
    },
    {
      label: 'Hài Hước, Thơ · Truyện Ngắn, Chiến Tranh, Giáo Dục via explicit DTV subjects',
      input: {
        title: 'Tuyển Tập Tác Phẩm',
        author: 'Nhiều Tác Giả',
        subjects: ['Hài hước', 'Truyện ngắn', 'Chiến tranh', 'Giáo dục'],
        language: 'vi',
      },
      expect: ['Humor & Satire', 'Poetry & Short Stories', 'War & Military', 'Education & Thinking'],
      forbid: [],
    },
  ];

  for (const tc of cases) {
    const res = meta.analyzeBookMetadata(tc.input);
    for (const exp of tc.expect) {
      assert.ok(
        res.genres.includes(exp),
        `[${tc.label}] Expected "${exp}" in [${res.genres.join(', ')}]`
      );
      const viLabel = meta.getGenreLabelVi(exp);
      assert.ok(viLabel && viLabel !== exp, `Expected Vietnamese display label for "${exp}", got "${viLabel}"`);
    }
    for (const bad of tc.forbid) {
      assert.ok(
        !res.genres.includes(bad),
        `[${tc.label}] Did not expect coarse umbrella "${bad}" alongside [${res.genres.join(', ')}]`
      );
    }

    // Re-analysis stability: feeding canonical genres back as subjects must preserve them (never dropped by noisyRe)
    const reRun = meta.analyzeBookMetadata({
      title: tc.input.title,
      author: tc.input.author,
      subjects: res.genres,
      language: 'vi',
    });
    for (const exp of tc.expect) {
      assert.ok(
        reRun.genres.includes(exp),
        `[${tc.label}] Re-analysis dropped "${exp}" -> [${reRun.genres.join(', ')}]`
      );
    }
  }
});

test('extractVietnameseIntroMetadata parses DTV eBook intro XHTML, strips watermarks, and extracts genres/author/blurb', () => {
  const sampleHtml = `
    <html><body>
      <h1>Đấu Phá Thương Khung</h1>
      <p>Tác giả: Thiên Tàm Thổ Đậu</p>
      <p>Thể loại: Tiên Hiệp, Huyền Huyễn, Dị Giới</p>
      <p>Nguồn: https://dtv-ebook.com.vn/dau-pha-thuong-khung.html</p>
      <h2>Văn án</h2>
      <p>Đấu Phá Thương Khung kể về hành trình nghịch thiên cải mệnh của Tiêu Viêm từ một thiên tài tu luyện bị mất đi đấu khí suốt ba năm, phải chịu đủ mọi khinh khi và bị từ hôn.</p>
      <p>Nhờ cơ duyên gặp được Dược Lão ẩn mình trong chiếc nhẫn cổ, chàng từng bước luyện đan dược, thu phục dị hỏa và vươn lên đỉnh cao Đấu Đế giữa đại lục rộng lớn.</p>
      <p>Chúc các bạn đọc truyện vui vẻ tại dtv-ebook.com.vn!</p>
      <p>Chương 1: Vẫn Lạc Thiên Tài</p>
    </body></html>
  `;

  const extracted = meta.extractVietnameseIntroMetadata(sampleHtml);
  assert.equal(extracted.author, 'Thiên Tàm Thổ Đậu');
  assert.ok(extracted.genres.includes('Xianxia & Cultivation'), `Expected Xianxia in [${extracted.genres.join(', ')}]`);
  assert.ok(extracted.genres.includes('Xuanhuan & Superpowers'), `Expected Xuanhuan in [${extracted.genres.join(', ')}]`);
  assert.ok(extracted.description.includes('Tiêu Viêm'));
  assert.ok(extracted.description.includes('Dược Lão'));
  assert.ok(!/dtv-ebook\.com\.vn/i.test(extracted.description), 'Watermark URL must be stripped');
  assert.ok(!/Chúc các bạn đọc/i.test(extracted.description), 'Footer greeting must be stripped');
  assert.ok(!/Chương 1:/i.test(extracted.description), 'Chapter 1 heading must stop blurb extraction');
});

test('Vietnamese helpers clean search titles and Goodreads scoreCandidate handles Pinyin vs Sino-Vietnamese authors', () => {
  assert.equal(meta.stripViDiacritics('Đấu Phá Thương Khung'), 'Dau Pha Thuong Khung');
  assert.equal(meta.isVietnameseBookMeta({ title: 'Bên Nhau Trọn Đời' }), true);
  assert.equal(meta.isVietnameseBookMeta({ title: 'The Lincoln Lawyer', language: 'en' }), false);
  assert.equal(meta.cleanVietnameseSearchTitle('Đấu Phá Thương Khung [Full] (DTV-eBook) - Tập 1'), 'Đấu Phá Thương Khung');

  const svc = new gr.GoodreadsService(path.join(ROOT, 'data'));

  // Exact Vietnamese title with Pinyin author on Goodreads ("Gu Man" vs "Cố Mạn") must score high (> 55)
  const score1 = svc.scoreCandidate(
    {
      bookId: '16044808',
      title: 'Bên Nhau Trọn Đời',
      bookTitleBare: 'Bên Nhau Trọn Đời',
      author: { name: 'Gu Man' },
      ratingsCount: 1500,
    },
    'Bên Nhau Trọn Đời',
    'Cố Mạn'
  );
  assert.ok(score1 >= 55, `Expected high score for exact Vi title with Pinyin author, got ${score1}`);

  // Exact Vietnamese title with Pinyin author ("Tian Can Tu Dou" vs "Thiên Tàm Thổ Đậu")
  const score2 = svc.scoreCandidate(
    {
      bookId: '31393982',
      title: 'Đấu Phá Thương Khung',
      bookTitleBare: 'Đấu Phá Thương Khung',
      author: { name: 'Tian Can Tu Dou' },
      ratingsCount: 400,
    },
    'Đấu Phá Thương Khung',
    'Thiên Tàm Thổ Đậu'
  );
  assert.ok(score2 >= 55, `Expected high score for Đấu Phá Thương Khung, got ${score2}`);

  // Map DTV/Asian shelves via Goodreads mapper
  const grMapped = gr.mapGoodreadsGenres(['Fantasy', 'Xianxia', 'Danmei', 'Wuxia', 'Fiction']);
  assert.ok(grMapped.includes('Xianxia & Cultivation'));
  assert.ok(grMapped.includes('Danmei & BL'));
  assert.ok(grMapped.includes('Wuxia & Martial Arts'));
  assert.ok(!grMapped.includes('Fantasy'), 'Coarse Fantasy umbrella must be pruned when Xianxia/Wuxia present');
});

test('OTA version bumps and intro-page metadata hooks are wired across epub-engine, library, app, and sw', () => {
  assert.ok(meta.META_SCHEMA_VERSION >= 202701021, 'META_SCHEMA_VERSION must be >= 202701021');

  const swJs = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  const swMatch = swJs.match(/paperink-shell-v(\d+)/);
  assert.ok(swMatch && Number(swMatch[1]) >= 62, 'sw.js SHELL_CACHE must be >= paperink-shell-v62');

  const libJs = fs.readFileSync(path.join(ROOT, 'lib/library.js'), 'utf8');
  const idxMatch = libJs.match(/INDEX_VERSION\s*=\s*(\d+)/);
  assert.ok(idxMatch && Number(idxMatch[1]) >= 12, 'library.js INDEX_VERSION must be >= 12');
  assert.match(libJs, /extractVietnameseIntroMetadata/);

  const epubJs = fs.readFileSync(path.join(ROOT, 'public/js/epub-engine.js'), 'utf8');
  assert.match(epubJs, /extractVietnameseIntroMetadata/);
  assert.match(epubJs, /if\s*\(metaOnly\)\s*\{\s*return;\s*\}/);

  const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
  assert.match(appJs, /Wikipedia tiếng Việt/);
});

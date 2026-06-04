require('dotenv').config({ path: __dirname + '/.env' });
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Category = require('./models/Category');
const Story = require('./models/Story');
const Chapter = require('./models/Chapter');

const categories = [
  { name: 'Ngôn Tình', description: 'Truyện tình cảm, lãng mạn', order: 1 },
  { name: 'Tiểu Thuyết', description: 'Tiểu thuyết văn học', order: 2 },
  { name: 'Truyện Teen', description: 'Truyện cho tuổi teen', order: 3 },
  { name: 'Đô Thị', description: 'Truyện đô thị, cuộc sống hiện đại', order: 4 },
  { name: 'Khoa Huyễn', description: 'Khoa học viễn tưởng', order: 5 },
  { name: 'Huyền Huyễn', description: 'Huyền bí, kỳ ảo', order: 6 },
  { name: 'Võ Hiệp', description: 'Truyện võ hiệp, kiếm hiệp', order: 7 },
  { name: 'Lịch Sử', description: 'Truyện lịch sử', order: 8 },
  { name: 'Quân Sự', description: 'Truyện quân sự, chiến tranh', order: 9 },
  { name: 'Trinh Thám', description: 'Truyện trinh thám, phá án', order: 10 },
  { name: 'Kinh Dị', description: 'Truyện kinh dị, ma quái', order: 11 },
  { name: 'Cổ Đại', description: 'Truyện cổ đại, cung đình', order: 12 },
  { name: 'Xuyên Không', description: 'Truyện xuyên không, dị thế', order: 13 },
  { name: 'Đồng Nhân', description: 'Truyện fanfiction, đồng nhân', order: 14 },
];

// Using picsum.photos for reliable placeholder covers with consistent seeds
const sampleStories = [
  {
    title: 'Đặc Công Nữ Vương',
    author: 'Mặc Vũ',
    description: 'Cô là đặc công số một của tổ chức ám sát, xông pha chiến trường, không gì là không làm được. Xuyên không về cổ đại, cô trở thành nữ vương quyền lực nhất thiên hạ. Nhưng đường hoàng cung, ai mới là người đứng sau màn điều khiển tất cả?',
    status: 'completed',
    categories: ['Ngôn Tình', 'Cổ Đại'],
    featured: true,
    coverSeed: 'dac-cong-nu-vuong',
    rating: 4.7,
  },
  {
    title: 'Toàn Chức Pháp Sư',
    author: 'Loạn',
    description: 'Thế giới nơi phép thuật và võ thuật cùng tồn tại, một thiếu niên mồ côi từ nhỏ bắt đầu hành trình trở thành pháp sư vĩ đại nhất. Với khả năng triệu hồi độc đáo, anh sẽ đối mặt với bao nhiêu thử thách?',
    status: 'completed',
    categories: ['Huyền Huyễn', 'Võ Hiệp'],
    featured: true,
    coverSeed: 'toan-chuc-phap-su',
    rating: 4.8,
  },
  {
    title: 'Tinh Cẩm Dạ Hành',
    author: 'Hắc Sơn Lão Quỷ',
    description: 'Bầu trời đêm tối, tinh tinh lấp lánh. Một hành trình xuyên qua thời không, tìm kiếm chân tướng ẩn giấu trong bóng tối. Mỗi bước đi đều là bí ẩn, mỗi phát hiện đều dẫn đến bất ngờ.',
    status: 'ongoing',
    categories: ['Huyền Huyễn', 'Khoa Huyễn'],
    featured: true,
    coverSeed: 'tinh-cam-da-hanh',
    rating: 4.5,
  },
  {
    title: 'Thần Đích Chi Nữ',
    author: 'Châu Mộc',
    description: 'Cô được lựa chọn làm thần đích, mang trong mình sứ mệnh bảo hộ thế giới. Nhưng khi bóng tối đến, liệu cô có thể hoàn thành sứ mệnh hay sẽ gục ngã trước sức mạnh của hắc ám?',
    status: 'ongoing',
    categories: ['Ngôn Tình', 'Huyền Huyễn'],
    featured: true,
    coverSeed: 'than-dich-chi-nu',
    rating: 4.3,
  },
  {
    title: 'Mạt Thế Trùng Sinh',
    author: 'Lãnh Nguyệt',
    description: 'Ngày tận thế đến, zombie tràn lan. Cô gái trẻ trùng sinh về một tháng trước khi thảm họa xảy ra. Lần này, cô sẽ không để bi kịch lặp lại. Xây dựng căn cứ, thu phục dị năng, bảo vệ người thân - tất cả để sinh tồn!',
    status: 'ongoing',
    categories: ['Khoa Huyễn', 'Xuyên Không'],
    featured: true,
    coverSeed: 'mat-the-trung-sinh',
    rating: 4.6,
  },
  {
    title: 'Đế Vương Chi Lộ',
    author: 'Phong Thiên',
    description: 'Từ một hoàng tử bị khinh miệt, bước lên ngôi vương. Hành trình chinh phục thiên hạ, xây dựng đế chế vĩ đại. Mưu lược, dũng cảm, và ý chí sắt đá - đó là thứ tạo nên một đế vương chân chính.',
    status: 'completed',
    categories: ['Lịch Sử', 'Võ Hiệp'],
    featured: true,
    coverSeed: 'de-vuong-chi-lo',
    rating: 4.4,
  },
  {
    title: 'Ám Dạ Sát Thủ',
    author: 'Băng Tâm',
    description: 'Ban ngày cô là nữ sinh bình thường, ban đêm hóa thành sát thủ hàng đầu. Đôi thân phận, cuộc sống kép, và những bí mật không thể tiết lộ. Khi tình yêu đến, liệu cô có thể giữ được trái tim lạnh lẽo?',
    status: 'ongoing',
    categories: ['Trinh Thám', 'Ngôn Tình'],
    featured: false,
    coverSeed: 'am-da-sat-thu',
    rating: 4.2,
  },
  {
    title: 'Tiên Đạo Luyện Tâm',
    author: 'Vô Danh',
    description: 'Tu tiên chi đạo, luyện tâm vi tiên. Một phàm nhân bước vào con đường tu tiên, trải qua kiếp nạn, ngộ đạo, đột phá. Từ kẻ vô danh đến tiên tôn vạn giới, hành trình tu đạo vĩ đại bắt đầu.',
    status: 'ongoing',
    categories: ['Huyền Huyễn', 'Cổ Đại'],
    featured: false,
    coverSeed: 'tien-dao-luyen-tam',
    rating: 4.1,
  },
  {
    title: 'Học Đường Bá Vương',
    author: 'Tiểu Ngư',
    description: 'Chuyển trường về ngôi trường mới, anh chàng trông như học sinh ngoan nhưng lại là cao thủ võ thuật. Từ đó, cuộc sống học đường không còn bình yên. Những trận đấu, tình bạn, và tình yêu tuổi trẻ nở rộ.',
    status: 'ongoing',
    categories: ['Truyện Teen', 'Đô Thị'],
    featured: false,
    coverSeed: 'hoc-duong-ba-vuong',
    rating: 4.0,
  },
  {
    title: 'Ma Cung Huyết Ảnh',
    author: 'Hắc Dạ',
    description: 'Ngôi ma cung bí ẩn xuất hiện ở ngoại ô thành phố, mỗi đêm đều có người mất tích. Thám tử trẻ tuổi nhận điều tra, dần dần phát hiện chân tướng kinh hoàng ẩn sau bức màn máu...',
    status: 'completed',
    categories: ['Kinh Dị', 'Trinh Thám'],
    featured: false,
    coverSeed: 'ma-cung-huyet-anh',
    rating: 4.3,
  },
  {
    title: 'Vị Hôn Thê Chi Vương',
    author: 'Hoàng Phủ',
    description: 'Hôn ước từ nhỏ, nhưng vị hôn thê lại là thiên kim tiểu thư kiêu ngạo. Liệu chàng trai nghèo khó có thể chinh phục trái tim cô? Hay tất cả chỉ là một trò đùa của số phận?',
    status: 'ongoing',
    categories: ['Ngôn Tình', 'Đô Thị'],
    featured: true,
    coverSeed: 'vi-hon-the-chi-vuong',
    rating: 4.5,
  },
  {
    title: 'Chiến Thần Giáng Thế',
    author: 'Long Hổ',
    description: 'Chiến thần ngũ tinh trở về, hóa thành binh vương đô thị. Bảo vệ bạn bè, trừng trị ác nhân, xây dựng đế chế. Một hành trình từ đáy sâu vực thẳm bước lên đỉnh vinh quang.',
    status: 'ongoing',
    categories: ['Đô Thị', 'Quân Sự'],
    featured: false,
    coverSeed: 'chien-than-giang-the',
    rating: 4.1,
  },
  {
    title: 'Sủng Phi Độc Chiếm',
    author: 'Tịch Mặc',
    description: 'Xuyên thành phi tần thấp nhất hậu cung, cô định sống qua ngày. Nhưng Vương Gia lạnh lùng nhất lại sủng ái cô đến mức toàn hậu cung ghen tị. Sủng thì sủng — nhưng tại sao?',
    status: 'ongoing',
    categories: ['Ngôn Tình', 'Cổ Đại'],
    featured: true,
    coverSeed: 'sung-phi-doc-chiem',
    rating: 4.6,
  },
  {
    title: 'Tổng Tài Ác Ma Xin Vợ Yêu',
    author: 'Họa Tích',
    description: 'Anh là ác ma trong giới kinh doanh, cô là tiểu thư nhà họ Sở sa cơ. Cuộc hôn nhân sắp đặt biến thành chiến trường, nhưng kẻ ác ma nhất lại là người yếu đuối nhất khi yêu.',
    status: 'completed',
    categories: ['Ngôn Tình', 'Đô Thị'],
    featured: true,
    coverSeed: 'tong-tai-ac-ma',
    rating: 4.4,
  },
  {
    title: 'Hoàng Hậu Băng Giá',
    author: 'Vân Chỉ Y',
    description: 'Xuyên không về triều đại hư cấu, cô trở thành Hoàng Hậu băng giá — người mà Hoàng Đế vừa ghét vừa khao khát. Giữa cung đình đầy mưu mô, hai trái tim dần tìm đến nhau qua máu và lửa.',
    status: 'ongoing',
    categories: ['Ngôn Tình', 'Xuyên Không'],
    featured: true,
    coverSeed: 'hoang-hau-bang-gia',
    rating: 4.7,
  },
  {
    title: 'Hắc Đạo Vương Phi',
    author: 'Mặc Khanh',
    description: 'Cô là nữ vương giới ngầm, anh là tướng quân chiến trường. Hai kẻ không nên gặp nhau, nhưng số phận lại buộc họ đứng chung một chiến tuyến. Khi hắc đạo gặp chiến thần, ai sẽ khuất phục ai?',
    status: 'ongoing',
    categories: ['Ngôn Tình', 'Đô Thị'],
    featured: false,
    coverSeed: 'hac-dao-vuong-phi',
    rating: 4.2,
  },
  {
    title: 'Đệ Nhất Sát Thần',
    author: 'Tuyết Ẩn',
    description: 'Mười nghìn năm trước, hắn là sát thần khiến tam giới run rẩy. Mười nghìn năm sau, hắn trùng sinh thành phế vật. Nhưng phế vật hay thiên tài, chỉ cần một đêm để lật ngược乾坤!',
    status: 'completed',
    categories: ['Huyền Huyễn', 'Võ Hiệp'],
    featured: true,
    coverSeed: 'de-nhat-sat-than',
    rating: 4.5,
  },
  {
    title: 'Y Phi Khuynh Thành',
    author: 'Lạc Ưu',
    description: 'Cô là thần y vượt qua ranh giới sống chết, y thuật trù thiên hạ. Xuyên không thành phế vật, ai ngờ một cây kim trong tay có thể cứu người cũng có thể sát nhân. Y phi khuynh thành, ai dám khinh?',
    status: 'completed',
    categories: ['Ngôn Tình', 'Cổ Đại'],
    featured: false,
    coverSeed: 'y-phi-khuynh-thanh',
    rating: 4.3,
  },
];

const generateChapterContent = (storyTitle, chapterNum) => {
  const paragraphs = [
    `<p>Chương ${chapterNum} của "${storyTitle}" bắt đầu với một cảnh tượng không thể nào quên. Không khí xung quanh dường như ngưng đọng, mỗi nhịp thở đều mang theo một chút hồi hộp khó tả.</p>`,
    `<p>Nhân vật chính đứng trước một quyết định quan trọng, một bước đi có thể thay đổi toàn bộ cục diện. Đôi mắt kiên định nhìn về phía trước, không chút do dự.</p>`,
    `<p>"Ta sẽ không lùi bước!" - giọng nói vang lên, mạnh mẽ và quyết đoán. Những người xung quanh đều im lặng, cảm nhận được sức nặng của từng chữ được thốt ra.</p>`,
    `<p>Kỷ niệm như thước phim quay chậm hiện về. Những ngày tháng khó khăn, những giọt mồ hôi và nước mắt đã rơi, tất cả đều dẫn đến khoảnh khắc này.</p>`,
    `<p>Chiến đấu không chỉ bằng sức mạnh cơ bắp, mà còn bằng trí tuệ và lòng dũng cảm. Mỗi chiến thuật đều được tính toán kỹ lưỡng, mỗi bước đi đều có ý nghĩa sâu xa.</p>`,
    `<p>Bất ngờ, một âm thanh vang lên từ phía xa. Tất cả mọi người đều hướng mắt về phía đó, tim đập nhanh hơn. Điều gì đang đến?</p>`,
    `<p>Đường chân trời nhuộm một màu cam rực rỡ, như báo hiệu một sự thay đổi lớn sắp xảy đến. Gió thổi nhẹ, mang theo mùi hương của đất và hy vọng.</p>`,
    `<p>"Lần này sẽ khác" - lời tự nhủ vang lên trong tâm trí. Quá khứ là bài học, hiện tại là cơ hội, tương lai là điều ta tự tạo ra.</p>`,
    `<p>Cuộc chiến vẫn chưa kết thúc, nhưng tinh thần không bao giờ gục ngã. Mỗi vết thương là một dấu ấn, mỗi thất bại là một bước đệm cho thành công.</p>`,
    `<p>Và như vậy, chương mới bắt đầu. Một hành trình mới, những thử thách mới, và những phát hiện bất ngờ đang chờ đợi phía trước...</p>`,
  ];

  return paragraphs.slice(0, 6 + (chapterNum % 5)).join('\n');
};

const seed = async () => {
  try {
    console.log('Connecting to MongoDB...');
    await connectDB();

    // Clear existing data
    console.log('Clearing existing data...');
    await User.deleteMany({});
    await Category.deleteMany({});
    await Story.deleteMany({});
    await Chapter.deleteMany({});

    // Create admin user
    console.log('Creating admin user...');
    const admin = new User({
      username: 'admin',
      email: 'admin@mtruyenhay.com',
      role: 'admin',
    });
    admin._password = 'admin123456';
    await admin.save();

    // Create test user
    const testUser = new User({
      username: 'testuser',
      email: 'test@mtruyenhay.com',
      role: 'user',
    });
    testUser._password = 'test123456';
    await testUser.save();

    // Create categories
    console.log('Creating categories...');
    const categoryDocs = [];
    for (const catData of categories) {
      const cat = new Category(catData);
      await cat.save();
      categoryDocs.push(cat);
    }

    // Create stories
    console.log('Creating stories...');
    const storyDocs = [];
    for (const storyData of sampleStories) {
      const catNames = storyData.categories;
      const catIds = categoryDocs.filter((c) => catNames.includes(c.name)).map((c) => c._id);

      // Generate cover image URL using picsum with consistent seed
      const coverImage = `https://picsum.photos/seed/${storyData.coverSeed}/300/400`;

      const story = new Story({
        ...storyData,
        categories: catIds,
        coverImage,
        postedBy: admin._id,
        views: Math.floor(Math.random() * 50000) + 1000,
        follows: Math.floor(Math.random() * 5000) + 100,
      });
      delete story.coverSeed; // Remove non-schema field

      await story.save();
      storyDocs.push(story);

      // Create chapters for each story
      const numChapters = Math.floor(Math.random() * 20) + 10;
      console.log(`Creating ${numChapters} chapters for "${story.title}"...`);

      const chapters = [];
      for (let i = 1; i <= numChapters; i++) {
        const chapter = new Chapter({
          storyId: story._id,
          title: `Chương ${i}`,
          chapterNumber: i,
          content: generateChapterContent(story.title, i),
          views: Math.floor(Math.random() * 10000) + 100,
        });
        chapters.push(chapter);
      }

      await Chapter.insertMany(chapters);

      // Update story with chapter count and last chapter
      story.chapterCount = numChapters;
      story.lastChapter = chapters[chapters.length - 1]._id;
      await story.save();
    }

    console.log('\n✅ Seed completed successfully!');
    console.log(`- ${categoryDocs.length} categories`);
    console.log(`- ${storyDocs.length} stories (with cover images)`);
    console.log(`- Admin: admin@mtruyenhay.com / admin123456`);
    console.log(`- Test: test@mtruyenhay.com / test123456`);

    process.exit(0);
  } catch (error) {
    console.error('Seed error:', error);
    process.exit(1);
  }
};

seed();
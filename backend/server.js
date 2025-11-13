const express = require('express');
const cors = require('cors');

const app = express();
const PORT = 3000;

// 크롤러 모듈 로드 (오류 처리)
let blogCrawler;
try {
  blogCrawler = require('./crawler');
  console.log('크롤러 모듈 로드 성공');
} catch (error) {
  console.error('크롤러 모듈 로드 실패:', error);
  process.exit(1);
}

app.use(cors());
app.use(express.json());

// 블로그 크롤링 API
app.post('/api/crawl', async (req, res) => {
  try {
    const { url } = req.body;
    
    if (!url) {
      return res.status(400).json({ error: 'URL이 필요합니다.' });
    }

    console.log(`크롤링 시작: ${url}`);
    const posts = await blogCrawler.crawlBlog(url);
    
    res.json({
      success: true,
      count: posts.length,
      posts: posts
    });
  } catch (error) {
    console.error('크롤링 오류:', error);
    res.status(500).json({ 
      error: '크롤링 중 오류가 발생했습니다.',
      message: error.message 
    });
  }
});

// 헬스 체크
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`서버가 포트 ${PORT}에서 실행 중입니다.`);
  console.log(`헬스 체크: http://localhost:${PORT}/api/health`);
}).on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`포트 ${PORT}가 이미 사용 중입니다.`);
  } else {
    console.error('서버 시작 오류:', error);
  }
  process.exit(1);
});



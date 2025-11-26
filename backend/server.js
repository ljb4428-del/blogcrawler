const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');
const dotenv = require('dotenv');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const blogCrawler = require('./crawler');

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Gemini API 클라이언트 설정
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
if (!GEMINI_API_KEY || GEMINI_API_KEY === 'your_gemini_api_key_here') {
  console.warn('⚠️  GEMINI_API_KEY가 .env 파일에 설정되지 않았습니다!');
  console.warn('   .env 파일에 GEMINI_API_KEY=your_api_key 형식으로 추가해주세요.');
  console.warn('   요약 기능을 사용하려면 API 키가 필요합니다.');
} else {
  const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
  console.log('✅ Gemini API 클라이언트 초기화 완료');
}

/**
 * 주어진 url의 본문 텍스트 긁어오기 (cheerio 사용)
 * @param {string} url
 * @returns {Promise<string>}
 */
async function fetchBlogContent(url) {
  try {
    console.log(`[fetchBlogContent] 시작: ${url}`);
    console.log(`[fetchBlogContent] axios.get 호출 전`);
    
    const { data: html } = await axios.get(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      },
      timeout: 10000, // 10초 타임아웃
    });
    
    console.log(`[fetchBlogContent] HTML 수신 완료, 길이: ${html?.length || 0}자`);
    console.log(`[fetchBlogContent] HTML 미리보기: ${html?.substring(0, 200) || '(없음)'}...`);
    
    const $ = cheerio.load(html);
    console.log(`[fetchBlogContent] cheerio 로드 완료`);

    // 네이버 블로그/티스토리/브런치 등 기본적인 텍스트만 지원 (필요시 개선)
    // 네이버 블로그
    if (url.includes('blog.naver.com')) {
      console.log(`[fetchBlogContent] 네이버 블로그 감지`);
      
      // 최신 Naver blog 본문
      let text = $('#blogContentArea').text();
      console.log(`[fetchBlogContent] #blogContentArea 텍스트 길이: ${text?.length || 0}자`);
      
      if (!text.trim()) {
        // 여러 버전, iframe 대응
        text = $('.se-main-container').text();
        console.log(`[fetchBlogContent] .se-main-container 텍스트 길이: ${text?.length || 0}자`);
      }
      if (!text.trim()) {
        text = $('body').text();
        console.log(`[fetchBlogContent] body 텍스트 길이: ${text?.length || 0}자`);
      }
      
      const result = text.replace(/\s+/g, ' ').trim();
      console.log(`[fetchBlogContent] 최종 결과 길이: ${result.length}자`);
      return result;
    } else {
      console.log(`[fetchBlogContent] 일반 블로그 처리`);
      
      // 기본은 본문 추정
      let text =
        $('.post-content').text() ||
        $('.article').text() ||
        $('.content').text() ||
        $('main').text() ||
        $('body').text();
      
      console.log(`[fetchBlogContent] 추출된 텍스트 길이: ${text?.length || 0}자`);
      const result = text.replace(/\s+/g, ' ').trim();
      console.log(`[fetchBlogContent] 최종 결과 길이: ${result.length}자`);
      return result;
    }
  } catch (err) {
    console.error(`[fetchBlogContent] 오류 발생:`, err.message);
    console.error(`[fetchBlogContent] 오류 타입:`, err.name);
    console.error(`[fetchBlogContent] 오류 코드:`, err.code);
    console.error(`[fetchBlogContent] 오류 응답:`, err.response?.status, err.response?.statusText);
    console.error(`[fetchBlogContent] 오류 스택:`, err.stack);
    
    if (err.response) {
      console.error(`[fetchBlogContent] 응답 데이터:`, err.response.data?.substring(0, 500));
    }
    
    throw new Error(`블로그 본문을 가져오는 데 실패했습니다: ${err.message}`);
  }
}

/**
 * Gemini API로 요약 요청
 * @param {string} content
 * @returns {Promise<string>}
 */
async function summarizeWithGemini(content) {
  const systemPrompt = `당신은 기술 블로그 요약 봇 GEM입니다. 친절한 해요체로 3줄 요약하고, 핵심 키워드 해시태그 3개를 붙여주세요.`;
  try {
    if (!GEMINI_API_KEY || GEMINI_API_KEY === 'your_gemini_api_key_here') {
      throw new Error('GEMINI_API_KEY가 설정되지 않았습니다. .env 파일에 API 키를 추가해주세요.');
    }
    
    console.log(`[Gemini] 요약 요청 시작, 본문 길이: ${content.length}자`);
    const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

    // Gemini API는 role 형식을 지원하지 않으므로 프롬프트를 문자열로 전달
    const prompt = `${systemPrompt}\n\n다음 블로그 본문을 요약해주세요:\n\n${content.substring(0, 7500)}`;

    console.log(`[Gemini] API 호출 중...`);
    const result = await model.generateContent(prompt);

    // Gemini 응답 형식: result.response.text()
    let summary = null;
    if (result && result.response) {
      summary = result.response.text();
    } else if (result && result.text) {
      summary = result.text();
    } else {
      console.error('[Gemini] 응답 형식 오류:', JSON.stringify(result, null, 2));
      throw new Error('Gemini API 응답 형식이 예상과 다릅니다.');
    }

    if (!summary || summary.trim().length === 0) {
      throw new Error('Gemini API 응답이 비어있습니다.');
    }

    console.log(`[Gemini] 요약 완료, 길이: ${summary.length}자`);
    return summary.trim();
  } catch (err) {
    console.error('[Gemini] 요약 요청 오류:', err.message);
    console.error('[Gemini] 오류 상세:', err);
    if (err.stack) {
      console.error('[Gemini] 스택 트레이스:', err.stack);
    }
    throw new Error(`요약 생성 중 오류가 발생했습니다: ${err.message}`);
  }
}

/**
 * POST /api/crawl
 * body: { url: string }
 * - 네이버 블로그 크롤링 → 글 목록 반환
 */
app.post('/api/crawl', async (req, res) => {
  const { url } = req.body;
  console.log(`[API] 크롤링 요청 받음: ${url}`);
  
  if (!url) {
    console.error('[API] url 파라미터 누락');
    return res.status(400).json({ error: 'url 파라미터가 필요합니다.' });
  }

  try {
    console.log(`[API] 블로그 크롤링 시작: ${url}`);
    const posts = await blogCrawler.crawlBlog(url, false);
    console.log(`[API] 크롤링 완료, 글 수: ${posts?.length || 0}개`);

    res.json({ 
      posts: posts || [],
      logs: [] // 필요시 로그 추가 가능
    });
  } catch (err) {
    console.error('[API] 크롤링 오류:', err.message);
    console.error('[API] 오류 스택:', err.stack);
    res.status(500).json({
      error: err.message || '크롤링 중 오류가 발생했습니다.',
      posts: [],
      logs: []
    });
  }
});

/**
 * POST /api/posts/content
 * body: { url: string }
 * - url의 본문 크롤링 → 본문 전체 반환
 */
app.post('/api/posts/content', async (req, res) => {
  const { url } = req.body;
  const requestId = Date.now();
  const startTime = new Date().toISOString();
  
  console.log(`[API] 본문 요청 받음 (ID: ${requestId}): ${url}`);
  console.log(`[API] 요청 시간: ${startTime}`);
  
  if (!url) {
    console.error(`[API] url 파라미터 누락 (ID: ${requestId})`);
    return res.status(400).json({ 
      error: 'url 파라미터가 필요합니다.',
      requestId,
      timestamp: startTime,
    });
  }

  try {
    console.log(`[API] 본문 크롤링 시작 (ID: ${requestId}): ${url}`);
    console.log(`[API] fetchBlogContent 호출 전 (ID: ${requestId})`);
    
    const fullText = await fetchBlogContent(url);
    
    console.log(`[API] 본문 크롤링 완료 (ID: ${requestId}), 길이: ${fullText?.length || 0}자`);
    console.log(`[API] 본문 미리보기 (ID: ${requestId}): ${fullText?.substring(0, 100) || '(없음)'}...`);
    
    if (!fullText || fullText.length < 10) {
      console.error(`[API] 본문이 너무 짧음 (ID: ${requestId}): ${fullText?.length || 0}자`);
      console.error(`[API] 본문 내용 (ID: ${requestId}):`, fullText || '(null/undefined)');
      return res.status(500).json({
        error: '본문을 가져오지 못했습니다.',
        content: '',
        requestId,
        contentLength: fullText?.length || 0,
        timestamp: new Date().toISOString(),
      });
    }

    const endTime = new Date().toISOString();
    console.log(`[API] 응답 전송 (ID: ${requestId}), 처리 시간: ${Date.now() - requestId}ms`);
    
    res.json({ 
      content: fullText,
      requestId,
      contentLength: fullText.length,
      timestamp: endTime,
    });
  } catch (err) {
    const errorTime = new Date().toISOString();
    console.error(`[API] 본문 크롤링 오류 (ID: ${requestId}):`, err.message);
    console.error(`[API] 오류 타입 (ID: ${requestId}):`, err.name);
    console.error(`[API] 오류 스택 (ID: ${requestId}):`, err.stack);
    console.error(`[API] 오류 전체 객체 (ID: ${requestId}):`, err);
    
    res.status(500).json({
      error: err.message || '본문을 가져오는 중 오류가 발생했습니다.',
      content: '',
      requestId,
      errorName: err.name,
      errorStack: err.stack,
      timestamp: errorTime,
    });
  }
});

/**
 * POST /api/posts/summary
 * body: { url: string }
 * - url의 본문 크롤링 → Gemini 요약 → 결과 반환
 */
app.post('/api/posts/summary', async (req, res) => {
  const { url } = req.body;
  console.log(`[API] 요약 요청 받음: ${url}`);
  
  if (!url) {
    console.error('[API] url 파라미터 누락');
    return res.status(400).json({ error: 'url 파라미터가 필요합니다.' });
  }

  try {
    console.log(`[API] 본문 크롤링 시작: ${url}`);
    const fullText = await fetchBlogContent(url);
    console.log(`[API] 본문 크롤링 완료, 길이: ${fullText?.length || 0}자`);
    
    if (!fullText || fullText.length < 20) {
      console.error(`[API] 본문이 너무 짧음: ${fullText?.length || 0}자`);
      return res.status(500).json({
        error: '본문을 충분히 가져오지 못했습니다.',
        details: `본문 길이: ${fullText?.length || 0}자`,
      });
    }
    
    console.log(`[API] Gemini 요약 시작`);
    const summary = await summarizeWithGemini(fullText);
    console.log(`[API] 요약 완료, 길이: ${summary.length}자`);

    res.json({ summary });
  } catch (err) {
    console.error('[API] 전체 오류:', err.message);
    console.error('[API] 오류 스택:', err.stack);
    res.status(500).json({
      error: err.message || '요약 과정에서 오류가 발생했습니다.',
      details: err.stack,
    });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 Express 서버가 ${PORT}번 포트에서 실행중입니다!`);
  console.log(`✅ Health check: http://localhost:${PORT}/api/health`);
  
  if (!GEMINI_API_KEY || GEMINI_API_KEY === 'your_gemini_api_key_here') {
    console.warn('⚠️  요약 기능을 사용하려면 GEMINI_API_KEY를 설정하세요.');
    console.warn('   .env 파일에 GEMINI_API_KEY=your_api_key 형식으로 추가해주세요.');
  }
});

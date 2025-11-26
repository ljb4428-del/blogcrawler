# 네이버 블로그 크롤러

네이버 블로그에서 최신 30개 글을 자동으로 수집하고, AI 요약 기능을 제공하는 웹 애플리케이션입니다.

## 주요 기능

- 🔍 **블로그 크롤링**: 네이버 블로그 URL 또는 아이디만 입력하면 자동으로 최신 30개 글 수집
- 📝 **본문 미리보기**: 각 카드에 본문 첫 줄 미리보기 표시
- 🤖 **AI 요약**: Google Gemini API를 활용한 블로그 글 자동 요약 (3줄 요약 + 해시태그)
- 📋 **디버깅 로그**: 상세한 에러 로그로 문제 해결 지원
- 📱 **반응형 UI**: 모바일과 데스크톱 모두 지원

## 기술 스택

- **백엔드**: Node.js, Express, Puppeteer, Cheerio, Google Generative AI (Gemini)
- **프론트엔드**: React, Vite

## 사전 요구사항

- Node.js 16.x 이상
- npm 또는 yarn
- Google Gemini API 키 (요약 기능 사용 시)

## 설치 방법

### 1. 저장소 클론

```bash
git clone https://github.com/ljb4428-del/blogcrawler.git
cd blogcrawler
```

### 2. 의존성 설치

```bash
# 루트 디렉토리와 프론트엔드 모두 설치
npm run install-all
```

### 3. 환경 변수 설정

프로젝트 루트에 `.env` 파일을 생성하고 다음 내용을 추가하세요:

```env
GEMINI_API_KEY=your_gemini_api_key_here
PORT=3000
```

**Gemini API 키 발급 방법:**
1. [Google AI Studio](https://makersuite.google.com/app/apikey) 접속
2. Google 계정으로 로그인
3. "Create API Key" 클릭
4. 생성된 API 키를 `.env` 파일에 복사

> ⚠️ **주의**: `.env` 파일은 Git에 커밋되지 않습니다. API 키를 공유하지 마세요.

## 실행 방법

### 개발 환경

**방법 1: 한 번에 실행 (권장)**

```bash
npm start
```

이 명령어는 백엔드와 프론트엔드를 동시에 실행합니다.

**방법 2: 별도 터미널에서 실행**

**터미널 1 - 백엔드 서버 실행:**
```bash
npm run server
```

**터미널 2 - 프론트엔드 서버 실행:**
```bash
npm run dev
```

브라우저에서 `http://localhost:5173`으로 접속하세요.

### 프로덕션 빌드

```bash
# 프론트엔드 빌드
cd frontend
npm run build

# 백엔드 서버 실행 (프론트엔드 빌드 파일 서빙 설정 필요)
cd ..
npm run server
```

## 사용 방법

1. **블로그 URL 입력**
   - 네이버 블로그 URL: `https://blog.naver.com/username`
   - 또는 블로그 아이디만 입력: `username`
   - 또는 특정 글 URL: `https://blog.naver.com/username/123456`

2. **수집 버튼 클릭**
   - "수집" 버튼을 클릭하면 최신 30개 글을 자동으로 수집합니다
   - 수집에는 시간이 걸릴 수 있습니다 (약 1-2분)

3. **글 확인**
   - 수집된 글은 카드 형태로 표시됩니다
   - 각 카드에는 제목, 날짜, 본문 미리보기가 표시됩니다

4. **상세 내용 보기**
   - 카드를 클릭하면 모달이 열립니다
   - 모달에서 전체 본문과 AI 요약을 확인할 수 있습니다

5. **디버깅 로그**
   - "📋 로그" 버튼을 클릭하면 에러 및 경고 로그를 확인할 수 있습니다
   - 문제 발생 시 로그를 확인하여 원인을 파악하세요

## 프로젝트 구조

```
blogcrawler/
├── backend/
│   ├── server.js          # Express 서버 및 API 엔드포인트
│   └── crawler.js          # Puppeteer 크롤러 로직
├── frontend/
│   ├── src/
│   │   ├── App.jsx         # 메인 앱 컴포넌트
│   │   ├── components/     # React 컴포넌트들
│   │   └── ...
│   └── vite.config.js      # Vite 설정 (프록시 포함)
├── .env                    # 환경 변수 (Git에 커밋되지 않음)
├── .env.example           # 환경 변수 예제
├── package.json           # 백엔드 의존성
└── README.md              # 프로젝트 문서
```

## API 엔드포인트

- `POST /api/crawl` - 블로그 크롤링
- `POST /api/posts/content` - 특정 글 본문 가져오기
- `POST /api/posts/summary` - AI 요약 생성
- `GET /api/health` - 서버 상태 확인

## 문제 해결

### "Failed to fetch" 오류
- 백엔드 서버가 실행 중인지 확인하세요 (`npm run server`)
- 포트 3000이 다른 프로그램에 의해 사용 중인지 확인하세요

### 크롤링이 5개만 수집되는 경우
- 네이버 블로그 구조 변경으로 인한 문제일 수 있습니다
- 로그 모달에서 상세 오류를 확인하세요
- 이슈를 등록해주시면 빠르게 수정하겠습니다

### AI 요약이 작동하지 않는 경우
- `.env` 파일에 `GEMINI_API_KEY`가 올바르게 설정되었는지 확인하세요
- API 키의 할당량을 확인하세요
- 요약 기능은 선택사항이며, 본문은 정상적으로 표시됩니다

### Puppeteer 설치 오류
- Chrome/Chromium 다운로드 실패 시: `npm install puppeteer --force` 재시도
- 네트워크 문제일 수 있으니 잠시 후 다시 시도하세요

## 주의사항

- ⚠️ 네이버 블로그의 이용약관을 준수하여 사용하세요
- ⚠️ 과도한 크롤링은 서버에 부하를 줄 수 있습니다
- ⚠️ API 키는 절대 공유하지 마세요
- ⚠️ 네이버 블로그 구조 변경 시 크롤러 수정이 필요할 수 있습니다

## 기여하기

버그 리포트나 기능 제안은 [Issues](https://github.com/ljb4428-del/blogcrawler/issues)에 등록해주세요.

## 라이선스

ISC

## 작성자

ljb4428-del

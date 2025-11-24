const puppeteer = require('puppeteer');

/**
 * 최대 수집 가능한 글 개수
 */
const MAX_POSTS = 30;

/**
 * 입력값을 모바일 네이버 블로그 URL로 변환합니다.
 * @param {string} input - 입력값 (URL, 아이디, 또는 아이디+글번호)
 * @returns {string} 모바일 네이버 블로그 URL
 */
function toMobileBlogUrl(input) {
  let userInput = input.trim();

  // 1) URL인지 체크
  if (userInput.startsWith("http://") || userInput.startsWith("https://")) {
    let url = new URL(userInput);

    if (url.hostname.includes("blog.naver.com")) {
      const mobileHost = "m.blog.naver.com";
      url.hostname = mobileHost;

      // 케이스 1: PostView.naver?blogId=..&logNo=..
      if (url.pathname.includes("PostView.naver")) {
        const blogId = url.searchParams.get("blogId");
        const logNo = url.searchParams.get("logNo");
        if (blogId && logNo) {
          return `https://${mobileHost}/PostView.naver?blogId=${blogId}&logNo=${logNo}`;
        }
        return url.toString();
      }

      // 케이스 2/3: /아이디/글번호, /아이디
      const segments = url.pathname.split("/").filter(Boolean);

      if (segments.length === 2) {
        const [blogId, logNo] = segments;
        return `https://${mobileHost}/${blogId}/${logNo}`;
      }

      if (segments.length === 1) {
        const [blogId] = segments;
        return `https://${mobileHost}/${blogId}`;
      }

      return url.toString();
    }

    // 블로그 도메인이 아니면 그대로
    return userInput;
  }

  // 2) URL이 아닌 경우: 아이디 / 아이디+글번호
  const tokens = userInput.replace(",", " ").split(" ").filter(Boolean);

  if (tokens.length === 1) {
    const blogId = tokens[0];
    return `https://m.blog.naver.com/${blogId}`;
  }

  if (tokens.length >= 2) {
    const blogId = tokens[0];
    const logNo = tokens[1];
    return `https://m.blog.naver.com/${blogId}/${logNo}`;
  }

  return userInput;
}

/**
 * 네이버 블로그 포스트 타입
 * @typedef {Object} NaverPost
 * @property {string} title - 글 제목
 * @property {string} url - 글 URL
 * @property {string} [date] - 작성 날짜 (선택적)
 */

class NaverBlogCrawler {
  /**
   * 네이버 블로그 URL에서 blogId를 추출합니다.
   * @param {string} rawUrl - 네이버 블로그 URL (예: https://blog.naver.com/marketkurly 또는 https://blog.naver.com/marketkurly?blogId=marketkurly)
   * @returns {string} blogId (예: marketkurly)
   */
  extractBlogId(rawUrl) {
    try {
      // 모바일 URL로 변환 후 blogId 추출
      const mobileUrl = toMobileBlogUrl(rawUrl);
      const url = new URL(mobileUrl);
      
      // 방법 1: 쿼리스트링에 blogId가 있으면 사용
      const blogIdFromQuery = url.searchParams.get('blogId');
      if (blogIdFromQuery) {
        return blogIdFromQuery;
      }
      
      // 방법 2: path의 첫 번째 세그먼트 사용
      // 예: /marketkurly/123456789 → marketkurly
      const pathSegments = url.pathname.split('/').filter(segment => segment.length > 0);
      if (pathSegments.length > 0) {
        return pathSegments[0];
      }
      
      throw new Error('blogId를 추출할 수 없습니다.');
    } catch (error) {
      throw new Error(`URL 파싱 오류: ${error.message}`);
    }
  }

  /**
   * iframe을 확인하고 필요시 전환합니다.
   * @param {Page} page - Puppeteer 페이지 객체
   * @returns {Promise<Page>} iframe이 있으면 iframe의 page, 없으면 원래 page
   */
  async handleIframe(page) {
    try {
      // iframe 확인
      const frames = page.frames();
      const mainFrame = frames.find(frame => {
        const url = frame.url();
        return url.includes('PostList.naver') || url.includes('blog.naver.com');
      });
      
      if (mainFrame && mainFrame !== page.mainFrame()) {
        console.log('[handleIframe] iframe 발견, 전환 중...');
        return mainFrame;
      }
      
      // iframe 요소 확인
      const hasIframe = await page.evaluate(() => {
        const iframe = document.querySelector('iframe#mainFrame, iframe[src*="PostList"], iframe[src*="blog.naver"]');
        return iframe !== null;
      });
      
      if (hasIframe) {
        console.log('[handleIframe] iframe 요소 발견');
        try {
          const iframeElement = await page.$('iframe#mainFrame, iframe[src*="PostList"], iframe[src*="blog.naver"]');
          if (iframeElement) {
            const frame = await iframeElement.contentFrame();
            if (frame) {
              console.log('[handleIframe] iframe으로 전환 성공');
              return frame;
            }
          }
        } catch (e) {
          console.log('[handleIframe] iframe 전환 실패:', e.message);
        }
      }
      
      return page;
    } catch (error) {
      console.log('[handleIframe] 오류:', error.message);
      return page;
    }
  }

  /**
   * "전체보기" 카테고리를 클릭합니다.
   * @param {Page} page - Puppeteer 페이지 객체
   * @returns {Promise<boolean>} 성공 여부
   */
  async click전체보기(page) {
    try {
      console.log('[click전체보기] 전체보기 카테고리 클릭 시도 중...');
      
      const clicked = await page.evaluate(() => {
        // 여러 선택자로 전체보기 찾기
        const selectors = [
          'a[href*="categoryNo=0"]',
          'a[href*="categoryNo=0&"]',
          'a.category[data-category-no="0"]',
          'a:contains("전체보기")',
          '.category_list a[href*="categoryNo=0"]',
          '.blog_category a[href*="categoryNo=0"]'
        ];
        
        // 텍스트로 찾기
        const allLinks = Array.from(document.querySelectorAll('a[href*="categoryNo"], a.category, .category_list a, .blog_category a'));
        const 전체보기Link = allLinks.find(a => {
          const href = a.getAttribute('href') || '';
          const text = (a.textContent || '').trim();
          return href.includes('categoryNo=0') || text === '전체보기' || text === '전체';
        });
        
        if (전체보기Link && 전체보기Link.offsetParent !== null) {
          전체보기Link.click();
          return true;
        }
        
        return false;
      });
      
      if (clicked) {
        console.log('[click전체보기] 전체보기 클릭 성공, 페이지 로드 대기 중...');
        await page.waitForTimeout(2000);
        try {
          await Promise.race([
            page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 10000 }),
            new Promise(resolve => setTimeout(resolve, 3000))
          ]);
        } catch (e) {
          console.log('[click전체보기] 네비게이션 대기 실패');
        }
        return true;
      }
      
      console.log('[click전체보기] 전체보기 링크를 찾을 수 없습니다.');
      return false;
    } catch (error) {
      console.log('[click전체보기] 오류:', error.message);
      return false;
    }
  }

  /**
   * 페이지에서 30줄 보기 버튼을 클릭합니다.
   * @param {Page} page - Puppeteer 페이지 객체
   * @param {number} maxRetries - 최대 재시도 횟수 (기본값: 3)
   * @returns {Promise<boolean>} 성공 여부
   */
  async set30줄보기(page, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`[set30줄보기] 시도 ${attempt}/${maxRetries}...`);
        
        // 테이블이 로드될 때까지 먼저 대기
        try {
          await page.waitForSelector('table.blog2_list.blog2_categorylist', { timeout: 8000 });
        } catch (e) {
          console.log('테이블 로드 대기 실패, 계속 진행...');
        }
        
        // 현재 행 수 확인
        const currentRowCount = await page.evaluate(() => {
          const rows = document.querySelectorAll('table.blog2_list.blog2_categorylist > tbody > tr');
          return rows.length;
        });
        console.log(`[set30줄보기] 현재 행 수: ${currentRowCount}개`);
        
        // 이미 30개 이상이면 성공으로 간주
        if (currentRowCount >= 30) {
          console.log(`[set30줄보기] 이미 30개 이상입니다. 성공으로 간주.`);
          return true;
        }
        
        // 1. 드롭박스 토글 버튼 찾기 (<i class="aline"></i>를 포함한 요소)
        const toggleClicked = await page.evaluate(() => {
          // 방법 1: aline 클래스를 가진 요소 찾기
          const alineElement = document.querySelector('i.aline');
          if (alineElement) {
            // 부모 요소를 찾아서 클릭
            const parent = alineElement.closest('a, button, .btn_select, [class*="ListCount"], [class*="listCount"]');
            if (parent && parent.offsetParent !== null) {
              parent.click();
              return true;
            }
          }
          
          // 방법 2: listCountToggle 찾기
          const selectors = [
            '#listCountToggle',
            'a._ListCountToggle',
            '.btn_select._ListCountToggle',
            '[id*="listCountToggle"]',
            '[id*="ListCountToggle"]',
            '[class*="ListCountToggle"]',
            '[class*="listCountToggle"]',
            'a[class*="listCount"]',
            'a[class*="ListCount"]',
            '.btn_select',
            'a.btn_select',
            'button.btn_select',
            '.select_box a',
            '.select_box button',
            '[onclick*="listCount"]',
            '[onclick*="ListCount"]'
          ];
          
          for (const selector of selectors) {
            const toggleButton = document.querySelector(selector);
            if (toggleButton && toggleButton.offsetParent !== null) {
              // 버튼이 보이는지 확인
              const rect = toggleButton.getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0) {
                toggleButton.click();
                return true;
              }
            }
          }
          
          // 방법 3: 텍스트로 찾기
          const allButtons = Array.from(document.querySelectorAll('a, button, .btn_select, [class*="select"]'));
          const listCountButton = allButtons.find(btn => {
            const text = (btn.textContent || '').trim();
            const onclick = btn.getAttribute('onclick') || '';
            return text.includes('줄 보기') || text.includes('줄보기') || onclick.includes('listCount');
          });
          
          if (listCountButton && listCountButton.offsetParent !== null) {
            const rect = listCountButton.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              listCountButton.click();
              return true;
            }
          }
          
          return false;
        });

        if (!toggleClicked) {
          console.log(`[set30줄보기] 토글 버튼을 찾을 수 없습니다. (시도 ${attempt}/${maxRetries})`);
          if (attempt < maxRetries) {
            await page.waitForTimeout(2000);
            continue;
          }
          return false;
        }

        console.log('토글 버튼 클릭 성공, 드롭박스 열림 대기 중...');
        // 드롭박스가 열릴 때까지 충분히 대기
        await page.waitForTimeout(1500);

        // 2. 30줄 보기 옵션 클릭
        const optionClicked = await page.evaluate(() => {
          // 여러 선택자로 30줄 보기 옵션 찾기
          const selectors = [
            'a.option[data-value="30"]',
            'a.option._returnFalse.aggregate_click_delegate[data-value="30"]',
            'a[data-value="30"]',
            'a.option[data-value="30"]',
            'a[href*="listCount=30"]'
          ];
          
          for (const selector of selectors) {
            const option30 = document.querySelector(selector);
            if (option30 && option30.offsetParent !== null) {
              option30.click();
              return true;
            }
          }
          
          // 텍스트로 찾기
          const allOptions = Array.from(document.querySelectorAll('a.option, a[class*="option"], a[href*="listCount"]'));
          const option30 = allOptions.find(a => {
            const value = a.getAttribute('data-value');
            const href = a.getAttribute('href') || '';
            const text = (a.textContent || '').trim();
            return value === '30' || href.includes('listCount=30') || text.includes('30줄') || text === '30줄 보기' || text === '30';
          });
          
          if (option30 && option30.offsetParent !== null) {
            option30.click();
            return true;
          }
          
          return false;
        });

        if (optionClicked) {
          console.log('30줄 보기 옵션 클릭 성공, 페이지 리로드 대기 중...');
          // 페이지 리로드 대기 (더 긴 시간)
          try {
            await Promise.race([
              page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 20000 }),
              page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 }),
              new Promise(resolve => setTimeout(resolve, 8000))
            ]);
          } catch (e) {
            console.log('네비게이션 대기 실패, 추가 대기 중...');
          }
          
          // 테이블이 업데이트될 때까지 충분히 대기
          await page.waitForTimeout(3000);
          
          // 테이블이 로드되었는지 확인
          try {
            await page.waitForSelector('table.blog2_list.blog2_categorylist tbody tr', { timeout: 8000 });
          } catch (e) {
            console.log('테이블 로드 확인 실패');
          }
          
          // 실제로 30개가 로드되었는지 확인 (최대 5초 대기)
          let finalRowCount = 0;
          for (let i = 0; i < 10; i++) {
            await page.waitForTimeout(500);
            finalRowCount = await page.evaluate(() => {
              const rows = document.querySelectorAll('table.blog2_list.blog2_categorylist > tbody > tr');
              return rows.length;
            });
            console.log(`[set30줄보기] 확인 ${i + 1}/10: ${finalRowCount}개`);
            if (finalRowCount >= 30) {
              console.log(`[set30줄보기] 30개 로드 확인 완료!`);
              return true;
            }
          }
          
          // 30개가 안 나왔지만 재시도 가능하면 재시도
          if (finalRowCount < 30 && attempt < maxRetries) {
            console.log(`[set30줄보기] ${finalRowCount}개만 로드됨. 재시도...`);
            await page.waitForTimeout(2000);
            continue;
          }
          
          // 마지막 시도에서도 30개가 안 나왔지만 5개보다 많으면 성공으로 간주
          if (finalRowCount > 5) {
            console.log(`[set30줄보기] ${finalRowCount}개 로드됨 (30개 미만이지만 계속 진행)`);
            return true;
          }
          
          console.log(`[set30줄보기] ${finalRowCount}개만 로드됨. 실패로 간주.`);
          return false;
        } else {
          console.log(`[set30줄보기] 30줄 보기 옵션을 찾을 수 없습니다. (시도 ${attempt}/${maxRetries})`);
          if (attempt < maxRetries) {
            await page.waitForTimeout(2000);
            continue;
          }
          return false;
        }
      } catch (error) {
        console.log(`[set30줄보기] 오류 발생 (시도 ${attempt}/${maxRetries}):`, error.message);
        if (attempt < maxRetries) {
          await page.waitForTimeout(2000);
          continue;
        }
        return false;
      }
    }
    
    return false;
  }

  /**
   * 네이버 블로그에서 최신 글 목록을 페이징 돌면서 가져옵니다.
   * @param {string} blogUrl - 네이버 블로그 URL
   * @param {number} limit - 가져올 글 개수 (기본값: MAX_POSTS)
   * @returns {Promise<NaverPost[]>} 글 목록 배열
   */
  async fetchLatestPosts(blogUrl, limit = MAX_POSTS) {
    let browser;
    try {
      const blogId = this.extractBlogId(blogUrl);
      console.log(`추출된 blogId: ${blogId}`);

      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });

      const page = await browser.newPage();
      await page.setViewport({ width: 1920, height: 1080 });
      await page.setUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      );

      const allPosts = [];
      let currentPage = 1;

      while (allPosts.length < limit) {
        // listCount는 최대 30까지만 힌트로 주고, 실제로는 페이징을 돌면서 limit을 채운다
        const postListUrl = `https://blog.naver.com/PostList.naver?blogId=${blogId}&categoryNo=0&from=postList&listCount=30&currentPage=${currentPage}`;
        console.log(`요청 URL: ${postListUrl}`);

        await page.goto(postListUrl, {
          waitUntil: 'domcontentloaded',
          timeout: 15000,
        });

        // iframe 처리 (반환된 frame 사용)
        let targetPage = await this.handleIframe(page);
        // iframe이면 targetPage를 사용, 아니면 원래 page 사용
        const workingPage = targetPage !== page ? targetPage : page;

        // 페이지 로드 후 테이블이 나타날 때까지 대기
        try {
          await workingPage.waitForSelector('table.blog2_list.blog2_categorylist tbody tr', {
            timeout: 5000
          });
        } catch (e) {
          console.log('테이블 로드 대기 실패, 계속 진행...');
        }

        // 전체보기 클릭 시도 (카테고리가 선택되지 않은 경우)
        await this.click전체보기(workingPage);
        await workingPage.waitForTimeout(500);

        // 페이지 로드 후 30줄 보기 설정 (재시도 포함)
        const set30Result = await this.set30줄보기(workingPage, 5);
        console.log(`[fetchLatestPosts] 30줄 보기 설정 결과: ${set30Result ? '성공' : '실패'}`);

        // 30줄 보기 설정 후 실제 행 수 확인 (최적화: 3회 × 500ms)
        let finalRowCount = 0;
        for (let i = 0; i < 3; i++) {
          await workingPage.waitForTimeout(500);
          finalRowCount = await workingPage.evaluate(() => {
            const rows = document.querySelectorAll('table.blog2_list.blog2_categorylist > tbody > tr');
            return rows.length;
          });
          console.log(`[fetchLatestPosts] 30줄 보기 설정 후 행 수 확인 (${i + 1}회차): ${finalRowCount}개`);
          
          // 30개 이상이면 충분한 것으로 판단
          if (finalRowCount >= 30) {
            break;
          }
        }
        
        console.log(`[fetchLatestPosts] 최종 확인된 행 수: ${finalRowCount}개`);

        // 글 목록 테이블이 없으면 끝
        const hasTable = await workingPage.$('table.blog2_list.blog2_categorylist tbody tr');
        if (!hasTable) {
          console.log('더 이상 글 목록 테이블이 없습니다. 종료.');
          break;
        }
        
        // 행이 5개 이하이면 강제로 재시도 (30줄 보기 설정 성공 여부와 관계없이)
        if (finalRowCount <= 5) {
          console.warn(`[경고] 행이 ${finalRowCount}개만 있습니다. 강제 재시도합니다.`);
          
          // 페이지를 다시 로드하고 재시도 (최적화: 3회 → 1회)
          let retrySuccess = false;
          for (let retry = 0; retry < 1; retry++) {
            console.log(`[fetchLatestPosts] 강제 재시도 ${retry + 1}/3: 페이지 다시 로드 중...`);
            
            // URL에 직접 listCount=30을 포함하여 새로고침
            const retryUrl = `${postListUrl}&listCount=30`;
            await page.goto(retryUrl, {
              waitUntil: 'domcontentloaded',
              timeout: 15000,
            });
            
            // iframe 처리
            let retryTargetPage = await this.handleIframe(page);
            const retryWorkingPage = retryTargetPage !== page ? retryTargetPage : page;
            
            try {
              await retryWorkingPage.waitForSelector('table.blog2_list.blog2_categorylist tbody tr', {
                timeout: 5000
              });
            } catch (e) {
              console.log('테이블 로드 대기 실패, 계속 진행...');
            }
            
            // 전체보기 클릭
            await this.click전체보기(retryWorkingPage);
            await retryWorkingPage.waitForTimeout(1000);
            
            // 30줄 보기 설정
            const retrySet30Result = await this.set30줄보기(retryWorkingPage, 5);
            console.log(`[fetchLatestPosts] 재시도 ${retry + 1}/3: 30줄 보기 설정 결과: ${retrySet30Result ? '성공' : '실패'}`);
            
            // 재시도 후 행 수 확인 (최적화: 10회 → 3회)
            for (let check = 0; check < 3; check++) {
              await retryWorkingPage.waitForTimeout(500);
              finalRowCount = await retryWorkingPage.evaluate(() => {
                const rows = document.querySelectorAll('table.blog2_list.blog2_categorylist > tbody > tr');
                return rows.length;
              });
              console.log(`[fetchLatestPosts] 재시도 ${retry + 1}/3 후 행 수 확인 (${check + 1}/10): ${finalRowCount}개`);
              
              if (finalRowCount >= 30) {
                retrySuccess = true;
                break;
              }
            }
            
            if (retrySuccess) {
              console.log(`[fetchLatestPosts] 재시도 ${retry + 1}/3 성공! ${finalRowCount}개 로드됨.`);
              break;
            }
            
            if (finalRowCount > 5 && retrySet30Result) {
              console.log(`[fetchLatestPosts] 재시도 ${retry + 1}/3: ${finalRowCount}개 로드됨 (30개 미만이지만 계속 진행)`);
              retrySuccess = true;
              break;
            }
          }
          
          if (!retrySuccess && finalRowCount <= 5) {
            console.error(`[오류] 여러 번 시도했지만 여전히 ${finalRowCount}개만 로드됩니다.`);
            // 5개만 나와도 계속 진행하지 않고 에러를 발생시킬 수도 있지만, 일단 경고만 남김
          }
        }

        // 실제 테이블 행 수 확인
        const rowCount = await workingPage.evaluate(() => {
          const rows = document.querySelectorAll('table.blog2_list.blog2_categorylist > tbody > tr');
          return rows.length;
        });
        console.log(`[fetchLatestPosts] ${currentPage}페이지에서 찾은 테이블 행 수: ${rowCount}개`);

        const pagePosts = await workingPage.evaluate(() => {
          /** @type {NaverPost[]} */
          const results = [];
          const rows = document.querySelectorAll(
            'table.blog2_list.blog2_categorylist > tbody > tr'
          );

          console.log(`[페이지 내부] 찾은 행 수: ${rows.length}`);

          rows.forEach((row, index) => {
            // PostView.naver로 가는 링크 찾기
            const linkElement =
              row.querySelector('a.pcol2._setTop._setTopListUrl') ||
              row.querySelector('td.title a[href*="PostView.naver"]');

            if (!linkElement) {
              console.log(`[페이지 내부] 행 ${index + 1}: 링크 요소를 찾을 수 없음`);
              return;
            }

            const title = (linkElement.innerText || linkElement.textContent || '').trim();
            const url = linkElement.href;

            // 날짜 추출
            let date = '';
            const dateCell = row.querySelector('td.date');
            if (dateCell) {
              const span =
                dateCell.querySelector('span.date') ||
                dateCell.querySelector('span.pcol2') ||
                dateCell;
              date = (span.innerText || span.textContent || '').trim();
            }

            // 간단한 요약 추출 시도 (목록 페이지에 있는 경우)
            let preview = '';
            const summaryCell = row.querySelector('td.summary, td.desc, .summary, .desc');
            if (summaryCell) {
              preview = (summaryCell.innerText || summaryCell.textContent || '').trim();
            }

            if (title && url) {
              results.push({ 
                title, 
                url, 
                date: date || undefined,
                preview: preview || undefined
              });
              console.log(`[페이지 내부] 행 ${index + 1} 수집 성공: ${title.substring(0, 30)}...`);
            } else {
              console.log(`[페이지 내부] 행 ${index + 1}: 제목 또는 URL이 없음`);
            }
          });

          console.log(`[페이지 내부] 최종 수집된 글 수: ${results.length}개`);
          return results;
        });

        console.log(
          `[fetchLatestPosts] ${currentPage}페이지에서 가져온 글 수: ${pagePosts.length}개 (테이블 행: ${rowCount}개)`
        );

        if (!pagePosts.length) {
          // 이 페이지에 글이 없으면 더 이상 페이지가 없는 것으로 판단
          break;
        }

        // limit까지 채우면서 추가
        console.log(`[fetchLatestPosts] 현재까지 수집된 글: ${allPosts.length}개, 이번 페이지에서 추가할 글: ${pagePosts.length}개`);
        for (const p of pagePosts) {
          if (allPosts.length >= limit) {
            console.log(`[fetchLatestPosts] limit(${limit})에 도달했습니다. 루프 종료.`);
            break;
          }
          allPosts.push(p);
        }
        console.log(`[fetchLatestPosts] 추가 후 총 글 수: ${allPosts.length}개`);

        // limit에 도달했으면 종료
        if (allPosts.length >= limit) {
          console.log(`[fetchLatestPosts] limit(${limit})에 도달하여 페이징 종료.`);
          break;
        }

        currentPage += 1;
      }

      console.log(
        `[fetchLatestPosts] 최종 수집된 글 수: ${allPosts.length}개 (요청 limit: ${limit})`
      );
      return allPosts;
    } catch (error) {
      console.error('글 목록 수집 오류:', error);
      throw error;
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  }

  /**
   * 네이버 블로그 크롤링 (기존 호환성을 위한 래퍼 메서드)
   * @param {string} blogUrl - 네이버 블로그 URL
   * @param {boolean} includeContent - 본문 포함 여부 (기본값: false)
   * @returns {Promise<Array>} 글 목록 배열 (기존 형식 유지)
   */
  async crawlBlog(blogUrl, includeContent = false) {
    try {
      // 새로운 방식으로 글 목록 가져오기
      const posts = await this.fetchLatestPosts(blogUrl, MAX_POSTS);
      console.log(`[crawlBlog] fetchLatestPosts로부터 받은 글 수: ${posts.length}개`);

      // 기존 형식으로 변환 (호환성 유지)
      const formattedPosts = posts.map(post => ({
        title: post.title,
        link: post.url,
        date: post.date || '',
        thumbnail: null,
        content: null,
        preview: post.preview || null
      }));

      console.log(`[crawlBlog] 변환된 글 수: ${formattedPosts.length}개`);

      // 미리보기가 없는 경우, 각 포스트의 첫 줄만 가져오기 (병렬 처리로 최적화)
      const postsWithoutPreview = formattedPosts.filter(p => !p.preview);
      if (postsWithoutPreview.length > 0 && postsWithoutPreview.length <= 30) {
        console.log(`[crawlBlog] ${postsWithoutPreview.length}개 포스트의 미리보기 수집 중... (병렬 처리)`);
        
        // 병렬 처리로 모든 미리보기 동시 수집
        const previewPromises = postsWithoutPreview.map(async (post, index) => {
          try {
            const preview = await this.getPostPreview(post.link);
            return { link: post.link, preview, index };
          } catch (error) {
            console.log(`글 ${index + 1} 미리보기 수집 실패:`, error.message);
            return { link: post.link, preview: null, index };
          }
        });
        
        // 모든 미리보기 수집 완료 대기
        const previewResults = await Promise.all(previewPromises);
        
        // 결과를 formattedPosts에 반영
        previewResults.forEach(({ link, preview }) => {
          if (preview) {
            const postIndex = formattedPosts.findIndex(p => p.link === link);
            if (postIndex !== -1) {
              formattedPosts[postIndex].preview = preview;
            }
          }
        });
        
        console.log(`[crawlBlog] 미리보기 수집 완료: ${previewResults.filter(r => r.preview).length}개 성공`);
      }

      // 본문 수집 (옵션)
      if (includeContent) {
        console.log('본문 내용 수집 중...');
        for (let i = 0; i < formattedPosts.length; i++) {
          try {
            const content = await this.getPostContentStandalone(formattedPosts[i].link);
            formattedPosts[i].content = content;
          } catch (error) {
            console.log(`글 ${i + 1} 본문 수집 실패:`, error.message);
            formattedPosts[i].content = '';
          }
        }
      }

      console.log(`[crawlBlog] 최종 반환할 글 수: ${formattedPosts.length}개`);
      return formattedPosts;
    } catch (error) {
      console.error('크롤링 오류:', error);
      throw error;
    }
  }

  /**
   * 단일 글의 첫 줄 미리보기를 수집합니다 (빠른 요약용).
   * @param {string} postUrl - 글 URL
   * @returns {Promise<string>} 본문 첫 줄 (최대 100자)
   */
  async getPostPreview(postUrl) {
    let browser;
    try {
      // PC URL이 들어와도 항상 모바일 블로그 URL로 변환
      const mobileUrl = toMobileBlogUrl(postUrl);

      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });

      const page = await browser.newPage();
      await page.setViewport({ width: 1920, height: 1080 });
      await page.setUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      );

      await page.goto(mobileUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
      
      try {
        await page.waitForSelector('#postViewArea, .se-main-container, .post-view, #postView', { 
          timeout: 5000 
        });
      } catch (e) {
        await page.waitForTimeout(1000);
      }
      
      const preview = await page.evaluate(() => {
        const selectors = [
          '#postViewArea',
          '.se-main-container',
          '.post-view',
          '#postView',
          '.post_ct',
          '[class*="post-view"]',
          '.post-content'
        ];
        
        for (const selector of selectors) {
          const element = document.querySelector(selector);
          if (element) {
            const text = (element.innerText || element.textContent || '').trim();
            const firstLine = text.split('\n')[0].trim();
            return firstLine.length > 100 ? firstLine.substring(0, 100) + '...' : firstLine;
          }
        }
        
        return '';
      });
      
      await browser.close();
      return preview;
    } catch (error) {
      console.log(`미리보기 수집 오류 (${postUrl}):`, error.message);
      if (browser) {
        try {
          await browser.close();
        } catch (e) {}
      }
      return '';
    }
  }

  /**
   * 단일 글 본문을 수집합니다.
   * @param {Browser} browser - Puppeteer 브라우저 객체
   * @param {string} postUrl - 글 URL
   * @returns {Promise<string>} 본문 내용
   */
  async getPostContent(browser, postUrl) {
    let newPage;
    try {
      // ✅ PC URL이 들어와도 항상 모바일 블로그 URL로 변환
      const mobileUrl = toMobileBlogUrl(postUrl);
      
      newPage = await browser.newPage();
      await newPage.goto(mobileUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
      
      // 본문이 로드될 때까지 대기 (선택자 기반)
      try {
        await newPage.waitForSelector('#postViewArea, .se-main-container, .post-view, #postView', { 
          timeout: 5000 
        });
      } catch (e) {
        // 선택자를 찾지 못해도 계속 진행
        await newPage.waitForTimeout(1000);
      }
      
      const content = await newPage.evaluate(() => {
        // 네이버 블로그 본문 선택자
        const selectors = [
          '#postViewArea',
          '.se-main-container',
          '.post-view',
          '#postView',
          '.post_ct',
          '[class*="post-view"]',
          '.post-content'
        ];
        
        for (const selector of selectors) {
          const element = document.querySelector(selector);
          if (element) {
            return element.innerText || element.textContent || '';
          }
        }
        
        return '';
      });
      
      await newPage.close();
      return content.trim();
    } catch (error) {
      console.log(`본문 수집 오류 (${postUrl}):`, error.message);
      if (newPage) {
        try {
          await newPage.close();
        } catch (e) {}
      }
      return '';
    }
  }

  /**
   * 단일 글 본문만 수집하는 메서드 (브라우저 재사용)
   * @param {string} postUrl - 글 URL
   * @returns {Promise<string>} 본문 내용
   */
  async getPostContentStandalone(postUrl) {
    let browser;
    try {
      // PC URL이 들어와도 모바일 블로그 URL로 변환
      const mobileUrl = toMobileBlogUrl(postUrl);

      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });
      
      const content = await this.getPostContent(browser, mobileUrl);
      return content;
    } catch (error) {
      console.error('본문 수집 오류:', error);
      throw error;
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  }
}

// 함수와 크롤러 인스턴스를 모두 export
module.exports = new NaverBlogCrawler();
module.exports.toMobileBlogUrl = toMobileBlogUrl;

const puppeteer = require('puppeteer');

class NaverBlogCrawler {
  async crawlBlog(blogUrl) {
    let browser;
    try {
      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });
      
      const page = await browser.newPage();
      await page.setViewport({ width: 1920, height: 1080 });
      await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
      
      console.log('블로그 페이지 로딩 중...');
      await page.goto(blogUrl, { waitUntil: 'networkidle2', timeout: 30000 });
      
      // 페이지 로딩 대기
      await page.waitForTimeout(3000);
      
      // iframe 처리 - mainFrame 찾기
      let targetPage = page;
      await page.waitForTimeout(2000);
      
      const frameElement = await page.$('#mainFrame');
      if (frameElement) {
        const frame = await frameElement.contentFrame();
        if (frame) {
          targetPage = frame;
          console.log('iframe(mainFrame)에서 작업합니다.');
        }
      } else {
        // iframe을 직접 찾기
        const frames = page.frames();
        const mainFrame = frames.find(f => f.name() === 'mainFrame' || f.url().includes('PostList.naver'));
        if (mainFrame) {
          targetPage = mainFrame;
          console.log('iframe에서 작업합니다.');
        }
      }
      
      // 전체보기 카테고리 찾기 및 클릭
      console.log('전체보기 카테고리 찾는 중...');
      const 전체보기Clicked = await this.click전체보기(targetPage);
      
      if (!전체보기Clicked) {
        console.log('전체보기 버튼을 찾을 수 없습니다. 현재 페이지에서 글을 수집합니다.');
      }
      
      // 글 목록이 로드될 때까지 대기
      await targetPage.waitForTimeout(3000);
      
      // 드롭박스에서 30줄 보기 선택
      console.log('30줄 보기 설정 중...');
      await this.set30줄보기(targetPage);
      
      // 글 목록이 다시 로드될 때까지 대기
      await targetPage.waitForTimeout(2000);
      
      // 30개 글 수집
      console.log('글 수집 중...');
      const posts = await this.collectPosts(targetPage, browser, 30);
      
      return posts;
    } catch (error) {
      console.error('크롤링 오류:', error);
      throw error;
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  }
  
  async click전체보기(page) {
    try {
      // 정확한 선택자로 전체보기 찾기: <li class="allview"> 안의 <a id="category0">
      const clicked = await page.evaluate(() => {
        // 방법 1: id로 직접 찾기
        const category0 = document.querySelector('#category0');
        if (category0 && category0.textContent.includes('전체보기')) {
          category0.click();
          return true;
        }
        
        // 방법 2: li.allview 안의 링크 찾기
        const allviewLi = document.querySelector('li.allview');
        if (allviewLi) {
          const link = allviewLi.querySelector('a');
          if (link && (link.textContent.includes('전체보기') || link.id === 'category0')) {
            link.click();
            return true;
          }
        }
        
        // 방법 3: 일반적인 전체보기 링크 찾기
        const links = Array.from(document.querySelectorAll('a'));
        const 전체보기Link = links.find(link => 
          link.textContent.trim() === '전체보기' || 
          (link.textContent.includes('전체보기') && link.closest('li.allview'))
        );
        
        if (전체보기Link) {
          전체보기Link.click();
          return true;
        }
        
        return false;
      });
      
      if (clicked) {
        await page.waitForTimeout(3000);
        console.log('전체보기 클릭 성공');
        return true;
      }
      
      return false;
    } catch (error) {
      console.log('전체보기 클릭 실패:', error.message);
      return false;
    }
  }
  
  async set30줄보기(page) {
    try {
      // 드롭박스 토글 버튼 찾기 및 클릭
      const toggleButton = await page.$('#listCountToggle') || 
                          await page.$('a._ListCountToggle') ||
                          await page.$('.btn_select._ListCountToggle');
      
      if (toggleButton) {
        await toggleButton.click();
        await page.waitForTimeout(500); // 드롭박스가 열릴 때까지 대기
        
        // 드롭박스가 열렸는지 확인하고 30줄 보기 옵션 클릭
        const clicked = await page.evaluate(() => {
          const dropdown = document.querySelector('#changeListCount') ||
                          document.querySelector('.dropdown_select._changeListCount');
          
          if (dropdown && dropdown.getAttribute('area-hidden') !== 'true') {
            // data-value="30"인 옵션 찾기
            const option30 = dropdown.querySelector('a[data-value="30"]') ||
                            Array.from(dropdown.querySelectorAll('a.option')).find(a => 
                              a.textContent.includes('30줄 보기') || a.getAttribute('data-value') === '30'
                            );
            
            if (option30) {
              option30.click();
              return true;
            }
          }
          return false;
        });
        
        if (clicked) {
          await page.waitForTimeout(2000); // 페이지 리로드 대기
          console.log('30줄 보기 설정 완료');
          return true;
        }
      }
      
      return false;
    } catch (error) {
      console.log('30줄 보기 설정 실패:', error.message);
      return false;
    }
  }
  
  async collectPosts(page, browser, targetCount) {
    // 테이블 구조에서 직접 수집: <table class="blog2_list blog2_categorylist">
    const posts = await page.evaluate((targetCount) => {
      const postElements = [];
      
      // 테이블 찾기
      const table = document.querySelector('table.blog2_list.blog2_categorylist') ||
                   document.querySelector('table.blog2_categorylist');
      
      if (!table) {
        console.log('글 목록 테이블을 찾을 수 없습니다.');
        return postElements;
      }
      
      // tbody에서 모든 tr 찾기
      const tbody = table.querySelector('tbody');
      if (!tbody) {
        console.log('tbody를 찾을 수 없습니다.');
        return postElements;
      }
      
      const rows = Array.from(tbody.querySelectorAll('tr'));
      console.log(`찾은 행 수: ${rows.length}`);
      
      // 각 행에서 제목과 날짜 추출
      rows.forEach((row, index) => {
        try {
          // 제목 찾기: <td class="title"> 안의 <a> 태그
          const titleCell = row.querySelector('td.title');
          if (!titleCell) return;
          
          const titleLink = titleCell.querySelector('a[href*="PostView.naver"]');
          if (!titleLink) return;
          
          const title = titleLink.textContent.trim();
          const link = titleLink.href;
          
          // 날짜 찾기: <td class="date"> 안의 <span class="date pcol2">
          const dateCell = row.querySelector('td.date');
          let date = '';
          if (dateCell) {
            const dateSpan = dateCell.querySelector('span.date') || dateCell.querySelector('span.pcol2');
            if (dateSpan) {
              date = dateSpan.textContent.trim();
            } else {
              date = dateCell.textContent.trim();
            }
          }
          
          // 썸네일 찾기 (있는 경우)
          let thumbnail = null;
          const img = row.querySelector('img');
          if (img && img.src && !img.src.includes('spc.gif')) {
            thumbnail = img.src;
          }
          
          if (title && link) {
            postElements.push({
              title: title,
              link: link,
              date: date,
              thumbnail: thumbnail
            });
          }
        } catch (e) {
          console.error(`행 ${index} 처리 오류:`, e);
        }
      });
      
      // 최신순으로 정렬 (이미 최신순일 가능성이 높지만 확실히 하기 위해)
      // 날짜를 파싱하여 정렬 (간단하게 역순으로)
      return postElements.slice(0, targetCount);
    }, targetCount);
    
    console.log(`수집된 글 수: ${posts.length}/${targetCount}`);
    
    // 각 글의 본문 내용 가져오기
    console.log('본문 내용 수집 중...');
    for (let i = 0; i < Math.min(posts.length, targetCount); i++) {
      try {
        const content = await this.getPostContent(browser, posts[i].link);
        posts[i].content = content;
      } catch (error) {
        console.log(`글 ${i + 1} 본문 수집 실패:`, error.message);
        posts[i].content = '';
      }
    }
    
    return posts.slice(0, targetCount);
  }
  
  async getPostContent(browser, postUrl) {
    try {
      const newPage = await browser.newPage();
      await newPage.goto(postUrl, { waitUntil: 'networkidle2', timeout: 15000 });
      await newPage.waitForTimeout(2000);
      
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
      return '';
    }
  }
}

module.exports = new NaverBlogCrawler();


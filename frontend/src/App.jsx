import React, { useState } from 'react';
import './App.css';
import BlogCard from './components/BlogCard';
import PostModal from './components/PostModal';
import LogModal from './components/LogModal';

function App() {
  const [blogUrl, setBlogUrl] = useState('');
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedPost, setSelectedPost] = useState(null);
  const [logs, setLogs] = useState([]);
  const [showLogModal, setShowLogModal] = useState(false);

  const handleCrawl = async () => {
    if (!blogUrl.trim()) {
      setError('블로그 URL을 입력해주세요.');
      return;
    }

    setLoading(true);
    setError('');
    setPosts([]);
    setSelectedPost(null);
    setLogs([]);

    try {
      // 먼저 서버 연결 확인
      const healthController = new AbortController();
      const healthTimeout = setTimeout(() => healthController.abort(), 3000);
      
      // 크롤링 요청 (5분 타임아웃)
      const crawlController = new AbortController();
      const crawlTimeout = setTimeout(() => crawlController.abort(), 300000);
      
      // Vite proxy를 통해 API 호출 (상대 경로 사용)
      const response = await fetch('/api/crawl', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url: blogUrl }),
        signal: crawlController.signal,
      });
      
      clearTimeout(crawlTimeout);

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}: `;
        try {
          const errorData = await response.json();
          errorMessage += errorData.error || response.statusText || '크롤링 실패';
        } catch {
          errorMessage += response.statusText || '크롤링 실패';
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();

      // 로그 설정 (성공/실패 모두)
      if (data.logs && Array.isArray(data.logs)) {
        setLogs(data.logs);
      }

      console.log(`[프론트엔드] API로부터 받은 글 수: ${data.posts?.length || 0}개`);
      console.log(`[프론트엔드] 받은 데이터:`, data);
      
      const receivedPosts = data.posts || [];
      console.log(`[프론트엔드] 설정할 글 수: ${receivedPosts.length}개`);
      
      if (receivedPosts.length === 0) {
        setError('수집된 글이 없습니다. 블로그 URL을 확인해주세요.');
        return;
      }
      
      setPosts(receivedPosts);
    } catch (err) {
      let errorMessage = '크롤링 중 오류가 발생했습니다.';
      
      if (err.name === 'AbortError') {
        errorMessage = '요청 시간이 초과되었습니다. 네트워크 연결을 확인하거나 잠시 후 다시 시도해주세요.';
      } else if (err.name === 'TypeError' && (err.message.includes('fetch') || err.message.includes('Failed'))) {
        errorMessage = '백엔드 서버에 연결할 수 없습니다. 서버가 실행 중인지 확인해주세요. (포트 3000)';
      } else {
        errorMessage = err.message || errorMessage;
      }
      
      setError(errorMessage);
      console.error('크롤링 오류:', err);
      
      // 에러 로그 추가
      addLog('error', errorMessage, {
        name: err.name,
        message: err.message,
        stack: err.stack,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCardClick = (post) => {
    setSelectedPost(post);
  };

  const handleCloseModal = () => {
    setSelectedPost(null);
  };

  const handleOpenLogModal = () => {
    setShowLogModal(true);
  };

  const handleCloseLogModal = () => {
    setShowLogModal(false);
  };

  // 로그 추가 함수 - 에러와 경고만 저장
  const addLog = (type, message, details = {}) => {
    // 에러와 경고만 저장 (info, log는 제외)
    if (type !== 'error' && type !== 'warn') {
      return; // 일반 로그는 저장하지 않음
    }
    
    const logEntry = {
      type, // 'error', 'warn'만 저장
      message,
      details,
      timestamp: new Date().toISOString(),
    };
    setLogs((prev) => [...prev, logEntry]);
  };

  return (
    <div className="app">
      <div className="container">
        <div className="header-section">
          <h1 className="title">네이버 블로그 크롤러</h1>
          
          <div className="input-section">
            <input
              type="text"
              className="url-input"
              placeholder="네이버 블로그 URL 또는 아이디 입력 (예: https://blog.naver.com/username 또는 username)"
              value={blogUrl}
              onChange={(e) => setBlogUrl(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleCrawl()}
              disabled={loading}
            />
            <button
              className="crawl-button"
              onClick={handleCrawl}
              disabled={loading}
            >
              {loading ? '수집 중...' : '수집'}
            </button>
            <button
              className="log-button"
              onClick={handleOpenLogModal}
              title="디버깅 로그 보기"
            >
              📋 로그 {logs.length > 0 && `(${logs.length})`}
            </button>
          </div>
        </div>

        {error && <div className="error-message">{error}</div>}

        {loading && (
          <div className="loading">
            <div className="spinner"></div>
            <p>블로그를 분석하고 글을 수집하는 중...</p>
          </div>
        )}

        {posts.length > 0 && (
          <div className="results-section">
            <h2 className="results-title">수집된 글 ({posts.length}개)</h2>
            <div className="posts-grid">
              {posts.map((post, idx) => (
                <BlogCard
                  key={idx}
                  post={post}
                  onClick={() => handleCardClick(post)}
                />
              ))}
            </div>
          </div>
        )}

        {selectedPost && (
          <PostModal 
            post={selectedPost} 
            onClose={handleCloseModal}
            onAddLog={addLog}
          />
        )}

        {showLogModal && (
          <LogModal logs={logs} onClose={handleCloseLogModal} />
        )}
      </div>
    </div>
  );
}

export default App;



import React, { useState } from 'react';
import './App.css';
import BlogCard from './components/BlogCard';
import PostModal from './components/PostModal';

function App() {
  const [blogUrl, setBlogUrl] = useState('');
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedPost, setSelectedPost] = useState(null);

  const handleCrawl = async () => {
    if (!blogUrl.trim()) {
      setError('블로그 URL을 입력해주세요.');
      return;
    }

    setLoading(true);
    setError('');
    setPosts([]);
    setSelectedPost(null);

    try {
      const response = await fetch('http://localhost:3000/api/crawl', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url: blogUrl }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || '크롤링 실패');
      }

      setPosts(data.posts || []);
    } catch (err) {
      setError(err.message || '크롤링 중 오류가 발생했습니다.');
      console.error('크롤링 오류:', err);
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

  return (
    <div className="app">
      <div className="container">
        <div className="header-section">
          <h1 className="title">네이버 블로그 크롤러</h1>
          
          <div className="input-section">
            <input
              type="text"
              className="url-input"
              placeholder="네이버 블로그 URL을 입력하세요 (예: https://blog.naver.com/username)"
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
              {posts.map((post, index) => (
                <BlogCard
                  key={index}
                  post={post}
                  onClick={() => handleCardClick(post)}
                />
              ))}
            </div>
          </div>
        )}

        {selectedPost && (
          <PostModal post={selectedPost} onClose={handleCloseModal} />
        )}
      </div>
    </div>
  );
}

export default App;



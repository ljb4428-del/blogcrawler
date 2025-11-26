import React, { useEffect, useState } from 'react';
import './PostModal.css';

function PostModal({ post, onClose, onAddLog }) {
  const [content, setContent] = useState('');
  const [summary, setSummary] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [error, setError] = useState('');

  // Escape 키로 모달 닫기
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [onClose]);

  // post가 바뀔 때마다 자동으로 본문 가져오기
  useEffect(() => {
    if (!post || !post.link) return;

    async function fetchContent() {
      const requestId = Date.now();
      const startTime = new Date().toISOString();
      
      try {
        setLoading(true);
        setError('');
        setContent('');

        // 로그: 요청 시작
        if (onAddLog) {
          onAddLog('info', `[본문 요청 시작] URL: ${post.link}`, {
            requestId,
            url: post.link,
            postTitle: post.title,
            startTime,
          });
        }

        const requestBody = { url: post.link };
        
        // 로그: 요청 상세 정보
        if (onAddLog) {
          onAddLog('log', `[API 요청] POST /api/posts/content`, {
            requestId,
            method: 'POST',
            url: '/api/posts/content',
            headers: { 'Content-Type': 'application/json' },
            body: requestBody,
          });
        }

        // Vite proxy를 통해 API 호출 (상대 경로 사용)
        const res = await fetch('/api/posts/content', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
        });

        const endTime = new Date().toISOString();
        const responseTime = Date.now() - requestId;

        // 로그: 응답 상태
        if (onAddLog) {
          onAddLog(res.ok ? 'log' : 'warn', `[API 응답] Status: ${res.status} ${res.statusText}`, {
            requestId,
            status: res.status,
            statusText: res.statusText,
            ok: res.ok,
            responseTime: `${responseTime}ms`,
            endTime,
          });
        }

        if (!res.ok) {
          // 응답 본문 읽기 시도
          let errorData = null;
          try {
            const errorText = await res.text();
            try {
              errorData = JSON.parse(errorText);
            } catch {
              errorData = { raw: errorText };
            }
          } catch (e) {
            // 응답 본문 읽기 실패
          }

          if (onAddLog) {
            onAddLog('error', `[API 오류] HTTP ${res.status}: ${res.statusText}`, {
              requestId,
              status: res.status,
              statusText: res.statusText,
              errorData,
              url: post.link,
            });
          }

          throw new Error(`HTTP ${res.status}: ${res.statusText || '본문 API 요청 실패'}`);
        }

        const data = await res.json();
        
        // 로그: 응답 데이터
        if (onAddLog) {
          onAddLog('log', `[응답 데이터 수신] 본문 길이: ${data.content?.length || 0}자`, {
            requestId,
            contentLength: data.content?.length || 0,
            hasContent: !!data.content,
            hasError: !!data.error,
            error: data.error,
          });
        }

        if (!data.content || data.content.length < 10) {
          if (onAddLog) {
            onAddLog('warn', `[본문 길이 부족] 본문 길이: ${data.content?.length || 0}자`, {
              requestId,
              contentLength: data.content?.length || 0,
              fallbackToPreview: true,
            });
          }
          setContent(post.preview || post.content || '본문을 가져오지 못했습니다.');
        } else {
          setContent(data.content);
          if (onAddLog) {
            onAddLog('log', `[본문 수신 성공] ${data.content.length}자`, {
              requestId,
              contentLength: data.content.length,
            });
          }
        }
      } catch (err) {
        const errorDetails = {
          name: err.name,
          message: err.message,
          stack: err.stack,
          url: post.link,
        };

        if (onAddLog) {
          onAddLog('error', `[본문 가져오기 실패] ${err.message}`, errorDetails);
        }

        console.error('본문 API 오류:', err);
        setError(`본문을 가져오는 중 오류가 발생했습니다: ${err.message || '알 수 없는 오류'}`);
        // 오류 발생 시 preview나 content가 있으면 사용
        setContent(post.preview || post.content || '');
      } finally {
        setLoading(false);
      }
    }

    fetchContent();
  }, [post, onAddLog]);

  // 본문 가져온 후 요약 생성 (오류가 나도 본문은 정상 표시)
  useEffect(() => {
    if (!content || content.length < 50) return; // 본문이 충분히 있을 때만

    async function fetchSummary() {
      try {
        setLoadingSummary(true);
        
        // Vite proxy를 통해 API 호출 (상대 경로 사용)
        const res = await fetch('/api/posts/summary', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: post.link }),
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: 요약 생성 실패`);
        }

        const data = await res.json();
        if (data.summary) {
          setSummary(data.summary);
        }
      } catch (err) {
        console.error('요약 생성 오류:', err);
        // 오류가 나도 조용히 무시 (본문은 정상 표시)
      } finally {
        setLoadingSummary(false);
      }
    }

    fetchSummary();
  }, [content, post.link]);

  // 텍스트를 문맥에 맞게 문단 구분
  const formatTextWithParagraphs = (text) => {
    if (!text) return '';
    
    // 문장 끝(마침표, 느낌표, 물음표) 뒤에 줄바꿈 추가
    let formatted = text
      .replace(/([.!?。！？])\s+/g, '$1\n\n') // 문장 끝 뒤 공백을 두 줄바꿈으로
      .replace(/([.!?。！？])([A-Z가-힣])/g, '$1\n\n$2'); // 문장 끝 바로 뒤 대문자/한글
    
    // 연속된 줄바꿈 정리 (최대 2개)
    formatted = formatted.replace(/\n{3,}/g, '\n\n');
    
    // 연속된 공백 정리
    formatted = formatted.replace(/[ \t]+/g, ' ');
    
    return formatted.trim();
  };

  if (!post) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()} // 배경 클릭 시만 닫히게
      >
        <button className="modal-close" onClick={onClose}>
          ✕
        </button>

        {/* 제목 */}
        <div className="modal-header">
          <h2 className="modal-title">{post.title}</h2>
          
          {/* 요약 섹션 - 오류가 나도 본문은 정상 표시 */}
          {loadingSummary && (
            <p className="modal-summary-loading">요약 생성 중...</p>
          )}
          {summary && !loadingSummary && (
            <div className="modal-summary-section">
              <p className="modal-summary-text">{summary}</p>
            </div>
          )}
        </div>

        {/* 본문글 영역 */}
        <div className="modal-content-section">
          <h3>본문글</h3>
          {loading && <p className="loading-text">본문을 불러오는 중...</p>}
          {error && <p className="error-text">{error}</p>}
          {!loading && !error && (
            <div className="modal-content-text">
              {formatTextWithParagraphs(content || post.preview || post.content || '본문이 없습니다.')}
            </div>
          )}
        </div>

        {/* 원본 정보 (날짜 / 미리보기 등) */}
        <div className="modal-meta">
          {post.date && <p className="modal-date">작성일: {post.date}</p>}
          <a
            href={post.link}
            target="_blank"
            rel="noopener noreferrer"
            className="modal-link"
          >
            원문 블로그로 이동
          </a>
        </div>
      </div>
    </div>
  );
}

export default PostModal;

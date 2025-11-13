import React, { useEffect } from 'react';
import './PostModal.css';

function PostModal({ post, onClose }) {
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

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={handleBackdropClick}>
      <div className="modal-content">
        <button className="modal-close" onClick={onClose}>
          ×
        </button>
        
        <div className="modal-header">
          <h2 className="modal-title">{post.title || '제목 없음'}</h2>
          {post.date && <p className="modal-date">{post.date}</p>}
        </div>

        <div className="modal-body">
          {post.content ? (
            <div className="modal-text">
              {post.content.split('\n').map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          ) : (
            <p className="no-content">본문 내용이 없습니다.</p>
          )}
        </div>

        <div className="modal-footer">
          <a
            href={post.link}
            target="_blank"
            rel="noopener noreferrer"
            className="modal-link"
          >
            원문 보기 →
          </a>
        </div>
      </div>
    </div>
  );
}

export default PostModal;



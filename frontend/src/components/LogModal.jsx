import React, { useEffect, useRef } from 'react';
import './LogModal.css';

function LogModal({ logs, onClose }) {
  const logsEndRef = useRef(null);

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

  // 로그가 업데이트될 때마다 스크롤을 맨 아래로
  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const handleClearLogs = () => {
    // 로그 클리어는 부모 컴포넌트에서 처리
    onClose();
  };

  return (
    <div className="log-modal-backdrop" onClick={handleBackdropClick}>
      <div className="log-modal-content">
        <div className="log-modal-header">
          <h2 className="log-modal-title">디버깅 로그</h2>
          <div className="log-modal-header-right">
            <span className="log-count">{logs.length}개</span>
            <button className="log-modal-close" onClick={onClose}>
              ×
            </button>
          </div>
        </div>

        <div className="log-modal-body">
          {logs.length === 0 ? (
            <div className="no-logs">로그가 없습니다.</div>
          ) : (
            <div className="log-list">
              {logs.map((log, index) => (
                <div key={index} className={`log-item log-${log.type}`}>
                  <div className="log-header">
                    <span className="log-time">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                    <span className="log-type-badge">{log.type.toUpperCase()}</span>
                  </div>
                  <div className="log-message">{log.message}</div>
                  {log.details && Object.keys(log.details).length > 0 && (
                    <details className="log-details">
                      <summary className="log-details-summary">상세 정보</summary>
                      <pre className="log-details-content">
                        {JSON.stringify(log.details, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              ))}
              <div ref={logsEndRef} />
            </div>
          )}
        </div>

        <div className="log-modal-footer">
          <button className="log-clear-button" onClick={handleClearLogs}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}

export default LogModal;



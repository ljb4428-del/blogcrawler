import React from 'react';
import './BlogCard.css';

function BlogCard({ post, onClick }) {
  return (
    <div className="blog-card" onClick={onClick}>
      {post.thumbnail && (
        <div className="card-thumbnail">
          <img src={post.thumbnail} alt={post.title} />
        </div>
      )}
      <div className="card-content">
        <h3 className="card-title">{post.title || '제목 없음'}</h3>
        {post.preview && (
          <p className="card-preview">{post.preview}</p>
        )}
        {post.date && <p className="card-date">{post.date}</p>}
      </div>
    </div>
  );
}

export default BlogCard;



/**
 * 글 전체 텍스트를 150~200자 정도로 잘라서 반환하는 함수
 * @param {string} content - 원본 텍스트
 * @param {number} maxLength - 최대 길이 (기본값: 200)
 * @returns {string} 요약된 텍스트
 */
export function makeShortSummary(content, maxLength = 200) {
  if (!content) return "";
  
  // 줄바꿈/공백 제거 후 공백 하나로 통일
  const plain = content.replace(/\s+/g, " ").trim();
  
  if (plain.length <= maxLength) return plain;
  
  return plain.slice(0, maxLength) + "…";
}


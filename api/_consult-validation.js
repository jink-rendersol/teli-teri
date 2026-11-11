'use strict';

const REQUIRED = ['spaceType', 'area', 'rooms', 'bathrooms', 'address', 'budget', 'startDate', 'name', 'phone', 'callTime'];
const PHONE = /^(?:01[016789]-\d{3,4}-\d{4}|02-\d{3,4}-\d{4}|0(?:3[1-3]|4[1-4]|5[1-5]|6[1-4]|70)-\d{3,4}-\d{4})$/;

function validateConsult(data, now = new Date()) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return '입력 내용을 확인해 주세요.';
  if (REQUIRED.some(key => typeof data[key] !== 'string' || !data[key].trim())) return '필수 항목을 모두 입력해 주세요.';
  if (data.consent !== true) return '개인정보 수집·이용 동의가 필요합니다.';
  for (const key of REQUIRED.concat(['email', 'memo', 'attachment'])) {
    if (data[key] != null && (typeof data[key] !== 'string' || data[key].length > 1900)) return '입력 내용이 너무 길거나 형식이 올바르지 않습니다.';
  }
  if (!PHONE.test(data.phone.trim())) return '연락처 형식을 확인해 주세요.';
  if (data.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email.trim())) return '이메일 형식을 확인해 주세요.';
  if (!/^\d+(?:\.\d+)?(?:평|㎡)$/.test(data.area.trim()) || parseFloat(data.area) <= 0) return '면적을 양수로 입력해 주세요.';
  const match = data.startDate.trim().match(/^(\d{4})\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2})$/);
  if (!match) return '착공 희망일을 확인해 주세요.';
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const today = new Date(now.getTime() + 9 * 60 * 60 * 1000); today.setUTCHours(0, 0, 0, 0);
  const max = new Date(today); max.setUTCFullYear(max.getUTCFullYear() + 5);
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d || date < today || date > max) return '착공 희망일을 오늘부터 5년 이내의 유효한 날짜로 입력해 주세요.';
  return null;
}

module.exports = { validateConsult };

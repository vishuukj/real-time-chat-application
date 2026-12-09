const DEFAULT_PROD_BACKEND_URL = 'https://real-time-chat-application-6rx3.onrender.com';
const DEFAULT_DEV_BACKEND_URL = 'http://localhost:5000';

function isPlaceholderUrl(value) {
  if (!value) return true;
  const lower = value.toLowerCase();
  return (
    lower.includes('your-render-url') ||
    lower.includes('your-backend-url') ||
    lower.includes('<your-')
  );
}

export function resolveBackendUrl(rawEnvValue) {
  const cleaned = (rawEnvValue || '').trim().replace(/\/+$/, '');
  if (!isPlaceholderUrl(cleaned)) {
    return cleaned;
  }
  return process.env.NODE_ENV === 'production'
    ? DEFAULT_PROD_BACKEND_URL
    : DEFAULT_DEV_BACKEND_URL;
}

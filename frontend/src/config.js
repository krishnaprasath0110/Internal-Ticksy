// API Configuration
export const API_URL =
  process.env.REACT_APP_API_URL ||
  (typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? 'http://localhost:8000/api'
    : '/api');

// Other configuration constants can be added here
export const APP_NAME = 'Int-Ticksy By Futurense';
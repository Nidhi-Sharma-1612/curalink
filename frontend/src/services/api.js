import axios from 'axios';

// In dev, Vite proxy forwards /api → localhost:5000. In prod, set VITE_API_URL.
const BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({ baseURL: BASE_URL });

// The backend runs on a free host that sleeps when idle; a cold start plus
// retrieval and LLM synthesis can take a while, but a request must never hang forever.
const CHAT_TIMEOUT_MS = 120_000;
const SESSION_TIMEOUT_MS = 20_000;

/** Turns network/timeout failures into a message a visitor can act on. */
export function describeError(err) {
  if (err?.code === 'ECONNABORTED' || err?.code === 'ERR_NETWORK' || !err?.response) {
    return 'The research server is waking up or unreachable. Please wait a moment and try again.';
  }
  return err.response?.data?.error || err.message || 'Something went wrong';
}

export async function sendMessage({ sessionId, message, disease, patientName, location }) {
  const res = await api.post(
    '/chat',
    { sessionId, message, disease, patientName, location },
    { timeout: CHAT_TIMEOUT_MS }
  );
  return res.data;
}

export async function getSession(sessionId) {
  const res = await api.get(`/sessions/${sessionId}`, { timeout: SESSION_TIMEOUT_MS });
  return res.data;
}

export async function clearSession(sessionId) {
  await api.delete(`/sessions/${sessionId}`, { timeout: SESSION_TIMEOUT_MS });
}

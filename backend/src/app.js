require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const chatRouter = require('./routes/chat');

const app = express();

app.use(cors());
app.use(express.json());

// Health check — reports DB state so a paused/unreachable database is visible
// instead of the whole service appearing to hang.
app.get('/health', (_req, res) =>
  res.json({ status: 'ok', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' })
);

// Routes
app.use('/api', chatRouter);

// Global error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

// Start serving immediately. Previously the server only listened after MongoDB
// connected and exited on failure, so a paused/unreachable database put the
// service into a crash-restart loop where every request hung. Now research
// answers still work without the DB (history is just not saved), and the
// connection is retried in the background.
app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));

// Fail fast instead of buffering queries for 10s when the DB is down.
mongoose.set('bufferCommands', false);

const RETRY_MS = 30_000;
async function connectWithRetry() {
  if (!MONGODB_URI) {
    console.error('MONGODB_URI is not set — running without conversation history');
    return;
  }
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10_000 });
    console.log('Connected to MongoDB');
  } catch (err) {
    console.error(`MongoDB connection error: ${err.message} — retrying in ${RETRY_MS / 1000}s`);
    setTimeout(connectWithRetry, RETRY_MS);
  }
}
connectWithRetry();

module.exports = app;

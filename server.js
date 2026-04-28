import express from 'express';

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN;
const DEFAULT_CHAT_ID = process.env.CHAT_ID;
const API_BASE = BOT_TOKEN ? `https://api.telegram.org/bot${BOT_TOKEN}` : null;

function requireConfig(res) {
  if (!BOT_TOKEN) {
    res.status(500).json({ ok: false, error: 'BOT_TOKEN is not configured' });
    return false;
  }
  return true;
}

async function telegram(method, payload) {
  const response = await fetch(`${API_BASE}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok || !data.ok) {
    throw new Error(data.description || `Telegram API error (${response.status})`);
  }

  return data;
}

app.get('/', (_req, res) => {
  res.json({ ok: true, service: 'telegram-relay' });
});

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'telegram-relay',
    botConfigured: Boolean(BOT_TOKEN),
    defaultChatConfigured: Boolean(DEFAULT_CHAT_ID),
  });
});

app.post('/send-message', async (req, res) => {
  if (!requireConfig(res)) return;

  const {
    chat_id,
    text,
    parse_mode = 'HTML',
    disable_web_page_preview = false
  } = req.body || {};

  const targetChatId = chat_id || DEFAULT_CHAT_ID;

  if (!targetChatId) {
    return res.status(400).json({ ok: false, error: 'chat_id is required' });
  }

  if (!text || typeof text !== 'string') {
    return res.status(400).json({ ok: false, error: 'text is required' });
  }

  try {
    const result = await telegram('sendMessage', {
      chat_id: targetChatId,
      text,
      parse_mode,
      disable_web_page_preview,
    });

    res.json({ ok: true, result: result.result });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.post('/send-photo', async (req, res) => {
  if (!requireConfig(res)) return;

  const {
    chat_id,
    photo,
    caption = '',
    parse_mode = 'HTML'
  } = req.body || {};

  const targetChatId = chat_id || DEFAULT_CHAT_ID;

  if (!targetChatId) {
    return res.status(400).json({ ok: false, error: 'chat_id is required' });
  }

  if (!photo || typeof photo !== 'string') {
    return res.status(400).json({ ok: false, error: 'photo is required' });
  }

  try {
    const result = await telegram('sendPhoto', {
      chat_id: targetChatId,
      photo,
      caption,
      parse_mode,
    });

    res.json({ ok: true, result: result.result });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`telegram-relay listening on port ${PORT}`);
});

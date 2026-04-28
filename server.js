import express from 'express';

const app = express();
app.use(express.json({ limit: '2mb' }));

const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN;
const DEFAULT_CHAT_ID = process.env.CHAT_ID;
const API_BASE = BOT_TOKEN ? `https://api.telegram.org/bot${BOT_TOKEN}` : null;

function jsonRpc(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function jsonRpcError(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

async function telegram(method, payload) {
  if (!BOT_TOKEN) {
    throw new Error('BOT_TOKEN is not configured');
  }

  const response = await fetch(`${API_BASE}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok || !data.ok) {
    throw new Error(data.description || `Telegram API error (${response.status})`);
  }

  return data.result;
}

app.get('/', (_req, res) => {
  res.json({ ok: true, service: 'telegram-mcp' });
});

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'telegram-mcp',
    botConfigured: Boolean(BOT_TOKEN),
    defaultChatConfigured: Boolean(DEFAULT_CHAT_ID),
  });
});

app.post('/', async (req, res) => {
  const { id, method, params } = req.body || {};

  try {
    if (method === 'initialize') {
      return res.json(
        jsonRpc(id, {
          protocolVersion: '2024-11-05',
          capabilities: {
            tools: {},
          },
          serverInfo: {
            name: 'telegram-mcp',
            version: '1.0.0',
          },
        })
      );
    }

    if (method === 'notifications/initialized') {
      return res.status(204).end();
    }

    if (method === 'tools/list') {
      return res.json(
        jsonRpc(id, {
          tools: [
            {
              name: 'send_message',
              description: 'Send a text message to Telegram',
              inputSchema: {
                type: 'object',
                properties: {
                  chat_id: {
                    type: 'string',
                    description: 'Telegram chat or channel id. Optional if default CHAT_ID is configured.',
                  },
                  text: {
                    type: 'string',
                    description: 'Message text to send',
                  },
                  parse_mode: {
                    type: 'string',
                    enum: ['HTML', 'MarkdownV2'],
                    description: 'Optional Telegram parse mode',
                  },
                  disable_web_page_preview: {
                    type: 'boolean',
                    description: 'Disable link previews',
                  },
                },
                required: ['text'],
              },
            },
            {
              name: 'send_photo',
              description: 'Send a photo to Telegram by URL or file id',
              inputSchema: {
                type: 'object',
                properties: {
                  chat_id: {
                    type: 'string',
                    description: 'Telegram chat or channel id. Optional if default CHAT_ID is configured.',
                  },
                  photo: {
                    type: 'string',
                    description: 'Photo URL or Telegram file id',
                  },
                  caption: {
                    type: 'string',
                    description: 'Optional caption',
                  },
                  parse_mode: {
                    type: 'string',
                    enum: ['HTML', 'MarkdownV2'],
                    description: 'Optional Telegram parse mode',
                  },
                },
                required: ['photo'],
              },
            },
          ],
        })
      );
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const args = params?.arguments || {};

      if (toolName === 'send_message') {
        const targetChatId = args.chat_id || DEFAULT_CHAT_ID;
        if (!targetChatId) {
          return res.json(jsonRpcError(id, -32000, 'chat_id is required'));
        }
        if (!args.text) {
          return res.json(jsonRpcError(id, -32000, 'text is required'));
        }

        const result = await telegram('sendMessage', {
          chat_id: targetChatId,
          text: args.text,
          parse_mode: args.parse_mode || 'HTML',
          disable_web_page_preview: Boolean(args.disable_web_page_preview),
        });

        return res.json(
          jsonRpc(id, {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  ok: true,
                  message_id: result.message_id,
                  chat_id: result.chat.id,
                }),
              },
            ],
          })
        );
      }

      if (toolName === 'send_photo') {
        const targetChatId = args.chat_id || DEFAULT_CHAT_ID;
        if (!targetChatId) {
          return res.json(jsonRpcError(id, -32000, 'chat_id is required'));
        }
        if (!args.photo) {
          return res.json(jsonRpcError(id, -32000, 'photo is required'));
        }

        const result = await telegram('sendPhoto', {
          chat_id: targetChatId,
          photo: args.photo,
          caption: args.caption || '',
          parse_mode: args.parse_mode || 'HTML',
        });

        return res.json(
          jsonRpc(id, {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  ok: true,
                  message_id: result.message_id,
                  chat_id: result.chat.id,
                }),
              },
            ],
          })
        );
      }

      return res.json(jsonRpcError(id, -32601, `Unknown tool: ${toolName}`));
    }

    return res.json(jsonRpcError(id, -32601, `Unknown method: ${method}`));
  } catch (error) {
    return res.json(jsonRpcError(id, -32000, error.message || 'Internal error'));
  }
});

app.listen(PORT, () => {
  console.log(`telegram-mcp listening on port ${PORT}`);
});

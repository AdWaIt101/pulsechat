// api/summarize.js
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'GEMINI_API_KEY not configured on server' });
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const { transcript = [], chatName = 'this chat' } = req.body || {};
  if (!Array.isArray(transcript) || transcript.length === 0) {
    return res.status(400).json({ error: 'No messages provided to summarize.' });
  }

  const formattedChat = transcript
    .slice(-30)
    .map((m) => `${m.sender}: ${m.text}`)
    .join('\n');

  const prompt = `You are an assistant inside PulseChat summarizing recent messages in "${chatName}".
Return STRICT valid JSON with this exact schema:
{
  "bullets": ["short bullet 1", "short bullet 2", "short bullet 3"],
  "replies": ["short reply 1", "short reply 2", "short reply 3"]
}

Rules:
- Provide 2 to 3 concise, natural bullet points capturing decisions, questions, or updates.
- Provide 3 short, casual one-tap smart reply suggestions (under 8 words each).
- Never include markdown fences or extra text outside the JSON.

Conversation:
${formattedChat}`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({ error: 'AI service error', detail: errText });
    }

    const data = await response.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const textPart = parts.find((p) => !p.thought && p.text) || parts[parts.length - 1];
    const rawText = textPart?.text || '{}';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);

    return res.status(200).json({
      bullets: Array.isArray(parsed.bullets) ? parsed.bullets.slice(0, 3) : [],
      replies: Array.isArray(parsed.replies) ? parsed.replies.slice(0, 3) : [],
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to summarize chat' });
  }
}
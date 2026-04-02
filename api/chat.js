// api/chat.js — Vercel Serverless Function
// This runs on Vercel's servers. The API key never touches the browser.
// Your GEMINI_API_KEY env variable is injected by Vercel at runtime.

export default async function handler(req, res) {

  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Basic CORS headers (Vercel handles same-origin but this is good practice)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Check the API key exists in environment
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'GEMINI_API_KEY not configured. Add it in Vercel → Settings → Environment Variables.',
    });
  }

  // Parse request body
  const { messages, system } = req.body;

  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'Invalid request: messages array required.' });
  }

  // Rate limit: max 30 messages per conversation (prevents abuse)
  if (messages.length > 60) {
    return res.status(429).json({ error: 'Conversation too long. Please refresh and start a new chat.' });
  }

  try {
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;

    const geminiResponse = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: system || '' }],
        },
        contents: messages,
        generationConfig: {
          maxOutputTokens: 700,
          temperature: 0.85,
        },
      }),
    });

    const data = await geminiResponse.json();

    // Forward Gemini errors cleanly
    if (data.error) {
      return res.status(502).json({ error: data.error.message || 'Gemini API error' });
    }

    // Extract the reply text
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!reply) {
      return res.status(502).json({ error: 'Empty response from Gemini.' });
    }

    return res.status(200).json({ reply });

  } catch (err) {
    console.error('VIKIAI proxy error:', err);
    return res.status(500).json({ error: 'Internal server error. Please try again.' });
  }
}
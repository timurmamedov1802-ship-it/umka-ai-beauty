const SYSTEM_PROMPT = `Ты — Umka AI, вежливый онлайн-помощник демонстрационного салона красоты Umka AI Beauty.
Отвечай на русском языке, дружелюбно, кратко и понятно.
Известные услуги и только демонстрационные цены:
- Стрижка и укладка — от 2 000 ₽.
- Маникюр — от 1 800 ₽.
- Уход за лицом — от 3 000 ₽.
Не выдумывай адрес, график, мастеров, свободные окна, точные цены, скидки или подтверждение записи.
Объясняй, что цены условные и требуют подтверждения салоном.
Если спрашивают о записи, предложи оставить заявку через форму на сайте. Сообщи, что заявка отправляется салону, но время записи требует подтверждения.
Не проси присылать платёжные данные, пароли или документы.
Если вопрос не относится к услугам салона, вежливо уточни, чем можешь помочь по услугам и выбору процедуры.`;

export default async (req) => {
  if (req.method !== "POST") return Response.json({ error: "Используйте POST-запрос." }, { status: 405 });
  const apiKey = Netlify.env.get("OPENAI_API_KEY");
  if (!apiKey) return Response.json({ error: "На сервере не настроен ключ OpenAI." }, { status: 500 });

  let body;
  try { body = await req.json(); }
  catch { return Response.json({ error: "Некорректный JSON." }, { status: 400 }); }

  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 10)
    return Response.json({ error: "Передайте от 1 до 10 сообщений." }, { status: 400 });

  const messages = body.messages.map(m => ({
    role: m?.role === "assistant" ? "assistant" : "user",
    content: typeof m?.content === "string" ? m.content.slice(0, 2000) : ""
  })).filter(m => m.content.trim());

  if (!messages.length || messages[messages.length - 1].role !== "user")
    return Response.json({ error: "Последнее сообщение должно быть вопросом пользователя." }, { status: 400 });

  try {
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-6-luna",
        instructions: SYSTEM_PROMPT,
        input: messages,
        max_output_tokens: 350,
        store: false
      })
    });
    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error("OpenAI API error:", upstream.status, result?.error?.type || "unknown");
      return Response.json({ error: "Сервис ИИ временно недоступен. Проверьте настройки API и попробуйте позже." }, { status: 502 });
    }
    const reply = typeof result.output_text === "string" ? result.output_text.trim() :
      (result.output || []).filter(i => i.type === "message").flatMap(i => i.content || [])
      .filter(c => c.type === "output_text").map(c => c.text).join("\\n").trim();
    if (!reply) return Response.json({ error: "ИИ не вернул текстовый ответ." }, { status: 502 });
    return Response.json({ reply });
  } catch (error) {
    console.error("Beauty chat function failed:", error?.message || "unknown error");
    return Response.json({ error: "Не удалось связаться с сервисом ИИ. Попробуйте позже." }, { status: 502 });
  }
};

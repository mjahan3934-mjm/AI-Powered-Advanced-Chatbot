// React without a build step: h() is React.createElement
const h = React.createElement;
const { useState, useRef, useEffect } = React;

// Free-tier models, tried in order when one is busy or out of quota
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
const PERSONAS = {
  assistant: { name: "Helpful assistant", color: "#1f6feb", prompt: "You are a clear, friendly, accurate assistant." },
  mentor:    { name: "Code mentor", color: "#0f8a5f", prompt: "You are a patient senior developer. Explain your reasoning and put code in fenced blocks with a language tag." },
  writer:    { name: "Creative writer", color: "#a33ea1", prompt: "You are an imaginative writer with vivid, concise prose." },
  interview: { name: "Interview coach", color: "#b45309", prompt: "You are a job interview coach. Ask one question at a time and give honest feedback." },
  custom:    { name: "Custom persona", color: "#475569", prompt: "" }
};

/* ---------- Streaming from the Gemini API (server-sent events) ---------- */
async function streamReply({ apiKey, system, messages, signal, onToken }) {
  let res;
  for (const model of MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`;
    res = await fetch(url, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }]
      }))
    })
    });
    if (![429, 500, 503].includes(res.status)) break;
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(res.status === 429
      ? "Free limit reached. Wait a while and try again."
      : body?.error?.message || `Request failed (${res.status})`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop(); // keep the incomplete line for the next chunk
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const event = JSON.parse(line.slice(5));
      if (event.error) throw new Error(event.error.message);
      for (const part of event.candidates?.[0]?.content?.parts || []) {
        if (part.text && !part.thought) onToken(part.text);
      }
    }
  }
}

/* Simulated stream so the UI works without a key */
async function demoReply({ signal, onToken }) {
  const text = "**Demo mode** (no API key yet). This reply is simulated.\n\n```javascript\nfunction greet(name) {\n  return `Hello, ${name}!`;\n}\nconsole.log(greet(\"developer\"));\n```\nAdd your key in the sidebar for real answers.";
  for (const token of text.match(/\s*\S+/g)) {
    if (signal.aborted) return;
    await new Promise(r => setTimeout(r, 45));
    onToken(token);
  }
}

/* ---------- Rendering ---------- */
function CodeBlock({ lang, code }) {
  const [label, setLabel] = useState("Copy");
  const html = hljs.getLanguage(lang)
    ? hljs.highlight(code, { language: lang }).value
    : hljs.highlightAuto(code).value;

  async function copy() {
    try { await navigator.clipboard.writeText(code); setLabel("Copied"); }
    catch { setLabel("Copy failed"); }
    setTimeout(() => setLabel("Copy"), 1500);
  }
  return h("div", { className: "code" },
    h("header", null, h("span", null, lang || "code"), h("button", { onClick: copy }, label)),
    h("pre", null, h("code", { className: "hljs", dangerouslySetInnerHTML: { __html: html } })));
}

// Odd-numbered parts are fenced code; this also handles a block still streaming
function Markdown({ text }) {
  return h("div", { className: "md" }, text.split(/^[ \t]*```/m).map((part, i) => {
    if (i % 2) {
      const nl = part.indexOf("\n");
      if (nl < 0) return null;
      return h(CodeBlock, { key: i, lang: part.slice(0, nl).trim(), code: part.slice(nl + 1).replace(/\n$/, "") });
    }
    return h("div", { key: i, dangerouslySetInnerHTML: { __html: DOMPurify.sanitize(marked.parse(part)) } });
  }));
}

/* ---------- App ---------- */
function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [persona, setPersona] = useState("assistant");
  const [customPrompt, setCustomPrompt] = useState("You are a travel guide.");
  const [apiKey, setApiKey] = useState(""); // memory only, never saved
  const [busy, setBusy] = useState(false);
  const controller = useRef(null);
  const log = useRef(null);
  const stick = useRef(true); // auto-scroll unless the user scrolled up

  useEffect(() => {
    document.documentElement.style.setProperty("--accent", PERSONAS[persona].color);
  }, [persona]);
  useEffect(() => {
    if (stick.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    const history = [...messages, { role: "user", content: text }];
    const name = PERSONAS[persona].name;
    setMessages([...history, { role: "assistant", content: "", name }]);
    setInput("");
    setBusy(true);
    stick.current = true;
    controller.current = new AbortController();

    const patch = change => setMessages(list =>
      [...list.slice(0, -1), change(list[list.length - 1])]);

    try {
      const run = apiKey ? streamReply : demoReply;
      await run({
        apiKey,
        system: (persona === "custom" ? customPrompt : PERSONAS[persona].prompt) || PERSONAS.assistant.prompt,
        messages: history.filter(m => m.content).map(({ role, content }) => ({ role, content })),
        signal: controller.current.signal,
        onToken: token => patch(m => ({ ...m, content: m.content + token }))
      });
    } catch (err) {
      if (err.name !== "AbortError") patch(m => ({ ...m, error: err.message }));
    } finally {
      setBusy(false);
    }
  }

  function newChat() {
    controller.current?.abort();
    setMessages([]);
  }

  return h("div", { className: "app" },
    h("aside", null,
      h("h1", null, "Persona Chat"),
      h("button", { onClick: newChat, disabled: busy }, "New chat"),
      Object.entries(PERSONAS).map(([id, p]) =>
        h("button", { key: id, className: "persona" + (id === persona ? " active" : ""), "aria-pressed": id === persona, onClick: () => setPersona(id) }, p.name)),
      persona === "custom" && h("textarea", { rows: 3, value: customPrompt, "aria-label": "Custom persona instructions", onChange: e => setCustomPrompt(e.target.value) }),
      h("input", { type: "password", placeholder: "Gemini API key (free)", "aria-label": "API key", value: apiKey, onChange: e => setApiKey(e.target.value.trim()) }),
      h("small", null, apiKey ? "Live mode. Your key stays in this tab only." : "Demo mode. Add a key for real replies.")),

    h("main", null,
      h("div", {
        className: "log", ref: log,
        onScroll: e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }
      },
        !messages.length && h("p", { className: "empty" }, "Pick a persona and ask your first question."),
        messages.map((m, i) => m.role === "user"
          ? h("div", { key: i, className: "msg user" }, m.content)
          : h("div", { key: i, className: "msg" },
              h("div", { className: "who" }, m.name),
              h(Markdown, { text: m.content }),
              busy && i === messages.length - 1 && !m.content && h("span", null, "Thinking…"),
              m.error && h("div", { className: "error" }, m.error)))),
      h("div", { className: "composer" },
        h("textarea", {
          rows: 2, value: input, placeholder: "Message (Shift+Enter for a new line)", "aria-label": "Message",
          onChange: e => setInput(e.target.value),
          onKeyDown: e => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
          }
        }),
        busy
          ? h("button", { onClick: () => controller.current.abort() }, "Stop")
          : h("button", { className: "send", onClick: send, disabled: !input.trim() }, "Send"))));
}

ReactDOM.createRoot(document.getElementById("root")).render(h(App));

import { useCallback, useEffect, useRef, useState } from "react";
import { createChat } from "@octovoz/chat-core";

const KEY = "chat-core-test:settings";
const load = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
};
const fmt = (e) => (e && e.type ? `${e.type} (status ${e.status}): ${e.message}` : String(e && e.message ? e.message : e));
const time = () => new Date().toLocaleTimeString();

const HINTS = {
  NETWORK: "The host cannot be reached. Check the host address and that its DNS name resolves.",
  ORIGIN_NOT_ALLOWED: "Add this page's domain (for local testing: localhost) under Allowed domains in the portal.",
  IDENTITY_REQUIRED: "The channel is set to 'Only signed-in customers'. Turn that off for this test.",
  CHAT_UNAVAILABLE: "The chat is switched off or unavailable on the server.",
  RATE_LIMITED: "Too many requests. Wait a minute and retry.",
  CONFLICT: "That conversation is closed. Start a new one.",
};

export default function App() {
  const saved = load();
  const [host, setHost] = useState(saved.host || import.meta.env.VITE_CHAT_HOST || "");
  const [site, setSite] = useState(saved.site || import.meta.env.VITE_CHAT_SITE || "");
  const [results, setResults] = useState({}); // step -> { ok, detail }
  const [events, setEvents] = useState([]);
  const [conn, setConn] = useState("closed");
  const [convId, setConvId] = useState(null);
  const [view, setView] = useState({ messages: [], pending: [] });
  const [text, setText] = useState("Hello from chat-core test");
  const chatRef = useRef(null);
  const viewRef = useRef(null);
  const unsubs = useRef([]);

  const log = useCallback((line) => setEvents((x) => [`${time()}  ${line}`, ...x].slice(0, 80)), []);
  const mark = useCallback((step, ok, detail) => setResults((r) => ({ ...r, [step]: { ok, detail } })), []);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ host, site })); } catch {}
  }, [host, site]);

  const teardown = useCallback(() => {
    unsubs.current.forEach((f) => { try { f(); } catch {} });
    unsubs.current = [];
    if (chatRef.current) { try { chatRef.current.disconnect(); } catch {} }
    chatRef.current = null; viewRef.current = null;
    setConn("closed"); setConvId(null); setView({ messages: [], pending: [] });
  }, []);
  useEffect(() => teardown, [teardown]);

  function client() {
    if (!host.trim() || !site.trim()) throw new Error("Enter the chat host and site key first.");
    if (!chatRef.current) {
      const chat = createChat({ host: host.trim().replace(/\/+$/, ""), site: site.trim() });
      chatRef.current = chat;
      unsubs.current.push(chat.subscribe((s) => { setConn(s.connection); }));
      for (const t of ["message", "conversation", "resync", "session"]) {
        unsubs.current.push(chat.on(t, (d) => log(`event "${t}" ${JSON.stringify(d).slice(0, 120)}`)));
      }
    }
    return chatRef.current;
  }

  function attach(id) {
    const chat = chatRef.current;
    if (viewRef.current) viewRef.current.close();
    viewRef.current = chat.conversation(id);
    unsubs.current.push(viewRef.current.subscribe((s) => setView({ messages: s.messages, pending: s.pending })));
    setConvId(id);
  }

  async function step(name, fn) {
    log(`> ${name}`);
    try {
      const detail = await fn();
      mark(name, true, detail);
      log(`PASS ${name}${detail ? ": " + detail : ""}`);
    } catch (e) {
      const hint = HINTS[e && e.type] ? " Hint: " + HINTS[e.type] : "";
      mark(name, false, fmt(e) + hint);
      log(`FAIL ${name}: ${fmt(e)}`);
    }
  }

  const tests = {
    "1. Read channel config": () => step("1. Read channel config", async () => {
      const cfg = await client().config();
      return `name "${cfg.name}", colour ${cfg.color}, online ${cfg.online}, signed-in only ${cfg.requireIdentity}`;
    }),
    "2. Start visitor session": () => step("2. Start visitor session", async () => {
      const v = await client().start({ create: false });
      return v ? `visitor ${v.id}` : "no earlier visitor on this device (normal on first run)";
    }),
    "3. List conversations": () => step("3. List conversations", async () => {
      const list = await client().conversations();
      const open = list.find((c) => c.canReply);
      if (open) attach(open.id);
      return `${list.length} found${open ? ", resumed " + open.id : ""}`;
    }),
    "4. Send a message": () => step("4. Send a message", async () => {
      const chat = client();
      if (!viewRef.current) {
        const c = await chat.startConversation(text);
        attach(c.id);
        return `conversation ${c.id} created. Check it in the portal under Messages`;
      }
      await viewRef.current.send({ text });
      return "sent on the existing conversation";
    }),
    "5. Open live connection": () => step("5. Open live connection", async () => {
      const chat = client();
      chat.connect();
      for (let i = 0; i < 40; i++) {
        if (chat.getState().connection === "open") return "connection open. Now reply from the portal";
        await new Promise((r) => setTimeout(r, 250));
      }
      throw new Error("Connection did not open within 10 seconds.");
    }),
    "6. End session": () => step("6. End session", async () => {
      await client().endSession();
      teardown();
      return "visitor forgotten on this device";
    }),
  };

  async function sendFile(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    await step("Send a file", async () => {
      if (!viewRef.current) throw new Error("Send a message first (step 4) so a conversation exists.");
      await viewRef.current.send({ text: "", file: f });
      return `${f.name} (${f.size} bytes) sent`;
    });
  }

  const names = Object.keys(tests);
  return (
    <main>
      <h1>chat-core test</h1>
      <p className="lead">Tests <code>@octovoz/chat-core</code> directly, without chat-react. Run the steps in order and watch each result.</p>

      <section>
        <h2>Settings</h2>
        <label htmlFor="host">Chat host</label>
        <input id="host" value={host} onChange={(e) => { setHost(e.target.value); teardown(); }} placeholder="https://your-chat-host" />
        <label htmlFor="site">Site key</label>
        <input id="site" value={site} onChange={(e) => { setSite(e.target.value); teardown(); }} placeholder="your-site-key" />
        <p className="hint">This page's domain must be in Allowed domains. For local testing add <code>localhost</code>.</p>
      </section>

      <section>
        <h2>Steps <span className={"pill " + conn}>{conn}</span></h2>
        <label htmlFor="msg">Test message</label>
        <input id="msg" value={text} onChange={(e) => setText(e.target.value)} />
        <ul className="steps">
          {names.map((n) => {
            const r = results[n];
            return (
              <li key={n}>
                <button onClick={tests[n]}>{n}</button>
                {r && <span className={r.ok ? "ok" : "bad"}>{r.ok ? "PASS" : "FAIL"}</span>}
                {r && <p className="detail">{r.detail}</p>}
              </li>
            );
          })}
          <li>
            <label className="filebtn">Send a file (optional)
              <input type="file" onChange={sendFile} />
            </label>
            {results["Send a file"] && (
              <>
                <span className={results["Send a file"].ok ? "ok" : "bad"}>{results["Send a file"].ok ? "PASS" : "FAIL"}</span>
                <p className="detail">{results["Send a file"].detail}</p>
              </>
            )}
          </li>
        </ul>
      </section>

      <section>
        <h2>Conversation {convId ? <small>({convId})</small> : null}</h2>
        {!view.messages.length && !view.pending.length && <p className="hint">No messages yet.</p>}
        <div className="thread">
          {view.messages.map((m) => (
            <div key={m.id} className={"bubble " + (m.from === "visitor" ? "me" : "them")}>
              <small>{m.from}{m.agent ? " · " + m.agent.name : ""}</small>
              {m.text && <p>{m.text}</p>}
              {(m.files || []).map((f) => (
                <a key={f.id} href={chatRef.current ? chatRef.current.fileUrl(f.url) : f.url} target="_blank" rel="noreferrer">{f.name}</a>
              ))}
            </div>
          ))}
          {view.pending.map((p) => (
            <div key={p.echoId} className="bubble me pending">
              <small>{p.failed ? "not sent" : "sending"}</small><p>{p.text || p.fileName}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2>Event log</h2>
        <pre className="log">{events.join("\n") || "Nothing yet."}</pre>
      </section>
    </main>
  );
}

import { useEffect, useState } from "react";
import { ago, fullDate, timelineParts } from "../format.js";
import { T } from "../i18n.jsx";

// `now` is null during server render and hydration, then the browser's
// clock, so relative words and the viewer's time zone appear after mount.
export function useNow() {
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const WORDS = { today: ["今天", "Today"], yesterday: ["昨天", "Yesterday"] };

// Timeline label, one <span> per part so the column can stack them.
export function Stamp({ iso, now }) {
  const parts = now ? timelineParts(iso, { now, timeZone: undefined }) : timelineParts(iso, { relative: false });
  return (
    <time dateTime={iso} title={now ? fullDate(iso, undefined) : fullDate(iso)}>
      {parts.map((part, index) => (
        <span key={index}>{WORDS[part] ? <T en={WORDS[part][1]} zh={WORDS[part][0]} /> : part}</span>
      ))}
    </time>
  );
}

export function FullDate({ iso, now }) {
  return <time dateTime={iso}>{now ? fullDate(iso, undefined) : fullDate(iso)}</time>;
}

export function Ago({ iso, now }) {
  if (!now) return <time dateTime={iso} />;
  const text = ago(iso, now);
  return (
    <time dateTime={iso} title={fullDate(iso, undefined)}>
      <T en={text.en} zh={text.zh} />
    </time>
  );
}

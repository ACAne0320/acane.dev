import { Bi, NoteBody, notePictures, Shots } from "../components/Entry.jsx";
import { Feed } from "../components/Feed.jsx";
import { FullDate, useNow } from "../components/When.jsx";
import { T } from "../i18n.jsx";
import { setLocale, useLocale } from "../prefs.js";

export function NotesIndex({ data }) {
  return (
    <>
      <h1 className="pg">
        <T en="Notes" zh="随笔" />
      </h1>
      <p className="pg-sub">
        <T en="Small things, written down as they happen." zh="零碎的想法和收获，想到就写。" />
      </p>
      <Feed basePath="/notes/" before={data.before} key={data.before ?? ""} page={data.notes} source="/api/v1/notes" />
    </>
  );
}

// Switches the whole site's language; only shown when there is a translation.
function LangSwitch() {
  const locale = useLocale();
  return (
    <div aria-label="语言 / Language" className="lang" role="group">
      <button aria-current={locale === "zh-CN"} onClick={() => setLocale("zh-CN")} type="button">
        中文
      </button>
      <button aria-current={locale === "en-US"} onClick={() => setLocale("en-US")} type="button">
        EN
      </button>
    </div>
  );
}

export function Note({ data }) {
  const now = useNow();
  const { note, older, newer } = data;
  return (
    <>
      <a className="back" href="/">
        ← <T en="Home" zh="首页" />
      </a>
      <article className="note-one">
        <FullDate iso={note.created_at} now={now} />
        <NoteBody note={note} />
        <Shots items={notePictures(note)} />
        {note.body_en && <LangSwitch />}
      </article>
      <nav className="end">
        <div>
          {older && (
            <a href={`/notes/${older.id}/`}>
              <small>
                ← <T en="Older" zh="更早" />
              </small>
              <Bi en={older.excerpt_en} zh={older.excerpt_zh} />
            </a>
          )}
        </div>
        <div className="r">
          {newer && (
            <a href={`/notes/${newer.id}/`}>
              <small>
                <T en="Newer" zh="更新" /> →
              </small>
              <Bi en={newer.excerpt_en} zh={newer.excerpt_zh} />
            </a>
          )}
        </div>
      </nav>
    </>
  );
}

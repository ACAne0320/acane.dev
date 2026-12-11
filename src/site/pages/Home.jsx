import { profile } from "../../lib/content.js";
import { Bi } from "../components/Entry.jsx";
import { Feed } from "../components/Feed.jsx";
import { Icon } from "../components/Icon.jsx";
import { PlayButton, Progress } from "../components/Player.jsx";
import { Ago, useNow } from "../components/When.jsx";
import { L, T } from "../i18n.jsx";
import { titleIfClipped } from "../clipped.js";
import { episodeTag, watchLabel, watchTitle } from "../format.js";
import { useLocale } from "../prefs.js";

const EXTERNAL = { rel: "noopener noreferrer", target: "_blank" };

const CONTACT_TITLES = {
  email: ["邮箱", "Email"],
  github: ["GitHub", "GitHub"],
  x: ["X", "X"],
  bilibili: ["哔哩哔哩", "Bilibili"],
  steam: ["Steam", "Steam"],
};

export function ContactIcons() {
  const en = useLocale() === "en-US";
  return (
    <nav aria-label={en ? "Contact" : "联系方式"} className="contact">
      {profile.contact.map((item) => {
        const name = CONTACT_TITLES[item.label]?.[en ? 1 : 0] ?? item.label;
        const title = item.label === "email" ? `${name} · ${item.value}` : name;
        return (
          <a
            aria-label={title}
            href={item.href}
            key={item.label}
            title={title}
            {...(item.label === "email" ? {} : EXTERNAL)}
          >
            <Icon name={item.label === "email" ? "mail" : item.label} />
          </a>
        );
      })}
    </nav>
  );
}

function hours(minutes) {
  return (minutes / 60).toFixed(1).replace(/\.0$/, "");
}

// The Now block's icon column: one kind of disc per row, the icon saying
// what the row is. A disc turns gold while its thing is happening (the
// play button follows the same rule: gold while a song plays).
function Disc({ icon, lit = false }) {
  return (
    <span aria-hidden="true" className="disc" data-on={lit ? "" : undefined}>
      <Icon name={icon} />
    </span>
  );
}

function NowBlock({ now }) {
  const { listening, watching, playing } = now;
  const current = playing.now_playing;
  // The two-week hours shown beside the game must be that game's own.
  const recent = current ? playing.recent.find((game) => game.appid === current.appid) : playing.recent[0];
  if (!listening && !watching && !current && !recent) return null;
  const finished = watching?.status === "finished";
  const episode = watching && episodeTag(watching.episode);
  return (
    <section aria-label="Now" className="now">
      {listening && (
        <div className="row" data-kubai-trigger="">
          <span className="vh">
            <T en="Listening" zh="在听" />
          </span>
          <PlayButton listen={listening} />
          <a className="v" onPointerEnter={titleIfClipped} href={listening.url} {...EXTERNAL}>
            <b>{listening.track || listening.title || "YouTube"}</b>
            {(listening.artist || listening.channel) && (
              <span className="dim"> {listening.artist || listening.channel}</span>
            )}
          </a>
          <Progress listen={listening} />
        </div>
      )}
      {watching && (
        <div className="row" data-kubai-trigger="">
          <span className="vh">
            <T {...watchLabel(watching.status)} />
          </span>
          <Disc icon="clapperboard" />
          <a className="v" onPointerEnter={titleIfClipped} href={watching.url} {...EXTERNAL}>
            <b>
              <Bi {...watchTitle(watching)} />
            </b>
            {watching.comment_zh && (
              <span className="dim">
                {" "}
                <Bi en={watching.comment_en} zh={watching.comment_zh} />
              </span>
            )}
          </a>
          {finished ? (
            <span className="t">
              <T {...watchLabel(watching.status)} />
            </span>
          ) : (
            episode && (
              <span className="t">
                <T {...episode} />
              </span>
            )
          )}
        </div>
      )}
      {(current || recent) && (
        <div className="row" data-kubai-trigger="">
          <span className="vh">
            <T en="Playing" zh="在玩" />
          </span>
          <Disc icon="gamepad" lit={Boolean(current)} />
          <a className="v" onPointerEnter={titleIfClipped} href={(current ?? recent).url} {...EXTERNAL}>
            <b>{(current ?? recent).name}</b>
            {current && (
              <span className="vh">
                <T en="playing now" zh="正在玩" />
              </span>
            )}
          </a>
          {recent && recent.playtime_2weeks_minutes > 0 && (
            <span className="t">
              <T
                en={`${hours(recent.playtime_2weeks_minutes)} h / 2 wk`}
                zh={`两周 ${hours(recent.playtime_2weeks_minutes)} h`}
              />
            </span>
          )}
        </div>
      )}
    </section>
  );
}

export function Home({ data }) {
  const en = useLocale() === "en-US";
  const clock = useNow();
  const { timeline, now, before } = data;
  const status = now.status;
  return (
    <>
      <section className="me">
        <a aria-label={en ? "About me" : "关于我"} href="/about/">
          <img alt="" className="avatar" height="84" src="/shino/avatar.webp" width="84" />
        </a>
        <h1 className="name">
          <a href="/about/">
            <L value={profile.name} />
          </a>
        </h1>
        <p className="bio">
          <L value={profile.headline} />
        </p>
        {status && (
          <p className="status">
            <span>{status.emoji}</span>
            <Bi en={status.text_en} zh={status.text_zh} />
            <Ago iso={status.set_at} now={clock} />
          </p>
        )}
        <ContactIcons />
      </section>
      {!before && <NowBlock now={now} />}
      <Feed basePath="/" before={before} key={before ?? ""} page={timeline} source="/api/v1/timeline" />
    </>
  );
}

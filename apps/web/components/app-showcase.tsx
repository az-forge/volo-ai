"use client";

import { useRef, useState, type KeyboardEvent } from "react";

type View = { id: string; tab: string; title: string; body: string };

type Mock = {
  script: string;
  provider: string;
  language: string;
  languageValue: string;
  speed: string;
  voice: string;
  voiceValue: string;
  generate: string;
  characters: string;
  export: string;
  videoLink: string;
  transcribeAction: string;
  srt: readonly (readonly string[])[];
  profiles: readonly (readonly string[])[];
  history: readonly (readonly string[])[];
};

const bars = [18, 34, 52, 40, 66, 82, 58, 74, 46, 90, 62, 38, 70, 54, 86, 48, 30, 64, 44, 76, 56, 36, 60, 28, 50, 72, 42, 24];

/** Tabs that switch an illustrated app window between its main views. */
export function AppShowcase({
  views,
  mock,
  sidebar,
  tabsLabel,
}: {
  views: readonly View[];
  mock: Mock;
  sidebar: { workspace: string; system: string; settings: string; logs: string };
  tabsLabel: string;
}) {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const view = views[active];

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const last = views.length - 1;
    const moves: Record<string, number> = {
      ArrowRight: active === last ? 0 : active + 1,
      ArrowDown: active === last ? 0 : active + 1,
      ArrowLeft: active === 0 ? last : active - 1,
      ArrowUp: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className="showcase">
      <div className="showcase-tabs" role="tablist" aria-label={tabsLabel} aria-orientation="vertical">
        {views.map((item, index) => (
          <button
            key={item.id}
            ref={(node) => {
              tabs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`showcase-tab-${item.id}`}
            aria-selected={index === active}
            aria-controls="showcase-panel"
            tabIndex={index === active ? 0 : -1}
            onClick={() => setActive(index)}
            onKeyDown={onKeyDown}
            className="showcase-tab"
          >
            <span className="showcase-tab-index">0{index + 1}</span>
            <span className="showcase-tab-copy">
              <span className="showcase-tab-name">{item.tab}</span>
              <span className="showcase-tab-title">{item.title}</span>
              <span className="showcase-tab-body">{item.body}</span>
            </span>
          </button>
        ))}
      </div>

      <div
        className="app-window"
        id="showcase-panel"
        role="tabpanel"
        aria-labelledby={`showcase-tab-${view.id}`}
        tabIndex={0}
      >
        <div className="app-titlebar" aria-hidden="true">
          <span /><span /><span />
          <b>Volo AI</b>
        </div>
        <div className="app-body">
          <div className="app-sidebar" aria-hidden="true">
            <p className="app-brand">volo<span>ai</span></p>
            <p className="app-group">{sidebar.workspace}</p>
            {views.map((item, index) => (
              <span key={item.id} className="app-nav" data-active={index === active || undefined}>{item.tab}</span>
            ))}
            <p className="app-group">{sidebar.system}</p>
            <span className="app-nav">{sidebar.settings}</span>
            <span className="app-nav">{sidebar.logs}</span>
          </div>
          {views.map((item, index) => (
            <div className="app-main" key={item.id} data-view={item.id} hidden={index !== active}>
              <p className="app-eyebrow">{`${item.tab.toUpperCase()} / 0${index + 1}`}</p>
              {item.id === "synthesize" && (
                <>
                  <div className="app-textarea">
                    <p>{mock.script}</p>
                    <span>{mock.characters}</span>
                  </div>
                  <div className="app-controls">
                    <div><small>{mock.provider}</small><span className="app-chip" data-on>VieNeu-TTS</span><span className="app-chip">OmniVoice</span></div>
                    <div><small>{mock.language}</small><span className="app-select">{mock.languageValue}</span></div>
                    <div><small>{mock.speed}</small><span className="app-select">1.0×</span></div>
                    <div><small>{mock.voice}</small><span className="app-select">{mock.voiceValue}</span></div>
                  </div>
                  <div className="app-player">
                    <span className="app-play" />
                    <span className="app-wave">
                      {bars.map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}
                    </span>
                    <span className="app-chip">WAV</span>
                    <span className="app-chip">MP3</span>
                  </div>
                  <span className="app-button">{mock.generate}</span>
                </>
              )}
              {item.id === "transcribe" && (
                <>
                  <small className="app-label">{mock.videoLink}</small>
                  <div className="app-input">https://www.youtube.com/watch?v=…</div>
                  <span className="app-button">{mock.transcribeAction}</span>
                  <pre className="app-srt">
                    {mock.srt.map(([time, line], index) => `${index + 1}\n${time}\n${line}\n`).join("\n")}
                  </pre>
                </>
              )}
              {item.id === "profiles" && (
                <div className="app-cards">
                  {mock.profiles.map(([name, kind]) => (
                    <div className="app-card" key={name}>
                      <span className="app-avatar" />
                      <p>{name}</p>
                      <span className="app-chip" data-on={kind === "Clone" || undefined}>{kind}</span>
                    </div>
                  ))}
                </div>
              )}
              {item.id === "history" && (
                <div className="app-rows">
                  {mock.history.map(([name, format, length]) => (
                    <div className="app-row" key={name}>
                      <span className="app-play" />
                      <p>{name}</p>
                      <span className="app-chip">{format}</span>
                      <time>{length}</time>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <p className="showcase-caption" aria-hidden="true">
        <b>{view.title}</b>
        {view.body}
      </p>
    </div>
  );
}

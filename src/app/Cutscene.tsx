import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  createPrologueSoundscape,
  type SoundscapeFiles,
} from '../game/prologue-soundscape';
import './prologue.css';

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

type Film = {
  video: string;
  poster: string;
  cues: readonly { start: number; end: number; text: string }[];
  story?: readonly string[];
};

function CutsceneMenu({
  label,
  scene,
  onDismiss,
  children,
}: {
  label: string;
  scene: RefObject<HTMLElement | null>;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const target = scene.current;
    if (!dialog) return;
    dialog.showModal();
    const first =
      dialog.querySelector<HTMLButtonElement>(
        '.cutscene-primary:not(:disabled)',
      ) ?? dialog.querySelector<HTMLButtonElement>('button:not(:disabled)');
    const heading = dialog.querySelector<HTMLHeadingElement>('h1');
    if (heading && (dialog.querySelector('.cutscene-story') || !first)) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      dialog.scrollTop = 0;
    } else first?.focus();
    return () => {
      dialog.close();
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
  }, [scene]);
  return (
    <dialog
      ref={ref}
      className="cutscene-menu"
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
    >
      <div className="cutscene-menu-inner">{children}</div>
    </dialog>
  );
}

export function Cutscene({
  film,
  labels,
  suspended,
  onFinish,
  onBack,
  narration = false,
  soundscape,
  musicControl,
  className,
  windowButton,
  autoplay = true,
  inline,
}: {
  film: Film;
  labels: {
    scene: string;
    video: string;
    pause: string;
    eyebrow: string;
    title: string;
    skip: string;
  };
  suspended: boolean;
  onFinish: () => void;
  onBack?: () => void;
  narration?: boolean;
  soundscape?: SoundscapeFiles;
  musicControl?: { enabled: boolean; onChange: (value: boolean) => void };
  className?: string;
  windowButton?: ReactNode;
  autoplay?: boolean;
  inline?: {
    duration: number;
    autoplay: boolean;
    onUnavailable: () => void;
  };
}) {
  const video = useRef<HTMLVideoElement>(null);
  const background = useRef<ReturnType<typeof createPrologueSoundscape>>(null);
  const scene = useRef<HTMLElement>(null);
  const playButton = useRef<HTMLButtonElement>(null);
  const allowedToPlay = useRef(false);
  const finished = useRef(false);
  const [allowAutoplayAtMount] = useState(
    () => !suspended && (inline?.autoplay ?? autoplay),
  );
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(false);
  const [music, setMusic] = useState(true);
  const [effects, setEffects] = useState(true);
  const [audioUnavailable, setAudioUnavailable] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [time, setTime] = useState(0);
  const [frameCue, setFrameCue] = useState(film.cues[0]?.text);
  const [failed, setFailed] = useState(false);
  const [reading, setReading] = useState(false);
  const transcriptId = useId();
  const menu = !playing || suspended || reading || failed;
  const musicEnabled = musicControl?.enabled ?? music;
  const changeMusic = musicControl?.onChange ?? setMusic;
  const cue = film.cues.find((item) => time >= item.start && time < item.end);
  const story = film.story ?? film.cues.map(({ text }) => text);
  const inlinePlayer = inline !== undefined;
  const usesFrameCues =
    inlinePlayer && 'requestVideoFrameCallback' in HTMLVideoElement.prototype;

  useEffect(() => {
    if (inlinePlayer) scene.current?.focus({ preventScroll: true });
    const element = video.current;
    if (!element || !usesFrameCues) return;
    let request: number;
    let previous = film.cues[0]?.text;
    const update: VideoFrameRequestCallback = (_, { mediaTime }) => {
      const current = film.cues.find(
        ({ start, end }) => mediaTime >= start && mediaTime < end,
      )?.text;
      if (current !== previous) {
        previous = current;
        setFrameCue(current);
      }
      request = element.requestVideoFrameCallback(update);
    };
    request = element.requestVideoFrameCallback(update);
    return () => element.cancelVideoFrameCallback(request);
  }, [film.cues, inlinePlayer, usesFrameCues]);

  useEffect(() => {
    const element = video.current;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    if (element) {
      if (soundscape)
        background.current = createPrologueSoundscape(
          element,
          {
            music: asset(soundscape.music),
            effects: soundscape.effects ? asset(soundscape.effects) : undefined,
          },
          () => setAudioUnavailable(true),
        );
      element.src = asset(film.video);
    }
    allowedToPlay.current = allowAutoplayAtMount && !preference.matches;
    if (allowedToPlay.current) void element?.play().catch(() => {});
    const reduce = () => {
      if (preference.matches) {
        allowedToPlay.current = false;
        background.current?.pause();
        element?.pause();
      }
    };
    preference.addEventListener('change', reduce);
    return () => {
      preference.removeEventListener('change', reduce);
      background.current?.dispose();
      background.current = null;
      if (element) {
        element.pause();
        element.removeAttribute('src');
        element.load();
      }
    };
  }, [allowAutoplayAtMount, film.video, soundscape]);

  useEffect(() => {
    background.current?.setSuspended(suspended);
    if (suspended) {
      allowedToPlay.current = false;
      video.current?.pause();
    }
  }, [suspended]);

  useEffect(() => {
    background.current?.setEnabled('music', musicEnabled);
  }, [musicEnabled]);
  useEffect(() => {
    background.current?.setEnabled('effects', effects);
  }, [effects]);

  function leave(callback: () => void) {
    if (suspended || finished.current) return;
    finished.current = true;
    allowedToPlay.current = false;
    background.current?.pause();
    video.current?.pause();
    callback();
  }
  function finish() {
    leave(onFinish);
  }
  function pause() {
    allowedToPlay.current = false;
    background.current?.pause();
    video.current?.pause();
    setPlaying(false);
  }
  function resume() {
    if (suspended || failed) return;
    if (video.current?.ended) {
      finish();
      return;
    }
    allowedToPlay.current = true;
    background.current?.unlock();
    void video.current?.play().catch(() => {});
  }

  return (
    <section
      ref={scene}
      className={className ? `prologue-film ${className}` : 'prologue-film'}
      aria-label={labels.scene}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (
          menu ||
          event.repeat ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey
        )
          return;
        if (
          event.key === 'Escape' ||
          (event.code === 'Space' && event.target === event.currentTarget)
        ) {
          event.preventDefault();
          event.stopPropagation();
          pause();
          playButton.current?.focus({ preventScroll: true });
        }
      }}
    >
      <video
        ref={video}
        src={asset(film.video)}
        poster={asset(film.poster)}
        preload="metadata"
        playsInline
        muted={!narration || muted}
        aria-label={labels.video}
        aria-describedby={transcriptId}
        onPlay={(event) => {
          if (suspended || !allowedToPlay.current) {
            event.currentTarget.pause();
            return;
          }
          setStarted(true);
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onEnded={finish}
        onError={() => {
          allowedToPlay.current = false;
          background.current?.pause();
          if (inline && !finished.current) {
            finished.current = true;
            inline.onUnavailable();
            return;
          }
          setFailed(true);
          setPlaying(false);
        }}
      />
      {!inline && !menu && (
        <button className="cutscene-pause" aria-label="Пауза" onClick={pause}>
          <span aria-hidden="true">Ⅱ</span>
          <kbd aria-hidden="true">Esc</kbd>
        </button>
      )}
      {!inline && captions && !menu && (
        <p className="film-caption" aria-hidden="true">
          {cue?.text ?? ''}
        </p>
      )}
      <div className="sr-only" id={transcriptId}>
        {story.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>
      {inline && (
        <>
          <header className="garden-film-header">
            <h1>{labels.title}</h1>
            <div className="garden-film-actions">
              <button
                ref={playButton}
                type="button"
                disabled={suspended}
                onClick={playing ? pause : resume}
              >
                {playing ? 'Пауза' : 'Воспроизвести'}
              </button>
              <button
                type="button"
                aria-label={labels.skip}
                disabled={suspended}
                onClick={finish}
              >
                Пропустить
              </button>
              {narration && (
                <button
                  type="button"
                  className="garden-film-voice"
                  aria-label="Голос рассказчика"
                  aria-pressed={!muted}
                  disabled={suspended}
                  onClick={() => setMuted((value) => !value)}
                >
                  <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span>
                </button>
              )}
            </div>
          </header>
          <div className="garden-film-footer" aria-hidden="true">
            <p>{usesFrameCues ? frameCue : cue?.text}</p>
            <progress value={Math.min(time / inline.duration, 1)} max={1} />
          </div>
        </>
      )}
      {!inline && menu && (
        <CutsceneMenu
          key={reading || failed ? 'story' : 'pause'}
          label={labels.pause}
          scene={scene}
          onDismiss={() => {
            if (reading) setReading(false);
            else resume();
          }}
        >
          <span className="cutscene-eyebrow">
            {started ? `${labels.eyebrow} · Пауза` : labels.eyebrow}
          </span>
          <div className="cutscene-title">
            <h1>{labels.title}</h1>
            {windowButton}
          </div>
          {failed && (
            <p className="cutscene-note" role="alert">
              Не удалось загрузить ролик. Историю можно прочитать здесь и
              продолжить игру.
            </p>
          )}
          {suspended && (
            <p className="cutscene-note" role="status">
              Игра приостановлена.
            </p>
          )}
          {reading || failed ? (
            <>
              <div className="cutscene-story">
                {story.map((text) => (
                  <p key={text}>{text}</p>
                ))}
              </div>
              {!failed && (
                <button
                  className="cutscene-primary"
                  onClick={() => setReading(false)}
                >
                  Назад
                </button>
              )}
              <button
                className={failed ? 'cutscene-primary' : 'cutscene-link'}
                disabled={suspended}
                onClick={finish}
              >
                Продолжить игру
              </button>
            </>
          ) : (
            <>
              <button
                className="cutscene-primary"
                disabled={suspended}
                onClick={resume}
              >
                {started ? 'Продолжить' : 'Смотреть историю'}
              </button>
              <div className="cutscene-settings">
                {soundscape && (
                  <label>
                    Музыка
                    <input
                      type="checkbox"
                      checked={musicEnabled}
                      onChange={(event) => changeMusic(event.target.checked)}
                    />
                  </label>
                )}
                {soundscape?.effects && (
                  <label>
                    Звуки окружения
                    <input
                      type="checkbox"
                      checked={effects}
                      onChange={(event) => setEffects(event.target.checked)}
                    />
                  </label>
                )}
                {narration && (
                  <label>
                    Голос рассказчика
                    <input
                      type="checkbox"
                      checked={!muted}
                      onChange={(event) => setMuted(!event.target.checked)}
                    />
                  </label>
                )}
                <label>
                  Субтитры
                  <input
                    type="checkbox"
                    checked={captions}
                    onChange={(event) => setCaptions(event.target.checked)}
                  />
                </label>
              </div>
              {audioUnavailable && (
                <p className="cutscene-note" role="status">
                  Часть фоновых звуков недоступна. Историю можно смотреть
                  дальше.
                </p>
              )}
              <button
                className="cutscene-link"
                onClick={() => setReading(true)}
              >
                Текст истории
              </button>
              <button
                className="cutscene-link"
                disabled={suspended}
                onClick={finish}
              >
                {labels.skip}
              </button>
            </>
          )}
          {onBack && (
            <button
              className="cutscene-link"
              disabled={suspended}
              onClick={() => leave(onBack)}
            >
              К карте фонарей
            </button>
          )}
        </CutsceneMenu>
      )}
    </section>
  );
}

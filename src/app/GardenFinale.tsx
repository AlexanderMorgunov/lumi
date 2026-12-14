import { useEffect, useRef } from 'react';
import { Cutscene } from './Cutscene';
import './garden-finale.css';

const film = {
  video: 'video/garden-finale-voiced-v1.mp4',
  poster: 'art/garden/finale-gate-v3.webp',
  cues: [
    { start: 0, end: 3.6, text: 'Люми и Тик выходят из Садов с запиской Ивы.' },
    { start: 3.6, end: 7.4, text: 'Огни ведут их вдоль ручья.' },
    { start: 7.4, end: 12.4, text: 'За поворотом видна мельница.' },
  ],
};
const labels = {
  scene: 'Дорога к мельнице',
  video: 'Путь от восточной калитки до вида мельницы',
  pause: 'Пауза ролика «Дорога к мельнице»',
  eyebrow: 'Глава III',
  title: 'Дорога к мельнице',
  skip: 'Пропустить ролик',
};
const soundscape = {
  music: 'audio/garden-finale/quiet-woodland-discovery-v1.mp3',
};

export function GardenRoad({
  autoplay,
  suspended,
  musicEnabled,
  onMusicChange,
  onFinish,
  onUnavailable,
}: {
  autoplay: boolean;
  suspended: boolean;
  musicEnabled: boolean;
  onMusicChange: (enabled: boolean) => void;
  onFinish: () => void;
  onUnavailable: () => void;
}) {
  return (
    <Cutscene
      className="garden-film"
      film={film}
      labels={labels}
      suspended={suspended}
      onFinish={onFinish}
      narration
      soundscape={soundscape}
      musicControl={{ enabled: musicEnabled, onChange: onMusicChange }}
      inline={{ duration: 12.4, autoplay, onUnavailable }}
    />
  );
}

export function GardenCompletion({
  blocked,
  filmUnavailable,
  onMap,
  onReplay,
}: {
  blocked: boolean;
  filmUnavailable: boolean;
  onMap: () => void;
  onReplay: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <section
      className="garden-completion"
      aria-labelledby="garden-finale-title"
    >
      <div className="garden-completion-layout">
        <div className="garden-completion-panel">
          <p className="garden-completion-status">Сады указателей пройдены</p>
          <h1 id="garden-finale-title" ref={heading} tabIndex={-1}>
            Продол&shy;жение в работе
          </h1>
          <p className="garden-completion-next">
            Следующая остановка — Мельница над ручьём.
          </p>
          {filmUnavailable && (
            <p className="garden-completion-note" role="status">
              Ролик сейчас недоступен.
            </p>
          )}
          <div className="garden-completion-actions">
            <button
              type="button"
              className="primary"
              disabled={blocked}
              onClick={onMap}
            >
              К карте фонарей
            </button>
            {!filmUnavailable && (
              <button type="button" disabled={blocked} onClick={onReplay}>
                Смотреть ролик ещё раз
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

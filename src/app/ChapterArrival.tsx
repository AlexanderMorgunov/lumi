import type { ReactNode } from 'react';
import { Cutscene } from './Cutscene';
import gardenFilm from './garden-arrival-film.json';
import stationFilm from './station-arrival-film.json';
import './station.css';

const arrivals = {
  'chapter-02-01': {
    className: 'station-arrival-film',
    film: stationFilm,
    labels: {
      scene: 'Дорога к станции',
      video: 'Люми и Тик по дороге к станции',
      pause: 'Пауза ролика «Дорога к станции»',
      eyebrow: 'Глава II',
      title: 'Станция встреч',
      skip: 'Пропустить ролик',
    },
    soundscape: { music: 'audio/station-arrival/quiet-welcome-v1.mp3' },
    narration: true,
  },
  'chapter-03-01': {
    className: 'garden-arrival-film',
    film: gardenFilm,
    labels: {
      scene: 'Дорога в Сады указателей',
      video: 'Путь от Станции встреч до стеклянного навеса',
      pause: 'Пауза ролика «Дорога в Сады указателей»',
      eyebrow: 'Глава III',
      title: 'Сады указателей',
      skip: 'Пропустить ролик',
    },
    soundscape: { music: gardenFilm.music },
    narration: true,
  },
};

export function ChapterArrival({
  destination,
  onEnter,
  onBack,
  musicEnabled,
  onMusicChange,
  autoplay,
  suspended,
  windowButton,
}: {
  destination: keyof typeof arrivals;
  onEnter: () => void;
  onBack: () => void;
  musicEnabled: boolean;
  onMusicChange: (enabled: boolean) => void;
  autoplay: boolean;
  suspended: boolean;
  windowButton?: ReactNode;
}) {
  return (
    <Cutscene
      {...arrivals[destination]}
      suspended={suspended}
      autoplay={autoplay}
      onFinish={onEnter}
      onBack={onBack}
      musicControl={{ enabled: musicEnabled, onChange: onMusicChange }}
      windowButton={windowButton}
    />
  );
}

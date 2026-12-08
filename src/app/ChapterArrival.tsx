import type { ReactNode } from 'react';
import { Cutscene } from './Cutscene';
import film from './station-arrival-film.json';
import './station.css';

const labels = {
  scene: 'Дорога к станции',
  video: 'Люми и Тик по дороге к станции',
  pause: 'Пауза ролика «Дорога к станции»',
  eyebrow: 'Глава II',
  title: 'Станция встреч',
  skip: 'Пропустить ролик',
};
const soundscape = { music: 'audio/station-arrival/quiet-welcome-v1.mp3' };

export function ChapterArrival({
  onEnter,
  onBack,
  musicEnabled,
  onMusicChange,
  suspended,
  windowButton,
}: {
  onEnter: () => void;
  onBack: () => void;
  musicEnabled: boolean;
  onMusicChange: (enabled: boolean) => void;
  suspended: boolean;
  windowButton?: ReactNode;
}) {
  return (
    <Cutscene
      className="station-arrival-film"
      film={film}
      labels={labels}
      suspended={suspended}
      onFinish={onEnter}
      onBack={onBack}
      narration
      soundscape={soundscape}
      musicControl={{ enabled: musicEnabled, onChange: onMusicChange }}
      windowButton={windowButton}
    />
  );
}

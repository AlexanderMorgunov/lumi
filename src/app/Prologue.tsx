import type { ReactNode } from 'react';
import { Cutscene } from './Cutscene';
import film from './prologue-film.json';
import soundscape from '../game/prologue-soundscape.json';

export const art = `${import.meta.env.BASE_URL}art/`;

export function LumiPortrait({ className = '' }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="Люми — живой фонарь в кепке, с руками и ногами"
      className={'lumi-portrait ' + className}
    />
  );
}

const labels = {
  scene: 'Вступление',
  video: 'Пролог: Люми и дорога огней',
  pause: 'Пауза пролога',
  eyebrow: 'Пролог',
  title: 'Дорога огней',
  skip: 'Пропустить пролог',
};

export function Prologue({
  suspended,
  onFinish,
  windowButton,
}: {
  suspended: boolean;
  onFinish: () => void;
  windowButton?: ReactNode;
}) {
  return (
    <Cutscene
      film={film}
      labels={labels}
      suspended={suspended}
      onFinish={onFinish}
      windowButton={windowButton}
      narration
      soundscape={soundscape}
    />
  );
}

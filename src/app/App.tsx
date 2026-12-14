import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { GameSession } from '../game/session';
import {
  attachDayEnglish,
  type GameExitControl,
  type GameWindowControl,
} from '../platform/dayenglish';
import { GameWindowButton } from './GameWindowButton';
import { GameViewport } from './GameViewport';
import { GameDialog } from './GameDialog';
import { Journal } from './Journal';
import { LumiRecovery } from './LumiRecovery';
import { JourneyMap } from './JourneyMap';
import { WordPanel } from './WordPanel';
import { PanelHeader } from './PanelHeader';
import { PauseMenu } from './PauseMenu';
import { ChapterArrival } from './ChapterArrival';
import { GardenCompletion, GardenRoad } from './GardenFinale';
import { createVocabularyAccess } from '../platform/vocabulary';
import { createCheckpointAccess } from '../platform/checkpoints';
import type { ResumePoint } from '../game/checkpoint';
import { createGameAudio } from '../game/audio';
import { createGameEffects } from '../game/game-effects';
import { createGameMusic } from '../game/game-music';
import { puzzleEffect } from '../game/puzzle-sfx';
import { catVoiceClip } from '../game/cat-voice';
import { CatDialogue, type Conversation } from './CatDialogue';
import { dialogueSpeaker, dialogueStory } from '../domain/dialogue';
import { LumiPortrait, Prologue } from './Prologue';
import { platformSettings } from './platform-settings';
import {
  episodes,
  nextJourneyEpisode,
  type EpisodeId,
} from '../domain/episodes';
import { exchangeStatus, exchangeText } from '../domain/station-exchange';
import { liveRouteStatus, signalPathOpen } from '../domain/garden-live';
import {
  feedbackText,
  grabTargets,
  readPhrase,
  recoveryHint,
  recoveryThreshold,
  type Direction,
  type PuzzleAction,
} from '../domain/puzzle';

const defaultSettings = platformSettings();
const recoveryClip = {
  id: 'lumi-tired',
  file: 'audio/recovery/lumi-tired.mp3',
  duration: 1.84,
};
const mobileDialogueQuery =
  '(pointer: coarse) and (hover: none) and (max-width: 599px), ' +
  '(pointer: coarse) and (hover: none) and (orientation: landscape) and (max-width: 1024px) and (max-height: 530px)';
const usesMobileDialogue = () => matchMedia(mobileDialogueQuery).matches;
function watchMobileDialogue(onChange: () => void) {
  const media = matchMedia(mobileDialogueQuery);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

const controls: { direction: Direction; label: string; icon: string }[] = [
  { direction: 'up', label: 'Вверх', icon: '↑' },
  { direction: 'left', label: 'Влево', icon: '←' },
  { direction: 'down', label: 'Вниз', icon: '↓' },
  { direction: 'right', label: 'Вправо', icon: '→' },
];
type Panel =
  'journal' | 'menu' | 'journey' | 'words' | 'settings' | 'restart' | null;
type JourneyScreen =
  | ResumePoint['screen']
  | 'garden-arrival'
  | NonNullable<ResumePoint['gardenFinale']>;

export function App({
  session,
  settings = defaultSettings,
}: {
  session: GameSession;
  settings?: ReturnType<typeof platformSettings>;
}) {
  const field = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLElement>(null);
  const [windowControl, setWindowControl] = useState<GameWindowControl | null>(
    null,
  );
  const [windowPending, setWindowPending] = useState(false);
  const [exitControl, setExitControl] = useState<GameExitControl | null>(null);
  const [exitPending, setExitPending] = useState(false);
  const [nativeExpanded, setNativeExpanded] = useState(false);
  useEffect(() => {
    const changed = () => setNativeExpanded(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  const titleMapButton = useRef<HTMLButtonElement>(null);
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [vocabulary] = useState(() =>
    createVocabularyAccess(
      () =>
        session.getSnapshot().externallyPaused || session.getSnapshot().closed,
    ),
  );
  const [audio] = useState(createGameAudio);
  const [effects] = useState(createGameEffects);
  const [music] = useState(createGameMusic);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const audioState = useSyncExternalStore(audio.subscribe, audio.getSnapshot);
  useEffect(() => audio.mount(), [audio]);
  useEffect(() => effects.mount(), [effects]);
  useEffect(() => music.mount(), [music]);
  useEffect(
    () => effects.setEnabled(audioState.effects),
    [effects, audioState.effects],
  );
  useEffect(
    () => effects.setBlocked(state.externallyPaused || state.closed),
    [effects, state.externallyPaused, state.closed],
  );
  useEffect(
    () => effects.setWorldPaused(state.sceneSuspended),
    [effects, state.sceneSuspended],
  );
  useEffect(
    () =>
      effects.setSpeechActive(
        Boolean(audioState.catPlaying || audioState.playing),
      ),
    [effects, audioState.catPlaying, audioState.playing],
  );
  useEffect(() => {
    if (state.sceneSuspended || state.closed) audio.stop();
  }, [audio, state.sceneSuspended, state.closed, state.externallyPaused]);
  const [screen, setScreen] = useState<'title' | 'prologue' | JourneyScreen>(
    'title',
  );
  const arrivalEpisode =
    screen === 'station-road'
      ? 'chapter-02-01'
      : screen === 'garden-arrival'
        ? 'chapter-03-01'
        : null;
  const [entered, setEntered] = useState(false);
  const [walking, setWalking] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [journalSection, setJournalSection] = useState<'lesson' | 'controls'>(
    'lesson',
  );
  const [journalRule, setJournalRule] = useState(false);
  const journalScroll = useRef({ lesson: 0, controls: 0 });
  const [panelTrail, setPanelTrail] = useState<Exclude<Panel, null>[]>([]);
  function openPanel(next: Exclude<Panel, null>) {
    if (panel) setPanelTrail((trail) => [...trail, panel]);
    setPanel(next);
  }
  function backPanel() {
    audio.stop();
    setPanel(panelTrail.at(-1) ?? null);
    setPanelTrail((trail) => trail.slice(0, -1));
  }
  const panelBack = panelTrail.length ? backPanel : undefined;
  const backLabel =
    panelTrail.at(-1) === 'journal' ? 'Назад в журнал' : 'Назад в меню';
  const [listening, setListening] = useState(false);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [line, setLine] = useState(0);
  const [dialogueScenePreference, setDialogueScenePreference] = useState<
    boolean | null
  >(null);
  const mobileDialogue = useSyncExternalStore(
    watchMobileDialogue,
    usesMobileDialogue,
  );
  const dialogueSceneShown = dialogueScenePreference ?? mobileDialogue;
  const [resumeScreen, setResumeScreen] = useState<JourneyScreen>('workshop');
  const [gardenFilmUnavailable, setGardenFilmUnavailable] = useState(false);
  const [checkpointMessage, setCheckpointMessage] = useState('');
  const [checkpointLoading, setCheckpointLoading] = useState(
    Boolean(settings.options),
  );
  const [checkpoints] = useState(() =>
    createCheckpointAccess((progress) => {
      session.restoreCheckpoint(progress);
      setEntered(true);
      setWalking(progress.resume.walking);
      setConversation(progress.resume.conversation);
      setLine(progress.resume.line);
      setResumeScreen(
        progress.resume.gardenArrival
          ? 'garden-arrival'
          : (progress.resume.gardenFinale ?? progress.resume.screen),
      );
    }, setCheckpointMessage),
  );
  const [rotationHint, setRotationHint] = useState(true);
  const [hostControlMessage, setHostControlMessage] = useState('');
  const [status, setStatus] = useState(settings.status);
  const [hidden, setHidden] = useState(document.hidden);
  const [toast, setToast] = useState('');
  const [recovery, setRecovery] = useState<{
    levelId: string;
    hint: string | null;
  } | null>(null);
  const garden = state.room.definition.setting;
  useEffect(() => {
    music.setTrack(
      screen === 'prologue' ||
        screen === 'station-road' ||
        screen === 'garden-arrival' ||
        screen === 'garden-road' ||
        screen === 'garden-finale'
        ? null
        : screen === 'title' || panel === 'journey'
          ? 'menu'
          : garden
            ? 'garden'
            : state.room.definition.message
              ? 'station'
              : 'workshop',
    );
  }, [music, screen, panel, state.room.definition.message, garden]);
  useEffect(
    () => music.setBlocked(hidden || state.externallyPaused || state.closed),
    [music, hidden, state.externallyPaused, state.closed],
  );
  useEffect(
    () =>
      music.setSpeechActive(
        Boolean(audioState.catPlaying || audioState.playing),
      ),
    [music, audioState.catPlaying, audioState.playing],
  );
  function toggleMusic(value: boolean) {
    setMusicEnabled(value);
    music.setEnabled(value);
    if (value) music.unlock();
  }
  function unlockMusic(target: EventTarget) {
    if (target instanceof Element && target.closest('[data-music-toggle]'))
      return;
    music.unlock();
  }
  const room = state.room;
  const nextEpisode = nextJourneyEpisode(room.episode);
  const gardenFinaleAvailable =
    state.completedEpisodes.includes('chapter-03-16');
  const gardenFinaleAction =
    room.episode === 'chapter-03-16' && gardenFinaleAvailable;
  const catClip = catVoiceClip(room, conversation, line);
  const catClipId = catClip?.id;
  const catPlaybackId = `${catClip?.id ?? ''}:${room.explanations.length}`;
  const catSuspended =
    screen !== 'workshop' ||
    panel !== null ||
    hidden ||
    state.sceneSuspended ||
    state.closed;
  const autoCatLine = useRef<{ id: string; started: boolean } | null>(null);
  useEffect(() => {
    audio.resetSpeech();
  }, [
    audio,
    panel,
    screen,
    conversation,
    line,
    room.definition.id,
    room.explanations.length,
  ]);
  useEffect(() => {
    if (!catClip) {
      autoCatLine.current = null;
      return;
    }
    if (autoCatLine.current?.id !== catPlaybackId)
      autoCatLine.current = { id: catPlaybackId, started: false };
    if (catSuspended || autoCatLine.current.started) return;
    // Returning from a pause or English word never resurrects a stopped line.
    autoCatLine.current.started = true;
    if (audio.getSnapshot().catEnabled) audio.playCat(catClip);
  }, [audio, catClip, catSuspended, catPlaybackId]);
  const hasNextLine =
    conversation !== null &&
    line + 1 < dialogueStory(room, conversation).lines.length;
  useEffect(() => {
    if (
      screen === 'workshop' &&
      conversation &&
      (panel !== null || hidden || state.externallyPaused)
    )
      audio.setCatAutoAdvance(false);
  }, [audio, conversation, hidden, panel, screen, state.externallyPaused]);
  useEffect(() => {
    if (
      !hasNextLine ||
      catSuspended ||
      !catClipId ||
      !audioState.catEnabled ||
      !audioState.catAutoAdvance ||
      audioState.catFinished !== catClipId
    )
      return;
    const timer = setTimeout(() => {
      // Check the live audio and session in case an interruption just arrived.
      const current = audio.getSnapshot();
      if (
        document.hidden ||
        session.getSnapshot().sceneSuspended ||
        !current.catEnabled ||
        !current.catAutoAdvance ||
        current.catFinished !== catClipId
      )
        return;
      setLine(line + 1);
    }, 900);
    return () => clearTimeout(timer);
  }, [
    audio,
    audioState.catAutoAdvance,
    audioState.catEnabled,
    audioState.catFinished,
    catClipId,
    catSuspended,
    hasNextLine,
    line,
    session,
  ]);
  function changeDialogueLine(index: number) {
    audio.stop();
    setLine(index);
  }
  function pauseDialogueAuto() {
    audio.setCatAutoAdvance(false);
  }
  function toggleDialogueAuto() {
    if (!catClip || catSuspended || !audioState.catEnabled || !hasNextLine)
      return;
    if (audioState.catAutoAdvance) {
      pauseDialogueAuto();
      return;
    }
    if (audio.getSnapshot().catPlaying !== catClip.id) audio.playCat(catClip);
    audio.setCatAutoAdvance(true);
  }
  useEffect(() => () => session.setPaused('listening', false), [session]);
  function stopListening() {
    audio.stop();
    setListening(false);
    session.setPaused('listening', false);
  }
  function toggleListening() {
    if (state.externallyPaused || state.closed) return;
    audio.stop();
    setListening(!listening);
    session.setPaused('listening', !listening);
    field.current?.focus({ preventScroll: true });
  }
  function speakWord(word: string) {
    if (
      session.getSnapshot().externallyPaused ||
      session.getSnapshot().closed ||
      panel ||
      screen !== 'workshop'
    )
      return;
    if (conversation) pauseDialogueAuto();
    audio.speak(word);
  }
  const episode = {
    ...episodes[room.episode],
    ...(room.definition.presentation
      ? {
          title: room.definition.presentation.title,
          quest: room.definition.presentation.quest,
        }
      : {}),
  };
  const words = readPhrase(room);
  const blocked = state.paused || state.closed;
  const activeRecovery =
    recovery?.levelId === room.definition.id &&
    !room.completed &&
    !conversation &&
    !panel &&
    !listening &&
    !state.closed
      ? recovery
      : null;
  const grabDirections = grabTargets(room).map(({ direction }) => direction);
  const grabFeedback =
    room.feedback.startsWith('grab-') || room.feedback === 'carry';
  const canCarry =
    (room.feedback === 'grab-hold' || room.feedback === 'carry') &&
    grabDirections.length > 0;
  useEffect(() => {
    const onVisibility = () => {
      setHidden(document.hidden);
      session.setPaused('hidden', document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [session]);
  useEffect(() => {
    session.setPaused('presentation', screen !== 'workshop');
    return () => session.setPaused('presentation', false);
  }, [screen, session]);
  useEffect(() => {
    if (settings.invalid) {
      session.setPaused('platform', true);
      return;
    }
    if (!settings.options) return;
    return attachDayEnglish(
      session,
      settings.options,
      (status) => {
        setStatus(status);
        setCheckpointLoading(false);
      },
      undefined,
      vocabulary,
      setWindowControl,
      setExitControl,
      checkpoints,
    );
  }, [session, settings, vocabulary, checkpoints]);
  useEffect(() => {
    if (!entered || state.closed || screen === 'title' || screen === 'prologue')
      return;
    const progress = session.checkpoint();
    if (progress) {
      const gardenFinale =
        screen === 'garden-road' || screen === 'garden-finale'
          ? screen
          : undefined;
      checkpoints.record(progress, {
        screen: screen === 'station-road' ? screen : 'workshop',
        gardenArrival: screen === 'garden-arrival' ? true : undefined,
        gardenFinale,
        walking,
        conversation,
        line,
      });
    }
  }, [
    checkpoints,
    session,
    state.room,
    state.closed,
    entered,
    screen,
    walking,
    conversation,
    line,
  ]);
  useEffect(() => {
    session.setView({ beacon: walking });
  }, [walking, session]);
  useEffect(() => {
    if (screen === 'workshop' && !panel && !conversation)
      field.current?.focus({ preventScroll: true });
    else if (
      screen === 'title' &&
      !panel &&
      (window.self === window.top || navigator.userActivation.hasBeenActive)
    )
      titleMapButton.current?.focus({ preventScroll: true });
  }, [screen, panel, conversation]);
  useEffect(() => {
    session.setPaused('dialogue', conversation !== null);
    return () => session.setPaused('dialogue', false);
  }, [conversation, session]);
  function talk(kind: Conversation) {
    if (listening) stopListening();
    setLine(0);
    setConversation(kind);
  }
  async function fullscreen() {
    if (windowPending) return;
    setWindowPending(true);
    try {
      if (settings.options) {
        if (!windowControl) throw new Error('unavailable');
        await windowControl.setExpanded(!windowControl.expanded);
      } else if (document.fullscreenElement) await document.exitFullscreen();
      else await shell.current?.requestFullscreen();
      setHostControlMessage('');
    } catch {
      setHostControlMessage(
        'Не удалось изменить размер окна. Попробуйте ещё раз. Игра продолжает работать.',
      );
    } finally {
      setWindowPending(false);
    }
  }
  const windowButton = (windowControl ||
    (!settings.options && document.fullscreenEnabled)) && (
    <GameWindowButton
      expanded={windowControl?.expanded ?? nativeExpanded}
      pending={windowPending}
      onClick={() => void fullscreen()}
    />
  );
  async function returnToCatalog() {
    if (!exitControl || exitPending) return;
    setExitPending(true);
    setHostControlMessage('');
    try {
      await exitControl.requestExit();
    } catch {
      setHostControlMessage(
        'Не удалось вернуться к играм. Попробуйте ещё раз.',
      );
    } finally {
      setExitPending(false);
    }
  }
  const exitButton = exitControl && (
    <button
      type="button"
      className={screen === 'title' ? 'quiet title-exit' : undefined}
      disabled={exitPending || state.externallyPaused || state.closed}
      onClick={() => void returnToCatalog()}
    >
      {screen === 'title' ? 'Выйти' : 'К играм DayEnglish'}
    </button>
  );
  const sceneToggle = conversation && (
    <button
      type="button"
      className="cat-scene-toggle"
      aria-controls="game-scene"
      aria-expanded={dialogueSceneShown}
      disabled={state.externallyPaused || state.closed || panel !== null}
      onClick={() => setDialogueScenePreference(!dialogueSceneShown)}
    >
      {dialogueSceneShown ? 'Скрыть сцену' : 'Показать сцену'}
    </button>
  );

  function enterWorkshop() {
    if (checkpointLoading) return;
    setResumeScreen('workshop');
    setScreen('workshop');
    if (!entered) {
      setEntered(true);
      talk('meet');
    } else field.current?.focus({ preventScroll: true });
  }
  function closePanel() {
    audio.stop();
    setJournalRule(false);
    setPanel(null);
    setPanelTrail([]);
    field.current?.focus({ preventScroll: true });
  }
  function play(action: PuzzleAction) {
    if (
      conversation !== null ||
      session.getSnapshot().paused ||
      state.closed ||
      (walking && (action.type === 'apply' || action.type === 'grab')) ||
      (listening && action.type === 'grab')
    )
      return;
    const before = session.getSnapshot().room;
    if (action.type === 'undo' || action.type === 'reset') audio.stop();
    session.dispatch(action);
    const next = session.getSnapshot().room;
    const levelId = next.definition.id;
    if (
      action.type === 'apply' &&
      before.recovery[levelId]?.failures !== recoveryThreshold &&
      next.recovery[levelId]?.failures === recoveryThreshold
    ) {
      setRecovery({ levelId, hint: null });
      if (!document.hidden) audio.playCat(recoveryClip);
    }
    const sound = puzzleEffect(before, next, action);
    if (action.type === 'undo' || action.type === 'reset')
      effects.stop('world');
    if (sound) effects.play(sound);
    if (walking && next.x === 3 && next.y === 2) {
      setWalking(false);
      talk('rule');
      setToast('');
    } else if (!before.completed && next.feedback === 'success') {
      setRecovery(null);
      talk('success');
      setToast('');
    } else {
      setToast(
        ['move', 'push', 'start'].includes(next.feedback)
          ? ''
          : feedbackText(next),
      );
    }
    field.current?.focus({ preventScroll: true });
  }
  function reset() {
    if (session.getSnapshot().externallyPaused || session.getSnapshot().closed)
      return;
    stopListening();
    setRecovery(null);
    // Explicit reset in the paused menu; preserve independent host/hidden pauses.
    session.setPaused('overlay', false);
    session.setPaused('dialogue', false);
    session.dispatch({ type: 'reset' });
    setConversation(null);
    setPanel(null);
    setPanelTrail([]);
    setToast('');
  }
  function enterEpisode(id: EpisodeId, developmentPreview = false) {
    if (id === session.getSnapshot().room.episode) {
      if (state.closed || state.externallyPaused) return;
      stopListening();
      setPanel(null);
      setPanelTrail([]);
      enterWorkshop();
      return;
    }
    if (!session.enterEpisode(id, { developmentPreview })) return;
    stopListening();
    setRecovery(null);
    setEntered(true);
    setResumeScreen('workshop');
    setScreen('workshop');
    setWalking(false);
    setPanel(null);
    setPanelTrail([]);
    setToast('');
    if (session.getSnapshot().room.completed) talk('success');
    else if (id !== 'cat') talk('task');
    else talk('rule');
  }
  function visitEpisode(id: EpisodeId) {
    const roadScreen =
      id === 'chapter-02-01'
        ? 'station-road'
        : id === 'chapter-03-01' && !state.completedEpisodes.includes(id)
          ? 'garden-arrival'
          : null;
    if (roadScreen && !session.hasVisitedEpisode(id)) {
      if (
        state.closed ||
        state.externallyPaused ||
        !state.unlockedEpisodes.includes(id)
      )
        return;
      stopListening();
      setPanel(null);
      setPanelTrail([]);
      setConversation(null);
      setLine(0);
      setResumeScreen(roadScreen);
      setScreen(roadScreen);
    } else enterEpisode(id);
  }
  function showGardenFinale(stage: NonNullable<ResumePoint['gardenFinale']>) {
    const snapshot = session.getSnapshot();
    if (
      snapshot.externallyPaused ||
      snapshot.closed ||
      !snapshot.completedEpisodes.includes('chapter-03-16')
    )
      return;
    stopListening();
    setPanel(null);
    setPanelTrail([]);
    setGardenFilmUnavailable(false);
    setResumeScreen(stage);
    setScreen(stage);
  }
  function finishGardenFilm(unavailable: boolean) {
    setGardenFilmUnavailable(unavailable);
    setResumeScreen('garden-finale');
    setScreen('garden-finale');
  }
  const title =
    panel === 'journal'
      ? 'Дорожный журнал'
      : panel === 'journey'
        ? 'Карта фонарей'
        : panel === 'words'
          ? 'Словарь игры'
          : panel === 'settings'
            ? 'Настройки'
            : panel === 'restart'
              ? 'Начать заново?'
              : 'Пауза';

  return (
    <main
      ref={shell}
      className="game-shell"
      onPointerDownCapture={(event) => unlockMusic(event.target)}
      onKeyDownCapture={(event) => unlockMusic(event.target)}
      onClick={(event) => {
        const target = event.target;
        if (
          !(target instanceof Element) ||
          screen === 'prologue' ||
          screen === 'garden-arrival' ||
          screen === 'garden-road' ||
          hidden ||
          state.externallyPaused ||
          state.closed
        )
          return;
        const button = target.closest('button');
        if (
          !button ||
          button.disabled ||
          button.closest(
            '[data-sfx="none"], .spoken-word, .word-actions, .word-target, .cat-voice-controls, .direction-pad',
          )
        )
          return;
        effects.play(
          button.closest('.cat-actions, .journal-content') ? 'page' : 'ui',
          'ui',
        );
      }}
      data-animations={
        state.view.animations &&
        !state.view.reducedMotion &&
        !state.sceneSuspended
          ? 'on'
          : 'off'
      }
    >
      {(hostControlMessage || checkpointMessage) && (
        <p className="game-window-error" role="status">
          {hostControlMessage || checkpointMessage}
        </p>
      )}
      {entered && (
        <section
          className={`workshop ${conversation ? 'conversing' : ''} ${conversation && mobileDialogue ? 'mobile-dialogue' : ''} ${screen !== 'workshop' ? 'concealed' : ''}`}
          inert={screen !== 'workshop'}
          aria-label={
            garden
              ? 'Головоломка в садах'
              : room.definition.message
                ? 'Головоломка на станции'
                : 'Головоломка в мастерской'
          }
          data-episode={room.episode}
          data-dialogue-scene={conversation ? dialogueSceneShown : undefined}
        >
          <GameViewport
            speaker={dialogueSpeaker(room, conversation, line)}
            getMouth={audio.getCatMouth}
            session={session}
            conversation={conversation !== null}
            container={field}
            onAction={play}
            onMenu={() => (listening ? toggleListening() : setPanel('menu'))}
            listening={listening && !panel && !conversation}
            speechBlocked={
              state.externallyPaused || state.closed || panel !== null
            }
            playing={audioState.playing}
            onSpeak={speakWord}
            location={room.definition.message ? 'station' : 'workshop'}
            retryBlocked={state.externallyPaused || state.closed}
            active={screen === 'workshop'}
          />
          <header className="hud-top">
            <div className="location">
              <span className="chapter-mark" aria-hidden="true">
                {garden ? 'III' : room.definition.message ? 'II' : 'I'}
              </span>
              <div>
                <span className="eyebrow">ДОРОГА ОГНЕЙ</span>
                <h1>
                  {room.episode !== 'cat' ? episode.title : 'Мастерская у леса'}
                </h1>
              </div>
            </div>
            <nav aria-label="Игровые панели">
              {windowButton}
              {mobileDialogue && sceneToggle}
              <button
                className="listen-toggle"
                aria-label="Слушать слова на поле"
                aria-pressed={listening}
                disabled={
                  conversation !== null ||
                  state.externallyPaused ||
                  state.closed
                }
                onClick={toggleListening}
                title="Включить прослушивание табличек"
              >
                ◖)) <span>Слушать</span>
              </button>
              <button
                onClick={() => setPanel('words')}
                title="Произношение и словарь"
              >
                Слова
              </button>
              <button
                onClick={() => setPanel('journal')}
                title="Просьба, правило и управление"
              >
                Журнал
              </button>
              <button
                className="menu-button"
                onClick={() => setPanel('menu')}
                aria-label="Меню и пауза"
              >
                ☰
              </button>
            </nav>
          </header>
          {room.definition.message && !listening && (
            <div
              className="message-context"
              role="status"
              aria-label="Автор сообщения"
            >
              <strong>
                {room.definition.liveRoute
                  ? 'Устройства на поле'
                  : room.definition.message.intent === 'label-group'
                    ? 'Подпись'
                    : room.definition.message.question ||
                        room.definition.message.exchange?.act === 'question'
                      ? 'Вопрос'
                      : room.definition.message.exchange?.act === 'short-answer'
                        ? 'Ответ'
                        : 'Сообщение'}
                {!room.definition.liveRoute && (
                  <>
                    :{' '}
                    {room.definition.message.exchange?.inquiry?.authorLabel ??
                      room.definition.message.people[
                        room.definition.message.speaker
                      ].label}{' '}
                    →{' '}
                    {room.definition.message.audienceLabel ??
                      room.definition.message.exchange?.audienceLabel ??
                      room.definition.message.people[
                        room.definition.message.recipient
                      ].label}
                  </>
                )}
              </strong>
              {(conversation ||
                !room.reference ||
                !['label-group', 'describe-object'].includes(
                  room.definition.message.intent,
                )) && (
                <small>
                  {garden
                    ? (room.completed &&
                        room.definition.presentation?.result) ||
                      (!conversation &&
                      !room.completed &&
                      signalPathOpen(room.definition, room.pieces)
                        ? 'Пройди через калитку справа и шагни на клетку с отражателем.'
                        : room.definition.presentation?.quest)
                    : room.definition.message.exchange
                      ? exchangeStatus(
                          room.definition.message.exchange,
                          room.completed,
                        )
                      : room.definition.message.intent === 'label-group'
                        ? `В записи: ${room.reference?.objects.find((object) => object.id === room.reference?.indicatedId)?.label ?? 'нет выбранной записи'}${room.completed ? ' · подписано' : ''}`
                        : room.definition.message.intent === 'describe-object'
                          ? `О чём: ${room.reference?.objects.find((object) => object.id === room.reference?.indicatedId)?.label ?? 'предмет под указателем'}${room.completed ? ' · записано' : ''}`
                          : room.definition.message.subject
                            ? `О ком: ${room.definition.message.people[room.definition.message.subject].label}${room.completed ? ' · записано' : ''}`
                            : room.completed
                              ? room.definition.message.intent.endsWith(
                                  '-recipient',
                                )
                                ? 'Обращение записано'
                                : room.definition.message.intent ===
                                    'describe-self'
                                  ? 'Описание записано'
                                  : 'Имя записано на бирке'
                              : room.definition.message.intent.endsWith(
                                    '-recipient',
                                  )
                                ? 'Обратиться к собеседнику'
                                : room.definition.message.intent ===
                                    'describe-self'
                                  ? 'Назвать вид, а не имя'
                                  : 'Назвать имя автора'}
                </small>
              )}
              {!conversation && room.reference && (
                <div
                  className="reference-captions"
                  aria-label="Предметы на сцене"
                >
                  {room.reference.objects.map((object) => (
                    <span
                      key={object.id}
                      data-selected={object.id === room.reference?.indicatedId}
                    >
                      {object.id === room.reference?.indicatedId ? '▶ ' : ''}
                      {object.id === 'departure-baggage' &&
                      room.definition.message?.exchange
                        ? room.definition.message.exchange.act === 'question' &&
                          !room.completed
                          ? 'Собран ли багаж?'
                          : room.definition.message.exchange.ready
                            ? 'Багаж собран'
                            : 'Багаж не собран'
                        : (object.caption ?? object.label).replace(/\n/g, ' ')}
                    </span>
                  ))}
                </div>
              )}
              {!conversation && room.definition.liveRoute && (
                <small aria-label="Состояние устройств" aria-live="polite">
                  {liveRouteStatus(
                    room.definition,
                    room.pieces,
                    room.deliveredItem,
                  )}
                </small>
              )}
              {room.definition.message.exchange?.question && (
                <small className="exchange-question">
                  {room.definition.message.exchange.question}
                </small>
              )}
            </div>
          )}
          {listening && !panel && !conversation && (
            <div className="listening-bar">
              <span>Нажми слово на поле · ходы на паузе</span>
              <span role="status">{audioState.message}</span>
              {audioState.playing && (
                <button onClick={audio.stop}>Остановить звук</button>
              )}
              <button onClick={toggleListening}>К игре</button>
            </div>
          )}
          {!conversation && !listening && walking && (
            <div className="quest-chip">
              {walking
                ? 'Первый шаг · дойди до огонька справа'
                : room.completed
                  ? 'Просьба Марты выполнена'
                  : 'Просьба Марты · любая карточка с котом'}
            </div>
          )}
          {activeRecovery && (
            <LumiRecovery
              hint={activeRecovery.hint}
              disabled={blocked}
              onHint={() => {
                if (session.getSnapshot().paused) return;
                audio.stop();
                session.dispatch({ type: 'hint' });
                setRecovery({
                  ...activeRecovery,
                  hint: recoveryHint(session.getSnapshot().room),
                });
                setToast('');
                field.current?.focus({ preventScroll: true });
              }}
              onRule={() => {
                audio.stop();
                setJournalSection('lesson');
                setJournalRule(true);
                openPanel('journal');
              }}
              onClose={() => {
                audio.stop();
                setRecovery(null);
                field.current?.focus({ preventScroll: true });
              }}
            />
          )}
          <div className="landscape-board-space" aria-hidden="true" />
          {!conversation && (
            <div className="hud-bottom">
              <div className="movement-controls">
                <div
                  className="direction-pad"
                  aria-label="Направления движения"
                >
                  {controls.map(({ direction, label, icon }) => (
                    <button
                      className={`direction-${direction}`}
                      key={direction}
                      aria-label={label}
                      data-grab-direction={grabDirections.includes(direction)}
                      disabled={blocked || room.completed}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && event.repeat)
                          event.preventDefault();
                      }}
                      onClick={() => play({ type: 'move', direction })}
                    >
                      <span aria-hidden="true">{icon}</span>
                    </button>
                  ))}
                  {!walking && !room.completed && (
                    <button
                      type="button"
                      className="grab-button"
                      aria-label="Захватить или отпустить табличку"
                      aria-keyshortcuts="E"
                      aria-pressed={room.grab !== null}
                      disabled={blocked || listening}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && event.repeat)
                          event.preventDefault();
                      }}
                      onClick={() => play({ type: 'grab' })}
                    >
                      <span className="grab-icon" aria-hidden="true" />
                      <kbd aria-hidden="true">E</kbd>
                    </button>
                  )}
                </div>
                <span className="keyboard-tip">WASD / ↑↓←→</span>
              </div>
              {grabFeedback && (
                <span
                  className={toast && !canCarry ? 'grab-toast' : 'sr-only'}
                  role="status"
                >
                  {toast}
                </span>
              )}
              <div className="action-controls">
                {!walking && !room.completed && !room.definition.liveRoute && (
                  <button
                    className="primary phrase-action"
                    data-sfx="none"
                    disabled={blocked}
                    onClick={() => play({ type: 'apply' })}
                  >
                    <span lang="en" aria-label="Слова в рамке чтения">
                      {room.definition.message?.exchange
                        ? exchangeText(words.length ? words : ['']) +
                          (room.definition.message.exchange.act === 'question'
                            ? '?'
                            : '')
                        : words.map((w) => w || '…').join('  ') +
                          (room.definition.message?.question ? '?' : '')}
                    </span>
                    <span>
                      {room.definition.message
                        ? room.definition.message.intent === 'label-group'
                          ? 'Подписать запись'
                          : room.definition.message.question ||
                              room.definition.message.exchange?.act ===
                                'question'
                            ? 'Задать вопрос'
                            : room.definition.message.exchange?.act ===
                                'short-answer'
                              ? 'Ответить'
                              : 'Передать сообщение'
                        : 'Передать просьбу'}{' '}
                      <kbd>↵</kbd>
                    </span>
                  </button>
                )}
                {room.completed && (
                  <button
                    className="primary"
                    disabled={blocked}
                    onClick={() => talk('success')}
                  >
                    {episode.reward}
                  </button>
                )}
                <button
                  className="undo-button"
                  data-sfx="none"
                  aria-label="Отмена"
                  disabled={blocked || room.history.length === 0}
                  onClick={() => play({ type: 'undo' })}
                >
                  ↶ <span>Отмена</span>
                  <kbd>Z</kbd>
                </button>
              </div>
            </div>
          )}
          {rotationHint && (
            <aside className="rotation-hint" aria-label="Ориентация экрана">
              <span>↻ Поверни телефон — поле будет крупнее</span>
              <button
                aria-label="Скрыть подсказку поворота"
                onClick={() => setRotationHint(false)}
              >
                ×
              </button>
            </aside>
          )}
          {conversation && (
            <CatDialogue
              key={`${room.definition.id}-${conversation}`}
              room={room}
              nextEpisodeAvailable={
                gardenFinaleAction ||
                (nextEpisode !== null &&
                  state.unlockedEpisodes.includes(nextEpisode))
              }
              nextActionLabel={
                gardenFinaleAction ? 'Смотреть финал главы' : undefined
              }
              nextEpisodeBlocked={state.assetsBlocked}
              onNextEpisode={() => {
                if (room.definition.continuation) {
                  if (session.continueEpisode()) {
                    setToast('');
                    talk('task');
                  }
                  return;
                }
                if (gardenFinaleAction) {
                  setConversation(null);
                  setLine(0);
                  showGardenFinale('garden-road');
                } else if (nextEpisode) visitEpisode(nextEpisode);
              }}
              onExplain={session.explain}
              onSpeak={speakWord}
              playing={audioState.playing}
              speechMessage={audioState.message}
              onStopSpeech={audio.stop}
              catVoice={{
                available: Boolean(catClip),
                enabled: audioState.catEnabled,
                playing: audioState.catPlaying === catClip?.id,
                animate:
                  state.view.animations &&
                  !state.view.reducedMotion &&
                  !catSuspended,
                getMouth: audio.getCatMouth,
                message: audioState.catMessage,
                auto: audioState.catAutoAdvance,
                onAutoToggle: toggleDialogueAuto,
                onPauseAuto: pauseDialogueAuto,
                onToggle: () => audio.setCatEnabled(!audioState.catEnabled),
                onRepeat: () => {
                  pauseDialogueAuto();
                  if (catClip && !catSuspended) audio.playCat(catClip);
                },
              }}
              conversation={conversation}
              index={line}
              compact={mobileDialogue}
              sceneShown={dialogueSceneShown}
              sceneToggle={mobileDialogue ? null : sceneToggle}
              onIndex={changeDialogueLine}
              onFinish={() => setConversation(null)}
              onRestart={() => openPanel('restart')}
              onMenu={() => setPanel('menu')}
              suspended={
                screen !== 'workshop' ||
                panel !== null ||
                state.externallyPaused ||
                state.closed
              }
              field={field}
            />
          )}
          {toast && !conversation && !grabFeedback && !activeRecovery && (
            <div className="game-toast" role="status">
              <span>{toast}</span>
              <button
                aria-label="Скрыть сообщение"
                onClick={() => setToast('')}
              >
                ×
              </button>
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            Люми: столбец {room.x + 1}, ряд {room.y + 1} · Ходов: {room.moves}.{' '}
            {blocked ? 'Пауза.' : ''}
            {room.reference?.objects
              .filter((object) => object.id === room.reference?.indicatedId)
              .map(
                (object) =>
                  ` Общий выбор: ${object.label}; ${{ bag: 'в сумке', door: 'у двери', selected: 'отложен отдельно', table: 'на столе' }[object.location]}.`,
              )}
          </p>
          {state.closed && (
            <p className="session-message" role="alert">
              Игра закрыта платформой.
            </p>
          )}
          {!panel &&
            (!conversation || state.externallyPaused) &&
            (!listening || state.externallyPaused) &&
            blocked &&
            !state.closed &&
            state.room.revision > 0 && (
              <p className="session-message">Игра на паузе</p>
            )}
        </section>
      )}

      {arrivalEpisode && (
        <ChapterArrival
          destination={arrivalEpisode}
          autoplay={
            arrivalEpisode === 'chapter-02-01' ||
            (state.view.animations && !state.view.reducedMotion)
          }
          musicEnabled={musicEnabled}
          onMusicChange={toggleMusic}
          suspended={hidden || state.closed || state.externallyPaused}
          windowButton={windowButton}
          onEnter={() => enterEpisode(arrivalEpisode)}
          onBack={() => {
            setResumeScreen('workshop');
            setScreen(entered ? 'workshop' : 'title');
            setPanel('journey');
          }}
        />
      )}
      {screen === 'garden-road' && (
        <GardenRoad
          autoplay={state.view.animations && !state.view.reducedMotion}
          suspended={hidden || state.closed || state.externallyPaused}
          musicEnabled={musicEnabled}
          onMusicChange={toggleMusic}
          onFinish={() => finishGardenFilm(false)}
          onUnavailable={() => finishGardenFilm(true)}
        />
      )}
      {screen === 'garden-finale' && (
        <GardenCompletion
          blocked={hidden || state.closed || state.externallyPaused}
          filmUnavailable={gardenFilmUnavailable}
          onMap={() => {
            setScreen('title');
            setPanel('journey');
          }}
          onReplay={() => showGardenFinale('garden-road')}
        />
      )}
      {screen === 'title' && (
        <section className="title-screen">
          <div className="title-art" aria-hidden="true" />
          <div className="title-audio">
            <button
              className="title-sound"
              onClick={() => setPanel('settings')}
            >
              Настройки
            </button>
            {windowButton}
            <button
              className="title-sound"
              data-sfx="none"
              data-music-toggle
              aria-label="Музыка меню и главы"
              aria-pressed={musicEnabled}
              onClick={() => toggleMusic(!musicEnabled)}
            >
              Музыка: {musicEnabled ? 'вкл.' : 'выкл.'}
            </button>
            <button
              className="title-sound"
              data-sfx="none"
              aria-label="Звуки игры и меню"
              aria-pressed={audioState.effects}
              onClick={() => audio.setEffects(!audioState.effects)}
            >
              Звуки: {audioState.effects ? 'вкл.' : 'выкл.'}
            </button>
          </div>
          <div className={`title-content ${entered ? 'returning' : ''}`}>
            <span className="eyebrow">
              МАЛЕНЬКАЯ ИСТОРИЯ О ТОМ, КАК ПОНИМАТЬ ДРУГ ДРУГА
            </span>
            <h1>
              Люми<span>и дорога огней</span>
            </h1>
            <LumiPortrait />
            <div className="title-actions">
              {entered && (
                <button
                  className="primary"
                  onClick={() => {
                    if (resumeScreen === 'workshop') enterWorkshop();
                    else setScreen(resumeScreen);
                  }}
                  disabled={checkpointLoading}
                >
                  Продолжить путешествие
                </button>
              )}
              <button
                ref={titleMapButton}
                className={entered ? '' : 'primary'}
                onClick={() => setPanel('journey')}
                disabled={checkpointLoading}
              >
                Карта фонарей · главы и эпизоды
              </button>
              <button
                className="quiet"
                onClick={() => setScreen('prologue')}
                disabled={checkpointLoading}
              >
                {entered ? 'Пересмотреть пролог' : 'Начать путешествие'}
              </button>
              {!entered && (
                <button
                  className="quiet"
                  onClick={enterWorkshop}
                  disabled={checkpointLoading}
                >
                  Сразу в мастерскую
                </button>
              )}
              {exitButton}
            </div>
            <p className="title-note">
              Английский начинается с маленькой просьбы
            </p>
          </div>
        </section>
      )}
      {screen === 'prologue' && (
        <Prologue
          windowButton={windowButton}
          suspended={hidden || state.closed || state.externallyPaused}
          onFinish={enterWorkshop}
        />
      )}

      {panel &&
        (screen === 'workshop' ||
          (screen === 'title' &&
            (panel === 'journey' || panel === 'settings'))) && (
          <GameDialog
            session={session}
            field={field}
            title={title}
            onClose={closePanel}
            onBack={panelBack}
            className={
              panel === 'journey'
                ? 'journey-road-dialog'
                : panel === 'words'
                  ? 'folio-dialog word-dialog'
                  : `folio-dialog ${panel === 'menu' ? 'pause-dialog' : panel === 'journal' ? 'journal-dialog' : ''}`
            }
          >
            {panel === 'journey' && (
              <JourneyMap
                snapshot={state}
                initialChapter={
                  resumeScreen === 'garden-finale' ? 2 : undefined
                }
                onGardenFinale={
                  gardenFinaleAvailable
                    ? () => showGardenFinale('garden-finale')
                    : undefined
                }
                onEnter={visitEpisode}
                onDevEnter={
                  import.meta.env.DEV
                    ? (id) => enterEpisode(id, true)
                    : undefined
                }
                onClose={closePanel}
                onBack={panelBack}
                fromTitle={screen === 'title'}
              />
            )}
            {panel === 'words' && (
              <WordPanel
                key={room.definition.id}
                room={room}
                encounteredWords={state.encounteredWords}
                audio={audio}
                vocabulary={vocabulary}
                blocked={state.closed || state.externallyPaused}
                onClose={closePanel}
                onBack={panelBack}
                backLabel={backLabel}
              />
            )}
            {panel === 'journal' && (
              <>
                <Journal
                  room={room}
                  walking={walking}
                  onClose={closePanel}
                  onBack={panelBack}
                  section={journalSection}
                  openRule={journalRule}
                  onSection={(section) => {
                    setJournalRule(false);
                    setJournalSection(section);
                  }}
                  scroll={journalScroll}
                  onScroll={(section, top) => {
                    journalScroll.current[section] = top;
                  }}
                />
                <div className="panel-footer dialog-actions">
                  <button onClick={() => openPanel('words')}>
                    Послушать слова
                  </button>
                  <button
                    disabled={
                      state.closed ||
                      state.externallyPaused ||
                      conversation !== null ||
                      walking ||
                      room.completed
                    }
                    onClick={() => {
                      session.setPaused('overlay', false);
                      session.dispatch({ type: 'hint' });
                      setToast(feedbackText(session.getSnapshot().room));
                      closePanel();
                    }}
                  >
                    Подсказка
                  </button>
                  <button className="primary" onClick={closePanel}>
                    Вернуться к полю
                  </button>
                </div>
              </>
            )}
            {panel === 'menu' && (
              <PauseMenu
                room={room}
                onClose={closePanel}
                onOpen={openPanel}
                windowButton={windowButton}
                exitButton={exitButton}
                onTitle={() => {
                  stopListening();
                  closePanel();
                  setScreen('title');
                }}
              />
            )}
            {panel === 'restart' && (
              <>
                <PanelHeader
                  title="Начать заново?"
                  eyebrow="ТЕКУЩИЙ ЭПИЗОД"
                  closeLabel="Закрыть подтверждение"
                  onClose={closePanel}
                  onBack={panelBack}
                />
                <div className="panel-scroll restart-copy">
                  <h3>{episodes[room.episode].title}</h3>
                  <p>
                    Все части этого эпизода начнутся сначала. Слова, которые ты
                    уже встретил, останутся в словаре игры.
                  </p>
                </div>
                <div className="panel-footer">
                  <button onClick={backPanel}>Отмена</button>
                  <button
                    className="primary"
                    disabled={state.closed || state.externallyPaused}
                    onClick={reset}
                  >
                    Начать эпизод заново
                  </button>
                </div>
              </>
            )}
            {panel === 'settings' && (
              <>
                <PanelHeader
                  title="Настройки"
                  eyebrow="ТВОЁ ПУТЕШЕСТВИЕ"
                  closeLabel="Закрыть настройки"
                  onClose={closePanel}
                  onBack={panelBack}
                />
                <div className="panel-scroll preferences-body">
                  <fieldset className="game-preferences">
                    <legend>Звук и движение</legend>
                    <label data-music-toggle>
                      <input
                        type="checkbox"
                        checked={musicEnabled}
                        onChange={(event) => toggleMusic(event.target.checked)}
                      />{' '}
                      Музыка меню и главы
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={audioState.catEnabled}
                        onChange={(event) =>
                          audio.setCatEnabled(event.target.checked)
                        }
                      />{' '}
                      Голоса персонажей
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={audioState.effects}
                        onChange={(event) =>
                          audio.setEffects(event.target.checked)
                        }
                      />{' '}
                      Звуки игры и меню
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={state.view.animations}
                        onChange={(event) =>
                          session.setView({ animations: event.target.checked })
                        }
                      />{' '}
                      Живые анимации персонажей
                    </label>
                    <small>
                      Системное уменьшение движения имеет приоритет.
                      Произношение запускается отдельно в «Словах».
                    </small>
                  </fieldset>
                  <button
                    className="prologue-replay"
                    onClick={() => {
                      closePanel();
                      setScreen('prologue');
                    }}
                  >
                    Пересмотреть пролог
                  </button>
                  {windowButton}
                  <details>
                    <summary>Об игре</summary>
                    <p>{status}</p>
                    <p>
                      Мастерская у леса: 12 эпизодов об артиклях. Станция
                      встреч: 20 эпизодов о местоимениях, числе и глаголе be.
                      Озвучку персонажей можно выключить; учебные слова доступны
                      для прослушивания отдельно.
                    </p>
                  </details>
                </div>
                <div className="panel-footer">
                  <button className="primary" onClick={panelBack ?? closePanel}>
                    Готово
                  </button>
                </div>
              </>
            )}
          </GameDialog>
        )}
    </main>
  );
}

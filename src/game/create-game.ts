import Phaser from 'phaser';
import {
  grabTargets,
  type Direction,
  type Position,
  type PuzzleState,
} from '../domain/puzzle';
import { episodes } from '../domain/episodes';
import { deviceOpen, signalPathOpen } from '../domain/garden-live';
import {
  loadSceneImage,
  propTexture,
  roomTextures,
  sceneryTexture,
} from './scene-assets';
import { boardGeometry, cellCenter } from './board-geometry';
import type { GameSession } from './session';
import { lampHands, lumiBaselines } from './lumi-atlas';
import emoteAtlas from './emote-atlas.json';
import { frameFeedback } from './frame-feedback';
import { stationFrame } from './station-animation';
import type { CatMouth } from './cat-mouth';
import { stationIllustrations, childFrame } from './station-illustrations';
import childAtlas from './station-child-atlas.json';

export type SceneLoadState = 'loading' | 'ready' | 'error';
export type WordTarget = {
  id: string;
  word: string;
  x: number;
  y: number;
  width: number;
  height: number;
};
export type SlotCaption = Position & {
  width: number;
  command: string;
  meaning: string;
};
const rows = { down: 0, left: 1, right: 2, up: 3 } as const satisfies Record<
  Direction,
  number
>;
type WalkPose = 0 | 1 | 2 | 3;
const gripFrameSize = 192;
const gripRaiseDuration = 150;
const gloveContact: Record<Direction, Position> = {
  up: { x: 0.5, y: 0.09 },
  down: { x: 0.5, y: 0.64 },
  left: { x: 0.13, y: 0.5 },
  right: { x: 0.86, y: 0.5 },
};

export function createGame(
  parent: HTMLElement,
  session: GameSession,
  onLoadState: (state: SceneLoadState) => void,
  onLayout: (words: WordTarget[], captions: SlotCaption[]) => void = () => {},
  getMouth: () => CatMouth = () => 'rest',
  active = true,
) {
  let retryScene: (() => void) | undefined;
  let cancelScene: (() => void) | undefined;
  let syncActivity: (() => void) | undefined;
  class WorkshopScene extends Phaser.Scene {
    constructor() {
      super('workshop');
    }
    create() {
      let pending: AbortController | undefined;
      let stopDrawing: (() => void) | undefined;
      let drawn = false;
      let restarting = false;
      let failedRoom:
        | ReturnType<typeof session.getSnapshot>['room']['definition']
        | undefined;
      const missingTextures = () =>
        [...roomTextures(session.getSnapshot().room)].filter(
          (key) => !this.textures.exists(key),
        );
      const draw = () => {
        stopDrawing = this.drawRoom(() => !restarting);
        drawn = true;
        onLoadState('ready');
      };
      const load = (retry = false) => {
        const { room, closed } = session.getSnapshot();
        if (!active || pending || drawn || closed) return;
        if (!retry && failedRoom === room.definition) return;
        failedRoom = undefined;
        const missing = missingTextures();
        if (!missing.length) {
          draw();
          return;
        }
        const controller = new AbortController();
        pending = controller;
        onLoadState('loading');
        void Promise.allSettled(
          missing.map(async (key) => {
            const image = await loadSceneImage(key, controller.signal, retry);
            controller.signal.throwIfAborted();
            this.textures.addImage(key, image);
          }),
        ).then((results) => {
          if (controller.signal.aborted) return;
          pending = undefined;
          if (results.some((result) => result.status === 'rejected')) {
            failedRoom = room.definition;
            onLoadState('error');
          } else draw();
        });
      };
      const off = session.subscribe(() => {
        if (session.getSnapshot().closed) {
          pending?.abort();
        } else if (drawn && !restarting && missingTextures().length) {
          // Keep the game's texture cache while recreating the room's sprites.
          restarting = true;
          onLoadState('loading');
          this.scene.restart();
        }
      });
      retryScene = () => load(true);
      syncActivity = () => {
        if (active) {
          load();
        } else {
          pending?.abort();
          pending = undefined;
        }
      };
      const cleanup = () => {
        this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
        this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
        restarting = true;
        off();
        pending?.abort();
        stopDrawing?.();
        retryScene = undefined;
        cancelScene = undefined;
        syncActivity = undefined;
      };
      cancelScene = cleanup;
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
      load();
    }
    private drawRoom(canRender: () => boolean) {
      const textureOrDefault = (name: string) =>
        this.textures.exists(name) ? name : '__DEFAULT';
      const addImage = (x: number, y: number, key: string, frame?: string) => {
        const texture = textureOrDefault(key);
        return this.add.image(
          x,
          y,
          texture,
          texture === key ? frame : undefined,
        );
      };
      let level = session.getSnapshot().room.definition;
      for (const character of ['marta', 'tik']) {
        const key = `${character}-emotes`;
        if (!this.textures.exists(key)) continue;
        const sheet = this.textures.get(key);
        if (sheet.has('0')) continue;
        const source = sheet.getSourceImage();
        for (let i = 0; i < 4; i++) {
          const x = Math.floor(((i % 2) * source.width) / 2);
          const y = Math.floor((Math.floor(i / 2) * source.height) / 2);
          sheet.add(
            String(i),
            0,
            x,
            y,
            Math.floor((((i % 2) + 1) * source.width) / 2) - x,
            Math.floor(((Math.floor(i / 2) + 1) * source.height) / 2) - y,
          );
        }
      }
      for (const name of ['nora', 'younger'] as const) {
        if (!this.textures.exists(name)) continue;
        const sheet = this.textures.get(name);
        if (sheet.has('0')) continue;
        childAtlas[name].forEach((frame, i) =>
          sheet.add(String(i), 0, frame.x, frame.y, frame.width, frame.height),
        );
      }
      let field = boardGeometry(level);
      let framingTop = field.top;
      const waymarkTop = 106;
      const world = (position: Position) => cellCenter(field, position);
      const texture = this.textures.get('lumi');
      const source = texture.getSourceImage();
      // The provider returned 1254px, not the requested 1024px. Boundaries are
      // computed from the decoded image; no resampling or destructive slicing.
      for (let row = 0; row < 4; row++)
        for (let col = 0; col < 4; col++) {
          const frame = `${row}-${col}`;
          if (texture.has(frame)) continue;
          const x = Math.floor((col * source.width) / 4);
          const y = Math.floor((row * source.height) / 4);
          texture.add(
            frame,
            0,
            x,
            y,
            Math.floor(((col + 1) * source.width) / 4) - x,
            Math.floor(((row + 1) * source.height) / 4) - y,
          );
        }
      const gripTexture = this.textures.get('lumi-grab');
      if (!gripTexture.has('0-0'))
        for (const column of Object.values(rows))
          for (const phase of [0, 1])
            gripTexture.add(
              `${column}-${phase}`,
              0,
              column * gripFrameSize,
              phase * gripFrameSize,
              gripFrameSize,
              gripFrameSize,
            );
      const backdrop = this.add
        .image(600, 400, 'forest')
        .setDisplaySize(1200, 800)
        .setDepth(0);
      const scenery = addImage(600, 400, sceneryTexture(level), '__BASE')
        .setDisplaySize(1200, 800)
        .setDepth(10);
      const secondArrow = addImage(600, 400, 'lit-gate', '__BASE')
        .setDepth(11)
        .setVisible(false);
      for (const name of ['lumi-emotes', 'cat-emotes'] as const) {
        if (!this.textures.exists(name)) continue;
        const sheet = this.textures.get(name);
        if (sheet.has('0')) continue;
        emoteAtlas[name].frames.forEach((frame, i) =>
          sheet.add(String(i), 0, frame.x, frame.y, frame.width, frame.height),
        );
      }
      const cat = addImage(830, 337, 'cat-emotes', '0').setDepth(31);
      const setEmote = (
        image: Phaser.GameObjects.Image,
        name: keyof typeof emoteAtlas,
        index: number,
        height: number,
      ) => {
        const frame = emoteAtlas[name].frames[index]!;
        image
          .setTexture(name, String(index))
          .setOrigin(frame.originX, frame.originY)
          .setDisplaySize((height * frame.width) / frame.height, height);
      };
      const workshop = parent.closest('.workshop');
      const boardSpace = workshop?.querySelector('.landscape-board-space');
      const sceneFraming = (width: number, height: number) => {
        const portrait = width < 600 && height > width;
        const short = height <= 520 && !portrait;
        const talking = parent.dataset.conversation === 'true';
        const showWaymark = !talking && framingTop === waymarkTop;
        const left = talking ? 12 : short ? 150 : 12;
        const right =
          talking && !portrait
            ? Math.min(400, Math.max(270, width * 0.32)) + 24
            : short
              ? 150
              : 12;
        const contextBottom = !talking
          ? workshop?.querySelector('.message-context')?.getBoundingClientRect()
              .bottom
          : undefined;
        const top = level.message
          ? portrait
            ? Math.max(
                174,
                (contextBottom ?? 0) - parent.getBoundingClientRect().top + 12,
              )
            : Math.max(
                112,
                (contextBottom ?? 0) - parent.getBoundingClientRect().top + 12,
              )
          : portrait
            ? 116
            : talking
              ? 68
              : short
                ? 12
                : 64;
        const bottom =
          talking && portrait
            ? Math.min(height * 0.44, 360) + 24
            : talking
              ? 12
              : portrait
                ? 196
                : short
                  ? 12
                  : 90;
        const zoom = Math.max(
          0.1,
          Math.min(
            (width - left - right) / (talking ? 1200 : 1000),
            (height - top - bottom) /
              (talking
                ? 800
                : showWaymark
                  ? 800 - waymarkTop
                  : level.message
                    ? 560
                    : 640),
          ),
        );
        const centerX = 600 + (right - left) / (2 * zoom);
        const centerY =
          (talking ? 400 : showWaymark ? (800 + waymarkTop) / 2 : 480) +
          (bottom - top) / (2 * zoom);
        // Seat the room lower instead of centering its cut-out above the forest.
        // Move the camera, so scenery, pieces and DOM listening targets agree.
        const floorBottom = (800 - centerY) * zoom + height / 2;
        let drop = Math.max(
          0,
          (portrait ? height - bottom : height + 8) - floorBottom,
        );
        const hud = workshop?.querySelector('.hud-bottom');
        if (!talking && !short && hud) {
          const hudTop =
            hud.getBoundingClientRect().top -
            parent.getBoundingClientRect().top;
          const lastRowBottom =
            (field.top +
              (level.rows - 0.5) * field.height +
              61 * field.scale -
              centerY) *
              zoom +
            height / 2;
          drop = Math.min(drop, Math.max(0, hudTop - 12 - lastRowBottom));
        }
        // Listening replaces part of the free floor with a variable-height
        // status panel; retain its original clearance while it is open.
        if (parent.dataset.listening === 'true') drop = 0;
        return { zoom, centerX, centerY: centerY - drop / zoom };
      };
      const fieldFraming = (space: DOMRect, width: number, height: number) => {
        const viewport = parent.getBoundingClientRect();
        const boardWidth = field.width * level.columns;
        const framingHeight =
          field.top + field.height * level.rows - framingTop;
        const zoom = Math.min(
          space.width / boardWidth,
          space.height / framingHeight,
        );
        const x = space.left - viewport.left + space.width / 2;
        const y = space.top - viewport.top + space.height / 2;
        return {
          zoom,
          centerX: field.left + boardWidth / 2 + (width / 2 - x) / zoom,
          centerY: framingTop + framingHeight / 2 + (height / 2 - y) / zoom,
        };
      };
      const layout = () => {
        if (!canRender()) return;
        const { width, height } = this.scale;
        const space = boardSpace?.getBoundingClientRect();
        const { zoom, centerX, centerY } =
          space && space.width > 0 && space.height > 0
            ? fieldFraming(space, width, height)
            : sceneFraming(width, height);
        this.cameras.main.setZoom(zoom).centerOn(centerX, centerY);
        const bgWidth = Math.max(width / zoom, (height / zoom) * 1.5);
        backdrop
          .setPosition(centerX, centerY)
          .setDisplaySize(bgWidth, bgWidth / 1.5);
        const project = (cell: Position) => {
          const point = world(cell);
          return {
            x: (point.x - centerX) * zoom + width / 2,
            y: (point.y - centerY) * zoom + height / 2,
          };
        };
        const { pieces, completed } = session.getSnapshot().room;
        onLayout(
          pieces.flatMap((piece) => {
            if (piece.kind !== 'word') return [];
            return [
              {
                id: piece.id,
                word: piece.word,
                ...project(piece),
                width: field.width * zoom * 0.88,
                height: field.height * zoom * 0.76,
              },
            ];
          }),
          level.slots.flatMap((slot) => {
            if (completed || !slot.caption) return [];
            const { x, y } = project(slot);
            return [
              {
                ...slot.caption,
                x,
                y: y - (field.height * zoom) / 2,
                width: field.width * zoom,
              },
            ];
          }),
        );
      };
      this.scale.on(Phaser.Scale.Events.RESIZE, layout);
      this.game.events.on('room-layout', layout);
      const grid = this.add.graphics().setDepth(15);
      const frame = this.add.graphics().setDepth(16);
      const frameGlow = this.add.graphics().setDepth(18);
      const gripGlow = this.add.graphics().setDepth(19);
      const frameLabel = this.add
        .text(0, 0, '', {
          fontFamily: 'system-ui',
          fontSize: '21px',
          color: '#f9e4b0',
          backgroundColor: '#203f34',
          padding: { x: 8, y: 4 },
        })
        .setOrigin(0.5, 1)
        .setDepth(100)
        .setVisible(false);
      const beaconPosition = world({ x: 3, y: 2 });
      const beacon = this.add.graphics().setDepth(17);
      beacon
        .fillStyle(0xffd785, 0.2)
        .fillRoundedRect(
          beaconPosition.x - 88,
          beaconPosition.y - 56,
          176,
          112,
          18,
        );
      beacon
        .lineStyle(4, 0xffe2a1, 0.9)
        .strokeRoundedRect(
          beaconPosition.x - 88,
          beaconPosition.y - 56,
          176,
          112,
          18,
        );
      beacon
        .fillStyle(0xffe2a1, 1)
        .fillCircle(beaconPosition.x, beaconPosition.y, 12);
      const wallObjects: Phaser.GameObjects.GameObject[] = [];
      const fenceBaseline = (cellY: number) => cellY + field.height * 0.42;
      const placeFence = (
        image: Phaser.GameObjects.Image,
        x: number,
        y: number,
      ) =>
        image
          .setOrigin(0.5, 1)
          .setPosition(x, fenceBaseline(y))
          .setDisplaySize(field.width + 2, field.height * 1.21)
          .setDepth(18);
      const rebuildBoard = () => {
        level = session.getSnapshot().room.definition;
        field = boardGeometry(level);
        parent.dataset.columns = String(level.columns);
        parent.dataset.rows = String(level.rows);
        grid.clear().lineStyle(2, 0xffe8b5, 0.35);
        for (let x = 0; x <= level.columns; x++)
          grid.lineBetween(
            field.left + x * field.width,
            field.top,
            field.left + x * field.width,
            field.top + level.rows * field.height,
          );
        for (let y = 0; y <= level.rows; y++)
          grid.lineBetween(
            field.left,
            field.top + y * field.height,
            field.left + level.columns * field.width,
            field.top + y * field.height,
          );
        frame.clear();
        for (const slot of level.slots) {
          const p = world(slot);
          frame
            .fillStyle(0x173e36, 0.82)
            .fillRoundedRect(
              p.x - field.width / 2,
              p.y - field.height / 2 + 2,
              field.width,
              field.height - 4,
              12,
            );
          frame
            .lineStyle(4, 0xf5d58c, 1)
            .strokeRoundedRect(
              p.x - field.width / 2,
              p.y - field.height / 2 + 2,
              field.width,
              field.height - 4,
              12,
            );
        }
        for (const object of wallObjects) object.destroy();
        wallObjects.length = 0;
        for (const wall of level.walls) {
          const p = world(wall);
          if (level.liveRoute) {
            // A single fence screens the blocked cells behind each span.
            if (wall.y === 1)
              wallObjects.push(
                placeFence(addImage(p.x, p.y, 'picket-fence'), p.x, p.y),
              );
            continue;
          }
          wallObjects.push(
            this.add
              .container(p.x, p.y, [
                this.add
                  .rectangle(0, 0, 176, 112, 0x45534b)
                  .setStrokeStyle(4, 0x27372f),
                this.add
                  .text(0, 0, '×', {
                    fontFamily: 'system-ui',
                    fontSize: '64px',
                    color: '#c4c7b6',
                  })
                  .setOrigin(0.5),
              ])
              .setScale(field.scale)
              .setDepth(18),
          );
        }
      };
      rebuildBoard();
      const routeGates = [0, 1].map(() =>
        addImage(0, 0, 'picket-gate-closed').setVisible(false),
      );
      const routeLamp = addImage(0, 0, 'lamp')
        .setOrigin(0.5, 0.09)
        .setVisible(false);
      const routeBox = addImage(0, 0, 'cargo-crate')
        .setOrigin(0.5, 1)
        .setDepth(17)
        .setVisible(false);
      const signalTarget = this.add.graphics().setDepth(19);
      const millSignal = this.add.graphics().setDepth(11);
      let signalAt: number | undefined;
      const pieceObjects = new Map<string, Phaser.GameObjects.Container>();
      const wordBodies = new Map<string, Phaser.GameObjects.Rectangle>();
      const rebuildPieces = () => {
        for (const object of pieceObjects.values()) object.destroy(true);
        pieceObjects.clear();
        wordBodies.clear();
        for (const piece of session.getSnapshot().room.pieces) {
          const body = this.add
            .rectangle(
              0,
              0,
              piece.kind === 'word' ? (field.width * 0.94) / field.scale : 170,
              100,
              piece.kind === 'word' ? 0xf6e4ba : 0x765333,
            )
            .setStrokeStyle(4, piece.kind === 'word' ? 0xb7894a : 0x3c3020);
          const children: Phaser.GameObjects.GameObject[] = [
            this.add.ellipse(0, 48, 160, 26, 0x302316, 0.23),
            body,
          ];
          if (piece.kind === 'word') {
            wordBodies.set(piece.id, body);
            const label = this.add
              .text(0, -4, piece.word, {
                fontFamily: 'system-ui',
                fontSize: '72px',
                fontStyle: '600',
                color: '#302b20',
              })
              .setOrigin(0.5);
            const maxLabelWidth = (field.width * 0.86) / field.scale;
            if (label.width > maxLabelWidth)
              label.setFontSize(Math.floor((72 * maxLabelWidth) / label.width));
            children.push(label);
          } else {
            const cross = this.add.graphics();
            cross
              .lineStyle(9, 0xc29a5d)
              .lineBetween(-65, -33, 65, 33)
              .lineBetween(-65, 33, 65, -33);
            children.push(cross);
          }
          pieceObjects.set(
            piece.id,
            this.add.container(0, 0, children).setScale(field.scale),
          );
        }
      };
      rebuildPieces();
      const shadow = this.add
        .ellipse(0, 0, 88, 23, 0x34271b, 0.28)
        .setDepth(19);
      const actor = this.add
        .image(0, 0, 'lumi', '3-0')
        .setOrigin(0.5, 0.96)
        .setDisplaySize(152 * field.scale, 152 * field.scale);
      const supplyCards = [0, 1, 2].map((index) =>
        this.add
          .container(470 + index * 22, 255 - index * 5, [
            this.add
              .rectangle(0, 0, 60, 64, 0xfff0ce)
              .setStrokeStyle(2, 0xaa7941),
            addImage(0, 0, 'cat-picture').setDisplaySize(54, 54),
          ])
          .setDepth(28 + index),
      );
      const delivered = this.add
        .container(625, 235, [
          this.add
            .rectangle(0, 0, 96, 104, 0xfff0ce)
            .setStrokeStyle(5, 0xaa7941),
          addImage(0, 0, 'cat-picture').setDisplaySize(88, 88),
        ])
        .setDepth(30)
        .setVisible(false);
      const foreground = addImage(600, 400, 'foreground')
        .setDisplaySize(1200, 800)
        .setDepth(1000);
      const keySupplies = [0, 1, 2].map((i) =>
        addImage(360 + i * 90, 250, 'brass-key')
          .setDisplaySize(74, 74)
          .setAngle(-40)
          .setDepth(32),
      );
      const bag = addImage(655, 280, 'travel-bag')
        .setOrigin(0.5, 1)
        .setDisplaySize(148, 148)
        .setDepth(30);
      const appleSupplies = [0, 1, 2].map((i) =>
        addImage(360 + i * 90, 250, 'apple')
          .setDisplaySize(72, 72)
          .setDepth(32),
      );
      const deliveredApple = addImage(680, 234, 'apple')
        .setDisplaySize(56, 56)
        .setDepth(33);
      const eggSupplies = [0, 1, 2].map((i) =>
        addImage(360 + i * 90, 250, 'egg')
          .setDisplaySize(62, 62)
          .setDepth(32),
      );
      const deliveredEgg = addImage(625, 250, 'egg')
        .setDisplaySize(48, 48)
        .setDepth(33);
      const deliveredKey = addImage(655, 238, 'brass-key')
        .setDisplaySize(44, 44)
        .setAngle(-12)
        .setDepth(32);
      // The marker identifies the object, never the correct word tile.
      const referenceRing = this.add
        .ellipse(0, 0, 92, 42)
        .setStrokeStyle(4, 0xffe0a0);
      const referenceLabel = this.add
        .text(0, -76, 'Ключ от двери', {
          fontFamily: 'Georgia, serif',
          fontSize: '28px',
          color: '#fff1d5',
          backgroundColor: '#203f34',
          padding: { x: 10, y: 5 },
        })
        .setOrigin(0.5);
      const referenceArrow = this.add.triangle(
        0,
        -31,
        0,
        0,
        20,
        0,
        10,
        15,
        0xffe0a0,
      );
      const referenceMarker = this.add
        .container(450, 250, [referenceRing, referenceLabel, referenceArrow])
        .setDepth(35)
        .setVisible(false);
      const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
      let lastRevision = -1;
      let lastDefinition = session.getSnapshot().room.definition;
      const contextSprites = Array.from({ length: 6 }, () =>
        this.add.image(0, 0, '__DEFAULT').setDepth(34).setVisible(false),
      );
      const childSprites: {
        sprite: Phaser.GameObjects.Image;
        name: 'nora' | 'younger';
        height: number;
      }[] = [];
      const contextCards = Array.from({ length: 3 }, () =>
        this.add
          .rectangle(0, 0, 116, 100, 0xe7d19e)
          .setStrokeStyle(3, 0x765339)
          .setDepth(33)
          .setVisible(false),
      );
      const contextCaptions = Array.from({ length: 3 }, () =>
        this.add
          .text(0, 0, '', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '21px',
            color: '#fff0ce',
            stroke: '#182b29',
            strokeThickness: 4,
            align: 'center',
            wordWrap: { width: 176 },
          })
          .setOrigin(0.5)
          .setDepth(34)
          .setVisible(false),
      );
      const referenceArt = [
        referenceMarker,
        ...keySupplies,
        ...appleSupplies,
        deliveredKey,
        deliveredApple,
        ...contextSprites,
        ...contextCards,
        ...contextCaptions,
      ];
      const waitingRobot = addImage(1000, 260, 'robot')
        .setDisplaySize(118, 118)
        .setDepth(34)
        .setVisible(false);
      const gardenTikFeet = { x: 1020, y: 480 };
      const tikShadow = this.add
        .ellipse(gardenTikFeet.x, gardenTikFeet.y, 55, 15, 0x171d1b, 0.42)
        .setDepth(14)
        .setVisible(false);
      const marta = addImage(830, 418, 'marta-emotes', '0')
        .setOrigin(0.5, 0.97)
        .setDisplaySize(230, 230)
        .setDepth(34)
        .setVisible(false);
      const nameTags = this.add
        .text(420, 304, '', {
          fontFamily: 'Georgia',
          fontSize: '26px',
          color: '#fff0cc',
          backgroundColor: '#213d37',
          padding: { x: 14, y: 8 },
        })
        .setDepth(35)
        .setOrigin(0.5)
        .setVisible(false);
      const stationLight = this.add
        .circle(1007, 176, 45, 0xffca65, 0.22)
        .setDepth(11)
        .setVisible(false);
      const stationFlame = this.add
        .ellipse(1007, 176, 12, 23, 0xffedab, 0.95)
        .setDepth(12)
        .setVisible(false);
      const propDetails = this.add.graphics().setDepth(35);
      const propShadows = this.add.graphics().setDepth(13);
      let animation: Phaser.Tweens.Tween | undefined;
      let heldWordId: string | undefined;
      let walkPose: WalkPose = 0;
      let wasCarryingLamp = false;
      let grabbedAt = -gripRaiseDuration;
      let clock = 0,
        quietSince = 0,
        celebrateUntil = 0,
        thinkUntil = 0,
        glowSince = -10000;
      let previousFrame: ReturnType<typeof frameFeedback> = 'empty';
      const setPose = (direction: Direction, pose: WalkPose) => {
        const row = rows[direction];
        walkPose = pose;
        actor
          .setTexture('lumi', `${row}-${pose}`)
          .setCrop()
          .setOrigin(0.5, lumiBaselines[row]?.[pose] ?? 0.94)
          .setDisplaySize(152 * field.scale, 152 * field.scale);
      };
      const gripSize = () => Math.min(152 * field.scale, field.height * 0.96);
      const setGripPose = (direction: Direction, phase: number) => {
        const frame = `${rows[direction]}-${phase}`;
        if (actor.texture.key === 'lumi-grab' && actor.frame.name === frame)
          return;
        const size = gripSize();
        actor
          .setTexture('lumi-grab', frame)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(size, size);
        // The near tab hides Lumi's boots while the gloves overlap its edge.
        if (direction === 'down') actor.setCrop(0, 0, gripFrameSize, 134);
        else actor.setCrop();
      };
      const actorTarget = (state: PuzzleState): Position => {
        const pos = world(state);
        if (!heldWordId) return { x: pos.x, y: pos.y + 43 * field.scale };
        const direction = state.facing;
        const size = gripSize();
        const edgeX = field.width * 0.53;
        const edgeY = field.height - 50 * field.scale;
        const contact = gloveContact[direction];
        return {
          x:
            pos.x +
            (direction === 'left'
              ? -edgeX
              : direction === 'right'
                ? edgeX
                : 0) +
            (0.5 - contact.x) * size,
          y:
            pos.y +
            (direction === 'up' ? -edgeY : direction === 'down' ? edgeY : 0) +
            (0.5 - contact.y) * size,
        };
      };
      const lampOnGround = (position: Position) => {
        const { x, y } = world(position);
        return { x, y: fenceBaseline(y) - routeLamp.displayHeight * 0.91 };
      };
      const placeActor = (
        x: number,
        y: number,
        direction: Direction,
        lift = 1,
      ) => {
        const front = heldWordId && direction === 'down';
        const depth = front
          ? y + 50 * field.scale + 0.14 * gripSize() + 6
          : y + (heldWordId ? 43 * field.scale : 0);
        actor.setPosition(x, y).setDepth(depth);
        shadow
          .setPosition(
            x,
            y +
              (heldWordId ? (front ? 0 : 0.39 * gripSize()) : -5 * field.scale),
          )
          .setScale(field.scale);
        const state = session.getSnapshot().room;
        const pickup = state.definition.liveRoute?.pickup;
        if (!pickup || !state.deliveredItem || state.completed) return;
        const pose = walkPose;
        // Keep both hands on the word. The lantern hangs off the belt during
        // the grip and is back in Lumi's hand as soon as the word is released.
        const [u, v] =
          heldWordId || pose === 3
            ? [direction === 'right' ? 0.32 : 0.7, 0.67]
            : lampHands[rows[direction]][pose];
        const handX = x + (u - actor.originX) * actor.displayWidth;
        const handY = y + (v - actor.originY) * actor.displayHeight;
        const ground = lampOnGround(pickup);
        routeLamp
          .setPosition(
            Phaser.Math.Linear(ground.x, handX, lift),
            Phaser.Math.Linear(ground.y, handY, lift),
          )
          .setDepth(depth + 1)
          .setVisible(true);
      };
      const settle = () => {
        animation?.stop();
        animation = undefined;
        const state = session.getSnapshot().room;
        const pos = actorTarget(state);
        if (heldWordId)
          setGripPose(
            state.facing,
            clock - grabbedAt < gripRaiseDuration ? 0 : 1,
          );
        else setPose(state.facing, 0);
        placeActor(pos.x, pos.y, state.facing);
        for (const piece of state.pieces) {
          const p = world(piece);
          pieceObjects
            .get(piece.id)
            ?.setPosition(p.x, p.y)
            .setDepth(p.y + 5);
        }
      };
      const onMotion = () => {
        if (motion.matches) {
          celebrateUntil = 0;
          thinkUntil = 0;
          settle();
        }
      };
      motion.addEventListener('change', onMotion);
      const render = () => {
        if (!canRender()) return;
        const snapshot = session.getSnapshot();
        const state = snapshot.room;
        const station = Boolean(state.definition.message);
        const garden = state.definition.setting;
        marta.setVisible(station && !garden);

        parent.dataset.martaVisible = String(marta.visible);
        backdrop.setTint(station ? 0x244250 : 0xffffff);
        tikShadow.setVisible(Boolean(garden));
        waitingRobot.setPosition(
          garden ? gardenTikFeet.x : 1000,
          garden ? gardenTikFeet.y : station ? 418 : 260,
        );
        const descriptions =
          state.definition.message?.intent === 'describe-self' ||
          Boolean(state.definition.message?.subject) ||
          Boolean(state.definition.message?.intent.endsWith('-recipient'));
        const tags =
          descriptions && state.definition.message
            ? (['lumi', 'marta', 'tik'] as const).map((id) => {
                const person = state.definition.message!.people[id];
                const message = state.messages.find(
                  (item) =>
                    (item.subject ??
                      (/^You(?: |'re )/.test(item.text)
                        ? item.recipient
                        : item.speaker)) === id,
                );
                const description = message?.text.replace(
                  /^(I am|You are|He is|She is|I'm|You're|He's|She's) /,
                  '',
                );
                return description && description !== person.name
                  ? `${person.name}: ${description}`
                  : person.name;
              })
            : state.messages.map((message) =>
                message.text.replace(/^(I am|I'm) /, ''),
              );
        nameTags
          .setFontSize(descriptions ? 20 : 26)
          .setText(tags.join(descriptions ? '\n' : '   ·   '))
          .setVisible(
            station &&
              !garden &&
              state.definition.message?.intent !== 'describe-object' &&
              state.definition.message?.intent !== 'label-group' &&
              state.definition.message?.intent !== 'exchange' &&
              (descriptions || state.messages.length > 0),
          );
        const stationLit =
          station &&
          !garden &&
          (state.messages.length >= 2 ||
            snapshot.completedEpisodes.includes('chapter-02-01'));
        stationLight.setVisible(stationLit);
        stationFlame.setVisible(stationLit);
        cat.setVisible(!station);
        if (state.definition !== lastDefinition) {
          animation?.stop();
          animation = undefined;
          lastDefinition = state.definition;
          lastRevision = -1;
          heldWordId = undefined;
          signalAt = undefined;
          rebuildBoard();
          rebuildPieces();
        }
        if (!state.completed) signalAt = undefined;
        else if (
          state.definition.openSceneryOnSuccess &&
          state.feedback === 'success' &&
          lastRevision >= 0 &&
          signalAt === undefined
        )
          signalAt = clock;
        const grabbedWord =
          state.grab && state.grab !== 'choose' ? state.grab.wordId : undefined;
        if (grabbedWord && grabbedWord !== heldWordId) grabbedAt = clock;
        heldWordId = grabbedWord;
        gripGlow.clear();
        const targets = grabTargets(state);
        for (const { position } of targets) {
          const point = world(position);
          const width = field.width - 8 * field.scale;
          const height = field.height - 8 * field.scale;
          const x = point.x - width / 2;
          const y = point.y - height / 2;
          gripGlow
            .fillStyle(0xffd98c, 0.13)
            .fillRoundedRect(x, y, width, height, 8)
            .lineStyle(2.5 * field.scale, 0xffd98c, 0.86)
            .strokeRoundedRect(x, y, width, height, 8);
        }
        for (const [id, body] of wordBodies)
          body.setStrokeStyle(
            id === heldWordId ? 6 : 4,
            id === heldWordId ? 0xffd98c : 0xb7894a,
          );
        grid.setVisible(snapshot.view.grid);
        parent.dataset.setting = garden ?? (station ? 'station' : 'workshop');
        parent.dataset.levelId = state.definition.id;
        parent.dataset.stage = String(state.stage);
        beacon.setVisible(snapshot.view.beacon);
        foreground.setVisible(snapshot.view.foreground && !station);
        routeGates.forEach((gate) => gate.setVisible(false));
        routeBox.setVisible(false);
        signalTarget.clear();
        const route = state.definition.liveRoute;
        routeLamp.setVisible(Boolean(route?.pickup));
        if (route) {
          for (const [index, device] of route.devices.entries()) {
            const { x, y } = world(device.position);
            const open = deviceOpen(device, state.pieces);
            if (device.passage) {
              const gate = routeGates[index];
              if (gate)
                placeFence(gate, x, y)
                  .setTexture(open ? 'picket-gate-open' : 'picket-gate-closed')
                  .setVisible(true);
            } else {
              const height = field.height * (open ? 0.92 : 0.68);
              routeBox
                .setTexture(open ? 'signal-reflector' : 'cargo-crate')
                .setPosition(x, fenceBaseline(y))
                .setVisible(true);
              routeBox.setDisplaySize(
                (height * routeBox.width) / routeBox.height,
                height,
              );
            }
          }
          if (
            !state.completed &&
            signalPathOpen(state.definition, state.pieces)
          ) {
            const { x, y } = world(route.exit);
            const rimTop = routeBox.getTopCenter().y;
            signalTarget
              .lineStyle(3, 0xffe3a8)
              .strokeRoundedRect(
                x - field.width * 0.44,
                y - field.height * 0.44,
                field.width * 0.88,
                field.height * 0.88,
                7,
              )
              .fillStyle(0xffe3a8)
              .fillTriangle(
                x - 9,
                rimTop - 15,
                x + 9,
                rimTop - 15,
                x,
                rimTop - 4,
              );
          }
          if (route.pickup) {
            const height = field.height * 0.54;
            routeLamp.setDisplaySize(
              (height * routeLamp.width) / routeLamp.height,
              height,
            );
            if (!state.deliveredItem || state.completed) {
              const { x, y } = lampOnGround(
                state.completed ? route.exit : route.pickup,
              );
              routeLamp
                .setPosition(x + (state.completed ? field.width * 0.23 : 0), y)
                .setDepth(17);
            }
          }
        }
        delivered.setVisible(state.episode === 'cat' && state.deliveredItem);
        supplyCards.forEach((card, i) =>
          card.setVisible(
            state.episode === 'cat' && (i !== 2 || !state.deliveredItem),
          ),
        );
        const reference = state.reference;
        const indicated = reference?.objects.find(
          (object) => object.id === reference.indicatedId,
        );
        const referenceDelivered = indicated?.location === 'bag';
        referenceMarker.setVisible(Boolean(indicated));
        referenceRing.setVisible(indicated?.display !== 'record');
        referenceLabel.setVisible(!station && indicated?.display !== 'record');
        referenceArrow.setPosition(0, -31).setAngle(0);
        if (reference && indicated) {
          // Object captions sit below the props, clear of the DOM message header.
          referenceLabel.setY(station ? 78 : -76);
          referenceLabel.setText(
            state.definition.reference?.markerLabel ?? 'Указанный предмет',
          );
          const index = reference.objects.findIndex(
            (object) => object.id === indicated.id,
          );
          referenceMarker.setPosition(
            referenceDelivered
              ? indicated.noun === 'apple'
                ? 680
                : 655
              : 360 + index * 90,
            referenceDelivered ? (indicated.noun === 'apple' ? 234 : 238) : 250,
          );
        }
        parent.dataset.referenceTarget = indicated?.id ?? '';
        parent.dataset.referenceLocation = indicated?.location ?? '';
        parent.dataset.referenceNoun = indicated?.noun ?? '';
        parent.dataset.referenceCard = String(indicated?.display === 'card');
        keySupplies.forEach((key, i) =>
          key.setVisible(
            episodes[state.episode].noun === 'key' &&
              (reference
                ? reference.objects[i]?.location === 'table'
                : i !== 2 || !state.deliveredItem),
          ),
        );
        appleSupplies.forEach((apple, i) =>
          apple
            .setTexture(
              textureOrDefault(
                reference?.objects[i]?.color === 'green'
                  ? 'apple-green'
                  : 'apple',
              ),
            )
            .setVisible(
              episodes[state.episode].noun === 'apple' &&
                (reference
                  ? reference.objects[i]?.location === 'table'
                  : i !== 2 || !state.deliveredItem),
            ),
        );
        bag.setVisible(state.episode !== 'cat' && !station);
        eggSupplies.forEach((egg, i) =>
          egg.setVisible(
            state.episode === 'egg' && (i !== 2 || !state.deliveredItem),
          ),
        );
        deliveredEgg.setVisible(state.episode === 'egg' && state.deliveredItem);
        deliveredKey.setVisible(
          state.episode === 'apple' ||
            state.episode === 'egg' ||
            state.episode === 'choiceApple' ||
            state.episode === 'theApple' ||
            (episodes[state.episode].noun === 'key' &&
              (reference ? referenceDelivered : state.deliveredItem)),
        );
        deliveredApple
          .setTexture(
            textureOrDefault(
              indicated?.noun === 'apple' && indicated.color === 'green'
                ? 'apple-green'
                : 'apple',
            ),
          )
          .setVisible(
            state.episode === 'egg' ||
              (episodes[state.episode].noun === 'apple' &&
                (reference ? referenceDelivered : state.deliveredItem)),
          );
        const authored = state.definition.presentation;
        waitingRobot.setVisible(
          station ||
            state.inventory.some(
              (object) =>
                object.noun === 'robot' &&
                object.location === 'door' &&
                !reference?.objects.some((current) => current.id === object.id),
            ),
        );
        childSprites.length = 0;
        propDetails.clear();
        propShadows.clear();
        parent.dataset.recordIllustrations = '';
        contextSprites.forEach((sprite) =>
          sprite.setVisible(false).setOrigin(0.5).setAngle(0).clearTint(),
        );
        contextCards.forEach((card) =>
          card.setVisible(false).setFillStyle(0xe7d19e, 1),
        );
        contextCaptions.forEach((caption) => caption.setVisible(false));
        referenceRing.setSize(92, 42);
        referenceMarker.setDepth(35);
        if (authored && reference) {
          [
            ...keySupplies,
            ...appleSupplies,
            ...eggSupplies,
            ...supplyCards,
            deliveredKey,
            deliveredApple,
            deliveredEgg,
            delivered,
          ].forEach((object) => object.setVisible(false));
          const objectPosition = (index: number, location: string) =>
            location === 'selected'
              ? { x: 610, y: 305 }
              : location === 'bag'
                ? { x: 680, y: 234 }
                : location === 'door'
                  ? { x: 1000, y: 260 }
                  : station
                    ? { x: 330 + index * 210, y: 300 }
                    : { x: 360 + index * 90, y: 250 };
          reference.objects.forEach((object, index) => {
            const sprite = contextSprites[index * 2];
            if (!sprite) return;
            if (object.noun === 'waymark') {
              // Point to the two arrows already painted on the garden sign.
              if (object.id === reference.indicatedId) {
                referenceMarker.setPosition(619, 191);
                referenceRing.setVisible(false);
                referenceArrow.setPosition(0, 0).setAngle(90);
              }
              return;
            }
            if (object.id === 'near-boxes' || object.id === 'far-boxes') {
              const far = object.id === 'far-boxes';
              const carried = object.location === 'selected';
              const floor = far
                ? { x: 753, y: 418, size: 62 }
                : carried
                  ? { x: 960, y: 552, size: 76 }
                  : { x: 803, y: 670, size: 76 };
              const { x, y, size } = floor;
              for (const side of [-1, 1]) {
                const crate = contextSprites[index * 2 + (side + 1) / 2]!;
                const center = x + (side * size) / 2;
                const base = y - side * 3;
                propShadows
                  .fillStyle(0x171d1b, 0.4)
                  .fillEllipse(center, base, size * 0.86, size * 0.2);
                crate
                  .setTexture('cargo-crate')
                  // The painted base ends above the transparent frame edge.
                  .setOrigin(0.5, 0.87)
                  .setPosition(center, base)
                  .setDisplaySize(size, size)
                  .setDepth(14)
                  .setVisible(true);
                if (far) crate.setTint(0xb9af8e);
              }
              if (object.id === reference.indicatedId) {
                referenceRing.setSize(size * 2, size * 0.76);
                referenceMarker.setPosition(x, y - size * 0.48).setDepth(17);
              }
              return;
            }
            const onTerrace =
              garden === 'terrace' &&
              (object.noun === 'box' || object.noun === 'wheel');
            const pos = onTerrace
              ? { x: 846 + index * 75, y: 424 - index * 6 }
              : objectPosition(index, object.location);
            if (object.display === 'record') {
              const exchange = state.definition.message?.exchange;
              const baggage =
                object.id === 'departure-baggage' && exchange
                  ? {
                      ready: exchange.ready,
                      unknown: exchange.act === 'question' && !state.completed,
                    }
                  : undefined;
              const pictures = stationIllustrations(object, baggage);
              pictures.forEach((picture, item) => {
                const image = contextSprites[index * 2 + item]!;
                image
                  .setTexture(picture.texture, picture.frame)
                  .setOrigin(0.5, 1)
                  .setDepth(34)
                  .setPosition(
                    pos.x +
                      (pictures.length === 2 ? (item === 0 ? -43 : 43) : 0),
                    pos.y + 55,
                  )
                  .setVisible(true);
                const frame = image.frame;
                const height =
                  pictures.length === 2 && picture.texture !== 'marta-emotes'
                    ? Math.min(
                        picture.height,
                        (82 * frame.height) / frame.width,
                      )
                    : Math.min(
                        picture.height,
                        (166 * frame.height) / frame.width,
                      );
                image.setDisplaySize(
                  (height * frame.width) / frame.height,
                  height,
                );
                if (picture.child)
                  childSprites.push({
                    sprite: image,
                    name: picture.child,
                    height,
                  });
                if (baggage?.unknown) image.setTint(0x777568);
              });
              contextCaptions[index]
                ?.setText(
                  baggage
                    ? baggage.unknown
                      ? 'Собран ли багаж?'
                      : baggage.ready
                        ? 'Багаж собран'
                        : 'Багаж не собран'
                    : (object.caption ?? object.label),
                )
                .setPosition(pos.x, pos.y + 79)
                .setFontSize(18)
                .setVisible(!station);
              parent.dataset.recordIllustrations +=
                pictures.map((p) => p.texture).join(',') + ';';
              if (object.id === reference.indicatedId)
                referenceMarker.setPosition(pos.x, pos.y - 65);
              return;
            }
            if (object.display === 'card')
              contextCards[index]
                ?.setSize(116, 100)
                .setStrokeStyle(3, 0x765339)
                .setPosition(pos.x, pos.y)
                .setVisible(true);
            const texture = propTexture(object.noun);
            const size =
              texture === 'robot'
                ? 118
                : object.noun === 'umbrella'
                  ? 104
                  : object.id === 'wheel-key'
                    ? 98
                    : texture === 'book'
                      ? 86
                      : 74;
            const imageTexture = this.textures.get(texture).get();
            const ratio = ['wheel', 'map', 'lamp', 'note'].includes(texture)
              ? imageTexture.width / imageTexture.height
              : 1;
            const pairOffset = station ? 36 : 18;
            const spriteWidth = size * Math.min(ratio, 1);
            const spriteHeight = size / Math.max(ratio, 1);
            const originY = onTerrace
              ? object.noun === 'box'
                ? 0.87
                : 0.98
              : 0.5;
            sprite
              .setTexture(texture)
              .setOrigin(0.5, originY)
              .setDisplaySize(spriteWidth, spriteHeight)
              .setPosition(pos.x - (object.count === 2 ? pairOffset : 0), pos.y)
              .setAngle(texture === 'brass-key' ? -40 : 0)
              .setDepth(34)
              .setVisible(true);
            if (object.id === 'old-tags') sprite.setTint(0xb9af8e);
            if (object.id === 'new-map') sprite.setTint(0xe4eef1);
            if (object.detail === 'drops' || object.detail === 'wet-wheel') {
              propDetails.fillStyle(0xb9e3ee, 0.95);
              for (const [dx, dy] of [
                [-22, 26],
                [16, 31],
                [27, 13],
              ] as const)
                propDetails.fillEllipse(
                  pos.x + dx,
                  pos.y + (0.5 - originY) * spriteHeight + dy,
                  5,
                  10,
                );
            }
            if (object.detail === 'wheel' || object.detail === 'wet-wheel') {
              // The stamp sits on the brass at the neck of the key's bow.
              const stamp = Phaser.Math.Rotate(
                { x: -0.072 * size, y: -0.164 * size },
                sprite.rotation,
              );
              const x = sprite.x + stamp.x;
              const y = sprite.y + stamp.y;
              propDetails
                .lineStyle(1.25, 0xd4a454)
                .strokeCircle(x + 0.8, y + 0.8, 5);
              propDetails.lineStyle(1.65, 0x553417).strokeCircle(x, y, 5);
              propDetails.lineBetween(x - 4, y, x + 4, y);
              propDetails.lineBetween(x, y - 4, x, y + 4);
              if (object.id === reference.indicatedId)
                referenceRing.setSize(118, 48);
            }
            if (object.detail === 'knot')
              propDetails
                .fillStyle(0xf0c383)
                .fillCircle(pos.x + 16, pos.y + 26, 5);
            if (object.detail === 'seam') {
              propDetails.lineStyle(2, 0xffcd88);
              for (const dx of [-9, -3, 3, 9])
                propDetails.lineBetween(
                  pos.x + dx,
                  pos.y + 14,
                  pos.x + dx + 3,
                  pos.y + 11,
                );
            }
            const second = contextSprites[index * 2 + 1]!;
            if (object.count === 2)
              second
                .setTexture(texture)
                .setOrigin(0.5, originY)
                .setDisplaySize(size, size)
                .setPosition(pos.x + pairOffset, pos.y - 5)
                .setAngle(0)
                .setDepth(34)
                .setVisible(true);
            if (onTerrace)
              for (const prop of object.count === 2
                ? [sprite, second]
                : [sprite])
                propShadows
                  .fillStyle(0x171d1b, 0.44)
                  .fillEllipse(prop.x, prop.y, prop.displayWidth * 0.77, 12);
            if (object.id === reference.indicatedId) {
              if (onTerrace && object.count === 2)
                referenceRing.setSize(size + pairOffset * 2, 42);
              referenceMarker.setPosition(
                pos.x,
                pos.y + (0.5 - originY) * spriteHeight,
              );
            }
          });
        }
        if (state.revision !== lastRevision) {
          const initial = lastRevision < 0;
          const pickedUpLamp =
            !initial &&
            Boolean(route?.pickup) &&
            state.deliveredItem &&
            !wasCarryingLamp;
          wasCarryingLamp = Boolean(route?.pickup && state.deliveredItem);
          quietSince = clock;
          if (!initial && state.feedback === 'success')
            celebrateUntil = clock + 1400;
          if (
            !initial &&
            [
              'context',
              'article',
              'agreement',
              'order',
              'mismatch',
              'hint',
            ].includes(state.feedback)
          )
            thinkUntil = clock + 1500;
          if (['undo', 'reset'].includes(state.feedback)) {
            celebrateUntil = 0;
            thinkUntil = 0;
          }
          lastRevision = state.revision;
          animation?.stop();
          animation = undefined;
          const target = actorTarget(state);
          const carrying = state.feedback === 'carry';
          const moving =
            !initial &&
            !motion.matches &&
            snapshot.view.animations &&
            !snapshot.view.reducedMotion &&
            !snapshot.paused &&
            (state.feedback === 'move' ||
              state.feedback === 'push' ||
              carrying);
          if (moving) {
            if (carrying) setGripPose(state.facing, 1);
            const start = { x: actor.x, y: actor.y };
            const lampLift = (t: number) =>
              pickedUpLamp ? Phaser.Math.Clamp((t - 0.45) / 0.55, 0, 1) : 1;
            placeActor(start.x, start.y, state.facing, lampLift(0));
            const pieces = state.pieces.map((piece) => {
              const object = pieceObjects.get(piece.id)!;
              return {
                object,
                from: { x: object.x, y: object.y },
                to: world(piece),
              };
            });
            const progress = { value: 0 };
            animation = this.tweens.add({
              targets: progress,
              value: 1,
              duration: 240,
              ease: 'Sine.easeInOut',
              onUpdate: () => {
                const t = progress.value;
                if (!carrying) {
                  const pose =
                    state.feedback === 'push'
                      ? t < 0.9
                        ? 3
                        : 0
                      : t < 0.45
                        ? 1
                        : t < 0.9
                          ? 2
                          : 0;
                  setPose(state.facing, pose);
                }
                placeActor(
                  Phaser.Math.Linear(start.x, target.x, t),
                  Phaser.Math.Linear(start.y, target.y, t),
                  state.facing,
                  lampLift(t),
                );
                for (const p of pieces)
                  p.object
                    .setPosition(
                      Phaser.Math.Linear(p.from.x, p.to.x, t),
                      Phaser.Math.Linear(p.from.y, p.to.y, t),
                    )
                    .setDepth(p.object.y + 5);
              },
              onComplete: settle,
            });
          } else settle();
        }
        if (snapshot.sceneSuspended) {
          celebrateUntil = 0;
          thinkUntil = 0;
          quietSince = clock;
          grabbedAt = clock - gripRaiseDuration;
          settle();
          // Synchronize immediately: ScenePlugin queues pause/resume until the
          // next frame, which can invert rapid React overlay transitions.
          if (this.sys.isActive()) this.sys.pause();
        } else if (this.sys.isPaused()) this.sys.resume();
        present(0, 0);
        // Some lessons identify a specific object above the grid.
        framingTop =
          indicated?.noun === 'waymark'
            ? waymarkTop
            : reference
              ? Math.min(
                  field.top,
                  ...referenceArt
                    .filter((object) => object.visible)
                    .map((object) => object.getBounds().top),
                )
              : field.top;
        layout();
      };
      const present = (_time: number, delta: number) => {
        if (!canRender()) return;
        const snapshot = session.getSnapshot(),
          state = snapshot.room;
        const motionEnabled =
          snapshot.view.animations &&
          !snapshot.view.reducedMotion &&
          !motion.matches;
        const animated = motionEnabled && !snapshot.sceneSuspended;
        if (animated) clock += Math.min(delta, 100);
        const signalElapsed =
          motionEnabled && signalAt !== undefined ? clock - signalAt : Infinity;
        const sceneryKey = sceneryTexture(
          state.definition,
          state.completed && signalElapsed >= 1050,
        );
        if (scenery.texture.key !== sceneryKey)
          scenery.setTexture(sceneryKey, '__BASE').setDisplaySize(1200, 800);
        if (parent.dataset.scenery !== sceneryKey)
          parent.dataset.scenery = sceneryKey;
        const showSecondArrow =
          state.episode === 'chapter-03-15' && sceneryKey === 'east-gate';
        if (showSecondArrow && !secondArrow.visible)
          secondArrow
            .setTexture('lit-gate', '__BASE')
            .setDisplaySize(1200, 800)
            .setCrop(492, 184, 125, 43);
        secondArrow.setVisible(showSecondArrow);
        millSignal.clear();
        const pulse = [200, 700].reduce(
          (light, peak) =>
            Math.max(light, 1 - Math.abs(signalElapsed - peak) / 140),
          0,
        );
        if (pulse > 0) {
          millSignal.fillStyle(0xf6b854, 0.18 * pulse).fillCircle(670, 217, 19);
          millSignal.fillStyle(0xffd983, 0.5 * pulse).fillCircle(670, 217, 9);
          millSignal.fillStyle(0xfff3c7, pulse).fillCircle(670, 217, 4);
        }
        for (const { sprite, name, height } of childSprites) {
          const index = childFrame(name, clock, animated);
          const frame = childAtlas[name][index]!;
          const cellX = (index % 2) * 512;
          sprite
            .setFrame(String(index))
            .setOrigin((cellX + 256 - frame.x) / frame.width, 1)
            .setDisplaySize((height * frame.width) / frame.height, height);
          parent.dataset[name + 'Frame'] = String(index);
        }
        if (state.definition.message) {
          const speaker = parent.dataset.speaker;
          const mouth = animated ? getMouth() : 'rest';
          const martaFrame = stationFrame(
            'marta',
            clock,
            animated,
            speaker === 'marta' ? mouth : 'rest',
          );
          const tikFrame = stationFrame(
            'tik',
            clock + 900,
            animated,
            speaker === 'tik' ? mouth : 'rest',
          );
          // Feet stay planted. Only the upper silhouette gently breathes.
          const breath = animated ? Math.sin(clock / 850) : 0;
          if (!state.definition.setting)
            marta
              .setFrame(String(martaFrame))
              .setDisplaySize(230, 230 + breath * 1.4);
          waitingRobot
            .setTexture('tik-emotes', String(tikFrame))
            .setOrigin(0.5, 0.945)
            .setDisplaySize(118, 118 + breath * 0.8);
          parent.dataset.martaFrame = String(martaFrame);
          parent.dataset.tikFrame = String(tikFrame);
        } else {
          waitingRobot
            .setTexture(textureOrDefault('robot'))
            .setOrigin(0.5)
            .setPosition(1000, 260)
            .setDisplaySize(118, 118);
          parent.dataset.martaFrame = '0';
          parent.dataset.tikFrame = '0';
        }
        const status = frameFeedback(state);
        if (status !== previousFrame) {
          glowSince = clock;
          previousFrame = status;
        }
        parent.dataset.frameFeedback = status;
        frameGlow.clear();
        frameLabel.setVisible(status !== 'empty' && !animation);
        if (status !== 'empty' && !animation) {
          const first = world(state.definition.slots[0]!),
            last = world(state.definition.slots.at(-1)!);
          frameLabel
            .setText(
              status === 'success'
                ? state.definition.liveRoute
                  ? state.definition.liveRoute.kind === 'waymark'
                    ? '✓ Фонарь доставлен'
                    : '✓ Сигнал отправлен'
                  : state.definition.message
                    ? state.definition.message.exchange
                      ? state.definition.message.exchange.act === 'question'
                        ? '✓ Ответ получен'
                        : '✓ Сообщение записано'
                      : state.definition.message.intent === 'label-group'
                        ? '✓ Запись подписана'
                        : state.definition.message.intent === 'describe-object'
                          ? '✓ Описание записано'
                          : state.definition.message.subject
                            ? '✓ Сообщение записано'
                            : state.definition.message.intent.endsWith(
                                  '-recipient',
                                )
                              ? '✓ Обращение записано'
                              : state.definition.message.intent ===
                                  'describe-self'
                                ? '✓ Описание записано'
                                : state.definition.message.intent ===
                                    'label-context'
                                  ? state.definition.message.question
                                    ? '✓ Ответ получен'
                                    : '✓ Сообщение передано'
                                  : '✓ Имя записано'
                    : '✓ Просьба выполнена'
                : 'Фраза собрана · проверь смысл',
            )
            .setPosition((first.x + last.x) / 2, first.y - field.height / 2 - 8)
            .setFontSize(21 * Math.max(0.8, field.scale));
          const pulse = animated
            ? Math.max(0, 1 - (clock - glowSince) / 800)
            : 0;
          for (const slot of state.definition.slots) {
            const p = world(slot);
            frameGlow
              .lineStyle(
                6 + pulse * 3,
                status === 'success' ? 0xffd483 : 0xb1e7d3,
                0.9,
              )
              .strokeRoundedRect(
                p.x - field.width / 2 - 4 - pulse * 5,
                p.y - field.height / 2 - 2 - pulse * 5,
                field.width + 8 + pulse * 10,
                field.height + 4 + pulse * 10,
                16,
              );
          }
        }
        if (heldWordId) {
          const raising =
            animated && !animation && clock - grabbedAt < gripRaiseDuration;
          setGripPose(state.facing, raising ? 0 : 1);
          parent.dataset.lumiMood = raising ? 'grab-raise' : 'grab';
        } else if (
          state.definition.liveRoute?.pickup &&
          state.deliveredItem &&
          !state.completed
        ) {
          parent.dataset.lumiMood = 'lantern';
        } else if (animated && !animation) {
          let index: number | null = null;
          let mood = 'rest';
          if (clock < celebrateUntil) {
            index =
              8 +
              Math.min(3, Math.floor((1400 - celebrateUntil + clock) / 350));
            mood = 'joy';
          } else if (
            clock < thinkUntil ||
            (clock - quietSince > 14000 && (clock - quietSince) % 16000 < 1700)
          ) {
            index = 4 + (Math.floor(clock / 400) % 4);
            mood = 'thinking';
          } else if (clock - quietSince > 3500) {
            const t = (clock - quietSince) % 6000;
            index = t < 4500 ? 0 : t < 5000 ? 1 : t < 5200 ? 2 : 3;
            mood = 'idle';
          }
          if (index !== null)
            setEmote(actor, 'lumi-emotes', index, 156 * field.scale);
          else if (actor.texture.key !== 'lumi') setPose(state.facing, 0);
          parent.dataset.lumiMood = mood;
        } else if (!animated && !animation) {
          setPose(state.facing, 0);
          parent.dataset.lumiMood = 'still';
        }
        const catTime = clock % 6200;
        const catDialogue =
          !state.definition.message && parent.dataset.speaker === 'cat';
        const catMouth = animated && catDialogue ? getMouth() : 'rest';
        const catFrame = !animated
          ? 0
          : catDialogue
            ? catMouth === 'open'
              ? 5
              : catMouth === 'closed'
                ? 4
                : 0
            : clock < celebrateUntil
              ? 4 +
                Math.min(3, Math.floor((1400 - celebrateUntil + clock) / 350))
              : catTime < 4700
                ? 0
                : catTime < 4900
                  ? 1
                  : catTime < 5100
                    ? 2
                    : catTime < 5800
                      ? 3
                      : 0;
        if (!state.definition.message)
          setEmote(cat, 'cat-emotes', catFrame, 220);
        parent.dataset.catFrame = String(catFrame);
        parent.dataset.catMouth = catMouth;
      };
      this.events.on(Phaser.Scenes.Events.UPDATE, present);
      const off = session.subscribe(render);
      this.events.once(Phaser.Scenes.Events.CREATE, render);
      render();
      return () => {
        this.scale.off(Phaser.Scale.Events.RESIZE, layout);
        this.game.events.off('room-layout', layout);
        off();
        this.events.off(Phaser.Scenes.Events.UPDATE, present);
        this.events.off(Phaser.Scenes.Events.CREATE, render);
        motion.removeEventListener('change', onMotion);
        animation?.stop();
      };
    }
  }
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: parent.clientWidth,
    height: parent.clientHeight,
    backgroundColor: '#30483e',
    pixelArt: false,
    antialias: true,
    scale: { mode: Phaser.Scale.RESIZE },
    scene: [WorkshopScene],
    input: { keyboard: false },
    audio: { noAudio: true },
    banner: false,
  });
  return {
    game,
    retry: () => retryScene?.(),
    setActive: (visible: boolean) => {
      active = visible;
      syncActivity?.();
    },
    destroy: () => {
      cancelScene?.();
      game.destroy(true);
    },
  };
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { DataConnection } from 'peerjs';
import {
  ASSETS,
  BOARD_TILE_COUNT,
  BOARD_TILES,
  CHARACTER_LIST,
  DRAMA_CARDS,
  JAIL_TILE_ID,
  REZEKI_CARDS,
  TRAP_CATALOG,
  TRAP_TYPES,
} from './data/gameData';
import {
  ActiveModal,
  CardDefinition,
  ChatMessage,
  FloatingDelta,
  FlyingThrow,
  GameLogEntry,
  GamePhase,
  Player,
  PropertyState,
  ThrowablePropType,
  TileDefinition,
  TrapOnBoard,
  TrapType,
} from './types/game';
import { formatCompactRupiah, formatRupiah } from './utils/format';
import { soundEngine } from './utils/sound';
import { preloadTransparentSprites } from './utils/chromaKey';
import {
  ClientActionPayload,
  createPeerInstance,
  generateRoomCode,
  getHostPeerId,
  OnlineLobbyMember,
  PeerPacket,
  safeSend,
  SyncedGameEvent,
  SyncedGameState,
} from './utils/multiplayer';
import {
  LobbyScreen,
  OnlineSessionInfo,
  PlayerSetupConfig,
} from './components/LobbyScreen';
import { GameBoard } from './components/GameBoard';
import { PlayerSidebar } from './components/PlayerSidebar';
import { CardModal } from './components/CardModal';
import { VictoryModal } from './components/VictoryModal';
import { THROW_PROPS, ThrowPropsOverlay } from './components/ThrowPropsLayer';
import { GameMenuModal, GameMenuTab } from './components/GameMenuModal';
import { QuickThrowModal } from './components/QuickThrowModal';
import { LiveChatPanel } from './components/LiveChatPanel';
import { SpriteAnimator } from './components/SpriteAnimator';
import {
  Volume2,
  VolumeX,
  Home,
  Wifi,
  Maximize2,
  Minimize2,
  Menu,
  Send,
  ShieldAlert,
} from 'lucide-react';

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createInitialProperties(): Record<number, PropertyState> {
  const map: Record<number, PropertyState> = {};
  BOARD_TILES.forEach((tile) => {
    if (tile.kind === 'property' || tile.kind === 'utility') {
      map[tile.id] = { ownerId: null, level: 1 };
    }
  });
  return map;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function detectNonLaptopDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const hasCoarsePointer =
    window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  const uaMobile =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Tablet/i.test(
      navigator.userAgent
    );
  const smallTouch =
    window.innerWidth < 1024 &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  return hasCoarsePointer || uaMobile || smallTouch;
}

function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return document.fullscreenElement || doc.webkitFullscreenElement || null;
}

function supportsFullscreenApi(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
}

const INITIAL_ONLINE_STATE: OnlineSessionInfo = {
  role: null,
  roomCode: '',
  status: 'idle',
  members: [],
  localPlayerId: null,
};

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('LOBBY');
  const [players, setPlayers] = useState<Player[]>([]);
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState<number>(0);
  const [properties, setProperties] = useState<Record<number, PropertyState>>(
    createInitialProperties
  );
  const [trapsOnBoard, setTrapsOnBoard] = useState<TrapOnBoard[]>([]);
  const [centerPot, setCenterPot] = useState<number>(0);
  const [dice, setDice] = useState<[number, number]>([1, 1]);
  const [isRolling, setIsRolling] = useState<boolean>(false);
  const [isAnimatingTurn, setIsAnimatingTurn] = useState<boolean>(false);
  const [canRoll, setCanRoll] = useState<boolean>(true);
  const [doublesCount, setDoublesCount] = useState<number>(0);
  const [doublesPending, setDoublesPending] = useState<boolean>(false);
  const [placingTrapType, setPlacingTrapType] = useState<TrapType | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [logs, setLogs] = useState<GameLogEntry[]>([]);
  const [turnCount, setTurnCount] = useState<number>(1);
  const [screenShake, setScreenShake] = useState<boolean>(false);
  const [floatingDeltas, setFloatingDeltas] = useState<FloatingDelta[]>([]);
  const [muted, setMuted] = useState<boolean>(false);
  const [winner, setWinner] = useState<Player | null>(null);
  const [flyingThrows, setFlyingThrows] = useState<FlyingThrow[]>([]);
  const [hitReactions, setHitReactions] = useState<Record<number, string>>({});
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [turnStatusText, setTurnStatusText] = useState<string>('');
  const [quickThrowOpen, setQuickThrowOpen] = useState<boolean>(false);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [menuTab, setMenuTab] = useState<GameMenuTab>('players');
  const [isNonLaptop, setIsNonLaptop] = useState<boolean>(detectNonLaptopDevice);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    Boolean(getFullscreenElement())
  );
  const [supportsFullscreen] = useState<boolean>(supportsFullscreenApi);

  // Online multiplayer state
  const [onlineState, setOnlineState] =
    useState<OnlineSessionInfo>(INITIAL_ONLINE_STATE);
  const onlineStateRef = useRef<OnlineSessionInfo>(onlineState);
  onlineStateRef.current = onlineState;

  const peerRef = useRef<Peer | null>(null);
  const hostConnectionsRef = useRef<Map<string, DataConnection>>(new Map());
  const clientConnRef = useRef<DataConnection | null>(null);
  const onlineStartingMoneyRef = useRef<number>(1000000);
  const onlineMembersRef = useRef<OnlineLobbyMember[]>([]);

  // Shuffled card decks
  const dramaDeckRef = useRef<CardDefinition[]>(shuffleArray(DRAMA_CARDS));
  const rezekiDeckRef = useRef<CardDefinition[]>(shuffleArray(REZEKI_CARDS));

  // Mutable refs for async loops & peer listeners
  const phaseRef = useRef<GamePhase>(phase);
  const playersRef = useRef<Player[]>(players);
  const currentPlayerIndexRef = useRef<number>(currentPlayerIndex);
  const propertiesRef = useRef<Record<number, PropertyState>>(properties);
  const trapsRef = useRef<TrapOnBoard[]>(trapsOnBoard);
  const centerPotRef = useRef<number>(centerPot);
  const turnCountRef = useRef<number>(turnCount);
  const doublesPendingRef = useRef<boolean>(doublesPending);
  const doublesCountRef = useRef<number>(doublesCount);
  const canRollRef = useRef<boolean>(canRoll);
  const isAnimatingTurnRef = useRef<boolean>(isAnimatingTurn);
  const activeModalRef = useRef<ActiveModal>(activeModal);
  const pendingTrapActionRef = useRef<(() => void) | null>(null);
  const gameSessionIdRef = useRef<number>(0);

  phaseRef.current = phase;
  playersRef.current = players;
  currentPlayerIndexRef.current = currentPlayerIndex;
  propertiesRef.current = properties;
  trapsRef.current = trapsOnBoard;
  centerPotRef.current = centerPot;
  turnCountRef.current = turnCount;
  doublesPendingRef.current = doublesPending;
  doublesCountRef.current = doublesCount;
  canRollRef.current = canRoll;
  isAnimatingTurnRef.current = isAnimatingTurn;
  activeModalRef.current = activeModal;

  // Preload all character & trap sprites through offscreen Canvas Chroma-Key
  useEffect(() => {
    preloadTransparentSprites([
      ...Object.values(ASSETS.CHARACTERS),
      ...Object.values(ASSETS.TRAPS),
    ]);
  }, []);

  useEffect(() => {
    soundEngine.setMuted(muted);
  }, [muted]);

  // Sync fullscreen status and non-laptop detection
  useEffect(() => {
    const syncFs = () => setIsFullscreen(Boolean(getFullscreenElement()));
    const syncDevice = () => setIsNonLaptop(detectNonLaptopDevice());
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    window.addEventListener('resize', syncDevice);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
      window.removeEventListener('resize', syncDevice);
    };
  }, []);

  const enterFullscreen = useCallback(async () => {
    try {
      if (getFullscreenElement()) return;
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
      setIsFullscreen(Boolean(getFullscreenElement()));
    } catch {
      // Browser may block fullscreen if gesture/iframe restricts it
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (getFullscreenElement()) {
        const doc = document as Document & {
          webkitExitFullscreen?: () => Promise<void> | void;
        };
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
        setIsFullscreen(false);
      } else {
        await enterFullscreen();
      }
    } catch {
      // ignore
    }
  }, [enterFullscreen]);

  const openMenu = useCallback((tab: GameMenuTab = 'players') => {
    setMenuTab(tab);
    setMenuOpen(true);
  }, []);

  const cleanupPeer = useCallback(() => {
    hostConnectionsRef.current.forEach((conn) => {
      try {
        conn.close();
      } catch {
        // ignore
      }
    });
    hostConnectionsRef.current.clear();

    if (clientConnRef.current) {
      try {
        clientConnRef.current.close();
      } catch {
        // ignore
      }
      clientConnRef.current = null;
    }

    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {
        // ignore
      }
      peerRef.current = null;
    }

    onlineMembersRef.current = [];
    setOnlineState(INITIAL_ONLINE_STATE);
  }, []);

  useEffect(() => {
    return () => {
      soundEngine.stopBgm();
      cleanupPeer();
    };
  }, [cleanupPeer]);

  const broadcastPacket = useCallback((packet: PeerPacket) => {
    if (onlineStateRef.current.role !== 'host') return;
    hostConnectionsRef.current.forEach((conn) => {
      safeSend(conn, packet);
    });
  }, []);

  // Automatically sync authoritative Host state to all connected phones
  useEffect(() => {
    if (onlineState.role !== 'host' || phase === 'LOBBY') return;
    const snapshot: SyncedGameState = {
      phase,
      players,
      currentPlayerIndex,
      properties,
      trapsOnBoard,
      centerPot,
      dice,
      isRolling,
      isAnimatingTurn,
      canRoll,
      doublesCount,
      activeModal:
        activeModal && activeModal.type === 'tile_inspect' ? null : activeModal,
      logs,
      chatMessages,
      turnStatusText,
      turnCount,
      winner,
    };
    broadcastPacket({ type: 'STATE_SYNC', state: snapshot });
  }, [
    onlineState.role,
    phase,
    players,
    currentPlayerIndex,
    properties,
    trapsOnBoard,
    centerPot,
    dice,
    isRolling,
    isAnimatingTurn,
    canRoll,
    doublesCount,
    activeModal,
    logs,
    chatMessages,
    turnStatusText,
    turnCount,
    winner,
    broadcastPacket,
  ]);

  const playLocalSfx = useCallback(
    (sfx: Extract<SyncedGameEvent, { kind: 'SFX' }>['sfx']) => {
      switch (sfx) {
        case 'dice':
          soundEngine.playDiceRoll();
          break;
        case 'step':
          soundEngine.playStep();
          break;
        case 'coin':
          soundEngine.playCoin();
          break;
        case 'buy':
          soundEngine.playBuy();
          break;
        case 'trap_trigger':
          soundEngine.playTrapTrigger();
          break;
        case 'sticky':
          soundEngine.playSticky();
          break;
        case 'explosion':
          soundEngine.playExplosion();
          break;
        case 'scold':
          soundEngine.playScold();
          break;
        case 'trap_place':
          soundEngine.playTrapPlace();
          break;
        case 'surprise':
          soundEngine.playLaughSurprise();
          break;
        case 'victory':
          soundEngine.playVictory();
          break;
      }
    },
    []
  );

  const emitSfx = useCallback(
    (sfx: Extract<SyncedGameEvent, { kind: 'SFX' }>['sfx']) => {
      playLocalSfx(sfx);
      if (onlineStateRef.current.role === 'host') {
        broadcastPacket({ type: 'GAME_EVENT', event: { kind: 'SFX', sfx } });
      }
    },
    [broadcastPacket, playLocalSfx]
  );

  const triggerShake = useCallback(() => {
    setScreenShake(true);
    setTimeout(() => setScreenShake(false), 620);
    if (onlineStateRef.current.role === 'host') {
      broadcastPacket({ type: 'GAME_EVENT', event: { kind: 'SHAKE' } });
    }
  }, [broadcastPacket]);

  const spawnFloatingDelta = useCallback(
    (playerId: number, amount: number, shouldBroadcast = true) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setFloatingDeltas((prev) => [...prev, { id, playerId, amount }]);
      setTimeout(() => {
        setFloatingDeltas((prev) => prev.filter((d) => d.id !== id));
      }, 1650);

      if (shouldBroadcast && onlineStateRef.current.role === 'host') {
        broadcastPacket({
          type: 'GAME_EVENT',
          event: { kind: 'DELTA', playerId, amount },
        });
      }
    },
    [broadcastPacket]
  );

  const animateThrowPropVisual = useCallback(
    (
      fromPlayerId: number,
      toPlayerId: number,
      prop: ThrowablePropType,
      originElement: HTMLElement | null
    ) => {
      const propMeta = THROW_PROPS.find((p) => p.id === prop);
      if (!propMeta) return;

      const fromPawnEl = document.querySelector(
        `[data-pawn-player-id="${fromPlayerId}"]`
      ) as HTMLElement | null;
      const toPawnEl = document.querySelector(
        `[data-pawn-player-id="${toPlayerId}"]`
      ) as HTMLElement | null;

      const startRect = (fromPawnEl || originElement)?.getBoundingClientRect();
      const endRect = toPawnEl?.getBoundingClientRect();

      const startX = startRect
        ? startRect.left + startRect.width / 2
        : window.innerWidth * 0.75;
      const startY = startRect
        ? startRect.top + startRect.height / 2
        : window.innerHeight * 0.5;
      const endX = endRect
        ? endRect.left + endRect.width / 2
        : window.innerWidth * 0.35;
      const endY = endRect
        ? endRect.top + endRect.height / 2
        : window.innerHeight * 0.4;

      const id = `throw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      soundEngine.playThrowWhoosh();
      setFlyingThrows((prev) => [
        ...prev,
        { id, prop, fromPlayerId, toPlayerId, startX, startY, endX, endY },
      ]);

      setTimeout(() => {
        soundEngine.playPropImpact(prop);
        setHitReactions((prev) => ({
          ...prev,
          [toPlayerId]: propMeta.reaction,
        }));
      }, 430);

      setTimeout(() => {
        setFlyingThrows((prev) => prev.filter((item) => item.id !== id));
      }, 540);

      setTimeout(() => {
        setHitReactions((prev) => {
          const copy = { ...prev };
          delete copy[toPlayerId];
          return copy;
        });
      }, 1750);
    },
    []
  );

  const addLog = useCallback(
    (message: string, tone: GameLogEntry['tone'] = 'info') => {
      setLogs((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          turn: turnCountRef.current,
          message,
          tone,
        },
        ...prev.slice(0, 49),
      ]);
    },
    []
  );

  const checkWinnerOrBankrupt = useCallback(
    (updatedPlayers: Player[]) => {
      const alive = updatedPlayers.filter((p) => !p.bankrupt);
      if (alive.length <= 1 && updatedPlayers.length > 1) {
        const winPlayer = alive[0] || updatedPlayers[0];
        setWinner(winPlayer);
        setPhase('GAME_OVER');
        soundEngine.stopBgm();
        emitSfx('victory');
        addLog(`SELAMAT! ${winPlayer.name} menjadi pemenang terakhir!`, 'win');
        return true;
      }
      return false;
    },
    [addLog, emitSfx]
  );

  const applyMoneyChange = useCallback(
    (playerId: number, delta: number, reason?: string): boolean => {
      let wentBankrupt = false;
      const nextPlayers = playersRef.current.map((p) => {
        if (p.id !== playerId) return p;
        const nextMoney = p.money + delta;
        if (nextMoney < 0) {
          wentBankrupt = true;
          return { ...p, money: 0, bankrupt: true };
        }
        return { ...p, money: nextMoney };
      });

      playersRef.current = nextPlayers;
      setPlayers(nextPlayers);
      if (delta !== 0) {
        spawnFloatingDelta(playerId, delta, true);
      }

      if (wentBankrupt) {
        const target = nextPlayers.find((p) => p.id === playerId);
        const nextProps = { ...propertiesRef.current };
        Object.keys(nextProps).forEach((k) => {
          const tileId = Number(k);
          if (nextProps[tileId].ownerId === playerId) {
            nextProps[tileId] = { ownerId: null, level: 1 };
          }
        });
        propertiesRef.current = nextProps;
        setProperties(nextProps);

        addLog(
          `BANGKRUT! ${target?.name} kehabisan uang${reason ? ` (${reason})` : ''} dan gugur dari permainan!`,
          'bad'
        );
        checkWinnerOrBankrupt(nextPlayers);
      }

      return wentBankrupt;
    },
    [addLog, checkWinnerOrBankrupt, spawnFloatingDelta]
  );

  const startGameSession = useCallback(
    (setups: PlayerSetupConfig[], startingMoney: number) => {
      gameSessionIdRef.current += 1;
      const newPlayers: Player[] = setups.map((cfg, idx) => ({
        id: idx + 1,
        name: cfg.name,
        character: cfg.character,
        color: cfg.color,
        colorName: cfg.colorName,
        money: startingMoney,
        position: 0,
        inJail: false,
        jailTurns: 0,
        skipTurns: 0,
        scoldedRounds: 0,
        traps: [TRAP_TYPES[idx % TRAP_TYPES.length]],
        bankrupt: false,
        isWalking: false,
      }));

      playersRef.current = newPlayers;
      propertiesRef.current = createInitialProperties();
      trapsRef.current = [];
      centerPotRef.current = 0;
      turnCountRef.current = 1;
      currentPlayerIndexRef.current = 0;
      doublesPendingRef.current = false;
      doublesCountRef.current = 0;
      canRollRef.current = true;
      isAnimatingTurnRef.current = false;
      activeModalRef.current = null;
      pendingTrapActionRef.current = null;
      dramaDeckRef.current = shuffleArray(DRAMA_CARDS);
      rezekiDeckRef.current = shuffleArray(REZEKI_CARDS);

      setPlayers(newPlayers);
      setProperties(propertiesRef.current);
      setTrapsOnBoard([]);
      setCenterPot(0);
      setCurrentPlayerIndex(0);
      setDice([1, 1]);
      setIsRolling(false);
      setIsAnimatingTurn(false);
      setCanRoll(true);
      setDoublesCount(0);
      setDoublesPending(false);
      setPlacingTrapType(null);
      setActiveModal(null);
      setTurnCount(1);
      setWinner(null);
      setChatMessages([]);
      setQuickThrowOpen(false);
      setTurnStatusText(`Giliran ${newPlayers[0].name} Jalan!`);
      setLogs([
        {
          id: 'init',
          turn: 1,
          message: `Permainan dimulai! ${newPlayers[0].name} mendapat giliran pertama.`,
          tone: 'info',
        },
      ]);
      setPhase('PLAYING');
      soundEngine.startBgm();
    },
    []
  );

  const handleStartLocalGame = (
    setups: PlayerSetupConfig[],
    startingMoney: number
  ) => {
    if (isNonLaptop) {
      void enterFullscreen();
    }
    cleanupPeer();
    startGameSession(setups, startingMoney);
  };

  const advanceToNextPlayer = useCallback(async () => {
    const sessionId = gameSessionIdRef.current;
    const allPlayers = playersRef.current;
    if (checkWinnerOrBankrupt(allPlayers)) return;

    let nextIdx = (currentPlayerIndexRef.current + 1) % allPlayers.length;
    let safety = 0;

    while (safety < allPlayers.length) {
      if (gameSessionIdRef.current !== sessionId) return;
      const candidate = playersRef.current[nextIdx];
      if (!candidate.bankrupt) {
        if (candidate.scoldedRounds > 0) {
          const cleared = playersRef.current.map((p) =>
            p.id === candidate.id ? { ...p, scoldedRounds: 0 } : p
          );
          playersRef.current = cleared;
          setPlayers(cleared);
          addLog(
            `Omelan tetangga untuk ${candidate.name} sudah reda. Bebas beli aset & tagih sewa lagi!`,
            'info'
          );
        }

        if (candidate.skipTurns > 0) {
          emitSfx('sticky');
          const updated = playersRef.current.map((p) =>
            p.id === candidate.id ? { ...p, skipTurns: p.skipTurns - 1 } : p
          );
          playersRef.current = updated;
          setPlayers(updated);
          addLog(
            `${candidate.name} masih lengket kena Lem! Giliran dilewati.`,
            'trap'
          );
          nextIdx = (nextIdx + 1) % allPlayers.length;
          safety++;
          await sleep(450);
          continue;
        }
        break;
      }
      nextIdx = (nextIdx + 1) % allPlayers.length;
      safety++;
    }

    if (gameSessionIdRef.current !== sessionId) return;

    const nextTurn = turnCountRef.current + 1;
    turnCountRef.current = nextTurn;
    currentPlayerIndexRef.current = nextIdx;
    doublesPendingRef.current = false;
    doublesCountRef.current = 0;
    canRollRef.current = true;
    isAnimatingTurnRef.current = false;

    setTurnCount(nextTurn);
    setCurrentPlayerIndex(nextIdx);
    setDoublesCount(0);
    setDoublesPending(false);
    setCanRoll(true);
    setPlacingTrapType(null);
    setIsAnimatingTurn(false);
    setTurnStatusText(`Giliran ${playersRef.current[nextIdx]?.name ?? ''} Jalan!`);
  }, [addLog, checkWinnerOrBankrupt, emitSfx]);

  const finishTurnStep = useCallback(
    async (allowExtraRollIfPending = true) => {
      const sessionId = gameSessionIdRef.current;
      if (checkWinnerOrBankrupt(playersRef.current)) {
        isAnimatingTurnRef.current = false;
        setIsAnimatingTurn(false);
        return;
      }

      const currentPlayer = playersRef.current[currentPlayerIndexRef.current];
      if (
        allowExtraRollIfPending &&
        doublesPendingRef.current &&
        currentPlayer &&
        !currentPlayer.bankrupt &&
        !currentPlayer.inJail
      ) {
        doublesPendingRef.current = false;
        canRollRef.current = true;
        isAnimatingTurnRef.current = false;
        setDoublesPending(false);
        setCanRoll(true);
        setIsAnimatingTurn(false);
        setTurnStatusText(`${currentPlayer.name} dapat giliran ekstra (Dadu Kembar)!`);
        addLog(
          `${currentPlayer.name} dapat giliran ekstra karena Dadu Kembar!`,
          'good'
        );
        return;
      }

      canRollRef.current = false;
      isAnimatingTurnRef.current = false;
      setCanRoll(false);
      setIsAnimatingTurn(false);
      await sleep(550);
      if (gameSessionIdRef.current !== sessionId) return;
      advanceToNextPlayer();
    },
    [addLog, advanceToNextPlayer, checkWinnerOrBankrupt]
  );

  const drawCard = useCallback((deck: 'drama' | 'rezeki'): CardDefinition => {
    if (deck === 'drama') {
      if (dramaDeckRef.current.length === 0) {
        dramaDeckRef.current = shuffleArray(DRAMA_CARDS);
      }
      return dramaDeckRef.current.shift()!;
    } else {
      if (rezekiDeckRef.current.length === 0) {
        rezekiDeckRef.current = shuffleArray(REZEKI_CARDS);
      }
      return rezekiDeckRef.current.shift()!;
    }
  }, []);

  const resolveTileEffect = useCallback(
    (playerId: number, tileId: number) => {
      const tile = BOARD_TILES[tileId];
      const player = playersRef.current.find((p) => p.id === playerId);
      if (!tile || !player || player.bankrupt) {
        finishTurnStep();
        return;
      }

      if (tile.kind === 'start') {
        addLog(`${player.name} berhenti tepat di START / GAJIAN!`, 'good');
        finishTurnStep();
        return;
      }

      if (tile.kind === 'jail') {
        addLog(
          `${player.name} cuma lewat di Kamar Mandi / Cuci Piring. Aman!`,
          'info'
        );
        finishTurnStep();
        return;
      }

      if (tile.kind === 'goto_jail') {
        emitSfx('scold');
        doublesPendingRef.current = false;
        setDoublesPending(false);
        const updated = playersRef.current.map((p) =>
          p.id === playerId
            ? { ...p, position: JAIL_TILE_ID, inJail: true, jailTurns: 0 }
            : p
        );
        playersRef.current = updated;
        setPlayers(updated);
        setTurnStatusText(`${player.name} masuk Kamar Mandi / Cuci Piring!`);
        addLog(
          `${player.name} terkena Razia Omelan Tetangga! Langsung masuk Kamar Mandi / Cuci Piring!`,
          'bad'
        );
        finishTurnStep(false);
        return;
      }

      if (tile.kind === 'tax') {
        emitSfx('scold');
        const fee = 50000;
        const newPot = centerPotRef.current + fee;
        centerPotRef.current = newPot;
        setCenterPot(newPot);
        addLog(
          `${player.name} bayar Token Listrik bunyi tit-tit sebesar ${formatRupiah(fee)} ke Kas Tengah.`,
          'bad'
        );
        applyMoneyChange(playerId, -fee, 'Token Listrik');
        finishTurnStep();
        return;
      }

      if (tile.kind === 'free_parking') {
        const pot = centerPotRef.current;
        if (pot > 0) {
          emitSfx('coin');
          centerPotRef.current = 0;
          setCenterPot(0);
          applyMoneyChange(playerId, pot);
          addLog(
            `Hoki banget! ${player.name} mencairkan Pengumuman Arisan & Kas RT sebesar ${formatRupiah(pot)}!`,
            'good'
          );
        } else {
          addLog(
            `${player.name} mampir ke Pengumuman Arisan & Kas RT, tapi Kas Tengah masih Rp 0.`,
            'info'
          );
        }
        finishTurnStep();
        return;
      }

      if (tile.kind === 'shop') {
        emitSfx('trap_place');
        setTurnStatusText(`${player.name} belanja di Toko Kelontong!`);
        const modal: ActiveModal = { type: 'shop', playerId };
        activeModalRef.current = modal;
        setActiveModal(modal);
        return;
      }

      if (tile.kind === 'drama' || tile.kind === 'rezeki') {
        const card = drawCard(tile.kind);
        emitSfx(tile.kind === 'drama' ? 'scold' : 'surprise');
        setTurnStatusText(
          `${player.name} buka Kartu ${tile.kind === 'drama' ? 'Drama' : 'Rezeki'}!`
        );
        const modal: ActiveModal = { type: 'card', card, playerId };
        activeModalRef.current = modal;
        setActiveModal(modal);
        return;
      }

      const prop = propertiesRef.current[tile.id];
      if (!prop || prop.ownerId === null) {
        setTurnStatusText(`${player.name} menawar ${tile.shortName}...`);
        const modal: ActiveModal = {
          type: 'buy_property',
          tileId: tile.id,
          playerId,
        };
        activeModalRef.current = modal;
        setActiveModal(modal);
        return;
      }

      if (prop.ownerId === playerId) {
        if (prop.level < 3) {
          const modal: ActiveModal = {
            type: 'upgrade_property',
            tileId: tile.id,
            playerId,
          };
          activeModalRef.current = modal;
          setActiveModal(modal);
        } else {
          addLog(
            `${player.name} mampir di ${tile.name} miliknya sendiri (Sudah Lv.3 Maksimal).`,
            'info'
          );
          finishTurnStep();
        }
        return;
      }

      const owner = playersRef.current.find((p) => p.id === prop.ownerId);
      if (!owner || owner.bankrupt) {
        finishTurnStep();
        return;
      }

      if (owner.scoldedRounds > 0) {
        emitSfx('scold');
        addLog(
          `${owner.name} lagi kena Omelan Tetangga! Gagal menagih sewa ${tile.name} dari ${player.name}.`,
          'trap'
        );
        finishTurnStep();
        return;
      }

      const rent = (tile.baseRent || 0) * Math.pow(2, prop.level - 1);
      emitSfx('coin');
      setTurnStatusText(`${player.name} bayar sewa ${formatCompactRupiah(rent)} ke ${owner.name}!`);
      addLog(
        `${player.name} bayar sewa ${tile.name} (Lv.${prop.level}) sebesar ${formatRupiah(rent)} ke ${owner.name}.`,
        'bad'
      );
      applyMoneyChange(owner.id, rent);
      applyMoneyChange(playerId, -rent, `Sewa ${tile.name}`);
      finishTurnStep();
    },
    [addLog, applyMoneyChange, drawCard, emitSfx, finishTurnStep]
  );

  const walkSteps = useCallback(
    async (playerId: number, steps: number, direction: 1 | -1 = 1) => {
      const sessionId = gameSessionIdRef.current;

      playersRef.current = playersRef.current.map((p) =>
        p.id === playerId ? { ...p, isWalking: true } : p
      );
      setPlayers(playersRef.current);

      let currentPos =
        playersRef.current.find((p) => p.id === playerId)?.position || 0;

      for (let i = 0; i < steps; i++) {
        await sleep(500);
        if (gameSessionIdRef.current !== sessionId) return currentPos;

        currentPos = (currentPos + direction + BOARD_TILE_COUNT) % BOARD_TILE_COUNT;
        emitSfx('step');

        playersRef.current = playersRef.current.map((p) =>
          p.id === playerId ? { ...p, position: currentPos } : p
        );
        setPlayers(playersRef.current);

        if (direction === 1 && currentPos === 0) {
          emitSfx('coin');
          const pName =
            playersRef.current.find((p) => p.id === playerId)?.name || '';
          applyMoneyChange(playerId, 200000);
          addLog(`${pName} lewat START / GAJIAN dan dapat +Rp 200.000!`, 'good');
        }
      }

      await sleep(220);
      if (gameSessionIdRef.current !== sessionId) return currentPos;

      playersRef.current = playersRef.current.map((p) =>
        p.id === playerId ? { ...p, isWalking: false } : p
      );
      setPlayers(playersRef.current);

      return currentPos;
    },
    [addLog, applyMoneyChange, emitSfx]
  );

  const checkTrapAndResolve = useCallback(
    async (playerId: number, tileId: number) => {
      const trap = trapsRef.current.find(
        (t) => t.tileId === tileId && t.ownerId !== playerId
      );

      if (!trap) {
        resolveTileEffect(playerId, tileId);
        return;
      }

      const nextTraps = trapsRef.current.filter((t) => t.id !== trap.id);
      trapsRef.current = nextTraps;
      setTrapsOnBoard(nextTraps);

      const victim = playersRef.current.find((p) => p.id === playerId);
      const owner = playersRef.current.find((p) => p.id === trap.ownerId);
      const meta = TRAP_CATALOG[trap.type];

      if (!victim || !owner) {
        resolveTileEffect(playerId, tileId);
        return;
      }

      let detail = meta.effectText;
      emitSfx('trap_trigger');

      if (trap.type === 'lem') {
        setTimeout(() => emitSfx('sticky'), 120);
        playersRef.current = playersRef.current.map((p) =>
          p.id === playerId ? { ...p, skipTurns: p.skipTurns + 1 } : p
        );
        setPlayers(playersRef.current);
        detail = `Sepatu ${victim.name} lengket parah kena lem! Giliran jalan berikutnya otomatis dilewati 1x.`;
        addLog(
          `TRAP! ${victim.name} menginjak ${meta.name} milik ${owner.name} dan kehilangan 1 giliran!`,
          'trap'
        );
        pendingTrapActionRef.current = () => resolveTileEffect(playerId, tileId);
      } else if (trap.type === 'kotoran') {
        setTimeout(() => emitSfx('sticky'), 120);
        const fine = 50000;
        detail = `Sepatu ${victim.name} harus dicuci kilat! Otomatis bayar ${formatRupiah(fine)} ke ${owner.name}.`;
        addLog(
          `TRAP! ${victim.name} menginjak ${meta.name} milik ${owner.name} dan bayar cuci sepatu Rp 50.000!`,
          'trap'
        );
        applyMoneyChange(owner.id, fine);
        const bankrupt = applyMoneyChange(playerId, -fine, 'Cuci Sepatu Kotoran');
        pendingTrapActionRef.current = bankrupt
          ? () => finishTurnStep(false)
          : () => resolveTileEffect(playerId, tileId);
      } else if (trap.type === 'petasan') {
        setTimeout(() => emitSfx('explosion'), 120);
        triggerShake();
        detail = `DUAAAR! ${victim.name} kaget setengah mati dan langsung terpental mundur 3 petak!`;
        addLog(
          `BOOM! ${victim.name} menginjak ${meta.name} milik ${owner.name} dan terpental mundur 3 petak!`,
          'trap'
        );
        pendingTrapActionRef.current = async () => {
          const pushedPos = await walkSteps(playerId, 3, -1);
          resolveTileEffect(playerId, pushedPos);
        };
      } else if (trap.type === 'tetangga') {
        setTimeout(() => emitSfx('scold'), 120);
        playersRef.current = playersRef.current.map((p) =>
          p.id === playerId ? { ...p, scoldedRounds: 1 } : p
        );
        setPlayers(playersRef.current);
        detail = `${victim.name} diceramahi tetangga! Tidak bisa membeli aset atau menagih uang sewa selama 1 putaran penuh.`;
        addLog(
          `OMELAN! ${victim.name} kena ${meta.name} milik ${owner.name} (diblokir beli & tagih sewa 1 putaran).`,
          'trap'
        );
        pendingTrapActionRef.current = () => resolveTileEffect(playerId, tileId);
      }

      const modal: ActiveModal = {
        type: 'trap_triggered',
        trapType: trap.type,
        victimId: victim.id,
        ownerId: owner.id,
        detail,
      };
      setTurnStatusText(`${victim.name} kena ${meta.name}!`);
      activeModalRef.current = modal;
      setActiveModal(modal);
    },
    [
      addLog,
      applyMoneyChange,
      emitSfx,
      finishTurnStep,
      resolveTileEffect,
      triggerShake,
      walkSteps,
    ]
  );

  const executeRollDice = useCallback(async () => {
    const player = playersRef.current[currentPlayerIndexRef.current];
    if (
      !player ||
      player.bankrupt ||
      isAnimatingTurnRef.current ||
      !canRollRef.current
    ) {
      return;
    }

    const sessionId = gameSessionIdRef.current;
    setPlacingTrapType(null);
    canRollRef.current = false;
    isAnimatingTurnRef.current = true;
    setCanRoll(false);
    setIsAnimatingTurn(true);
    setIsRolling(true);
    setTurnStatusText(`${player.name} sedang mengocok dadu...`);
    emitSfx('dice');

    for (let i = 0; i < 6; i++) {
      await sleep(70);
      if (gameSessionIdRef.current !== sessionId) return;
      setDice([
        Math.floor(Math.random() * 6) + 1,
        Math.floor(Math.random() * 6) + 1,
      ]);
    }

    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const total = d1 + d2;
    const isDoubles = d1 === d2;

    setDice([d1, d2]);
    setIsRolling(false);

    if (player.inJail) {
      if (isDoubles) {
        emitSfx('coin');
        playersRef.current = playersRef.current.map((p) =>
          p.id === player.id ? { ...p, inJail: false, jailTurns: 0 } : p
        );
        setPlayers(playersRef.current);
        setTurnStatusText(`${player.name} bebas! Melangkah ${total} petak...`);
        addLog(
          `Mantap! ${player.name} lempar dadu kembar (${d1} & ${d2}) dan bebas dari Cuci Piring!`,
          'good'
        );
        const landingPos = await walkSteps(player.id, total, 1);
        if (gameSessionIdRef.current !== sessionId) return;
        await checkTrapAndResolve(player.id, landingPos);
      } else {
        const nextJailTurns = player.jailTurns + 1;
        if (nextJailTurns >= 3) {
          emitSfx('scold');
          addLog(
            `${player.name} gagal dadu kembar 3x (${d1} & ${d2}). Terpaksa bayar denda Rp 50.000 agar bebas!`,
            'bad'
          );
          playersRef.current = playersRef.current.map((p) =>
            p.id === player.id ? { ...p, inJail: false, jailTurns: 0 } : p
          );
          setPlayers(playersRef.current);
          const bankrupt = applyMoneyChange(
            player.id,
            -50000,
            'Denda Kamar Mandi'
          );
          if (bankrupt) {
            finishTurnStep(false);
            return;
          }
          setTurnStatusText(`${player.name} bayar denda & jalan ${total} petak...`);
          const landingPos = await walkSteps(player.id, total, 1);
          if (gameSessionIdRef.current !== sessionId) return;
          await checkTrapAndResolve(player.id, landingPos);
        } else {
          emitSfx('scold');
          playersRef.current = playersRef.current.map((p) =>
            p.id === player.id ? { ...p, jailTurns: nextJailTurns } : p
          );
          setPlayers(playersRef.current);
          setTurnStatusText(`${player.name} belum kembar (${d1} & ${d2})`);
          addLog(
            `${player.name} lempar ${d1} & ${d2} (belum kembar). Tetap cuci piring (${nextJailTurns}/3).`,
            'info'
          );
          finishTurnStep(false);
        }
      }
      return;
    }

    if (isDoubles) {
      const nextDoubles = doublesCountRef.current + 1;
      doublesCountRef.current = nextDoubles;
      setDoublesCount(nextDoubles);
      if (nextDoubles >= 3) {
        emitSfx('scold');
        doublesPendingRef.current = false;
        setDoublesPending(false);
        playersRef.current = playersRef.current.map((p) =>
          p.id === player.id
            ? { ...p, position: JAIL_TILE_ID, inJail: true, jailTurns: 0 }
            : p
        );
        setPlayers(playersRef.current);
        setTurnStatusText(`${player.name} kembar 3x! Masuk Cuci Piring!`);
        addLog(
          `Dadu kembar 3x berturut-turut! ${player.name} dicurigai curang & masuk Kamar Mandi / Cuci Piring!`,
          'bad'
        );
        finishTurnStep(false);
        return;
      } else {
        doublesPendingRef.current = true;
        setDoublesPending(true);
        setTurnStatusText(`${player.name} dadu kembar ${d1}+${d2}=${total}! Jalan...`);
        addLog(
          `${player.name} melempar dadu kembar ${d1} & ${d2} (Total ${total})!`,
          'good'
        );
      }
    } else {
      doublesPendingRef.current = false;
      setDoublesPending(false);
      setTurnStatusText(`${player.name} dapat ${d1} + ${d2} = ${total} langkah!`);
      addLog(
        `${player.name} melempar dadu ${d1} + ${d2} = ${total} langkah.`,
        'info'
      );
    }

    const landingPos = await walkSteps(player.id, total, 1);
    if (gameSessionIdRef.current !== sessionId) return;
    await checkTrapAndResolve(player.id, landingPos);
  }, [
    addLog,
    applyMoneyChange,
    checkTrapAndResolve,
    emitSfx,
    finishTurnStep,
    walkSteps,
  ]);

  const executePayJailFine = useCallback(() => {
    const player = playersRef.current[currentPlayerIndexRef.current];
    if (
      !player ||
      !player.inJail ||
      player.money < 50000 ||
      isAnimatingTurnRef.current
    ) {
      return;
    }
    emitSfx('buy');
    playersRef.current = playersRef.current.map((p) =>
      p.id === player.id ? { ...p, inJail: false, jailTurns: 0 } : p
    );
    setPlayers(playersRef.current);
    applyMoneyChange(player.id, -50000);
    addLog(
      `${player.name} bayar denda Rp 50.000 dan bebas dari Kamar Mandi! Silakan kocok dadu.`,
      'good'
    );
  }, [addLog, applyMoneyChange, emitSfx]);

  const executeBuyProperty = useCallback(
    (tileId: number) => {
      const modal = activeModalRef.current;
      if (!modal || modal.type !== 'buy_property') return;
      const tile = BOARD_TILES[tileId];
      const player = playersRef.current.find((p) => p.id === modal.playerId);
      const price = tile.price || 0;
      if (!player || player.money < price || player.scoldedRounds > 0) return;

      emitSfx('buy');
      const nextProps = {
        ...propertiesRef.current,
        [tileId]: { ownerId: player.id, level: 1 },
      };
      propertiesRef.current = nextProps;
      setProperties(nextProps);

      applyMoneyChange(player.id, -price);
      addLog(
        `${player.name} membeli aset ${tile.name} seharga ${formatRupiah(price)}!`,
        'good'
      );
      activeModalRef.current = null;
      setActiveModal(null);
      finishTurnStep();
    },
    [addLog, applyMoneyChange, emitSfx, finishTurnStep]
  );

  const executeUpgradeProperty = useCallback(
    (tileId: number) => {
      const modal = activeModalRef.current;
      if (!modal || modal.type !== 'upgrade_property') return;
      const tile = BOARD_TILES[tileId];
      const player = playersRef.current.find((p) => p.id === modal.playerId);
      const prop = propertiesRef.current[tileId];
      const cost = Math.round((tile.price || 0) * 0.5);

      if (!player || !prop || prop.level >= 3 || player.money < cost) return;

      emitSfx('buy');
      const nextLevel = prop.level + 1;
      const nextProps = {
        ...propertiesRef.current,
        [tileId]: { ...prop, level: nextLevel },
      };
      propertiesRef.current = nextProps;
      setProperties(nextProps);

      applyMoneyChange(player.id, -cost);
      addLog(
        `${player.name} meng-upgrade ${tile.name} ke Level ${nextLevel} (${formatRupiah(cost)})!`,
        'good'
      );
      activeModalRef.current = null;
      setActiveModal(null);
      finishTurnStep();
    },
    [addLog, applyMoneyChange, emitSfx, finishTurnStep]
  );

  const executeSkipProperty = useCallback(() => {
    const player = playersRef.current[currentPlayerIndexRef.current];
    addLog(`${player?.name} memilih tidak membeli/upgrade kali ini.`, 'info');
    activeModalRef.current = null;
    setActiveModal(null);
    finishTurnStep();
  }, [addLog, finishTurnStep]);

  const executeResolveCard = useCallback(async () => {
    const modal = activeModalRef.current;
    if (!modal || modal.type !== 'card') return;
    const { card, playerId } = modal;
    const player = playersRef.current.find((p) => p.id === playerId);
    activeModalRef.current = null;
    setActiveModal(null);

    if (!player) {
      finishTurnStep();
      return;
    }

    if (card.effectType === 'money' && card.amount) {
      emitSfx('coin');
      applyMoneyChange(playerId, card.amount);
      addLog(
        `Kartu "${card.title}": ${player.name} dapat +${formatRupiah(card.amount)}!`,
        'good'
      );
      finishTurnStep();
      return;
    }

    if (card.effectType === 'pay_pot' && card.amount) {
      emitSfx('scold');
      const nextPot = centerPotRef.current + card.amount;
      centerPotRef.current = nextPot;
      setCenterPot(nextPot);
      addLog(
        `Kartu "${card.title}": ${player.name} bayar ${formatRupiah(card.amount)} ke Kas Tengah.`,
        'bad'
      );
      applyMoneyChange(playerId, -card.amount, card.title);
      finishTurnStep();
      return;
    }

    if (card.effectType === 'pay_each' && card.amount) {
      emitSfx('scold');
      const others = playersRef.current.filter(
        (p) => !p.bankrupt && p.id !== playerId
      );
      const totalPay = card.amount * others.length;
      others.forEach((o) => applyMoneyChange(o.id, card.amount!));
      addLog(
        `Kartu "${card.title}": ${player.name} bagi ${formatRupiah(card.amount)} ke masing-masing pemain.`,
        'bad'
      );
      applyMoneyChange(playerId, -totalPay, card.title);
      finishTurnStep();
      return;
    }

    if (card.effectType === 'collect_each' && card.amount) {
      emitSfx('coin');
      const others = playersRef.current.filter(
        (p) => !p.bankrupt && p.id !== playerId
      );
      let collected = 0;
      others.forEach((o) => {
        const pay = Math.min(o.money, card.amount!);
        collected += pay;
        applyMoneyChange(o.id, -card.amount!, card.title);
      });
      applyMoneyChange(playerId, collected);
      addLog(
        `Kartu "${card.title}": ${player.name} menerima total ${formatRupiah(collected)} dari pemain lain!`,
        'good'
      );
      finishTurnStep();
      return;
    }

    if (card.effectType === 'free_trap') {
      const randomTrap =
        TRAP_TYPES[Math.floor(Math.random() * TRAP_TYPES.length)];
      if (player.traps.length >= 2) {
        emitSfx('coin');
        applyMoneyChange(playerId, 40000);
        addLog(
          `Kartu "${card.title}": Tas penuh, ${player.name} mendapat ganti kompensasi +Rp 40.000!`,
          'good'
        );
      } else {
        emitSfx('trap_place');
        playersRef.current = playersRef.current.map((p) =>
          p.id === playerId ? { ...p, traps: [...p.traps, randomTrap] } : p
        );
        setPlayers(playersRef.current);
        addLog(
          `Kartu "${card.title}": ${player.name} dapat 1 Perangkap ${TRAP_CATALOG[randomTrap].name} gratis!`,
          'good'
        );
      }
      finishTurnStep();
      return;
    }

    if (card.effectType === 'goto_jail') {
      emitSfx('scold');
      doublesPendingRef.current = false;
      setDoublesPending(false);
      playersRef.current = playersRef.current.map((p) =>
        p.id === playerId
          ? { ...p, position: JAIL_TILE_ID, inJail: true, jailTurns: 0 }
          : p
      );
      setPlayers(playersRef.current);
      addLog(
        `Kartu "${card.title}": ${player.name} langsung masuk Kamar Mandi / Cuci Piring!`,
        'bad'
      );
      finishTurnStep(false);
      return;
    }

    if (card.effectType === 'move_start') {
      const stepsToStart =
        (BOARD_TILE_COUNT - player.position) % BOARD_TILE_COUNT || BOARD_TILE_COUNT;
      addLog(
        `Kartu "${card.title}": ${player.name} melesat menuju START / GAJIAN!`,
        'good'
      );
      await walkSteps(playerId, stepsToStart, 1);
      finishTurnStep();
      return;
    }

    finishTurnStep();
  }, [addLog, applyMoneyChange, emitSfx, finishTurnStep, walkSteps]);

  const executeBuyTrap = useCallback(
    (trapType: TrapType) => {
      const modal = activeModalRef.current;
      if (!modal || modal.type !== 'shop') return;
      const player = playersRef.current.find((p) => p.id === modal.playerId);
      const meta = TRAP_CATALOG[trapType];
      if (!player || player.traps.length >= 2 || player.money < meta.price) {
        return;
      }

      emitSfx('buy');
      playersRef.current = playersRef.current.map((p) =>
        p.id === player.id ? { ...p, traps: [...p.traps, trapType] } : p
      );
      setPlayers(playersRef.current);
      applyMoneyChange(player.id, -meta.price);
      addLog(
        `${player.name} membeli ${meta.name} dari Toko Kelontong (${formatRupiah(meta.price)}).`,
        'trap'
      );
    },
    [addLog, applyMoneyChange, emitSfx]
  );

  const executeCloseModal = useCallback(() => {
    const modal = activeModalRef.current;
    activeModalRef.current = null;
    setActiveModal(null);

    if (!modal) return;
    if (modal.type === 'shop') {
      finishTurnStep();
    } else if (modal.type === 'trap_triggered') {
      const nextFn = pendingTrapActionRef.current;
      pendingTrapActionRef.current = null;
      if (nextFn) {
        nextFn();
      } else {
        finishTurnStep();
      }
    }
  }, [finishTurnStep]);

  const executePlaceTrap = useCallback(
    (playerId: number, trapType: TrapType, tileId: number) => {
      const tile = BOARD_TILES[tileId];
      if (!tile) return;
      const isCorner =
        tile.kind === 'start' ||
        tile.kind === 'jail' ||
        tile.kind === 'goto_jail' ||
        tile.kind === 'free_parking';
      const alreadyHasTrap = trapsRef.current.some((t) => t.tileId === tileId);
      if (isCorner || alreadyHasTrap) {
        emitSfx('scold');
        return;
      }

      const player = playersRef.current.find((p) => p.id === playerId);
      if (!player) return;

      const trapIndex = player.traps.indexOf(trapType);
      if (trapIndex === -1) return;

      emitSfx('trap_place');
      const nextBag = [...player.traps];
      nextBag.splice(trapIndex, 1);

      playersRef.current = playersRef.current.map((p) =>
        p.id === player.id ? { ...p, traps: nextBag } : p
      );
      setPlayers(playersRef.current);

      const newTrap: TrapOnBoard = {
        id: `trap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tileId,
        type: trapType,
        ownerId: player.id,
      };
      const nextBoardTraps = [...trapsRef.current, newTrap];
      trapsRef.current = nextBoardTraps;
      setTrapsOnBoard(nextBoardTraps);

      addLog(
        `${player.name} diam-diam memasang ${TRAP_CATALOG[trapType].name} di petak ${tile.shortName}!`,
        'trap'
      );
      setPlacingTrapType(null);
    },
    [addLog, emitSfx]
  );

  const executeThrowProp = useCallback(
    (
      fromPlayerId: number,
      toPlayerId: number,
      prop: ThrowablePropType,
      originElement: HTMLElement | null
    ) => {
      if (fromPlayerId === toPlayerId) return;
      const fromPlayer = playersRef.current.find((p) => p.id === fromPlayerId);
      const toPlayer = playersRef.current.find((p) => p.id === toPlayerId);
      const propMeta = THROW_PROPS.find((p) => p.id === prop);
      if (!fromPlayer || !toPlayer || !propMeta) return;

      animateThrowPropVisual(fromPlayerId, toPlayerId, prop, originElement);

      if (onlineStateRef.current.role === 'host') {
        broadcastPacket({
          type: 'GAME_EVENT',
          event: { kind: 'THROW_PROP', fromPlayerId, toPlayerId, prop },
        });
      }

      setTimeout(() => {
        addLog(
          `${fromPlayer.name} melempar ${propMeta.name} ke ${toPlayer.name}! (${propMeta.reaction})`,
          prop === 'bantal' || prop === 'kacang' ? 'good' : 'trap'
        );
      }, 430);
    },
    [addLog, animateThrowPropVisual, broadcastPacket]
  );

  const executeSendChat = useCallback((senderId: number, rawText: string) => {
    const clean = rawText.trim().slice(0, 80);
    if (!clean) return;
    const sender = playersRef.current.find((p) => p.id === senderId);
    if (!sender) return;

    const entry: ChatMessage = {
      id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderId: sender.id,
      senderName: sender.name,
      senderColor: sender.color,
      text: clean,
      timestamp: Date.now(),
    };
    soundEngine.playChatPop();
    setChatMessages((prev) => [...prev.slice(-59), entry]);
  }, []);

  // Process incoming Client Actions on the authoritative Host
  const processClientAction = useCallback(
    (playerId: number, payload: ClientActionPayload) => {
      if (onlineStateRef.current.role !== 'host') return;
      if (payload.action === 'THROW_PROP') {
        executeThrowProp(
          playerId,
          payload.toPlayerId,
          payload.prop,
          null
        );
        return;
      }
      if (payload.action === 'SEND_CHAT') {
        executeSendChat(playerId, payload.text);
        return;
      }

      const activePlayer = playersRef.current[currentPlayerIndexRef.current];
      if (!activePlayer || activePlayer.id !== playerId) return;

      switch (payload.action) {
        case 'ROLL_DICE':
          void executeRollDice();
          break;
        case 'PAY_JAIL_FINE':
          executePayJailFine();
          break;
        case 'BUY_PROPERTY':
          executeBuyProperty(payload.tileId);
          break;
        case 'UPGRADE_PROPERTY':
          executeUpgradeProperty(payload.tileId);
          break;
        case 'SKIP_PROPERTY':
          executeSkipProperty();
          break;
        case 'RESOLVE_CARD':
          void executeResolveCard();
          break;
        case 'BUY_TRAP':
          executeBuyTrap(payload.trapType);
          break;
        case 'CLOSE_MODAL':
          executeCloseModal();
          break;
        case 'PLACE_TRAP':
          executePlaceTrap(playerId, payload.trapType, payload.tileId);
          break;
      }
    },
    [
      executeBuyProperty,
      executeBuyTrap,
      executeCloseModal,
      executePayJailFine,
      executePlaceTrap,
      executeResolveCard,
      executeRollDice,
      executeSendChat,
      executeSkipProperty,
      executeThrowProp,
      executeUpgradeProperty,
    ]
  );

  const processClientActionRef = useRef(processClientAction);
  processClientActionRef.current = processClientAction;

  // === PEERJS ONLINE ROOM HOST & CLIENT SETUP ===
  const broadcastLobbyMembers = useCallback((roomCode: string) => {
    const members = onlineMembersRef.current;
    setOnlineState((prev) => ({
      ...prev,
      members: [...members],
    }));
    hostConnectionsRef.current.forEach((conn) => {
      safeSend(conn, {
        type: 'LOBBY_SYNC',
        roomCode,
        startingMoney: onlineStartingMoneyRef.current,
        members,
      });
    });
  }, []);

  const handleCreateOnlineRoom = useCallback(
    (hostProfile: PlayerSetupConfig, startingMoney: number) => {
      if (detectNonLaptopDevice()) {
        void enterFullscreen();
      }
      cleanupPeer();
      onlineStartingMoneyRef.current = startingMoney;
      setOnlineState({
        role: null,
        roomCode: '',
        status: 'connecting',
        members: [],
        localPlayerId: null,
      });

      const attemptCreate = (triesLeft: number) => {
        const roomCode = generateRoomCode(5);
        const peer = createPeerInstance(getHostPeerId(roomCode));
        peerRef.current = peer;

        peer.on('open', (id) => {
          const hostMember: OnlineLobbyMember = {
            peerId: id,
            playerId: 1,
            name: hostProfile.name,
            character: hostProfile.character,
            color: hostProfile.color,
            colorName: hostProfile.colorName,
            isHost: true,
          };
          onlineMembersRef.current = [hostMember];
          setOnlineState({
            role: 'host',
            roomCode,
            status: 'waiting',
            members: [hostMember],
            localPlayerId: 1,
          });
        });

        peer.on('connection', (conn) => {
          conn.on('data', (raw) => {
            const packet = raw as PeerPacket;
            if (!packet || typeof packet !== 'object') return;

            if (packet.type === 'JOIN_REQUEST') {
              if (phaseRef.current !== 'LOBBY') {
                safeSend(conn, {
                  type: 'JOIN_REJECTED',
                  reason: 'Permainan di room ini sudah dimulai.',
                });
                return;
              }
              if (onlineMembersRef.current.length >= 4) {
                safeSend(conn, {
                  type: 'JOIN_REJECTED',
                  reason: 'Room sudah penuh (maksimal 4 pemain).',
                });
                return;
              }

              const nextId =
                Math.max(0, ...onlineMembersRef.current.map((m) => m.playerId)) +
                1;
              const newMember: OnlineLobbyMember = {
                peerId: conn.peer,
                playerId: nextId,
                name: packet.name || `Pemain ${nextId}`,
                character: packet.character,
                color: packet.color,
                colorName: packet.colorName,
                isHost: false,
              };
              hostConnectionsRef.current.set(conn.peer, conn);
              onlineMembersRef.current = [...onlineMembersRef.current, newMember];
              safeSend(conn, {
                type: 'JOIN_ACCEPTED',
                assignedPlayerId: nextId,
              });
              broadcastLobbyMembers(roomCode);
            } else if (packet.type === 'UPDATE_PROFILE') {
              onlineMembersRef.current = onlineMembersRef.current.map((m) =>
                m.peerId === conn.peer
                  ? {
                      ...m,
                      name: packet.name || m.name,
                      character: packet.character,
                      color: packet.color,
                      colorName: packet.colorName,
                    }
                  : m
              );
              broadcastLobbyMembers(roomCode);
            } else if (packet.type === 'CLIENT_ACTION') {
              const sender = onlineMembersRef.current.find(
                (m) => m.peerId === conn.peer
              );
              if (sender) {
                processClientActionRef.current(sender.playerId, packet.payload);
              }
            }
          });

          conn.on('close', () => {
            const leaving = onlineMembersRef.current.find(
              (m) => m.peerId === conn.peer
            );
            hostConnectionsRef.current.delete(conn.peer);
            if (phaseRef.current === 'LOBBY') {
              onlineMembersRef.current = onlineMembersRef.current.filter(
                (m) => m.peerId !== conn.peer
              );
              broadcastLobbyMembers(roomCode);
            } else if (leaving) {
              addLog(`${leaving.name} terputus dari room online.`, 'bad');
            }
          });
        });

        peer.on('error', (err) => {
          if (err.type === 'unavailable-id' && triesLeft > 0) {
            peer.destroy();
            attemptCreate(triesLeft - 1);
            return;
          }
          setOnlineState({
            role: null,
            roomCode: '',
            status: 'error',
            errorMsg:
              'Gagal membuat room koneksi PeerJS. Pastikan internet aktif lalu coba lagi.',
            members: [],
            localPlayerId: null,
          });
        });
      };

      attemptCreate(3);
    },
    [addLog, broadcastLobbyMembers, cleanupPeer]
  );

  const handleJoinOnlineRoom = useCallback(
    (roomCodeInput: string, profile: PlayerSetupConfig) => {
      if (detectNonLaptopDevice()) {
        void enterFullscreen();
      }
      cleanupPeer();
      const code = roomCodeInput.trim().toUpperCase();
      setOnlineState({
        role: null,
        roomCode: code,
        status: 'connecting',
        members: [],
        localPlayerId: null,
      });

      const peer = createPeerInstance();
      peerRef.current = peer;

      peer.on('open', () => {
        const conn = peer.connect(getHostPeerId(code), { reliable: true });
        clientConnRef.current = conn;

        const timeoutTimer = window.setTimeout(() => {
          if (!conn.open) {
            cleanupPeer();
            setOnlineState({
              role: null,
              roomCode: '',
              status: 'error',
              errorMsg: `Room "${code}" tidak ditemukan atau Host belum siap.`,
              members: [],
              localPlayerId: null,
            });
          }
        }, 9000);

        conn.on('open', () => {
          window.clearTimeout(timeoutTimer);
          safeSend(conn, {
            type: 'JOIN_REQUEST',
            name: profile.name,
            character: profile.character,
            color: profile.color,
            colorName: profile.colorName,
          });
        });

        conn.on('data', (raw) => {
          const packet = raw as PeerPacket;
          if (!packet || typeof packet !== 'object') return;

          if (packet.type === 'JOIN_ACCEPTED') {
            setOnlineState((prev) => ({
              ...prev,
              role: 'client',
              roomCode: code,
              status: 'waiting',
              localPlayerId: packet.assignedPlayerId,
            }));
          } else if (packet.type === 'JOIN_REJECTED') {
            window.clearTimeout(timeoutTimer);
            cleanupPeer();
            setOnlineState({
              role: null,
              roomCode: '',
              status: 'error',
              errorMsg: packet.reason,
              members: [],
              localPlayerId: null,
            });
          } else if (packet.type === 'LOBBY_SYNC') {
            setOnlineState((prev) => ({
              ...prev,
              role: 'client',
              roomCode: packet.roomCode,
              status: 'waiting',
              members: packet.members,
            }));
          } else if (packet.type === 'STATE_SYNC') {
            const s = packet.state;
            if (phaseRef.current === 'LOBBY' && s.phase === 'PLAYING') {
              soundEngine.startBgm();
            }
            if (s.phase === 'GAME_OVER' || s.phase === 'LOBBY') {
              soundEngine.stopBgm();
            }

            setPhase(s.phase);
            setPlayers(s.players);
            setCurrentPlayerIndex(s.currentPlayerIndex);
            setProperties(s.properties);
            setTrapsOnBoard(s.trapsOnBoard);
            setCenterPot(s.centerPot);
            setDice(s.dice);
            setIsRolling(s.isRolling);
            setIsAnimatingTurn(s.isAnimatingTurn);
            setCanRoll(s.canRoll);
            setDoublesCount(s.doublesCount);
            setLogs(s.logs);
            setChatMessages((prev) => {
              const next = s.chatMessages || [];
              if (next.length > prev.length) {
                soundEngine.playChatPop();
              }
              return next;
            });
            setTurnStatusText(s.turnStatusText || '');
            setTurnCount(s.turnCount);
            setWinner(s.winner);

            if (s.activeModal !== null) {
              setActiveModal(s.activeModal);
            } else if (activeModalRef.current?.type !== 'tile_inspect') {
              setActiveModal(null);
            }
          } else if (packet.type === 'GAME_EVENT') {
            const ev = packet.event;
            if (ev.kind === 'SFX') {
              playLocalSfx(ev.sfx);
            } else if (ev.kind === 'SHAKE') {
              setScreenShake(true);
              setTimeout(() => setScreenShake(false), 620);
            } else if (ev.kind === 'DELTA') {
              spawnFloatingDelta(ev.playerId, ev.amount, false);
            } else if (ev.kind === 'THROW_PROP') {
              animateThrowPropVisual(
                ev.fromPlayerId,
                ev.toPlayerId,
                ev.prop,
                null
              );
            }
          } else if (packet.type === 'RETURN_LOBBY') {
            soundEngine.stopBgm();
            setPhase('LOBBY');
            setActiveModal(null);
            setWinner(null);
          }
        });

        conn.on('close', () => {
          soundEngine.stopBgm();
          cleanupPeer();
          setPhase('LOBBY');
          setOnlineState({
            role: null,
            roomCode: '',
            status: 'error',
            errorMsg: 'Koneksi ke Host terputus.',
            members: [],
            localPlayerId: null,
          });
        });
      });

      peer.on('error', () => {
        cleanupPeer();
        setOnlineState({
          role: null,
          roomCode: '',
          status: 'error',
          errorMsg: `Gagal terhubung ke Room "${code}". Periksa kode room & internet.`,
          members: [],
          localPlayerId: null,
        });
      });
    },
    [animateThrowPropVisual, cleanupPeer, playLocalSfx, spawnFloatingDelta]
  );

  const handleUpdateOnlineProfile = useCallback((profile: PlayerSetupConfig) => {
    if (onlineStateRef.current.role === 'host') {
      onlineMembersRef.current = onlineMembersRef.current.map((m) =>
        m.isHost
          ? {
              ...m,
              name: profile.name.trim() || 'Host',
              character: profile.character,
              color: profile.color,
              colorName: profile.colorName,
            }
          : m
      );
      broadcastLobbyMembers(onlineStateRef.current.roomCode);
    } else if (onlineStateRef.current.role === 'client' && clientConnRef.current) {
      safeSend(clientConnRef.current, {
        type: 'UPDATE_PROFILE',
        name: profile.name.trim() || 'Pemain',
        character: profile.character,
        color: profile.color,
        colorName: profile.colorName,
      });
    }
  }, [broadcastLobbyMembers]);

  const handleStartOnlineGame = useCallback(() => {
    if (onlineStateRef.current.role !== 'host') return;
    if (detectNonLaptopDevice()) {
      void enterFullscreen();
    }
    const members = onlineMembersRef.current;
    if (members.length < 2) return;
    const setups: PlayerSetupConfig[] = members.map((m) => ({
      name: m.name,
      character: m.character,
      color: m.color,
      colorName: m.colorName,
    }));
    startGameSession(setups, onlineStartingMoneyRef.current);
  }, [enterFullscreen, startGameSession]);

  const handleLeaveOnlineRoom = useCallback(() => {
    soundEngine.stopBgm();
    cleanupPeer();
    setPhase('LOBBY');
  }, [cleanupPeer]);

  // === UI DISPATCHERS (Local or Online Client -> Host) ===
  const isOnlineMode = onlineState.role !== null;
  const activeTurnPlayer = players[currentPlayerIndex];
  const isLocalTurn =
    !isOnlineMode ||
    (activeTurnPlayer !== undefined &&
      onlineState.localPlayerId !== null &&
      activeTurnPlayer.id === onlineState.localPlayerId);

  const sendActionToHost = (payload: ClientActionPayload) => {
    if (clientConnRef.current && onlineStateRef.current.localPlayerId !== null) {
      safeSend(clientConnRef.current, {
        type: 'CLIENT_ACTION',
        playerId: onlineStateRef.current.localPlayerId,
        payload,
      });
    }
  };

  const handleRollDice = () => {
    if (!isLocalTurn) return;
    if (onlineState.role === 'client') {
      sendActionToHost({ action: 'ROLL_DICE' });
      return;
    }
    void executeRollDice();
  };

  const handlePayJailFine = () => {
    if (!isLocalTurn) return;
    if (onlineState.role === 'client') {
      sendActionToHost({ action: 'PAY_JAIL_FINE' });
      return;
    }
    executePayJailFine();
  };

  const handleBuyProperty = (tileId: number) => {
    if (!isLocalTurn) return;
    if (onlineState.role === 'client') {
      sendActionToHost({ action: 'BUY_PROPERTY', tileId });
      return;
    }
    executeBuyProperty(tileId);
  };

  const handleUpgradeProperty = (tileId: number) => {
    if (!isLocalTurn) return;
    if (onlineState.role === 'client') {
      sendActionToHost({ action: 'UPGRADE_PROPERTY', tileId });
      return;
    }
    executeUpgradeProperty(tileId);
  };

  const handleSkipProperty = () => {
    if (!isLocalTurn) return;
    if (onlineState.role === 'client') {
      sendActionToHost({ action: 'SKIP_PROPERTY' });
      return;
    }
    executeSkipProperty();
  };

  const handleResolveCard = () => {
    if (!isLocalTurn) return;
    if (onlineState.role === 'client') {
      sendActionToHost({ action: 'RESOLVE_CARD' });
      return;
    }
    void executeResolveCard();
  };

  const handleBuyTrap = (trapType: TrapType) => {
    if (!isLocalTurn) return;
    if (onlineState.role === 'client') {
      sendActionToHost({ action: 'BUY_TRAP', trapType });
      return;
    }
    executeBuyTrap(trapType);
  };

  const handleCloseModal = () => {
    if (activeModal?.type === 'tile_inspect') {
      setActiveModal(null);
      return;
    }
    if (!isLocalTurn) return;
    if (onlineState.role === 'client') {
      sendActionToHost({ action: 'CLOSE_MODAL' });
      return;
    }
    executeCloseModal();
  };

  const handleStartPlaceTrap = (trapType: TrapType) => {
    if (!isLocalTurn) return;
    setPlacingTrapType((prev) => (prev === trapType ? null : trapType));
  };

  const handleTileClick = (tile: TileDefinition) => {
    if (placingTrapType && isLocalTurn) {
      const isCorner =
        tile.kind === 'start' ||
        tile.kind === 'jail' ||
        tile.kind === 'goto_jail' ||
        tile.kind === 'free_parking';
      const alreadyHasTrap = trapsRef.current.some((t) => t.tileId === tile.id);
      if (isCorner || alreadyHasTrap) {
        soundEngine.playScold();
        return;
      }

      if (onlineState.role === 'client') {
        sendActionToHost({
          action: 'PLACE_TRAP',
          trapType: placingTrapType,
          tileId: tile.id,
        });
        setPlacingTrapType(null);
        return;
      }

      const curr = playersRef.current[currentPlayerIndexRef.current];
      if (curr) {
        executePlaceTrap(curr.id, placingTrapType, tile.id);
      }
      return;
    }

    if (!activeModal && !isAnimatingTurn) {
      setActiveModal({ type: 'tile_inspect', tileId: tile.id });
    }
  };

  const handleThrowProp = (
    fromPlayerId: number,
    toPlayerId: number,
    prop: ThrowablePropType,
    originElement: HTMLElement | null
  ) => {
    if (onlineState.role === 'client') {
      sendActionToHost({
        action: 'THROW_PROP',
        fromPlayerId,
        toPlayerId,
        prop,
      });
      return;
    }
    executeThrowProp(fromPlayerId, toPlayerId, prop, originElement);
  };

  const handleSendChat = (senderId: number, text: string) => {
    if (onlineState.role === 'client') {
      sendActionToHost({
        action: 'SEND_CHAT',
        senderId,
        text,
      });
      return;
    }
    executeSendChat(senderId, text);
  };

  const handleReturnToLobby = () => {
    gameSessionIdRef.current += 1;
    soundEngine.stopBgm();
    if (onlineState.role === 'host') {
      broadcastPacket({ type: 'RETURN_LOBBY' });
      setPhase('LOBBY');
      setActiveModal(null);
      setWinner(null);
      return;
    }
    cleanupPeer();
    setPhase('LOBBY');
    setActiveModal(null);
    setWinner(null);
  };

  if (phase === 'LOBBY') {
    return (
      <LobbyScreen
        onlineState={onlineState}
        onStartLocalGame={handleStartLocalGame}
        onCreateOnlineRoom={handleCreateOnlineRoom}
        onJoinOnlineRoom={handleJoinOnlineRoom}
        onUpdateOnlineProfile={handleUpdateOnlineProfile}
        onStartOnlineGame={handleStartOnlineGame}
        onLeaveOnlineRoom={handleLeaveOnlineRoom}
        isNonLaptop={isNonLaptop}
        isFullscreen={isFullscreen}
        supportsFullscreen={supportsFullscreen}
        onEnterFullscreen={() => void enterFullscreen()}
      />
    );
  }

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-[#FFF8EB] text-[#2B2118] flex flex-col select-none">
      {/* Compact Top Bar */}
      <header className="shrink-0 bg-white border-b-[2.5px] border-[#2B2118] px-2.5 sm:px-5 py-1.5 sm:py-2 flex items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <div className="font-display text-sm sm:text-lg font-bold tracking-tight text-[#2B2118] truncate">
            MONOPOLI : <span className="text-orange-600">DRAMA KELUARGA</span>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-2 text-xs font-bold text-[#6B5847] shrink-0">
          {isOnlineMode && (
            <>
              <span className="inline-flex items-center gap-1 text-sky-700">
                <Wifi className="w-3.5 h-3.5" />
                Room {onlineState.roomCode}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>Putaran {turnCount}</span>
          <span aria-hidden="true">·</span>
          <span>
            Aktif: {players.filter((p) => !p.bankrupt).length}/{players.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isOnlineMode && (
            <span className="lg:hidden inline-flex items-center gap-1 text-[10px] font-extrabold text-sky-700 bg-sky-50 border border-sky-300 px-1.5 py-0.5 rounded-lg">
              <Wifi className="w-3 h-3" />
              {onlineState.roomCode}
            </span>
          )}

          <button
            type="button"
            onClick={() => openMenu('players')}
            aria-label="Buka Menu"
            className="cartoon-btn px-2.5 py-1 sm:py-1.5 rounded-xl bg-amber-300 hover:bg-amber-400 text-[#2B2118] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Menu className="w-4 h-4" />
            <span>Menu</span>
          </button>

          {supportsFullscreen && (
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
              className="cartoon-btn px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl bg-[#FFF8EB] hover:bg-amber-100 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4 text-sky-700" />
              ) : (
                <Maximize2 className="w-4 h-4 text-sky-700" />
              )}
              <span className="hidden md:inline">
                {isFullscreen ? 'Keluar' : 'Layar Penuh'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
            title={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
            className="cartoon-btn px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl bg-[#FFF8EB] hover:bg-amber-100 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-600" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-700" />
            )}
            <span className="hidden md:inline">{muted ? 'Bisu' : 'Suara'}</span>
          </button>

          <button
            type="button"
            onClick={handleReturnToLobby}
            aria-label="Kembali ke Lobby"
            className="hidden sm:inline-flex cartoon-btn px-2.5 py-1 sm:py-1.5 rounded-xl bg-white hover:bg-amber-50 text-xs font-bold items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4 text-orange-600" />
            <span className="hidden md:inline">Lobby</span>
          </button>
        </div>
      </header>

      {/* Mandatory Fullscreen Enforcement Prompt on Non-Laptop Devices */}
      {isNonLaptop && supportsFullscreen && !isFullscreen && (
        <button
          type="button"
          onClick={() => void enterFullscreen()}
          className="shrink-0 w-full bg-orange-500 hover:bg-orange-600 text-white border-b-2 border-[#2B2118] px-3 py-1.5 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer z-25"
        >
          <Maximize2 className="w-3.5 h-3.5 shrink-0 animate-pulse" />
          <span>Mode Layar Penuh Wajib di HP/Tablet — Ketuk di Sini!</span>
        </button>
      )}

      {/* Main Viewport-Locked Arena */}
      <main className="flex-1 min-h-0 w-full overflow-hidden">
        {/* Desktop Cockpit Layout (xl+) */}
        <div className="hidden xl:grid xl:grid-cols-[minmax(0,1fr)_350px] gap-3 p-3 max-w-[1600px] mx-auto h-full min-h-0">
          <div className="h-full min-h-0 min-w-0 flex items-center justify-center">
            <GameBoard
              players={players}
              currentPlayerId={activeTurnPlayer?.id ?? -1}
              currentPlayer={activeTurnPlayer}
              properties={properties}
              trapsOnBoard={trapsOnBoard}
              centerPot={centerPot}
              dice={dice}
              isRolling={isRolling}
              isAnimatingTurn={isAnimatingTurn}
              canRoll={canRoll}
              doublesCount={doublesCount}
              turnStatusText={turnStatusText}
              isOnlineMode={isOnlineMode}
              localPlayerId={onlineState.localPlayerId}
              isLocalTurn={isLocalTurn}
              placingTrapType={placingTrapType}
              screenShake={screenShake}
              floatingDeltas={floatingDeltas}
              hitReactions={hitReactions}
              onRollDice={handleRollDice}
              onPayJailFine={handlePayJailFine}
              onTileClick={handleTileClick}
              onCancelTrapMode={() => setPlacingTrapType(null)}
            />
          </div>

          <aside className="h-full min-h-0 overflow-hidden">
            <PlayerSidebar
              players={players}
              currentPlayerIndex={currentPlayerIndex}
              properties={properties}
              logs={logs}
              chatMessages={chatMessages}
              isOnlineMode={isOnlineMode}
              localPlayerId={onlineState.localPlayerId}
              onOpenThrowModal={() => setQuickThrowOpen(true)}
              onOpenTrapMenu={() => openMenu('traps')}
              onSendChat={handleSendChat}
            />
          </aside>
        </div>

        {/* Mobile & Tablet Edge-to-Edge Viewport Layout (< xl) */}
        <div className="flex xl:hidden flex-col h-full min-h-0 w-full">
          {/* Compact Player Mini-Strip (hidden on ultra-short landscape phones; accessible anytime via Menu) */}
          <div className="shrink-0 px-2 pt-1.5 pb-1 grid grid-cols-2 sm:grid-cols-4 gap-1.5 [@media(max-height:520px)]:hidden">
            {players.map((p, idx) => {
              const isActive = idx === currentPlayerIndex && !p.bankrupt;
              const cMeta =
                CHARACTER_LIST.find((c) => c.id === p.character) ||
                CHARACTER_LIST[0];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => openMenu('players')}
                  className={`rounded-xl px-2 py-1 flex items-center gap-1.5 text-left border-2 transition-all cursor-pointer min-w-0 ${
                    p.bankrupt
                      ? 'bg-slate-200/80 border-slate-400 opacity-60'
                      : isActive
                      ? 'bg-white border-[#2B2118] ring-2 ring-orange-400 shadow-[0_2px_0_#2B2118]'
                      : 'bg-white/90 border-[#D8C7AE]'
                  }`}
                >
                  <div
                    className="w-6 h-6 rounded-full bg-amber-50 flex items-center justify-center shrink-0 overflow-hidden"
                    style={{ border: `2px solid ${p.color}` }}
                  >
                    <SpriteAnimator
                      src={cMeta.spriteUrl}
                      alt={p.name}
                      aspectRatio={cMeta.aspectRatio}
                      animate={false}
                      className="h-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="text-[10px] font-extrabold text-[#2B2118] truncate">
                      {p.name}
                      {isOnlineMode && p.id === onlineState.localPlayerId && ' ★'}
                    </div>
                    <div className="text-[10px] font-extrabold text-emerald-700 tabular-nums truncate">
                      {p.bankrupt ? 'Gugur' : formatCompactRupiah(p.money)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Center Auto-Scaled Board (holds Dice, Kocok Dadu & Status Notification) */}
          <div className="flex-1 min-h-0 min-w-0 px-1.5 py-1 flex items-center justify-center">
            <GameBoard
              players={players}
              currentPlayerId={activeTurnPlayer?.id ?? -1}
              currentPlayer={activeTurnPlayer}
              properties={properties}
              trapsOnBoard={trapsOnBoard}
              centerPot={centerPot}
              dice={dice}
              isRolling={isRolling}
              isAnimatingTurn={isAnimatingTurn}
              canRoll={canRoll}
              doublesCount={doublesCount}
              turnStatusText={turnStatusText}
              isOnlineMode={isOnlineMode}
              localPlayerId={onlineState.localPlayerId}
              isLocalTurn={isLocalTurn}
              placingTrapType={placingTrapType}
              screenShake={screenShake}
              floatingDeltas={floatingDeltas}
              hitReactions={hitReactions}
              onRollDice={handleRollDice}
              onPayJailFine={handlePayJailFine}
              onTileClick={handleTileClick}
              onCancelTrapMode={() => setPlacingTrapType(null)}
            />
          </div>

          {/* Bottom Panel: Live Chat Keluarga + Always-Active Lempar (Left) & Perangkap (Right) */}
          <div className="shrink-0 bg-white border-t-[2.5px] border-[#2B2118] px-2.5 py-1.5 flex flex-col gap-1.5 z-30">
            <LiveChatPanel
              messages={chatMessages}
              players={players}
              currentPlayer={activeTurnPlayer}
              isOnlineMode={isOnlineMode}
              localPlayerId={onlineState.localPlayerId}
              variant="mobile"
              onSendChat={handleSendChat}
            />

            <div className="grid grid-cols-2 gap-2">
              {/* "Lempar" directly to the LEFT of "Perangkap", ALWAYS enabled */}
              <button
                type="button"
                disabled={players.filter((p) => !p.bankrupt).length < 2}
                onClick={() => setQuickThrowOpen(true)}
                aria-label="Lempar Properti"
                className="cartoon-btn py-1.5 px-3 rounded-xl bg-amber-300 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-400 text-[#2B2118] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Send className="w-4 h-4 text-orange-700 shrink-0" />
                <span>Lempar</span>
              </button>

              <button
                type="button"
                onClick={() => openMenu('traps')}
                aria-label="Pasang Perangkap"
                className="cartoon-btn py-1.5 px-3 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Perangkap</span>
                {(activeTurnPlayer?.traps.length || 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] leading-none font-extrabold">
                    {activeTurnPlayer?.traps.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </main>

      <ThrowPropsOverlay flyingThrows={flyingThrows} />

      {/* Quick Anytime Throw Modal (Sendal Jepit, Bantal Sofa, Gumpalan Kertas, Kacang Kulit) */}
      <QuickThrowModal
        open={quickThrowOpen}
        players={players}
        currentPlayer={activeTurnPlayer}
        isOnlineMode={isOnlineMode}
        localPlayerId={onlineState.localPlayerId}
        onClose={() => setQuickThrowOpen(false)}
        onThrowProp={handleThrowProp}
      />

      {/* Anytime Menu Modal (Lempar, Perangkap, Pemain, Log, Suara, Fullscreen, Lobby) */}
      <GameMenuModal
        open={menuOpen}
        initialTab={menuTab}
        players={players}
        currentPlayerIndex={currentPlayerIndex}
        properties={properties}
        logs={logs}
        isOnlineMode={isOnlineMode}
        localPlayerId={onlineState.localPlayerId}
        isLocalTurn={isLocalTurn}
        isAnimatingTurn={isAnimatingTurn}
        canRoll={canRoll}
        placingTrapType={placingTrapType}
        muted={muted}
        isFullscreen={isFullscreen}
        onClose={() => setMenuOpen(false)}
        onStartPlaceTrap={handleStartPlaceTrap}
        onThrowProp={handleThrowProp}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleFullscreen={() => void toggleFullscreen()}
        onReturnToLobby={handleReturnToLobby}
      />

      {/* Pop-up Card, Shop & Trap Reaction Modals */}
      <CardModal
        modal={activeModal}
        players={players}
        properties={properties}
        isLocalTurn={isLocalTurn}
        onBuyProperty={handleBuyProperty}
        onUpgradeProperty={handleUpgradeProperty}
        onSkipProperty={handleSkipProperty}
        onResolveCard={handleResolveCard}
        onBuyTrap={handleBuyTrap}
        onCloseModal={handleCloseModal}
      />

      {/* Victory Celebration Modal */}
      {phase === 'GAME_OVER' && (
        <VictoryModal
          winner={winner}
          players={players}
          properties={properties}
          onPlayAgain={handleReturnToLobby}
        />
      )}
    </div>
  );
}

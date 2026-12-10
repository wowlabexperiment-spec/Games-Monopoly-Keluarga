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
import {
  clearOnlineSession,
  ClientActionPayload,
  createPeerInstance,
  DiscoveredRoomInfo,
  getSlotPeerId,
  loadOnlineSession,
  OnlineLobbyMember,
  PeerPacket,
  ROOM_SLOT_COUNT,
  safeSend,
  saveOnlineSession,
  StoredOnlineSession,
  SyncedGameEvent,
  SyncedGameState,
} from './utils/multiplayer';
import {
  LobbyScreen,
  OnlineSessionInfo,
  PlayerSetupConfig,
  sanitizePlayerName,
} from './components/LobbyScreen';
import { PreloaderScreen } from './components/PreloaderScreen';
import { GameBoard } from './components/GameBoard';
import { CardModal } from './components/CardModal';
import { VictoryModal } from './components/VictoryModal';
import { THROW_PROPS, ThrowPropsOverlay } from './components/ThrowPropsLayer';
import { GameMenuModal, GameMenuTab } from './components/GameMenuModal';
import { Loader2, Maximize2, Smartphone, WifiOff } from 'lucide-react';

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
  slotId: null,
  roomName: '',
  status: 'idle',
  members: [],
  localPlayerId: null,
};

export default function App() {
  const [assetsLoaded, setAssetsLoaded] = useState<boolean>(false);
  const [phase, setPhase] = useState<GamePhase>('LOBBY');
  const [players, setPlayers] = useState<Player[]>([]);
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState<number>(0);
  const [properties, setProperties] = useState<Record<number, PropertyState>>(
    createInitialProperties
  );
  const [trapsOnBoard, setTrapsOnBoard] = useState<TrapOnBoard[]>([]);
  const [centerPot, setCenterPot] = useState<number>(0);
  const [dice, setDice] = useState<[number, number]>([1, 1]);
  const [diceStepPopup, setDiceStepPopup] = useState<{
    playerId: number;
    steps: number;
  } | null>(null);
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
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const [turnStatusText, setTurnStatusText] = useState<string>('');
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [menuTab, setMenuTab] = useState<GameMenuTab>('players');
  const [isNonLaptop, setIsNonLaptop] = useState<boolean>(detectNonLaptopDevice);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    Boolean(getFullscreenElement())
  );
  const [supportsFullscreen] = useState<boolean>(supportsFullscreenApi);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const activeTimersRef = useRef<Set<number>>(new Set());

  const scheduleTimeout = useCallback((fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => {
      activeTimersRef.current.delete(id);
      fn();
    }, ms);
    activeTimersRef.current.add(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    activeTimersRef.current.forEach((id) => window.clearTimeout(id));
    activeTimersRef.current.clear();
  }, []);

  // Online multiplayer state
  const [onlineState, setOnlineState] =
    useState<OnlineSessionInfo>(INITIAL_ONLINE_STATE);
  const [isReconnecting, setIsReconnecting] = useState<boolean>(false);
  const [rejoinNotice, setRejoinNotice] = useState<string>('');
  const onlineStateRef = useRef<OnlineSessionInfo>(onlineState);
  onlineStateRef.current = onlineState;

  const peerRef = useRef<Peer | null>(null);
  const hostConnectionsRef = useRef<Map<string, DataConnection>>(new Map());
  const lastSeenAtRef = useRef<Map<string, number>>(new Map());
  const clientConnRef = useRef<DataConnection | null>(null);
  const clientLastSeenRef = useRef<number>(Date.now());
  const onlineStartingMoneyRef = useRef<number>(1000000);
  const onlineMembersRef = useRef<OnlineLobbyMember[]>([]);
  const activeSlotIdRef = useRef<number | null>(null);
  const activeRoomNameRef = useRef<string>('');
  const heartbeatIntervalRef = useRef<number | null>(null);
  const joinTimeoutRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const rejoinAttemptCountRef = useRef<number>(0);
  const isAutoRejoiningRef = useRef<boolean>(false);
  const intentionalLeaveRef = useRef<boolean>(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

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
  const diceRef = useRef<[number, number]>(dice);
  const diceStepPopupRef = useRef<{ playerId: number; steps: number } | null>(
    diceStepPopup
  );
  const isRollingRef = useRef<boolean>(isRolling);
  const turnCountRef = useRef<number>(turnCount);
  const doublesPendingRef = useRef<boolean>(doublesPending);
  const doublesCountRef = useRef<number>(doublesCount);
  const canRollRef = useRef<boolean>(canRoll);
  const isAnimatingTurnRef = useRef<boolean>(isAnimatingTurn);
  const activeModalRef = useRef<ActiveModal>(activeModal);
  const logsRef = useRef<GameLogEntry[]>(logs);
  const chatMessagesRef = useRef<ChatMessage[]>(chatMessages);
  const turnStatusTextRef = useRef<string>(turnStatusText);
  const winnerRef = useRef<Player | null>(winner);
  const pendingTrapActionRef = useRef<(() => void) | null>(null);
  const gameSessionIdRef = useRef<number>(0);
  const menuOpenRef = useRef<boolean>(menuOpen);
  const menuTabRef = useRef<GameMenuTab>(menuTab);

  phaseRef.current = phase;
  playersRef.current = players;
  currentPlayerIndexRef.current = currentPlayerIndex;
  propertiesRef.current = properties;
  trapsRef.current = trapsOnBoard;
  centerPotRef.current = centerPot;
  diceRef.current = dice;
  diceStepPopupRef.current = diceStepPopup;
  isRollingRef.current = isRolling;
  turnCountRef.current = turnCount;
  doublesPendingRef.current = doublesPending;
  doublesCountRef.current = doublesCount;
  canRollRef.current = canRoll;
  isAnimatingTurnRef.current = isAnimatingTurn;
  activeModalRef.current = activeModal;
  logsRef.current = logs;
  chatMessagesRef.current = chatMessages;
  turnStatusTextRef.current = turnStatusText;
  winnerRef.current = winner;
  menuOpenRef.current = menuOpen;
  menuTabRef.current = menuTab;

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

  const lockLandscapeOrientation = useCallback(async () => {
    try {
      const orientation = window.screen?.orientation as
        | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
        | undefined;
      if (orientation?.lock) {
        await orientation.lock('landscape');
      }
    } catch {
      // Safari iOS / desktop / non-fullscreen browsers may reject orientation.lock
    }
  }, []);

  const enterFullscreen = useCallback(async () => {
    try {
      if (!getFullscreenElement()) {
        const el = document.documentElement as HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
        };
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      }
      setIsFullscreen(Boolean(getFullscreenElement()));
    } catch {
      // Browser may block fullscreen if gesture/iframe restricts it
    }
    await lockLandscapeOrientation();
  }, [lockLandscapeOrientation]);

  // Automatically request fullscreen & landscape lock on the player's first mobile touch/click
  useEffect(() => {
    if (!assetsLoaded || !isNonLaptop) return;
    let triggered = false;
    const handleFirstMobileInteraction = () => {
      if (triggered) return;
      triggered = true;
      void enterFullscreen();
    };
    document.addEventListener('pointerdown', handleFirstMobileInteraction, {
      once: true,
      capture: true,
      passive: true,
    });
    document.addEventListener('touchstart', handleFirstMobileInteraction, {
      once: true,
      capture: true,
      passive: true,
    });
    document.addEventListener('click', handleFirstMobileInteraction, {
      once: true,
      capture: true,
      passive: true,
    });
    return () => {
      document.removeEventListener('pointerdown', handleFirstMobileInteraction, true);
      document.removeEventListener('touchstart', handleFirstMobileInteraction, true);
      document.removeEventListener('click', handleFirstMobileInteraction, true);
    };
  }, [assetsLoaded, isNonLaptop, enterFullscreen]);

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
    if (tab === 'chat') {
      setUnreadChatCount(0);
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // ignore
      }
      wakeLockRef.current = null;
    }
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (typeof navigator === 'undefined') return;
    try {
      const nav = navigator as Navigator & {
        wakeLock?: {
          request: (type: 'screen') => Promise<{
            release: () => Promise<void>;
            addEventListener?: (type: string, listener: () => void) => void;
          }>;
        };
      };
      if (!nav.wakeLock || wakeLockRef.current) return;
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      sentinel.addEventListener?.('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null;
        }
      });
    } catch {
      // Browser/battery-saver/iframe may disallow Wake Lock
    }
  }, []);

  // Keep Host mobile screen awake while waiting for guests or hosting an online room
  useEffect(() => {
    if (onlineState.role !== 'host') {
      void releaseWakeLock();
      return;
    }

    void acquireWakeLock();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && onlineStateRef.current.role === 'host') {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void releaseWakeLock();
    };
  }, [acquireWakeLock, onlineState.role, releaseWakeLock]);

  const cleanupPeer = useCallback(
    (preserveSession = false) => {
      if (heartbeatIntervalRef.current !== null) {
        window.clearInterval(heartbeatIntervalRef.current);
        heartbeatIntervalRef.current = null;
      }
      if (joinTimeoutRef.current !== null) {
        window.clearTimeout(joinTimeoutRef.current);
        joinTimeoutRef.current = null;
      }
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      hostConnectionsRef.current.forEach((conn) => {
        try {
          conn.close();
        } catch {
          // ignore
        }
      });
      hostConnectionsRef.current.clear();
      lastSeenAtRef.current.clear();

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

      if (!preserveSession) {
        clearOnlineSession();
        isAutoRejoiningRef.current = false;
        rejoinAttemptCountRef.current = 0;
        setIsReconnecting(false);
        onlineMembersRef.current = [];
        activeSlotIdRef.current = null;
        activeRoomNameRef.current = '';
        setOnlineState(INITIAL_ONLINE_STATE);
        void releaseWakeLock();
      }
    },
    [releaseWakeLock]
  );

  useEffect(() => {
    return () => {
      clearAllTimers();
      soundEngine.stopBgm();
      cleanupPeer(true);
    };
  }, [cleanupPeer, clearAllTimers]);

  const broadcastPacket = useCallback((packet: PeerPacket) => {
    if (onlineStateRef.current.role !== 'host') return;
    hostConnectionsRef.current.forEach((conn) => {
      safeSend(conn, packet);
    });
  }, []);

  const buildStateSnapshot = useCallback((): SyncedGameState => {
    const modal = activeModalRef.current;
    return {
      phase: phaseRef.current,
      players: playersRef.current,
      currentPlayerIndex: currentPlayerIndexRef.current,
      properties: propertiesRef.current,
      trapsOnBoard: trapsRef.current,
      centerPot: centerPotRef.current,
      dice: diceRef.current,
      diceStepPopup: diceStepPopupRef.current,
      isRolling: isRollingRef.current,
      isAnimatingTurn: isAnimatingTurnRef.current,
      canRoll: canRollRef.current,
      doublesCount: doublesCountRef.current,
      activeModal:
        modal && (modal.type === 'tile_inspect' || modal.type === 'card_inspect')
          ? null
          : modal,
      logs: logsRef.current,
      chatMessages: chatMessagesRef.current,
      turnStatusText: turnStatusTextRef.current,
      turnCount: turnCountRef.current,
      winner: winnerRef.current,
    };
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
      diceStepPopup,
      isRolling,
      isAnimatingTurn,
      canRoll,
      doublesCount,
      activeModal:
        activeModal &&
        (activeModal.type === 'tile_inspect' || activeModal.type === 'card_inspect')
          ? null
          : activeModal,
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
    diceStepPopup,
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
    scheduleTimeout(() => setScreenShake(false), 620);
    if (onlineStateRef.current.role === 'host') {
      broadcastPacket({ type: 'GAME_EVENT', event: { kind: 'SHAKE' } });
    }
  }, [broadcastPacket, scheduleTimeout]);

  const spawnFloatingDelta = useCallback(
    (playerId: number, amount: number, shouldBroadcast = true) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setFloatingDeltas((prev) => [...prev, { id, playerId, amount }]);
      scheduleTimeout(() => {
        setFloatingDeltas((prev) => prev.filter((d) => d.id !== id));
      }, 1550);

      if (shouldBroadcast && onlineStateRef.current.role === 'host') {
        broadcastPacket({
          type: 'GAME_EVENT',
          event: { kind: 'DELTA', playerId, amount },
        });
      }
    },
    [broadcastPacket, scheduleTimeout]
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

      const stageRect = stageRef.current?.getBoundingClientRect();
      const offsetX = stageRect?.left ?? 0;
      const offsetY = stageRect?.top ?? 0;
      const stageW = stageRect?.width ?? window.innerWidth;
      const stageH = stageRect?.height ?? window.innerHeight;

      const fromPawnEl = document.querySelector(
        `[data-pawn-player-id="${fromPlayerId}"]`
      ) as HTMLElement | null;
      const toPawnEl = document.querySelector(
        `[data-pawn-player-id="${toPlayerId}"]`
      ) as HTMLElement | null;

      const startRect = (fromPawnEl || originElement)?.getBoundingClientRect();
      const endRect = toPawnEl?.getBoundingClientRect();

      const startX = startRect
        ? startRect.left + startRect.width / 2 - offsetX
        : stageW * 0.75;
      const startY = startRect
        ? startRect.top + startRect.height / 2 - offsetY
        : stageH * 0.5;
      const endX = endRect
        ? endRect.left + endRect.width / 2 - offsetX
        : stageW * 0.35;
      const endY = endRect
        ? endRect.top + endRect.height / 2 - offsetY
        : stageH * 0.4;

      const id = `throw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      soundEngine.playThrowWhoosh();
      setFlyingThrows((prev) => [
        ...prev,
        { id, prop, fromPlayerId, toPlayerId, startX, startY, endX, endY },
      ]);

      scheduleTimeout(() => {
        soundEngine.playPropImpact(prop);
        setHitReactions((prev) => ({
          ...prev,
          [toPlayerId]: propMeta.reaction,
        }));
      }, 700);

      scheduleTimeout(() => {
        setFlyingThrows((prev) => prev.filter((item) => item.id !== id));
      }, 770);

      scheduleTimeout(() => {
        setHitReactions((prev) => {
          const copy = { ...prev };
          delete copy[toPlayerId];
          return copy;
        });
      }, 1250);
    },
    [scheduleTimeout]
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
      const aliveConnected = updatedPlayers.filter(
        (p) => !p.bankrupt && !p.isDisconnected
      );
      if (aliveConnected.length <= 1 && updatedPlayers.length > 1) {
        const winPlayer =
          aliveConnected[0] ||
          updatedPlayers.find((p) => !p.bankrupt) ||
          updatedPlayers[0];
        winnerRef.current = winPlayer;
        phaseRef.current = 'GAME_OVER';
        setWinner(winPlayer);
        setPhase('GAME_OVER');
        clearOnlineSession();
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
      clearAllTimers();
      gameSessionIdRef.current += 1;
      const newPlayers: Player[] = setups.map((cfg, idx) => {
        const charMeta =
          CHARACTER_LIST.find((c) => c.id === cfg.character) || CHARACTER_LIST[0];
        return {
          id: idx + 1,
          name: sanitizePlayerName(cfg.name).trim() || charMeta.defaultName,
          character: charMeta.id,
          color: charMeta.color,
          colorName: charMeta.colorName,
          money: startingMoney,
          position: 0,
          inJail: false,
          jailTurns: 0,
          skipTurns: 0,
          scoldedRounds: 0,
          traps: [TRAP_TYPES[idx % TRAP_TYPES.length]],
          collectedCards: [],
          bankrupt: false,
          isWalking: false,
          isDisconnected: false,
        };
      });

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
      setDiceStepPopup(null);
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
      setUnreadChatCount(0);
      setMenuOpen(false);
      setFloatingDeltas([]);
      setFlyingThrows([]);
      setHitReactions({});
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
    [clearAllTimers]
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
      if (!candidate.bankrupt && !candidate.isDisconnected) {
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
    setIsAnimatingTurn(false);
    const nextName = playersRef.current[nextIdx]?.name ?? '';
    turnStatusTextRef.current = `Giliran ${nextName} Jalan!`;
    setTurnStatusText(`Giliran ${nextName} Jalan!`);
  }, [addLog, checkWinnerOrBankrupt, emitSfx]);

  const advanceToNextPlayerRef = useRef(advanceToNextPlayer);
  advanceToNextPlayerRef.current = advanceToNextPlayer;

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
        !currentPlayer.isDisconnected &&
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
        await sleep(450);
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
        scheduleTimeout(() => emitSfx('sticky'), 120);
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
        scheduleTimeout(() => emitSfx('sticky'), 120);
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
        scheduleTimeout(() => emitSfx('explosion'), 120);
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
        scheduleTimeout(() => emitSfx('scold'), 120);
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
      scheduleTimeout,
      triggerShake,
      walkSteps,
    ]
  );

  const executeRollDice = useCallback(
    async (requesterPlayerId?: number) => {
      const player = playersRef.current[currentPlayerIndexRef.current];
      // Strict online turn-ownership guard: Host/other players may never roll someone else's dice
      if (onlineStateRef.current.role !== null) {
        const actorId =
          requesterPlayerId ?? onlineStateRef.current.localPlayerId;
        if (!player || actorId === null || actorId !== player.id) {
          return;
        }
      }
      if (
        !player ||
        player.bankrupt ||
        player.isDisconnected ||
        isAnimatingTurnRef.current ||
        !canRollRef.current
      ) {
        return;
      }

    const sessionId = gameSessionIdRef.current;
    canRollRef.current = false;
    isAnimatingTurnRef.current = true;
    setCanRoll(false);
    setIsAnimatingTurn(true);
    setDiceStepPopup(null);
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

    const showDiceStepsThenWalk = async () => {
      setDiceStepPopup({ playerId: player.id, steps: total });
      await sleep(750);
      if (gameSessionIdRef.current !== sessionId) return null;
      setDiceStepPopup(null);
      return walkSteps(player.id, total, 1);
    };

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
        const landingPos = await showDiceStepsThenWalk();
        if (landingPos === null || gameSessionIdRef.current !== sessionId) return;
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
          const landingPos = await showDiceStepsThenWalk();
          if (landingPos === null || gameSessionIdRef.current !== sessionId) return;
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

    const landingPos = await showDiceStepsThenWalk();
    if (landingPos === null || gameSessionIdRef.current !== sessionId) return;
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

    // Save Drama / Rezeki card to player's collected card rack
    playersRef.current = playersRef.current.map((p) =>
      p.id === playerId
        ? { ...p, collectedCards: [card, ...(p.collectedCards || [])] }
        : p
    );
    setPlayers(playersRef.current);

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

      scheduleTimeout(() => {
        addLog(
          `${fromPlayer.name} melempar ${propMeta.name} ke ${toPlayer.name}! (${propMeta.reaction})`,
          prop === 'bunga' ? 'good' : 'trap'
        );
      }, 700);
    },
    [addLog, animateThrowPropVisual, broadcastPacket, scheduleTimeout]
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
    if (!menuOpenRef.current || menuTabRef.current !== 'chat') {
      setUnreadChatCount((c) => c + 1);
    }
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
      if (payload.action === 'PLACE_TRAP') {
        executePlaceTrap(playerId, payload.trapType, payload.tileId);
        return;
      }

      const activePlayer = playersRef.current[currentPlayerIndexRef.current];
      if (!activePlayer || activePlayer.id !== playerId) return;

      switch (payload.action) {
        case 'ROLL_DICE':
          void executeRollDice(playerId);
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
  const broadcastLobbyMembers = useCallback(
    (slotId: number, roomName: string) => {
      const members = onlineMembersRef.current;
      setOnlineState((prev) => ({
        ...prev,
        slotId,
        roomName,
        members: [...members],
      }));
      hostConnectionsRef.current.forEach((conn) => {
        safeSend(conn, {
          type: 'LOBBY_SYNC',
          slotId,
          roomName,
          startingMoney: onlineStartingMoneyRef.current,
          members,
        });
      });
    },
    []
  );

  const handleGuestDisconnected = useCallback(
    (peerId: string) => {
      if (onlineStateRef.current.role !== 'host') return;
      const leaving = onlineMembersRef.current.find((m) => m.peerId === peerId);
      hostConnectionsRef.current.delete(peerId);
      lastSeenAtRef.current.delete(peerId);
      if (!leaving || leaving.isHost) return;

      const slotId =
        activeSlotIdRef.current ?? onlineStateRef.current.slotId ?? 1;
      const roomName =
        activeRoomNameRef.current || onlineStateRef.current.roomName;

      if (phaseRef.current === 'LOBBY') {
        onlineMembersRef.current = onlineMembersRef.current.filter(
          (m) => m.peerId !== peerId
        );
        broadcastLobbyMembers(slotId, roomName);
        return;
      }

      if (phaseRef.current !== 'PLAYING') return;

      const targetPlayer = playersRef.current.find(
        (p) => p.id === leaving.playerId
      );
      if (!targetPlayer || targetPlayer.bankrupt || targetPlayer.isDisconnected) {
        return;
      }

      const updatedPlayers = playersRef.current.map((p) =>
        p.id === leaving.playerId
          ? { ...p, isDisconnected: true, isWalking: false }
          : p
      );
      playersRef.current = updatedPlayers;
      setPlayers(updatedPlayers);
      addLog(
        `${targetPlayer.name} terputus koneksi dan berstatus KELUAR sementara.`,
        'bad'
      );

      if (checkWinnerOrBankrupt(updatedPlayers)) {
        const winSnap = buildStateSnapshot();
        broadcastPacket({ type: 'FULL_STATE_SYNC', state: winSnap });
        return;
      }

      const activeTurnPlayer = playersRef.current[currentPlayerIndexRef.current];
      if (activeTurnPlayer && activeTurnPlayer.id === leaving.playerId) {
        gameSessionIdRef.current += 1;
        activeModalRef.current = null;
        pendingTrapActionRef.current = null;
        diceStepPopupRef.current = null;
        isRollingRef.current = false;
        isAnimatingTurnRef.current = false;
        canRollRef.current = false;
        doublesPendingRef.current = false;

        setActiveModal(null);
        setDiceStepPopup(null);
        setIsRolling(false);
        setIsAnimatingTurn(false);
        setCanRoll(false);
        setDoublesPending(false);

        void advanceToNextPlayerRef.current();
      }
    },
    [
      addLog,
      broadcastLobbyMembers,
      broadcastPacket,
      buildStateSnapshot,
      checkWinnerOrBankrupt,
    ]
  );

  const handleGuestDisconnectedRef = useRef(handleGuestDisconnected);
  handleGuestDisconnectedRef.current = handleGuestDisconnected;

  const applySyncedState = useCallback((s: SyncedGameState) => {
    if (phaseRef.current === 'LOBBY' && s.phase === 'PLAYING') {
      soundEngine.startBacksound();
    }
    if (s.phase === 'GAME_OVER') {
      clearOnlineSession();
      isAutoRejoiningRef.current = false;
      setIsReconnecting(false);
      soundEngine.stopBgm();
    } else if (s.phase === 'LOBBY') {
      soundEngine.startBacksound();
    }

    phaseRef.current = s.phase;
    playersRef.current = s.players;
    currentPlayerIndexRef.current = s.currentPlayerIndex;
    propertiesRef.current = s.properties;
    trapsRef.current = s.trapsOnBoard;
    centerPotRef.current = s.centerPot;
    diceRef.current = s.dice;
    diceStepPopupRef.current = s.diceStepPopup ?? null;
    isRollingRef.current = s.isRolling;
    isAnimatingTurnRef.current = s.isAnimatingTurn;
    canRollRef.current = s.canRoll;
    doublesCountRef.current = s.doublesCount;
    logsRef.current = s.logs;
    turnStatusTextRef.current = s.turnStatusText || '';
    turnCountRef.current = s.turnCount;
    winnerRef.current = s.winner;

    setPhase(s.phase);
    setPlayers(s.players);
    setCurrentPlayerIndex(s.currentPlayerIndex);
    setProperties(s.properties);
    setTrapsOnBoard(s.trapsOnBoard);
    setCenterPot(s.centerPot);
    setDice(s.dice);
    setDiceStepPopup(s.diceStepPopup ?? null);
    setIsRolling(s.isRolling);
    setIsAnimatingTurn(s.isAnimatingTurn);
    setCanRoll(s.canRoll);
    setDoublesCount(s.doublesCount);
    setLogs(s.logs);
    setChatMessages((prev) => {
      const next = s.chatMessages || [];
      chatMessagesRef.current = next;
      if (next.length > prev.length) {
        soundEngine.playChatPop();
        if (!menuOpenRef.current || menuTabRef.current !== 'chat') {
          setUnreadChatCount((c) => c + (next.length - prev.length));
        }
      }
      return next;
    });
    setTurnStatusText(s.turnStatusText || '');
    setTurnCount(s.turnCount);
    setWinner(s.winner);

    if (s.activeModal !== null) {
      activeModalRef.current = s.activeModal;
      setActiveModal(s.activeModal);
    } else if (
      activeModalRef.current?.type !== 'tile_inspect' &&
      activeModalRef.current?.type !== 'card_inspect'
    ) {
      activeModalRef.current = null;
      setActiveModal(null);
    }
  }, []);

  const handleCreateOnlineRoom = useCallback(
    (
      hostProfile: PlayerSetupConfig,
      roomNameInput: string,
      startingMoney: number
    ) => {
      if (detectNonLaptopDevice()) {
        void enterFullscreen();
      }
      intentionalLeaveRef.current = false;
      setRejoinNotice('');
      cleanupPeer(false);
      onlineStartingMoneyRef.current = startingMoney;

      const cleanHostName =
        sanitizePlayerName(hostProfile.name).trim() ||
        CHARACTER_LIST.find((c) => c.id === hostProfile.character)?.defaultName ||
        'Host';
      const cleanRoomName =
        roomNameInput.trim().slice(0, 28) || `Rumah ${cleanHostName}`;

      activeRoomNameRef.current = cleanRoomName;

      const attemptSlot = (slotId: number) => {
        if (slotId > ROOM_SLOT_COUNT) {
          cleanupPeer(false);
          setOnlineState({
            role: null,
            slotId: null,
            roomName: '',
            status: 'error',
            errorMsg:
              'Semua 10 slot room aktif sedang penuh. Tunggu sebentar atau coba segarkan lagi.',
            members: [],
            localPlayerId: null,
          });
          return;
        }

        const hostPeerId = getSlotPeerId(slotId);
        activeSlotIdRef.current = slotId;

        const initialHostMember: OnlineLobbyMember = {
          peerId: hostPeerId,
          playerId: 1,
          name: cleanHostName,
          character: hostProfile.character,
          color: hostProfile.color,
          colorName: hostProfile.colorName,
          isHost: true,
        };
        onlineMembersRef.current = [initialHostMember];
        setOnlineState({
          role: 'host',
          slotId,
          roomName: cleanRoomName,
          status: 'connecting',
          members: [initialHostMember],
          localPlayerId: 1,
        });

        const peer = createPeerInstance(hostPeerId);
        peerRef.current = peer;

        peer.on('open', (id) => {
          if (peerRef.current !== peer) return;
          if (onlineMembersRef.current.length === 0) {
            onlineMembersRef.current = [{ ...initialHostMember, peerId: id }];
          } else {
            onlineMembersRef.current = onlineMembersRef.current.map((m) =>
              m.isHost ? { ...m, peerId: id } : m
            );
          }

          saveOnlineSession({
            roomSlotId: slotId,
            roomName: cleanRoomName,
            playerId: 1,
            playerName: cleanHostName,
            character: hostProfile.character,
            role: 'host',
          });

          setOnlineState((prev) => ({
            ...prev,
            role: 'host',
            slotId,
            roomName: cleanRoomName,
            status: 'waiting',
            members: [...onlineMembersRef.current],
            localPlayerId: 1,
          }));

          // 2s heartbeat ping + 5s silence timeout detection for connected guests
          if (heartbeatIntervalRef.current !== null) {
            window.clearInterval(heartbeatIntervalRef.current);
          }
          heartbeatIntervalRef.current = window.setInterval(() => {
            const now = Date.now();
            hostConnectionsRef.current.forEach((conn) => {
              safeSend(conn, { type: 'PING', ts: now });
            });
            onlineMembersRef.current.forEach((member) => {
              if (member.isHost) return;
              const player = playersRef.current.find(
                (p) => p.id === member.playerId
              );
              if (
                phaseRef.current === 'PLAYING' &&
                (!player || player.bankrupt || player.isDisconnected)
              ) {
                return;
              }
              const lastSeen = lastSeenAtRef.current.get(member.peerId);
              if (lastSeen !== undefined && now - lastSeen > 5000) {
                handleGuestDisconnectedRef.current(member.peerId);
              }
            });
          }, 2000);
        });

        peer.on('disconnected', () => {
          if (peerRef.current !== peer || peer.destroyed) return;
          setOnlineState((prev) =>
            prev.role === 'host' ? { ...prev, status: 'connecting' } : prev
          );
          try {
            peer.reconnect();
          } catch {
            // ignore
          }
        });

        peer.on('connection', (conn) => {
          conn.on('data', (raw) => {
            const packet = raw as PeerPacket;
            if (!packet || typeof packet !== 'object') return;

            if (hostConnectionsRef.current.has(conn.peer)) {
              lastSeenAtRef.current.set(conn.peer, Date.now());
            }

            if (packet.type === 'PING') {
              safeSend(conn, { type: 'PONG', ts: packet.ts });
              return;
            }
            if (packet.type === 'PONG') {
              return;
            }

            if (packet.type === 'PING_INFO') {
              const hostMember = onlineMembersRef.current.find((m) => m.isHost);
              safeSend(conn, {
                type: 'ROOM_INFO',
                info: {
                  slotId,
                  peerId: hostPeerId,
                  roomName: activeRoomNameRef.current || cleanRoomName,
                  hostName: hostMember?.name || cleanHostName,
                  playerCount: onlineMembersRef.current.length,
                  maxPlayers: 4,
                  isPlaying: phaseRef.current !== 'LOBBY',
                  takenCharacters: onlineMembersRef.current.map(
                    (m) => m.character
                  ),
                },
              });
              return;
            }

            if (packet.type === 'REJOIN_REQUEST') {
              if (phaseRef.current === 'GAME_OVER') {
                safeSend(conn, {
                  type: 'REJOIN_REJECTED',
                  reason: 'Permainan telah berakhir.',
                });
                return;
              }

              const currentRoomName = activeRoomNameRef.current || cleanRoomName;

              if (phaseRef.current === 'LOBBY') {
                const existingMember = onlineMembersRef.current.find(
                  (m) =>
                    !m.isHost &&
                    (m.playerId === packet.playerId ||
                      m.character === packet.character)
                );
                if (!existingMember) {
                  safeSend(conn, {
                    type: 'REJOIN_REJECTED',
                    reason: 'Permainan telah berakhir.',
                  });
                  return;
                }
                if (existingMember.peerId !== conn.peer) {
                  hostConnectionsRef.current.delete(existingMember.peerId);
                  lastSeenAtRef.current.delete(existingMember.peerId);
                }
                hostConnectionsRef.current.set(conn.peer, conn);
                lastSeenAtRef.current.set(conn.peer, Date.now());
                onlineMembersRef.current = onlineMembersRef.current.map((m) =>
                  m.playerId === existingMember.playerId
                    ? { ...m, peerId: conn.peer }
                    : m
                );
                safeSend(conn, {
                  type: 'REJOIN_ACCEPTED',
                  playerId: existingMember.playerId,
                  slotId,
                  roomName: currentRoomName,
                  members: [...onlineMembersRef.current],
                });
                broadcastLobbyMembers(slotId, currentRoomName);
                return;
              }

              // phaseRef.current === 'PLAYING': match player by playerId or character
              const matchedPlayer =
                playersRef.current.find(
                  (p) =>
                    p.id === packet.playerId &&
                    p.character === packet.character &&
                    !p.bankrupt
                ) ||
                playersRef.current.find(
                  (p) => p.id === packet.playerId && !p.bankrupt
                ) ||
                playersRef.current.find(
                  (p) => p.character === packet.character && !p.bankrupt
                );

              if (!matchedPlayer || matchedPlayer.id === 1) {
                safeSend(conn, {
                  type: 'REJOIN_REJECTED',
                  reason: 'Permainan telah berakhir.',
                });
                return;
              }

              // Replace stale peer connection for this playerId
              const oldMember = onlineMembersRef.current.find(
                (m) => m.playerId === matchedPlayer.id
              );
              if (oldMember && oldMember.peerId !== conn.peer) {
                hostConnectionsRef.current.delete(oldMember.peerId);
                lastSeenAtRef.current.delete(oldMember.peerId);
              }
              hostConnectionsRef.current.set(conn.peer, conn);
              lastSeenAtRef.current.set(conn.peer, Date.now());

              if (oldMember) {
                onlineMembersRef.current = onlineMembersRef.current.map((m) =>
                  m.playerId === matchedPlayer.id
                    ? { ...m, peerId: conn.peer }
                    : m
                );
              } else {
                onlineMembersRef.current = [
                  ...onlineMembersRef.current,
                  {
                    peerId: conn.peer,
                    playerId: matchedPlayer.id,
                    name: matchedPlayer.name,
                    character: matchedPlayer.character,
                    color: matchedPlayer.color,
                    colorName: matchedPlayer.colorName,
                    isHost: false,
                  },
                ];
              }

              // Restore player status (keep exact lastTileIndex position, money, properties, traps & cards)
              const restoredPlayers = playersRef.current.map((p) =>
                p.id === matchedPlayer.id
                  ? { ...p, isDisconnected: false, isWalking: false }
                  : p
              );
              playersRef.current = restoredPlayers;
              setPlayers(restoredPlayers);
              addLog(
                `${matchedPlayer.name} tersambung kembali ke permainan!`,
                'good'
              );

              const fullSnapshot = buildStateSnapshot();
              safeSend(conn, {
                type: 'REJOIN_ACCEPTED',
                playerId: matchedPlayer.id,
                slotId,
                roomName: currentRoomName,
                members: [...onlineMembersRef.current],
                state: fullSnapshot,
              });
              broadcastPacket({
                type: 'FULL_STATE_SYNC',
                state: fullSnapshot,
              });
              return;
            }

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

              const reqPlayer = packet.player;
              const nextId =
                Math.max(0, ...onlineMembersRef.current.map((m) => m.playerId)) +
                1;

              const usedCharacters = new Set(
                onlineMembersRef.current.map((m) => m.character)
              );
              const chosenMeta = CHARACTER_LIST.find(
                (c) => c.id === reqPlayer?.character
              );
              if (!chosenMeta) {
                safeSend(conn, {
                  type: 'JOIN_REJECTED',
                  reason:
                    'Karakter tidak valid. Silakan pilih Ayah, Ibu, Kakak, atau Adek.',
                });
                return;
              }
              if (usedCharacters.has(chosenMeta.id)) {
                safeSend(conn, {
                  type: 'JOIN_REJECTED',
                  reason: `Karakter ${chosenMeta.defaultName} sudah dipakai pemain lain di room ini. Pilih karakter lain yang tersedia.`,
                });
                return;
              }

              const cleanName =
                sanitizePlayerName(reqPlayer?.name || '').trim() ||
                chosenMeta.defaultName;

              const newMember: OnlineLobbyMember = {
                peerId: conn.peer,
                playerId: nextId,
                name: cleanName,
                character: chosenMeta.id,
                color: chosenMeta.color,
                colorName: chosenMeta.colorName,
                isHost: false,
              };

              hostConnectionsRef.current.set(conn.peer, conn);
              lastSeenAtRef.current.set(conn.peer, Date.now());
              onlineMembersRef.current = [
                ...onlineMembersRef.current,
                newMember,
              ];

              safeSend(conn, {
                type: 'JOIN_ACCEPTED',
                assignedPlayerId: nextId,
                assignedCharacter: chosenMeta.id,
                slotId,
                roomName: activeRoomNameRef.current || cleanRoomName,
                players: [...onlineMembersRef.current],
              });
              broadcastLobbyMembers(
                slotId,
                activeRoomNameRef.current || cleanRoomName
              );
            } else if (packet.type === 'UPDATE_PROFILE') {
              const requestedCharMeta =
                CHARACTER_LIST.find((c) => c.id === packet.character) ||
                CHARACTER_LIST[0];
              const usedByOthers = new Set(
                onlineMembersRef.current
                  .filter((m) => m.peerId !== conn.peer)
                  .map((m) => m.character)
              );

              onlineMembersRef.current = onlineMembersRef.current.map((m) => {
                if (m.peerId !== conn.peer) return m;
                const charTaken = usedByOthers.has(requestedCharMeta.id);
                const finalMeta = charTaken
                  ? CHARACTER_LIST.find((c) => c.id === m.character) ||
                    requestedCharMeta
                  : requestedCharMeta;
                return {
                  ...m,
                  name:
                    sanitizePlayerName(packet.name || '').trim() ||
                    finalMeta.defaultName,
                  character: finalMeta.id,
                  color: finalMeta.color,
                  colorName: finalMeta.colorName,
                };
              });
              broadcastLobbyMembers(
                slotId,
                activeRoomNameRef.current || cleanRoomName
              );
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
            handleGuestDisconnectedRef.current(conn.peer);
          });

          conn.on('error', () => {
            handleGuestDisconnectedRef.current(conn.peer);
          });
        });

        peer.on('error', (err) => {
          if (peerRef.current !== peer) return;
          if (err.type === 'unavailable-id') {
            try {
              peer.destroy();
            } catch {
              // ignore
            }
            peerRef.current = null;
            attemptSlot(slotId + 1);
            return;
          }
          cleanupPeer(false);
          setOnlineState({
            role: null,
            slotId: null,
            roomName: '',
            status: 'error',
            errorMsg:
              'Gagal membuat room koneksi PeerJS. Pastikan internet aktif lalu coba lagi.',
            members: [],
            localPlayerId: null,
          });
        });
      };

      attemptSlot(1);
    },
    [
      addLog,
      broadcastLobbyMembers,
      broadcastPacket,
      buildStateSnapshot,
      cleanupPeer,
      enterFullscreen,
    ]
  );

  const handleCancelJoinOnlineRoom = useCallback(() => {
    intentionalLeaveRef.current = true;
    cleanupPeer(false);
    setOnlineState(INITIAL_ONLINE_STATE);
  }, [cleanupPeer]);

  const attachClientConnectionRef = useRef<
    (
      peer: Peer,
      conn: DataConnection,
      slotId: number,
      roomName: string,
      isRejoin: boolean,
      onFinishTimeout?: () => void
    ) => void
  >(() => {});

  const triggerAutoRejoinRef = useRef<(session?: StoredOnlineSession) => void>(
    () => {}
  );

  const triggerAutoRejoin = useCallback(
    (explicitSession?: StoredOnlineSession) => {
      if (intentionalLeaveRef.current) return;
      const stored = explicitSession ?? loadOnlineSession();
      if (!stored || stored.role !== 'client') return;
      if (isAutoRejoiningRef.current) return;

      isAutoRejoiningRef.current = true;
      rejoinAttemptCountRef.current = 0;
      setIsReconnecting(true);
      activeSlotIdRef.current = stored.roomSlotId;
      activeRoomNameRef.current = stored.roomName;
      setOnlineState((prev) => ({
        role: 'client',
        slotId: stored.roomSlotId,
        roomName: stored.roomName,
        status: 'connecting',
        members: prev.members,
        localPlayerId: stored.playerId,
        assignedCharacter: stored.character,
      }));

      const attemptRejoin = () => {
        if (intentionalLeaveRef.current) {
          isAutoRejoiningRef.current = false;
          setIsReconnecting(false);
          return;
        }
        const latestStored = loadOnlineSession();
        if (!latestStored || latestStored.role !== 'client') {
          isAutoRejoiningRef.current = false;
          setIsReconnecting(false);
          return;
        }

        cleanupPeer(true);
        rejoinAttemptCountRef.current += 1;

        const peer = createPeerInstance();
        peerRef.current = peer;
        let settledAttempt = false;
        let attemptTimer: number | null = null;

        const scheduleRetry = (isPeerUnavailable: boolean) => {
          if (settledAttempt || peerRef.current !== peer) return;
          settledAttempt = true;
          if (attemptTimer !== null) {
            window.clearTimeout(attemptTimer);
            attemptTimer = null;
          }
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          peerRef.current = null;

          if (isPeerUnavailable && rejoinAttemptCountRef.current >= 3) {
            clearOnlineSession();
            isAutoRejoiningRef.current = false;
            setIsReconnecting(false);
            cleanupPeer(false);
            setPhase('LOBBY');
            setActiveModal(null);
            setWinner(null);
            setRejoinNotice('Permainan telah berakhir.');
            setOnlineState({
              ...INITIAL_ONLINE_STATE,
              status: 'error',
              errorMsg: 'Permainan telah berakhir.',
            });
            return;
          }

          reconnectTimerRef.current = window.setTimeout(attemptRejoin, 3000);
        };

        attemptTimer = window.setTimeout(() => {
          scheduleRetry(false);
        }, 5500);

        peer.on('open', () => {
          if (settledAttempt || peerRef.current !== peer) return;
          const conn = peer.connect(getSlotPeerId(latestStored.roomSlotId), {
            reliable: true,
          });
          clientConnRef.current = conn;
          attachClientConnectionRef.current(
            peer,
            conn,
            latestStored.roomSlotId,
            latestStored.roomName,
            true,
            () => {
              if (attemptTimer !== null) {
                window.clearTimeout(attemptTimer);
                attemptTimer = null;
              }
              settledAttempt = true;
            }
          );

          conn.on('open', () => {
            if (settledAttempt || peerRef.current !== peer) return;
            settledAttempt = true;
            if (attemptTimer !== null) {
              window.clearTimeout(attemptTimer);
              attemptTimer = null;
            }
            safeSend(conn, {
              type: 'REJOIN_REQUEST',
              playerId: latestStored.playerId,
              playerName: latestStored.playerName,
              character: latestStored.character,
            });
          });
        });

        peer.on('error', (err) => {
          scheduleRetry(err?.type === 'peer-unavailable');
        });
      };

      attemptRejoin();
    },
    [cleanupPeer]
  );

  triggerAutoRejoinRef.current = triggerAutoRejoin;

  const attachClientConnection = useCallback(
    (
      peer: Peer,
      conn: DataConnection,
      slotId: number,
      roomName: string,
      isRejoin: boolean,
      onFinishTimeout?: () => void
    ) => {
      clientLastSeenRef.current = Date.now();

      conn.on('open', () => {
        if (peerRef.current !== peer) return;
        clientLastSeenRef.current = Date.now();

        if (heartbeatIntervalRef.current !== null) {
          window.clearInterval(heartbeatIntervalRef.current);
        }
        heartbeatIntervalRef.current = window.setInterval(() => {
          if (peerRef.current !== peer || peer.destroyed) return;
          const now = Date.now();
          if (conn.open) {
            safeSend(conn, { type: 'PING', ts: now });
          }
          if (
            now - clientLastSeenRef.current > 6000 &&
            (phaseRef.current === 'PLAYING' || Boolean(loadOnlineSession()))
          ) {
            triggerAutoRejoinRef.current();
          }
        }, 2500);
      });

      conn.on('data', (raw) => {
        const packet = raw as PeerPacket;
        if (!packet || typeof packet !== 'object') return;
        clientLastSeenRef.current = Date.now();

        if (packet.type === 'PING') {
          safeSend(conn, { type: 'PONG', ts: packet.ts });
          return;
        }
        if (packet.type === 'PONG') {
          return;
        }

        if (packet.type === 'REJOIN_ACCEPTED') {
          onFinishTimeout?.();
          isAutoRejoiningRef.current = false;
          rejoinAttemptCountRef.current = 0;
          setIsReconnecting(false);
          setRejoinNotice('');
          activeSlotIdRef.current = packet.slotId;
          activeRoomNameRef.current = packet.roomName;

          const matchedMember = packet.members.find(
            (m) => m.playerId === packet.playerId
          );
          if (matchedMember) {
            saveOnlineSession({
              roomSlotId: packet.slotId,
              roomName: packet.roomName,
              playerId: matchedMember.playerId,
              playerName: matchedMember.name,
              character: matchedMember.character,
              role: 'client',
            });
          }

          setOnlineState({
            role: 'client',
            slotId: packet.slotId,
            roomName: packet.roomName,
            status: packet.state ? 'connected' : 'waiting',
            members: packet.members,
            localPlayerId: packet.playerId,
            assignedCharacter: matchedMember?.character,
          });

          if (packet.state) {
            applySyncedState(packet.state);
            if (packet.state.phase === 'PLAYING') {
              soundEngine.startBacksound();
            }
          }
        } else if (packet.type === 'REJOIN_REJECTED') {
          onFinishTimeout?.();
          clearOnlineSession();
          isAutoRejoiningRef.current = false;
          setIsReconnecting(false);
          cleanupPeer(false);
          setPhase('LOBBY');
          setActiveModal(null);
          setWinner(null);
          const msg = packet.reason || 'Permainan telah berakhir.';
          setRejoinNotice(msg);
          setOnlineState({
            ...INITIAL_ONLINE_STATE,
            status: 'error',
            errorMsg: msg,
          });
        } else if (packet.type === 'LOBBY_SYNC') {
          setOnlineState((prev) => ({
            ...prev,
            role: 'client',
            slotId: packet.slotId,
            roomName: packet.roomName,
            status: 'waiting',
            members: packet.members,
          }));
          const me = packet.members.find(
            (m) => m.playerId === onlineStateRef.current.localPlayerId
          );
          if (me) {
            saveOnlineSession({
              roomSlotId: packet.slotId,
              roomName: packet.roomName,
              playerId: me.playerId,
              playerName: me.name,
              character: me.character,
              role: 'client',
            });
          }
        } else if (
          packet.type === 'STATE_SYNC' ||
          packet.type === 'FULL_STATE_SYNC'
        ) {
          applySyncedState(packet.state);
        } else if (packet.type === 'GAME_EVENT') {
          const ev = packet.event;
          if (ev.kind === 'SFX') {
            playLocalSfx(ev.sfx);
          } else if (ev.kind === 'SHAKE') {
            setScreenShake(true);
            scheduleTimeout(() => setScreenShake(false), 620);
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
          soundEngine.startBacksound();
          setPhase('LOBBY');
          setActiveModal(null);
          setWinner(null);
        }
      });

      const handleDisconnect = () => {
        if (peerRef.current !== peer || intentionalLeaveRef.current) return;
        const saved = loadOnlineSession();
        if (
          saved &&
          saved.role === 'client' &&
          (phaseRef.current === 'PLAYING' || isRejoin || onlineStateRef.current.role === 'client')
        ) {
          triggerAutoRejoinRef.current(saved);
          return;
        }
        soundEngine.startBacksound();
        cleanupPeer(false);
        setPhase('LOBBY');
        setOnlineState({
          role: null,
          slotId: null,
          roomName: '',
          status: 'error',
          errorMsg: 'Koneksi ke Host terputus.',
          members: [],
          localPlayerId: null,
        });
      };

      conn.on('close', handleDisconnect);
      conn.on('error', handleDisconnect);
    },
    [
      animateThrowPropVisual,
      applySyncedState,
      cleanupPeer,
      playLocalSfx,
      scheduleTimeout,
      spawnFloatingDelta,
    ]
  );

  attachClientConnectionRef.current = attachClientConnection;

  const handleJoinOnlineRoom = useCallback(
    (room: DiscoveredRoomInfo, profile: PlayerSetupConfig) => {
      if (detectNonLaptopDevice()) {
        void enterFullscreen();
      }
      intentionalLeaveRef.current = false;
      setRejoinNotice('');
      cleanupPeer(false);

      activeSlotIdRef.current = room.slotId;
      activeRoomNameRef.current = room.roomName;

      setOnlineState({
        role: null,
        slotId: room.slotId,
        roomName: room.roomName,
        status: 'connecting',
        members: [],
        localPlayerId: null,
      });

      const peer = createPeerInstance();
      peerRef.current = peer;
      let joinedConfirmed = false;

      joinTimeoutRef.current = window.setTimeout(() => {
        if (!joinedConfirmed && peerRef.current === peer) {
          cleanupPeer(false);
          setOnlineState({
            role: null,
            slotId: null,
            roomName: '',
            status: 'error',
            errorMsg: `Koneksi ke "${room.roomName}" melebihi batas waktu (8 detik). Silakan coba segarkan daftar room.`,
            members: [],
            localPlayerId: null,
          });
        }
      }, 8000);

      peer.on('disconnected', () => {
        if (peerRef.current !== peer || peer.destroyed) return;
        try {
          peer.reconnect();
        } catch {
          // ignore
        }
      });

      peer.on('open', () => {
        if (peerRef.current !== peer) return;
        const conn = peer.connect(room.peerId, { reliable: true });
        clientConnRef.current = conn;
        attachClientConnection(peer, conn, room.slotId, room.roomName, false);

        conn.on('open', () => {
          if (peerRef.current !== peer) return;
          safeSend(conn, {
            type: 'JOIN_REQUEST',
            player: {
              name: profile.name,
              character: profile.character,
              color: profile.color,
              colorName: profile.colorName,
            },
          });
        });

        conn.on('data', (raw) => {
          const packet = raw as PeerPacket;
          if (!packet || typeof packet !== 'object') return;
          if (packet.type === 'JOIN_ACCEPTED') {
            joinedConfirmed = true;
            if (joinTimeoutRef.current !== null) {
              window.clearTimeout(joinTimeoutRef.current);
              joinTimeoutRef.current = null;
            }
            const me = packet.players.find(
              (m) => m.playerId === packet.assignedPlayerId
            );
            saveOnlineSession({
              roomSlotId: packet.slotId,
              roomName: packet.roomName,
              playerId: packet.assignedPlayerId,
              playerName: me?.name || profile.name,
              character: packet.assignedCharacter,
              role: 'client',
            });
            setOnlineState({
              role: 'client',
              slotId: packet.slotId,
              roomName: packet.roomName,
              status: 'waiting',
              members: packet.players,
              localPlayerId: packet.assignedPlayerId,
              assignedCharacter: packet.assignedCharacter,
            });
          } else if (packet.type === 'JOIN_REJECTED') {
            joinedConfirmed = true;
            cleanupPeer(false);
            setOnlineState({
              role: null,
              slotId: null,
              roomName: '',
              status: 'error',
              errorMsg: packet.reason,
              members: [],
              localPlayerId: null,
            });
          }
        });
      });

      peer.on('error', () => {
        if (peerRef.current !== peer) return;
        const saved = loadOnlineSession();
        if (joinedConfirmed && saved && saved.role === 'client') {
          triggerAutoRejoin(saved);
          return;
        }
        cleanupPeer(false);
        setOnlineState({
          role: null,
          slotId: null,
          roomName: '',
          status: 'error',
          errorMsg: `Room "${room.roomName}" tidak dapat dijangkau atau Host sudah keluar.`,
          members: [],
          localPlayerId: null,
        });
      });
    },
    [
      attachClientConnection,
      cleanupPeer,
      enterFullscreen,
      triggerAutoRejoin,
    ]
  );

  // Auto-rejoin on page refresh if a client online session token exists in sessionStorage
  const checkedStoredSessionRef = useRef(false);
  useEffect(() => {
    if (!assetsLoaded || checkedStoredSessionRef.current) return;
    checkedStoredSessionRef.current = true;
    const saved = loadOnlineSession();
    if (!saved) return;
    if (saved.role === 'host') {
      // Host browser refresh destroys authoritative memory state
      clearOnlineSession();
      return;
    }
    if (onlineStateRef.current.role === null) {
      triggerAutoRejoin(saved);
    }
  }, [assetsLoaded, triggerAutoRejoin]);

  const handleUpdateOnlineProfile = useCallback(
    (profile: PlayerSetupConfig) => {
      if (onlineStateRef.current.role === 'host') {
        const requestedMeta =
          CHARACTER_LIST.find((c) => c.id === profile.character) ||
          CHARACTER_LIST[0];
        const usedByOthers = new Set(
          onlineMembersRef.current
            .filter((m) => !m.isHost)
            .map((m) => m.character)
        );
        onlineMembersRef.current = onlineMembersRef.current.map((m) => {
          if (!m.isHost) return m;
          const charTaken = usedByOthers.has(requestedMeta.id);
          const finalMeta = charTaken
            ? CHARACTER_LIST.find((c) => c.id === m.character) || requestedMeta
            : requestedMeta;
          return {
            ...m,
            name: profile.name.trim() || finalMeta.defaultName,
            character: finalMeta.id,
            color: finalMeta.color,
            colorName: finalMeta.colorName,
          };
        });
        const slotId =
          activeSlotIdRef.current ?? onlineStateRef.current.slotId ?? 1;
        const roomName =
          activeRoomNameRef.current || onlineStateRef.current.roomName;
        const hostMember = onlineMembersRef.current.find((m) => m.isHost);
        if (hostMember) {
          saveOnlineSession({
            roomSlotId: slotId,
            roomName,
            playerId: 1,
            playerName: hostMember.name,
            character: hostMember.character,
            role: 'host',
          });
        }
        broadcastLobbyMembers(slotId, roomName);
      } else if (
        onlineStateRef.current.role === 'client' &&
        clientConnRef.current
      ) {
        safeSend(clientConnRef.current, {
          type: 'UPDATE_PROFILE',
          name: profile.name.trim() || 'Pemain',
          character: profile.character,
          color: profile.color,
          colorName: profile.colorName,
        });
      }
    },
    [broadcastLobbyMembers]
  );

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
    intentionalLeaveRef.current = true;
    soundEngine.startBacksound();
    cleanupPeer(false);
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
    if (
      isOnlineMode &&
      (onlineState.localPlayerId === null ||
        activeTurnPlayer?.id !== onlineState.localPlayerId)
    ) {
      return;
    }
    if (
      !isLocalTurn ||
      !canRoll ||
      isAnimatingTurn ||
      activeTurnPlayer?.isDisconnected
    ) {
      return;
    }
    if (onlineState.role === 'client') {
      sendActionToHost({ action: 'ROLL_DICE' });
      return;
    }
    void executeRollDice(onlineState.localPlayerId ?? undefined);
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
    if (
      activeModal?.type === 'tile_inspect' ||
      activeModal?.type === 'card_inspect'
    ) {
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
    setPlacingTrapType((prev) => (prev === trapType ? null : trapType));
  };

  const handleInspectTile = (tile: TileDefinition) => {
    if (!activeModal || activeModal.type === 'tile_inspect' || activeModal.type === 'card_inspect') {
      setActiveModal({ type: 'tile_inspect', tileId: tile.id });
    }
  };

  const handleInspectCard = (card: CardDefinition, playerId: number) => {
    if (!activeModal || activeModal.type === 'tile_inspect' || activeModal.type === 'card_inspect') {
      setActiveModal({ type: 'card_inspect', card, playerId });
    }
  };

  const handleTileClick = (tile: TileDefinition) => {
    if (placingTrapType) {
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

      const placerId =
        onlineState.role !== null
          ? onlineState.localPlayerId
          : playersRef.current[currentPlayerIndexRef.current]?.id ?? null;
      if (placerId !== null) {
        executePlaceTrap(placerId, placingTrapType, tile.id);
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
    intentionalLeaveRef.current = true;
    clearAllTimers();
    gameSessionIdRef.current += 1;
    soundEngine.startBacksound();
    setFloatingDeltas([]);
    setFlyingThrows([]);
    setHitReactions({});
    setMenuOpen(false);
    setUnreadChatCount(0);
    if (onlineState.role === 'host') {
      broadcastPacket({ type: 'RETURN_LOBBY' });
      setPhase('LOBBY');
      setActiveModal(null);
      setWinner(null);
      return;
    }
    cleanupPeer(false);
    setPhase('LOBBY');
    setActiveModal(null);
    setWinner(null);
  };

  return (
    <div className="viewport-letterbox">
      {/* Portrait Orientation Fallback Overlay (iOS Safari / unlocked mobile viewports) */}
      <div
        className="portrait-lock-overlay fixed inset-0 z-[100] bg-[#1D140E]/98 text-[#FFF8EB] flex-col items-center justify-center p-6 text-center select-none"
        role="alert"
        aria-live="polite"
      >
        <div className="w-24 h-24 rounded-3xl bg-amber-400/15 border-2 border-amber-400/50 flex items-center justify-center mb-5 shadow-lg">
          <Smartphone className="w-12 h-12 text-amber-400 animate-rotate-phone" />
        </div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-white mb-2 max-w-xs leading-snug">
          Putar HP ke Posisi Mendatar (Landscape) untuk Bermain
        </h2>
        <p className="text-sm text-amber-200/85 max-w-xs mb-6 leading-relaxed">
          Papan Monopoli Drama Keluarga dirancang optimal dalam tampilan layar mendatar 16:9.
        </p>
        {supportsFullscreen && (
          <button
            type="button"
            onClick={() => void enterFullscreen()}
            className="cartoon-btn px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-display font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
            <span>Masuk Layar Penuh Mendatar</span>
          </button>
        )}
      </div>

      <div ref={stageRef} className="stage-16-9 select-none">
        {isReconnecting && (
          <div
            className="absolute top-[1.6cqh] left-1/2 -translate-x-1/2 z-[95] flex items-center gap-[0.8cqw] px-[1.3cqw] py-[0.7cqh] rounded-[0.9cqw] bg-[#1F140E]/95 text-amber-200 border-[0.16cqw] border-amber-400 shadow-xl max-w-[82%]"
            role="status"
            aria-live="polite"
          >
            <WifiOff className="w-[1.25cqw] h-[1.25cqw] text-amber-400 shrink-0" />
            <Loader2 className="w-[1.15cqw] h-[1.15cqw] animate-spin text-amber-300 shrink-0" />
            <span
              className="font-bold text-white truncate"
              style={{ fontSize: 'clamp(9px, 1.05cqw, 14px)' }}
            >
              Koneksi terputus, mencoba menyambung kembali...
            </span>
            <button
              type="button"
              onClick={handleReturnToLobby}
              className="ml-[0.4cqw] px-[0.75cqw] py-[0.3cqh] rounded-[0.55cqw] bg-rose-600 hover:bg-rose-700 text-white font-extrabold cursor-pointer shrink-0"
              style={{ fontSize: 'clamp(8px, 0.9cqw, 12px)' }}
            >
              Keluar ke Lobby
            </button>
          </div>
        )}

        {!isReconnecting && rejoinNotice && phase === 'LOBBY' && (
          <div
            className="absolute top-[1.6cqh] left-1/2 -translate-x-1/2 z-[95] flex items-center gap-[0.8cqw] px-[1.3cqw] py-[0.7cqh] rounded-[0.9cqw] bg-rose-900/95 text-white border-[0.16cqw] border-rose-300 shadow-xl max-w-[80%]"
            role="alert"
          >
            <span
              className="font-bold truncate"
              style={{ fontSize: 'clamp(9px, 1.05cqw, 14px)' }}
            >
              {rejoinNotice}
            </span>
            <button
              type="button"
              onClick={() => setRejoinNotice('')}
              className="px-[0.7cqw] py-[0.25cqh] rounded-[0.5cqw] bg-white/15 hover:bg-white/25 font-extrabold cursor-pointer shrink-0"
              style={{ fontSize: 'clamp(8px, 0.9cqw, 12px)' }}
            >
              Tutup
            </button>
          </div>
        )}

        {!assetsLoaded ? (
          <PreloaderScreen
            onComplete={() => {
              setAssetsLoaded(true);
              soundEngine.startBacksound();
            }}
          />
        ) : phase === 'LOBBY' ? (
          <LobbyScreen
            onlineState={onlineState}
            onStartLocalGame={handleStartLocalGame}
            onCreateOnlineRoom={handleCreateOnlineRoom}
            onJoinOnlineRoom={handleJoinOnlineRoom}
            onCancelJoinOnlineRoom={handleCancelJoinOnlineRoom}
            onUpdateOnlineProfile={handleUpdateOnlineProfile}
            onStartOnlineGame={handleStartOnlineGame}
            onLeaveOnlineRoom={handleLeaveOnlineRoom}
            isNonLaptop={isNonLaptop}
            isFullscreen={isFullscreen}
            supportsFullscreen={supportsFullscreen}
            onEnterFullscreen={() => void enterFullscreen()}
          />
        ) : (
          <>
            <GameBoard
              players={players}
              currentPlayerId={activeTurnPlayer?.id ?? -1}
              currentPlayer={activeTurnPlayer}
              properties={properties}
              trapsOnBoard={trapsOnBoard}
              centerPot={centerPot}
              dice={dice}
              diceStepPopup={diceStepPopup}
              isRolling={isRolling}
              isAnimatingTurn={isAnimatingTurn}
              canRoll={canRoll}
              isOnlineMode={isOnlineMode}
              localPlayerId={onlineState.localPlayerId}
              isLocalTurn={isLocalTurn}
              placingTrapType={placingTrapType}
              screenShake={screenShake}
              floatingDeltas={floatingDeltas}
              hitReactions={hitReactions}
              unreadChatCount={unreadChatCount}
              onOpenMenu={() => openMenu(unreadChatCount > 0 ? 'chat' : 'players')}
              onRollDice={handleRollDice}
              onPayJailFine={handlePayJailFine}
              onTileClick={handleTileClick}
              onInspectTile={handleInspectTile}
              onInspectCard={handleInspectCard}
              onStartPlaceTrap={handleStartPlaceTrap}
              onCancelTrapMode={() => setPlacingTrapType(null)}
              onThrowProp={handleThrowProp}
            />

            <ThrowPropsOverlay flyingThrows={flyingThrows} />

            {/* Unified Menu Drawer/Modal (Live Chat, Pemain, Cara Main, Suara, Lobby) */}
            <GameMenuModal
              open={menuOpen}
              initialTab={menuTab}
              players={players}
              currentPlayerIndex={currentPlayerIndex}
              properties={properties}
              chatMessages={chatMessages}
              unreadChatCount={unreadChatCount}
              turnCount={turnCount}
              roomCode={
                onlineState.roomName ||
                (onlineState.slotId ? `Slot #${onlineState.slotId}` : '')
              }
              isOnlineMode={isOnlineMode}
              localPlayerId={onlineState.localPlayerId}
              muted={muted}
              isFullscreen={isFullscreen}
              supportsFullscreen={supportsFullscreen}
              onClose={() => setMenuOpen(false)}
              onTabChange={(tab) => {
                setMenuTab(tab);
                if (tab === 'chat') {
                  setUnreadChatCount(0);
                }
              }}
              onSendChat={handleSendChat}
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
          </>
        )}
      </div>
    </div>
  );
}

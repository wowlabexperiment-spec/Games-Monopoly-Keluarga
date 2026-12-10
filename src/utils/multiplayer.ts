import Peer, { DataConnection } from 'peerjs';
import {
  ActiveModal,
  CharacterId,
  ChatMessage,
  GameLogEntry,
  GamePhase,
  Player,
  PropertyState,
  ThrowablePropType,
  TrapOnBoard,
  TrapType,
} from '../types/game';

export type PlayMode = 'local' | 'online';

export const ROOM_SLOT_COUNT = 10;
export const ROOM_SLOT_IDS: number[] = Array.from(
  { length: ROOM_SLOT_COUNT },
  (_, idx) => idx + 1
);
const PEER_SLOT_PREFIX = 'monopoli-keluarga-slot-';

export interface OnlineLobbyMember {
  peerId: string;
  playerId: number;
  name: string;
  character: CharacterId;
  color: string;
  colorName: string;
  isHost: boolean;
}

export interface DiscoveredRoomInfo {
  slotId: number;
  peerId: string;
  roomName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  isPlaying: boolean;
  takenCharacters: CharacterId[];
}

export interface SyncedGameState {
  phase: GamePhase;
  players: Player[];
  currentPlayerIndex: number;
  properties: Record<number, PropertyState>;
  trapsOnBoard: TrapOnBoard[];
  centerPot: number;
  dice: [number, number];
  diceStepPopup: { playerId: number; steps: number } | null;
  isRolling: boolean;
  isAnimatingTurn: boolean;
  canRoll: boolean;
  doublesCount: number;
  activeModal: ActiveModal;
  logs: GameLogEntry[];
  chatMessages: ChatMessage[];
  turnStatusText: string;
  turnCount: number;
  winner: Player | null;
}

export type SyncedGameEvent =
  | {
      kind: 'SFX';
      sfx:
        | 'dice'
        | 'step'
        | 'coin'
        | 'buy'
        | 'trap_trigger'
        | 'sticky'
        | 'explosion'
        | 'scold'
        | 'trap_place'
        | 'surprise'
        | 'victory';
    }
  | { kind: 'SHAKE' }
  | { kind: 'DELTA'; playerId: number; amount: number }
  | {
      kind: 'THROW_PROP';
      fromPlayerId: number;
      toPlayerId: number;
      prop: ThrowablePropType;
    };

export type ClientActionPayload =
  | { action: 'ROLL_DICE' }
  | { action: 'PAY_JAIL_FINE' }
  | { action: 'BUY_PROPERTY'; tileId: number }
  | { action: 'UPGRADE_PROPERTY'; tileId: number }
  | { action: 'SKIP_PROPERTY' }
  | { action: 'RESOLVE_CARD' }
  | { action: 'BUY_TRAP'; trapType: TrapType }
  | { action: 'CLOSE_MODAL' }
  | { action: 'PLACE_TRAP'; trapType: TrapType; tileId: number }
  | {
      action: 'THROW_PROP';
      fromPlayerId: number;
      toPlayerId: number;
      prop: ThrowablePropType;
    }
  | {
      action: 'SEND_CHAT';
      senderId: number;
      text: string;
    };

export type PeerPacket =
  | { type: 'PING_INFO' }
  | { type: 'ROOM_INFO'; info: DiscoveredRoomInfo }
  | {
      type: 'JOIN_REQUEST';
      player: {
        name: string;
        character: CharacterId;
        color?: string;
        colorName?: string;
      };
    }
  | {
      type: 'UPDATE_PROFILE';
      name: string;
      character: CharacterId;
      color: string;
      colorName: string;
    }
  | {
      type: 'JOIN_ACCEPTED';
      assignedPlayerId: number;
      assignedCharacter: CharacterId;
      slotId: number;
      roomName: string;
      players: OnlineLobbyMember[];
    }
  | { type: 'JOIN_REJECTED'; reason: string }
  | {
      type: 'LOBBY_SYNC';
      slotId: number;
      roomName: string;
      startingMoney: number;
      members: OnlineLobbyMember[];
    }
  | { type: 'STATE_SYNC'; state: SyncedGameState }
  | { type: 'FULL_STATE_SYNC'; state: SyncedGameState }
  | {
      type: 'REJOIN_REQUEST';
      playerId: number;
      playerName: string;
      character: CharacterId;
    }
  | {
      type: 'REJOIN_ACCEPTED';
      playerId: number;
      slotId: number;
      roomName: string;
      members: OnlineLobbyMember[];
      state?: SyncedGameState;
    }
  | { type: 'REJOIN_REJECTED'; reason: string }
  | { type: 'GAME_EVENT'; event: SyncedGameEvent }
  | { type: 'CLIENT_ACTION'; playerId: number; payload: ClientActionPayload }
  | { type: 'RETURN_LOBBY' }
  | { type: 'PING'; ts: number }
  | { type: 'PONG'; ts: number };

export interface StoredOnlineSession {
  roomSlotId: number;
  roomName: string;
  playerId: number;
  playerName: string;
  character: CharacterId;
  role: 'host' | 'client';
}

const ONLINE_SESSION_STORAGE_KEY = 'monopoli_keluarga_online_session';

export function saveOnlineSession(session: StoredOnlineSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      ONLINE_SESSION_STORAGE_KEY,
      JSON.stringify(session)
    );
  } catch {
    // ignore storage quota / private mode issues
  }
}

export function loadOnlineSession(): StoredOnlineSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(ONLINE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredOnlineSession>;
    if (
      typeof parsed.roomSlotId === 'number' &&
      typeof parsed.playerId === 'number' &&
      typeof parsed.playerName === 'string' &&
      typeof parsed.character === 'string' &&
      (parsed.role === 'host' || parsed.role === 'client')
    ) {
      return {
        roomSlotId: parsed.roomSlotId,
        roomName:
          typeof parsed.roomName === 'string' && parsed.roomName.trim()
            ? parsed.roomName
            : `Slot #${parsed.roomSlotId}`,
        playerId: parsed.playerId,
        playerName: parsed.playerName,
        character: parsed.character,
        role: parsed.role,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearOnlineSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(ONLINE_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getSlotPeerId(slotId: number): string {
  return `${PEER_SLOT_PREFIX}${slotId}`;
}

export function createPeerInstance(peerId?: string): Peer {
  const options = {
    debug: 1,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:global.stun.twilio.com:3478' },
        {
          urls: 'turn:openrelay.metered.ca:80',
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
        {
          urls: 'turn:openrelay.metered.ca:443',
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
      ],
    },
  };
  return peerId ? new Peer(peerId, options) : new Peer(options);
}

export function safeSend(conn: DataConnection, packet: PeerPacket): void {
  if (conn && conn.open) {
    conn.send(packet);
  }
}

export interface RoomScanHandle {
  promise: Promise<DiscoveredRoomInfo[]>;
  cancel: () => void;
}

/**
 * Probes slot-1 .. slot-10 in parallel using a single ephemeral PeerJS client.
 * Calls onRoomFound as soon as each active host replies to PING_INFO,
 * and cleans up all probe connections & Peer sockets automatically.
 */
export function scanActiveRooms(
  onRoomFound?: (room: DiscoveredRoomInfo) => void
): RoomScanHandle {
  let cancelled = false;
  let scannerPeer: Peer | null = null;
  let globalTimer: number | null = null;
  const openConns: DataConnection[] = [];
  const slotTimers: number[] = [];

  const cleanupScanner = () => {
    if (globalTimer !== null) {
      window.clearTimeout(globalTimer);
      globalTimer = null;
    }
    slotTimers.forEach((t) => window.clearTimeout(t));
    slotTimers.length = 0;
    openConns.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    openConns.length = 0;
    if (scannerPeer) {
      try {
        scannerPeer.destroy();
      } catch {
        // ignore
      }
      scannerPeer = null;
    }
  };

  const promise = new Promise<DiscoveredRoomInfo[]>((resolve) => {
    const foundMap = new Map<number, DiscoveredRoomInfo>();
    const slotResolvers = new Map<number, () => void>();
    let finished = false;

    const finishAll = () => {
      if (finished) return;
      finished = true;
      cleanupScanner();
      const sorted = Array.from(foundMap.values()).sort(
        (a, b) => a.slotId - b.slotId
      );
      resolve(sorted);
    };

    try {
      const peer = createPeerInstance();
      scannerPeer = peer;

      globalTimer = window.setTimeout(() => {
        finishAll();
      }, 4500);

      peer.on('error', (err) => {
        if (cancelled || finished) return;
        const msg = String(err?.message || '');
        const match = msg.match(/monopoli-keluarga-slot-(\d+)/);
        if (match) {
          const failedSlot = parseInt(match[1], 10);
          slotResolvers.get(failedSlot)?.();
          return;
        }
        if (err?.type !== 'peer-unavailable') {
          finishAll();
        }
      });

      peer.on('open', () => {
        if (cancelled || finished) {
          finishAll();
          return;
        }

        const probes = ROOM_SLOT_IDS.map(
          (slotId) =>
            new Promise<void>((slotDone) => {
              let settled = false;
              const settle = () => {
                if (settled) return;
                settled = true;
                slotResolvers.delete(slotId);
                slotDone();
              };
              slotResolvers.set(slotId, settle);

              const slotTimer = window.setTimeout(() => {
                settle();
              }, 3400);
              slotTimers.push(slotTimer);

              try {
                const conn = peer.connect(getSlotPeerId(slotId), {
                  reliable: true,
                });
                openConns.push(conn);

                conn.on('open', () => {
                  if (cancelled || settled) {
                    try {
                      conn.close();
                    } catch {
                      // ignore
                    }
                    settle();
                    return;
                  }
                  safeSend(conn, { type: 'PING_INFO' });
                });

                conn.on('data', (raw) => {
                  const packet = raw as PeerPacket;
                  if (
                    packet &&
                    typeof packet === 'object' &&
                    packet.type === 'ROOM_INFO' &&
                    packet.info
                  ) {
                    foundMap.set(packet.info.slotId, packet.info);
                    if (!cancelled) {
                      onRoomFound?.(packet.info);
                    }
                    try {
                      conn.close();
                    } catch {
                      // ignore
                    }
                    settle();
                  }
                });

                conn.on('close', () => settle());
                conn.on('error', () => settle());
              } catch {
                settle();
              }
            })
        );

        void Promise.all(probes).then(() => {
          finishAll();
        });
      });
    } catch {
      finishAll();
    }
  });

  return {
    promise,
    cancel: () => {
      cancelled = true;
      cleanupScanner();
    },
  };
}

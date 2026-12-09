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

export interface OnlineLobbyMember {
  peerId: string;
  playerId: number;
  name: string;
  character: CharacterId;
  color: string;
  colorName: string;
  isHost: boolean;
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
  | {
      type: 'JOIN_REQUEST';
      name: string;
      character: CharacterId;
      color: string;
      colorName: string;
    }
  | {
      type: 'UPDATE_PROFILE';
      name: string;
      character: CharacterId;
      color: string;
      colorName: string;
    }
  | { type: 'JOIN_ACCEPTED'; assignedPlayerId: number }
  | { type: 'JOIN_REJECTED'; reason: string }
  | {
      type: 'LOBBY_SYNC';
      roomCode: string;
      startingMoney: number;
      members: OnlineLobbyMember[];
    }
  | { type: 'STATE_SYNC'; state: SyncedGameState }
  | { type: 'GAME_EVENT'; event: SyncedGameEvent }
  | { type: 'CLIENT_ACTION'; playerId: number; payload: ClientActionPayload }
  | { type: 'RETURN_LOBBY' }
  | { type: 'PING'; ts: number }
  | { type: 'PONG'; ts: number };

const PEER_PREFIX = 'monopoli-keluarga-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function generateRoomCode(length = 4): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export function createPeerInstance(peerId?: string): Peer {
  const options = {
    debug: 1,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        { urls: 'stun:global.stun.twilio.com:3478' },
      ],
    },
  };
  return peerId ? new Peer(peerId, options) : new Peer(options);
}

export function getHostPeerId(roomCode: string): string {
  return `${PEER_PREFIX}${normalizeRoomCode(roomCode)}`;
}

export function safeSend(conn: DataConnection, packet: PeerPacket): void {
  if (conn && conn.open) {
    conn.send(packet);
  }
}

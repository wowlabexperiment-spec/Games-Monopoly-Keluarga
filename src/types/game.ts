export type CharacterId = 'bapak' | 'ibu' | 'kakak' | 'adek';

export type TrapType = 'lem' | 'kotoran' | 'petasan' | 'tetangga';

export type TileKind =
  | 'start'
  | 'property'
  | 'utility'
  | 'drama'
  | 'rezeki'
  | 'jail'
  | 'tax'
  | 'goto_jail'
  | 'shop'
  | 'free_parking';

export interface TileDefinition {
  id: number;
  name: string;
  shortName: string;
  icon: string;
  kind: TileKind;
  colorGroup?: string;
  colorHex?: string;
  price?: number;
  baseRent?: number;
  description: string;
  gridCol: number; // 0..10
  gridRow: number; // 0..5
}

export interface PropertyState {
  ownerId: number | null;
  level: number; // 1..3
}

export interface TrapOnBoard {
  id: string;
  tileId: number;
  type: TrapType;
  ownerId: number;
}

export interface Player {
  id: number;
  name: string;
  character: CharacterId;
  color: string;
  colorName: string;
  money: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  skipTurns: number; // From Lem Lengket
  scoldedRounds: number; // From Omelan Tetangga (1 full round)
  traps: TrapType[];
  collectedCards: CardDefinition[];
  bankrupt: boolean;
  isWalking: boolean;
  isDisconnected?: boolean;
}

export interface CardDefinition {
  id: string;
  deck: 'drama' | 'rezeki';
  title: string;
  description: string;
  effectType:
    | 'money'
    | 'pay_pot'
    | 'pay_each'
    | 'collect_each'
    | 'free_trap'
    | 'goto_jail'
    | 'move_forward'
    | 'move_start';
  amount?: number;
}

export interface GameLogEntry {
  id: string;
  turn: number;
  message: string;
  tone: 'info' | 'good' | 'bad' | 'trap' | 'win';
}

export interface FloatingDelta {
  id: string;
  playerId: number;
  amount: number;
  label?: string;
}

export type ActiveModal =
  | { type: 'buy_property'; tileId: number; playerId: number }
  | { type: 'upgrade_property'; tileId: number; playerId: number }
  | { type: 'card'; card: CardDefinition; playerId: number }
  | { type: 'shop'; playerId: number }
  | {
      type: 'trap_triggered';
      trapType: TrapType;
      victimId: number;
      ownerId: number;
      detail: string;
    }
  | { type: 'tile_inspect'; tileId: number }
  | { type: 'card_inspect'; card: CardDefinition; playerId: number }
  | null;

export type GamePhase = 'LOBBY' | 'PLAYING' | 'GAME_OVER';

export type ThrowablePropType = 'sendal' | 'pot' | 'bunga' | 'palu';

export interface FlyingThrow {
  id: string;
  prop: ThrowablePropType;
  fromPlayerId: number;
  toPlayerId: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface ChatMessage {
  id: string;
  senderId: number;
  senderName: string;
  senderColor: string;
  text: string;
  timestamp: number;
}


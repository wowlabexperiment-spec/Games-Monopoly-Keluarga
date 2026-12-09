import React, { useEffect, useRef, useState } from 'react';
import { ASSETS, BOARD_TILES, CHARACTER_LIST, TRAP_CATALOG } from '../data/gameData';
import {
  CardDefinition,
  FloatingDelta,
  Player,
  PropertyState,
  ThrowablePropType,
  TileDefinition,
  TrapOnBoard,
  TrapType,
} from '../types/game';
import { formatCompactRupiah, formatRupiah } from '../utils/format';
import { getResolvedAssetUrl } from '../utils/assetLoader';
import { PaperCutout } from './PaperCutout';
import { PropCartoonIcon, THROW_PROPS } from './ThrowPropsLayer';
import {
  Coins,
  Star,
  Crosshair,
  Dices,
  KeyRound,
  Lock,
  Menu,
} from 'lucide-react';

interface GameBoardProps {
  players: Player[];
  currentPlayerId: number;
  currentPlayer?: Player;
  properties: Record<number, PropertyState>;
  trapsOnBoard: TrapOnBoard[];
  centerPot: number;
  dice: [number, number];
  diceStepPopup: { playerId: number; steps: number } | null;
  isRolling: boolean;
  isAnimatingTurn: boolean;
  canRoll: boolean;
  isOnlineMode: boolean;
  localPlayerId: number | null;
  isLocalTurn: boolean;
  placingTrapType: TrapType | null;
  screenShake: boolean;
  floatingDeltas: FloatingDelta[];
  hitReactions: Record<number, string>;
  unreadChatCount: number;
  onOpenMenu: () => void;
  onRollDice: () => void;
  onPayJailFine: () => void;
  onTileClick: (tile: TileDefinition) => void;
  onInspectTile: (tile: TileDefinition) => void;
  onInspectCard: (card: CardDefinition, playerId: number) => void;
  onStartPlaceTrap: (trapType: TrapType) => void;
  onCancelTrapMode: () => void;
  onThrowProp: (
    fromPlayerId: number,
    toPlayerId: number,
    prop: ThrowablePropType,
    originElement: HTMLElement | null
  ) => void;
}

const DiceFace: React.FC<{ value: number; rolling: boolean }> = ({ value, rolling }) => {
  const pipPositions: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const pips = pipPositions[value] || pipPositions[1];

  return (
    <div
      className={`w-[3.4cqw] h-[3.4cqw] rounded-[0.75cqw] bg-white border-[0.18cqw] border-[#2B2118] shadow-[0_0.35cqh_0_#2B2118] p-[0.42cqw] grid grid-cols-3 grid-rows-3 gap-[0.12cqw] ${
        rolling ? 'animate-dice-tumble' : ''
      }`}
    >
      {Array.from({ length: 9 }).map((_, idx) => {
        const hasPip = pips.includes(idx);
        return (
          <div key={idx} className="flex items-center justify-center">
            {hasPip && (
              <span
                className={`w-[0.58cqw] h-[0.58cqw] rounded-full ${
                  value === 1 ? 'bg-red-600' : 'bg-[#2B2118]'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

// Exact normalized board_v3.jpg (2752 x 1536) perimeter geometry:
// 11 cols (left corner 1.34%..10.70%, 9 inner cols at pitch 8.64125% width 7.83%, right corner 89.28%..98.64%)
// 6 rows  (top row 1.95%..18.75%, 4 inner rows at pitch 15.29% height 13.92%, bottom row 81.32%..98.05%)
function getTileRect(tile: TileDefinition) {
  let leftPct = 1.34;
  let widthPct = 9.36;
  if (tile.gridCol === 0) {
    leftPct = 1.34;
    widthPct = 9.36;
  } else if (tile.gridCol === 10) {
    leftPct = 89.28;
    widthPct = 9.36;
  } else {
    leftPct = 11.5 + (tile.gridCol - 1) * 8.64125;
    widthPct = 7.83;
  }

  let topPct = 1.95;
  let heightPct = 16.8;
  if (tile.gridRow === 0) {
    topPct = 1.95;
    heightPct = 16.8;
  } else if (tile.gridRow === 5) {
    topPct = 81.32;
    heightPct = 16.73;
  } else {
    topPct = 20.12 + (tile.gridRow - 1) * 15.29;
    heightPct = 13.92;
  }

  return { leftPct, topPct, widthPct, heightPct };
}

// Coral-red strips on board_v3.jpg look sharpest with white text; pastel yellow/sky/orange/green strips use deep espresso black
const CORAL_RED_STRIP_TILE_IDS = new Set<number>([3, 8, 12, 16, 20, 22, 27]);

function isHexColorDark(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum < 0.34;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  players,
  currentPlayerId,
  currentPlayer,
  properties,
  trapsOnBoard,
  centerPot,
  dice,
  diceStepPopup,
  isRolling,
  isAnimatingTurn,
  canRoll,
  isOnlineMode,
  localPlayerId,
  isLocalTurn,
  placingTrapType,
  screenShake,
  floatingDeltas,
  hitReactions,
  unreadChatCount,
  onOpenMenu,
  onRollDice,
  onPayJailFine,
  onTileClick,
  onInspectTile,
  onInspectCard,
  onStartPlaceTrap,
  onCancelTrapMode,
  onThrowProp,
}) => {
  const [boardImgFailed, setBoardImgFailed] = useState(false);
  const [throwPopupPlayerId, setThrowPopupPlayerId] = useState<number | null>(null);
  const [trapPickerOpen, setTrapPickerOpen] = useState(false);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [boardSize, setBoardSize] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 720,
  });

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBoardSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }
    const obs = new ResizeObserver(updateSize);
    obs.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  const isTileValidForTrap = (tile: TileDefinition) => {
    if (!placingTrapType) return false;
    const isCorner =
      tile.kind === 'start' ||
      tile.kind === 'jail' ||
      tile.kind === 'goto_jail' ||
      tile.kind === 'free_parking';
    if (isCorner) return false;
    return !trapsOnBoard.some((t) => t.tileId === tile.id);
  };

  const activePlayers = players.filter((p) => !p.bankrupt);
  const disconnectedPlayers = activePlayers.filter((p) => p.isDisconnected);

  const isStrictLocalTurn =
    !isOnlineMode ||
    (currentPlayer !== undefined &&
      localPlayerId !== null &&
      currentPlayer.id === localPlayerId);

  const localPlayerObj =
    isOnlineMode && localPlayerId !== null
      ? players.find((p) => p.id === localPlayerId && !p.bankrupt)
      : undefined;
  const throwerId: number | null = isOnlineMode
    ? localPlayerObj && !localPlayerObj.isDisconnected
      ? localPlayerObj.id
      : null
    : currentPlayer && !currentPlayer.bankrupt && !currentPlayer.isDisconnected
    ? currentPlayer.id
    : null;

  useEffect(() => {
    if (placingTrapType) {
      setThrowPopupPlayerId(null);
      setTrapPickerOpen(false);
    }
  }, [placingTrapType]);

  useEffect(() => {
    if (throwPopupPlayerId === null) return;
    const stillValid = activePlayers.some(
      (p) =>
        p.id === throwPopupPlayerId &&
        p.id !== throwerId &&
        !p.isDisconnected
    );
    if (!stillValid) {
      setThrowPopupPlayerId(null);
    }
  }, [activePlayers, throwPopupPlayerId, throwerId]);

  useEffect(() => {
    if (throwPopupPlayerId === null && !trapPickerOpen) return;
    const handlePointerDownOutside = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        throwPopupPlayerId !== null &&
        !target.closest('[data-throw-popup]') &&
        !target.closest('[data-opponent-pawn]')
      ) {
        setThrowPopupPlayerId(null);
      }
      if (
        trapPickerOpen &&
        !target.closest('[data-trap-picker]') &&
        !target.closest('[data-trap-trigger]')
      ) {
        setTrapPickerOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDownOutside, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
    };
  }, [throwPopupPlayerId, trapPickerOpen]);

  const trapActor: Player | undefined = isOnlineMode
    ? localPlayerObj
    : currentPlayer && !currentPlayer.bankrupt
    ? currentPlayer
    : undefined;
  const trapBag = trapActor?.traps ?? [];
  const trapCount = trapBag.length;

  useEffect(() => {
    if (trapCount === 0) {
      setTrapPickerOpen(false);
    }
  }, [trapCount]);

  const getPawnOffsetFactor = (player: Player) => {
    const sameTile = activePlayers.filter((p) => p.position === player.position);
    if (sameTile.length <= 1) return { dx: 0, dy: 0 };
    const index = sameTile.findIndex((p) => p.id === player.id);
    const offsets = [
      { dx: -0.017, dy: -0.016 },
      { dx: 0.017, dy: -0.016 },
      { dx: -0.017, dy: 0.018 },
      { dx: 0.017, dy: 0.018 },
    ];
    return offsets[index % offsets.length];
  };

  const boardImgUrl = getResolvedAssetUrl(ASSETS.BOARD_IMG);
  const throwPopupTarget =
    throwPopupPlayerId !== null
      ? activePlayers.find((p) => p.id === throwPopupPlayerId) ?? null
      : null;

  return (
    <div className="w-full h-full flex items-center justify-center bg-[#231912] relative overflow-hidden select-none">

      {/* Main Board Stage locked to board_v3.jpg aspect inside 16:9 */}
      <div
        ref={boardRef}
        className={`relative h-full max-w-full aspect-[2752/1536] overflow-hidden bg-[#F0E0C6] ${
          screenShake ? 'animate-screen-shake' : ''
        }`}
      >
        {/* Background Board Artwork (board_v3.jpg) */}
        {!boardImgFailed ? (
          <img
            src={boardImgUrl}
            alt="Papan Monopoli Drama Keluarga"
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setBoardImgFailed(true)}
            className="absolute inset-0 w-full h-full object-fill pointer-events-none"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-amber-100 via-orange-50 to-emerald-100" />
        )}

        {/* 30 Interactive Perimeter Tiles (11x6 Clockwise from Top-Left START) */}
        {BOARD_TILES.map((tile) => {
          const prop = properties[tile.id];
          const owner =
            prop && prop.ownerId !== null
              ? players.find((p) => p.id === prop.ownerId && !p.bankrupt)
              : undefined;
          const trap = trapsOnBoard.find((t) => t.tileId === tile.id);
          const trapMeta = trap ? TRAP_CATALOG[trap.type] : null;
          const validTrapTarget = isTileValidForTrap(tile);
          const isPurchasable = tile.kind === 'property' || tile.kind === 'utility';
          const currentRent =
            isPurchasable && tile.baseRent
              ? tile.baseRent * Math.pow(2, (prop?.level || 1) - 1)
              : 0;
          const rect = getTileRect(tile);

          const isCorner =
            tile.kind === 'start' ||
            tile.kind === 'jail' ||
            tile.kind === 'goto_jail' ||
            tile.kind === 'free_parking';
          const isSideTile =
            !isCorner && (tile.gridCol === 0 || tile.gridCol === 10);
          const isLeftEdge = !isCorner && tile.gridCol === 0;
          const isRightEdge = !isCorner && tile.gridCol === 10;

          const useLightTextOnStrip = owner
            ? isHexColorDark(owner.color)
            : CORAL_RED_STRIP_TILE_IDS.has(tile.id);

          const stripTextColor = useLightTextOnStrip ? '#FFFFFF' : '#1A120B';
          const stripTextShadow = useLightTextOnStrip
            ? '0 1px 1px rgba(26, 18, 11, 0.55)'
            : 'none';

          // Cream body area (leaves colored header strip dedicated solely to the tile name)
          const creamInsetStyle: React.CSSProperties = isCorner
            ? { top: '5%', bottom: '5%', left: '5%', right: '5%' }
            : isLeftEdge
            ? { top: '4%', bottom: '4%', left: '3.5%', right: '26.5%' }
            : isRightEdge
            ? { top: '4%', bottom: '4%', left: '27.5%', right: '3.5%' }
            : { top: '27.5%', bottom: '3.5%', left: '4%', right: '4%' };

          // Exact colored header strip rectangle on board_v3.jpg
          const headerStripStyle: React.CSSProperties = isLeftEdge
            ? { top: '3%', bottom: '3%', left: '77%', right: '2%' }
            : isRightEdge
            ? { top: '3%', bottom: '3%', left: '2%', right: '77%' }
            : { top: '2%', height: '23%', left: '3%', right: '3%' };

          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => onTileClick(tile)}
              title={`${tile.name}${tile.price ? ` · Harga ${formatRupiah(tile.price)}` : ''}`}
              className={`absolute overflow-hidden rounded-[0.5cqw] text-left transition-colors cursor-pointer focus:outline-none ${
                validTrapTarget
                  ? 'z-20 ring-2 ring-amber-400 bg-amber-300/40 hover:bg-amber-300/60'
                  : 'z-10 hover:bg-white/15'
              }`}
              style={{
                left: `${rect.leftPct}%`,
                top: `${rect.topPct}%`,
                width: `${rect.widthPct}%`,
                height: `${rect.heightPct}%`,
              }}
            >
              {/* Colored Header Strip (Tile Name sits directly inside the painted strip) */}
              {!isCorner && (
                <div
                  className="absolute flex items-center justify-center overflow-hidden pointer-events-none rounded-[0.2cqw]"
                  style={{
                    ...headerStripStyle,
                    backgroundColor: owner ? owner.color : 'transparent',
                  }}
                >
                  {isSideTile ? (
                    <span
                      className="font-extrabold tracking-tight leading-none whitespace-nowrap overflow-hidden text-ellipsis max-h-[94%] select-none"
                      style={{
                        writingMode: 'vertical-rl',
                        transform: isLeftEdge ? 'rotate(180deg)' : undefined,
                        fontSize: '0.65cqw',
                        color: stripTextColor,
                        textShadow: stripTextShadow,
                      }}
                    >
                      {tile.shortName}
                    </span>
                  ) : (
                    <span
                      className="w-full px-[0.25cqw] text-center font-extrabold tracking-tight leading-tight line-clamp-1 select-none"
                      style={{
                        fontSize: '0.67cqw',
                        color: stripTextColor,
                        textShadow: stripTextShadow,
                      }}
                    >
                      {tile.shortName}
                    </span>
                  )}
                </div>
              )}

              {/* Cream Interior Area */}
              <div
                className="absolute flex flex-col items-center justify-between overflow-hidden"
                style={creamInsetStyle}
              >
                {/* Corner Tiles keep their compact corner title pill */}
                {isCorner && (
                  <div className="w-full shrink-0">
                    <span
                      className="block w-full text-center font-extrabold leading-[1.12] px-[0.2cqw] py-[0.08cqh] rounded-[0.3cqw] truncate"
                      style={{
                        fontSize: '0.72cqw',
                        backgroundColor:
                          tile.kind === 'start'
                            ? '#0EA5E9'
                            : tile.kind === 'jail'
                            ? '#475569'
                            : tile.kind === 'goto_jail'
                            ? '#DC2626'
                            : '#D97706',
                        color: '#FFFFFF',
                        border: '1px solid #2B2118',
                      }}
                    >
                      {tile.shortName}
                    </span>
                  </div>
                )}

                {/* Center HD Emoji Icon (hidden only when a trap occupies tile center) */}
                {!trapMeta && (
                  <div className="flex-1 min-h-0 w-full flex items-center justify-center pointer-events-none select-none overflow-hidden">
                    <span
                      className="leading-none"
                      style={{
                        fontSize: isCorner
                          ? '2.3cqw'
                          : isSideTile
                          ? '1.85cqw'
                          : '2.05cqw',
                      }}
                      role="img"
                      aria-hidden="true"
                    >
                      {tile.icon}
                    </span>
                  </div>
                )}

                {/* Static Paper Cut-Out Trap on Tile */}
                {trapMeta && (
                  <div className="flex-1 min-h-0 w-full flex items-center justify-center pointer-events-none">
                    <div className="relative h-[88%] w-[88%] flex items-center justify-center">
                      <span
                        className="absolute bottom-[4%] w-[72%] h-[20%] rounded-full border border-dashed border-rose-700/80 bg-rose-500/20"
                        aria-hidden="true"
                      />
                      <PaperCutout
                        src={trapMeta.spriteUrl}
                        alt={trapMeta.name}
                        className="w-full h-full"
                        fallbackLabel={trapMeta.shortName}
                      />
                    </div>
                  </div>
                )}

                {/* Bottom Price / Rent Label */}
                <div className="w-full shrink-0 flex items-center justify-center">
                  {isPurchasable && !owner && tile.price && (
                    <span
                      className="px-[0.35cqw] py-[0.1cqh] rounded-[0.25cqw] bg-[#2B2118]/90 text-amber-200 font-bold tabular-nums leading-none max-w-full truncate"
                      style={{ fontSize: isSideTile ? '0.68cqw' : '0.74cqw' }}
                    >
                      {formatCompactRupiah(tile.price)}
                    </span>
                  )}

                  {isPurchasable && owner && (
                    <div
                      className="px-[0.35cqw] py-[0.12cqh] rounded-[0.25cqw] border border-[#2B2118] flex items-center gap-[0.15cqw] max-w-full overflow-hidden"
                      style={{ backgroundColor: owner.color }}
                    >
                      {Array.from({ length: prop.level }).map((_, i) => (
                        <Star
                          key={i}
                          className="w-[0.72cqw] h-[0.72cqw] text-yellow-300 fill-yellow-300 shrink-0"
                        />
                      ))}
                      <span
                        className="font-extrabold text-white tabular-nums truncate"
                        style={{ fontSize: '0.65cqw' }}
                      >
                        {formatCompactRupiah(currentRent)}
                      </span>
                    </div>
                  )}

                  {tile.kind === 'start' && (
                    <span
                      className="px-[0.35cqw] py-[0.1cqh] rounded-[0.25cqw] bg-emerald-600 text-white border border-[#2B2118] font-extrabold leading-none tabular-nums"
                      style={{ fontSize: '0.68cqw' }}
                    >
                      +200rb
                    </span>
                  )}
                  {tile.kind === 'tax' && (
                    <span
                      className="px-[0.35cqw] py-[0.1cqh] rounded-[0.25cqw] bg-rose-700 text-white font-bold leading-none tabular-nums"
                      style={{ fontSize: '0.68cqw' }}
                    >
                      -50rb
                    </span>
                  )}
                  {tile.kind === 'shop' && (
                    <span
                      className="px-[0.35cqw] py-[0.1cqh] rounded-[0.25cqw] bg-amber-400 text-[#2B2118] border border-[#2B2118] font-extrabold leading-none"
                      style={{ fontSize: '0.68cqw' }}
                    >
                      Toko
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}

        {/* Trap Placement Banner (only shown while actively choosing a tile for a trap) */}
        {placingTrapType && (
          <div className="absolute top-[19.4%] left-1/2 -translate-x-1/2 z-35 flex items-center gap-[0.6cqw] bg-[#2B2118]/95 text-white px-[1.2cqw] py-[0.6cqh] rounded-[0.9cqw] shadow-lg border border-amber-400 max-w-[70%]">
            <Crosshair className="w-[1.3cqw] h-[1.3cqw] text-amber-400 shrink-0" />
            <span
              className="font-bold truncate"
              style={{ fontSize: '1.05cqw' }}
            >
              Pilih petak kosong untuk {TRAP_CATALOG[placingTrapType].name}
            </span>
            <button
              type="button"
              onClick={onCancelTrapMode}
              className="ml-[0.3cqw] px-[0.7cqw] py-[0.25cqh] rounded-[0.45cqw] bg-rose-500 hover:bg-rose-600 font-bold cursor-pointer shrink-0"
              style={{ fontSize: '0.95cqw' }}
            >
              Batal
            </button>
          </div>
        )}

        {/* LEFT Courtyard: 2 Visual Dice + Kas Tengah */}
        <div
          className="absolute z-22 flex flex-col items-center pointer-events-none"
          style={{
            left: '12%',
            top: '46%',
            width: '19.5%',
            transform: 'translate3d(0, -50%, 0)',
          }}
        >
          <div className="pointer-events-auto bg-white/92 border-[0.16cqw] border-[#2B2118] shadow-[0_0.35cqh_0_#2B2118] rounded-[1.2cqw] px-[1.1cqw] py-[1cqh] flex flex-col items-center gap-[0.8cqh]">
            <div className="flex items-center gap-[0.8cqw]">
              <DiceFace value={dice[0]} rolling={isRolling} />
              <DiceFace value={dice[1]} rolling={isRolling} />
            </div>

            <div className="w-full border-t border-[#2B2118]/15 pt-[0.6cqh] flex items-center justify-center gap-[0.4cqw]">
              <Coins className="w-[1.2cqw] h-[1.2cqw] text-amber-500 shrink-0" />
              <div className="leading-tight text-center">
                <div
                  className="font-bold text-[#6B5847] uppercase"
                  style={{ fontSize: '0.78cqw' }}
                >
                  Kas Tengah
                </div>
                <div
                  className="font-extrabold text-emerald-700 tabular-nums"
                  style={{ fontSize: '1.05cqw' }}
                >
                  {formatRupiah(centerPot)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT Courtyard: Compact Clickable Mini Card Rack for Active Player */}
        {currentPlayer &&
          (() => {
            const ownedAssets = BOARD_TILES.filter(
              (t) => properties[t.id]?.ownerId === currentPlayer.id
            );
            const collectedCards = currentPlayer.collectedCards || [];
            const totalCards = ownedAssets.length + collectedCards.length;

            return (
              <div
                className="absolute z-22 flex flex-col items-end pointer-events-none"
                style={{
                  right: '11.8%',
                  top: '44%',
                  width: '24.5%',
                  transform: 'translate3d(0, -50%, 0)',
                }}
              >
                <div
                  className="pointer-events-none inline-flex items-center gap-[0.35cqw] px-[0.65cqw] py-[0.24cqh] rounded-[0.55cqw] bg-white/88 border-[0.12cqw] border-[#2B2118] shadow-[0_0.2cqh_0_#2B2118] mb-[0.55cqh]"
                  style={{ fontSize: '0.82cqw' }}
                >
                  <span
                    className="w-[0.65cqw] h-[0.65cqw] rounded-full border border-[#2B2118] shrink-0"
                    style={{ backgroundColor: currentPlayer.color }}
                  />
                  <span className="font-extrabold text-[#2B2118] truncate max-w-[16cqw]">
                    Kartu {currentPlayer.name} ({totalCards})
                  </span>
                </div>

                {totalCards === 0 ? (
                  <div
                    className="pointer-events-none px-[0.6cqw] py-[0.3cqh] rounded-[0.5cqw] bg-white/75 border border-[#2B2118]/30 font-bold text-[#6B5847]"
                    style={{ fontSize: '0.76cqw' }}
                  >
                    Belum ada kartu
                  </div>
                ) : (
                  <div className="pointer-events-none w-full max-h-[34cqh] overflow-y-auto flex flex-wrap justify-end gap-[0.42cqw] py-[0.2cqh] pr-[0.1cqw]">
                    {ownedAssets.map((tile) => {
                      const lvl = properties[tile.id]?.level || 1;
                      return (
                        <button
                          key={`mini-asset-${tile.id}`}
                          type="button"
                          onClick={() => onInspectTile(tile)}
                          title={`${tile.name} (Lv.${lvl}) — Klik untuk detail`}
                          className="pointer-events-auto w-[4.45cqw] aspect-[3/4] rounded-[0.45cqw] bg-[#FFFDF7] border-[0.13cqw] border-[#2B2118] shadow-[0_0.22cqh_0_#2B2118] overflow-hidden flex flex-col justify-between hover:scale-105 active:scale-95 transition-transform cursor-pointer shrink-0"
                        >
                          <div
                            className="w-full h-[25%] flex items-center justify-center gap-[0.06cqw] border-b border-[#2B2118]/40 px-[0.1cqw]"
                            style={{ backgroundColor: tile.colorHex || '#EF4444' }}
                          >
                            {Array.from({ length: lvl }).map((_, idx) => (
                              <Star
                                key={idx}
                                className="w-[0.58cqw] h-[0.58cqw] text-yellow-200 fill-yellow-200 shrink-0"
                              />
                            ))}
                          </div>
                          <div className="flex-1 flex items-center justify-center leading-none">
                            <span style={{ fontSize: '1.25cqw' }}>{tile.icon}</span>
                          </div>
                          <div
                            className="w-full px-[0.2cqw] pb-[0.22cqh] text-center font-extrabold text-[#2B2118] truncate leading-none"
                            style={{ fontSize: '0.55cqw' }}
                          >
                            {tile.shortName}
                          </div>
                        </button>
                      );
                    })}

                    {collectedCards.map((card, idx) => {
                      const isDrama = card.deck === 'drama';
                      return (
                        <button
                          key={`mini-card-${card.id}-${idx}`}
                          type="button"
                          onClick={() => onInspectCard(card, currentPlayer.id)}
                          title={`${card.title} — Klik untuk detail`}
                          className="pointer-events-auto w-[4.45cqw] aspect-[3/4] rounded-[0.45cqw] bg-[#FFFDF7] border-[0.13cqw] border-[#2B2118] shadow-[0_0.22cqh_0_#2B2118] overflow-hidden flex flex-col justify-between hover:scale-105 active:scale-95 transition-transform cursor-pointer shrink-0"
                        >
                          <div
                            className={`w-full h-[25%] flex items-center justify-center border-b border-[#2B2118]/40 font-extrabold text-white tracking-wide ${
                              isDrama ? 'bg-orange-500' : 'bg-emerald-500'
                            }`}
                            style={{ fontSize: '0.48cqw' }}
                          >
                            {isDrama ? 'DRAMA' : 'REZEKI'}
                          </div>
                          <div className="flex-1 flex items-center justify-center leading-none">
                            <span style={{ fontSize: '1.25cqw' }}>
                              {isDrama ? '🎭' : '🎁'}
                            </span>
                          </div>
                          <div
                            className="w-full px-[0.2cqw] pb-[0.18cqh] text-center font-extrabold text-[#2B2118] line-clamp-2 leading-[1.05]"
                            style={{ fontSize: '0.5cqw' }}
                          >
                            {card.title}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

        {/* BOTTOM-CENTER Courtyard: [💣 Perangkap] — [🎲 Kocok Dadu] — [☰ Menu] */}
        <div
          className="absolute z-25 left-1/2 -translate-x-1/2 flex items-center justify-center pointer-events-none"
          style={{ bottom: '21.8%', maxWidth: '76%' }}
        >
          <div className="pointer-events-auto relative flex items-center justify-center gap-[0.7cqw]">
            {/* LEFT BUTTON: Always-Active Perangkap (Anytime when stock > 0) */}
            <div className="relative shrink-0">
              {trapPickerOpen && trapCount > 0 && (
                <div
                  data-trap-picker="true"
                  className="absolute bottom-full left-0 mb-[0.9cqh] z-[48] bg-[#FFFDF7]/98 border-[0.18cqw] border-[#2B2118] shadow-[0_0.45cqh_0_#2B2118] rounded-[1.1cqw] p-[0.7cqw] min-w-[17cqw] space-y-[0.5cqh]"
                >
                  <div
                    className="font-display font-bold text-[#2B2118] px-[0.2cqw]"
                    style={{ fontSize: 'clamp(9px, 0.95cqw, 12px)' }}
                  >
                    Pasang Perangkap ({trapActor?.name})
                  </div>
                  <div className="flex flex-col gap-[0.45cqh]">
                    {trapBag.map((tType, idx) => {
                      const meta = TRAP_CATALOG[tType];
                      return (
                        <button
                          key={`hud-trap-${tType}-${idx}`}
                          type="button"
                          onClick={() => {
                            onStartPlaceTrap(tType);
                            setTrapPickerOpen(false);
                          }}
                          className="cartoon-btn w-full px-[0.65cqw] py-[0.5cqh] rounded-[0.8cqw] bg-white hover:bg-amber-50 flex items-center gap-[0.55cqw] text-left cursor-pointer"
                        >
                          <div
                            className="w-[2.4cqw] h-[2.4cqw] min-w-[22px] min-h-[22px] rounded-full border border-[#2B2118] flex items-center justify-center p-[0.15cqw] shrink-0 overflow-hidden"
                            style={{ backgroundColor: meta.badgeBg }}
                          >
                            <PaperCutout
                              src={meta.spriteUrl}
                              alt={meta.name}
                              className="w-full h-full"
                              withShadow={false}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className="font-extrabold text-[#2B2118] leading-tight truncate"
                              style={{ fontSize: 'clamp(9px, 0.95cqw, 12px)' }}
                            >
                              {meta.name}
                            </div>
                            <div
                              className="text-[#5C4B3B] leading-tight line-clamp-1"
                              style={{ fontSize: 'clamp(8px, 0.78cqw, 10px)' }}
                            >
                              {meta.effectText}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                data-trap-trigger="true"
                disabled={trapCount === 0}
                onClick={() => {
                  if (placingTrapType) {
                    onCancelTrapMode();
                    setTrapPickerOpen(false);
                    return;
                  }
                  setTrapPickerOpen((prev) => !prev);
                }}
                title={
                  trapCount === 0
                    ? 'Stok perangkap kosong — beli di Toko Kelontong'
                    : placingTrapType
                    ? 'Batalkan pasang perangkap'
                    : 'Pasang perangkap kapan saja tanpa menunggu giliran'
                }
                className={`cartoon-btn relative py-[1cqh] px-[1.25cqw] rounded-[1.1cqw] font-display font-bold inline-flex items-center gap-[0.4cqw] cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed whitespace-nowrap ${
                  placingTrapType
                    ? 'bg-amber-400 hover:bg-amber-500 text-[#2B2118] ring-2 ring-white'
                    : 'bg-rose-500 hover:bg-rose-600 text-white'
                }`}
                style={{ fontSize: '1.16cqw' }}
              >
                <span aria-hidden="true">💣</span>
                <span>{placingTrapType ? 'Batal' : 'Perangkap'}</span>
                <span
                  className={`px-[0.4cqw] py-[0.06cqh] rounded-full font-extrabold tabular-nums border ${
                    trapCount === 0
                      ? 'bg-slate-300 text-slate-600 border-slate-400'
                      : placingTrapType
                      ? 'bg-[#2B2118] text-amber-300 border-[#2B2118]'
                      : 'bg-white text-rose-700 border-[#2B2118]'
                  }`}
                  style={{ fontSize: '0.88cqw' }}
                >
                  {trapCount}
                </span>
              </button>
            </div>

            {/* CENTER BUTTON: Kocok Dadu / Turn Status (Strictly locked to currentTurnPlayer in Online Mode) */}
            {currentPlayer && !currentPlayer.bankrupt && (
              <>
                {!isStrictLocalTurn || !isLocalTurn ? (
                  <div
                    className="px-[1.3cqw] py-[0.95cqh] rounded-[1.1cqw] bg-amber-100/95 border-[0.16cqw] border-[#2B2118] shadow-[0_0.35cqh_0_#2B2118] inline-flex items-center gap-[0.45cqw] font-extrabold text-[#2B2118]"
                    style={{ fontSize: '1.05cqw' }}
                  >
                    <Lock className="w-[1.2cqw] h-[1.2cqw] text-orange-600 shrink-0" />
                    <span className="truncate max-w-[22cqw]">
                      Menunggu {currentPlayer.name}...
                    </span>
                  </div>
                ) : currentPlayer.inJail && canRoll && !isRolling ? (
                  <div className="flex items-center gap-[0.65cqw]">
                    <button
                      type="button"
                      disabled={
                        currentPlayer.money < 50000 ||
                        isAnimatingTurn ||
                        Boolean(currentPlayer.isDisconnected)
                      }
                      onClick={onPayJailFine}
                      className="cartoon-btn py-[0.95cqh] px-[1.2cqw] rounded-[1.1cqw] bg-amber-400 hover:bg-amber-500 disabled:bg-slate-200 disabled:text-slate-400 text-[#2B2118] font-extrabold inline-flex items-center gap-[0.4cqw] cursor-pointer whitespace-nowrap"
                      style={{ fontSize: '1.05cqw' }}
                    >
                      <KeyRound className="w-[1.2cqw] h-[1.2cqw]" />
                      <span>Denda 50rb</span>
                    </button>
                    <button
                      type="button"
                      disabled={
                        isAnimatingTurn ||
                        isRolling ||
                        Boolean(currentPlayer.isDisconnected)
                      }
                      onClick={onRollDice}
                      className="cartoon-btn py-[0.95cqh] px-[1.5cqw] rounded-[1.1cqw] bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 text-white font-display font-bold inline-flex items-center gap-[0.45cqw] cursor-pointer whitespace-nowrap"
                      style={{ fontSize: '1.12cqw' }}
                    >
                      <Dices className="w-[1.3cqw] h-[1.3cqw]" />
                      <span>Coba Kembar</span>
                    </button>
                  </div>
                ) : canRoll && !isRolling ? (
                  <button
                    type="button"
                    disabled={
                      isAnimatingTurn ||
                      Boolean(placingTrapType) ||
                      Boolean(currentPlayer.isDisconnected) ||
                      (isOnlineMode && localPlayerId !== currentPlayer.id)
                    }
                    onClick={onRollDice}
                    className="cartoon-btn py-[1cqh] px-[2cqw] rounded-[1.1cqw] bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 disabled:text-slate-500 text-white font-display font-bold inline-flex items-center gap-[0.55cqw] cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                    style={{ fontSize: '1.25cqw' }}
                  >
                    <Dices className="w-[1.45cqw] h-[1.45cqw] shrink-0" />
                    <span>
                      {isAnimatingTurn ? 'Sedang Melangkah...' : 'Kocok Dadu'}
                    </span>
                  </button>
                ) : (
                  <div
                    className="px-[1.2cqw] py-[0.95cqh] rounded-[1.1cqw] bg-white/92 border-[0.15cqw] border-[#2B2118] font-bold text-[#6B5847] whitespace-nowrap"
                    style={{ fontSize: '1cqw' }}
                  >
                    {isRolling ? 'Mengocok dadu...' : 'Menyelesaikan langkah...'}
                  </div>
                )}
              </>
            )}

            {/* RIGHT BUTTON: Inline "☰ Menu" */}
            <button
              type="button"
              onClick={onOpenMenu}
              aria-label="Buka Menu Permainan"
              className="cartoon-btn relative py-[1cqh] px-[1.35cqw] rounded-[1.1cqw] bg-amber-300 hover:bg-amber-400 text-[#2B2118] font-display font-bold inline-flex items-center gap-[0.45cqw] cursor-pointer whitespace-nowrap shrink-0"
              style={{ fontSize: '1.2cqw' }}
            >
              <Menu className="w-[1.35cqw] h-[1.35cqw] shrink-0" />
              <span>Menu</span>
              {unreadChatCount > 0 && (
                <span
                  className="absolute -top-[0.35cqh] -right-[0.35cqw] w-[0.9cqw] h-[0.9cqw] min-w-[8px] min-h-[8px] rounded-full bg-rose-600 border-[0.14cqw] border-white shrink-0"
                  aria-label={`${unreadChatCount} pesan baru`}
                />
              )}
            </button>
          </div>
        </div>

        {/* GPU-Accelerated Static Paper Cut-Out Pawns (Tap opponent anytime to throw!) */}
        {activePlayers.map((player) => {
          const tile = BOARD_TILES[player.position] || BOARD_TILES[0];
          const charMeta =
            CHARACTER_LIST.find((c) => c.id === player.character) || CHARACTER_LIST[0];
          const offset = getPawnOffsetFactor(player);
          const isDisconnected = Boolean(player.isDisconnected);
          const isCurrent = player.id === currentPlayerId && !isDisconnected;
          const playerDeltas = floatingDeltas.filter((d) => d.playerId === player.id);
          const reaction = hitReactions[player.id];
          const isOpponent =
            throwerId !== null &&
            player.id !== throwerId &&
            !placingTrapType &&
            !isDisconnected;
          const isThrowPopupOpen = throwPopupPlayerId === player.id;

          const rect = getTileRect(tile);
          let centerXPx =
            ((rect.leftPct + rect.widthPct / 2) / 100 + offset.dx) * boardSize.width;
          let centerYPx =
            ((rect.topPct + rect.heightPct / 2) / 100 + offset.dy) * boardSize.height;

          if (isDisconnected) {
            const dcIdx = disconnectedPlayers.findIndex((p) => p.id === player.id);
            const dcCount = disconnectedPlayers.length;
            const spreadPct =
              dcCount > 1 ? (dcIdx - (dcCount - 1) / 2) * 7.5 : 0;
            centerXPx = ((50 + spreadPct) / 100) * boardSize.width;
            centerYPx = (43 / 100) * boardSize.height;
          }

          return (
            <div
              key={player.id}
              data-pawn-player-id={player.id}
              className={`absolute top-0 left-0 flex items-center justify-center will-change-transform ${
                isOpponent ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
              style={{
                width: '7.6%',
                aspectRatio: '1 / 1',
                zIndex: isThrowPopupOpen
                  ? 42
                  : isDisconnected
                  ? 26
                  : isCurrent
                  ? 34
                  : 30,
                transform: `translate3d(${centerXPx}px, ${centerYPx}px, 0) translate(-50%, -56%)`,
                transition: 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >

              {/* Floating money delta over pawn */}
              {playerDeltas.map((delta) => (
                <div
                  key={delta.id}
                  className={`pointer-events-none absolute -top-[2.8cqh] left-1/2 whitespace-nowrap px-[0.55cqw] py-[0.2cqh] rounded-[0.45cqw] border border-[#2B2118] font-extrabold shadow-sm animate-float-delta z-45 tabular-nums ${
                    delta.amount >= 0
                      ? 'bg-emerald-500 text-white'
                      : 'bg-rose-500 text-white'
                  }`}
                  style={{ fontSize: '0.9cqw' }}
                >
                  {delta.amount >= 0 ? '+' : ''}
                  {formatRupiah(delta.amount)}
                </div>
              ))}

              {/* Centered Total Dice Steps Pop-Up Over Active Pawn */}
              {diceStepPopup && diceStepPopup.playerId === player.id && !isDisconnected && (
                <div
                  className="pointer-events-none absolute z-[49]"
                  style={{
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                  }}
                >
                  <div
                    className="animate-dice-step-pop whitespace-nowrap px-[0.75cqw] py-[0.3cqh] rounded-[0.6cqw] bg-[#2B2118] text-amber-300 border-[0.16cqw] border-white shadow-[0_0.35cqh_0.7cqh_rgba(0,0,0,0.55)] font-display font-bold tracking-wide"
                    style={{ fontSize: 'clamp(10px, 1.15cqw, 16px)' }}
                  >
                    {diceStepPopup.steps} Langkah
                  </div>
                </div>
              )}

              {/* Static Paper Cut-Out Character (Opponent pawns are tappable anytime) */}
              {isOpponent ? (
                <button
                  type="button"
                  data-opponent-pawn={player.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setThrowPopupPlayerId((prev) =>
                      prev === player.id ? null : player.id
                    );
                  }}
                  title={`Ketuk untuk lempar ke ${player.name}`}
                  aria-label={`Ketuk untuk lempar properti ke ${player.name}`}
                  className={`relative w-full h-full flex items-center justify-center transition-transform duration-200 cursor-pointer focus:outline-none hover:scale-110 active:scale-95 ${
                    isCurrent ? 'scale-110' : ''
                  } ${isThrowPopupOpen ? 'scale-110' : ''} ${
                    player.isWalking ? 'animate-pawn-hop' : ''
                  } ${reaction ? 'animate-pawn-hit' : ''}`}
                >
                  <span
                    className="absolute bottom-[1%] left-1/2 -translate-x-1/2 w-[68%] h-[21%] rounded-full border-[0.14cqw] border-[#2B2118]"
                    style={{
                      backgroundColor: player.color,
                      boxShadow: isThrowPopupOpen
                        ? '0 0 0 0.22cqw #FB923C, 0 0.35cqh 0.5cqh rgba(0,0,0,0.45)'
                        : isCurrent
                        ? '0 0 0 0.2cqw #FACC15, 0 0.3cqh 0.45cqh rgba(0,0,0,0.4)'
                        : '0 0.2cqh 0.35cqh rgba(0,0,0,0.32)',
                    }}
                  />

                  <PaperCutout
                    src={charMeta.spriteUrl}
                    alt={player.name}
                    className="w-full h-full"
                    fallbackLabel={player.name}
                  />

                  {player.inJail && (
                    <span
                      className="absolute -bottom-[0.5cqh] -right-[0.3cqw] bg-slate-800 text-white font-bold px-[0.35cqw] rounded-[0.3cqw] border border-white z-10"
                      style={{ fontSize: '0.68cqw' }}
                    >
                      Cuci
                    </span>
                  )}
                  {player.skipTurns > 0 && !player.inJail && (
                    <span
                      className="absolute -bottom-[0.5cqh] -right-[0.3cqw] bg-amber-500 text-[#2B2118] font-bold px-[0.35cqw] rounded-[0.3cqw] border border-[#2B2118] z-10"
                      style={{ fontSize: '0.68cqw' }}
                    >
                      Lem
                    </span>
                  )}
                </button>
              ) : (
                <div
                  className={`relative w-full h-full flex items-center justify-center transition-transform duration-200 ${
                    isCurrent ? 'scale-110' : ''
                  } ${player.isWalking && !isDisconnected ? 'animate-pawn-hop' : ''} ${
                    reaction && !isDisconnected ? 'animate-pawn-hit' : ''
                  }`}
                >
                  <div
                    className={`relative w-full h-full flex items-center justify-center ${
                      isDisconnected ? 'grayscale' : ''
                    }`}
                    style={isDisconnected ? { opacity: 0.75 } : undefined}
                  >
                    <span
                      className="absolute bottom-[1%] left-1/2 -translate-x-1/2 w-[68%] h-[21%] rounded-full border-[0.14cqw] border-[#2B2118]"
                      style={{
                        backgroundColor: player.color,
                        boxShadow: isCurrent
                          ? '0 0 0 0.2cqw #FACC15, 0 0.3cqh 0.45cqh rgba(0,0,0,0.4)'
                          : '0 0.2cqh 0.35cqh rgba(0,0,0,0.32)',
                      }}
                    />

                    <PaperCutout
                      src={charMeta.spriteUrl}
                      alt={player.name}
                      className="w-full h-full"
                      fallbackLabel={player.name}
                    />
                  </div>

                  {isDisconnected && (
                    <div
                      className="pointer-events-none absolute z-20 px-[0.55cqw] py-[0.18cqh] rounded-[0.4cqw] bg-[#7F1D1D] text-white font-display font-extrabold tracking-wider uppercase border-[0.14cqw] border-white shadow-[0_0.25cqh_0.5cqh_rgba(0,0,0,0.65)] whitespace-nowrap"
                      style={{
                        top: '50%',
                        left: '50%',
                        transform: 'translate(-50%, -50%)',
                        fontSize: 'clamp(8px, 0.88cqw, 13px)',
                      }}
                    >
                      KELUAR
                    </div>
                  )}

                  {!isDisconnected && player.inJail && (
                    <span
                      className="absolute -bottom-[0.5cqh] -right-[0.3cqw] bg-slate-800 text-white font-bold px-[0.35cqw] rounded-[0.3cqw] border border-white z-10"
                      style={{ fontSize: '0.68cqw' }}
                    >
                      Cuci
                    </span>
                  )}
                  {!isDisconnected && player.skipTurns > 0 && !player.inJail && (
                    <span
                      className="absolute -bottom-[0.5cqh] -right-[0.3cqw] bg-amber-500 text-[#2B2118] font-bold px-[0.35cqw] rounded-[0.3cqw] border border-[#2B2118] z-10"
                      style={{ fontSize: '0.68cqw' }}
                    >
                      Lem
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Floating Mini Pop-up for Throwing 4 Sticker Objects next to Tapped Opponent Pawn */}
        {throwPopupTarget &&
          throwerId !== null &&
          (() => {
            const tile = BOARD_TILES[throwPopupTarget.position] || BOARD_TILES[0];
            const offset = getPawnOffsetFactor(throwPopupTarget);
            const rect = getTileRect(tile);
            const xPct = rect.leftPct + rect.widthPct / 2 + offset.dx * 100;
            const yPct = rect.topPct + rect.heightPct / 2 + offset.dy * 100;
            const showBelow = yPct < 30;
            const clampedXPct = Math.min(Math.max(xPct, 14), 86);

            return (
              <div
                data-throw-popup="true"
                onClick={(e) => e.stopPropagation()}
                className="absolute z-[46] pointer-events-auto"
                style={{
                  left: `${clampedXPct}%`,
                  top: `${showBelow ? yPct + 6.5 : yPct - 7}%`,
                  transform: showBelow
                    ? 'translate(-50%, 0)'
                    : 'translate(-50%, -100%)',
                }}
              >
                <div className="bg-[#FFFDF7]/98 border-[0.18cqw] border-[#2B2118] shadow-[0_0.45cqh_0_#2B2118] rounded-[1.15cqw] px-[0.8cqw] py-[0.65cqh] flex flex-col items-center gap-[0.45cqh]">
                  <div className="flex items-center gap-[0.35cqw] max-w-full">
                    <span
                      className="w-[0.7cqw] h-[0.7cqw] min-w-[6px] min-h-[6px] rounded-full border border-[#2B2118] shrink-0"
                      style={{ backgroundColor: throwPopupTarget.color }}
                    />
                    <span
                      className="font-display font-bold text-[#2B2118] whitespace-nowrap"
                      style={{ fontSize: 'clamp(9px, 0.92cqw, 12px)' }}
                    >
                      Lempar ke {throwPopupTarget.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-[0.45cqw]">
                    {THROW_PROPS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onThrowProp(
                            throwerId,
                            throwPopupTarget.id,
                            item.id,
                            e.currentTarget
                          );
                          setThrowPopupPlayerId(null);
                        }}
                        title={`Lempar ${item.name}`}
                        className={`cartoon-btn ${item.bgClass} rounded-[0.8cqw] px-[0.5cqw] py-[0.4cqh] flex flex-col items-center justify-center gap-[0.18cqh] cursor-pointer min-w-[3.4cqw]`}
                      >
                        <div className="paper-cutout-shadow">
                          <PropCartoonIcon
                            prop={item.id}
                            className="w-[2.25cqw] h-[2.25cqw] min-w-[20px] min-h-[20px]"
                          />
                        </div>
                        <span
                          className="font-extrabold text-[#2B2118] leading-none"
                          style={{ fontSize: 'clamp(8px, 0.78cqw, 10px)' }}
                        >
                          {item.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}
      </div>
    </div>
  );
};

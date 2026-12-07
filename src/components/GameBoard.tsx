import React, { useEffect, useRef, useState } from 'react';
import { ASSETS, BOARD_TILES, CHARACTER_LIST, TRAP_CATALOG } from '../data/gameData';
import {
  FloatingDelta,
  Player,
  PropertyState,
  TileDefinition,
  TrapOnBoard,
  TrapType,
} from '../types/game';
import { formatCompactRupiah, formatRupiah } from '../utils/format';
import { SpriteAnimator } from './SpriteAnimator';
import { Coins, Star, Crosshair, Dices, KeyRound, Lock } from 'lucide-react';

interface GameBoardProps {
  players: Player[];
  currentPlayerId: number;
  currentPlayer?: Player;
  properties: Record<number, PropertyState>;
  trapsOnBoard: TrapOnBoard[];
  centerPot: number;
  dice: [number, number];
  isRolling: boolean;
  isAnimatingTurn: boolean;
  canRoll: boolean;
  doublesCount: number;
  turnStatusText: string;
  isOnlineMode: boolean;
  localPlayerId: number | null;
  isLocalTurn: boolean;
  placingTrapType: TrapType | null;
  screenShake: boolean;
  floatingDeltas: FloatingDelta[];
  hitReactions: Record<number, string>;
  onRollDice: () => void;
  onPayJailFine: () => void;
  onTileClick: (tile: TileDefinition) => void;
  onCancelTrapMode: () => void;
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
      className={`w-6 h-6 sm:w-10 sm:h-10 md:w-12 md:h-12 rounded-md sm:rounded-xl bg-white border-2 sm:border-[2.5px] border-[#2B2118] shadow-[0_2px_0_#2B2118] sm:shadow-[0_3px_0_#2B2118] p-1 sm:p-1.5 md:p-2 grid grid-cols-3 grid-rows-3 gap-0.5 ${
        rolling ? 'animate-dice-tumble' : ''
      }`}
    >
      {Array.from({ length: 9 }).map((_, idx) => {
        const hasPip = pips.includes(idx);
        return (
          <div key={idx} className="flex items-center justify-center">
            {hasPip && (
              <span
                className={`w-1 h-1 sm:w-1.5 sm:h-1.5 md:w-2 md:h-2 rounded-full ${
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

export const GameBoard: React.FC<GameBoardProps> = ({
  players,
  currentPlayerId,
  currentPlayer,
  properties,
  trapsOnBoard,
  centerPot,
  dice,
  isRolling,
  isAnimatingTurn,
  canRoll,
  doublesCount,
  turnStatusText,
  isOnlineMode,
  localPlayerId,
  isLocalTurn,
  placingTrapType,
  screenShake,
  floatingDeltas,
  hitReactions,
  onRollDice,
  onPayJailFine,
  onTileClick,
  onCancelTrapMode,
}) => {
  const [boardImgFailed, setBoardImgFailed] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [boardSize, setBoardSize] = useState<{ width: number; height: number } | null>(
    null
  );

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ASPECT = 2752 / 1536;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      let w = rect.width;
      let h = w / ASPECT;
      if (h > rect.height) {
        h = rect.height;
        w = h * ASPECT;
      }
      setBoardSize({ width: Math.floor(w), height: Math.floor(h) });
    };
    updateSize();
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

  const getPawnOffset = (player: Player) => {
    const sameTile = activePlayers.filter((p) => p.position === player.position);
    if (sameTile.length <= 1) return { dx: 0, dy: 0 };
    const index = sameTile.findIndex((p) => p.id === player.id);
    const offsets = [
      { dx: -24, dy: -14 },
      { dx: 24, dy: -14 },
      { dx: -24, dy: 16 },
      { dx: 24, dy: 16 },
    ];
    return offsets[index % offsets.length];
  };

  return (
    <div
      ref={wrapperRef}
      className="w-full h-full flex items-center justify-center min-h-0 min-w-0"
    >
      <div
        className={`relative aspect-[2752/1536] rounded-xl sm:rounded-2xl overflow-hidden cartoon-box bg-[#F0E0C6] select-none ${
          screenShake ? 'animate-screen-shake' : ''
        }`}
        style={
          boardSize
            ? { width: `${boardSize.width}px`, height: `${boardSize.height}px` }
            : { width: '100%' }
        }
      >
        {/* Background Board Artwork (board_v3.jpg) */}
        {!boardImgFailed ? (
          <img
            src={ASSETS.BOARD_IMG}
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

          // Keep safe inset inside each tile so color strips on board_v3.jpg are never covered
          const safeInsetStyle: React.CSSProperties = isCorner
            ? { top: '5%', bottom: '5%', left: '5%', right: '5%' }
            : isLeftEdge
            ? { top: '4%', bottom: '4%', left: '4%', right: '25%' }
            : isRightEdge
            ? { top: '4%', bottom: '4%', left: '25%', right: '4%' }
            : { top: '25%', bottom: '3.5%', left: '4%', right: '4%' };

          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => onTileClick(tile)}
              title={`${tile.name}${tile.price ? ` · Harga ${formatRupiah(tile.price)}` : ''}`}
              className={`absolute overflow-hidden rounded-md sm:rounded-lg text-left transition-all cursor-pointer focus:outline-none ${
                validTrapTarget
                  ? 'z-20 ring-3 ring-amber-400 bg-amber-300/35 hover:bg-amber-300/55 animate-pulse'
                  : 'z-10 hover:bg-white/15'
              }`}
              style={{
                left: `${rect.leftPct}%`,
                top: `${rect.topPct}%`,
                width: `${rect.widthPct}%`,
                height: `${rect.heightPct}%`,
              }}
            >
              <div
                className="absolute flex flex-col items-center justify-between overflow-hidden"
                style={safeInsetStyle}
              >
                {/* Compact Name Strip */}
                <div className="w-full shrink-0">
                  <span
                    className={`block w-full text-center font-extrabold leading-[1.08] px-0.5 py-[0.5px] rounded truncate shadow-xs ${
                      isSideTile
                        ? 'text-[4.5px] sm:text-[7px] md:text-[8px]'
                        : 'text-[5px] sm:text-[7.5px] md:text-[9px]'
                    }`}
                    style={{
                      backgroundColor: owner
                        ? owner.color
                        : tile.kind === 'start'
                        ? '#0EA5E9'
                        : tile.kind === 'jail'
                        ? '#475569'
                        : tile.kind === 'goto_jail'
                        ? '#DC2626'
                        : tile.kind === 'free_parking'
                        ? '#D97706'
                        : 'rgba(255, 255, 255, 0.92)',
                      color:
                        owner || isCorner ? '#FFFFFF' : '#2B2118',
                      border: '1px solid #2B2118',
                    }}
                  >
                    {tile.shortName}
                  </span>
                </div>

                {/* Center HD Emoji Icon (hidden only when a trap sprite occupies tile center) */}
                {!trapMeta && (
                  <div className="flex-1 min-h-0 w-full flex items-center justify-center pointer-events-none select-none overflow-hidden">
                    <span
                      className={`leading-none drop-shadow-[0_1px_1px_rgba(43,33,24,0.28)] ${
                        isCorner
                          ? 'text-sm sm:text-xl md:text-2xl'
                          : isSideTile
                          ? 'text-[11px] sm:text-base md:text-xl'
                          : 'text-xs sm:text-lg md:text-2xl'
                      }`}
                      role="img"
                      aria-hidden="true"
                    >
                      {tile.icon}
                    </span>
                  </div>
                )}

                {/* Animated Die-Cut Sticker Trap Sprite on Tile */}
                {trapMeta && (
                  <div className="flex-1 min-h-0 w-full flex items-center justify-center pointer-events-none">
                    <div className="relative h-[92%] max-w-full aspect-square flex items-center justify-center">
                      <span
                        className="absolute bottom-0.5 w-[78%] h-[22%] rounded-full border border-dashed border-rose-700/80 bg-rose-500/20"
                        aria-hidden="true"
                      />
                      <SpriteAnimator
                        src={trapMeta.spriteUrl}
                        alt={trapMeta.name}
                        aspectRatio={trapMeta.type === 'petasan' ? '300 / 396' : '1 / 1'}
                        animate={true}
                        animationType="trap"
                        sticker="sm"
                        className="h-full"
                        fallbackLabel={trapMeta.shortName}
                      />
                    </div>
                  </div>
                )}

                {/* Bottom Info Strip: Price, Owner Stars, or Action Tag */}
                <div className="w-full shrink-0 flex items-center justify-center">
                  {isPurchasable && !owner && tile.price && (
                    <span
                      className={`px-1 py-[0.5px] rounded bg-[#2B2118]/88 text-amber-200 font-bold tabular-nums leading-none max-w-full truncate ${
                        isSideTile
                          ? 'text-[4.5px] sm:text-[7px] md:text-[8px]'
                          : 'text-[5px] sm:text-[8px] md:text-[9px]'
                      }`}
                    >
                      {formatCompactRupiah(tile.price)}
                    </span>
                  )}

                  {isPurchasable && owner && (
                    <div
                      className="px-1 py-[1px] rounded border border-[#2B2118] flex items-center gap-0.5 shadow-xs max-w-full overflow-hidden"
                      style={{ backgroundColor: owner.color }}
                    >
                      {Array.from({ length: prop.level }).map((_, i) => (
                        <Star
                          key={i}
                          className="w-1.5 h-1.5 sm:w-2 sm:h-2 text-yellow-300 fill-yellow-300 shrink-0"
                        />
                      ))}
                      <span className="text-[6px] sm:text-[7.5px] font-extrabold text-white tabular-nums hidden sm:inline truncate">
                        {formatCompactRupiah(currentRent)}
                      </span>
                    </div>
                  )}

                  {tile.kind === 'start' && (
                    <span className="px-1 py-[0.5px] rounded bg-emerald-600 text-white border border-[#2B2118] font-extrabold text-[5px] sm:text-[7.5px] leading-none tabular-nums">
                      +200rb
                    </span>
                  )}
                  {tile.kind === 'tax' && (
                    <span className="px-1 py-[0.5px] rounded bg-rose-700 text-white font-bold text-[5px] sm:text-[8px] leading-none tabular-nums">
                      -50rb
                    </span>
                  )}
                  {tile.kind === 'shop' && (
                    <span
                      className={`px-1 py-[0.5px] rounded bg-amber-400 text-[#2B2118] border border-[#2B2118] font-extrabold leading-none ${
                        isSideTile
                          ? 'text-[4.5px] sm:text-[7px] md:text-[8px]'
                          : 'text-[5px] sm:text-[8px]'
                      }`}
                    >
                      Toko
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}

        {/* Trap Placement Banner (Top-Center when placing trap) */}
        {placingTrapType && (
          <div className="absolute top-[18.8%] left-1/2 -translate-x-1/2 z-35 flex items-center gap-1.5 sm:gap-2 bg-[#2B2118]/95 text-white px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-xl shadow-lg border-2 border-amber-400 max-w-[74%]">
            <Crosshair className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 animate-pulse shrink-0" />
            <span className="text-[9px] sm:text-xs font-bold truncate">
              Pilih petak kosong untuk {TRAP_CATALOG[placingTrapType].name}
            </span>
            <button
              type="button"
              onClick={onCancelTrapMode}
              className="ml-1 px-1.5 sm:px-2 py-0.5 rounded-md bg-rose-500 hover:bg-rose-600 text-[9px] sm:text-[11px] font-bold cursor-pointer shrink-0"
            >
              Batal
            </button>
          </div>
        )}

        {/* LEFT Courtyard: 2 Visual Dice + Kas Tengah */}
        <div
          className="absolute z-22 flex flex-col items-center gap-1 sm:gap-2 pointer-events-none"
          style={{
            left: '11.8%',
            top: '46%',
            width: '20.5%',
            transform: 'translateY(-50%)',
          }}
        >
          <div className="pointer-events-auto bg-white/88 backdrop-blur-[2px] border-[1.5px] sm:border-2 border-[#2B2118] shadow-[0_2px_0_#2B2118] rounded-xl sm:rounded-2xl p-1 sm:p-2 flex flex-col items-center gap-1 sm:gap-1.5">
            <div className="flex items-center gap-1 sm:gap-2">
              <DiceFace value={dice[0]} rolling={isRolling} />
              <DiceFace value={dice[1]} rolling={isRolling} />
            </div>

            <div className="w-full border-t border-[#2B2118]/15 pt-1 flex items-center justify-center gap-1">
              <Coins className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-amber-500 shrink-0" />
              <div className="leading-none text-center">
                <div className="text-[5.5px] sm:text-[8px] font-bold text-[#6B5847] uppercase">
                  Kas Tengah
                </div>
                <div className="text-[7px] sm:text-[11px] font-extrabold text-emerald-700 tabular-nums">
                  {formatRupiah(centerPot)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT Courtyard: Turn Notification & Activity Box */}
        {currentPlayer && (
          <div
            className="absolute z-22 flex flex-col items-end pointer-events-none"
            style={{
              right: '11.8%',
              top: '46%',
              width: '21.5%',
              transform: 'translateY(-50%)',
            }}
          >
            <div className="pointer-events-auto w-full bg-white/90 backdrop-blur-[2px] border-[1.5px] sm:border-2 border-[#2B2118] shadow-[0_2px_0_#2B2118] rounded-xl sm:rounded-2xl px-1.5 sm:px-3 py-1 sm:py-2 flex flex-col gap-0.5 sm:gap-1">
              <div className="flex items-center justify-between gap-1 border-b border-[#2B2118]/15 pb-0.5">
                <div className="flex items-center gap-1 min-w-0">
                  <span
                    className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full border border-[#2B2118] shrink-0"
                    style={{ backgroundColor: currentPlayer.color }}
                  />
                  <span className="text-[7px] sm:text-[10px] font-extrabold uppercase tracking-wide text-[#6B5847] truncate">
                    {currentPlayer.name}
                    {isOnlineMode && currentPlayer.id === localPlayerId ? ' (Kamu)' : ''}
                  </span>
                </div>
                {doublesCount > 0 && (
                  <span className="text-[6.5px] sm:text-[9.5px] font-extrabold text-orange-600 shrink-0">
                    Kembar {doublesCount}x!
                  </span>
                )}
              </div>

              <div className="text-[7.5px] sm:text-[11px] md:text-xs font-extrabold text-[#2B2118] leading-snug line-clamp-3">
                {turnStatusText ||
                  `Giliran ${currentPlayer.name}${
                    isOnlineMode && currentPlayer.id === localPlayerId ? ' (Kamu)' : ''
                  } Jalan...`}
              </div>
            </div>
          </div>
        )}

        {/* BOTTOM-CENTER Courtyard (right above bottom row): Primary "Kocok Dadu" Button */}
        {currentPlayer && !currentPlayer.bankrupt && (
          <div
            className="absolute z-22 left-1/2 -translate-x-1/2 flex items-center justify-center pointer-events-none"
            style={{ bottom: '18.8%', maxWidth: '72%' }}
          >
            <div className="pointer-events-auto flex items-center justify-center">
              {!isLocalTurn ? (
                <div className="px-2.5 sm:px-4 py-1 sm:py-1.5 rounded-xl bg-amber-100/95 backdrop-blur-[2px] border-[1.5px] sm:border-2 border-[#2B2118] shadow-[0_2px_0_#2B2118] inline-flex items-center gap-1 sm:gap-1.5 text-[9px] sm:text-xs font-extrabold text-[#2B2118]">
                  <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-orange-600 shrink-0" />
                  <span className="truncate max-w-[180px] sm:max-w-none">
                    Giliran {currentPlayer.name} sedang jalan...
                  </span>
                </div>
              ) : currentPlayer.inJail && canRoll ? (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    disabled={currentPlayer.money < 50000 || isAnimatingTurn}
                    onClick={onPayJailFine}
                    className="cartoon-btn py-1 sm:py-1.5 px-2.5 sm:px-3.5 rounded-xl bg-amber-400 hover:bg-amber-500 disabled:bg-slate-200 disabled:text-slate-400 text-[#2B2118] text-[9px] sm:text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <KeyRound className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    <span>Denda 50rb</span>
                  </button>
                  <button
                    type="button"
                    disabled={isAnimatingTurn}
                    onClick={onRollDice}
                    className="cartoon-btn py-1 sm:py-1.5 px-3 sm:px-4 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 text-white font-display text-[10px] sm:text-sm font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Dices className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span>Coba Kembar</span>
                  </button>
                </div>
              ) : canRoll ? (
                <button
                  type="button"
                  disabled={isAnimatingTurn || Boolean(placingTrapType)}
                  onClick={onRollDice}
                  className="cartoon-btn py-1 sm:py-2 px-4 sm:px-7 rounded-xl sm:rounded-2xl bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 disabled:text-slate-500 text-white font-display text-[11px] sm:text-sm md:text-base font-bold inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Dices className="w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0" />
                  <span>
                    {isAnimatingTurn ? 'Sedang Melangkah...' : 'Kocok Dadu'}
                  </span>
                </button>
              ) : (
                <div className="px-2.5 sm:px-4 py-1 sm:py-1.5 rounded-xl bg-white/92 backdrop-blur-[2px] border-[1.5px] sm:border-2 border-[#2B2118] text-[9px] sm:text-xs font-bold text-[#6B5847]">
                  Menyelesaikan langkah & oper dadu...
                </div>
              )}
            </div>
          </div>
        )}

        {/* Enlarged Die-Cut Sticker Player Pawns (1.5x larger + 490ms ease-in-out movement) */}
        {activePlayers.map((player) => {
          const tile = BOARD_TILES[player.position] || BOARD_TILES[0];
          const charMeta =
            CHARACTER_LIST.find((c) => c.id === player.character) || CHARACTER_LIST[0];
          const { dx, dy } = getPawnOffset(player);
          const isCurrent = player.id === currentPlayerId;
          const playerDeltas = floatingDeltas.filter((d) => d.playerId === player.id);
          const reaction = hitReactions[player.id];

          const rect = getTileRect(tile);
          const leftPercent = rect.leftPct + rect.widthPct / 2;
          const topPercent = rect.topPct + rect.heightPct / 2;

          return (
            <div
              key={player.id}
              data-pawn-player-id={player.id}
              className="absolute pointer-events-none flex items-center justify-center"
              style={{
                left: `${leftPercent}%`,
                top: `${topPercent}%`,
                width: '8.5%',
                aspectRatio: '1 / 1',
                zIndex: isCurrent ? 30 : 25,
                transform: `translate(calc(-50% + ${dx}%), calc(-56% + ${dy}%))`,
                transition:
                  'left 490ms ease-in-out, top 490ms ease-in-out, transform 240ms ease-in-out',
              }}
            >
              {/* Thrown prop comic reaction bubble */}
              {reaction && (
                <div className="absolute -top-7 sm:-top-9 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 sm:px-2 py-0.5 rounded-xl bg-white border-2 border-[#2B2118] text-[8px] sm:text-xs font-extrabold text-[#2B2118] shadow-md z-45 animate-bounce">
                  {reaction}
                </div>
              )}

              {/* Floating money delta over pawn */}
              {playerDeltas.map((delta) => (
                <div
                  key={delta.id}
                  className={`absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 rounded-md border border-[#2B2118] text-[8px] sm:text-xs font-extrabold shadow-sm animate-float-delta z-45 tabular-nums ${
                    delta.amount >= 0
                      ? 'bg-emerald-500 text-white'
                      : 'bg-rose-500 text-white'
                  }`}
                >
                  {delta.amount >= 0 ? '+' : ''}
                  {formatRupiah(delta.amount)}
                </div>
              ))}

              {/* Die-Cut Sticker Character with Subtle Ground Indicator Ring */}
              <div
                className={`relative w-full h-full flex items-center justify-center transition-transform duration-300 ${
                  isCurrent ? 'scale-110' : ''
                } ${reaction ? 'animate-pawn-hit' : ''}`}
              >
                {/* Colored Ground Base Ring under character feet */}
                <span
                  className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-[72%] h-[22%] rounded-full border-2 border-[#2B2118]"
                  style={{
                    backgroundColor: player.color,
                    boxShadow: isCurrent
                      ? '0 0 0 2.5px #FACC15, 0 3px 6px rgba(0,0,0,0.45)'
                      : '0 2px 4px rgba(0,0,0,0.35)',
                  }}
                />

                <SpriteAnimator
                  src={charMeta.spriteUrl}
                  alt={player.name}
                  aspectRatio={charMeta.aspectRatio}
                  animate={player.isWalking}
                  animationType="walk"
                  sticker="lg"
                  className="h-full"
                  fallbackLabel={player.name}
                />

                {/* Small status badge on pawn */}
                {player.inJail && (
                  <span className="absolute -bottom-1 -right-1 bg-slate-800 text-white text-[7px] sm:text-[8px] font-bold px-1 rounded border border-white z-10">
                    Cuci
                  </span>
                )}
                {player.skipTurns > 0 && !player.inJail && (
                  <span className="absolute -bottom-1 -right-1 bg-amber-500 text-[#2B2118] text-[7px] sm:text-[8px] font-bold px-1 rounded border border-[#2B2118] z-10">
                    Lem
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

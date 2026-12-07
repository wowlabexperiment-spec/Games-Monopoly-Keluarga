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

// Exact normalized board_v2.jpg (2752 x 1536) perimeter geometry:
// 11 cols (corners 10.01% & 10.00%, 9 inner cols spanning 79.99%)
// 6 rows  (top 17.38%, bottom 17.74%, 4 inner rows spanning 64.88%)
function getTileRect(tile: TileDefinition) {
  const LEFT_CORNER_W = 10.01;
  const RIGHT_CORNER_W = 10.0;
  const INNER_COL_W = (100 - LEFT_CORNER_W - RIGHT_CORNER_W) / 9;

  const TOP_ROW_H = 17.38;
  const BOT_ROW_H = 17.74;
  const INNER_ROW_H = (100 - TOP_ROW_H - BOT_ROW_H) / 4;

  let leftPct = 0;
  let widthPct = LEFT_CORNER_W;
  if (tile.gridCol === 0) {
    leftPct = 0;
    widthPct = LEFT_CORNER_W;
  } else if (tile.gridCol === 10) {
    leftPct = 100 - RIGHT_CORNER_W;
    widthPct = RIGHT_CORNER_W;
  } else {
    widthPct = INNER_COL_W;
    leftPct = LEFT_CORNER_W + (tile.gridCol - 1) * INNER_COL_W;
  }

  let topPct = 0;
  let heightPct = TOP_ROW_H;
  if (tile.gridRow === 0) {
    topPct = 0;
    heightPct = TOP_ROW_H;
  } else if (tile.gridRow === 5) {
    topPct = 100 - BOT_ROW_H;
    heightPct = BOT_ROW_H;
  } else {
    heightPct = INNER_ROW_H;
    topPct = TOP_ROW_H + (tile.gridRow - 1) * INNER_ROW_H;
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
        className={`relative aspect-[2752/1536] rounded-xl sm:rounded-2xl overflow-hidden cartoon-box bg-[#F7E7C8] select-none ${
          screenShake ? 'animate-screen-shake' : ''
        }`}
        style={
          boardSize
            ? { width: `${boardSize.width}px`, height: `${boardSize.height}px` }
            : { width: '100%' }
        }
      >
        {/* Background Board Artwork (board_v2.jpg) */}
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

          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => onTileClick(tile)}
              title={`${tile.name}${tile.price ? ` · Harga ${formatRupiah(tile.price)}` : ''}`}
              className={`absolute flex flex-col justify-between p-[2px] sm:p-1 text-left transition-all cursor-pointer focus:outline-none ${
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
              {/* Top label strip */}
              <div className="w-full flex items-center justify-between gap-0.5">
                <span
                  className="w-full text-center font-extrabold leading-tight px-0.5 sm:px-1 py-[0.5px] sm:py-[1px] rounded text-[5.5px] sm:text-[8.5px] md:text-[9.5px] truncate shadow-sm"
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
                      owner ||
                      tile.kind === 'start' ||
                      tile.kind === 'jail' ||
                      tile.kind === 'goto_jail' ||
                      tile.kind === 'free_parking'
                        ? '#FFFFFF'
                        : '#2B2118',
                    border: '1px solid #2B2118',
                  }}
                >
                  {tile.shortName}
                </span>
              </div>

              {/* Animated Die-Cut Sticker Trap Sprite on Tile */}
              {trapMeta && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-12">
                  <div className="relative w-[68%] aspect-square flex items-center justify-center">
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

              {/* Bottom info strip: Price or Owner Level Stars */}
              <div className="w-full flex items-center justify-center mt-auto">
                {isPurchasable && !owner && tile.price && (
                  <span className="px-1 py-[0.5px] rounded bg-[#2B2118]/85 text-amber-200 font-bold text-[5.5px] sm:text-[8.5px] md:text-[9.5px] tabular-nums leading-none">
                    {formatCompactRupiah(tile.price)}
                  </span>
                )}

                {isPurchasable && owner && (
                  <div
                    className="px-1 sm:px-1.5 py-[1px] rounded-md border border-[#2B2118] flex items-center gap-0.5 shadow-sm"
                    style={{ backgroundColor: owner.color }}
                  >
                    {Array.from({ length: prop.level }).map((_, i) => (
                      <Star
                        key={i}
                        className="w-1.5 h-1.5 sm:w-2.5 sm:h-2.5 text-yellow-300 fill-yellow-300"
                      />
                    ))}
                    <span className="text-[7px] sm:text-[8px] font-extrabold text-white tabular-nums ml-0.5 hidden sm:inline">
                      {formatCompactRupiah(currentRent)}
                    </span>
                  </div>
                )}

                {tile.kind === 'tax' && (
                  <span className="px-1 py-[0.5px] rounded bg-rose-700 text-white font-bold text-[5.5px] sm:text-[8.5px] leading-none tabular-nums">
                    -50rb
                  </span>
                )}
                {tile.kind === 'shop' && (
                  <span className="px-1 py-[0.5px] rounded bg-amber-500 text-[#2B2118] border border-[#2B2118] font-extrabold text-[5.5px] sm:text-[8.5px] leading-none">
                    Toko
                  </span>
                )}
              </div>
            </button>
          );
        })}

        {/* Upper Courtyard Band: Turn Status + Trap Mode Banner (keeps center house/cat/chicken clear!) */}
        <div
          className="absolute z-22 flex flex-col items-center gap-1 px-2 pointer-events-none"
          style={{
            left: '12%',
            right: '12%',
            top: '18.6%',
          }}
        >
          {currentPlayer && (
            <div className="pointer-events-auto max-w-full bg-white/88 backdrop-blur-[2px] border-[1.5px] sm:border-2 border-[#2B2118] shadow-[0_2px_0_#2B2118] rounded-xl px-2 sm:px-3.5 py-0.5 sm:py-1 flex items-center gap-1.5 sm:gap-2">
              <span
                className="w-2 h-2 sm:w-3 sm:h-3 rounded-full border border-[#2B2118] shrink-0"
                style={{ backgroundColor: currentPlayer.color }}
              />
              <span className="text-[8px] sm:text-xs md:text-sm font-extrabold text-[#2B2118] truncate">
                {turnStatusText ||
                  `Giliran ${currentPlayer.name}${
                    isOnlineMode && currentPlayer.id === localPlayerId ? ' (Kamu)' : ''
                  } Jalan...`}
              </span>
              {doublesCount > 0 && (
                <span className="text-[8px] sm:text-[11px] font-extrabold text-orange-600 whitespace-nowrap shrink-0">
                  · Kembar {doublesCount}x!
                </span>
              )}
            </div>
          )}

          {placingTrapType && (
            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 bg-[#2B2118]/95 text-white px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-xl shadow-lg border-2 border-amber-400 max-w-full">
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
        </div>

        {/* Lower Courtyard Band: Dice + Kas Tengah + Kocok Dadu (keeps center house/cat/chicken clear!) */}
        <div
          className="absolute z-22 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5 px-2 pointer-events-none"
          style={{
            left: '12%',
            right: '12%',
            bottom: '19%',
          }}
        >
          <div className="pointer-events-auto bg-white/85 backdrop-blur-[2px] border-[1.5px] sm:border-2 border-[#2B2118] shadow-[0_2px_0_#2B2118] rounded-xl px-1.5 sm:px-2.5 py-1 flex items-center gap-1.5 sm:gap-2.5">
            <div className="flex items-center gap-1 sm:gap-1.5">
              <DiceFace value={dice[0]} rolling={isRolling} />
              <DiceFace value={dice[1]} rolling={isRolling} />
            </div>

            <div className="h-5 sm:h-7 w-[1.5px] bg-[#2B2118]/20" aria-hidden="true" />

            <div className="flex items-center gap-1 sm:gap-1.5">
              <Coins className="w-3 h-3 sm:w-4 sm:h-4 text-amber-500 shrink-0" />
              <div className="leading-none">
                <div className="text-[6px] sm:text-[9px] font-bold text-[#6B5847] uppercase">
                  Kas Tengah
                </div>
                <div className="text-[8px] sm:text-xs font-extrabold text-emerald-700 tabular-nums">
                  {formatRupiah(centerPot)}
                </div>
              </div>
            </div>
          </div>

          {currentPlayer && !currentPlayer.bankrupt && (
            <div className="pointer-events-auto flex items-center justify-center">
              {!isLocalTurn ? (
                <div className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-xl bg-amber-100/92 backdrop-blur-[2px] border-[1.5px] sm:border-2 border-[#2B2118] shadow-[0_2px_0_#2B2118] inline-flex items-center gap-1 sm:gap-1.5 text-[9px] sm:text-xs font-extrabold text-[#2B2118]">
                  <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-orange-600 shrink-0" />
                  <span className="truncate max-w-[160px] sm:max-w-none">
                    Giliran {currentPlayer.name} sedang jalan...
                  </span>
                </div>
              ) : currentPlayer.inJail && canRoll ? (
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <button
                    type="button"
                    disabled={currentPlayer.money < 50000 || isAnimatingTurn}
                    onClick={onPayJailFine}
                    className="cartoon-btn py-1 sm:py-1.5 px-2 sm:px-3 rounded-xl bg-amber-400 hover:bg-amber-500 disabled:bg-slate-200 disabled:text-slate-400 text-[#2B2118] text-[9px] sm:text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <KeyRound className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    <span>Denda 50rb</span>
                  </button>
                  <button
                    type="button"
                    disabled={isAnimatingTurn}
                    onClick={onRollDice}
                    className="cartoon-btn py-1 sm:py-1.5 px-2.5 sm:px-3.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 text-white font-display text-[10px] sm:text-sm font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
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
                  className="cartoon-btn py-1 sm:py-2 px-3 sm:px-5 rounded-xl sm:rounded-2xl bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 disabled:text-slate-500 text-white font-display text-[10px] sm:text-sm md:text-base font-bold inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Dices className="w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0" />
                  <span>
                    {isAnimatingTurn ? 'Sedang Melangkah...' : 'Kocok Dadu'}
                  </span>
                </button>
              ) : (
                <div className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-xl bg-white/92 backdrop-blur-[2px] border-[1.5px] sm:border-2 border-[#2B2118] text-[9px] sm:text-xs font-bold text-[#6B5847]">
                  Menyelesaikan langkah & oper dadu...
                </div>
              )}
            </div>
          )}
        </div>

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

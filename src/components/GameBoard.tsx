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
import { Coins, Star, Crosshair } from 'lucide-react';

interface GameBoardProps {
  players: Player[];
  currentPlayerId: number;
  properties: Record<number, PropertyState>;
  trapsOnBoard: TrapOnBoard[];
  centerPot: number;
  dice: [number, number];
  isRolling: boolean;
  placingTrapType: TrapType | null;
  screenShake: boolean;
  floatingDeltas: FloatingDelta[];
  hitReactions: Record<number, string>;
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
      className={`w-7 h-7 sm:w-11 sm:h-11 md:w-13 md:h-13 rounded-lg sm:rounded-xl bg-white border-2 sm:border-[2.5px] border-[#2B2118] shadow-[0_2px_0_#2B2118] sm:shadow-[0_3px_0_#2B2118] p-1 sm:p-2 grid grid-cols-3 grid-rows-3 gap-0.5 sm:gap-1 ${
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

export const GameBoard: React.FC<GameBoardProps> = ({
  players,
  currentPlayerId,
  properties,
  trapsOnBoard,
  centerPot,
  dice,
  isRolling,
  placingTrapType,
  screenShake,
  floatingDeltas,
  hitReactions,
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
    // Allow placing on any non-corner road tile that doesn't already have a trap
    const isCorner =
      tile.kind === 'start' ||
      tile.kind === 'jail' ||
      tile.kind === 'goto_jail' ||
      tile.kind === 'free_parking';
    if (isCorner) return false;
    return !trapsOnBoard.some((t) => t.tileId === tile.id);
  };

  // Group active players by tileId for clean multi-pawn offsets
  const activePlayers = players.filter((p) => !p.bankrupt);

  const getPawnOffset = (player: Player) => {
    const sameTile = activePlayers.filter((p) => p.position === player.position);
    if (sameTile.length <= 1) return { dx: 0, dy: 0 };
    const index = sameTile.findIndex((p) => p.id === player.id);
    const offsets = [
      { dx: -16, dy: -10 },
      { dx: 16, dy: -10 },
      { dx: -16, dy: 12 },
      { dx: 16, dy: 12 },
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
      {/* Background Board Artwork */}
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

      {/* Trap Placement Mode Banner */}
      {placingTrapType && (
        <div className="absolute top-[22%] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-[#2B2118] text-white px-3.5 py-1.5 rounded-xl shadow-lg border-2 border-amber-400">
          <Crosshair className="w-4 h-4 text-amber-400 animate-pulse shrink-0" />
          <span className="text-xs sm:text-sm font-bold whitespace-nowrap">
            Pilih petak jalan kosong untuk pasang {TRAP_CATALOG[placingTrapType].name}
          </span>
          <button
            type="button"
            onClick={onCancelTrapMode}
            className="ml-1 px-2 py-0.5 rounded-md bg-rose-500 hover:bg-rose-600 text-[11px] font-bold cursor-pointer"
          >
            Batal
          </button>
        </div>
      )}

      {/* 24 Interactive Perimeter Tiles */}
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
              left: `${(tile.gridCol / 9) * 100}%`,
              top: `${(tile.gridRow / 5) * 100}%`,
              width: `${(1 / 9) * 100}%`,
              height: `${(1 / 5) * 100}%`,
            }}
          >
            {/* Top label strip */}
            <div className="w-full flex items-center justify-between gap-0.5">
              <span
                className="w-full text-center font-extrabold leading-tight px-0.5 sm:px-1 py-[0.5px] sm:py-[1px] rounded text-[6px] sm:text-[9px] md:text-[10px] truncate shadow-sm"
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

            {/* Animated Trap Sprite on Tile (transparent chroma-keyed) */}
            {trapMeta && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                <div className="w-[58%] aspect-square rounded-full border-2 border-dashed border-rose-600/80 bg-white/25 backdrop-blur-[1px] flex items-center justify-center p-0.5 drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]">
                  <SpriteAnimator
                    src={trapMeta.spriteUrl}
                    alt={trapMeta.name}
                    aspectRatio={trapMeta.type === 'petasan' ? '300 / 396' : '1 / 1'}
                    animate={true}
                    animationType="trap"
                    className="w-full h-full"
                    fallbackLabel={trapMeta.shortName}
                  />
                </div>
              </div>
            )}

            {/* Bottom info strip: Price or Owner Level Stars */}
            <div className="w-full flex items-center justify-center mt-auto">
              {isPurchasable && !owner && tile.price && (
                <span className="px-1 py-[0.5px] rounded bg-[#2B2118]/85 text-amber-200 font-bold text-[6px] sm:text-[9px] md:text-[10px] tabular-nums leading-none">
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
                <span className="px-1 py-[0.5px] rounded bg-rose-700 text-white font-bold text-[6px] sm:text-[9px] leading-none tabular-nums">
                  -50rb
                </span>
              )}
              {tile.kind === 'shop' && (
                <span className="px-1 py-[0.5px] rounded bg-amber-500 text-[#2B2118] border border-[#2B2118] font-extrabold text-[6px] sm:text-[9px] leading-none">
                  Toko
                </span>
              )}
            </div>
          </button>
        );
      })}

      {/* Center Living-Room Overlay: Dice & Cash Pot */}
      <div
        className="absolute pointer-events-none z-15 flex flex-col items-center justify-end pb-2 sm:pb-3"
        style={{
          left: '36%',
          top: '36%',
          width: '28%',
          height: '40%',
        }}
      >
        {/* 2 Dice right over the living room rug */}
        <div className="flex items-center gap-2 sm:gap-3 mb-2">
          <DiceFace value={dice[0]} rolling={isRolling} />
          <DiceFace value={dice[1]} rolling={isRolling} />
        </div>

        {/* Central Pot (Kas Tengah) */}
        <div className="bg-white/95 border-2 border-[#2B2118] shadow-[0_3px_0_#2B2118] rounded-xl px-2.5 py-1 flex items-center gap-1.5">
          <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 shrink-0" />
          <div className="leading-tight">
            <div className="text-[8px] sm:text-[10px] font-bold text-[#6B5847] uppercase tracking-wide">
              Kas Tengah
            </div>
            <div className="text-[10px] sm:text-xs md:text-sm font-extrabold text-emerald-700 tabular-nums">
              {formatRupiah(centerPot)}
            </div>
          </div>
        </div>
      </div>

      {/* Smoothly Moving Player Pawns */}
      {activePlayers.map((player) => {
        const tile = BOARD_TILES[player.position] || BOARD_TILES[0];
        const charMeta =
          CHARACTER_LIST.find((c) => c.id === player.character) || CHARACTER_LIST[0];
        const { dx, dy } = getPawnOffset(player);
        const isCurrent = player.id === currentPlayerId;
        const playerDeltas = floatingDeltas.filter((d) => d.playerId === player.id);
        const reaction = hitReactions[player.id];

        const leftPercent = ((tile.gridCol + 0.5) / 9) * 100;
        const topPercent = ((tile.gridRow + 0.5) / 5) * 100;

        return (
          <div
            key={player.id}
            data-pawn-player-id={player.id}
            className="absolute pointer-events-none flex items-center justify-center"
            style={{
              left: `${leftPercent}%`,
              top: `${topPercent}%`,
              width: '6.2%',
              aspectRatio: '1 / 1',
              zIndex: isCurrent ? 28 : 24,
              transform: `translate(calc(-50% + ${dx}%), calc(-50% + ${dy}%))`,
              transition: 'left 220ms linear, top 220ms linear, transform 180ms ease-out',
            }}
          >
            {/* Thrown prop comic reaction bubble */}
            {reaction && (
              <div className="absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-xl bg-white border-2 border-[#2B2118] text-[9px] sm:text-xs font-extrabold text-[#2B2118] shadow-md z-40 animate-bounce">
                {reaction}
              </div>
            )}

            {/* Floating money delta over pawn */}
            {playerDeltas.map((delta) => (
              <div
                key={delta.id}
                className={`absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 rounded-md border border-[#2B2118] text-[9px] sm:text-xs font-extrabold shadow-sm animate-float-delta z-40 tabular-nums ${
                  delta.amount >= 0
                    ? 'bg-emerald-500 text-white'
                    : 'bg-rose-500 text-white'
                }`}
              >
                {delta.amount >= 0 ? '+' : ''}
                {formatRupiah(delta.amount)}
              </div>
            ))}

            {/* Transparent Character Pawn with Colored Base Ring */}
            <div
              className={`relative w-full h-full rounded-full flex items-center justify-center transition-transform ${
                isCurrent ? 'scale-115' : ''
              } ${reaction ? 'animate-pawn-hit' : ''}`}
              style={{
                background: `radial-gradient(circle, rgba(255,255,255,0.45) 0%, ${player.color}33 100%)`,
                border: `2.5px solid ${player.color}`,
                boxShadow: isCurrent
                  ? `0 0 0 2.5px #FACC15, 0 3px 6px rgba(0,0,0,0.45)`
                  : `0 2.5px 4px rgba(0,0,0,0.35)`,
              }}
            >
              <SpriteAnimator
                src={charMeta.spriteUrl}
                alt={player.name}
                aspectRatio={charMeta.aspectRatio}
                animate={player.isWalking}
                animationType="walk"
                className="h-[105%] drop-shadow-[0_2px_2px_rgba(0,0,0,0.4)]"
                fallbackLabel={player.name}
              />

              {/* Small status indicator on pawn */}
              {player.inJail && (
                <span className="absolute -bottom-1 -right-1 bg-slate-800 text-white text-[7px] sm:text-[8px] font-bold px-1 rounded border border-white">
                  Cuci
                </span>
              )}
              {player.skipTurns > 0 && !player.inJail && (
                <span className="absolute -bottom-1 -right-1 bg-amber-500 text-[#2B2118] text-[7px] sm:text-[8px] font-bold px-1 rounded border border-[#2B2118]">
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

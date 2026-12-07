import React, { useEffect, useState } from 'react';
import { BOARD_TILES, CHARACTER_LIST, TRAP_CATALOG } from '../data/gameData';
import {
  GameLogEntry,
  Player,
  PropertyState,
  ThrowablePropType,
  TrapType,
} from '../types/game';
import { formatRupiah } from '../utils/format';
import { SpriteAnimator } from './SpriteAnimator';
import { PropCartoonIcon, THROW_PROPS } from './ThrowPropsLayer';
import {
  X,
  Send,
  Users,
  ScrollText,
  ShieldAlert,
  Star,
  Banknote,
  Skull,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Home,
} from 'lucide-react';

export type GameMenuTab = 'throw' | 'players' | 'logs' | 'traps';

interface GameMenuModalProps {
  open: boolean;
  initialTab: GameMenuTab;
  players: Player[];
  currentPlayerIndex: number;
  properties: Record<number, PropertyState>;
  logs: GameLogEntry[];
  isOnlineMode: boolean;
  localPlayerId: number | null;
  isLocalTurn: boolean;
  isAnimatingTurn: boolean;
  canRoll: boolean;
  placingTrapType: TrapType | null;
  muted: boolean;
  isFullscreen: boolean;
  onClose: () => void;
  onStartPlaceTrap: (trapType: TrapType) => void;
  onThrowProp: (
    fromPlayerId: number,
    toPlayerId: number,
    prop: ThrowablePropType,
    originElement: HTMLElement | null
  ) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onReturnToLobby: () => void;
}

export const GameMenuModal: React.FC<GameMenuModalProps> = ({
  open,
  initialTab,
  players,
  currentPlayerIndex,
  properties,
  logs,
  isOnlineMode,
  localPlayerId,
  isLocalTurn,
  isAnimatingTurn,
  canRoll,
  placingTrapType,
  muted,
  isFullscreen,
  onClose,
  onStartPlaceTrap,
  onThrowProp,
  onToggleMute,
  onToggleFullscreen,
  onReturnToLobby,
}) => {
  const [activeTab, setActiveTab] = useState<GameMenuTab>(initialTab);
  const currentPlayer = players[currentPlayerIndex];
  const activePlayers = players.filter((p) => !p.bankrupt);

  const [throwerId, setThrowerId] = useState<number>(
    isOnlineMode && localPlayerId ? localPlayerId : currentPlayer?.id ?? 1
  );
  const [targetId, setTargetId] = useState<number>(
    activePlayers.find((p) => p.id !== throwerId)?.id ?? activePlayers[0]?.id ?? 1
  );

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (isOnlineMode && localPlayerId) {
      setThrowerId(localPlayerId);
      if (targetId === localPlayerId || !activePlayers.some((p) => p.id === targetId)) {
        const other = activePlayers.find((p) => p.id !== localPlayerId);
        if (other) setTargetId(other.id);
      }
      return;
    }
    if (currentPlayer && !currentPlayer.bankrupt) {
      setThrowerId(currentPlayer.id);
      if (targetId === currentPlayer.id || !activePlayers.some((p) => p.id === targetId)) {
        const other = activePlayers.find((p) => p.id !== currentPlayer.id);
        if (other) setTargetId(other.id);
      }
    }
  }, [currentPlayer?.id, isOnlineMode, localPlayerId]);

  if (!open) return null;

  const getOwnedTiles = (playerId: number) =>
    BOARD_TILES.filter((t) => properties[t.id]?.ownerId === playerId);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="cartoon-box bg-[#FFFDF7] w-full sm:max-w-lg max-h-[88dvh] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden text-[#2B2118]">
        {/* Header */}
        <div className="px-4 py-3 border-b-2 border-[#EFE2CC] bg-white flex items-center justify-between gap-2 shrink-0">
          <h3 className="font-display text-lg font-bold">Menu Permainan</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu"
            className="p-1.5 rounded-xl hover:bg-amber-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-3 pt-2.5 pb-2 bg-[#FFF8EB] border-b-2 border-[#EFE2CC] grid grid-cols-4 gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('throw')}
            className={`py-2 px-1 rounded-xl text-[11px] font-extrabold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
              activeTab === 'throw'
                ? 'bg-orange-500 text-white shadow-sm'
                : 'bg-white text-[#5C4B3B] hover:bg-amber-100'
            }`}
          >
            <Send className="w-4 h-4" />
            <span className="truncate max-w-full">Lempar</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('traps')}
            className={`py-2 px-1 rounded-xl text-[11px] font-extrabold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
              activeTab === 'traps'
                ? 'bg-rose-500 text-white shadow-sm'
                : 'bg-white text-[#5C4B3B] hover:bg-amber-100'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span className="truncate max-w-full">Perangkap</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('players')}
            className={`py-2 px-1 rounded-xl text-[11px] font-extrabold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
              activeTab === 'players'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white text-[#5C4B3B] hover:bg-amber-100'
            }`}
          >
            <Users className="w-4 h-4" />
            <span className="truncate max-w-full">Pemain</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`py-2 px-1 rounded-xl text-[11px] font-extrabold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
              activeTab === 'logs'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white text-[#5C4B3B] hover:bg-amber-100'
            }`}
          >
            <ScrollText className="w-4 h-4" />
            <span className="truncate max-w-full">Log</span>
          </button>
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {activeTab === 'throw' && (
            <div className="space-y-3">
              <p className="text-xs text-[#5C4B3B]">
                Pilih target pemain lain dan lempar properti lucu kapan saja sepanjang permainan!
              </p>

              {!isOnlineMode && (
                <div>
                  <span className="block text-xs font-bold text-[#5C4B3B] mb-1.5">
                    Pelempar:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {activePlayers.map((p) => (
                      <button
                        key={`menu-from-${p.id}`}
                        type="button"
                        onClick={() => {
                          setThrowerId(p.id);
                          if (targetId === p.id) {
                            const other = activePlayers.find((o) => o.id !== p.id);
                            if (other) setTargetId(other.id);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 inline-flex items-center gap-1.5 cursor-pointer ${
                          throwerId === p.id
                            ? 'bg-[#2B2118] text-white border-[#2B2118]'
                            : 'bg-white text-[#2B2118] border-[#D8C7AE]'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: p.color }}
                        />
                        <span>{p.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <span className="block text-xs font-bold text-[#5C4B3B] mb-1.5">
                  Target Pemain:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {activePlayers
                    .filter((p) => p.id !== throwerId)
                    .map((p) => (
                      <button
                        key={`menu-to-${p.id}`}
                        type="button"
                        onClick={() => setTargetId(p.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 inline-flex items-center gap-1.5 cursor-pointer ${
                          targetId === p.id
                            ? 'bg-orange-500 text-white border-[#2B2118]'
                            : 'bg-white text-[#2B2118] border-[#D8C7AE]'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: p.color }}
                        />
                        <span>{p.name}</span>
                      </button>
                    ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                {THROW_PROPS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={(e) => {
                      onThrowProp(throwerId, targetId, item.id, e.currentTarget);
                      onClose();
                    }}
                    className={`cartoon-btn ${item.bgClass} rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer`}
                  >
                    <div className="sticker-outline">
                      <PropCartoonIcon prop={item.id} className="w-9 h-9" />
                    </div>
                    <span className="text-xs font-extrabold text-[#2B2118]">
                      {item.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'traps' && (
            <div className="space-y-3">
              {!isLocalTurn ? (
                <div className="p-3 rounded-xl bg-amber-100 border-2 border-[#2B2118] text-xs font-bold text-center">
                  Giliran {currentPlayer?.name} sedang jalan. Perangkap hanya bisa dipasang saat giliranmu sebelum kocok dadu.
                </div>
              ) : !canRoll || isAnimatingTurn ? (
                <div className="p-3 rounded-xl bg-amber-100 border-2 border-[#2B2118] text-xs font-bold text-center">
                  Perangkap hanya dapat dipasang sebelum mengocok dadu.
                </div>
              ) : (currentPlayer?.traps.length || 0) === 0 ? (
                <div className="p-4 rounded-xl bg-white border-2 border-[#EADBC4] text-xs text-center text-[#5C4B3B]">
                  Tas perangkapmu sedang kosong (0/2). Beli di Toko Kelontong atau cari di Kartu Rezeki!
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-[#5C4B3B]">
                    Pilih perangkap lalu klik petak jalan kosong di papan untuk memasangnya:
                  </p>
                  {currentPlayer?.traps.map((tType, idx) => {
                    const meta = TRAP_CATALOG[tType];
                    const isPlacing = placingTrapType === tType;
                    return (
                      <button
                        key={`${tType}-${idx}`}
                        type="button"
                        onClick={() => {
                          onStartPlaceTrap(tType);
                          onClose();
                        }}
                        className={`cartoon-btn w-full p-3 rounded-2xl flex items-center gap-3 text-left cursor-pointer ${
                          isPlacing ? 'bg-amber-300' : 'bg-white hover:bg-amber-50'
                        }`}
                      >
                        <div
                          className="w-12 h-12 rounded-full border-2 border-[#2B2118] flex items-center justify-center p-1 shrink-0"
                          style={{ backgroundColor: meta.badgeBg }}
                        >
                          <SpriteAnimator
                            src={meta.spriteUrl}
                            alt={meta.name}
                            aspectRatio={tType === 'petasan' ? '300 / 396' : '1 / 1'}
                            animate={true}
                            animationType="trap"
                            sticker="sm"
                            className="h-full"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-sm">{meta.name}</div>
                          <div className="text-xs text-[#5C4B3B]">
                            {meta.effectText}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'players' && (
            <div className="space-y-2.5">
              {players.map((player, idx) => {
                const isActive = idx === currentPlayerIndex && !player.bankrupt;
                const charMeta =
                  CHARACTER_LIST.find((c) => c.id === player.character) ||
                  CHARACTER_LIST[0];
                const ownedTiles = getOwnedTiles(player.id);

                return (
                  <div
                    key={player.id}
                    className={`rounded-2xl p-3 ${
                      player.bankrupt
                        ? 'bg-slate-200/80 border-2 border-slate-400 opacity-65'
                        : isActive
                        ? 'cartoon-box bg-[#FFFDF4] ring-2 ring-orange-400'
                        : 'cartoon-box-sm bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-12 h-12 rounded-full bg-amber-50/70 flex items-center justify-center p-1 shrink-0"
                        style={{
                          border: `3px solid ${player.bankrupt ? '#94A3B8' : player.color}`,
                        }}
                      >
                        <SpriteAnimator
                          src={charMeta.spriteUrl}
                          alt={player.name}
                          aspectRatio={charMeta.aspectRatio}
                          animate={false}
                          className="h-full"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-sm truncate">
                            {player.name}
                            {isOnlineMode && player.id === localPlayerId && ' (Kamu)'}
                          </span>
                          {player.bankrupt && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700">
                              <Skull className="w-3 h-3" /> Gugur
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-sm font-extrabold text-emerald-700 tabular-nums">
                          <Banknote className="w-4 h-4" />
                          <span>{formatRupiah(player.money)}</span>
                        </div>
                        <div className="text-[11px] text-[#5C4B3B] flex flex-wrap gap-x-2">
                          <span>Aset: {ownedTiles.length}</span>
                          <span>·</span>
                          <span>Perangkap: {player.traps.length}/2</span>
                          {player.inJail && <span className="font-bold">· Cuci Piring</span>}
                          {player.skipTurns > 0 && <span className="font-bold text-amber-700">· Kena Lem</span>}
                          {player.scoldedRounds > 0 && <span className="font-bold text-rose-700">· Kena Omelan</span>}
                        </div>
                      </div>
                    </div>

                    {ownedTiles.length > 0 && !player.bankrupt && (
                      <div className="mt-2 pt-2 border-t border-[#F0E4CE] flex flex-wrap gap-1.5">
                        {ownedTiles.map((tile) => {
                          const lvl = properties[tile.id]?.level || 1;
                          return (
                            <span
                              key={tile.id}
                              className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md border border-[#2B2118]/30 bg-[#FFF8EB]"
                            >
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: tile.colorHex || '#F97316' }}
                              />
                              <span>{tile.shortName}</span>
                              <span className="inline-flex text-amber-500">
                                {Array.from({ length: lvl }).map((_, i) => (
                                  <Star key={i} className="w-2.5 h-2.5 fill-current" />
                                ))}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-1.5">
              {logs.length === 0 ? (
                <div className="text-xs text-[#7A6652] py-6 text-center">
                  Belum ada kejadian.
                </div>
              ) : (
                logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`text-xs leading-snug px-2.5 py-2 rounded-xl border ${
                      entry.tone === 'good'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : entry.tone === 'bad'
                        ? 'bg-rose-50 border-rose-200 text-rose-950'
                        : entry.tone === 'trap'
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : entry.tone === 'win'
                        ? 'bg-yellow-100 border-yellow-400 text-yellow-950 font-bold'
                        : 'bg-white border-[#EFE2CC] text-[#3E3125]'
                    }`}
                  >
                    <span className="font-extrabold text-[10px] opacity-65 mr-1.5 tabular-nums">
                      G{entry.turn}
                    </span>
                    <span>{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer System Controls */}
        <div className="px-4 py-3 border-t-2 border-[#EFE2CC] bg-white grid grid-cols-3 gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            className="cartoon-btn py-2 px-2 rounded-xl bg-[#FFF8EB] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-600" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-700" />
            )}
            <span>{muted ? 'Bisu' : 'Suara'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="cartoon-btn py-2 px-2 rounded-xl bg-[#FFF8EB] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-sky-700" />
            ) : (
              <Maximize2 className="w-4 h-4 text-sky-700" />
            )}
            <span>{isFullscreen ? 'Keluar' : 'Layar Penuh'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onReturnToLobby();
            }}
            className="cartoon-btn py-2 px-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Lobby</span>
          </button>
        </div>

        <div className="px-4 py-2 bg-[#FFF8EB] border-t border-[#EFE2CC] text-center text-[11px] font-bold text-[#6B5847] shrink-0">
          Pengembang Gim: <span className="text-[#2B2118] font-extrabold">Irham Halik</span>
        </div>
      </div>
    </div>
  );
};
